import { useEffect, useState, type ReactNode } from 'react';
import { useSite, useT } from './state.tsx';
import { Link, Icon } from './ui.tsx';
import { onLinkClick } from '../lib/router.ts';
import { mediaUrl } from '../lib/env.ts';
import { localePath, stripLocale } from '../lib/content.ts';

function isCurrent(href: string, path: string) {
  const h = href.split('#')[0];
  return h === '/' ? path === '/' : path === h || path.startsWith(h + '/');
}

export function Header({ path }: { path: string }) {
  const { doc, preview, isAdmin, member } = useSite();
  const { t, tr, href, lang } = useT();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => { const f = () => setScrolled(scrollY > 8); f(); addEventListener('scroll', f, { passive: true }); return () => removeEventListener('scroll', f); }, []);
  useEffect(() => setOpen(false), [path]);
  const items = doc.navigation.filter((n) => n.visible);
  const featured = items.find((n) => n.featured);
  const regular = items.filter((n) => !n.featured);
  // زر اللغة يحافظ على الصفحة أو الحكاية الحالية
  const other = lang === 'ar' ? 'en' : 'ar';
  const { path: bare } = stripLocale(location.pathname.replace(/^\/preview/, '') || '/');
  const switchHref = (preview ? '/preview' : '') + localePath(bare, other) + location.search;
  // زائر: «دخول» إلى صفحة الحساب (فيها رابط لوحة التحكم) · مديرة: «لوحة التحكم» · عضو: «حسابي»
  const dash = isAdmin ? t('admin') : member ? t('account') : t('signIn');
  const dashHref = isAdmin ? '/admin' : href('/account');

  return (
    <>
      <a className="skip" href="#main">{t('skip')}</a>
      <div className="utility">
        <div className="wrap">
          <span className="place">{tr(doc.brand.location)}</span>
          <span className="spacer" />
          <a className="dash" href={dashHref} onClick={isAdmin ? undefined : onLinkClick}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><rect x="4" y="10" width="16" height="10" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></svg>
            {dash}
          </a>
          <Link href={switchHref} hrefLang={other} lang={other}>{t('switchLang')}</Link>
        </div>
      </div>
      <header className={'masthead' + (scrolled ? ' scrolled' : '')}>
        <div className="wrap">
          <Link className="wordmark" href={href('/')} aria-label={tr(doc.brand.name)}>
            {doc.brand.logo
              ? <img src={mediaUrl(doc.brand.logo)} alt={tr(doc.brand.name)} />
              : <><span className="ar">مزروعاتي</span><span className="en">MAZROUATI</span></>}
          </Link>
          <nav className="mainnav" aria-label={t('menu')}>
            {regular.map((n) => <Link key={n.id} href={href(n.href)} aria-current={isCurrent(n.href, path) ? 'page' : undefined}>{tr(n.label)}</Link>)}
          </nav>
          {featured && (
            <Link className="share-cta" href={href(featured.href)}>
              <Icon.sprout /><span>{tr(featured.label)}</span>
            </Link>
          )}
          <button className="menu-btn" type="button" onClick={() => setOpen(true)} aria-expanded={open}>{t('menu')}</button>
        </div>
      </header>
      {open && (
        <div className="drawer" onClick={(e) => e.target === e.currentTarget && setOpen(false)}>
          <nav aria-label={t('menu')}>
            <button className="close" type="button" onClick={() => setOpen(false)}>{t('closeMenu')}</button>
            {items.map((n) => <Link key={n.id} href={href(n.href)} aria-current={isCurrent(n.href, path) ? 'page' : undefined}>{tr(n.label)}</Link>)}
            <a href={dashHref} onClick={isAdmin ? undefined : onLinkClick} style={{ fontSize: '1rem' }}>{dash}</a>
            {!isAdmin && <a href="/admin" style={{ fontSize: '1rem' }}>{t('admin')}</a>}
          </nav>
        </div>
      )}
    </>
  );
}

export function Footer() {
  const { doc } = useSite();
  const { t, tr, href } = useT();
  const year = new Date().getFullYear();
  const nav = doc.navigation.filter((n) => n.visible && !n.featured);
  return (
    <footer className="footer">
      <div className="wrap">
        <div className="grid">
          <div>
            <div className="brand">{tr(doc.brand.name)}</div>
            <p>{tr(doc.brand.footer)}</p>
            <p>{tr(doc.brand.author)} — {tr(doc.brand.location)}</p>
            <a href={`mailto:${doc.contact.email}`}>{doc.contact.email}</a>
            {doc.contact.socials.map((s) => <a key={s.id} href={s.url} rel="noopener" target="_blank">{tr(s.label)}</a>)}
          </div>
          <div>{nav.slice(0, Math.ceil(nav.length / 2)).map((n) => <Link key={n.id} href={href(n.href)}>{tr(n.label)}</Link>)}</div>
          <div>
            {nav.slice(Math.ceil(nav.length / 2)).map((n) => <Link key={n.id} href={href(n.href)}>{tr(n.label)}</Link>)}
            <Link href={href('/privacy')}>{t('privacy')}</Link>
            <Link href={href('/rights')}>{t('rights')}</Link>
            <Link href={href('/terms')}>{t('terms')}</Link>
            <Link href={href('/account')}>{t('account')}</Link>
            <a href="/admin">{t('admin')}</a>
          </div>
        </div>
        <div className="base"><span>© {year} {tr(doc.brand.name)} | MAZROUATI — {tr(doc.brand.author)}</span><span>{t('rightsNote')}</span></div>
      </div>
    </footer>
  );
}

export function Shell({ path, children }: { path: string; children: ReactNode }) {
  const { preview } = useSite();
  const { t } = useT();
  return (
    <>
      {preview && <div className="preview-banner"><span>{t('previewBanner')}</span><a href="/admin">العودة إلى لوحة التحكم</a></div>}
      <Header path={path} />
      <main id="main" tabIndex={-1}>{children}</main>
      <Footer />
    </>
  );
}
