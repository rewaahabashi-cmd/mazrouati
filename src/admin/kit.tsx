import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { L, Photo, SiteDoc } from '../lib/types.ts';
import { mediaUrl, supabase } from '../lib/supabase.ts';

/* حقل ثنائي اللغة: العربية والإنجليزية جنبًا إلى جنب */
export function LField({ label, value, onChange, multiline, tall, help, enStatus }: {
  label: string; value: L | undefined; onChange: (v: L) => void; multiline?: boolean; tall?: boolean; help?: string; enStatus?: 'needs_review' | 'reviewed';
}) {
  const v = value || { ar: '', en: '' };
  const Input = multiline ? 'textarea' : 'input';
  return (
    <div className="f">
      <div className="lab">{label}{enStatus === 'needs_review' && <span className="pill warn">الإنجليزية تحتاج مراجعة</span>}</div>
      <div className="bi">
        <div><span className="tag">العربية</span><Input className={tall ? 'tall' : ''} value={v.ar} dir="rtl" onChange={(e: any) => onChange({ ...v, ar: e.target.value })} /></div>
        <div><span className="tag">English</span><Input className={'en ' + (tall ? 'tall' : '')} value={v.en} dir="ltr" lang="en" onChange={(e: any) => onChange({ ...v, en: e.target.value })} /></div>
      </div>
      {help && <span className="help">{help}</span>}
    </div>
  );
}

export function Field({ label, children, help }: { label: string; children: ReactNode; help?: string }) {
  return <div className="f"><label>{label}</label>{children}{help && <span className="help">{help}</span>}</div>;
}

/* قائمة قابلة لإعادة الترتيب بالسحب (فأرة ولمس) مع أزرار أعلى/أسفل للوصولية */
export function Sortable<T>({ items, keyOf, onChange, render }: { items: T[]; keyOf: (t: T) => string; onChange: (next: T[]) => void; render: (t: T, i: number) => ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<{ from: number; over: number; y: number; startY: number; mids: number[] } | null>(null);
  const move = (from: number, to: number) => {
    if (to < 0 || to >= items.length || from === to) return;
    const next = [...items]; const [x] = next.splice(from, 1); next.splice(to, 0, x); onChange(next);
  };
  const start = (i: number) => (e: React.PointerEvent) => {
    e.preventDefault(); (e.target as Element).setPointerCapture(e.pointerId);
    const mids = [...(box.current?.children || [])].map((k) => { const r = k.getBoundingClientRect(); return r.top + r.height / 2; });
    setDrag({ from: i, over: i, y: e.clientY, startY: e.clientY, mids });
  };
  const onMove = (e: React.PointerEvent) => {
    if (!drag) return;
    const before = drag.mids.filter((m, idx) => idx !== drag.from && m < e.clientY).length;
    setDrag({ ...drag, over: before, y: e.clientY });
  };
  const end = () => { if (drag) move(drag.from, drag.over); setDrag(null); };
  return (
    <div className="list sortable" ref={box} onPointerMove={onMove} onPointerUp={end} onPointerCancel={() => setDrag(null)}>
      {items.map((it, i) => (
        <div key={keyOf(it)} className={'item' + (drag?.from === i ? ' dragging' : '')}
          style={drag ? { transform: drag.from === i ? `translateY(${drag.y - drag.startY}px)` : drag.over !== drag.from && ((i > drag.from && i <= drag.over) || (i < drag.from && i >= drag.over)) ? `translateY(${drag.over > drag.from ? -8 : 8}px)` : undefined, transition: drag.from === i ? 'none' : 'transform 120ms' } : undefined}>
          <div className="row">
            <button type="button" className="grip" aria-label="اسحبي لإعادة الترتيب" onPointerDown={start(i)}>
              <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><circle cx="5" cy="4" r="1.3" /><circle cx="11" cy="4" r="1.3" /><circle cx="5" cy="8" r="1.3" /><circle cx="11" cy="8" r="1.3" /><circle cx="5" cy="12" r="1.3" /><circle cx="11" cy="12" r="1.3" /></svg>
            </button>
            <div className="updown">
              <button type="button" onClick={() => move(i, i - 1)} disabled={i === 0} aria-label="أعلى">▲</button>
              <button type="button" onClick={() => move(i, i + 1)} disabled={i === items.length - 1} aria-label="أسفل">▼</button>
            </div>
            {render(it, i)}
          </div>
        </div>
      ))}
    </div>
  );
}

export function thumbSrc(p: Photo) { return mediaUrl(p.variants[0]?.path || p.src); }

/* اختيار صورة أو أكثر من المكتبة */
export function PhotoPicker({ doc, multiple, selected, onDone, onClose, title }: {
  doc: SiteDoc; multiple?: boolean; selected?: string[]; onDone: (ids: string[]) => void; onClose: () => void; title: string;
}) {
  const [sel, setSel] = useState<string[]>(selected || []);
  const [q, setQ] = useState('');
  const [story, setStory] = useState('');
  const stories = new Map(doc.stories.map((s) => [s.id, s]));
  const list = doc.photos.filter((p) => p.status === 'published')
    .filter((p) => !story || p.storyId === story)
    .filter((p) => !q || (p.title.ar + p.title.en + p.id + (stories.get(p.storyId || '')?.plant.ar || '')).toLowerCase().includes(q.toLowerCase()));
  const toggle = (id: string) => {
    if (!multiple) { onDone([id]); return; }
    setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  };
  return (
    <div className="modal-bg" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title}>
        <header><h2 style={{ margin: 0 }}>{title}</h2><button className="b small" onClick={onClose}>إغلاق</button></header>
        <div className="grid2">
          <div className="f"><input placeholder="ابحثي بالعنوان أو النبات أو الرقم" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <div className="f"><select value={story} onChange={(e) => setStory(e.target.value)}><option value="">كل الحكايات</option>{doc.stories.map((s) => <option key={s.id} value={s.id}>{s.plant.ar} — {s.title.ar}</option>)}</select></div>
        </div>
        <div className="thumbs">
          {list.map((p) => (
            <button key={p.id} type="button" className={'thumb' + (sel.includes(p.id) ? ' on' : '')} onClick={() => toggle(p.id)} title={p.title.ar}>
              <img src={thumbSrc(p)} alt="" loading="lazy" />
              {multiple && sel.includes(p.id) && <span className="flag pill ok">{sel.indexOf(p.id) + 1}</span>}
              <span className="lbl">{p.id} · {p.title.ar}</span>
            </button>
          ))}
        </div>
        {multiple && <div style={{ marginTop: 14, display: 'flex', gap: 8 }}><button className="b primary" onClick={() => onDone(sel)}>اعتماد ({sel.length})</button><button className="b" onClick={onClose}>إلغاء</button></div>}
      </div>
    </div>
  );
}

/* ── معالجة الصور في المتصفح: الأصل كما هو + نسخ عرض WebP وصورة معاينة JPEG ── */
export async function sha256(blob: Blob) {
  const buf = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function encode(bmp: ImageBitmap, w: number, type: string, q: number): Promise<{ blob: Blob; w: number; h: number }> {
  const scale = Math.min(1, w / bmp.width);
  const cw = Math.round(bmp.width * scale), ch = Math.round(bmp.height * scale);
  const c = document.createElement('canvas'); c.width = cw; c.height = ch;
  const ctx = c.getContext('2d')!; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(bmp, 0, 0, cw, ch);
  const blob = await new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('تعذّر تجهيز الصورة'))), type, q));
  return { blob, w: cw, h: ch };
}

export async function processImage(file: File) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' } as ImageBitmapOptions);
  const variants: { w: number; blob: Blob; name: string; type: string }[] = [];
  for (const w of [480, 960, 1600]) {
    if (w > bmp.width && w !== 1600) continue;
    const v = await encode(bmp, w, 'image/webp', 0.8);
    variants.push({ w: v.w, blob: v.blob, name: `w${v.w}.webp`, type: v.blob.type || 'image/webp' });
    if (v.w === bmp.width) break;
  }
  const og = await encode(bmp, 1200, 'image/jpeg', 0.85);
  const out = { width: bmp.width, height: bmp.height, variants, og };
  bmp.close();
  return out;
}

export const ALLOWED = ['image/jpeg', 'image/png', 'image/webp'];

/** رفع مع إعادة المحاولة تلقائيًا عند انقطاع الاتصال (مهم على الشبكات الضعيفة) */
export async function putObject(bucket: string, path: string, body: Blob, opts: { contentType: string; upsert?: boolean; cacheControl?: string }) {
  let last: any;
  for (let attempt = 0; attempt < 4; attempt++) {
    if (attempt) await new Promise((r) => setTimeout(r, 800 * 2 ** attempt));
    try {
      const { error } = await supabase.storage.from(bucket).upload(path, body, { upsert: false, ...opts });
      if (!error) return { existed: false };
      if (/exists|Duplicate/i.test(error.message)) return { existed: true };
      const status = Number((error as any).statusCode || (error as any).status || 0);
      if (status && status < 500 && !/gateway|fetch|network/i.test(error.message)) throw error;
      last = error;
    } catch (e: any) {
      if (e?.statusCode && Number(e.statusCode) < 500) throw e;
      last = e;
    }
  }
  throw last || new Error('تعذّر الرفع بعد عدة محاولات. تحقّقي من الاتصال.');
}

/** يرفع صورة جديدة: الأصل دون تعديل إلى الحاوية الخاصة، ونسخ العرض إلى الحاوية العامة */
export async function uploadPhoto(file: File, onStep: (s: string) => void) {
  if (!ALLOWED.includes(file.type)) throw new Error('نوع غير مدعوم. استخدمي JPG أو PNG أو WebP.');
  if (file.size > 30 * 1024 * 1024) throw new Error('حجم الأصل أكبر من 30 ميغابايت.');
  onStep('حساب البصمة…');
  const hash = await sha256(file);
  const { data: dup, error: dupErr } = await supabase.from('media').select('id').eq('original_sha256', hash).limit(1);
  if (dupErr) throw dupErr;
  const { data: sess } = await supabase.auth.getSession();
  if (!sess.session) throw new Error('انتهت الجلسة. سجّلي الدخول من جديد.');
  if (dup?.length) throw new Error(`هذه الصورة مرفوعة من قبل (${dup[0].id}).`);
  onStep('تجهيز نسخ العرض…');
  const img = await processImage(file);
  const id = 'u' + Date.now().toString(36);
  const ext = file.type === 'image/png' ? '.png' : file.type === 'image/webp' ? '.webp' : '.jpg';
  onStep('رفع الأصل…');
  const originalPath = `originals/${id}/original${ext}`;
  const o = await putObject('media-originals', originalPath, file, { contentType: file.type });
  if (o.existed) throw new Error('يوجد أصل بهذا المسار مسبقًا.');
  onStep('رفع نسخ العرض…');
  const variants: { w: number; path: string }[] = [];
  for (const v of img.variants) {
    const path = `photos/${id}/${v.name}`;
    await putObject('media-web', path, v.blob, { contentType: v.type, cacheControl: '31536000', upsert: true });
    variants.push({ w: v.w, path });
  }
  const ogPath = `photos/${id}/og.jpg`;
  await putObject('media-web', ogPath, img.og.blob, { contentType: 'image/jpeg', cacheControl: '31536000', upsert: true });
  const src = variants[variants.length - 1].path;
  const { error } = await supabase.from('media').insert({
    id, original_name: file.name, original_path: originalPath, original_sha256: hash, original_bytes: file.size, original_mime: file.type,
    original_status: 'present', web_path: src, width: img.width, height: img.height, variants, og_path: ogPath, source: 'upload',
  });
  if (error) throw error;
  return { id, width: img.width, height: img.height, src, variants, og: ogPath, name: file.name };
}

export function useMediaFacts() {
  const [rows, setRows] = useState<Record<string, { original_status: string; original_name: string; original_path: string | null; original_sha256: string | null; source: string }>>({});
  const load = async () => {
    const { data } = await supabase.from('media').select('id,original_status,original_name,original_path,original_sha256,source');
    setRows(Object.fromEntries((data || []).map((r: any) => [r.id, r])));
  };
  useEffect(() => { load(); }, []);
  return { rows, reload: load };
}

export async function downloadOriginal(path: string, name: string) {
  const { data, error } = await supabase.storage.from('media-originals').createSignedUrl(path, 120, { download: name });
  if (error) throw error;
  location.href = data.signedUrl;
}

export function copyText(text: string) {
  return navigator.clipboard.writeText(text).then(() => true, () => { window.prompt('انسخي النص:', text); return false; });
}

export function newId(prefix: string) { return prefix + '-' + Math.random().toString(36).slice(2, 8); }
