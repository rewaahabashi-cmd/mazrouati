import { useEffect, useState } from 'react';

type Listener = () => void;
const listeners = new Set<Listener>();
const emit = () => listeners.forEach((l) => l());

export function navigate(to: string, opts: { replace?: boolean; keepScroll?: boolean } = {}) {
  const url = new URL(to, location.href);
  if (url.origin !== location.origin) { location.href = to; return; }
  const same = url.pathname === location.pathname && url.search === location.search;
  const go = () => {
    if (opts.replace) history.replaceState(null, '', url.pathname + url.search + url.hash);
    else history.pushState(null, '', url.pathname + url.search + url.hash);
    emit();
    if (url.hash) requestAnimationFrame(() => document.getElementById(decodeURIComponent(url.hash.slice(1)))?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    else if (!opts.keepScroll && !same) window.scrollTo({ top: 0 });
  };
  const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown };
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (doc.startViewTransition && !reduce && !same) doc.startViewTransition(go); else go();
}

addEventListener('popstate', emit);

export function useLocation() {
  const [, set] = useState(0);
  useEffect(() => { const l = () => set((n) => n + 1); listeners.add(l); return () => { listeners.delete(l); }; }, []);
  return { pathname: location.pathname, search: location.search, hash: location.hash };
}

/** يعترض الروابط الداخلية للتنقل دون إعادة تحميل */
export function onLinkClick(e: React.MouseEvent<HTMLAnchorElement>) {
  const a = e.currentTarget;
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target === '_blank') return;
  const href = a.getAttribute('href');
  if (!href || href.startsWith('mailto:') || href.startsWith('tel:') || /^https?:/.test(href) && new URL(href).origin !== location.origin) return;
  e.preventDefault();
  navigate(href);
}
