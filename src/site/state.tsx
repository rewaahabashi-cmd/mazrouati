import { createContext, useContext } from 'react';
import type { Lang, PublicDoc } from '../lib/types.ts';
import { tr, fill, localePath } from '../lib/content.ts';
import { rest } from '../lib/env.ts';

export interface Member { id: string; email: string; name: string }
export interface SiteCtx { doc: PublicDoc; lang: Lang; preview: boolean; isAdmin: boolean; signedIn: boolean; member: Member | null }
/** يُطلق بعد الدخول أو الخروج من صفحة الحساب ليعيد قراءة الجلسة */
export const AUTH_EVENT = 'mazrouati-auth-changed';
export const Ctx = createContext<SiteCtx>(null as unknown as SiteCtx);
export const useSite = () => useContext(Ctx);

export function useT() {
  const { doc, lang, preview } = useSite();
  return {
    lang,
    t: (k: string, vars?: Record<string, string | number>) => fill(tr(doc.ui[k], lang), vars || {}),
    tr: (v: Parameters<typeof tr>[0]) => tr(v, lang),
    href: (path: string) => (preview ? '/preview' : '') + localePath(path, lang),
  };
}

const CACHE = 'mazrouati-public-v2';
export function readCache(): PublicDoc | null {
  try { const s = localStorage.getItem(CACHE); return s ? JSON.parse(s) : null; } catch { return null; }
}
function writeCache(doc: PublicDoc) { try { localStorage.setItem(CACHE, JSON.stringify(doc)); } catch { /* مساحة المتصفح غير متاحة */ } }

/** يجلب المحتوى المنشور. يتحقق أولًا من رقم الإصدار (طلب صغير) ليتجنب إعادة تنزيل المستند كاملًا على الاتصال الضعيف */
export async function loadPublic(cached: PublicDoc | null): Promise<PublicDoc> {
  if (cached?.version) {
    try {
      const [row] = await rest<{ version: number }[]>('public_content?id=eq.site&select=version');
      if (row && row.version === cached.version) return cached;
    } catch { return cached; } // دون اتصال: نعرض آخر نسخة محفوظة
  }
  const [data] = await rest<{ doc: PublicDoc; version: number }[]>('public_content?id=eq.site&select=doc,version');
  if (!data) throw new Error('no content');
  const doc = { ...(data.doc as PublicDoc), version: data.version };
  writeCache(doc);
  return doc;
}
