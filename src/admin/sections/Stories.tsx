import { useState } from 'react';
import type { Story, Stage, SiteDoc } from '../../lib/types.ts';
import { useStore } from '../store.tsx';
import { LField, Field, PhotoPicker, Sortable, thumbSrc, copyText, newId } from '../kit.tsx';
import { linkedInPost, linkedInArticle, defaultShare, localePath, storyPath } from '../../lib/content.ts';

const PERIOD_NAMES: Record<string, string> = { before: 'قبل الحرب', war: 'أثناء الحرب', growing: 'ما زلت أزرع', none: 'خارج الفصول (صفحة مستقلة)' };
const STATUS: Record<string, string> = { published: 'منشورة', draft: 'مسودة (مخفية)', archived: 'مؤرشفة' };

/** نقل الصورة إلى مرحلة: تُزال من أي مرحلة أخرى (لكل صورة مكان واحد) ويُحدَّث ربطها بالحكاية */
export function placePhoto(d: SiteDoc, photoId: string, storyId: string, stageId: string) {
  for (const s of d.stories) for (const st of s.stages) st.photoIds = st.photoIds.filter((x) => x !== photoId);
  const st = d.stories.find((s) => s.id === storyId)?.stages.find((x) => x.id === stageId);
  st?.photoIds.push(photoId);
  const p = d.photos.find((x) => x.id === photoId); if (p) p.storyId = storyId;
}

export function Stories() {
  const { doc, update, toast } = useStore();
  const [sel, setSel] = useState<string>(doc.stories[0]?.id || '');
  const [filter, setFilter] = useState('all');
  const story = doc.stories.find((s) => s.id === sel);
  const visible = doc.stories.filter((s) => filter === 'all' || s.period === filter || (filter === 'archived' && s.status === 'archived'));

  const addStory = () => {
    const raw = prompt('معرّف قصير بالإنجليزية للرابط (مثل: mint أو lemon-tree):', '');
    if (!raw) return;
    const id = raw.trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '');
    if (!id || doc.stories.some((s) => s.id === id)) { toast('المعرّف فارغ أو مستخدم من قبل.'); return; }
    update((d) => {
      const s: Story = {
        id, period: 'growing', status: 'draft', order: d.stories.length, cover: null,
        plant: { ar: '', en: '' }, title: { ar: 'حكاية جديدة', en: 'A new story' }, subtitle: { ar: '', en: '' }, intro: { ar: '', en: '' },
        stages: [{ id: 'stage-1', title: { ar: '', en: '' }, body: { ar: '', en: '' }, photoIds: [] }],
        share: { ar: '', en: '' }, enStatus: 'needs_review', commentsEnabled: true, review: '',
      };
      d.stories.push(s);
    });
    setSel(id);
  };

  return (
    <>
      <h1>الحكايات</h1>
      <p className="lead">عدّلي النصوص بالعربية والإنجليزية، ورتّبي مراحل النمو وصور كل مرحلة. لكل صورة مكان واحد داخل حكاية واحدة.</p>
      <div className="split">
        <div className="side card">
          <div className="f"><select value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="تصفية">
            <option value="all">كل الحكايات</option><option value="before">قبل الحرب</option><option value="war">أثناء الحرب</option><option value="growing">ما زلت أزرع</option><option value="none">خارج الفصول</option><option value="archived">المؤرشفة</option>
          </select></div>
          <Sortable items={visible} keyOf={(s) => s.id}
            onChange={(next) => update((d) => { next.forEach((s, i) => { const x = d.stories.find((y) => y.id === s.id); if (x) x.order = i; }); d.stories.sort((a, b) => a.order - b.order); })}
            render={(s) => (
              <div className="grow selectable" onClick={() => setSel(s.id)} style={{ cursor: 'pointer' }}>
                <div className="t" style={{ color: s.id === sel ? 'var(--accent)' : undefined }}>{s.plant.ar || s.title.ar}</div>
                <div className="m"><span>{PERIOD_NAMES[s.period]}</span><span className={'pill ' + (s.status === 'published' ? 'ok' : 'off')}>{STATUS[s.status]}</span>{s.enStatus === 'needs_review' && <span className="pill warn">EN</span>}</div>
              </div>
            )} />
          <button className="b" style={{ marginTop: 12 }} onClick={addStory}>+ حكاية جديدة</button>
        </div>
        <div>{story ? <StoryEditor key={story.id} story={story} /> : <p>اختاري حكاية.</p>}</div>
      </div>
    </>
  );
}

function StoryEditor({ story }: { story: Story }) {
  const { doc, update, toast } = useStore();
  const [picker, setPicker] = useState<null | { kind: 'cover' } | { kind: 'stage'; stage: string } | { kind: 'og'; lang: 'ar' | 'en' }>(null);
  const set = (fn: (s: Story) => void) => update((d) => { const s = d.stories.find((x) => x.id === story.id); if (s) fn(s); });
  const setStage = (id: string, fn: (s: Stage) => void) => set((s) => { const st = s.stages.find((x) => x.id === id); if (st) fn(st); });
  const photo = (id: string | null | undefined) => doc.photos.find((p) => p.id === id);
  const cover = photo(story.cover);
  const site = location.origin;
  const url = (lang: 'ar' | 'en') => site + localePath(storyPath(story.id), lang);

  return (
    <div>
      <div className="card">
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginBottom: 12 }}>
          <h2 style={{ margin: 0, flex: 1 }}>{story.title.ar || 'بلا عنوان'}</h2>
          {story.status === 'published' && <a className="b small" href={localePath(storyPath(story.id), 'ar')} target="_blank" rel="noopener">فتح المنشورة</a>}
          <a className="b small" href={'/preview' + storyPath(story.id)} target="_blank" rel="noopener">معاينة (بعد الحفظ)</a>
        </div>
        <div className="grid3">
          <Field label="الحالة"><select value={story.status} onChange={(e) => set((s) => { s.status = e.target.value as Story['status']; })}>{Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
          <Field label="الفصل"><select value={story.period} onChange={(e) => set((s) => { s.period = e.target.value as Story['period']; })}>{Object.entries(PERIOD_NAMES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
          <Field label="الترجمة الإنجليزية"><select value={story.enStatus} onChange={(e) => set((s) => { s.enStatus = e.target.value as Story['enStatus']; })}><option value="needs_review">تحتاج مراجعة</option><option value="reviewed">راجعتُها</option></select></Field>
        </div>
        <label className="f" style={{ display: 'flex', gap: 8, alignItems: 'center' }}><input type="checkbox" checked={story.commentsEnabled} onChange={(e) => set((s) => { s.commentsEnabled = e.target.checked; })} /> السماح بالتعليقات (تظهر بعد موافقتك)</label>
        <LField label="اسم النبات" value={story.plant} onChange={(v) => set((s) => { s.plant = v; })} enStatus={story.enStatus} />
        <LField label="العنوان" value={story.title} onChange={(v) => set((s) => { s.title = v; })} enStatus={story.enStatus} />
        <LField label="العنوان الفرعي" value={story.subtitle} onChange={(v) => set((s) => { s.subtitle = v; })} />
        <LField label="بداية الحكاية" value={story.intro} onChange={(v) => set((s) => { s.intro = v; })} multiline tall help="اتركي سطرًا فارغًا بين الفقرات." />
        <LField label="ملاحظة عامة (اختيارية)" value={story.publicNote} onChange={(v) => set((s) => { s.publicNote = v; })} multiline help="تظهر للزوار في مربع هادئ، مثل: «سأضيف الصور حين أتأكد منها»." />
        <div className="f">
          <div className="lab">صورة الغلاف</div>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            {cover ? <img src={thumbSrc(cover)} alt="" style={{ width: 80, height: 80, objectFit: 'contain', background: 'var(--mat)', borderRadius: 8 }} /> : <span className="pill off">بلا غلاف</span>}
            <button className="b small" onClick={() => setPicker({ kind: 'cover' })}>اختيار</button>
            {cover && <button className="b small" onClick={() => set((s) => { s.cover = null; })}>إزالة</button>}
          </div>
        </div>
        {story.review && <div className="notice warn"><b>ملاحظة للمراجعة (لا تظهر للزوار):</b> {story.review}</div>}
        <Field label="ملاحظة داخلية (لا تظهر للزوار)"><textarea value={story.review} onChange={(e) => set((s) => { s.review = e.target.value; })} /></Field>
      </div>

      <div className="card">
        <h2>مراحل النمو</h2>
        <p className="sub">كل مرحلة تظهر كفقرة في الحكاية مع صورها بالترتيب. اسحبي المراحل لترتيبها.</p>
        <Sortable items={story.stages} keyOf={(s) => s.id} onChange={(next) => set((s) => { s.stages = next; })}
          render={(st) => (
            <div className="grow stage-ed">
              <LField label="عنوان المرحلة" value={st.title} onChange={(v) => setStage(st.id, (x) => { x.title = v; })} />
              <LField label="النص" value={st.body} onChange={(v) => setStage(st.id, (x) => { x.body = v; })} multiline />
              <LField label="ملاحظة توثيق (اختيارية)" value={st.note} onChange={(v) => setStage(st.id, (x) => { x.note = v; })} help="مثل: «التواريخ تقريبية، من أسماء الملفات»." />
              <div className="lab" style={{ fontWeight: 600, fontSize: '.86rem', marginBottom: 6 }}>صور المرحلة بالترتيب</div>
              <div className="photostrip">
                {st.photoIds.map((pid, i) => {
                  const p = photo(pid); if (!p) return null;
                  return (
                    <div className="ps" key={pid}>
                      <img src={thumbSrc(p)} alt={p.title.ar} title={p.title.ar} />
                      <span className="ord">{i + 1}</span>
                      <button className="x" aria-label="إزالة من المرحلة" onClick={() => setStage(st.id, (x) => { x.photoIds = x.photoIds.filter((y) => y !== pid); })}>×</button>
                      <div style={{ display: 'flex', justifyContent: 'center', gap: 4 }}>
                        <button className="b small" style={{ padding: '2px 8px' }} disabled={i === 0} onClick={() => setStage(st.id, (x) => { const a = x.photoIds; [a[i - 1], a[i]] = [a[i], a[i - 1]]; })} aria-label="قبل">→</button>
                        <button className="b small" style={{ padding: '2px 8px' }} disabled={i === st.photoIds.length - 1} onClick={() => setStage(st.id, (x) => { const a = x.photoIds; [a[i + 1], a[i]] = [a[i], a[i + 1]]; })} aria-label="بعد">←</button>
                      </div>
                    </div>
                  );
                })}
                <button className="b small" onClick={() => setPicker({ kind: 'stage', stage: st.id })}>+ إضافة صور</button>
              </div>
              <div style={{ marginTop: 10 }}>
                <button className="b small danger" onClick={() => { if (confirm('حذف هذه المرحلة؟ الصور لن تُحذف، ستبقى في المكتبة.')) set((s) => { s.stages = s.stages.filter((x) => x.id !== st.id); }); }}>حذف المرحلة</button>
              </div>
            </div>
          )} />
        <button className="b" style={{ marginTop: 10 }} onClick={() => set((s) => { s.stages.push({ id: newId('stage'), title: { ar: '', en: '' }, body: { ar: '', en: '' }, photoIds: [] }); })}>+ مرحلة جديدة</button>
      </div>

      <div className="card">
        <h2>المشاركة على LinkedIn</h2>
        <p className="sub">زر «مشاركة» يفتح LinkedIn برابط الحكاية فقط؛ LinkedIn لا يملأ نص المنشور تلقائيًا، لذلك انسخي النص ثم الصقيه. لا يُنشر شيء نيابة عنك.</p>
        <LField label="نص المشاركة (المقتطف)" value={story.share} onChange={(v) => set((s) => { s.share = v; })} multiline />
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
          <button className="b small" onClick={() => set((s) => { s.share = defaultShare(s); })}>إعادة إنشاء المقتطف من بداية الحكاية</button>
        </div>
        <div className="grid2">
          {(['ar', 'en'] as const).map((lang) => (
            <div key={lang} className="stage-ed">
              <b>{lang === 'ar' ? 'العربية' : 'English'}</b>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
                <button className="b small" onClick={() => copyText(linkedInPost(doc, story, lang, url(lang))).then((ok) => ok && toast('نُسخ نص المنشور.'))}>نسخ منشور</button>
                <button className="b small" onClick={() => copyText(linkedInArticle(doc, story, lang, url(lang))).then((ok) => ok && toast('نُسخ النص الكامل للمقال.'))}>نسخ النص الكامل لمقال</button>
                <a className="b small" target="_blank" rel="noopener" href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url(lang))}`}>فتح المشاركة</a>
              </div>
              <div className="f" style={{ marginTop: 10 }}>
                <div className="lab">صورة المعاينة {lang === 'ar' ? 'العربية' : 'الإنجليزية'}</div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <span className="pill">{story.ogImage?.[lang] ? 'صورة مخصّصة' : 'صورة الغلاف'}</span>
                  <button className="b small" onClick={() => setPicker({ kind: 'og', lang })}>تغيير</button>
                  {story.ogImage?.[lang] && <button className="b small" onClick={() => set((s) => { if (s.ogImage) delete s.ogImage[lang]; })}>إرجاع للغلاف</button>}
                </div>
              </div>
            </div>
          ))}
        </div>
        <p className="help" style={{ fontSize: '.8rem', color: 'var(--text-soft)' }}>بيانات المعاينة (العنوان والوصف والصورة) تُحدَّث عند النشر. قد تحتفظ LinkedIn بنسخة قديمة؛ يمكن تحديثها من أداة Post Inspector الخاصة بها.</p>
      </div>

      <div className="card">
        <button className="b danger" onClick={() => set((s) => { s.status = s.status === 'archived' ? 'draft' : 'archived'; })}>{story.status === 'archived' ? 'إلغاء الأرشفة' : 'أرشفة الحكاية'}</button>
        <span className="help" style={{ marginInlineStart: 10, fontSize: '.85rem', color: 'var(--text-soft)' }}>الأرشفة تخفي الحكاية دون حذف نصوصها أو صورها.</span>
      </div>

      {picker && (
        <PhotoPicker doc={doc} multiple={picker.kind === 'stage'} title={picker.kind === 'cover' ? 'اختيار صورة الغلاف' : picker.kind === 'og' ? 'صورة المعاينة' : 'إضافة صور للمرحلة'}
          onClose={() => setPicker(null)}
          onDone={(ids) => {
            if (picker.kind === 'cover') set((s) => { s.cover = ids[0]; });
            else if (picker.kind === 'og') { const p = photo(ids[0]); if (p) set((s) => { s.ogImage = { ...(s.ogImage || {}), [picker.lang]: p.og }; }); }
            else {
              const moved = ids.filter((id) => { const p = photo(id); return p?.storyId && p.storyId !== story.id; });
              update((d) => ids.forEach((id) => placePhoto(d, id, story.id, picker.stage)));
              if (moved.length) toast(`نُقلت ${moved.length} صورة من حكاية أخرى إلى هذه الحكاية.`);
            }
            setPicker(null);
          }} />
      )}
    </div>
  );
}
