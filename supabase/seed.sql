-- Movie Night · local seed data
--
-- 6 categories, 14 films (12 published + 2 draft), one admin and one plain viewer.
-- The 12/14 split is exactly what the RLS acceptance proof asserts: anon must see 12, not 14.

-- Users ------------------------------------------------------------------------
-- profiles rows are created by the handle_new_user trigger, so only auth.users is inserted.
--
-- The four token columns are set to '' rather than left to default, and that is not decoration:
-- confirmation_token, recovery_token, email_change_token_new and email_change are nullable with
-- no default, and GoTrue scans them into a Go `string`. A NULL there makes every password grant
-- fail with "converting NULL to string is unsupported", surfaced to the browser as the far less
-- helpful "Database error querying schema" — so a seeded user who looks perfect in psql simply
-- cannot sign in.
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change
)
values
  ('00000000-0000-0000-0000-000000000000',
   'a0000000-0000-4000-8000-000000000001',
   'authenticated', 'authenticated', 'admin@movienight.test',
   crypt('movienight-dev', gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}',
   '{"display_name":"Ada the Admin"}', now(), now(),
   '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000',
   'a0000000-0000-4000-8000-000000000002',
   'authenticated', 'authenticated', 'viewer@movienight.test',
   crypt('movienight-dev', gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}',
   '{"display_name":"Vic the Viewer"}', now(), now(),
   '', '', '', '')
on conflict (id) do nothing;

-- Promotion happens out of band, exactly as it will in production: service role only.
update public.profiles
   set role = 'admin'
 where id = 'a0000000-0000-4000-8000-000000000001';

-- Categories --------------------------------------------------------------------
insert into public.categories (name, slug, description, sort_order, is_active, artwork_path)
values
  ('Drama', 'drama', 'Quiet, character-first stories.', 1, true, 'categories/drama.jpg'),
  ('Comedy', 'comedy', 'Short and funny, no warm-up required.', 2, true, 'categories/comedy.jpg'),
  ('Documentary', 'documentary', 'Real people, real places, twelve minutes.', 3, true, 'categories/documentary.jpg'),
  ('Animation', 'animation', 'Hand-drawn, stop-motion and everything after.', 4, true, 'categories/animation.jpg'),
  ('Thriller', 'thriller', 'Tension on a short fuse.', 5, true, 'categories/thriller.jpg'),
  ('Experimental', 'experimental', 'Form first. Not always comfortable.', 6, true, 'categories/experimental.jpg')
on conflict (slug) do nothing;

-- Films ---------------------------------------------------------------------------
-- playback_id values are stub-provider placeholders; Phase 6 swaps in real Mux ids.
-- video_status is 'ready' so the Phase 3 player has something to render.
insert into public.films (
  title, slug, synopsis, runtime_seconds, release_year, director, cast_members, language,
  poster_path, backdrop_path, video_provider, playback_id, video_status, status,
  is_featured, view_count, created_by
)
values
  ('The Last Tram', 'the-last-tram',
   'A night driver on the final run of a decommissioned line picks up one passenger too many.',
   840, 2024, 'Mireia Costa', array['Joan Ferrer', 'Aina Roig'], 'ca',
   'films/the-last-tram.jpg', 'films/the-last-tram-bd.jpg', 'stub', 'stub-the-last-tram', 'ready',
   'published', true, 1842, 'a0000000-0000-4000-8000-000000000001'),

  ('Salt Flats', 'salt-flats',
   'Two estranged sisters drive four hours to scatter ashes and cannot agree on where.',
   1120, 2023, 'Dele Okonkwo', array['Ruth Mensah', 'Blessing Eze'], 'en',
   'films/salt-flats.jpg', 'films/salt-flats-bd.jpg', 'stub', 'stub-salt-flats', 'ready',
   'published', false, 934, 'a0000000-0000-4000-8000-000000000001'),

  ('Proofreader', 'proofreader',
   'A copy editor begins finding corrections to her own life in the margins.',
   660, 2025, 'Hanne Vestergaard', array['Sofie Lund', 'Kasper Holm'], 'da',
   'films/proofreader.jpg', 'films/proofreader-bd.jpg', 'stub', 'stub-proofreader', 'ready',
   'published', true, 2210, 'a0000000-0000-4000-8000-000000000001'),

  ('Ninety Seconds of Silence', 'ninety-seconds-of-silence',
   'A radio host loses his voice live on air and the station keeps broadcasting.',
   540, 2024, 'Tomas Nowak', array['Piotr Zielinski'], 'pl',
   'films/ninety-seconds.jpg', 'films/ninety-seconds-of-silence-bd.jpg', 'stub', 'stub-ninety-seconds', 'ready',
   'published', false, 410, 'a0000000-0000-4000-8000-000000000001'),

  ('The Understudy Waits', 'the-understudy-waits',
   'Opening night, and the lead has not arrived. A comedy in one dressing room.',
   720, 2023, 'Priya Raghunathan', array['Neel Varma', 'Isha Kapoor'], 'en',
   'films/understudy.jpg', 'films/the-understudy-waits-bd.jpg', 'stub', 'stub-understudy', 'ready',
   'published', false, 1288, 'a0000000-0000-4000-8000-000000000001'),

  ('Return Policy', 'return-policy',
   'A man tries to return a gift he has clearly already used. Extensively.',
   480, 2025, 'Marcus Bell', array['Toby Grant', 'Elaine Fowler'], 'en',
   'films/return-policy.jpg', 'films/return-policy-bd.jpg', 'stub', 'stub-return-policy', 'ready',
   'published', false, 3105, 'a0000000-0000-4000-8000-000000000001'),

  ('Low Tide, Every Day', 'low-tide-every-day',
   'The last cockle picker on a shrinking estuary explains why he has not stopped.',
   1380, 2024, 'Sian Morgan', array[]::text[], 'cy',
   'films/low-tide.jpg', 'films/low-tide-bd.jpg', 'stub', 'stub-low-tide', 'ready',
   'published', false, 762, 'a0000000-0000-4000-8000-000000000001'),

  ('The Night Shift Choir', 'the-night-shift-choir',
   'Hospital cleaners who sing between four and five in the morning.',
   960, 2023, 'Emeka Balogun', array[]::text[], 'en',
   'films/night-shift-choir.jpg', 'films/the-night-shift-choir-bd.jpg', 'stub', 'stub-night-choir', 'ready',
   'published', true, 1533, 'a0000000-0000-4000-8000-000000000001'),

  ('Paper Weather', 'paper-weather',
   'A stop-motion town where the forecast is folded by hand each morning.',
   420, 2025, 'Yuki Tanabe', array[]::text[], 'ja',
   'films/paper-weather.jpg', 'films/paper-weather-bd.jpg', 'stub', 'stub-paper-weather', 'ready',
   'published', false, 2874, 'a0000000-0000-4000-8000-000000000001'),

  ('Grandmother Machine', 'grandmother-machine',
   'A hand-drawn short about inherited recipes and the appliance that remembers them.',
   600, 2024, 'Ines Duarte', array[]::text[], 'pt',
   'films/grandmother-machine.jpg', 'films/grandmother-machine-bd.jpg', 'stub', 'stub-grandmother', 'ready',
   'published', false, 1090, 'a0000000-0000-4000-8000-000000000001'),

  ('Do Not Disturb 4B', 'do-not-disturb-4b',
   'A hotel night manager watches the same guest check in three times in one evening.',
   900, 2025, 'Karim Haddad', array['Nadia Srour', 'Omar Fahmy'], 'ar',
   'films/do-not-disturb.jpg', 'films/do-not-disturb-bd.jpg', 'stub', 'stub-4b', 'ready',
   'published', false, 1976, 'a0000000-0000-4000-8000-000000000001'),

  ('Thirteen Frames', 'thirteen-frames',
   'A projectionist splices one stolen second into every film she screens.',
   780, 2024, 'Lena Brandt', array['Ute Krause'], 'de',
   'films/thirteen-frames.jpg', 'films/thirteen-frames-bd.jpg', 'stub', 'stub-thirteen-frames', 'ready',
   'published', false, 655, 'a0000000-0000-4000-8000-000000000001'),

  -- The two drafts. Anon must never see these.
  ('Unfinished Business', 'unfinished-business',
   'Locked cut. Sound mix outstanding.',
   700, 2026, 'Mireia Costa', array['Joan Ferrer'], 'ca',
   'films/unfinished-business.jpg', 'films/unfinished-business-bd.jpg', 'stub', null, 'processing',
   'draft', false, 0, 'a0000000-0000-4000-8000-000000000001'),

  ('Working Title Two', 'working-title-two',
   'Rough assembly, not for release.',
   null, 2026, 'Dele Okonkwo', array[]::text[], 'en',
   'films/working-title-two.jpg', 'films/working-title-two-bd.jpg', 'stub', null, 'processing',
   'draft', false, 0, 'a0000000-0000-4000-8000-000000000001')
on conflict (slug) do nothing;

-- Category assignments -------------------------------------------------------------
-- `position` is the curated order inside a category. Positions repeat across different
-- categories, which is expected: there is no unique constraint, by design.
insert into public.film_categories (film_id, category_id, position)
select f.id, c.id, v.position
from (values
  ('the-last-tram', 'drama', 1),
  ('the-last-tram', 'thriller', 3),
  ('salt-flats', 'drama', 2),
  ('proofreader', 'drama', 3),
  ('proofreader', 'experimental', 1),
  ('ninety-seconds-of-silence', 'drama', 4),
  ('ninety-seconds-of-silence', 'experimental', 2),
  ('the-understudy-waits', 'comedy', 1),
  ('return-policy', 'comedy', 2),
  ('low-tide-every-day', 'documentary', 1),
  ('the-night-shift-choir', 'documentary', 2),
  ('paper-weather', 'animation', 1),
  ('grandmother-machine', 'animation', 2),
  ('do-not-disturb-4b', 'thriller', 1),
  ('thirteen-frames', 'thriller', 2),
  ('thirteen-frames', 'experimental', 3),
  -- Draft films are assigned to categories on purpose: the RLS proof checks that an
  -- active category does not leak an unpublished film's id through this join table.
  ('unfinished-business', 'drama', 5),
  ('working-title-two', 'comedy', 3)
) as v(film_slug, category_slug, position)
join public.films f on f.slug = v.film_slug
join public.categories c on c.slug = v.category_slug
on conflict (film_id, category_id) do nothing;

-- A little watch history so the Phase 6 "continue watching" rail has something to show.
insert into public.watch_progress (user_id, film_id, position_seconds, completed)
select 'a0000000-0000-4000-8000-000000000002', f.id, v.pos, v.done
from (values
  ('the-last-tram', 300, false),
  ('salt-flats', 980, false),
  ('return-policy', 480, true)
) as v(slug, pos, done)
join public.films f on f.slug = v.slug
on conflict (user_id, film_id) do nothing;
