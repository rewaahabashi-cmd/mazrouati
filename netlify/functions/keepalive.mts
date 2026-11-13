// النبضة اليومية: نشاط حقيقي خفيف يمنع إيقاف مشروع Supabase المجاني بعد 7 أيام بلا نشاط.
// تعمل على خوادم Netlify وفق جدول، ولا علاقة لها بحساب Claude ولا تستهلك منه شيئًا.
// كلفتها على Netlify: تشغيل قصير (أقل من ثانية) مرة يوميًا — جزء ضئيل جدًا من الرصيد المجاني.
import { sb } from '../lib/server.ts';

export default async () => {
  const beat = await sb('/rest/v1/rpc/heartbeat_beat', { method: 'POST', body: '{}' });
  // تنظيف مشاركات لم يكتمل رفع صورها منذ أكثر من يوم
  const cutoff = new Date(Date.now() - 86400000).toISOString();
  const stale = await sb(`/rest/v1/submissions?status=eq.uploading&created_at=lt.${cutoff}&select=id,photo_paths`);
  const rows: { id: string; photo_paths: string[] }[] = stale.ok ? await stale.json() : [];
  for (const r of rows) {
    if (r.photo_paths.length) await sb('/storage/v1/object/submissions', { method: 'DELETE', body: JSON.stringify({ prefixes: r.photo_paths }) });
    await sb(`/rest/v1/submissions?id=eq.${r.id}`, { method: 'DELETE' });
  }
  console.log('heartbeat', beat.status, await beat.text(), 'cleaned', rows.length);
  return new Response('ok');
};

export const config = { schedule: '@daily' };
