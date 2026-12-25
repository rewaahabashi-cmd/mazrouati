-- مزروعاتي: ملف التهيئة الكامل. الصقيه كما هو في Supabase → SQL Editor → Run (مرة واحدة).
-- مُجمّع من supabase/migrations بالترتيب.


-- ═══ 20261111000001_schema.sql ═══
-- مزروعاتي | MAZROUATI — البنية الأساسية
-- كل جداول المحتوى محمية بـ RLS. الكتابة العامة (مشاركات، تعليقات، رسائل)
-- لا تتم إلا عبر وظائف Netlify بمفتاح الخادم، بعد التحقق والحدّ من الإساءة.

create extension if not exists pgcrypto with schema extensions;

-- ── الإدارة ─────────────────────────────────────────────
create table public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'owner' check (role in ('owner','editor')),
  created_at timestamptz not null default now()
);

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated, service_role;

-- تُستدعى من محرر SQL في Supabase فقط (ليست متاحة عبر API)
create or replace function public.grant_admin(p_email text) returns text
language plpgsql security definer set search_path = public as $$
declare uid uuid;
begin
  select id into uid from auth.users where lower(email) = lower(p_email);
  if uid is null then
    raise exception 'لا يوجد مستخدم بهذا البريد. أنشئيه أولًا من Authentication → Users.';
  end if;
  insert into public.admins(user_id, role) values (uid, 'owner') on conflict (user_id) do nothing;
  return 'تم: ' || p_email || ' أصبح مديرًا.';
end $$;
revoke all on function public.grant_admin(text) from public, anon, authenticated;

-- ── المحتوى: مسودة / منشور ─────────────────────────────
-- 'draft' و'published' مستندان كاملان (للإدارة فقط).
create table public.site_state (
  id text primary key check (id in ('draft','published')),
  doc jsonb not null,
  version integer not null default 1,
  updated_at timestamptz not null default now(),
  updated_by uuid
);

-- الإسقاط العام الوحيد المقروء للزوار (دون ملاحظات المراجعة الداخلية)
create table public.public_content (
  id text primary key check (id = 'site'),
  doc jsonb not null,
  version integer not null,
  published_at timestamptz not null default now()
);

-- بيانات المعاينة لكل رابط ولغة (Open Graph) — صغيرة لتقرأها دالة الحافة بسرعة
create table public.page_meta (
  path text not null,
  lang text not null check (lang in ('ar','en')),
  title text not null,
  description text not null default '',
  image text,
  image_width int,
  image_height int,
  kind text not null default 'page',
  updated_at timestamptz not null default now(),
  primary key (path, lang)
);

create table public.revisions (
  id bigint generated always as identity primary key,
  label text not null,
  doc jsonb not null,
  created_at timestamptz not null default now(),
  created_by uuid
);

-- ── الوسائط (حقائق الملفات؛ النصوص التحريرية في المستند) ──
create table public.media (
  id text primary key check (id ~ '^[a-zA-Z0-9][a-zA-Z0-9_-]{0,80}$'),
  original_name text not null,
  original_path text,              -- في حاوية media-originals (خاصة)
  original_sha256 text,
  original_bytes bigint,
  original_mime text,
  original_status text not null default 'present' check (original_status in ('present','missing')),
  web_path text not null,          -- في حاوية media-web (عامة)
  web_sha256 text,
  width int not null,
  height int not null,
  variants jsonb not null default '[]',
  og_path text,
  source text not null default 'upload' check (source in ('legacy','upload','submission')),
  created_at timestamptz not null default now(),
  created_by uuid
);

-- ── مشاركات الزوار ─────────────────────────────────────
create table public.submissions (
  id uuid primary key default gen_random_uuid(),
  status text not null default 'uploading'
    check (status in ('uploading','pending','approved','rejected','archived')),
  display_name text not null check (char_length(display_name) between 1 and 80),
  email text not null check (char_length(email) <= 200),
  title text not null check (char_length(title) between 1 and 160),
  plant text check (char_length(plant) <= 80),
  body text not null check (char_length(body) between 1 and 8000),
  lang text not null default 'ar' check (lang in ('ar','en')),
  consent boolean not null check (consent),
  consent_text text not null,
  photo_paths text[] not null default '{}',   -- خاصة في حاوية submissions
  public_photos jsonb not null default '[]',  -- نسخ عرض بعد الموافقة فقط
  admin_note text,
  created_at timestamptz not null default now(),
  approved_at timestamptz,
  reviewed_by uuid,
  ip_hash text
);

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  story_id text not null check (char_length(story_id) <= 120),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  display_name text not null check (char_length(display_name) between 1 and 80),
  email text check (char_length(email) <= 200),
  body text not null check (char_length(body) between 1 and 2000),
  lang text not null default 'ar' check (lang in ('ar','en')),
  created_at timestamptz not null default now(),
  approved_at timestamptz,
  ip_hash text
);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  status text not null default 'new' check (status in ('new','read','archived')),
  name text not null check (char_length(name) between 1 and 80),
  email text not null check (char_length(email) <= 200),
  subject text check (char_length(subject) <= 160),
  body text not null check (char_length(body) between 1 and 5000),
  lang text not null default 'ar' check (lang in ('ar','en')),
  created_at timestamptz not null default now(),
  ip_hash text
);

-- عدّاد بسيط للحدّ من الإرسال المتكرر (تستخدمه الوظائف فقط)
create table public.rate_limits (
  bucket text not null,
  window_start timestamptz not null,
  hits int not null default 0,
  primary key (bucket, window_start)
);

create table public.heartbeat (
  id int primary key check (id = 1),
  last_seen timestamptz not null default now(),
  beats bigint not null default 0
);
insert into public.heartbeat(id) values (1);

create index on public.submissions (status, created_at desc);
create index on public.comments (story_id, status, created_at);
create index on public.messages (status, created_at desc);

-- ═══ 20261111000002_policies.sql ═══
-- صلاحيات الوصول (RLS) والدوال المحمية

alter table public.admins          enable row level security;
alter table public.site_state      enable row level security;
alter table public.public_content  enable row level security;
alter table public.page_meta       enable row level security;
alter table public.revisions       enable row level security;
alter table public.media           enable row level security;
alter table public.submissions     enable row level security;
alter table public.comments        enable row level security;
alter table public.messages        enable row level security;
alter table public.rate_limits     enable row level security;
alter table public.heartbeat       enable row level security;

-- دفاع إضافي: لا صلاحيات مباشرة للزوار على الجداول الخاصة
revoke all on public.site_state, public.revisions, public.media, public.submissions,
              public.comments, public.messages, public.rate_limits, public.heartbeat, public.admins
  from anon;
revoke insert, update, delete, truncate on public.public_content, public.page_meta from anon, authenticated;
grant select on public.public_content, public.page_meta to anon, authenticated;

-- admins: المستخدم يرى سجله فقط ليعرف هل هو مدير
create policy admins_self on public.admins for select to authenticated using (user_id = auth.uid());

-- المحتوى العام
create policy public_content_read on public.public_content for select to anon, authenticated using (true);
create policy page_meta_read      on public.page_meta      for select to anon, authenticated using (true);

-- المسودة والمنشور الكامل: للإدارة فقط. المنشور لا يُكتب إلا عبر publish_site.
create policy state_admin_read  on public.site_state for select to authenticated using (public.is_admin());
create policy state_admin_draft on public.site_state for update to authenticated
  using (public.is_admin() and id = 'draft') with check (public.is_admin() and id = 'draft');

create policy revisions_admin on public.revisions for select to authenticated using (public.is_admin());

create policy media_admin_all on public.media for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy submissions_admin on public.submissions for select to authenticated using (public.is_admin());
create policy submissions_admin_upd on public.submissions for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy comments_admin on public.comments for select to authenticated using (public.is_admin());
create policy comments_admin_upd on public.comments for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy comments_admin_del on public.comments for delete to authenticated using (public.is_admin());
create policy messages_admin on public.messages for select to authenticated using (public.is_admin());
create policy messages_admin_upd on public.messages for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
-- لا سياسة insert للزوار: الإدخال عبر وظائف الخادم فقط.
-- لا سياسات على rate_limits وheartbeat: الوصول عبر دوال محددة.

-- ── واجهات عامة آمنة (أعمدة محددة، معتمد فقط، دون بريد) ──
create view public.community_public with (security_barrier = true) as
  select id, display_name, title, plant, body, lang, public_photos, approved_at
  from public.submissions where status = 'approved';
create view public.comments_public with (security_barrier = true) as
  select id, story_id, display_name, body, lang, approved_at
  from public.comments where status = 'approved';
revoke all on public.community_public, public.comments_public from anon, authenticated;
grant select on public.community_public, public.comments_public to anon, authenticated;

-- ── دوال التحرير والنشر ─────────────────────────────────
create or replace function public.save_draft(p_doc jsonb, p_version int)
returns int language plpgsql security definer set search_path = public as $$
declare v int;
begin
  if not public.is_admin() then raise exception 'غير مصرح' using errcode = '42501'; end if;
  if jsonb_typeof(p_doc) <> 'object' or not (p_doc ? 'stories' and p_doc ? 'photos' and p_doc ? 'home')
     then raise exception 'بنية المحتوى غير صالحة'; end if;
  if pg_column_size(p_doc) > 3000000 then raise exception 'حجم المحتوى كبير جدًا'; end if;
  update public.site_state set doc = p_doc, version = version + 1, updated_at = now(), updated_by = auth.uid()
    where id = 'draft' and version = p_version returning version into v;
  if v is null then
    raise exception 'توجد نسخة أحدث من المسودة. أعيدي التحميل قبل الحفظ.' using errcode = 'PT409';
  end if;
  return v;
end $$;

create or replace function public.publish_site(p_version int, p_public jsonb, p_meta jsonb, p_label text default null)
returns int language plpgsql security definer set search_path = public as $$
declare d record; pv int; m jsonb;
begin
  if not public.is_admin() then raise exception 'غير مصرح' using errcode = '42501'; end if;
  select * into d from public.site_state where id = 'draft' for update;
  if d.version <> p_version then
    raise exception 'توجد نسخة أحدث من المسودة. أعيدي التحميل قبل النشر.' using errcode = 'PT409';
  end if;
  if jsonb_typeof(p_public) <> 'object' or jsonb_typeof(p_meta) <> 'array' then
    raise exception 'بيانات النشر غير صالحة'; end if;
  insert into public.revisions(label, doc, created_by)
    select coalesce('قبل النشر · ' || p_label, 'قبل النشر'), doc, auth.uid() from public.site_state where id = 'published';
  update public.site_state set doc = d.doc, version = version + 1, updated_at = now(), updated_by = auth.uid()
    where id = 'published' returning version into pv;
  insert into public.public_content(id, doc, version, published_at) values ('site', p_public, pv, now())
    on conflict (id) do update set doc = excluded.doc, version = excluded.version, published_at = now();
  delete from public.page_meta where true;
  for m in select * from jsonb_array_elements(p_meta) loop
    insert into public.page_meta(path, lang, title, description, image, image_width, image_height, kind)
    values (m->>'path', m->>'lang', left(m->>'title', 200), left(coalesce(m->>'description',''), 400),
            m->>'image', (m->>'imageWidth')::int, (m->>'imageHeight')::int, coalesce(m->>'kind','page'))
    on conflict (path, lang) do nothing;
  end loop;
  return pv;
end $$;

create or replace function public.snapshot_draft(p_label text)
returns bigint language plpgsql security definer set search_path = public as $$
declare rid bigint;
begin
  if not public.is_admin() then raise exception 'غير مصرح' using errcode = '42501'; end if;
  insert into public.revisions(label, doc, created_by)
    select left(p_label, 160), doc, auth.uid() from public.site_state where id = 'draft' returning id into rid;
  return rid;
end $$;

create or replace function public.restore_revision(p_id bigint)
returns int language plpgsql security definer set search_path = public as $$
declare v int; rdoc jsonb;
begin
  if not public.is_admin() then raise exception 'غير مصرح' using errcode = '42501'; end if;
  select doc into rdoc from public.revisions where id = p_id;
  if rdoc is null then raise exception 'النسخة غير موجودة'; end if;
  insert into public.revisions(label, doc, created_by)
    select 'قبل الاستعادة', doc, auth.uid() from public.site_state where id = 'draft';
  update public.site_state set doc = rdoc, version = version + 1, updated_at = now(), updated_by = auth.uid()
    where id = 'draft' returning version into v;
  return v;
end $$;

-- عدّاد الإساءة: للوظائف (service_role) فقط
create or replace function public.rate_hit(p_bucket text, p_limit int, p_window_seconds int)
returns boolean language plpgsql security definer set search_path = public as $$
declare w timestamptz := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
        h int;
begin
  delete from public.rate_limits where window_start < now() - interval '2 days';
  insert into public.rate_limits(bucket, window_start, hits) values (p_bucket, w, 1)
    on conflict (bucket, window_start) do update set hits = public.rate_limits.hits + 1
    returning hits into h;
  return h <= p_limit;
end $$;

-- النبضة: نشاط حقيقي خفيف يمنع إيقاف المشروع المجاني. لا تكتب أكثر من مرة كل 30 دقيقة.
create or replace function public.heartbeat_beat()
returns timestamptz language plpgsql security definer set search_path = public as $$
declare t timestamptz;
begin
  update public.heartbeat set last_seen = now(), beats = beats + 1
    where id = 1 and last_seen < now() - interval '30 minutes';
  select last_seen into t from public.heartbeat where id = 1;
  return t;
end $$;

revoke all on function public.save_draft(jsonb,int), public.publish_site(int,jsonb,jsonb,text),
  public.snapshot_draft(text), public.restore_revision(bigint), public.rate_hit(text,int,int),
  public.heartbeat_beat() from public, anon;
grant execute on function public.save_draft(jsonb,int), public.publish_site(int,jsonb,jsonb,text),
  public.snapshot_draft(text), public.restore_revision(bigint) to authenticated;
grant execute on function public.rate_hit(text,int,int) to service_role;
grant execute on function public.heartbeat_beat() to anon, authenticated, service_role;

-- ═══ 20261111000003_storage.sql ═══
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

-- ═══ 20261111000004_theme.sql ═══
-- المظهر والألوان: اعتماد لوحة ألوان مباشرةً على كل الصفحات، مع سجلّ للاستعادة.
create table public.theme_history (
  id bigint generated always as identity primary key,
  label text not null,
  theme jsonb not null,
  created_at timestamptz not null default now(),
  created_by uuid
);
alter table public.theme_history enable row level security;
revoke all on public.theme_history from anon;
create policy theme_history_admin on public.theme_history for select to authenticated using (public.is_admin());

create or replace function public.publish_theme(p_theme jsonb, p_label text default null)
returns int language plpgsql security definer set search_path = public as $$
declare k text; v text; old jsonb; pv int;
begin
  if not public.is_admin() then raise exception 'غير مصرح' using errcode = '42501'; end if;
  if jsonb_typeof(p_theme) <> 'object' then raise exception 'ألوان غير صالحة'; end if;
  for k, v in select key, value #>> '{}' from jsonb_each(p_theme) loop
    if k !~ '^[a-z][a-z-]{1,30}$' or v !~* '^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$' then
      raise exception 'قيمة لون غير صالحة: %', k;
    end if;
  end loop;
  select doc->'theme' into old from public.site_state where id = 'published';
  insert into public.theme_history(label, theme, created_by)
    values ('قبل: ' || coalesce(p_label, 'تغيير الألوان'), coalesce(old, '{}'::jsonb), auth.uid());
  update public.site_state set doc = jsonb_set(doc, '{theme}', p_theme), version = version + 1, updated_at = now(), updated_by = auth.uid()
    where id in ('draft', 'published');
  update public.public_content set doc = jsonb_set(doc, '{theme}', p_theme), version = version + 1, published_at = now()
    where id = 'site' returning version into pv;
  -- المنشور الكامل يتبع رقم إصدار المحتوى العام نفسه
  update public.site_state set version = greatest(version, pv) where id = 'published';
  return pv;
end $$;
revoke all on function public.publish_theme(jsonb, text) from public, anon;
grant execute on function public.publish_theme(jsonb, text) to authenticated;

-- ═══ 20261111000005_bootstrap.sql ═══
-- التهيئة الأولى من لوحة التحكم (استيراد المحتوى السابق دون كمبيوتر).
-- تعمل مرة واحدة فقط، عندما تكون قاعدة البيانات فارغة، ولحساب مدير فقط.
create or replace function public.bootstrap_site(p_doc jsonb, p_original jsonb, p_public jsonb, p_meta jsonb)
returns int language plpgsql security definer set search_path = public as $$
declare m jsonb;
begin
  if not public.is_admin() then raise exception 'غير مصرح' using errcode = '42501'; end if;
  if exists (select 1 from public.site_state) then
    raise exception 'المحتوى موجود بالفعل؛ لن تُكتب البيانات فوقه.' using errcode = 'PT409';
  end if;
  if jsonb_typeof(p_doc) <> 'object' or not (p_doc ? 'stories' and p_doc ? 'photos') then raise exception 'بنية غير صالحة'; end if;
  insert into public.site_state(id, doc, version, updated_by) values ('draft', p_doc, 1, auth.uid()), ('published', p_doc, 1, auth.uid());
  insert into public.public_content(id, doc, version) values ('site', p_public, 1);
  for m in select * from jsonb_array_elements(p_meta) loop
    insert into public.page_meta(path, lang, title, description, image, image_width, image_height, kind)
    values (m->>'path', m->>'lang', left(m->>'title', 200), left(coalesce(m->>'description',''), 400), m->>'image',
            (m->>'imageWidth')::int, (m->>'imageHeight')::int, coalesce(m->>'kind','page'))
    on conflict (path, lang) do nothing;
  end loop;
  insert into public.revisions(label, doc, created_by) values
    ('النصوص الأصلية قبل إعادة الصياغة (من الموقع السابق)', p_original, auth.uid()),
    ('أول نسخة بعد النقل', p_doc, auth.uid());
  return 1;
end $$;
revoke all on function public.bootstrap_site(jsonb, jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.bootstrap_site(jsonb, jsonb, jsonb, jsonb) to authenticated;

-- ═══ 20261113000006_members.sql ═══
-- العضوية الاختيارية للزوار.
-- العضو يستطيع فقط: إدارة اسمه الظاهر، ورؤية مشاركاته وحالتها، وسحبها.
-- لا يحصل أي عضو على صلاحية إدارة: الإدارة لا تُمنح إلا عبر grant_admin من محرر SQL.

create table if not exists public.members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 80),
  created_at timestamptz not null default now()
);
alter table public.members enable row level security;
revoke all on public.members from anon;
grant select, insert, update on public.members to authenticated;

drop policy if exists members_read on public.members;
create policy members_read on public.members for select to authenticated using (user_id = auth.uid() or public.is_admin());
drop policy if exists members_insert on public.members;
create policy members_insert on public.members for insert to authenticated with check (user_id = auth.uid());
drop policy if exists members_update on public.members;
create policy members_update on public.members for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

alter table public.submissions add column if not exists member_id uuid references auth.users(id) on delete set null;
create index if not exists submissions_member_idx on public.submissions (member_id);
alter table public.submissions drop constraint if exists submissions_status_check;
alter table public.submissions add constraint submissions_status_check
  check (status in ('uploading','pending','approved','rejected','archived','withdrawn'));

-- مشاركات العضو نفسه فقط، بأعمدة آمنة (دون ملاحظات الإدارة أو بصمة الاتصال)
create or replace function public.my_submissions()
returns table (id uuid, status text, title text, plant text, body text, lang text, photo_count int, created_at timestamptz, approved_at timestamptz)
language sql stable security definer set search_path = public as $$
  select s.id, s.status, s.title, s.plant, s.body, s.lang, coalesce(array_length(s.photo_paths, 1), 0), s.created_at, s.approved_at
  from public.submissions s
  where auth.uid() is not null and s.member_id = auth.uid() and s.status <> 'uploading'
  order by s.created_at desc;
$$;

-- سحب المشاركة: تختفي من الموقع فورًا، ويبقى السجل للإدارة
create or replace function public.withdraw_my_submission(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.submissions set status = 'withdrawn'
    where id = p_id and member_id = auth.uid() and status in ('pending','approved');
  if not found then raise exception 'لا يمكن سحب هذه المشاركة' using errcode = '42501'; end if;
end $$;

-- قائمة الأعضاء للإدارة فقط (البريد من جدول المصادقة)
create or replace function public.admin_members()
returns table (user_id uuid, display_name text, email text, created_at timestamptz, last_sign_in_at timestamptz, submissions int)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'غير مصرح' using errcode = '42501'; end if;
  return query
    select u.id, m.display_name, u.email::text, u.created_at, u.last_sign_in_at,
           (select count(*)::int from public.submissions s where s.member_id = u.id and s.status <> 'uploading')
    from auth.users u
    left join public.members m on m.user_id = u.id
    where not exists (select 1 from public.admins a where a.user_id = u.id)
    order by u.created_at desc;
end $$;

revoke all on function public.my_submissions(), public.withdraw_my_submission(uuid), public.admin_members() from public, anon;
grant execute on function public.my_submissions(), public.withdraw_my_submission(uuid), public.admin_members() to authenticated;
-- عدّاد زيارات بسيط يحترم الخصوصية: لا عناوين IP ولا معرّفات ولا ملفات تعريف.
-- كل صف = يوم + صفحة + لغة + عدد. الزائر يُحسب مرة واحدة لكل صفحة في الجلسة (من المتصفح).
create table if not exists public.page_views (
  day   date not null default (now() at time zone 'Asia/Hebron')::date,
  path  text not null,
  lang  text not null default 'ar',
  views int  not null default 0,
  primary key (day, path, lang)
);
alter table public.page_views enable row level security;
-- لا سياسات: القراءة والكتابة عبر الدوال فقط.
revoke all on public.page_views from anon, authenticated;

-- زيارات فريدة تقريبية لليوم (زائر = جلسة متصفح) دون أي بيانات شخصية.
create table if not exists public.site_visits (
  day    date primary key default (now() at time zone 'Asia/Hebron')::date,
  visits int not null default 0
);
alter table public.site_visits enable row level security;
revoke all on public.site_visits from anon, authenticated;

create or replace function public.track_view(p_path text, p_lang text default 'ar', p_new_visit boolean default false)
returns void language plpgsql security definer set search_path = public as $$
declare d date := (now() at time zone 'Asia/Hebron')::date; p text;
begin
  p := left(coalesce(p_path, '/'), 160);
  if p !~ '^/[A-Za-z0-9/_%.\-]*$' or p like '/admin%' or p like '/preview%' then return; end if;
  if p_lang not in ('ar', 'en') then p_lang := 'ar'; end if;
  insert into public.page_views(day, path, lang, views) values (d, p, p_lang, 1)
    on conflict (day, path, lang) do update set views = public.page_views.views + 1;
  if p_new_visit then
    insert into public.site_visits(day, visits) values (d, 1)
      on conflict (day) do update set visits = public.site_visits.visits + 1;
  end if;
end $$;
revoke all on function public.track_view(text, text, boolean) from public;
grant execute on function public.track_view(text, text, boolean) to anon, authenticated;

-- ملخّص للإدارة فقط
create or replace function public.admin_visits(p_days int default 30)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare d date := (now() at time zone 'Asia/Hebron')::date; n int := greatest(1, least(coalesce(p_days, 30), 366));
begin
  if not public.is_admin() then raise exception 'غير مصرح' using errcode = '42501'; end if;
  return jsonb_build_object(
    'today_visits', coalesce((select visits from site_visits where day = d), 0),
    'today_views',  coalesce((select sum(views) from page_views where day = d), 0),
    'week_visits',  coalesce((select sum(visits) from site_visits where day > d - 7), 0),
    'month_visits', coalesce((select sum(visits) from site_visits where day > d - 30), 0),
    'total_visits', coalesce((select sum(visits) from site_visits), 0),
    'total_views',  coalesce((select sum(views) from page_views), 0),
    'en_share',     coalesce((select round(100.0 * sum(views) filter (where lang = 'en') / nullif(sum(views), 0)) from page_views where day > d - n), 0),
    'daily', coalesce((select jsonb_agg(jsonb_build_object('day', g::date, 'visits', coalesce(v.visits, 0)) order by g)
                         from generate_series(d - (n - 1), d, interval '1 day') g
                         left join site_visits v on v.day = g::date), '[]'::jsonb),
    'top', coalesce((select jsonb_agg(t) from (
                       select path, sum(views)::int as views from page_views where day > d - n
                       group by path order by sum(views) desc limit 10) t), '[]'::jsonb)
  );
end $$;
revoke all on function public.admin_visits(int) from public;
grant execute on function public.admin_visits(int) to authenticated;
