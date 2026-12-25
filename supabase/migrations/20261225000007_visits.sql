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
