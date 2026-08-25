-- Movie Night · storage buckets
--
-- Two public-read buckets. Category artwork lives under a `categories/` prefix inside
-- `posters` rather than in a third bucket (docs/PLAN.md §8.2).
--
-- There is no video bucket on purpose: video goes browser -> VideoProvider direct-upload URL
-- and never passes through Supabase Storage or the Next.js server.

insert into storage.buckets (id, name, public)
values ('posters', 'posters', true), ('backdrops', 'backdrops', true)
on conflict (id) do nothing;

create policy storage_posters_public_read on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'posters');

create policy storage_backdrops_public_read on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'backdrops');

create policy storage_admin_write on storage.objects
  for all to authenticated
  using (bucket_id in ('posters', 'backdrops') and public.is_admin())
  with check (bucket_id in ('posters', 'backdrops') and public.is_admin());
