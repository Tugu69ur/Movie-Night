-- Movie Night · functions, triggers and RPCs

-- Admin check -----------------------------------------------------------------
-- SECURITY DEFINER is not optional here: a policy on `profiles` that itself selects from
-- `profiles` recurses infinitely. This is the standard escape hatch.
create or replace function public.is_admin()
returns boolean
language sql
security definer
stable
set search_path = public
as $fn$
  select exists (
    select 1 from public.profiles where id = auth.uid() and role = 'admin'
  );
$fn$;

-- Single visibility predicate. Gating by access_level later is a change to this body only,
-- not to every policy. See docs/PLAN.md §1.
create or replace function public.film_is_visible(f public.films)
returns boolean
language sql
immutable
as $fn$
  select f.status = 'published' and f.access_level = 'free';
$fn$;

-- Id-addressed form for policies on *other* tables. SECURITY DEFINER so the caller's RLS on
-- films does not double-filter the lookup.
create or replace function public.film_is_visible_by_id(p_film_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $fn$
  select coalesce((select public.film_is_visible(f) from public.films f where f.id = p_film_id), false);
$fn$;

-- Signup ----------------------------------------------------------------------
-- Role is hard-coded. It must never be read from raw_user_meta_data, which is
-- attacker-controlled at signup: that would be a one-request admin escalation.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
begin
  insert into public.profiles (id, display_name, role)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data ->> 'display_name', ''), split_part(new.email, '@', 1)),
    'viewer'
  )
  on conflict (id) do nothing;
  return new;
end;
$fn$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- A viewer may edit their own profile but may not promote themselves.
-- Deliberately SECURITY INVOKER: inside a SECURITY DEFINER function `current_user` is the
-- function owner, not the caller, so the client-role check below would silently never fire.
-- No elevated rights are needed here because is_admin() is itself SECURITY DEFINER.
create or replace function public.prevent_role_self_escalation()
returns trigger
language plpgsql
set search_path = public
as $fn$
begin
  -- The guard applies to client roles only. Server-side callers (the service role, and
  -- migrations running as postgres) must still be able to promote an admin: that is the
  -- documented path for creating the first one.
  if current_user in ('anon', 'authenticated')
     and new.role is distinct from old.role
     and not public.is_admin()
  then
    raise exception 'role is not self-assignable' using errcode = '42501';
  end if;
  return new;
end;
$fn$;

create trigger profiles_guard_role
  before update on public.profiles
  for each row execute function public.prevent_role_self_escalation();

-- Housekeeping ----------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $fn$
begin
  new.updated_at = now();
  return new;
end;
$fn$;

create trigger films_set_updated_at
  before update on public.films
  for each row execute function public.set_updated_at();

create trigger categories_set_updated_at
  before update on public.categories
  for each row execute function public.set_updated_at();

create trigger watch_progress_set_updated_at
  before update on public.watch_progress
  for each row execute function public.set_updated_at();

-- published_at is stamped on the first draft -> published transition and then left alone:
-- unpublishing should not destroy the original publication date.
create or replace function public.set_published_at()
returns trigger
language plpgsql
as $fn$
begin
  if new.status = 'published' and new.published_at is null then
    new.published_at = now();
  end if;
  return new;
end;
$fn$;

create trigger films_set_published_at
  before insert or update on public.films
  for each row execute function public.set_published_at();

-- View counting ---------------------------------------------------------------
-- SECURITY DEFINER because anon must never hold UPDATE on films.
create or replace function public.bump_film_view_count()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
begin
  update public.films set view_count = view_count + 1 where id = new.film_id;
  return new;
end;
$fn$;

create trigger film_views_bump_count
  after insert on public.film_views
  for each row execute function public.bump_film_view_count();

-- The only way a client may record a view. Phase 6 adds the 30-second and once-per-session
-- rules on top of this.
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
begin
  if not public.film_is_visible_by_id(p_film_id) then
    raise exception 'film is not available' using errcode = '42501';
  end if;

  insert into public.film_views (film_id, user_id, session_id, watched_seconds)
  values (p_film_id, auth.uid(), p_session_id, greatest(coalesce(p_watched_seconds, 0), 0));
end;
$fn$;

-- Ordering RPCs ---------------------------------------------------------------
-- Positions are rewritten wholesale inside one transaction. This is why `position` and
-- `sort_order` carry no unique constraint: a pairwise swap would violate it mid-statement.
create or replace function public.reorder_categories(p_category_ids uuid[])
returns void
language plpgsql
security definer
set search_path = public
as $fn$
begin
  if not public.is_admin() then
    raise exception 'admin role required' using errcode = '42501';
  end if;

  update public.categories c
     set sort_order = ordered.ord
    from unnest(p_category_ids) with ordinality as ordered(id, ord)
   where c.id = ordered.id;
end;
$fn$;

create or replace function public.reorder_films_in_category(
  p_category_id uuid,
  p_film_ids uuid[]
)
returns void
language plpgsql
security definer
set search_path = public
as $fn$
begin
  if not public.is_admin() then
    raise exception 'admin role required' using errcode = '42501';
  end if;

  update public.film_categories fc
     set position = ordered.ord
    from unnest(p_film_ids) with ordinality as ordered(id, ord)
   where fc.category_id = p_category_id
     and fc.film_id = ordered.id;
end;
$fn$;
