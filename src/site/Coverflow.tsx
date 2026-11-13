import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { PublicPhoto } from '../lib/types.ts';
import { Img, DateTag, Icon } from './ui.tsx';
import { useT } from './state.tsx';

export interface FlowItem { photo: PublicPhoto; plant: string; storyTitle: string; onOpen: () => void; openLabel: string }

const SCALE = [1, 0.76, 0.6, 0.5];
const FADE = [1, 0.9, 0.62, 0.3];
const WINDOW = 3;

/** معرض بتركيز في المنتصف (Coverflow هادئ بلا دوران ثلاثي الأبعاد).
 *  الصورة النشطة أكبر في المنتصف، والمجاورة أصغر على الجانبين بنسبها الطبيعية دون قصّ.
 *  الضغط على صورة جانبية يحرّكها إلى المنتصف؛ الضغط على النشطة يفتح حكايتها أو العرض المكبّر. */
export function Coverflow({ items, start = 0, onChange, label }: { items: FlowItem[]; start?: number; onChange?: (i: number) => void; label: string }) {
  const { t, lang } = useT();
  const rtl = lang === 'ar';
  const [active, setActive] = useState(() => Math.min(Math.max(0, start), Math.max(0, items.length - 1)));
  const [box, setBox] = useState({ w: 1000, h: 520 });
  const [dragX, setDragX] = useState(0);
  const stage = useRef<HTMLDivElement>(null);
  const drag = useRef({ id: -1, x: 0, y: 0, moved: false, horizontal: false });

  useEffect(() => { if (active > items.length - 1) setActive(Math.max(0, items.length - 1)); }, [items.length, active]);
  useEffect(() => { setActive(Math.min(Math.max(0, start), Math.max(0, items.length - 1))); }, [start, items]);

  useLayoutEffect(() => {
    const el = stage.current; if (!el) return;
    const ro = new ResizeObserver(([e]) => setBox({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el); return () => ro.disconnect();
  }, []);

  const go = useCallback((i: number) => {
    const n = Math.min(Math.max(0, i), items.length - 1);
    setActive(n); onChange?.(n);
  }, [items.length, onChange]);

  // المواضع: تراكمية بحسب العرض الفعلي لكل صورة بعد التصغير، مع تداخل خفيف خلف النشطة
  const phone = box.w < 640;
  // على الهاتف: ارتفاع أساسي ثابت، ويتكيّف إطار العرض مع الصورة النشطة فلا تبقى فراغات فوقها وتحتها
  const baseH = phone && typeof window !== 'undefined' ? Math.min(window.innerHeight * 0.56, 480) : box.h;
  const maxW = box.w * (phone ? 0.78 : 0.5);
  const size = (p: PublicPhoto, d: number) => {
    const s = SCALE[Math.min(Math.abs(d), SCALE.length - 1)];
    let h = baseH * s; let w = h * (p.width / p.height);
    const cap = maxW * s; if (w > cap) { w = cap; h = w * (p.height / p.width); }
    return { w, h };
  };
  const pos = new Map<number, { x: number; w: number; h: number; d: number }>();
  if (items[active]) {
    const c = size(items[active].photo, 0); pos.set(active, { x: 0, ...c, d: 0 });
    for (const dir of [1, -1]) {
      let prev = c; let x = 0;
      for (let d = 1; d <= WINDOW; d++) {
        const i = active + d * dir; if (i < 0 || i >= items.length) break;
        const cur = size(items[i].photo, d);
        x += prev.w / 2 + cur.w / 2 - Math.min(cur.w, prev.w) * (box.w < 640 ? 0.32 : 0.22);
        pos.set(i, { x: x * dir, ...cur, d });
        prev = cur;
      }
    }
  }
  const sign = rtl ? -1 : 1;

  const onKey = (e: React.KeyboardEvent) => {
    const k = e.key;
    if (k === 'ArrowLeft' || k === 'ArrowRight') { e.preventDefault(); const fwd = (k === 'ArrowLeft') === rtl; go(active + (fwd ? 1 : -1)); }
    else if (k === 'Home') { e.preventDefault(); go(0); }
    else if (k === 'End') { e.preventDefault(); go(items.length - 1); }
  };

  const onDown = (e: React.PointerEvent) => { drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false, horizontal: false }; };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current; if (d.id !== e.pointerId) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.moved && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) {
      d.moved = true; d.horizontal = Math.abs(dx) > Math.abs(dy);
      if (d.horizontal) stage.current?.setPointerCapture(e.pointerId);
    }
    if (d.moved && d.horizontal) setDragX(dx);
  };
  const onUp = (e: React.PointerEvent) => {
    const d = drag.current; if (d.id !== e.pointerId) return;
    d.id = -1;
    if (d.moved && d.horizontal) {
      const dx = e.clientX - d.x;
      const threshold = Math.min(90, box.w * 0.12);
      if (Math.abs(dx) > threshold) {
        const steps = Math.max(1, Math.min(3, Math.round(Math.abs(dx) / (box.w * 0.35))));
        go(active + (dx < 0 ? 1 : -1) * steps * sign);
      }
    }
    setDragX(0);
  };

  const cur = items[active];
  if (!cur) return null;
  return (
    <div className="flow" role="region" aria-roledescription="carousel" aria-label={label}>
      <div
        className={'flow-stage' + (dragX ? ' dragging' : '')} ref={stage} tabIndex={0} onKeyDown={onKey}
        style={phone && pos.get(active) ? { height: Math.round(pos.get(active)!.h + 24) } : undefined}
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
        onClickCapture={(e) => { if (drag.current.moved) { e.stopPropagation(); e.preventDefault(); drag.current.moved = false; } }}
      >
        {[...pos.entries()].map(([i, p]) => {
          const it = items[i];
          const isActive = i === active;
          const style: React.CSSProperties = {
            width: p.w, height: p.h,
            transform: `translate(-50%, -50%) translateX(${p.x * sign + dragX * (isActive ? 1 : 0.85)}px)`,
            zIndex: 10 - p.d, opacity: FADE[Math.min(p.d, FADE.length - 1)],
          };
          return (
            <button
              key={it.photo.id} type="button" className={'flow-item' + (isActive ? ' on' : '')} style={style}
              onClick={() => (isActive ? it.onOpen() : go(i))}
              aria-label={isActive ? `${it.openLabel}: ${it.storyTitle || it.photo.title[lang]}` : `${t('photoOf', { n: i + 1, total: items.length })}: ${it.photo.title[lang] || it.photo.title.ar}`}
              aria-current={isActive ? 'true' : undefined}
              tabIndex={isActive ? 0 : -1}
            >
              <Img photo={it.photo} sizes={`${Math.round(p.w)}px`} eager={p.d <= 1} />
            </button>
          );
        })}
      </div>

      <div className="flow-caption" aria-live="polite">
        <button type="button" className="flow-arrow" onClick={() => go(active - 1)} disabled={active === 0} aria-label={t('prev')}>
          <span style={{ transform: 'scaleX(-1)', display: 'grid' }}><Icon.arrow /></span>
        </button>
        <div className="flow-text">
          <span className="flow-plant">{cur.plant}</span>
          <strong className="flow-title">{cur.storyTitle || cur.photo.title[lang] || cur.photo.title.ar}</strong>
          <span className="flow-meta">
            {cur.storyTitle && <span>{cur.photo.title[lang] || cur.photo.title.ar}</span>}
            <DateTag photo={cur.photo} />
            <span className="flow-count">{t('photoOf', { n: active + 1, total: items.length })}</span>
          </span>
          <button type="button" className="flow-open" onClick={cur.onOpen}>{cur.openLabel}</button>
        </div>
        <button type="button" className="flow-arrow" onClick={() => go(active + 1)} disabled={active === items.length - 1} aria-label={t('next')}>
          <Icon.arrow />
        </button>
      </div>
      <div className="flow-progress" aria-hidden="true"><i style={{ width: `${((active + 1) / items.length) * 100}%` }} /></div>
    </div>
  );
}
