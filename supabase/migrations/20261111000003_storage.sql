-- حاويات التخزين وصلاحياتها
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('media-web', 'media-web', true, 6291456, array['image/webp','image/jpeg','image/png']),
  ('media-originals', 'media-originals', false, 31457280, array['image/jpeg','image/png','image/webp','image/heic','image/heif']),
  ('submissions', 'submissions', false, 10485760, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- نسخ العرض: القراءة عامة عبر الرابط العام؛ الكتابة للإدارة فقط
create policy "web: admin read"   on storage.objects for select to authenticated using (bucket_id = 'media-web' and public.is_admin());
create policy "web: admin insert" on storage.objects for insert to authenticated with check (bucket_id = 'media-web' and public.is_admin());
create policy "web: admin update" on storage.objects for update to authenticated using (bucket_id = 'media-web' and public.is_admin());
create policy "web: admin delete" on storage.objects for delete to authenticated using (bucket_id = 'media-web' and public.is_admin());

-- الأصول: خاصة، تُقرأ وتُضاف من الإدارة، ولا تُحذف أو تُستبدل عبر الموقع إطلاقًا
create policy "originals: admin read"   on storage.objects for select to authenticated using (bucket_id = 'media-originals' and public.is_admin());
create policy "originals: admin insert" on storage.objects for insert to authenticated with check (bucket_id = 'media-originals' and public.is_admin());

-- صور المشاركات: تُرفع بروابط موقّعة تنشئها وظيفة الخادم، وتقرؤها الإدارة فقط
create policy "submissions: admin read" on storage.objects for select to authenticated using (bucket_id = 'submissions' and public.is_admin());
