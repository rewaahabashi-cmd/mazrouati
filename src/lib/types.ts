export type Lang = 'ar' | 'en';
export type L = { ar: string; en: string };
export type Period = 'before' | 'war' | 'growing';
export type StoryPeriod = Period | 'none';
export type EnStatus = 'needs_review' | 'reviewed';

export interface Variant { w: number; path: string }

export interface Photo {
  id: string;
  storyId: string | null;
  period: Period | 'unknown';
  title: L;
  alt: L;
  date: { kind: 'documented' | 'inferred' | 'unknown'; value: string; source: string };
  review: { needed: boolean; reason: string };
  status: 'published' | 'archived';
  order: number;
  focal: string;          // object-position عند الحاجة (لا قص للنبات: الافتراضي contain داخل الإطار)
  width: number;
  height: number;
  src: string;            // مسار نسخة العرض الكبيرة داخل media-web
  variants: Variant[];    // نسخ أصغر للهاتف والاتصال الضعيف
  og: string;             // صورة JPEG للمعاينة على المنصات
  enStatus: EnStatus;
  legacy?: unknown;
}

export interface Stage { id: string; title: L; body: L; note?: L; photoIds: string[] }

export interface Story {
  id: string;
  period: StoryPeriod;
  status: 'published' | 'draft' | 'archived';
  order: number;
  cover: string | null;
  plant: L;
  title: L;
  subtitle: L;
  intro: L;
  stages: Stage[];
  publicNote?: L;
  share: L;               // نص المشاركة المخصص لـ LinkedIn
  ogImage?: { ar?: string; en?: string };
  enStatus: EnStatus;
  commentsEnabled: boolean;
  author?: string;        // للقصص المنقولة من مشاركات الزوار
  review: string;         // ملاحظة داخلية للإدارة فقط
  legacy?: unknown;
}

export interface Slide { id: string; photoId: string; storyId: string; title: L }

export interface PeriodInfo {
  title: L; tagline: L; lede: L; body: L; cover: string | null; album: Slide[];
}

export type HomeSectionId = 'periods' | 'album-before' | 'album-war' | 'album-growing' | 'quote' | 'moments' | 'invite';

export interface SiteDoc {
  schema: 2;
  brand: { name: L; logo: string | null; author: L; location: L; footer: L; tagline: L };
  theme: Record<string, string>;
  ui: Record<string, L>;
  contact: { email: string; socials: { id: string; label: L; url: string }[] };
  navigation: { id: string; label: L; href: string; visible: boolean; featured?: boolean }[];
  home: {
    hero: { photoId: string | null; eyebrow: L; title: L; body: L; caption: L; cta: L; ctaHref: string };
    sections: { id: HomeSectionId; visible: boolean }[];
    quote: { body: L; caption: L };
    moments: { photoId: string | null; storyId: string; eyebrow: L; title: L; body: L; cta: L };
    invite: { title: L; body: L; cta: L };
  };
  periods: Record<Period, PeriodInfo>;
  pages: Record<'about' | 'gallery' | 'community' | 'contact' | 'privacy' | 'rights' | 'terms',
    { title: L; lede?: L; body: L; photoId?: string | null; caption?: L }>;
  gallery: { order: string[] };          // ترتيب صور المعرض؛ الإزالة من هنا لا تحذف الصورة
  themePresets: { id: string; name: string; tokens: Record<string, string> }[];
  stories: Story[];
  photos: Photo[];
}

export interface PublicDoc extends Omit<SiteDoc, 'stories' | 'photos'> {
  stories: Omit<Story, 'review' | 'legacy'>[];
  photos: PublicPhoto[];
  version?: number;
}
export type PublicPhoto = Omit<Photo, 'legacy' | 'review'> & { pending: boolean };
