import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase.ts';
import { useStore, friendly } from '../store.tsx';
import { processImage } from '../kit.tsx';

type Tab = 'submissions' | 'comments' | 'messages' | 'members';
const fmt = (d: string) => new Date(d).toLocaleString('ar-PS-u-nu-latn', { dateStyle: 'medium', timeStyle: 'short' });

export function Inbox({ onChange }: { onChange: () => void }) {
  const [tab, setTab] = useState<Tab>('submissions');
  const [status, setStatus] = useState('pending');
  useEffect(() => { setStatus(tab === 'messages' ? 'new' : 'pending'); }, [tab]);
  return (
    <>
      <h1>المشاركات والرسائل</h1>
      <p className="lead">لا يظهر شيء للزوار قبل موافقتك. البريد الإلكتروني للمشاركين يبقى هنا فقط ولا يُعرض في الموقع.</p>
      <div className="tabs">
        {([['submissions', 'حكايات الزوار'], ['comments', 'التعليقات'], ['messages', 'الرسائل'], ['members', 'الأعضاء']] as const).map(([id, l]) => <button key={id} className={'b' + (tab === id ? ' dark' : '')} onClick={() => setTab(id)}>{l}</button>)}
      </div>
      {tab !== 'members' && <div className="tabs">
        {(tab === 'messages' ? [['new', 'جديدة'], ['read', 'مقروءة'], ['archived', 'مؤرشفة']] : [['pending', 'بانتظار المراجعة'], ['approved', 'معتمدة'], ['rejected', 'مرفوضة'], ...(tab === 'submissions' ? [['archived', 'مؤرشفة'], ['withdrawn', 'سحبها أصحابها']] : [])]).map(([id, l]) => (
          <button key={id} className={'b small' + (status === id ? ' dark' : '')} onClick={() => setStatus(id)}>{l}</button>
        ))}
      </div>}
      {tab === 'submissions' && <Submissions status={status} onChange={onChange} />}
      {tab === 'comments' && <CommentsAdmin status={status} onChange={onChange} />}
      {tab === 'messages' && <Messages status={status} onChange={onChange} />}
      {tab === 'members' && <Members />}
    </>
  );
}

function Submissions({ status, onChange }: { status: string; onChange: () => void }) {
  const { toast } = useStore();
  const [rows, setRows] = useState<any[]>([]);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState('');
  const load = async () => {
    const { data, error } = await supabase.from('submissions').select('*').eq('status', status).order('created_at', { ascending: false }).limit(100);
    if (error) { toast(friendly(error)); return; }
    setRows(data || []);
    const paths = (data || []).flatMap((r: any) => r.photo_paths);
    if (paths.length) {
      const { data: signed } = await supabase.storage.from('submissions').createSignedUrls(paths, 600);
      setUrls(Object.fromEntries((signed || []).map((s: any) => [s.path, s.signedUrl])));
    }
  };
  useEffect(() => { load(); }, [status]);

  const approve = async (r: any) => {
    setBusy(r.id);
    try {
      const out: { path: string; width: number; height: number }[] = [];
      for (const [i, p] of r.photo_paths.entries()) {
        const { data: blob, error } = await supabase.storage.from('submissions').download(p);
        if (error || !blob) throw error || new Error('تعذّر تنزيل الصورة');
        // إعادة الترميز تزيل بيانات EXIF (ومنها الموقع الجغرافي) قبل العرض العام
        const img = await processImage(new File([blob], 'x', { type: blob.type }));
        const v = img.variants[img.variants.length - 1];
        const path = `community/${r.id}/${i + 1}.webp`;
        const up = await supabase.storage.from('media-web').upload(path, v.blob, { contentType: 'image/webp', cacheControl: '31536000', upsert: true });
        if (up.error) throw up.error;
        out.push({ path, width: v.w, height: Math.round(v.w * img.height / img.width) });
      }
      const { error } = await supabase.from('submissions').update({ status: 'approved', public_photos: out, approved_at: new Date().toISOString() }).eq('id', r.id);
      if (error) throw error;
      toast('اعتُمدت الحكاية وظهرت في صفحة «من مزروعاتكم».');
      load(); onChange();
    } catch (e) { toast(friendly(e)); }
    setBusy('');
  };
  const setStatus = async (r: any, s: string) => {
    const patch: any = { status: s }; if (s !== 'approved') patch.approved_at = null;
    const { error } = await supabase.from('submissions').update(patch).eq('id', r.id);
    if (error) toast(friendly(error)); else { load(); onChange(); }
  };
  if (!rows.length) return <div className="card"><p className="sub" style={{ margin: 0 }}>لا توجد مشاركات هنا.</p></div>;
  return (
    <>
      {rows.map((r) => (
        <div className="inbox-item" key={r.id}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
            <h3 style={{ margin: 0 }}>{r.title}</h3><span className="pill">{fmt(r.created_at)}</span>
          </div>
          <p style={{ margin: '6px 0' }}>من: <b>{r.display_name}</b>{r.member_id && <span className="pill" style={{ marginInlineStart: 8 }}>عضو مسجّل</span>}{r.plant && <> · النبات: {r.plant}</>} · اللغة: {r.lang === 'ar' ? 'العربية' : 'English'}</p>
          <span className="private">🔒 بريد خاص: <a href={`mailto:${r.email}`} dir="ltr">{r.email}</a></span>
          <p style={{ whiteSpace: 'pre-line', marginTop: 10 }} dir={r.lang === 'ar' ? 'rtl' : 'ltr'}>{r.body}</p>
          {r.photo_paths.length > 0 && <div className="pics">{r.photo_paths.map((p: string) => urls[p] && <a key={p} href={urls[p]} target="_blank" rel="noopener"><img src={urls[p]} alt="" /></a>)}</div>}
          <p style={{ fontSize: '.8rem', color: 'var(--text-soft)' }}>إقرار الحقوق: {r.consent ? 'نعم' : 'لا'} — «{r.consent_text}»</p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {r.status === 'withdrawn' && <p className="sub" style={{ margin: 0 }}>سحب صاحب الحكاية موافقته على النشر؛ لا يمكن إعادة نشرها إلا بطلب منه.</p>}
            {r.status !== 'approved' && r.status !== 'withdrawn' && <button className="b primary" disabled={busy === r.id} onClick={() => approve(r)}>{busy === r.id ? 'جارٍ الاعتماد…' : 'اعتماد ونشر'}</button>}
            {r.status === 'approved' && <button className="b" onClick={() => setStatus(r, 'archived')}>إخفاء من الموقع</button>}
            {r.status === 'pending' && <button className="b danger" onClick={() => setStatus(r, 'rejected')}>رفض</button>}
            {(r.status === 'rejected' || r.status === 'archived') && <button className="b" onClick={() => setStatus(r, 'pending')}>إرجاع للمراجعة</button>}
          </div>
        </div>
      ))}
    </>
  );
}

function CommentsAdmin({ status, onChange }: { status: string; onChange: () => void }) {
  const { doc, toast } = useStore();
  const [rows, setRows] = useState<any[]>([]);
  const load = async () => {
    const { data, error } = await supabase.from('comments').select('*').eq('status', status).order('created_at', { ascending: false }).limit(200);
    if (error) toast(friendly(error)); else setRows(data || []);
  };
  useEffect(() => { load(); }, [status]);
  const act = async (id: string, s: string | null) => {
    const q = s ? supabase.from('comments').update({ status: s, approved_at: s === 'approved' ? new Date().toISOString() : null }).eq('id', id) : supabase.from('comments').delete().eq('id', id);
    const { error } = await q; if (error) toast(friendly(error)); else { load(); onChange(); }
  };
  if (!rows.length) return <div className="card"><p className="sub" style={{ margin: 0 }}>لا توجد تعليقات هنا.</p></div>;
  return (
    <>
      {rows.map((c) => (
        <div className="inbox-item" key={c.id}>
          <p style={{ margin: 0 }}><b>{c.display_name}</b> على «{doc.stories.find((s) => s.id === c.story_id)?.title.ar || c.story_id}» · <span className="pill">{fmt(c.created_at)}</span></p>
          {c.email && <span className="private">🔒 <span dir="ltr">{c.email}</span></span>}
          <p style={{ whiteSpace: 'pre-line' }}>{c.body}</p>
          <div style={{ display: 'flex', gap: 8 }}>
            {c.status !== 'approved' && <button className="b primary" onClick={() => act(c.id, 'approved')}>اعتماد</button>}
            {c.status !== 'rejected' && <button className="b" onClick={() => act(c.id, 'rejected')}>{c.status === 'approved' ? 'إخفاء' : 'رفض'}</button>}
            <button className="b danger" onClick={() => confirm('حذف التعليق نهائيًا؟') && act(c.id, null)}>حذف</button>
          </div>
        </div>
      ))}
    </>
  );
}

function Messages({ status, onChange }: { status: string; onChange: () => void }) {
  const { toast } = useStore();
  const [rows, setRows] = useState<any[]>([]);
  const load = async () => {
    const { data, error } = await supabase.from('messages').select('*').eq('status', status).order('created_at', { ascending: false }).limit(200);
    if (error) toast(friendly(error)); else setRows(data || []);
  };
  useEffect(() => { load(); }, [status]);
  const set = async (id: string, s: string) => { const { error } = await supabase.from('messages').update({ status: s }).eq('id', id); if (error) toast(friendly(error)); else { load(); onChange(); } };
  if (!rows.length) return <div className="card"><p className="sub" style={{ margin: 0 }}>لا توجد رسائل هنا.</p></div>;
  return (
    <>
      {rows.map((m) => (
        <div className="inbox-item" key={m.id}>
          <p style={{ margin: 0 }}><b>{m.name}</b> · <a href={`mailto:${m.email}?subject=${encodeURIComponent('رد: ' + (m.subject || 'رسالتك إلى مزروعاتي'))}`} dir="ltr">{m.email}</a> · <span className="pill">{fmt(m.created_at)}</span></p>
          {m.subject && <p style={{ margin: '6px 0 0', fontWeight: 600 }}>{m.subject}</p>}
          <p style={{ whiteSpace: 'pre-line' }} dir={m.lang === 'ar' ? 'rtl' : 'ltr'}>{m.body}</p>
          <div style={{ display: 'flex', gap: 8 }}>
            <a className="b primary" href={`mailto:${m.email}?subject=${encodeURIComponent('رد: ' + (m.subject || 'رسالتك إلى مزروعاتي'))}`}>الرد بالبريد</a>
            {m.status === 'new' && <button className="b" onClick={() => set(m.id, 'read')}>تمّت القراءة</button>}
            {m.status !== 'archived' && <button className="b" onClick={() => set(m.id, 'archived')}>أرشفة</button>}
            {m.status === 'archived' && <button className="b" onClick={() => set(m.id, 'read')}>إلغاء الأرشفة</button>}
          </div>
        </div>
      ))}
    </>
  );
}

function Members() {
  const { toast } = useStore();
  const [rows, setRows] = useState<any[] | null>(null);
  useEffect(() => {
    supabase.rpc('admin_members').then(({ data, error }) => { if (error) toast(friendly(error)); setRows(data || []); });
  }, []);
  if (!rows) return <div className="card"><p className="sub" style={{ margin: 0 }}>جارٍ التحميل…</p></div>;
  return (
    <div className="card">
      <p className="sub">العضوية اختيارية للزوار: تتيح للعضو متابعة مشاركاته وسحبها فقط، ولا تمنح أي صلاحية إدارة. لحذف عضو أو إيقافه: Supabase ← Authentication ← Users.</p>
      {rows.length === 0 ? <p className="sub" style={{ margin: 0 }}>لا يوجد أعضاء بعد.</p> : (
        <table className="tbl">
          <thead><tr><th>الاسم</th><th>البريد (خاص)</th><th>انضم</th><th>آخر دخول</th><th>المشاركات</th></tr></thead>
          <tbody>{rows.map((m) => (
            <tr key={m.user_id}><td>{m.display_name || '—'}</td><td dir="ltr">{m.email}</td><td>{fmt(m.created_at)}</td><td>{m.last_sign_in_at ? fmt(m.last_sign_in_at) : '—'}</td><td>{m.submissions}</td></tr>
          ))}</tbody>
        </table>
      )}
    </div>
  );
}
