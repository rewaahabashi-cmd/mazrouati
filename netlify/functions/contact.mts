import { allowed, EMAIL, fail, ipHash, json, looksBot, readForm, sameOrigin, sb, str, type Ctx } from '../lib/server.ts';

export default async (req: Request, ctx: Ctx) => {
  if (!sameOrigin(req)) return fail('origin', 403);
  const b = await readForm(req, 12000);
  if (!b) return fail('bad_request');
  if (looksBot(b)) return json({ ok: true });
  const ip = ipHash(ctx, req);
  if (!(await allowed('contact:' + ip, 5, 3600)) || !(await allowed('contact:all', 300, 86400))) return fail('rate', 429);
  const v = { name: str(b.name, 80), email: str(b.email, 200), subject: str(b.subject, 160), body: str(b.body, 5000) };
  if (!v.name || v.name.length > 80 || !EMAIL.test(v.email) || v.email.length > 200 || v.subject.length > 160 || !v.body || v.body.length > 5000) return fail('invalid');
  const r = await sb('/rest/v1/messages', { method: 'POST', headers: { prefer: 'return=minimal' }, body: JSON.stringify({ ...v, subject: v.subject || null, lang: b.lang === 'en' ? 'en' : 'ar', ip_hash: ip }) });
  if (!r.ok) return fail('save', 500);
  // لا يُرسل بريد: الرسالة محفوظة في لوحة التحكم فقط
  return json({ ok: true, stored: true, emailed: false });
};

export const config = { path: '/api/contact' };
