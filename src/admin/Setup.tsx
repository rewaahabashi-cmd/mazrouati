import { useState } from 'react';
import { unzip } from 'fflate';
import { supabase } from '../lib/supabase.ts';
import { toPublic, buildMeta } from '../lib/content.ts';
import { friendly } from './store.tsx';
import { sha256, putObject } from './kit.tsx';

type Files = Record<string, Uint8Array>;
const MIME: Record<string, string> = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

function readZip(file: File): Promise<Files> {
  return file.arrayBuffer().then((buf) => new Promise((res, rej) => {
    unzip(new Uint8Array(buf), { filter: (f) => /\/media\/(web|originals)\//.test('/' + f.name) || /MEDIA-MANIFEST\.json$/.test(f.name) }, (err, out) => {
      if (err) rej(new Error('الملف المضغوط غير مكتمل أو تالف. أعيدي تنزيله ثم جرّبي مرة أخرى.')); else res(out);
    });
  }));
}
const find = (files: Files, rel: string) => { const k = Object.keys(files).find((n) => n === rel || n.endsWith('/' + rel)); return k ? files[k] : undefined; };

async function webp(bytes: Uint8Array, w: number) {
  const bmp = await createImageBitmap(new Blob([bytes as BlobPart], { type: 'image/jpeg' }), { imageOrientation: 'from-image' } as ImageBitmapOptions);
  const scale = Math.min(1, w / bmp.width);
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  const size = { width: bmp.width, height: bmp.height }; bmp.close();
  const blob = await new Promise<Blob>((r, j) => c.toBlob((b) => (b ? r(b) : j(new Error('تعذّر تجهيز الصورة'))), 'image/webp', 0.74));
  return { blob, ...size };
}

/** استيراد المحتوى السابق، أو استكمال الأصول الناقصة، من ملف Mazrouati-Data-Backup.zip مباشرة في المتصفح */
export function Setup({ mode, onDone }: { mode: 'full' | 'originals'; onDone: () => void }) {
  const [log, setLog] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const say = (m: string) => setLog((l) => [...l.slice(-6), m]);

  const run = async (file?: File) => {
    if (!file) return;
    setBusy(true); setErr(''); setLog([]);
    try {
      say('فتح الملف المضغوط…');
      const files = await readZip(file);
      const manifest = (await import('../../content/legacy/MEDIA-MANIFEST.json')).default as { photos: any[] };
      const { data: existing, error: me } = await supabase.from('media').select('id,original_status');
      if (me) throw me;
      const known = new Map((existing || []).map((r: any) => [r.id, r.original_status]));
      const facts = new Map<string, any>();
      let originals = 0, missing = 0;
      for (const [i, m] of manifest.photos.entries()) {
        say(`(${i + 1}/${manifest.photos.length}) ${m.name}`);
        const base = `photos/${m.id}`;
        let row: any = null;
        if (mode === 'full') {
          const web = find(files, m.web);
          if (!web) throw new Error(`نسخة العرض ناقصة في الملف: ${m.name}`);
          if ((await sha256(new Blob([web as BlobPart]))) !== m.webSha256) throw new Error(`بصمة نسخة العرض لا تطابق السجل: ${m.name}. أوقفت الاستيراد دون حفظ.`);
          await putObject('media-web', `${base}/web.jpg`, new Blob([web as BlobPart], { type: 'image/jpeg' }), { contentType: 'image/jpeg', upsert: true, cacheControl: '31536000' });
          const variants: { w: number; path: string }[] = [];
          let dims = { width: 0, height: 0 };
          for (const w of [480, 960]) {
            const v = await webp(web, w); dims = { width: v.width, height: v.height };
            if (w >= v.width) continue;
            await putObject('media-web', `${base}/w${w}.webp`, v.blob, { contentType: 'image/webp', upsert: true, cacheControl: '31536000' });
            variants.push({ w, path: `${base}/w${w}.webp` });
          }
          variants.push({ w: dims.width, path: `${base}/web.jpg` });
          row = { id: m.id, original_name: m.name, original_sha256: m.originalSha256, original_status: 'missing', web_path: `${base}/web.jpg`, web_sha256: m.webSha256, width: dims.width, height: dims.height, variants, og_path: `${base}/web.jpg`, source: 'legacy' };
          facts.set(m.id, { id: m.id, width: dims.width, height: dims.height, src: `${base}/web.jpg`, variants, og: `${base}/web.jpg`, original: 'missing' });
        } else if (known.get(m.id) !== 'missing') continue;
        const orig = find(files, m.original);
        if (orig && (await sha256(new Blob([orig as BlobPart]))) === m.originalSha256) {
          const ext = (m.name.split('.').pop() || 'jpg').toLowerCase();
          const path = `originals/${m.id}/original.${ext}`;
          await putObject('media-originals', path, new Blob([orig as BlobPart], { type: MIME[ext] || 'image/jpeg' }), { contentType: MIME[ext] || 'image/jpeg' });
          const patch = { original_path: path, original_status: 'present', original_bytes: orig.length, original_mime: MIME[ext] || 'image/jpeg' };
          if (row) Object.assign(row, patch); else { const { error } = await supabase.from('media').update(patch).eq('id', m.id); if (error) throw error; }
          originals++;
        } else if (orig) throw new Error(`بصمة الأصل لا تطابق السجل: ${m.name}. أوقفت العملية.`);
        else missing++;
        if (row) { const { error } = await supabase.from('media').upsert(row); if (error) throw error; }
      }
      if (mode === 'full') {
        say('بناء الحكايات والصفحات…');
        const records = (await import('../../content/legacy/records.json')).default as any[];
        const { buildDoc } = await import('../lib/legacy/build-doc.ts');
        const built = buildDoc(records, facts);
        const pub = toPublic(built.doc, 1);
        const { error } = await supabase.rpc('bootstrap_site', { p_doc: built.doc, p_original: built.originalTextDoc, p_public: pub, p_meta: buildMeta(pub) });
        if (error) throw error;
      }
      say(`تم. أصول محفوظة في هذه العملية: ${originals}. أصول ما زالت ناقصة: ${missing}.`);
      setTimeout(onDone, 1500);
    } catch (e) { setErr(friendly(e)); }
    setBusy(false);
  };

  return (
    <div className="card">
      <h2>{mode === 'full' ? 'استيراد محتوى «مزروعاتي» السابق' : 'استكمال الصور الأصلية الناقصة'}</h2>
      <p>{mode === 'full'
        ? 'اختاري ملف Mazrouati-Data-Backup.zip من هاتفك أو كمبيوترك. ستُفحص بصمة كل صورة قبل رفعها، وتُرفع الأصول كما هي دون تعديل، ثم تُنشأ الحكايات والصفحات. لا تغلقي الصفحة حتى تنتهي (عدة دقائق على اتصال ضعيف).'
        : 'اختاري ملف Mazrouati-Data-Backup.zip الكامل. ستُرفع فقط الأصول الناقصة بعد مطابقة بصمتها، ولن يتغيّر أي نص أو ترتيب.'}</p>
      <label className="b primary" style={{ cursor: busy ? 'progress' : 'pointer' }}>
        {busy ? 'جارٍ العمل…' : 'اختيار الملف'}
        <input type="file" accept=".zip,application/zip" hidden disabled={busy} onChange={(e) => run(e.target.files?.[0])} />
      </label>
      {log.length > 0 && <div className="notice" style={{ marginTop: 12, whiteSpace: 'pre-line' }}>{log.join('\n')}</div>}
      {err && <div className="notice bad" style={{ marginTop: 12 }}>{err}</div>}
    </div>
  );
}
