import { useRef, useState } from 'react';
import type { Photo } from '../../lib/types.ts';
import { useStore, friendly } from '../store.tsx';
import { LField, Field, thumbSrc, uploadPhoto, useMediaFacts, downloadOriginal, ALLOWED } from '../kit.tsx';
import { placePhoto } from './Stories.tsx';
import { mediaUrl } from '../../lib/supabase.ts';

export function Photos() {
  const { doc, update, toast } = useStore();
  const media = useMediaFacts();
  const [sel, setSel] = useState<string | null>(null);
  const [filter, setFilter] = useState('all');
  const [q, setQ] = useState('');
  const [uploading, setUploading] = useState('');
  const [target, setTarget] = useState({ story: '', stage: '' });
  const input = useRef<HTMLInputElement>(null);
  const stories = new Map(doc.stories.map((s) => [s.id, s]));

  const list = doc.photos.filter((p) => {
    if (filter === 'archived') return p.status === 'archived';
    if (p.status === 'archived') return false;
    if (filter === 'review') return p.review.needed;
    if (filter === 'missing') return media.rows[p.id]?.original_status === 'missing';
    if (filter === 'nostory') return !p.storyId;
    if (filter === 'en') return p.enStatus === 'needs_review';
    if (filter.startsWith('s:')) return p.storyId === filter.slice(2);
    return true;
  }).filter((p) => !q || (p.id + p.title.ar + p.title.en).toLowerCase().includes(q.toLowerCase()));

  const onFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    let added = 0;
    for (const [i, file] of Array.from(files).entries()) {
      try {
        const r = await uploadPhoto(file, (s) => setUploading(`(${i + 1}/${files.length}) ${file.name}: ${s}`));
        update((d) => {
          const p: Photo = {
            id: r.id, storyId: null, period: 'growing', title: { ar: file.name.replace(/\.[^.]+$/, ''), en: '' }, alt: { ar: '', en: '' },
            date: { kind: 'unknown', value: '', source: '' }, review: { needed: false, reason: '' }, status: 'published', order: d.photos.length,
            focal: '50% 50%', width: r.width, height: r.height, src: r.src, variants: r.variants, og: r.og, enStatus: 'needs_review',
          };
          d.photos.push(p);
          d.gallery.order.push(p.id);
          if (target.story && target.stage) placePhoto(d, p.id, target.story, target.stage);
        });
        added++; setSel(r.id);
      } catch (e) { toast(`${file.name}: ${friendly(e)}`); }
    }
    setUploading(''); media.reload();
    if (added) toast(`رُفعت ${added} صورة. أكملي وصفها ثم احفظي المسودة.`);
    if (input.current) input.current.value = '';
  };

  const photo = doc.photos.find((p) => p.id === sel);
  const tStory = stories.get(target.story);
  return (
    <>
      <h1>الصور</h1>
      <p className="lead">يُحفظ الأصل كما هو في مساحة خاصة، وتُنشأ له نسخ عرض أخف للهاتف. إخفاء صورة أو أرشفتها لا يحذف أصلها أبدًا.</p>
      <div className="card">
        <h2>رفع صور جديدة</h2>
        <div className="grid3">
          <Field label="ربطها بحكاية (اختياري)"><select value={target.story} onChange={(e) => setTarget({ story: e.target.value, stage: stories.get(e.target.value)?.stages[0]?.id || '' })}><option value="">بدون</option>{doc.stories.map((s) => <option key={s.id} value={s.id}>{s.plant.ar || s.title.ar}</option>)}</select></Field>
          <Field label="المرحلة"><select value={target.stage} disabled={!tStory} onChange={(e) => setTarget({ ...target, stage: e.target.value })}>{tStory?.stages.map((st, i) => <option key={st.id} value={st.id}>{st.title.ar || `المرحلة ${i + 1}`}</option>)}</select></Field>
          <Field label="الملفات" help="JPG أو PNG أو WebP، حتى 30 ميغابايت للأصل."><input ref={input} type="file" accept={ALLOWED.join(',')} multiple onChange={(e) => onFiles(e.target.files)} disabled={!!uploading} /></Field>
        </div>
        {uploading && <div className="notice">{uploading}</div>}
      </div>
      <div className="split">
        <div className="side card">
          <div className="f"><input placeholder="بحث" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <div className="f"><select value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="all">كل الصور المعروضة</option><option value="review">هوية غير مؤكدة</option><option value="nostory">بلا حكاية</option>
            <option value="en">الإنجليزية تحتاج مراجعة</option><option value="missing">الأصل بانتظار الرفع</option><option value="archived">المؤرشفة</option>
            {doc.stories.map((s) => <option key={s.id} value={'s:' + s.id}>حكاية: {s.plant.ar || s.title.ar}</option>)}
          </select></div>
          <div className="thumbs">
            {list.map((p) => (
              <button key={p.id} className={'thumb' + (p.id === sel ? ' on' : '')} onClick={() => setSel(p.id)} title={p.title.ar}>
                <img src={thumbSrc(p)} alt="" loading="lazy" />
                {p.review.needed && <span className="flag pill warn">؟</span>}
                <span className="lbl">{p.id} · {p.title.ar}</span>
              </button>
            ))}
          </div>
        </div>
        <div>{photo ? <PhotoEditor key={photo.id} photo={photo} facts={media.rows[photo.id]} /> : <div className="card"><p>اختاري صورة لتعديل وصفها وربطها.</p></div>}</div>
      </div>
    </>
  );
}

function PhotoEditor({ photo, facts }: { photo: Photo; facts?: { original_status: string; original_name: string; original_path: string | null } }) {
  const { doc, update, toast } = useStore();
  const set = (fn: (p: Photo) => void) => update((d) => { const p = d.photos.find((x) => x.id === photo.id); if (p) fn(p); });
  const story = doc.stories.find((s) => s.id === photo.storyId);
  const stage = story?.stages.find((st) => st.photoIds.includes(photo.id));
  const inGallery = doc.gallery.order.includes(photo.id);
  return (
    <div className="card">
      <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', marginBottom: 14 }}>
        <img src={mediaUrl(photo.variants[1]?.path || photo.variants[0]?.path || photo.src)} alt="" style={{ maxHeight: 260, maxWidth: '100%', borderRadius: 10, background: 'var(--mat)' }} />
        <div style={{ flex: 1, minWidth: 200, fontSize: '.88rem' }}>
          <p><b>{photo.id}</b> · {photo.width}×{photo.height}</p>
          <p>الاسم الأصلي: <span dir="ltr">{facts?.original_name || '—'}</span></p>
          <p>الأصل: {facts?.original_status === 'present' ? <span className="pill ok">محفوظ</span> : <span className="pill warn">بانتظار الرفع</span>}</p>
          {facts?.original_path && <button className="b small" onClick={() => downloadOriginal(facts.original_path!, facts.original_name).catch((e) => toast(friendly(e)))}>تنزيل الأصل</button>}
        </div>
      </div>
      <LField label="عنوان الصورة" value={photo.title} onChange={(v) => set((p) => { p.title = v; })} enStatus={photo.enStatus} />
      <LField label="الوصف البديل (لمن لا يرى الصورة)" value={photo.alt} onChange={(v) => set((p) => { p.alt = v; })} multiline />
      <div className="grid3">
        <Field label="الحكاية">
          <select value={photo.storyId || ''} onChange={(e) => update((d) => {
            const sid = e.target.value;
            if (!sid) { for (const s of d.stories) for (const st of s.stages) st.photoIds = st.photoIds.filter((x) => x !== photo.id); const p = d.photos.find((x) => x.id === photo.id); if (p) p.storyId = null; return; }
            const s = d.stories.find((x) => x.id === sid)!;
            if (!s.stages.length) s.stages.push({ id: 'stage-1', title: { ar: '', en: '' }, body: { ar: '', en: '' }, photoIds: [] });
            placePhoto(d, photo.id, sid, s.stages[0].id);
          })}>
            <option value="">بلا حكاية</option>{doc.stories.map((s) => <option key={s.id} value={s.id}>{s.plant.ar || s.title.ar}</option>)}
          </select>
        </Field>
        <Field label="المرحلة">
          <select value={stage?.id || ''} disabled={!story} onChange={(e) => update((d) => placePhoto(d, photo.id, story!.id, e.target.value))}>
            {story?.stages.map((st, i) => <option key={st.id} value={st.id}>{st.title.ar || `المرحلة ${i + 1}`}</option>)}
          </select>
        </Field>
        <Field label="الفترة"><select value={photo.period} onChange={(e) => set((p) => { p.period = e.target.value as Photo['period']; })}>
          <option value="before">قبل الحرب</option><option value="war">أثناء الحرب</option><option value="growing">ما زلت أزرع</option><option value="unknown">غير محددة</option>
        </select></Field>
      </div>
      <div className="grid3">
        <Field label="نوع التاريخ" help="الموثّق: تعرفينه يقينًا. التقريبي: مستدل عليه (مثل اسم الملف).">
          <select value={photo.date.kind} onChange={(e) => set((p) => { p.date.kind = e.target.value as Photo['date']['kind']; })}>
            <option value="documented">موثّق</option><option value="inferred">تقريبي</option><option value="unknown">غير معروف</option>
          </select>
        </Field>
        <Field label="التاريخ"><input type="date" value={photo.date.value} disabled={photo.date.kind === 'unknown'} onChange={(e) => set((p) => { p.date.value = e.target.value; })} /></Field>
        <Field label="مصدر التاريخ"><input value={photo.date.source} onChange={(e) => set((p) => { p.date.source = e.target.value; })} /></Field>
      </div>
      <div className="grid3">
        <Field label="هوية النبات"><select value={photo.review.needed ? '1' : '0'} onChange={(e) => set((p) => { p.review.needed = e.target.value === '1'; })}><option value="0">مؤكدة</option><option value="1">تحتاج تأكيدًا</option></select></Field>
        <Field label="الترجمة"><select value={photo.enStatus} onChange={(e) => set((p) => { p.enStatus = e.target.value as Photo['enStatus']; })}><option value="needs_review">تحتاج مراجعة</option><option value="reviewed">راجعتُها</option></select></Field>
        <Field label="في المعرض"><select value={inGallery ? '1' : '0'} onChange={(e) => update((d) => { d.gallery.order = d.gallery.order.filter((x) => x !== photo.id); if (e.target.value === '1') d.gallery.order.push(photo.id); })}><option value="1">نعم</option><option value="0">لا</option></select></Field>
      </div>
      <Field label="ملاحظة المراجعة (داخلية)"><textarea value={photo.review.reason} onChange={(e) => set((p) => { p.review.reason = e.target.value; })} /></Field>
      <button className="b danger" onClick={() => set((p) => { p.status = p.status === 'archived' ? 'published' : 'archived'; })}>{photo.status === 'archived' ? 'إعادة إظهار الصورة' : 'أرشفة (إخفاء من الموقع)'}</button>
      <span style={{ marginInlineStart: 10, fontSize: '.82rem', color: 'var(--text-soft)' }}>الأصل لا يُحذف أبدًا من هنا.</span>
    </div>
  );
}
