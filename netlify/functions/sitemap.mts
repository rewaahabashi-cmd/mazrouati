import { SUPABASE_URL } from '../lib/server.ts';

const env = (k: string) => (globalThis as any).Netlify?.env?.get?.(k) ?? process.env[k] ?? '';
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export default async (req: Request) => {
  const base = (env('SITE_URL') || new URL(req.url).origin).replace(/\/$/, '');
  const key = env('SUPABASE_ANON_KEY') || env('VITE_SUPABASE_ANON_KEY');
  const r = await fetch(`${SUPABASE_URL()}/rest/v1/page_meta?select=path,lang,updated_at&lang=eq.ar&order=path`, { headers: { apikey: key, ...(key.startsWith('eyJ') ? { authorization: `Bearer ${key}` } : {}) } });
  const rows: { path: string; updated_at: string }[] = r.ok ? await r.json() : [];
  const loc = (p: string, lang: string) => base + (lang === 'en' ? (p === '/' ? '/en' : '/en' + p) : p);
  const urls = rows.flatMap((row) => ['ar', 'en'].map((lang) => `  <url>
    <loc>${esc(loc(row.path, lang))}</loc>
    <lastmod>${row.updated_at.slice(0, 10)}</lastmod>
    <xhtml:link rel="alternate" hreflang="ar" href="${esc(loc(row.path, 'ar'))}"/>
    <xhtml:link rel="alternate" hreflang="en" href="${esc(loc(row.path, 'en'))}"/>
    <xhtml:link rel="alternate" hreflang="x-default" href="${esc(loc(row.path, 'ar'))}"/>
  </url>`));
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join('\n')}\n</urlset>\n`;
  return new Response(xml, { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=600', 'netlify-cdn-cache-control': 'public, s-maxage=3600, stale-while-revalidate=86400' } });
};

export const config = { path: '/sitemap.xml' };
