-- Movie Night · row level security
--
-- RLS is enabled on every table in public. Policy matrix: docs/PLAN.md §5.
-- Clients reach the database only as `anon` or `authenticated`; the service role is
-- server-side only and bypasses RLS by design.

alter table public.profiles        enable row level security;
alter table public.categories      enable row level security;
alter table public.films           enable row level security;
alter table public.film_categories enable row level security;
alter table public.watch_progress  enable row level security;
alter table public.favorites       enable row level security;
alter table public.film_views      enable row level security;

-- Grants describe *what a role may attempt*; RLS decides what it may actually touch.
-- INSERT/UPDATE/DELETE are granted to `authenticated` so that a non-admin's write is
-- rejected by the policy (42501) rather than by a missing table grant.
grant usage on schema public to anon, authenticated;

grant select on public.films, public.categories, public.film_categories to anon, authenticated;
grant insert, update, delete
  on public.films, public.categories, public.film_categories to authenticated;
grant select, insert, update, delete
  on public.watch_progress, public.favorites to authenticated;
grant select, update on public.profiles to authenticated;
grant select on public.film_views to authenticated;

grant execute on function public.is_admin() to anon, authenticated;
grant execute on function public.film_is_visible_by_id(uuid) to anon, authenticated;
grant execute on function public.record_film_view(uuid, text, int) to anon, authenticated;
grant execute on function public.reorder_categories(uuid[]) to authenticated;
grant execute on function public.reorder_films_in_category(uuid, uuid[]) to authenticated;

-- films -----------------------------------------------------------------------
create policy films_read_visible on public.films
  for select to anon, authenticated
  using (public.film_is_visible(films));

create policy films_admin_all on public.films
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- categories ------------------------------------------------------------------
create policy categories_read_active on public.categories
  for select to anon, authenticated
  using (is_active);

create policy categories_admin_all on public.categories
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- film_categories -------------------------------------------------------------
-- The leak this closes: an active category must not expose the id of a draft film.
create policy film_categories_read on public.film_categories
  for select to anon, authenticated
  using (
    public.film_is_visible_by_id(film_id)
    and exists (
      select 1 from public.categories c where c.id = category_id and c.is_active
    )
  );

create policy film_categories_admin_all on public.film_categories
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- profiles --------------------------------------------------------------------
-- No INSERT policy: rows are created solely by the SECURITY DEFINER signup trigger.
create policy profiles_read_own on public.profiles
  for select to authenticated
  using (id = (select auth.uid()));

create policy profiles_read_all_admin on public.profiles
  for select to authenticated
  using (public.is_admin());

create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy profiles_update_admin on public.profiles
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- watch_progress and favorites are private to their owner, admins included.
create policy watch_progress_owner_all on public.watch_progress
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy favorites_owner_all on public.favorites
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- film_views ------------------------------------------------------------------
-- Deliberately no INSERT policy: writes go exclusively through record_film_view().
create policy film_views_read_admin on public.film_views
  for select to authenticated
  using (public.is_admin());
