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
