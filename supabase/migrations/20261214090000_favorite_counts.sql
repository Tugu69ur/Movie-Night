-- Public aggregate for the watch-page favorite total. Favorite rows themselves stay private
-- under favorites_owner_all; the counter is maintained transactionally by these triggers.
-- Reconcile the existing view counter with its source of truth so demo/manual counter values do
-- not survive this migration as if they were observed plays.
update public.films f
   set view_count = (
     select count(*)::bigint
       from public.film_views v
      where v.film_id = f.id
   );

alter table public.films
  add column favorite_count bigint not null default 0
  check (favorite_count >= 0);

update public.films f
   set favorite_count = counts.total
  from (
    select film_id, count(*)::bigint as total
      from public.favorites
     group by film_id
  ) counts
 where f.id = counts.film_id;

create or replace function public.bump_film_favorite_count()
returns trigger
language plpgsql
security definer
set search_path = public
as $fn$
begin
  if tg_op = 'INSERT' then
    update public.films
       set favorite_count = favorite_count + 1
     where id = new.film_id;
    return new;
  end if;

  update public.films
     set favorite_count = greatest(favorite_count - 1, 0)
   where id = old.film_id;
  return old;
end;
$fn$;

create trigger favorites_bump_film_count
  after insert or delete on public.favorites
  for each row execute function public.bump_film_favorite_count();

comment on column public.films.favorite_count is
  'Trigger-maintained public aggregate from favorites; individual favorite rows remain private.';
