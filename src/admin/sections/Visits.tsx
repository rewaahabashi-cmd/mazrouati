import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase.ts';

interface Data {
  today_visits: number; today_views: number; week_visits: number; month_visits: number;
  total_visits: number; total_views: number; en_share: number;
  daily: { day: string; visits: number }[]; top: { path: string; views: number }[];
}

const NAMES: Record<string, string> = {
  '/': 'الرئيسية', '/chapter/before': 'قبل الحرب', '/chapter/war': 'أثناء الحرب', '/growing': 'ما زلت أزرع',
  '/gallery': 'المعرض', '/about': 'عن مزروعاتي', '/community': 'من مزروعاتكم', '/contact': 'اتصل بنا', '/account': 'حسابي',
};

export function Visits() {
  const [d, setD] = useState<Data | null>(null);
  const [err, setErr] = useState(false);
  useEffect(() => {
    supabase.rpc('admin_visits', { p_days: 30 }).then(({ data, error }) => { if (error) setErr(true); else setD(data as Data); });
  }, []);
  if (err) return <div className="card"><h2>الزوار</h2><p>تعذّر تحميل أرقام الزيارات الآن.</p></div>;
  if (!d) return <div className="card"><h2>الزوار</h2><p>جارٍ التحميل…</p></div>;
  const max = Math.max(1, ...d.daily.map((x) => x.visits));
  const name = (p: string) => NAMES[p] || (p.startsWith('/story/') ? 'حكاية: ' + decodeURIComponent(p.slice(7)) : p);
  return (
    <div className="card">
      <h2>الزوار</h2>
      <div className="stats">
        <div className="stat"><b>{d.today_visits}</b><span>زيارة اليوم</span></div>
        <div className="stat"><b>{d.week_visits}</b><span>زيارة آخر ٧ أيام</span></div>
        <div className="stat"><b>{d.month_visits}</b><span>زيارة آخر ٣٠ يومًا</span></div>
        <div className="stat"><b>{d.total_views}</b><span>مشاهدة صفحات منذ البداية</span></div>
      </div>
      <div className="visits-bars" role="img" aria-label="الزيارات اليومية لآخر ٣٠ يومًا">
        {d.daily.map((x) => (
          <div key={x.day} className="vb" title={`${x.day}: ${x.visits}`}>
            <i style={{ height: `${Math.max(2, (x.visits / max) * 100)}%` }} />
          </div>
        ))}
      </div>
      <p className="hint">آخر ٣٠ يومًا · {d.en_share}% من المشاهدات بالإنجليزية</p>
      {d.top.length > 0 && (
        <>
          <h3>الصفحات الأكثر قراءة</h3>
          <ol className="visits-top">
            {d.top.map((t) => <li key={t.path}><span>{name(t.path)}</span><b>{t.views}</b></li>)}
          </ol>
        </>
      )}
      <p className="hint">الزيارة = متصفح زار الموقع في يوم ما. لا تُحفظ أي بيانات شخصية عن الزوار، وزياراتك أنتِ من هذا الجهاز لا تُحسب.</p>
    </div>
  );
}
