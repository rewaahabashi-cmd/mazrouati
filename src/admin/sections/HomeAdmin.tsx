import { useState } from 'react';
import type { Period, SiteDoc } from '../../lib/types.ts';
import { useStore } from '../store.tsx';
import { LField, Field, Sortable, PhotoPicker, thumbSrc, newId } from '../kit.tsx';

const SECTION_NAMES: Record<string, string> = {
  periods: 'الفصول الثلاثة', 'album-before': 'ألبوم «قبل الحرب»', 'album-war': 'ألبوم «أثناء الحرب»', 'album-growing': 'ألبوم «ما زلت أزرع»',
  quote: 'الاقتباس', moments: 'لحظات بين النباتات', invite: 'دعوة المشاركة',
};
const PERIOD_NAMES: Record<Period, string> = { before: 'قبل الحرب', war: 'أثناء الحرب', growing: 'ما زلت أزرع' };
type Pick = { kind: 'hero' } | { kind: 'moments' } | { kind: 'cover'; p: Period } | { kind: 'album'; p: Period };

export function HomeAdmin() {
  const { doc, update } = useStore();
  const [pick, setPick] = useState<Pick | null>(null);
  const photo = (id: string | null | undefined) => doc.photos.find((p) => p.id === id);
  const Thumb = ({ id, onPick, onClear }: { id: string | null | undefined; onPick: () => void; onClear?: () => void }) => {
    const p = photo(id);
    return (
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 12 }}>
        {p ? <img src={thumbSrc(p)} alt="" style={{ width: 90, height: 90, objectFit: 'contain', background: 'var(--mat)', borderRadius: 8 }} /> : <span className="pill off">لا صورة</span>}
        <button className="b small" onClick={onPick}>اختيار صورة</button>
        {p && onClear && <button className="b small" onClick={onClear}>إزالة</button>}
      </div>
    );
  };
  const h = doc.home;
  const setHome = (fn: (h: SiteDoc['home']) => void) => update((d) => fn(d.home));

  return (
    <>
      <h1>الرئيسية والألبومات</h1>
      <p className="lead">اختاري صورة الواجهة، ورتّبي أقسام الصفحة الرئيسية وأظهريها أو أخفيها، ورتّبي صور كل ألبوم واربطيها بحكاياتها.</p>

      <div className="card">
        <h2>الافتتاحية</h2>
        <Thumb id={h.hero.photoId} onPick={() => setPick({ kind: 'hero' })} />
        <LField label="السطر الصغير فوق العنوان" value={h.hero.eyebrow} onChange={(v) => setHome((x) => { x.hero.eyebrow = v; })} />
        <LField label="العنوان" value={h.hero.title} onChange={(v) => setHome((x) => { x.hero.title = v; })} multiline help="سطر جديد = انتقال للسطر التالي في العنوان." />
        <LField label="النص" value={h.hero.body} onChange={(v) => setHome((x) => { x.hero.body = v; })} multiline />
        <LField label="تعليق تحت النص" value={h.hero.caption} onChange={(v) => setHome((x) => { x.hero.caption = v; })} />
        <div className="grid2">
          <LField label="نص الزر" value={h.hero.cta} onChange={(v) => setHome((x) => { x.hero.cta = v; })} />
          <Field label="رابط الزر"><input value={h.hero.ctaHref} dir="ltr" onChange={(e) => setHome((x) => { x.hero.ctaHref = e.target.value; })} /></Field>
        </div>
      </div>

      <div className="card">
        <h2>ترتيب الأقسام وإظهارها</h2>
        <Sortable items={h.sections} keyOf={(s) => s.id} onChange={(next) => setHome((x) => { x.sections = next; })}
          render={(s) => (
            <>
              <div className="grow"><div className="t">{SECTION_NAMES[s.id]}</div></div>
              <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <input type="checkbox" checked={s.visible} onChange={(e) => setHome((x) => { const y = x.sections.find((z) => z.id === s.id); if (y) y.visible = e.target.checked; })} />
                ظاهر
              </label>
            </>
          )} />
      </div>

      {(['before', 'war', 'growing'] as Period[]).map((p) => {
        const info = doc.periods[p];
        return (
          <div className="card" key={p}>
            <h2>فصل «{PERIOD_NAMES[p]}»</h2>
            <LField label="العنوان" value={info.title} onChange={(v) => update((d) => { d.periods[p].title = v; })} />
            <LField label="الجملة المختصرة" value={info.tagline} onChange={(v) => update((d) => { d.periods[p].tagline = v; })} />
            <LField label="نص الفصل" value={info.lede} onChange={(v) => update((d) => { d.periods[p].lede = v; })} multiline />
            <div className="lab" style={{ fontWeight: 600, fontSize: '.86rem' }}>غلاف الفصل (للمعاينة عند المشاركة)</div>
            <Thumb id={info.cover} onPick={() => setPick({ kind: 'cover', p })} onClear={() => update((d) => { d.periods[p].cover = null; })} />
            <h3 style={{ fontSize: '1.05rem' }}>صور الألبوم ({info.album.length})</h3>
            <Sortable items={info.album} keyOf={(s) => s.id} onChange={(next) => update((d) => { d.periods[p].album = next; })}
              render={(s) => {
                const ph = photo(s.photoId);
                return (
                  <>
                    {ph && <img className="th" src={thumbSrc(ph)} alt="" />}
                    <div className="grow">
                      <input aria-label="عنوان الشريحة" value={s.title.ar} onChange={(e) => update((d) => { const x = d.periods[p].album.find((y) => y.id === s.id); if (x) x.title = { ...x.title, ar: e.target.value }; })} style={{ width: '100%', padding: 6, borderRadius: 8, border: '1px solid var(--line)', background: 'var(--field)', marginBottom: 4 }} />
                      <input aria-label="Slide title" dir="ltr" value={s.title.en} onChange={(e) => update((d) => { const x = d.periods[p].album.find((y) => y.id === s.id); if (x) x.title = { ...x.title, en: e.target.value }; })} style={{ width: '100%', padding: 6, borderRadius: 8, border: '1px solid var(--line)', background: 'var(--field)' }} />
                    </div>
                    <select aria-label="الحكاية" value={s.storyId} onChange={(e) => update((d) => { const x = d.periods[p].album.find((y) => y.id === s.id); if (x) x.storyId = e.target.value; })} style={{ maxWidth: 160, padding: 6, borderRadius: 8, border: '1px solid var(--line)', background: 'var(--field)' }}>
                      <option value="">بدون (يفتح المعرض)</option>
                      {doc.stories.map((st) => <option key={st.id} value={st.id}>{st.plant.ar || st.title.ar}</option>)}
                    </select>
                    <button className="b small" onClick={() => update((d) => { d.periods[p].album = d.periods[p].album.filter((y) => y.id !== s.id); })}>إزالة</button>
                  </>
                );
              }} />
            <button className="b" style={{ marginTop: 10 }} onClick={() => setPick({ kind: 'album', p })}>+ إضافة صور للألبوم</button>
          </div>
        );
      })}

      <div className="card">
        <h2>الاقتباس</h2>
        <LField label="النص" value={h.quote.body} onChange={(v) => setHome((x) => { x.quote.body = v; })} multiline />
        <LField label="النسبة" value={h.quote.caption} onChange={(v) => setHome((x) => { x.quote.caption = v; })} />
      </div>
      <div className="card">
        <h2>لحظات بين النباتات</h2>
        <Thumb id={h.moments.photoId} onPick={() => setPick({ kind: 'moments' })} />
        <LField label="السطر الصغير" value={h.moments.eyebrow} onChange={(v) => setHome((x) => { x.moments.eyebrow = v; })} />
        <LField label="العنوان" value={h.moments.title} onChange={(v) => setHome((x) => { x.moments.title = v; })} />
        <LField label="النص" value={h.moments.body} onChange={(v) => setHome((x) => { x.moments.body = v; })} multiline />
        <div className="grid2">
          <LField label="نص الرابط" value={h.moments.cta} onChange={(v) => setHome((x) => { x.moments.cta = v; })} />
          <Field label="الحكاية المرتبطة"><select value={h.moments.storyId} onChange={(e) => setHome((x) => { x.moments.storyId = e.target.value; })}>{doc.stories.map((s) => <option key={s.id} value={s.id}>{s.plant.ar || s.title.ar}</option>)}</select></Field>
        </div>
      </div>
      <div className="card">
        <h2>دعوة المشاركة</h2>
        <LField label="العنوان" value={h.invite.title} onChange={(v) => setHome((x) => { x.invite.title = v; })} />
        <LField label="النص" value={h.invite.body} onChange={(v) => setHome((x) => { x.invite.body = v; })} multiline />
        <LField label="نص الزر" value={h.invite.cta} onChange={(v) => setHome((x) => { x.invite.cta = v; })} />
      </div>

      {pick && (
        <PhotoPicker doc={doc} multiple={pick.kind === 'album'} title="اختيار صورة" onClose={() => setPick(null)}
          onDone={(ids) => {
            update((d) => {
              if (pick.kind === 'hero') d.home.hero.photoId = ids[0];
              else if (pick.kind === 'moments') d.home.moments.photoId = ids[0];
              else if (pick.kind === 'cover') d.periods[pick.p].cover = ids[0];
              else for (const id of ids) {
                if (d.periods[pick.p].album.some((s) => s.photoId === id)) continue;
                const ph = d.photos.find((x) => x.id === id)!;
                d.periods[pick.p].album.push({ id: newId('slide'), photoId: id, storyId: ph.storyId || '', title: { ...ph.title } });
              }
            });
            setPick(null);
          }} />
      )}
    </>
  );
}
