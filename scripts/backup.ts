// نسخة احتياطية كاملة إلى مجلد محلي: كل الجداول + كل الملفات (الأصول ونسخ العرض وصور المشاركات).
// التشغيل من كمبيوتر: npm run backup   (يتطلب SUPABASE_URL و SUPABASE_SERVICE_ROLE_KEY في .env)
import { createClient } from '@supabase/supabase-js';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) { console.error('يلزم SUPABASE_URL و SUPABASE_SERVICE_ROLE_KEY في .env'); process.exit(1); }
const sb = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const out = join('backups', new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-'));
mkdirSync(out, { recursive: true });

for (const t of ['site_state', 'public_content', 'page_meta', 'revisions', 'media', 'submissions', 'comments', 'messages', 'theme_history', 'admins']) {
  const rows: unknown[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb.from(t).select('*').range(from, from + 999);
    if (error) throw new Error(`${t}: ${error.message}`);
    rows.push(...data); if (data.length < 1000) break;
  }
  writeFileSync(join(out, `${t}.json`), JSON.stringify(rows, null, 1));
  console.log(`✓ ${t}: ${rows.length}`);
}

async function walk(bucket: string, prefix = ''): Promise<string[]> {
  const { data, error } = await sb.storage.from(bucket).list(prefix, { limit: 1000 });
  if (error) throw error;
  const files: string[] = [];
  for (const e of data) {
    const p = prefix ? `${prefix}/${e.name}` : e.name;
    if (e.id) files.push(p); else files.push(...(await walk(bucket, p)));
  }
  return files;
}
for (const bucket of ['media-originals', 'media-web', 'submissions']) {
  const files = await walk(bucket);
  for (const f of files) {
    const { data, error } = await sb.storage.from(bucket).download(f);
    if (error) throw new Error(`${bucket}/${f}: ${error.message}`);
    const dest = join(out, 'storage', bucket, f); mkdirSync(dirname(dest), { recursive: true });
    writeFileSync(dest, Buffer.from(await data.arrayBuffer()));
  }
  console.log(`✓ ${bucket}: ${files.length} ملف`);
}
console.log('اكتملت النسخة في', out, '— تحتوي بيانات خاصة (بُرد المشاركين)، احفظيها في مكان آمن.');
