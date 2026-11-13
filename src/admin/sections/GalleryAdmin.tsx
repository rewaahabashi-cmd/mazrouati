import { useState } from 'react';
import { useStore } from '../store.tsx';
import { Sortable, PhotoPicker, thumbSrc } from '../kit.tsx';
import { placePhoto } from './Stories.tsx';

export function GalleryAdmin() {
  const { doc, update } = useStore();
  const [picker, setPicker] = useState(false);
  const photos = new Map(doc.photos.map((p) => [p.id, p]));
  const order = doc.gallery.order.filter((id) => photos.get(id)?.status === 'published');
  const stories = doc.stories;
  return (
    <>
      <h1>المعرض</h1>
      <p className="lead">هذا ترتيب الصور في صفحة المعرض (العرض بتركيز في المنتصف). اسحبي لإعادة الترتيب، واربطي كل صورة بحكايتها؛ الضغط على الصورة النشطة في الموقع يفتح حكايتها، وإن لم تكن لها حكاية تُفتح مكبّرة. إزالة صورة من المعرض لا تحذفها.</p>
      <div style={{ display: 'flex', gap: 8, marginBottom: 14, flexWrap: 'wrap' }}>
        <button className="b" onClick={() => setPicker(true)}>+ إضافة صور إلى المعرض</button>
        <a className="b" href="/preview/gallery" target="_blank" rel="noopener">معاينة المعرض (بعد الحفظ)</a>
        <span className="pill" style={{ alignSelf: 'center' }}>{order.length} صورة</span>
      </div>
      <Sortable items={order} keyOf={(id) => id} onChange={(next) => update((d) => { d.gallery.order = next; })}
        render={(id) => {
          const p = photos.get(id)!;
          return (
            <>
              <img className="th" src={thumbSrc(p)} alt="" loading="lazy" />
              <div className="grow">
                <div className="t">{p.title.ar}</div>
                <div className="m"><span>{p.id}</span>{p.review.needed && <span className="pill warn">هوية غير مؤكدة</span>}</div>
              </div>
              <select aria-label="الحكاية" value={p.storyId || ''} style={{ maxWidth: 180, padding: 6, borderRadius: 8, border: '1px solid var(--line)', background: 'var(--field)' }}
                onChange={(e) => update((d) => {
                  const sid = e.target.value;
                  if (!sid) { for (const s of d.stories) for (const st of s.stages) st.photoIds = st.photoIds.filter((x) => x !== id); const ph = d.photos.find((x) => x.id === id); if (ph) ph.storyId = null; return; }
                  const s = d.stories.find((x) => x.id === sid)!;
                  if (!s.stages.length) s.stages.push({ id: 'stage-1', title: { ar: '', en: '' }, body: { ar: '', en: '' }, photoIds: [] });
                  placePhoto(d, id, sid, s.stages[s.stages.length - 1].id);
                })}>
                <option value="">بلا حكاية (تُفتح مكبّرة)</option>
                {stories.map((s) => <option key={s.id} value={s.id}>{s.plant.ar || s.title.ar}</option>)}
              </select>
              <button className="b small" onClick={() => update((d) => { d.gallery.order = d.gallery.order.filter((x) => x !== id); })}>إزالة</button>
            </>
          );
        }} />
      {picker && <PhotoPicker doc={doc} multiple title="إضافة إلى المعرض" onClose={() => setPicker(false)}
        onDone={(ids) => { update((d) => { for (const id of ids) if (!d.gallery.order.includes(id)) d.gallery.order.push(id); }); setPicker(false); }} />}
    </>
  );
}
