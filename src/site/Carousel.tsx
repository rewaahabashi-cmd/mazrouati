import { useEffect, useRef, useState } from 'react';
import type { PublicPhoto } from '../lib/types.ts';
import { Img, Icon, Link } from './ui.tsx';
import { useT } from './state.tsx';

export interface CarouselItem { key: string; photo: PublicPhoto; plant: string; title: string; href: string }

/** ألبوم أفقي واحد قابل لإعادة الاستخدام: سحب طبيعي، أسهم، لوحة مفاتيح، RTL، بلا تشغيل تلقائي.
 *  كل صورة بنسبتها الأصلية (ارتفاع ثابت وعرض طبيعي) فلا يُقصّ النبات. */
export function Carousel({ items, label, height }: { items: CarouselItem[]; label: string; height?: string }) {
  const { t, lang } = useT();
  const track = useRef<HTMLDivElement>(null);
  const [progress, setProgress] = useState(0);
  const [edges, setEdges] = useState({ start: true, end: false });
  const drag = useRef({ down: false, x: 0, left: 0, moved: false });
  const rtl = lang === 'ar';

  const measure = () => {
    const el = track.current; if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    const pos = Math.abs(el.scrollLeft);
    setProgress(max > 0 ? Math.min(1, pos / max) : 1);
    setEdges({ start: pos < 4, end: pos > max - 4 });
  };
  useEffect(() => { measure(); const r = new ResizeObserver(measure); if (track.current) r.observe(track.current); return () => r.disconnect(); }, [items.length]);

  const step = (dir: 1 | -1) => {
    const el = track.current; if (!el) return;
    const amount = Math.max(240, el.clientWidth * 0.7) * dir * (rtl ? -1 : 1);
    el.scrollBy({ left: amount, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const forward = (e.key === 'ArrowLeft') === rtl;
    step(forward ? 1 : -1);
  };

  // سحب بالفأرة على الكمبيوتر؛ اللمس يستخدم التمرير الأصلي للمتصفح
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.pointerType !== 'mouse' || !track.current) return;
    drag.current = { down: true, x: e.clientX, left: track.current.scrollLeft, moved: false };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current; const el = track.current;
    if (!d.down || !el) return;
    const dx = e.clientX - d.x;
    if (!d.moved && Math.abs(dx) > 6) { d.moved = true; el.classList.add('dragging'); el.setPointerCapture(e.pointerId); }
    if (d.moved) el.scrollLeft = d.left - dx;
  };
  const endDrag = () => {
    const el = track.current; drag.current.down = false;
    if (el?.classList.contains('dragging')) { el.classList.remove('dragging'); }
  };

  return (
    <div className="carousel" role="region" aria-roledescription="carousel" aria-label={label}>
      <div
        className="track" ref={track} tabIndex={0} onScroll={measure} onKeyDown={onKey}
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={endDrag} onPointerCancel={endDrag} onPointerLeave={endDrag}
        onClickCapture={(e) => { if (drag.current.moved) { e.preventDefault(); e.stopPropagation(); drag.current.moved = false; } }}
        style={height ? ({ '--slide-h': height } as React.CSSProperties) : undefined}
      >
        {items.map((it, i) => (
          <Link key={it.key} href={it.href} className="slide" aria-label={`${it.plant}: ${it.title}`} aria-roledescription="slide" data-index={i + 1}>
            <div className="frame" style={{ aspectRatio: `${it.photo.width} / ${it.photo.height}` }}>
              <Img photo={it.photo} sizes={`(max-width: 700px) 70vw, ${Math.round(420 * it.photo.width / it.photo.height)}px`} eager={i < 2} />
            </div>
            <div className="cap">
              <span className="plant">{it.plant}</span>
              <div className="title">{it.title}</div>
            </div>
          </Link>
        ))}
      </div>
      <div className="controls">
        <div className="arrows">
          <button type="button" onClick={() => step(-1)} disabled={edges.start} aria-label={t('prev')}><span style={{ transform: 'scaleX(-1)', display: 'grid' }}><Icon.arrow /></span></button>
          <button type="button" onClick={() => step(1)} disabled={edges.end} aria-label={t('next')}><Icon.arrow /></button>
        </div>
        <div className="growbar" aria-hidden="true"><i style={{ width: `${Math.max(6, progress * 100)}%` }} /></div>
        <span className="hint" aria-hidden="true">{t('drag')}</span>
      </div>
    </div>
  );
}
