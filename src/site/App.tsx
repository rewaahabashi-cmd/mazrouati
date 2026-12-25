import { useEffect, useMemo, useState } from 'react';
import type { PublicDoc, SiteDoc } from '../lib/types.ts';
import { configured, hasSession, loadSupabase, trackView } from '../lib/env.ts';
import { useLocation } from '../lib/router.ts';
import { stripLocale, toPublic, tr, normalize, periodPath, storyPath } from '../lib/content.ts';
import { themeCss } from '../lib/defaults.ts';
import { Ctx, loadPublic, readCache, AUTH_EVENT, type Member } from './state.tsx';
import { Shell } from './Layout.tsx';
import { Home, PeriodPage, StoryPage, Gallery, About, Community, Contact, Legal, NotFound } from './Pages.tsx';
import { Account } from './Account.tsx';
import { Icon } from './ui.tsx';

function useSession() {
  const [s, set] = useState<{ signedIn: boolean; isAdmin: boolean; member: Member | null }>({ signedIn: false, isAdmin: false, member: null });
  const [tick, setTick] = useState(0);
  useEffect(() => { const f = () => setTick((n) => n + 1); addEventListener(AUTH_EVENT, f); return () => removeEventListener(AUTH_EVENT, f); }, []);
  useEffect(() => {
    // لا نحمّل مكتبة Supabase للزوار العاديين؛ فقط إن وُجدت جلسة دخول سابقة
    if (!hasSession()) { set({ signedIn: false, isAdmin: false, member: null }); return; }
    let unsub = () => {};
    let live = true;
    loadSupabase().then((supabase) => {
      const check = async () => {
        const { data } = await supabase.auth.getSession();
        const user = data.session?.user;
        if (!user) { if (live) set({ signedIn: false, isAdmin: false, member: null }); return; }
        const [{ data: rows }, { data: m }] = await Promise.all([
          supabase.from('admins').select('user_id').limit(1),
          supabase.from('members').select('display_name').eq('user_id', user.id).maybeSingle(),
        ]);
        const isAdmin = !!rows?.length;
        const name = m?.display_name || (user.user_metadata as any)?.display_name || '';
        if (live) set({ signedIn: true, isAdmin, member: isAdmin ? null : { id: user.id, email: user.email || '', name } });
      };
      check();
      const { data } = supabase.auth.onAuthStateChange((ev) => { if (ev !== 'TOKEN_REFRESHED') check(); });
      unsub = () => data.subscription.unsubscribe();
    });
    return () => { live = false; unsub(); };
  }, [tick]);
  return s;
}

export function SiteApp() {
  const loc = useLocation();
  const previewMode = loc.pathname === '/preview' || loc.pathname.startsWith('/preview/');
  const themePreview = new URLSearchParams(loc.search).has('themePreview');
  const session = useSession();
  const [doc, setDoc] = useState<PublicDoc | null>(() => (previewMode ? null : readCache()));
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [previewTheme, setPreviewTheme] = useState<Record<string, string> | null>(null);

  useEffect(() => {
    if (!configured) { setError(true); return; }
    let live = true;
    (async () => {
      try {
        if (previewMode) {
          const supabase = await loadSupabase();
          const { data, error: e } = await supabase.from('site_state').select('doc,version').eq('id', 'draft').maybeSingle();
          if (e || !data) throw e || new Error('preview');
          if (live) setDoc(toPublic(data.doc as SiteDoc, data.version));
        } else {
          const d = await loadPublic(readCache());
          if (live) setDoc(d);
        }
        setError(false);
      } catch { if (live) setError(true); }
    })();
    return () => { live = false; };
  }, [previewMode, attempt, session.signedIn]);

  // معاينة الألوان من لوحة التحكم دون حفظ (نفس النطاق فقط)
  useEffect(() => {
    if (!themePreview) return;
    const on = (e: MessageEvent) => { if (e.origin === location.origin && e.data?.type === 'mazrouati-theme') setPreviewTheme(e.data.tokens); };
    addEventListener('message', on);
    parent?.postMessage({ type: 'mazrouati-theme-ready' }, location.origin);
    return () => removeEventListener('message', on);
  }, [themePreview]);

  const base = previewMode ? loc.pathname.replace(/^\/preview/, '') || '/' : loc.pathname;
  const { lang, path } = stripLocale(base);
  const ndoc = useMemo(() => (doc ? normalize(doc) : null), [doc]);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }, [lang]);
  useEffect(() => {
    if (!ndoc) return;
    let el = document.getElementById('theme-tokens') as HTMLStyleElement | null;
    if (!el) { el = document.createElement('style'); el.id = 'theme-tokens'; document.head.appendChild(el); }
    el.textContent = themeCss(previewTheme || ndoc.theme);
  }, [ndoc, previewTheme]);

  if (!ndoc) {
    return (
      <div className="center-msg"><div>
        <div className="leaf"><Icon.leaf /></div>
        {error && previewMode && !session.signedIn
          ? <><p>المعاينة تحتاج تسجيل الدخول إلى لوحة التحكم.</p><a className="btn" href="/admin">تسجيل الدخول</a></>
          : error ? <><p>{lang === 'ar' ? 'تعذّر تحميل الحكايات. تحقّق من الاتصال.' : 'The stories couldn’t be loaded. Check your connection.'}</p><button className="btn" onClick={() => setAttempt((a) => a + 1)}>{lang === 'ar' ? 'إعادة المحاولة' : 'Try again'}</button></>
          : <p>{lang === 'ar' ? 'تفتح الحكايات صفحاتها…' : 'The stories are opening…'}</p>}
      </div></div>
    );
  }

  const page = route(path);
  return (
    <Ctx.Provider value={{ doc: ndoc, lang, preview: previewMode, ...session }}>
      <Title doc={ndoc} path={path} lang={lang} />
      <Shell path={path}>{page}</Shell>
    </Ctx.Provider>
  );
}

function route(path: string) {
  const p = path.replace(/\/+$/, '') || '/';
  if (p === '/') return <Home />;
  if (p === '/chapter/before') return <PeriodPage period="before" />;
  if (p === '/chapter/war') return <PeriodPage period="war" />;
  if (p === '/growing') return <PeriodPage period="growing" />;
  if (p === '/gallery') return <Gallery />;
  if (p === '/about') return <About />;
  if (p === '/community') return <Community />;
  if (p === '/contact') return <Contact />;
  if (p === '/account') return <Account />;
  if (p === '/privacy' || p === '/rights' || p === '/terms') return <Legal page={p.slice(1) as 'privacy'} />;
  const m = p.match(/^\/story\/([^/]+)$/);
  if (m) return <StoryPage key={m[1]} id={decodeURIComponent(m[1])} />;
  return <NotFound />;
}

function Title({ doc, path, lang }: { doc: PublicDoc; path: string; lang: 'ar' | 'en' }) {
  useEffect(() => {
    const site = lang === 'ar' ? 'مزروعاتي | MAZROUATI' : 'Mazrouati | مزروعاتي';
    let title = '';
    const m = path.match(/^\/story\/([^/]+)/);
    if (m) title = tr(doc.stories.find((s) => s.id === decodeURIComponent(m[1]))?.title, lang);
    else for (const k of ['before', 'war', 'growing'] as const) if (path === periodPath(k)) title = tr(doc.periods[k].title, lang);
    for (const k of ['about', 'gallery', 'community', 'contact', 'privacy', 'rights', 'terms'] as const) if (path === '/' + k) title = tr(doc.pages[k].title, lang).replace(/\n/g, ' ');
    if (path === '/account') title = tr(doc.ui.account, lang);
    document.title = title ? `${title} — ${site}` : site;
  }, [doc, path, lang]);
  useEffect(() => { if (!location.pathname.startsWith('/preview')) trackView(path, lang); }, [path, lang]);
  return null;
}

export { storyPath };
