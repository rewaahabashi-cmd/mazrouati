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
