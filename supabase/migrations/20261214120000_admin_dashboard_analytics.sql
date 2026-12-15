-- Admin dashboard aggregates. Compute in Postgres so analytics are complete even when a table
-- contains more rows than PostgREST's response limit.
create or replace function public.admin_dashboard_analytics(p_days int default 30)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $function$
declare
  v_days int := greatest(7, least(coalesce(p_days, 30), 90));
  v_start timestamptz;
  v_result jsonb;
begin
  if not public.is_admin() then
    raise exception 'Admin access required' using errcode = '42501';
  end if;

  v_start := date_trunc('day', now()) - make_interval(days => v_days - 1);

  select jsonb_build_object(
    'views', (select count(*) from public.film_views where created_at >= v_start),
    'uniqueViewers', (
      select count(distinct coalesce(user_id::text, session_id))
      from public.film_views
      where created_at >= v_start
    ),
    'watchSeconds', (
      select coalesce(sum(watched_seconds), 0)
      from public.film_views
      where created_at >= v_start
    ),
    'members', (select count(*) from public.profiles),
    'activeMembers', (
      select count(distinct user_id)
      from public.film_views
      where created_at >= v_start and user_id is not null
    ),
    'newMembers', (select count(*) from public.profiles where created_at >= v_start),
    'videoProcessing', (
      select count(*) from public.films where status = 'published' and video_status = 'processing'
    ),
    'videoErrored', (
      select count(*) from public.films where status = 'published' and video_status = 'errored'
    ),
    'viewsByDay', (
      select coalesce(jsonb_agg(jsonb_build_object('day', days.day::text, 'views', days.views)
                                order by days.day), '[]'::jsonb)
      from (
        select calendar.day::date as day, count(views.id)::int as views
        from generate_series(v_start::date, now()::date, interval '1 day') as calendar(day)
        left join public.film_views as views
          on views.created_at >= calendar.day
         and views.created_at < calendar.day + interval '1 day'
        group by calendar.day::date
      ) as days
    ),
    'topFilms', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', ranked.id,
        'title', ranked.title,
        'views', ranked.views,
        'watchSeconds', ranked.watch_seconds
      ) order by ranked.views desc, ranked.title), '[]'::jsonb)
      from (
        select films.id, films.title, count(views.id)::int as views,
               coalesce(sum(views.watched_seconds), 0)::int as watch_seconds
        from public.film_views as views
        join public.films as films on films.id = views.film_id
        where views.created_at >= v_start
        group by films.id, films.title
        order by count(views.id) desc, films.title
        limit 5
      ) as ranked
    )
  ) into v_result;

  return v_result;
end;
$function$;

revoke all on function public.admin_dashboard_analytics(int) from public, anon;
grant execute on function public.admin_dashboard_analytics(int) to authenticated;
