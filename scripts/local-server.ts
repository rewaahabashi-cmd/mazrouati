// خادم محلي للاختبار فقط: يحاكي توجيه Netlify (الملفات + إعادة التوجيه + الوظائف + دالة الحافة).
// لا يُستخدم في الإنتاج. التشغيل: node --env-file=.env scripts/local-server.ts
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(fileURLToPath(new URL('.', import.meta.url)), '..');
const dist = join(root, 'dist');
(globalThis as any).Netlify = { env: { get: (k: string) => process.env[k] } };

const fns: Record<string, string> = { '/api/submit': 'submit', '/api/contact': 'contact', '/api/comment': 'comment', '/sitemap.xml': 'sitemap', '/__keepalive': 'keepalive' };
const types: Record<string, string> = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html; charset=utf-8', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain' };
const edge = (await import(join(root, 'netlify/edge-functions/meta.ts'))) as any;

async function toNode(res: Response, out: http.ServerResponse) {
  const h: Record<string, string> = {}; res.headers.forEach((v, k) => { h[k] = v; });
  out.writeHead(res.status, h); out.end(Buffer.from(await res.arrayBuffer()));
}

async function staticFile(path: string): Promise<Response | null> {
  const file = join(dist, decodeURIComponent(path));
  if (!file.startsWith(dist)) return null;
  try { const s = await stat(file); if (!s.isFile()) return null; } catch { return null; }
  return new Response(await readFile(file), { headers: { 'content-type': types[extname(file)] || 'application/octet-stream' } });
}

const excluded = (p: string) => /^\/(admin|preview|api|assets|account|en\/account)(\/|$)/.test(p) || /\.[a-z0-9]+$/i.test(p);

http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', `http://${req.headers.host}`);
    const chunks: Buffer[] = []; for await (const c of req) chunks.push(c as Buffer);
    const request = new Request(url, { method: req.method, headers: req.headers as any, body: ['GET', 'HEAD'].includes(req.method || '') ? undefined : Buffer.concat(chunks) });
    if (fns[url.pathname]) {
      const mod = await import(join(root, 'netlify/functions', fns[url.pathname] + '.mts'));
      return toNode(await mod.default(request, { ip: req.socket.remoteAddress }), res);
    }
    const file = await staticFile(url.pathname);
    if (file) return toNode(file, res);
    const index = async () => new Response(await readFile(join(dist, 'index.html')), { headers: { 'content-type': 'text/html; charset=utf-8' } });
    if (excluded(url.pathname)) { const r = await index(); return toNode(new Response(r.body, { headers: { ...Object.fromEntries(r.headers), 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow' } }), res); }
    return toNode(await edge.default(request, { next: index }), res);
  } catch (e) {
    console.error(e); res.writeHead(500); res.end('error');
  }
}).listen(Number(process.env.PORT || 8888), () => console.log('local http://localhost:' + (process.env.PORT || 8888)));
