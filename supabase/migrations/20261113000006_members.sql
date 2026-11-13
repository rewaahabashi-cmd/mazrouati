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
