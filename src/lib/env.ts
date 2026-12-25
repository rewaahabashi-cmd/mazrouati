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

/** عدّاد الزيارات: مرة لكل صفحة في الجلسة، دون أي بيانات شخصية. لا يُحسب جهاز المديرة. */
export function trackView(path: string, lang: string) {
  try {
    if (!configured || localStorage.getItem('mazrouati-no-count') === '1') return;
    if (/bot|crawl|spider|preview|facebookexternalhit|linkedinbot|slurp/i.test(navigator.userAgent)) return;
    const key = 'mz-seen:' + lang + path;
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, '1');
    const isNew = !sessionStorage.getItem('mz-visit');
    if (isNew) sessionStorage.setItem('mz-visit', '1');
    fetch(`${SB_URL}/rest/v1/rpc/track_view`, {
      method: 'POST', keepalive: true,
      headers: { 'content-type': 'application/json', apikey: SB_ANON, ...(SB_ANON.startsWith('eyJ') ? { authorization: `Bearer ${SB_ANON}` } : {}) },
      body: JSON.stringify({ p_path: path, p_lang: lang, p_new_visit: isNew }),
    }).catch(() => {});
  } catch { /* العدّاد اختياري ولا يعطّل الموقع */ }
}
