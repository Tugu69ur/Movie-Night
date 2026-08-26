-- Phase 6: the 30-second and once-per-session rules for view counting.
--
-- Both are enforced here rather than in the player. A client-side guard is one devtools call
-- away from being bypassed, and `films.view_count` is the number the catalogue sorts by — so a
-- counter a visitor can inflate is a ranking a visitor can rig.

-- A session may register at most one view per film. Partial, because `session_id` is nullable
-- and NULLs never conflict with each other: without the predicate a second anonymous view
-- carrying no session id would be rejected for entirely the wrong reason.
create unique index if not exists film_views_once_per_session_idx
  on public.film_views (film_id, session_id)
  where session_id is not null;

-- How much playback earns a view. Named in SQL as well as TypeScript because both sides check
-- it, and neither is allowed to be the only definition.
create or replace function public.view_threshold_seconds()
returns int
language sql
immutable
set search_path = public
as $fn$
  select 30;
$fn$;

grant execute on function public.view_threshold_seconds() to anon, authenticated;

create or replace function public.record_film_view(
  p_film_id uuid,
  p_session_id text,
  p_watched_seconds int default 0
)
returns void
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_watched int := greatest(coalesce(p_watched_seconds, 0), 0);
begin
  if not public.film_is_visible_by_id(p_film_id) then
    raise exception 'film is not available' using errcode = '42501';
  end if;

  -- Below the threshold is not an error. The player reports on the way out of every film,
  -- including one the viewer opened and abandoned after four seconds; returning quietly is the
  -- honest answer to "that did not count".
  if v_watched < public.view_threshold_seconds() then
    return;
  end if;

  insert into public.film_views (film_id, user_id, session_id, watched_seconds)
  values (p_film_id, auth.uid(), p_session_id, v_watched)
  -- Same session, same film, second report: keep the longest watch and count no second view.
  -- ON CONFLICT rather than SELECT-then-INSERT so two tabs racing cannot both find nothing and
  -- both insert. The counter is safe either way — `film_views_bump_count` is an AFTER INSERT
  -- trigger and the DO UPDATE branch is an update, so it simply does not fire.
  on conflict (film_id, session_id) where session_id is not null
  do update set watched_seconds = greatest(film_views.watched_seconds, excluded.watched_seconds);
end;
$fn$;
