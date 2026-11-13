// يضيف بيانات المعاينة (Open Graph) والعنوان وروابط اللغات إلى HTML نفسه قبل وصوله للمتصفح،
// فتقرؤها LinkedIn ومحركات البحث دون تشغيل JavaScript.
type Ctx = { next: () => Promise<Response> };
const env = (k: string) => (globalThis as any).Netlify?.env?.get?.(k) ?? '';
const esc = (s: string) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export default async (req: Request, ctx: Ctx) => {
  const res = await ctx.next();
  if (!(res.headers.get('content-type') || '').includes('text/html')) return res;
  const url = new URL(req.url);
  let path = decodeURIComponent(url.pathname).replace(/\/+$/, '') || '/';
  const lang = path === '/en' || path.startsWith('/en/') ? 'en' : 'ar';
  if (lang === 'en') path = path.slice(3) || '/';
  const sbUrl = env('SUPABASE_URL') || env('VITE_SUPABASE_URL');
  const key = env('SUPABASE_ANON_KEY') || env('VITE_SUPABASE_ANON_KEY');
  let html = await res.text();
  let row: any = null;
  try {
    const r = await fetch(`${sbUrl}/rest/v1/page_meta?select=*&lang=eq.${lang}&path=eq.${encodeURIComponent(path)}`, { headers: { apikey: key, ...(key.startsWith('eyJ') ? { authorization: `Bearer ${key}` } : {}) } });
    if (r.ok) row = (await r.json())[0] || null;
  } catch { /* عند تعذّر الاتصال تبقى البيانات الافتراضية */ }
  const origin = (env('SITE_URL') || url.origin).replace(/\/$/, '');
  const at = (l: string) => origin + (l === 'en' ? (path === '/' ? '/en' : '/en' + path) : path);
  const status = row ? 200 : (path === '/' ? 200 : 404);
  if (row) {
    const img = row.image ? `${sbUrl}/storage/v1/object/public/media-web/${row.image.split('/').map(encodeURIComponent).join('/')}` : '';
    const tags = [
      `<title>${esc(row.title)}</title>`,
      `<meta name="description" content="${esc(row.description)}" />`,
      `<link rel="canonical" href="${esc(at(lang))}" />`,
      `<link rel="alternate" hreflang="ar" href="${esc(at('ar'))}" />`,
      `<link rel="alternate" hreflang="en" href="${esc(at('en'))}" />`,
      `<link rel="alternate" hreflang="x-default" href="${esc(at('ar'))}" />`,
      `<meta property="og:site_name" content="${lang === 'ar' ? 'مزروعاتي | MAZROUATI' : 'Mazrouati | مزروعاتي'}" />`,
      `<meta property="og:type" content="${row.kind === 'story' ? 'article' : 'website'}" />`,
      `<meta property="og:locale" content="${lang === 'ar' ? 'ar_AR' : 'en_US'}" />`,
      `<meta property="og:url" content="${esc(at(lang))}" />`,
      `<meta property="og:title" content="${esc(row.title)}" />`,
      `<meta property="og:description" content="${esc(row.description)}" />`,
      img && `<meta property="og:image" content="${esc(img)}" />`,
      img && row.image_width && `<meta property="og:image:width" content="${row.image_width}" />`,
      img && row.image_height && `<meta property="og:image:height" content="${row.image_height}" />`,
      `<meta name="twitter:card" content="${img ? 'summary_large_image' : 'summary'}" />`,
    ].filter(Boolean).join('\n  ');
    html = html.replace(/<!--meta:start-->[\s\S]*?<!--meta:end-->/, tags);
  }
  if (lang === 'en') html = html.replace('<html lang="ar" dir="rtl">', '<html lang="en" dir="ltr">');
  const headers = new Headers(res.headers);
  headers.delete('content-length');
  headers.set('cache-control', 'public, max-age=0, must-revalidate');
  headers.set('netlify-cdn-cache-control', 'public, s-maxage=300, stale-while-revalidate=86400');
  return new Response(html, { status, headers });
};

export const config = {
  path: '/*',
  excludedPath: ['/admin', '/admin/*', '/account', '/en/account', '/preview', '/preview/*', '/api/*', '/assets/*', '/sitemap.xml', '/robots.txt', '/favicon.svg', '/manifest.webmanifest', '/*.js', '/*.css', '/*.woff2', '/*.woff', '/*.png', '/*.jpg', '/*.svg', '/*.webp'],
  cache: 'manual',
};
