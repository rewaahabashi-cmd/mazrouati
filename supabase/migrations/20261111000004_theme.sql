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
