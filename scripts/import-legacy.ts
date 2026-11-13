// استيراد محتوى «مزروعاتي» السابق إلى Supabase.
// الاستخدام:
//   node scripts/import-legacy.ts --data <مجلد Mazrouati-Data-Backup> --web <مجلد نسخ العرض public/media>
//   node scripts/import-legacy.ts --data <...> --originals-only   (لرفع الأصول الناقصة لاحقًا)
// المتغيرات: SUPABASE_URL و SUPABASE_SERVICE_ROLE_KEY (من .env المحلي فقط، لا تُرفع أبدًا).
// - يتحقق من بصمة SHA-256 لكل ملف مقابل MEDIA-MANIFEST قبل الرفع، ويرفض أي اختلاف.
// - يرفع الأصل كما هو دون أي تعديل، ويُنشئ نسخ عرض أصغر (WebP) منفصلة.
// - يرفض الكتابة فوق محتوى موجود إلا مع --force.
import { createClient } from '@supabase/supabase-js';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { buildDoc, type MediaFacts } from '../src/lib/legacy/build-doc.ts';
import { toPublic, buildMeta } from '../src/lib/content.ts';

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opt = (k: string) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
const flag = (k: string) => args.includes(k);

const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) { console.error('يلزم SUPABASE_URL و SUPABASE_SERVICE_ROLE_KEY في ملف .env'); process.exit(1); }
const sb = createClient(url, key, { auth: { persistSession: false } });

const dataDir = opt('--data');
const webDir = opt('--web');
const legacyDir = join(here, '..', 'content', 'legacy');
const manifest: { photos: any[] } = JSON.parse(readFileSync(join(legacyDir, 'MEDIA-MANIFEST.json'), 'utf8'));
const rows = JSON.parse(readFileSync(join(legacyDir, 'records.json'), 'utf8'));
const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex');
const MIME: Record<string, string> = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };

async function upload(bucket: string, path: string, body: Buffer, contentType: string, upsert: boolean) {
  const { error } = await sb.storage.from(bucket).upload(path, body, { contentType, upsert, cacheControl: '31536000' });
  if (error && !/exists|Duplicate/i.test(error.message)) throw new Error(`${bucket}/${path}: ${error.message}`);
  return !error;
}

async function uploadOriginal(m: any): Promise<boolean> {
  if (!dataDir) return false;
  const file = join(dataDir, m.original);
  if (!existsSync(file)) return false;
  const buf = readFileSync(file);
  if (sha(buf) !== m.originalSha256) throw new Error(`بصمة الأصل لا تطابق السجل: ${m.id} (${m.name}). أوقفت الاستيراد.`);
  const ext = extname(m.name).toLowerCase() || '.jpg';
  const path = `originals/${m.id}/original${ext}`;
  await upload('media-originals', path, buf, MIME[ext] || 'image/jpeg', false);
  const { error } = await sb.from('media').update({ original_path: path, original_status: 'present', original_bytes: buf.length, original_mime: MIME[ext] || 'image/jpeg' }).eq('id', m.id);
  if (error) throw error;
  return true;
}

async function originalsOnly() {
  const { data, error } = await sb.from('media').select('id').eq('original_status', 'missing');
  if (error) throw error;
  const missing = new Set(data.map((r: any) => r.id));
  let done = 0;
  for (const m of manifest.photos) if (missing.has(m.id) && await uploadOriginal(m)) { done++; console.log('✓ أصل', m.id, m.name); }
  const left = missing.size - done;
  console.log(`رُفع ${done} أصلًا. ما زال ناقصًا: ${left}.`);
}

async function main() {
  if (flag('--originals-only')) return originalsOnly();
  if (!webDir) { console.error('حدّدي مجلد نسخ العرض عبر --web'); process.exit(1); }
  const { data: existing } = await sb.from('site_state').select('id').limit(1);
  if (existing?.length && !flag('--force')) {
    console.error('يوجد محتوى في قاعدة البيانات بالفعل. لن أكتب فوقه. استخدمي --force فقط إن كنت متأكدة.');
    process.exit(2);
  }
  const facts = new Map<string, MediaFacts>();
  const out = join(here, '..', '.import-cache'); mkdirSync(out, { recursive: true });
  const report: string[] = [];
  for (const m of manifest.photos) {
    const webFile = join(webDir, m.web.split('/').pop());
    if (!existsSync(webFile)) throw new Error(`نسخة العرض غير موجودة: ${webFile}`);
    const buf = readFileSync(webFile);
    if (sha(buf) !== m.webSha256) throw new Error(`بصمة نسخة العرض لا تطابق السجل: ${m.id} (${m.name})`);
    const meta = await sharp(buf).metadata();
    const width = meta.autoOrient?.width ?? meta.width!, height = meta.autoOrient?.height ?? meta.height!;
    const base = `photos/${m.id}`;
    // نسخة العرض المعتمدة كما هي (بدون إعادة ضغط)
    await upload('media-web', `${base}/web.jpg`, buf, 'image/jpeg', true);
    const variants: { w: number; path: string }[] = [];
    for (const w of [480, 960]) {
      if (w >= width) continue;
      const v = await sharp(buf).rotate().resize({ width: w }).webp({ quality: 74 }).toBuffer();
      const p = `${base}/w${w}.webp`;
      await upload('media-web', p, v, 'image/webp', true);
      variants.push({ w, path: p });
    }
    variants.push({ w: width, path: `${base}/web.jpg` });
    let original: 'present' | 'missing' = 'missing';
    const row = {
      id: m.id, original_name: m.name, original_sha256: m.originalSha256, original_status: 'missing',
      web_path: `${base}/web.jpg`, web_sha256: m.webSha256, width, height, variants, og_path: `${base}/web.jpg`, source: 'legacy',
    };
    const { error } = await sb.from('media').upsert(row);
    if (error) throw error;
    if (await uploadOriginal(m)) original = 'present';
    facts.set(m.id, { id: m.id, width, height, src: `${base}/web.jpg`, variants, og: `${base}/web.jpg`, original });
    process.stdout.write(original === 'present' ? '●' : '○');
  }
  console.log();
  const built = buildDoc(rows, facts);
  report.push(...built.report);
  const pub = toPublic(built.doc, 1);
  const meta = buildMeta(pub);
  const now = new Date().toISOString();
  for (const [table, value] of [
    ['site_state', [{ id: 'draft', doc: built.doc, version: 1, updated_at: now }, { id: 'published', doc: built.doc, version: 1, updated_at: now }]],
    ['public_content', [{ id: 'site', doc: pub, version: 1, published_at: now }]],
  ] as const) {
    const { error } = await sb.from(table).upsert(value as any);
    if (error) throw error;
  }
  await sb.from('page_meta').delete().neq('path', '');
  const { error: me } = await sb.from('page_meta').insert(meta.map((r) => ({ path: r.path, lang: r.lang, title: r.title, description: r.description, image: r.image, image_width: r.imageWidth, image_height: r.imageHeight, kind: r.kind })));
  if (me) throw me;
  const { error: re } = await sb.from('revisions').insert([
    { label: 'النصوص الأصلية قبل إعادة الصياغة (من الموقع السابق)', doc: built.originalTextDoc },
    { label: 'أول نسخة بعد النقل', doc: built.doc },
  ]);
  if (re) throw re;
  report.push(`صفحات المعاينة: ${meta.length}`);
  writeFileSync(join(out, 'import-report.txt'), report.join('\n') + '\n');
  console.log(report.join('\n'));
}

main().catch((e) => { console.error('✗', e.message || e); process.exit(1); });
