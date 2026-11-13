import type { L, Lang, PublicDoc, PublicPhoto, SiteDoc, Story, Photo, Period } from './types.ts';
import { defaultTheme, defaultUi } from './defaults.ts';

export const PERIODS: Period[] = ['before', 'war', 'growing'];

export function tr(v: L | undefined | null, lang: Lang): string {
  if (!v) return '';
  return (lang === 'en' ? v.en || v.ar : v.ar || v.en) || '';
}

export function fill(s: string, vars: Record<string, string | number>): string {
  return s.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ''));
}

/** مسار الصفحة بحسب اللغة: العربية بلا بادئة، الإنجليزية تحت /en */
export function localePath(path: string, lang: Lang): string {
  const clean = path.startsWith('/') ? path : '/' + path;
  if (lang === 'ar') return clean;
  return clean === '/' ? '/en' : '/en' + clean;
}

export function stripLocale(pathname: string): { lang: Lang; path: string } {
  if (pathname === '/en' || pathname.startsWith('/en/')) return { lang: 'en', path: pathname.slice(3) || '/' };
  return { lang: 'ar', path: pathname || '/' };
}

export function storyPath(id: string) { return `/story/${encodeURIComponent(id)}`; }
export function periodPath(p: Period) { return p === 'growing' ? '/growing' : `/chapter/${p}`; }

/** يدمج الإعدادات الافتراضية مع المستند حتى لا تختفي نصوص الواجهة عند إضافة مفاتيح جديدة */
export function normalize<T extends Pick<SiteDoc, 'ui' | 'theme'>>(doc: T): T {
  const d = doc as any;
  const gallery = d.gallery?.order ? d.gallery : { order: (d.photos || []).filter((p: any) => p.status === 'published').map((p: any) => p.id) };
  return { ...doc, gallery, ui: { ...defaultUi, ...(doc.ui || {}) }, theme: { ...defaultTheme, ...(doc.theme || {}) } };
}

export function storyPhotos(doc: { photos: { id: string; status: string }[] }, story: Pick<Story, 'stages'>) {
  const ids = story.stages.flatMap((s) => s.photoIds);
  const byId = new Map(doc.photos.map((p) => [p.id, p]));
  return ids.map((id) => byId.get(id)).filter((p): p is any => !!p && p.status === 'published');
}

/** الإسقاط العام: يحذف الملاحظات الداخلية والقصص غير المنشورة والصور المؤرشفة */
export function toPublic(doc: SiteDoc, version?: number): PublicDoc {
  const stories = doc.stories
    .filter((s) => s.status === 'published')
    .map(({ review: _r, legacy: _l, ...s }) => s);
  const storyIds = new Set(stories.map((s) => s.id));
  const photos: PublicPhoto[] = doc.photos
    .filter((p) => p.status === 'published')
    .map(({ legacy: _l, review, ...p }) => ({
      ...p,
      storyId: p.storyId && storyIds.has(p.storyId) ? p.storyId : null,
      pending: !!review?.needed,
    }));
  const photoIds = new Set(photos.map((p) => p.id));
  const periods = Object.fromEntries(
    PERIODS.map((k) => [k, {
      ...doc.periods[k],
      album: doc.periods[k].album.filter((s) => photoIds.has(s.photoId) && (!s.storyId || storyIds.has(s.storyId))),
    }]),
  ) as SiteDoc['periods'];
  const gallery = { order: (doc.gallery?.order || []).filter((id) => photoIds.has(id)) };
  return { ...normalize(doc), stories, photos, periods, gallery, themePresets: [], version };
}

export function excerpt(text: string, max = 220): string {
  const first = text.split(/\n\s*\n/)[0].replace(/\s+/g, ' ').trim();
  if (first.length <= max) return first;
  const cut = first.slice(0, max);
  return cut.slice(0, Math.max(cut.lastIndexOf(' '), max - 20)).trim() + '…';
}

export function defaultShare(story: Pick<Story, 'intro'>): L {
  return { ar: excerpt(story.intro.ar, 260), en: excerpt(story.intro.en, 260) };
}

/** نص منشور LinkedIn: عنوان + مقتطف (من نص المشاركة المخصص) + نسبة + رابط. لا يضيف أي تفاصيل. */
export function linkedInPost(doc: Pick<SiteDoc, 'brand' | 'ui'>, story: Pick<Story, 'title' | 'share' | 'intro' | 'author'>, lang: Lang, url: string): string {
  const ui = { ...defaultUi, ...doc.ui };
  const author = story.author || tr(doc.brand.author, lang);
  const text = tr(story.share, lang) || excerpt(tr(story.intro, lang), 260);
  const byline = fill(tr(ui.storyBy, lang), { author });
  return `${tr(story.title, lang)}\n\n${text}\n\n— ${byline}\n${url}`;
}

/** النص الكامل للنقل اليدوي إلى مقال LinkedIn */
export function linkedInArticle(doc: Pick<SiteDoc, 'brand' | 'ui'>, story: Story, lang: Lang, url: string): string {
  const parts = [tr(story.title, lang), tr(story.subtitle, lang), '', tr(story.intro, lang)];
  for (const s of story.stages) {
    const body = tr(s.body, lang);
    if (!tr(s.title, lang) && !body) continue;
    parts.push('', tr(s.title, lang));
    if (body) parts.push(body);
    if (s.note) parts.push(tr(s.note, lang));
  }
  const author = story.author || tr(doc.brand.author, lang);
  parts.push('', '—', fill(tr({ ...defaultUi, ...doc.ui }.storyBy, lang), { author }), url);
  return parts.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

export interface MetaRow { path: string; lang: Lang; title: string; description: string; image: string | null; imageWidth: number | null; imageHeight: number | null; kind: string }

/** بيانات المعاينة لكل صفحة وقصة ولغة؛ تُخزّن في page_meta وتقرؤها دالة الحافة */
export function buildMeta(pub: PublicDoc): MetaRow[] {
  const photo = new Map(pub.photos.map((p) => [p.id, p]));
  const siteName = (lang: Lang) => lang === 'ar' ? 'مزروعاتي | MAZROUATI' : 'Mazrouati | مزروعاتي';
  const img = (id: string | null | undefined) => {
    const p = id ? photo.get(id) : undefined;
    return p ? { image: p.og, imageWidth: ogSize(p).w, imageHeight: ogSize(p).h } : { image: null, imageWidth: null, imageHeight: null };
  };
  const rows: MetaRow[] = [];
  for (const lang of ['ar', 'en'] as Lang[]) {
    const add = (path: string, title: string, description: string, photoId: string | null | undefined, kind = 'page', imagePath?: string) => {
      const base = img(photoId);
      rows.push({ path, lang, title: title ? `${title} — ${siteName(lang)}` : siteName(lang), description: description.slice(0, 300), ...base, ...(imagePath ? { image: imagePath } : {}), kind });
    };
    add('/', '', tr(pub.home.hero.body, lang) || tr(pub.brand.tagline, lang), pub.home.hero.photoId);
    for (const p of PERIODS) add(periodPath(p), tr(pub.periods[p].title, lang), tr(pub.periods[p].lede, lang), pub.periods[p].cover || pub.periods[p].album[0]?.photoId);
    for (const [k, path] of [['about', '/about'], ['gallery', '/gallery'], ['community', '/community'], ['contact', '/contact'], ['privacy', '/privacy'], ['rights', '/rights'], ['terms', '/terms']] as const) {
      const pg = pub.pages[k];
      add(path, tr(pg.title, lang), tr(pg.lede, lang) || excerpt(tr(pg.body, lang), 200), pg.photoId || (k === 'gallery' ? pub.home.hero.photoId : null));
    }
    for (const s of pub.stories) {
      const desc = tr(s.share, lang) || excerpt(tr(s.intro, lang), 220);
      add(storyPath(s.id), tr(s.title, lang), desc, s.cover, 'story', s.ogImage?.[lang]);
    }
  }
  return rows;
}

function ogSize(p: { width: number; height: number }) {
  const w = Math.min(1200, p.width); return { w, h: Math.round((p.height / p.width) * w) };
}

export function photoById(doc: { photos: PublicPhoto[] | Photo[] }, id: string | null | undefined) {
  return id ? (doc.photos as PublicPhoto[]).find((p) => p.id === id) : undefined;
}

export function formatDate(d: Photo['date'], lang: Lang): string {
  if (!d?.value) return '';
  const [y, m, day] = d.value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, day || 1));
  const opts: Intl.DateTimeFormatOptions = day && d.kind === 'documented' ? { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' } : { year: 'numeric', month: 'long', timeZone: 'UTC' };
  return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-PS-u-nu-latn' : 'en-GB', opts).format(dt);
}
