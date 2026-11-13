// قيم عامة آمنة للواجهة (عنوان المشروع والمفتاح العام). لا مفاتيح سرية هنا.
export const SB_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined) || '';
export const SB_ANON = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) || '';
export const configured = !!(SB_URL && SB_ANON);

export function mediaUrl(path: string | null | undefined): string {
  if (!path) return '';
  if (/^(https?:|data:|blob:|\/)/.test(path)) return path;
  return `${SB_URL}/storage/v1/object/public/media-web/` + path.split('/').map(encodeURIComponent).join('/');
}

/** قراءة عامة خفيفة من قاعدة البيانات دون تحميل مكتبة Supabase كاملة */
export async function rest<T>(path: string): Promise<T> {
  const r = await fetch(`${SB_URL}/rest/v1/${path}`, { headers: { apikey: SB_ANON, ...(SB_ANON.startsWith('eyJ') ? { authorization: `Bearer ${SB_ANON}` } : {}) } });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}

export const hasSession = () => { try { return !!localStorage.getItem('mazrouati-auth'); } catch { return false; } };
export const loadSupabase = () => import('./supabase.ts').then((m) => m.supabase);
