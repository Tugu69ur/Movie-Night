-- A short drama is stored as one film row per video, with optional series metadata to group
-- its episodes. Keeping the video row as the unit of playback preserves watch progress,
-- access checks and Bunny asset handling without a second kind of video record.
alter table public.films
  add column if not exists series_title text,
  add column if not exists series_slug text,
  add column if not exists episode_number int;

alter table public.films
  drop constraint if exists films_episode_group_complete,
  add constraint films_episode_group_complete check (
    (series_title is null and series_slug is null and episode_number is null)
    or
    (series_title is not null and series_slug is not null and episode_number > 0)
  );

create index if not exists films_series_episode_idx
  on public.films (series_slug, episode_number, id)
  where series_slug is not null;

comment on column public.films.series_slug is
  'Shared public slug for every episode in a short-drama series.';

comment on column public.films.episode_number is
  'One-based episode number inside series_slug.';
