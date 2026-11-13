import { allowed, EMAIL, fail, ipHash, json, looksBot, memberFrom, readForm, sameOrigin, sb, sign, str, verify, type Ctx } from '../lib/server.ts';

const TYPES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const MAX = 10 * 1024 * 1024;
const MAGIC: Record<string, (b: Uint8Array) => boolean> = {
  'image/jpeg': (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  'image/png': (b) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47,
  'image/webp': (b) => b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50,
};

async function head(path: string): Promise<Uint8Array | null> {
  const r = await sb(`/storage/v1/object/authenticated/submissions/${path}`, { headers: { range: 'bytes=0-15' } });
  if (!r.ok || !r.body) return null;
  const reader = r.body.getReader(); const chunks: number[] = [];
  while (chunks.length < 16) { const { value, done } = await reader.read(); if (done || !value) break; chunks.push(...value.slice(0, 16 - chunks.length)); }
  await reader.cancel().catch(() => {});
  return new Uint8Array(chunks);
}

export default async (req: Request, ctx: Ctx) => {
  if (!sameOrigin(req)) return fail('origin', 403);
  const b = await readForm(req);
  if (!b) return fail('bad_request');

  if (b.step === 'init') {
    if (looksBot(b)) return json({ id: 'ok', uploads: [], ticket: '' }); // رد هادئ للروبوتات دون حفظ
    const ip = ipHash(ctx, req);
    if (!(await allowed('submit:' + ip, 5, 3600)) || !(await allowed('submit:all', 200, 86400))) return fail('rate', 429);
    // العضو المسجّل: بريده يؤخذ من حسابه الموثّق، لا مما يُكتب في النموذج
    const member = await memberFrom(req);
    const v = { name: str(b.name, 80), email: member ? member.email : str(b.email, 200), title: str(b.title, 160), plant: str(b.plant, 80), body: str(b.body, 8000) };
    if (!v.name || v.name.length > 80 || !EMAIL.test(v.email) || v.email.length > 200 || !v.title || v.title.length > 160 || v.plant.length > 80 || !v.body || v.body.length > 8000) return fail('invalid');
    if (b.consent !== true) return fail('consent');
    const files = Array.isArray(b.files) ? b.files : [];
    if (files.length > 5 || files.some((f: any) => !TYPES[f?.type] || typeof f.size !== 'number' || f.size <= 0 || f.size > MAX)) return fail('files');
    const id = crypto.randomUUID();
    const paths = files.map((f: any, i: number) => `${id}/${i + 1}.${TYPES[f.type]}`);
    const ins = await sb('/rest/v1/submissions', {
      method: 'POST', headers: { prefer: 'return=minimal' },
      body: JSON.stringify({ id, status: paths.length ? 'uploading' : 'pending', display_name: v.name, email: v.email, title: v.title, plant: v.plant || null, body: v.body,
        lang: b.lang === 'en' ? 'en' : 'ar', member_id: member?.id ?? null, consent: true, consent_text: str(b.consentText, 600) || 'consent', photo_paths: paths, ip_hash: ip }),
    });
    if (!ins.ok) return fail('save', 500);
    const uploads = [];
    for (const path of paths) {
      const r = await sb(`/storage/v1/object/upload/sign/submissions/${path}`, { method: 'POST', body: '{}' });
      if (!r.ok) return fail('sign', 500);
      const { url } = await r.json();
      uploads.push({ path, token: new URL(url, 'http://x').searchParams.get('token') });
    }
    return json({ id, uploads, ticket: sign(id) });
  }

  if (b.step === 'finish') {
    const id = str(b.id, 40);
    if (!/^[0-9a-f-]{36}$/.test(id) || !verify(id, b.ticket)) return fail('ticket', 403);
    const r = await sb(`/rest/v1/submissions?id=eq.${id}&select=status,photo_paths`);
    const [row] = r.ok ? await r.json() : [];
    if (!row) return fail('missing', 404);
    if (row.status !== 'uploading') return json({ ok: true });
    const list = await sb('/storage/v1/object/list/submissions', { method: 'POST', body: JSON.stringify({ prefix: id, limit: 10 }) });
    const objects: any[] = list.ok ? await list.json() : [];
    const verified: string[] = [];
    for (const path of row.photo_paths as string[]) {
      const name = path.split('/')[1];
      const o = objects.find((x) => x.name === name);
      const mime = o?.metadata?.mimetype; const size = o?.metadata?.size;
      if (!o || !MAGIC[mime] || !(size > 0 && size <= MAX)) continue;
      const bytes = await head(path);
      if (bytes && MAGIC[mime](bytes)) verified.push(path);
      else await sb(`/storage/v1/object/submissions/${path}`, { method: 'DELETE' });
    }
    if (verified.length !== row.photo_paths.length) {
      await sb(`/rest/v1/submissions?id=eq.${id}`, { method: 'PATCH', body: JSON.stringify({ photo_paths: verified, status: 'pending', admin_note: 'بعض الملفات لم تجتز فحص النوع أو لم تُرفع، وحُذفت.' }) });
      return json({ ok: true, dropped: row.photo_paths.length - verified.length });
    }
    await sb(`/rest/v1/submissions?id=eq.${id}`, { method: 'PATCH', body: JSON.stringify({ status: 'pending' }) });
    return json({ ok: true });
  }
  return fail('bad_request');
};

export const config = { path: '/api/submit' };
