import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase.ts';
import { useStore, friendly } from '../store.tsx';
import { Setup } from '../Setup.tsx';

function download(name: string, data: string, type = 'application/json') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([data], { type }));
  a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
const stamp = () => new Date().toISOString().slice(0, 10);

export function Backup() {
  const { doc, reload, toast } = useStore();
  const [revs, setRevs] = useState<{ id: number; label: string; created_at: string }[]>([]);
  const load = async () => { const { data } = await supabase.from('revisions').select('id,label,created_at').order('id', { ascending: false }).limit(40); setRevs(data || []); };
  useEffect(() => { load(); }, []);

  const exportAll = async () => {
    const [pub, media, subs, comments, messages, themes] = await Promise.all([
      supabase.from('site_state').select('doc,version,updated_at').eq('id', 'published').maybeSingle(),
      supabase.from('media').select('*').order('id'),
      supabase.from('submissions').select('*'), supabase.from('comments').select('*'), supabase.from('messages').select('*'),
      supabase.from('theme_history').select('*'),
    ]);
    const err = [pub, media, subs, comments, messages, themes].find((r) => r.error)?.error;
    if (err) { toast(friendly(err)); return; }
    download(`mazrouati-backup-${stamp()}.json`, JSON.stringify({
      exported_at: new Date().toISOString(), note: 'نسخة احتياطية للمحتوى والبيانات. الملفات (الصور) نفسها تُنسخ بأداة النسخ الاحتياطي الكامل؛ راجعي الدليل.',
      draft: doc, published: pub.data, media: media.data, submissions: subs.data, comments: comments.data, messages: messages.data, theme_history: themes.data,
    }, null, 1));
  };
  const manifest = async (fmt: 'json' | 'csv') => {
    const { data, error } = await supabase.from('media').select('id,original_name,original_status,original_path,original_sha256,original_bytes,web_path,web_sha256,width,height,source,created_at').order('id');
    if (error || !data) { toast(friendly(error)); return; }
    const rows = data.map((m: any) => ({ ...m, title_ar: doc.photos.find((p) => p.id === m.id)?.title.ar || '', story: doc.photos.find((p) => p.id === m.id)?.storyId || '', status: doc.photos.find((p) => p.id === m.id)?.status || 'غير مستخدمة' }));
    if (fmt === 'json') download(`mazrouati-media-${stamp()}.json`, JSON.stringify(rows, null, 1));
    else {
      const cols = Object.keys(rows[0] || {});
      const esc = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;
      download(`mazrouati-media-${stamp()}.csv`, '﻿' + [cols.join(','), ...rows.map((r: any) => cols.map((c) => esc(r[c])).join(','))].join('\n'), 'text/csv');
    }
  };
  const restore = async (id: number, label: string) => {
    if (!confirm(`استعادة «${label}» إلى المسودة؟ تُحفظ المسودة الحالية أولًا كنسخة يمكن الرجوع إليها. لن يتغيّر الموقع المنشور حتى تنشري.`)) return;
    const { error } = await supabase.rpc('restore_revision', { p_id: id });
    if (error) toast(friendly(error)); else { await reload(); await load(); toast('استُعيدت النسخة إلى المسودة. راجعيها ثم انشري.'); }
  };
  const snapshot = async () => {
    const label = prompt('اسم النسخة:', 'نسخة يدوية ' + stamp()); if (!label) return;
    const { error } = await supabase.rpc('snapshot_draft', { p_label: label });
    if (error) toast(friendly(error)); else { load(); toast('حُفظت نسخة من المسودة الحالية (المحفوظة في قاعدة البيانات).'); }
  };
  return (
    <>
      <h1>النسخ والتصدير</h1>
      <p className="lead">صدّري المحتوى وبيان الوسائط في أي وقت، واستعيدي نسخًا سابقة من المحتوى.</p>
      <div className="card">
        <h2>تصدير</h2>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className="b primary" onClick={exportAll}>تنزيل نسخة احتياطية كاملة للمحتوى (JSON)</button>
          <button className="b" onClick={() => manifest('csv')}>بيان الوسائط (CSV)</button>
          <button className="b" onClick={() => manifest('json')}>بيان الوسائط (JSON)</button>
        </div>
        <p className="sub" style={{ marginTop: 12 }}>تشمل النسخة: المسودة، المنشور، سجل الصور، المشاركات والتعليقات والرسائل (وفيها بُرد خاصة — احفظي الملف في مكان آمن). الصور نفسها تُنسخ بأداة «npm run backup» من كمبيوتر، كما في الدليل.</p>
      </div>
      <Setup mode="originals" onDone={() => toast('اكتمل استكمال الأصول.')} />
      <div className="card">
        <h2>نسخ المحتوى السابقة</h2>
        <p className="sub">تُحفظ نسخة تلقائيًا قبل كل نشر وقبل كل استعادة. ومن بينها «النصوص الأصلية قبل إعادة الصياغة» من الموقع السابق.</p>
        <button className="b" onClick={snapshot} style={{ marginBottom: 12 }}>حفظ نسخة من المسودة الآن</button>
        <div className="list">
          {revs.map((r) => (
            <div className="row" key={r.id}>
              <div className="grow"><div className="t">{r.label}</div><div className="m">{new Date(r.created_at).toLocaleString('ar-PS-u-nu-latn', { dateStyle: 'medium', timeStyle: 'short' })}</div></div>
              <button className="b small" onClick={() => restore(r.id, r.label)}>استعادة إلى المسودة</button>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
