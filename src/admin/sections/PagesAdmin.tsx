import { useState } from 'react';
import type { SiteDoc } from '../../lib/types.ts';
import { useStore, friendly } from '../store.tsx';
import { LField, Field, Sortable, PhotoPicker, thumbSrc, newId } from '../kit.tsx';
import { supabase, mediaUrl } from '../../lib/supabase.ts';
import { defaultUi } from '../../lib/defaults.ts';

const PAGE_NAMES: Record<keyof SiteDoc['pages'], string> = {
  about: 'عن مزروعاتي', gallery: 'المعرض', community: 'من مزروعاتكم', contact: 'اتصل بنا', privacy: 'الخصوصية', rights: 'حقوق الصور', terms: 'شروط المشاركة',
};

export function PagesAdmin() {
  const { doc, update, toast } = useStore();
  const [tab, setTab] = useState<'pages' | 'nav' | 'contact' | 'brand' | 'ui'>('pages');
  const [pick, setPick] = useState(false);
  const [q, setQ] = useState('');
  const [logoBusy, setLogoBusy] = useState(false);

  const uploadLogo = async (file?: File) => {
    if (!file) return;
    if (!['image/png', 'image/webp', 'image/jpeg'].includes(file.type) || file.size > 3 * 1024 * 1024) { toast('الشعار: PNG أو WebP أو JPG حتى 3 ميغابايت.'); return; }
    setLogoBusy(true);
    const path = `brand/logo-${Date.now()}.${file.type.split('/')[1]}`;
    const { error } = await supabase.storage.from('media-web').upload(path, file, { contentType: file.type, cacheControl: '31536000' });
    setLogoBusy(false);
    if (error) { toast(friendly(error)); return; }
    update((d) => { d.brand.logo = path; });
    toast('رُفع الشعار. احفظي المسودة وانشري ليظهر.');
  };

  return (
    <>
      <h1>الصفحات والقوائم</h1>
      <div className="tabs">
        {([['pages', 'نصوص الصفحات'], ['nav', 'القائمة'], ['contact', 'التواصل'], ['brand', 'الشعار والاسم'], ['ui', 'نصوص الأزرار والرسائل']] as const).map(([id, l]) => (
          <button key={id} className={'b' + (tab === id ? ' dark' : '')} onClick={() => setTab(id)}>{l}</button>
        ))}
      </div>

      {tab === 'pages' && (Object.keys(PAGE_NAMES) as (keyof SiteDoc['pages'])[]).map((k) => {
        const pg = doc.pages[k];
        const set = (fn: (p: typeof pg) => void) => update((d) => fn(d.pages[k]));
        return (
          <div className="card" key={k}>
            <h2>{PAGE_NAMES[k]}</h2>
            <LField label="العنوان" value={pg.title} onChange={(v) => set((p) => { p.title = v; })} multiline={k === 'about'} />
            {pg.lede !== undefined && <LField label="المقدمة" value={pg.lede} onChange={(v) => set((p) => { p.lede = v; })} multiline />}
            <LField label="النص" value={pg.body} onChange={(v) => set((p) => { p.body = v; })} multiline tall={['about', 'privacy', 'rights', 'terms'].includes(k)} />
            {k === 'about' && (
              <>
                <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 12 }}>
                  {doc.photos.find((p) => p.id === pg.photoId) && <img src={thumbSrc(doc.photos.find((p) => p.id === pg.photoId)!)} alt="" style={{ width: 90, height: 90, objectFit: 'contain', background: 'var(--mat)', borderRadius: 8 }} />}
                  <button className="b small" onClick={() => setPick(true)}>صورة بجانب الكلمة</button>
                </div>
                <LField label="تعليق الصورة" value={pg.caption} onChange={(v) => set((p) => { p.caption = v; })} multiline help="مثل: الشجرة جزء من إطلالة البيت، وليست من النباتات التي زرعتها." />
              </>
            )}
          </div>
        );
      })}

      {tab === 'nav' && (
        <div className="card">
          <h2>روابط القائمة</h2>
          <p className="sub">الرابط المميّز يظهر كزر بارز («شاركنا حكاية نبتتك»).</p>
          <Sortable items={doc.navigation} keyOf={(n) => n.id} onChange={(next) => update((d) => { d.navigation = next; })}
            render={(n) => {
              const set = (fn: (x: typeof n) => void) => update((d) => { const x = d.navigation.find((y) => y.id === n.id); if (x) fn(x); });
              const inp = { padding: 6, borderRadius: 8, border: '1px solid var(--line)', background: 'var(--field)', width: '100%' } as const;
              return (
                <>
                  <div className="grow" style={{ display: 'grid', gap: 4 }}>
                    <input aria-label="النص بالعربية" value={n.label.ar} onChange={(e) => set((x) => { x.label.ar = e.target.value; })} style={inp} />
                    <input aria-label="English label" dir="ltr" value={n.label.en} onChange={(e) => set((x) => { x.label.en = e.target.value; })} style={inp} />
                    <input aria-label="الرابط" dir="ltr" value={n.href} onChange={(e) => set((x) => { x.href = e.target.value; })} style={inp} />
                  </div>
                  <div style={{ display: 'grid', gap: 4, fontSize: '.82rem' }}>
                    <label><input type="checkbox" checked={n.visible} onChange={(e) => set((x) => { x.visible = e.target.checked; })} /> ظاهر</label>
                    <label><input type="checkbox" checked={!!n.featured} onChange={(e) => set((x) => { x.featured = e.target.checked; })} /> مميّز</label>
                    <button className="b small" onClick={() => update((d) => { d.navigation = d.navigation.filter((y) => y.id !== n.id); })}>حذف</button>
                  </div>
                </>
              );
            }} />
          <button className="b" style={{ marginTop: 10 }} onClick={() => update((d) => { d.navigation.push({ id: newId('nav'), label: { ar: 'رابط جديد', en: 'New link' }, href: '/', visible: false }); })}>+ رابط</button>
        </div>
      )}

      {tab === 'contact' && (
        <div className="card">
          <h2>التواصل</h2>
          <Field label="البريد الظاهر في صفحة التواصل"><input type="email" dir="ltr" value={doc.contact.email} onChange={(e) => update((d) => { d.contact.email = e.target.value.trim(); })} /></Field>
          <h3 style={{ fontSize: '1rem' }}>روابط التواصل الاجتماعي</h3>
          {doc.contact.socials.map((s) => (
            <div className="row" key={s.id} style={{ marginBottom: 8 }}>
              <div className="grow grid2">
                <input aria-label="الاسم" value={s.label.ar} onChange={(e) => update((d) => { const x = d.contact.socials.find((y) => y.id === s.id); if (x) x.label = { ar: e.target.value, en: e.target.value }; })} style={{ padding: 6, borderRadius: 8, border: '1px solid var(--line)' }} />
                <input aria-label="الرابط" dir="ltr" value={s.url} onChange={(e) => update((d) => { const x = d.contact.socials.find((y) => y.id === s.id); if (x) x.url = e.target.value.trim(); })} style={{ padding: 6, borderRadius: 8, border: '1px solid var(--line)' }} />
              </div>
              <button className="b small" onClick={() => update((d) => { d.contact.socials = d.contact.socials.filter((y) => y.id !== s.id); })}>حذف</button>
            </div>
          ))}
          <button className="b" onClick={() => update((d) => { d.contact.socials.push({ id: newId('soc'), label: { ar: 'LinkedIn', en: 'LinkedIn' }, url: 'https://' }); })}>+ رابط</button>
        </div>
      )}

      {tab === 'brand' && (
        <div className="card">
          <h2>الشعار والاسم</h2>
          <div className="notice">الموقع يعرض حاليًا الاسم «مزروعاتي» بخط أميري مؤقتًا، إلى أن يصل الشعار الرسمي. ارفعيه هنا حين يجهز (PNG بخلفية شفافة يُفضّل).</div>
          <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 14, flexWrap: 'wrap' }}>
            {doc.brand.logo ? <img src={mediaUrl(doc.brand.logo)} alt="الشعار" style={{ height: 70, background: 'var(--paper)', padding: 6, borderRadius: 8, border: '1px solid var(--line)' }} /> : <span className="pill off">لا يوجد شعار مرفوع</span>}
            <label className="b">{logoBusy ? 'جارٍ الرفع…' : 'رفع الشعار'}<input type="file" hidden accept="image/png,image/webp,image/jpeg" onChange={(e) => uploadLogo(e.target.files?.[0])} /></label>
            {doc.brand.logo && <button className="b small" onClick={() => update((d) => { d.brand.logo = null; })}>الرجوع إلى الاسم النصي</button>}
          </div>
          <LField label="اسم الموقع" value={doc.brand.name} onChange={(v) => update((d) => { d.brand.name = v; })} />
          <LField label="الاسم الكامل" value={doc.brand.author} onChange={(v) => update((d) => { d.brand.author = v; })} />
          <LField label="المكان" value={doc.brand.location} onChange={(v) => update((d) => { d.brand.location = v; })} />
          <LField label="سطر التذييل" value={doc.brand.footer} onChange={(v) => update((d) => { d.brand.footer = v; })} />
          <LField label="الوصف المختصر للموقع" value={doc.brand.tagline} onChange={(v) => update((d) => { d.brand.tagline = v; })} multiline />
        </div>
      )}

      {tab === 'ui' && (
        <div className="card">
          <h2>نصوص الأزرار والرسائل</h2>
          <p className="sub">كل نص يظهر في الواجهة والنماذج ورسائل الخطأ. القيم بين {'{ }'} تُستبدل تلقائيًا، فلا تحذفيها.</p>
          <div className="f"><input placeholder="بحث في النصوص" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          {Object.keys(defaultUi).filter((k) => defaultUi[k].ar || defaultUi[k].en).filter((k) => !q || (k + (doc.ui[k]?.ar || '') + (doc.ui[k]?.en || '')).toLowerCase().includes(q.toLowerCase())).map((k) => (
            <LField key={k} label={k} value={doc.ui[k] || defaultUi[k]} onChange={(v) => update((d) => { d.ui[k] = v; })} multiline={(defaultUi[k].ar || '').length > 60} />
          ))}
        </div>
      )}

      {pick && <PhotoPicker doc={doc} title="صورة صفحة التعريف" onClose={() => setPick(false)} onDone={(ids) => { update((d) => { d.pages.about.photoId = ids[0]; }); setPick(false); }} />}
    </>
  );
}
