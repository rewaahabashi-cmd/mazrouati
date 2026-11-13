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
