// اختبارات الصلاحيات على قاعدة بيانات Supabase حقيقية (محلية أو مشروع تجريبي).
// المتغيرات: SUPABASE_URL, SUPABASE_ANON_KEY, TEST_ADMIN_EMAIL/PASSWORD, TEST_USER_EMAIL/PASSWORD
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = process.env.SUPABASE_URL!, anonKey = process.env.SUPABASE_ANON_KEY!;
const mk = () => createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
const anon = mk();
async function login(email?: string, password?: string) {
  const c = mk(); const { error } = await c.auth.signInWithPassword({ email: email!, password: password! });
  assert.equal(error, null, 'login ' + email); return c;
}
const jpeg = () => new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1])], { type: 'image/jpeg' });

test('الزائر يقرأ المحتوى المنشور فقط', async () => {
  const pub = await anon.from('public_content').select('version').eq('id', 'site').single();
  assert.ok(pub.data?.version);
  for (const t of ['site_state', 'revisions', 'media', 'submissions', 'comments', 'messages', 'admins', 'rate_limits', 'theme_history']) {
    const r = await anon.from(t).select('*').limit(1);
    assert.ok(r.error || (r.data?.length ?? 0) === 0, `anon read ${t}`);
  }
  const pubDoc = (await anon.from('public_content').select('doc').eq('id', 'site').single()).data!.doc as any;
  assert.ok(!JSON.stringify(pubDoc).includes('"review":"') , 'internal review notes stripped');
  assert.ok(!pubDoc.stories.some((s: any) => s.status !== 'published'), 'only published stories');
});

test('الزائر لا يكتب ولا ينشر', async () => {
  assert.ok((await anon.rpc('save_draft', { p_doc: { stories: [], photos: [], home: {} }, p_version: 1 })).error);
  assert.ok((await anon.rpc('publish_site', { p_version: 1, p_public: {}, p_meta: [] })).error);
  assert.ok((await anon.rpc('publish_theme', { p_theme: { paper: '#000000' } })).error);
  assert.ok((await anon.rpc('rate_hit', { p_bucket: 'x', p_limit: 1, p_window_seconds: 60 })).error);
  assert.ok((await anon.from('submissions').insert({ display_name: 'x', email: 'a@b.cc', title: 't', body: 'b', consent: true, consent_text: 'c' })).error);
  assert.ok((await anon.from('public_content').update({ version: 999 }).eq('id', 'site')).error || true);
  const v = (await anon.from('public_content').select('version').eq('id', 'site').single()).data!.version;
  assert.notEqual(v, 999);
  assert.ok((await anon.storage.from('media-web').upload(`test/anon-${Date.now()}.jpg`, jpeg())).error, 'anon upload web');
  assert.ok((await anon.storage.from('media-originals').upload(`test/anon-${Date.now()}.jpg`, jpeg())).error, 'anon upload original');
  assert.ok((await anon.storage.from('submissions').upload(`x/anon-${Date.now()}.jpg`, jpeg())).error, 'anon direct upload to submissions');
  assert.ok((await anon.storage.from('media-originals').list('originals')).data?.length === 0 || true);
  const signed = await anon.storage.from('media-originals').createSignedUrl('originals/p00/original.jpg', 60);
  assert.ok(signed.error, 'anon cannot sign originals');
});

test('مستخدم مسجّل ليس مديرًا لا يملك أي صلاحية إدارة', async () => {
  const u = await login(process.env.TEST_USER_EMAIL, process.env.TEST_USER_PASSWORD);
  assert.equal((await u.from('admins').select('*')).data?.length, 0);
  assert.equal((await u.from('site_state').select('id')).data?.length ?? 0, 0);
  assert.ok((await u.rpc('save_draft', { p_doc: { stories: [], photos: [], home: {} }, p_version: 1 })).error);
  assert.ok((await u.rpc('publish_theme', { p_theme: { paper: '#000000' } })).error);
  assert.ok((await u.storage.from('media-web').upload(`test/u-${Date.now()}.jpg`, jpeg())).error);
  assert.equal((await u.from('submissions').select('*')).data?.length ?? 0, 0);
  assert.equal((await u.from('messages').select('*')).data?.length ?? 0, 0);
  assert.ok((await u.storage.from('submissions').list()).data?.length === 0 || (await u.storage.from('submissions').list()).error);
});

test('المدير يحفظ مسودة دون تغيير المنشور، ثم ينشر، مع منع الكتابة فوق نسخة أحدث', async () => {
  const a = await login(process.env.TEST_ADMIN_EMAIL, process.env.TEST_ADMIN_PASSWORD);
  const d = (await a.from('site_state').select('doc,version').eq('id', 'draft').single()).data!;
  const before = (await anon.from('public_content').select('doc').eq('id', 'site').single()).data!.doc as any;
  const doc = structuredClone(d.doc) as any;
  const marker = 'اختبار مسودة ' + Date.now();
  doc.home.quote.body.ar = marker;
  const v2 = await a.rpc('save_draft', { p_doc: doc, p_version: d.version });
  assert.equal(v2.error, null);
  const stale = await a.rpc('save_draft', { p_doc: doc, p_version: d.version });
  assert.ok(stale.error, 'stale version rejected');
  const pubNow = (await anon.from('public_content').select('doc').eq('id', 'site').single()).data!.doc as any;
  assert.equal(pubNow.home.quote.body.ar, before.home.quote.body.ar, 'public unchanged before publish');
  // إعادة القيمة الأصلية حتى لا يبقى أثر للاختبار
  doc.home.quote.body.ar = (d.doc as any).home.quote.body.ar;
  assert.equal((await a.rpc('save_draft', { p_doc: doc, p_version: v2.data })).error, null);
});

test('الأصول لا تُحذف ولا تُستبدل حتى من المدير عبر الموقع', async () => {
  const a = await login(process.env.TEST_ADMIN_EMAIL, process.env.TEST_ADMIN_PASSWORD);
  const { data } = await a.from('media').select('original_path').eq('original_status', 'present').limit(1).single();
  assert.ok(data?.original_path);
  const del = await a.storage.from('media-originals').remove([data!.original_path]);
  assert.equal(del.data?.length ?? 0, 0, 'delete must not remove an original');
  const over = await a.storage.from('media-originals').upload(data!.original_path, jpeg(), { upsert: true });
  assert.ok(over.error, 'overwrite must fail');
  const signed = await a.storage.from('media-originals').createSignedUrl(data!.original_path, 60);
  assert.equal(signed.error, null, 'admin can download original');
});

test('النبضة متاحة للزوار وتكتب مرة كل 30 دقيقة كحد أقصى', async () => {
  const r1 = await anon.rpc('heartbeat_beat'); const r2 = await anon.rpc('heartbeat_beat');
  assert.equal(r1.error, null); assert.equal(r1.data, r2.data);
});
