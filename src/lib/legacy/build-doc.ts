// يبني مستند الموقع الجديد من سجلات الموقع السابق + النصوص المعاد صياغتها.
import type { L, Photo, SiteDoc, Story, Period, Slide } from '../types.ts';
import { defaultNavigation, defaultTheme, defaultUi, l } from '../defaults.ts';
import { defaultShare } from '../content.ts';
import { stories as seeds, photoText } from './legacy-content.ts';

type LegacyRow = { id: string; kind: string; data: any };

export interface MediaFacts { id: string; width: number; height: number; src: string; variants: { w: number; path: string }[]; og: string; original: 'present' | 'missing' }

const dateFromHint = (hint: string) => /^\d{8}$/.test(hint || '')
  ? { kind: 'inferred' as const, value: `${hint.slice(0, 4)}-${hint.slice(4, 6)}-${hint.slice(6, 8)}`, source: 'اسم الملف' }
  : { kind: 'unknown' as const, value: '', source: '' };

export function buildDoc(rows: LegacyRow[], media: Map<string, MediaFacts>): { doc: SiteDoc; originalTextDoc: SiteDoc; report: string[] } {
  const report: string[] = [];
  const byId = new Map(rows.map((r) => [r.id, r.data]));
  const legacyPhotos = rows.filter((r) => r.kind === 'photo').map((r) => r.data);
  const site = byId.get('site');
  const settings = byId.get('settings');

  // كل صورة في مرحلة واحدة فقط
  const placement = new Map<string, string>();
  for (const s of seeds) for (const st of s.stages) for (const pid of st.photoIds) {
    if (placement.has(pid)) throw new Error(`الصورة ${pid} مكررة في أكثر من حكاية`);
    placement.set(pid, s.id);
  }
  for (const p of legacyPhotos) if (!placement.has(p.id)) throw new Error(`الصورة ${p.id} غير مرتبطة بأي حكاية`);
  if (placement.size !== legacyPhotos.length) throw new Error('صور في النصوص غير موجودة في السجلات');

  const photos: Photo[] = legacyPhotos.map((p) => {
    const m = media.get(p.id);
    if (!m) throw new Error(`لا توجد نسخة عرض للصورة ${p.id}`);
    const text = photoText[p.id];
    if (!text) throw new Error(`لا يوجد وصف للصورة ${p.id}`);
    const period = p.period === 'before' ? 'before' : p.period === 'war' ? 'war' : 'unknown';
    const reasons = [p.reviewReason, p.audit?.note && p.audit.note !== p.alt ? p.audit.note : '', p.alt !== text.alt.ar ? `الوصف السابق: ${p.alt}` : '']
      .filter(Boolean).join(' · ');
    return {
      id: p.id,
      storyId: placement.get(p.id)!,
      period,
      title: text.title,
      alt: text.alt,
      date: dateFromHint(p.dateHint),
      // «تحتاج تأكيدًا» تعني هوية النبات فقط؛ صور الهوية الواضحة مع إسناد غير مؤكد تبقى ملاحظتها داخلية
      review: { needed: !!p.review && p.audit?.plantConfidence !== 'high', reason: reasons },
      status: p.status === 'published' ? 'published' : 'archived',
      order: Number(p.order) || 0,
      focal: p.position || '50% 50%',
      width: m.width, height: m.height,
      src: m.src, variants: m.variants, og: m.og,
      enStatus: 'needs_review',
      legacy: { name: p.name, title: p.title, alt: p.alt, note: p.note, story: p.story, period: p.period, stage: p.stage, setting: p.setting, dateHint: p.dateHint, audit: p.audit },
    };
  });

  const stories: Story[] = seeds.map((s, i) => {
    const old = byId.get(s.id);
    if (!old) throw new Error(`الحكاية ${s.id} غير موجودة في السجلات القديمة`);
    const story: Story = {
      id: s.id,
      period: s.period,
      status: old.status === 'published' && s.id !== 'review' ? 'published' : 'draft',
      order: Number(old.order ?? i),
      cover: s.cover || null,
      plant: s.plant, title: s.title, subtitle: s.subtitle, intro: s.intro,
      stages: s.stages.map((st) => ({ id: st.id, title: st.title, body: st.body, ...(st.note ? { note: st.note } : {}), photoIds: st.photoIds })),
      ...(s.publicNote ? { publicNote: s.publicNote } : {}),
      share: { ar: '', en: '' },
      enStatus: 'needs_review',
      commentsEnabled: old.commentsEnabled !== false,
      review: s.review || '',
      legacy: { title: old.title, subtitle: old.subtitle, plant: old.plant, body: old.body, cover: old.cover, stages: old.stages, photoIds: old.photoIds, layout: old.layout, coverCaption: old.coverCaption, period: old.period },
    };
    story.share = defaultShare(story);
    return story;
  });
  // الحكاية «about» تُعرض في صفحة التعريف، لا في قوائم الفصول
  report.push(`حكايات: ${stories.length} (منشورة ${stories.filter((s) => s.status === 'published').length})`);
  report.push(`صور: ${photos.length}، أصول متاحة ${[...media.values()].filter((m) => m.original === 'present').length}، أصول بانتظار الرفع ${[...media.values()].filter((m) => m.original === 'missing').length}`);

  const home = site.pages.find((p: any) => p.path === '/');
  const sec = (id: string) => home.sections.find((s: any) => s.id === id) || {};
  const slides = (id: string): Slide[] => (sec(id).slides || []).map((s: any) => ({
    id: s.id, photoId: s.photoId, storyId: placement.get(s.photoId) || s.storyId,
    title: photoText[s.photoId]?.title || l(s.title, ''),
  }));
  for (const s of [...slides('chapters'), ...slides('stories')]) {
    const old = [...(sec('chapters').slides || []), ...(sec('stories').slides || [])].find((x: any) => x.id === s.id);
    if (old && old.storyId !== s.storyId) report.push(`شريحة ${s.id}: رُبطت بحكاية «${s.storyId}» حيث وُضعت صورتها (كانت «${old.storyId}»)`);
  }
  const page = (path: string) => site.pages.find((p: any) => p.path === path);
  const text0 = (path: string) => page(path)?.sections?.[0] || {};

  const periods: SiteDoc['periods'] = {
    before: {
      title: l('قبل الحرب', 'Before the war'),
      tagline: l('حين كانت البداية مع الألوان', 'When it all began with colour'),
      lede: l(text0('/chapter/before').body || '', 'In the light well of our home, I loved flowers, leaves and colours. Gardening was a simple hobby, and a place I loved to sit in front of.'),
      body: l('', ''),
      cover: 'p57',
      album: slides('chapters'),
    },
    war: {
      title: l('أثناء الحرب', 'During the war'),
      tagline: l('حين تغيّر معنى الزراعة', 'When gardening took on a new meaning'),
      lede: l(text0('/chapter/war').body || '', 'Small experiments in which I learned, made mistakes, and rejoiced at every new leaf. They were never a source of food self-sufficiency, but daily care and a pleasure that eased the weight of the war for me.'),
      body: l('', ''),
      cover: 'p32',
      album: slides('stories'),
    },
    growing: {
      title: l('ما زلت أزرع', 'Still growing'),
      tagline: l('حكايات مستمرة', 'Stories that continue'),
      lede: l(text0('/growing').body || '', 'Here I keep a space for my current and coming experiments: what I grow, what I notice, and what I learn. I add photos and stories as I document them, without rushing the growth, or the story.'),
      body: l('', ''),
      cover: null,
      album: slides('album-growing'),
    },
  };

  const legal = (ar: string, en: string, title: L): { title: L; body: L } => ({ title, body: l(ar, en) });
  const aboutSec = page('/about').sections[0];

  const doc: SiteDoc = {
    schema: 2,
    brand: {
      name: l('مزروعاتي', 'Mazrouati'),
      logo: null, // بانتظار الشعار الرسمي من رواء
      author: l(site.ui.author || 'رواء أسعد الحبشي', 'Rewaa Asaad Al-Habashi'),
      location: l('غزة، فلسطين', 'Gaza, Palestine'),
      footer: l(site.ui.footer, 'Plants, stories, and the small details of life.'),
      tagline: l(settings.intro, 'Small stories about plants that grew, and the many things I learned while watching them.'),
    },
    theme: { ...defaultTheme },
    ui: { ...defaultUi },
    contact: { email: site.ui.email || 'rewaa.habashi@gmail.com', socials: [] },
    navigation: defaultNavigation,
    home: {
      hero: {
        photoId: (sec('hero').photoIds || ['p31'])[0],
        eyebrow: l('دفتر نباتاتي · غزة، فلسطين', 'My plant notebook · Gaza, Palestine'),
        title: l(sec('hero').title || 'حكايات تنمو\nعلى مهل.', 'Stories that grow\nslowly.'),
        body: l(sec('hero').body || settings.intro, 'Small stories about plants that grew, and the many things I learned while watching them.'),
        caption: l(sec('hero').caption || '', 'From my time with peppers, and caring for the plants'),
        cta: l('ابدأ من الفصل الأول', 'Start with the first chapter'),
        ctaHref: '/chapter/before',
      },
      sections: [
        { id: 'periods', visible: true }, { id: 'album-before', visible: true }, { id: 'album-war', visible: true },
        { id: 'album-growing', visible: true }, { id: 'quote', visible: true }, { id: 'moments', visible: true }, { id: 'invite', visible: true },
      ],
      quote: {
        body: l(sec('quote').body || '', 'What mattered was never what the plant produced,\nbut what I learned while watching it.'),
        caption: l('رواء · من حكاية مزروعاتي', 'Rewaa · from the story of Mazrouati'),
      },
      moments: {
        photoId: 'p13', storyId: 'moments',
        eyebrow: l('لحظات بين النباتات', 'Moments among the plants'),
        title: l(sec('moments').title || '', 'Tea, light, and a little green.'),
        body: l(sec('moments').body || '', 'Between a cup of tea and a breeze, the details of life keep growing.'),
        cta: l('تأمّل اللحظات', 'Linger on the moments'),
      },
      invite: {
        title: l(sec('join').title || 'ولنباتاتكم حكايات أيضًا.', 'Your plants have stories too.'),
        body: l(sec('join').body || '', 'A small space to share your experiences and photos, just as you lived them.'),
        cta: l('شاركنا حكاية نبتتك', 'Share your plant’s story'),
      },
    },
    periods,
    pages: {
      about: {
        title: l('أنا رواء أسعد الحبشي،\nوهذه حكاية نباتاتي.', 'I am Rewaa Asaad Al-Habashi,\nand this is the story of my plants.'),
        body: l(aboutSec.body, 'I am Rewaa Asaad Al-Habashi, from Gaza, Palestine.\n\nMy relationship with home gardening began before the war as a simple hobby. I loved flowers and colours, and the light well of our home was a small space I loved to sit in front of.\n\nDuring the war, I began planting seeds and trying plants whose growing form I had never seen. I watched the leaves, the flowers and the fruit, and I learned from my mistakes and from my small successes.\n\nGardening was never a source of food self-sufficiency or abundant produce. Its value lay in watching and learning, in curiosity and waiting, and in the daily care that gave me moments of pleasure and rest that eased the weight of the war.\n\nThis is the heart of Mazrouati.'),
        photoId: 'p47',
        caption: l(aboutSec.caption, 'The tree with orange blossoms, seen from my bedroom window. It is part of the view from our home, not one of the plants I grew.'),
      },
      gallery: { title: l('تفاصيل تستحق أن نتذكّرها', 'Details worth remembering'), lede: l('صور حقيقية من تجربتي. ما لم تتأكد هويته أو تاريخه يبقى مفتوحًا للمراجعة.', 'Real photos from my experience. Anything whose identity or date isn’t confirmed stays open for review.'), body: l('', '') },
      community: { title: l('ما حكاية نبتتك؟', 'What is your plant’s story?'), lede: l('تجربة أولى، ورقة جديدة، أو درس صغير. هنا مكان لحكاياتكم.', 'A first attempt, a new leaf, or a small lesson. This is a place for your stories.'), body: l('نراجع المشاركات قبل عرضها. يبقى بريدك خاصًا، وتبقى حقوق صورك ونصوصك لك.', 'We review submissions before showing them. Your email stays private, and the rights to your photos and words remain yours.') },
      contact: { title: l('تواصل معي', 'Get in touch'), lede: l('رسالة تصل، وأثر يبقى', 'A message arrives, and something lasting remains'), body: l('يسعدني أن تصلني رسائلكم وحكاياتكم مع النباتات، وكل كلمة تترك أثرًا جميلًا.', 'I’m always glad to receive your messages and your stories with plants; every word leaves a lovely trace.') },
      privacy: legal(settings.privacy.replace('تستخدم المفضلة تخزين المتصفح على جهازك. ', ''), 'We keep contact details and submissions only to review them and reply. We never show participants’ email addresses or private messages publicly. You can ask for your data to be deleted by writing to rewaa.habashi@gmail.com.', l('الخصوصية', 'Privacy')),
      rights: legal(settings.copyright + '\n\n' + settings.removal, '© Mazrouati — Rewaa Asaad Al-Habashi. Rights belong to the content’s owners. Archive photos belong to Rewaa Asaad Al-Habashi; participants’ photos belong to them. Content may not be reused outside this site without its owner’s permission.\n\nTo request removal of a photo, submission or personal data, write to rewaa.habashi@gmail.com with a link to the content, the reason for the request, and information that helps verify ownership. We will review the request and get back to you.', l('حقوق الصور', 'Image rights')),
      terms: legal(settings.terms, 'Only send photos and text that you created or have permission to publish. Each participant keeps ownership of their content and grants Mazrouati a non-exclusive permission to display it within the site, credited to them. Submissions and comments are reviewed before publication. You can ask to withdraw your permission and have your submission removed.', l('شروط المشاركة', 'Sharing terms')),
    },
    gallery: {
      order: [...photos].sort((a, b) => {
        const rank = (p: Photo) => (p.period === 'before' ? 0 : p.period === 'war' ? 1 : 2);
        return rank(a) - rank(b) || (a.date.value || '9999').localeCompare(b.date.value || '9999') || a.order - b.order;
      }).filter((p) => p.status === 'published').map((p) => p.id),
    },
    themePresets: [],
    stories,
    photos,
  };

  // نسخة استعادة تحمل النصوص الأصلية قبل إعادة الصياغة كما كانت حرفيًا
  const originalTextDoc: SiteDoc = {
    ...doc,
    stories: stories.map((s) => {
      const o = s.legacy as any;
      const stages = Array.isArray(o.stages) && o.stages.length
        ? o.stages.map((st: any) => ({ id: st.id, title: l(st.title, ''), body: l(st.body, ''), photoIds: st.photoIds }))
        : [{ id: 'all', title: l('', ''), body: l('', ''), photoIds: s.stages.flatMap((x) => x.photoIds) }];
      return { ...s, title: l(o.title, s.title.en), subtitle: l(o.subtitle, s.subtitle.en), plant: l(o.plant, s.plant.en), intro: l(o.body, s.intro.en), stages };
    }),
    photos: photos.map((p) => ({ ...p, title: l((p.legacy as any).title, p.title.en), alt: l((p.legacy as any).alt, p.alt.en) })),
  };
  return { doc, originalTextDoc, report };
}

export const PERIOD_KEYS: Period[] = ['before', 'war', 'growing'];
