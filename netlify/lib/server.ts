// أدوات مشتركة لوظائف Netlify. مفتاح الخادم يُقرأ من متغيرات البيئة فقط ولا يصل إلى المتصفح.
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

export interface Ctx { ip?: string }

const env = (k: string) => (globalThis as any).Netlify?.env?.get?.(k) ?? process.env[k] ?? '';
export const SUPABASE_URL = () => env('SUPABASE_URL') || env('VITE_SUPABASE_URL');
const SERVICE = () => env('SUPABASE_SERVICE_ROLE_KEY');
const SALT = () => env('IP_SALT') || SERVICE().slice(-24);

export function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
}
export const fail = (code: string, status = 400) => json({ error: code, code }, status);

export async function sb(path: string, init: RequestInit = {}) {
  const key = SERVICE();
  if (!key || !SUPABASE_URL()) throw new Error('server not configured');
  return fetch(SUPABASE_URL() + path, {
    ...init,
    // المفاتيح الجديدة (sb_secret_…) تُرسل في apikey فقط؛ القديمة (JWT) تُرسل في الترويستين
    headers: { apikey: key, ...(key.startsWith('eyJ') ? { authorization: `Bearer ${key}` } : {}), 'content-type': 'application/json', ...(init.headers || {}) },
  });
}

export function ipHash(ctx: Ctx, req: Request) {
  const ip = ctx.ip || req.headers.get('x-nf-client-connection-ip') || req.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown';
  return createHash('sha256').update(SALT() + ':' + ip).digest('hex').slice(0, 32);
}

export async function allowed(bucket: string, limit: number, windowSeconds: number) {
  const r = await sb('/rest/v1/rpc/rate_hit', { method: 'POST', body: JSON.stringify({ p_bucket: bucket, p_limit: limit, p_window_seconds: windowSeconds }) });
  if (!r.ok) throw new Error('rate check failed ' + r.status);
  return (await r.json()) === true;
}

export function sign(value: string) { return createHmac('sha256', SALT()).update(value).digest('hex'); }
export function verify(value: string, sig: string) {
  const a = Buffer.from(sign(value)); const b = Buffer.from(String(sig || ''));
  return a.length === b.length && timingSafeEqual(a, b);
}

export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const str = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\u0000/g, '').trim() : '').slice(0, max + 1);

/** فحص مشترك لأي نموذج: مصيدة الروبوتات + زمن تعبئة واقعي + حجم الطلب */
export async function readForm(req: Request, maxBytes = 20000): Promise<Record<string, any> | null> {
  if (req.method !== 'POST') return null;
  const ct = req.headers.get('content-type') || '';
  if (!ct.includes('application/json')) return null;
  const text = await req.text();
  if (text.length > maxBytes) return null;
  try { return JSON.parse(text); } catch { return null; }
}
export const looksBot = (b: Record<string, any>) => !!str(b.website, 200) || typeof b.elapsed !== 'number' || b.elapsed < 2500;

export function sameOrigin(req: Request) {
  const origin = req.headers.get('origin');
  if (!origin) return true; // بعض المتصفحات لا ترسله لطلبات النطاق نفسه
  try { return new URL(origin).host === new URL(req.url).host; } catch { return false; }
}

/** إن أرسل الزائر رمز دخول عضو، نتحقق منه لدى خادم المصادقة ونعيد هويته الموثوقة */
export async function memberFrom(req: Request): Promise<{ id: string; email: string } | null> {
  const h = req.headers.get('authorization') || '';
  const token = h.startsWith('Bearer ') ? h.slice(7).trim() : '';
  if (!token || token.length > 4000) return null;
  const key = env('SUPABASE_ANON_KEY') || env('VITE_SUPABASE_ANON_KEY') || SERVICE();
  const r = await fetch(SUPABASE_URL() + '/auth/v1/user', { headers: { apikey: key, authorization: `Bearer ${token}` } });
  if (!r.ok) return null;
  const u = await r.json().catch(() => null);
  return u?.id && u?.email ? { id: String(u.id), email: String(u.email) } : null;
}
