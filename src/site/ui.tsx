import { useState, type ReactNode } from 'react';
import type { PublicPhoto } from '../lib/types.ts';
import { mediaUrl } from '../lib/env.ts';
import { onLinkClick } from '../lib/router.ts';
import { formatDate } from '../lib/content.ts';
import { useT } from './state.tsx';

export function Link({ href, children, ...rest }: { href: string; children: ReactNode } & React.AnchorHTMLAttributes<HTMLAnchorElement>) {
  return <a href={href} onClick={onLinkClick} {...rest}>{children}</a>;
}

export function srcSet(p: Pick<PublicPhoto, 'variants'>) {
  return p.variants.map((v) => `${mediaUrl(v.path)} ${v.w}w`).join(', ');
}

/** صورة متجاوبة: أبعاد ثابتة لمنع القفز، تحميل كسول، ولا قصّ للمحتوى */
export function Img({ photo, sizes, eager, className, style }: { photo: PublicPhoto; sizes: string; eager?: boolean; className?: string; style?: React.CSSProperties }) {
  const { tr } = useT();
  const [ready, setReady] = useState(false);
  const small = photo.variants[0]?.path || photo.src;
  return (
    <img
      src={mediaUrl(small)}
      srcSet={srcSet(photo)}
      sizes={sizes}
      width={photo.width}
      height={photo.height}
      alt={tr(photo.alt)}
      loading={eager ? 'eager' : 'lazy'}
      fetchPriority={eager ? 'high' : undefined}
      decoding="async"
      className={[className, ready ? 'ready' : ''].filter(Boolean).join(' ')}
      style={{ objectPosition: photo.focal, ...style }}
      onLoad={() => setReady(true)}
      ref={(el) => { if (el?.complete && el.naturalWidth && !ready) setReady(true); }}
      draggable={false}
    />
  );
}

export function DateTag({ photo }: { photo: PublicPhoto }) {
  const { t, lang } = useT();
  if (photo.date.kind === 'unknown' || !photo.date.value) return <span className="date-tag">{t('unknownDate')}</span>;
  const d = formatDate(photo.date, lang);
  if (photo.date.kind === 'documented') return <span className="date-tag">{d}</span>;
  return <span className="date-tag"><abbr title={t('approxHelp')}>{lang === 'ar' ? `نحو ${d}` : `c. ${d}`}</abbr></span>;
}

/** شكل ثابت لكل صورة (ميل ودبوس أو شريط) يُشتق من معرّفها، فلا يتغيّر بين الزيارات. */
function printLook(id: string) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  const tilts = [-2.2, 1.6, -1.1, 2.4, -1.8, 0.9, 1.3, -2.6];
  return { tilt: tilts[h % tilts.length], pin: (h >> 3) % 2 === 0 };
}

export function Plate({ photo, sizes, onOpen, caption, eager, tape, index, className }: {
  photo: PublicPhoto; sizes: string; onOpen?: () => void; caption?: boolean; eager?: boolean; tape?: boolean; index?: number; className?: string;
}) {
  const { t, tr } = useT();
  const landscape = photo.width > photo.height * 1.15;
  const look = printLook(photo.id);
  const pin = tape ? false : look.pin;
  const frame = (
    <div className="frame" style={{ aspectRatio: `${photo.width} / ${photo.height}` }}>
      <Img photo={photo} sizes={sizes} eager={eager} />
    </div>
  );
  return (
    <figure
      className={['plate', 'print', landscape ? 'landscape' : 'portrait', className].filter(Boolean).join(' ')}
      style={{ '--ar': photo.width / photo.height, '--tilt': `${look.tilt}deg` } as React.CSSProperties}
    >
      {pin ? <span className="pin" aria-hidden="true" /> : <span className="tape" aria-hidden="true" />}
      {onOpen ? <button className="zoom" onClick={onOpen} aria-label={`${t('zoom')}: ${tr(photo.title)}`}>{frame}</button> : frame}
      {caption !== false ? (
        <figcaption>
          <span className="hand">{index != null && <span className="no">{index}</span>}{tr(photo.title)}</span>
          <span className="meta">
            <DateTag photo={photo} />
            {photo.pending && <span className="pending-tag">{t('undetermined')}</span>}
          </span>
        </figcaption>
      ) : <span className="print-foot" aria-hidden="true" />}
    </figure>
  );
}

export const Icon = {
  arrow: () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>,
  close: () => <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>,
  leaf: () => <svg viewBox="0 0 32 32" fill="none" aria-hidden="true"><path d="M5 27C5 13 13 5 27 5c0 14-8 22-22 22Z" fill="currentColor" opacity=".9" /><path d="M5 27 19 13" stroke="var(--paper)" strokeWidth="1.4" /></svg>,
  sprout: () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M12 21v-8M12 13c0-4 3-7 8-7 0 4-3 7-8 7ZM12 15c0-3-2-5-6-5 0 3 2 5 6 5Z" /></svg>,
  zoom: () => <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><circle cx="11" cy="11" r="6" /><path d="m20 20-4.5-4.5M11 8v6M8 11h6" /></svg>,
  linkedin: () => <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M4.98 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5ZM3 9h4v12H3zM9 9h3.8v1.7h.05c.53-1 1.83-2.05 3.77-2.05C20.6 8.65 21 11.3 21 14.7V21h-4v-5.6c0-1.34-.03-3.06-1.86-3.06-1.87 0-2.15 1.46-2.15 2.96V21H9z" /></svg>,
  copy: () => <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3" /></svg>,
};
