import { allowed, EMAIL, fail, ipHash, json, looksBot, readForm, sameOrigin, sb, str, type Ctx } from '../lib/server.ts';

export default async (req: Request, ctx: Ctx) => {
  if (!sameOrigin(req)) return fail('origin', 403);
  const b = await readForm(req, 6000);
  if (!b) return fail('bad_request');
  if (looksBot(b)) return json({ ok: true });
  const ip = ipHash(ctx, req);
  if (!(await allowed('comment:' + ip, 10, 3600)) || !(await allowed('comment:all', 500, 86400))) return fail('rate', 429);
  const v = { name: str(b.name, 80), email: str(b.email, 200), body: str(b.body, 2000), story: str(b.storyId, 120) };
  if (!v.name || v.name.length > 80 || (v.email && !EMAIL.test(v.email)) || !v.body || v.body.length > 2000 || !/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,119}$/.test(v.story)) return fail('invalid');
  // التحقق من أن الحكاية منشورة وتقبل التعليقات
  const c = await sb('/rest/v1/public_content?id=eq.site&select=doc->stories');
  const stories: any[] = c.ok ? ((await c.json())[0]?.stories || []) : [];
  const s = stories.find((x) => x.id === v.story);
  if (!s || s.commentsEnabled === false) return fail('closed', 403);
  const r = await sb('/rest/v1/comments', { method: 'POST', headers: { prefer: 'return=minimal' }, body: JSON.stringify({ story_id: v.story, display_name: v.name, email: v.email || null, body: v.body, lang: b.lang === 'en' ? 'en' : 'ar', ip_hash: ip }) });
  if (!r.ok) return fail('save', 500);
  return json({ ok: true });
};

export const config = { path: '/api/comment' };
