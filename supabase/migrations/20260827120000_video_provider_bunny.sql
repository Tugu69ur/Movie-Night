-- Movie Night · widen films.video_provider to Bunny Stream
--
-- The provider seam was written for a Mux swap that never happened, so the CHECK list read
-- ('stub', 'mux') while no Mux implementation existed. Bunny Stream is the provider that got
-- built, so 'mux' leaves and 'bunny' arrives.
--
-- This is a widening, so it is safe on a catalogue that already has rows: every existing value
-- is still accepted, and nothing is rewritten. `video_provider` stays `text` rather than a
-- Postgres ENUM for the reason the rest of the schema does (CLAUDE.md "Database") — a
-- replacement like this is a constraint swap rather than a table rewrite.
--
-- The CHECK list must equal `videoProviderSchema.options` in packages/types/src/enums.ts.
-- `enums.test.ts` reads these files and fails when the two drift, which is why the value is
-- spelled out in both places rather than generated from one.

alter table public.films
  drop constraint if exists films_video_provider_check;

alter table public.films
  add constraint films_video_provider_check
  check (video_provider in ('stub', 'bunny'));
