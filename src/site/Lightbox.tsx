import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { PublicPhoto } from '../lib/types.ts';
import { mediaUrl } from '../lib/env.ts';
import { srcSet, Icon, DateTag } from './ui.tsx';
import { useT } from './state.tsx';

export interface LightGroup { label: string; photos: PublicPhoto[] }

/** عرض مكبّر: سحب للتنقل، نقر مزدوج للتكبير والتحريك، أسهم ولوحة مفاتيح،
 *  وشريط «خط نمو» يجمع الصور بحسب مراحل الحكاية. */
export function Lightbox({ groups, startId, onClose }: { groups: LightGroup[]; startId: string; onClose: () => void }) {
  const { t, tr, lang } = useT();
  const flat = groups.flatMap((g, gi) => g.photos.map((p) => ({ p, gi })));
  const [i, setI] = useState(Math.max(0, flat.findIndex((x) => x.p.id === startId)));
  const [zoom, setZoom] = useState(false);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dx, setDx] = useState(0);
  const pointer = useRef({ id: -1, x: 0, y: 0, px: 0, py: 0, moved: false, t: 0 });
  const closeBtn = useRef<HTMLButtonElement>(null);
  const lastTap = useRef(0);
  const vine = useRef<HTMLDivElement>(null);
  const rtl = lang === 'ar';
  const cur = flat[i];

  const go = (n: number) => { if (n < 0 || n >= flat.length) return; setI(n); setZoom(false); setPan({ x: 0, y: 0 }); };

  useEffect(() => {
    const prevFocus = document.activeElement as HTMLElement | null;
    closeBtn.current?.focus();
    const overflow = document.body.style.overflow; document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = overflow; prevFocus?.focus?.(); };
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowLeft') go(i + (rtl ? 1 : -1));
      else if (e.key === 'ArrowRight') go(i + (rtl ? -1 : 1));
    };
    addEventListener('keydown', onKey); return () => removeEventListener('keydown', onKey);
  });
  useEffect(() => { vine.current?.querySelector('.on')?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); }, [i]);
  // تحميل مسبق للصورة التالية والسابقة
  useEffect(() => { for (const n of [i - 1, i + 1]) if (flat[n]) { const im = new Image(); im.srcset = srcSet(flat[n].p); im.sizes = '100vw'; } }, [i]);

  if (!cur) return null;
  const big = cur.p.variants[cur.p.variants.length - 1]?.path || cur.p.src;

  const down = (e: React.PointerEvent) => { pointer.current = { id: e.pointerId, x: e.clientX, y: e.clientY, px: pan.x, py: pan.y, moved: false, t: Date.now() }; (e.currentTarget as Element).setPointerCapture(e.pointerId); };
  const move = (e: React.PointerEvent) => {
    const p = pointer.current; if (p.id !== e.pointerId) return;
    const mx = e.clientX - p.x, my = e.clientY - p.y;
    if (Math.abs(mx) > 6 || Math.abs(my) > 6) p.moved = true;
    if (zoom) setPan({ x: p.px + mx, y: p.py + my }); else setDx(mx);
  };
  const up = (e: React.PointerEvent) => {
    const p = pointer.current; if (p.id !== e.pointerId) return; p.id = -1;
    if (!zoom && Math.abs(dx) > 60) go(i + (dx < 0 ? 1 : -1) * (rtl ? -1 : 1));
    else if (!p.moved) {
      const now = Date.now();
      if (now - lastTap.current < 320) { setZoom((z) => !z); setPan({ x: 0, y: 0 }); lastTap.current = 0; }
      else lastTap.current = now;
    }
    setDx(0);
  };
  return createPortal(
    <div className="lightbox" role="dialog" aria-modal="true" aria-label={tr(cur.p.title)} dir={rtl ? 'rtl' : 'ltr'}>
      <div className="bg" style={{ backgroundImage: `url("${mediaUrl(cur.p.variants[0]?.path || cur.p.src)}")` }} />
      <div className="top">
        <span className="count">{t('photoOf', { n: i + 1, total: flat.length })}</span>
        <span className="stage-name">{groups[cur.gi]?.label}</span>
        <button type="button" onClick={() => { setZoom((z) => !z); setPan({ x: 0, y: 0 }); }} aria-pressed={zoom} aria-label={t('zoom')}><Icon.zoom /></button>
        <button type="button" ref={closeBtn} onClick={onClose} aria-label={t('close')}><Icon.close /></button>
      </div>
      <div className="stage-view" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <img
          key={cur.p.id}
          src={mediaUrl(big)} srcSet={srcSet(cur.p)} sizes="100vw" alt={tr(cur.p.alt)} width={cur.p.width} height={cur.p.height}
          className={zoom ? 'zoomed' : ''} draggable={false}
          style={{ transform: zoom ? `translate(${pan.x}px, ${pan.y}px) scale(2)` : `translateX(${dx}px)`, transition: pointer.current.id >= 0 ? 'none' : undefined }}
        />
        <button type="button" className="nav prev" onClick={() => go(i - 1)} disabled={i === 0} aria-label={t('prev')}><span style={{ transform: 'scaleX(-1)', display: 'grid' }}><Icon.arrow /></span></button>
        <button type="button" className="nav next" onClick={() => go(i + 1)} disabled={i === flat.length - 1} aria-label={t('next')}><Icon.arrow /></button>
      </div>
      <div className="bottom">
        <p className="caption">{tr(cur.p.title)}<span className="meta">{tr(cur.p.alt)} · <DateTag photo={cur.p} /></span></p>
        {flat.length > 1 && (
          <div className="vine" ref={vine} aria-label={t('growthLine')}>
            {groups.map((g, gi) => [
              groups.length > 1 && g.label ? <span key={'s' + gi} className="sep">{g.label}</span> : null,
              ...g.photos.map((p) => {
                const n = flat.findIndex((x) => x.p.id === p.id);
                return (
                  <button key={p.id} type="button" className={n === i ? 'on' : ''} onClick={() => go(n)} aria-label={tr(p.title)} aria-current={n === i ? 'true' : undefined}>
                    <img src={mediaUrl(p.variants[0]?.path || p.src)} alt="" width={Math.round(52 * p.width / p.height)} height={52} loading="lazy" />
                  </button>
                );
              }),
            ])}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
