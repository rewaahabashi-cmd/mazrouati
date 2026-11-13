import type { L } from './types.ts';

const l = (ar: string, en: string): L => ({ ar, en });

// الألوان المركزية (Design Tokens). كل ألوان الموقع مشتقة من هذه القيم فقط،
// وتُعدَّل من تبويب «المظهر والألوان» دون المساس بالمحتوى أو الصور.
export const themeKeys = ['paper', 'surface', 'heading', 'text', 'text-soft', 'accent', 'button', 'button-text', 'olive', 'line', 'dark', 'on-dark', 'danger', 'success'] as const;
export type ThemeKey = typeof themeKeys[number];

export const themePresets: { id: string; name: string; note: string; tokens: Record<ThemeKey, string> }[] = [
  {
    id: 'earth', name: 'الترابي الدافئ', note: 'عاجي دافئ، بني ترابي، تيراكوتا، ولمسة زيتونية محدودة.',
    tokens: {
      paper: '#f7f3ec', surface: '#efe6da', heading: '#46352b', text: '#46352b', 'text-soft': '#846858',
      accent: '#be8062', button: '#be8062', 'button-text': '#2e221b', olive: '#78846b', line: '#e2d6c6',
      dark: '#46352b', 'on-dark': '#fbf7f0', danger: '#9b3f2a', success: '#5e6b4f',
    },
  },
  {
    id: 'olive', name: 'الزيتوني الهادئ', note: 'عاجي مع أخضر زيتوني عميق، كما في هوية الموقع السابق.',
    tokens: {
      paper: '#f6f2ea', surface: '#e8ebdf', heading: '#2e5d3a', text: '#263d2e', 'text-soft': '#5f6b58',
      accent: '#c96f4a', button: '#2e5d3a', 'button-text': '#ffffff', olive: '#7e966e', line: '#dcded1',
      dark: '#233d2d', 'on-dark': '#fbf8f1', danger: '#9d432d', success: '#3f6b45',
    },
  },
];

export const defaultTheme: Record<string, string> = { ...themePresets[0].tokens };

export const themeLabels: Record<ThemeKey, { label: string; help: string; group: 'main' | 'text' | 'buttons' | 'details' }> = {
  paper: { label: 'لون الخلفية الرئيسية', help: 'خلفية كل الصفحات', group: 'main' },
  surface: { label: 'خلفية الأقسام', help: 'البطاقات والمساحات المميزة والتذييل', group: 'main' },
  accent: { label: 'اللون الرئيسي (اللمسات)', help: 'الخطوط المميزة والنقاط والإشارات — لا يُستخدم للنصوص الصغيرة', group: 'main' },
  olive: { label: 'اللون الثانوي (النباتي)', help: 'الساق وخط النمو والأيقونات النباتية', group: 'main' },
  heading: { label: 'لون العناوين', help: 'العناوين الكبيرة والشعار النصي', group: 'text' },
  text: { label: 'لون النصوص', help: 'نص القصص والصفحات', group: 'text' },
  'text-soft': { label: 'لون النصوص الثانوية', help: 'التعليقات والتواريخ والتفاصيل', group: 'text' },
  button: { label: 'خلفية الأزرار', help: 'الأزرار الرئيسية ورابط المشاركة عند التمرير', group: 'buttons' },
  'button-text': { label: 'نص الأزرار', help: 'يجب أن يتباين بوضوح مع خلفية الأزرار', group: 'buttons' },
  dark: { label: 'الأشرطة الداكنة', help: 'الشريط العلوي وقسم الدعوة', group: 'details' },
  'on-dark': { label: 'النص على الأشرطة الداكنة', help: '', group: 'details' },
  line: { label: 'الخطوط والفواصل', help: '', group: 'details' },
  danger: { label: 'رسائل الخطأ', help: '', group: 'details' },
  success: { label: 'رسائل النجاح', help: '', group: 'details' },
};

// أزواج التباين التي تُفحص في لوحة الألوان (WCAG: 4.5 للنص العادي)
export const contrastPairs: [ThemeKey, ThemeKey, string][] = [
  ['text', 'paper', 'النصوص على الخلفية'], ['heading', 'paper', 'العناوين على الخلفية'], ['text-soft', 'paper', 'النصوص الثانوية'],
  ['button-text', 'button', 'نص الأزرار'], ['on-dark', 'dark', 'النص على الأشرطة الداكنة'], ['text', 'surface', 'النصوص على خلفية الأقسام'],
];

export function contrastRatio(a: string, b: string): number {
  const lum = (h: string) => {
    const x = h.replace('#', ''); const f = x.length === 3 ? x.split('').map((c) => c + c).join('') : x.slice(0, 6);
    const c = [0, 2, 4].map((i) => parseInt(f.slice(i, i + 2), 16) / 255).map((v) => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  const [A, B] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (A + 0.05) / (B + 0.05);
}

export function themeCss(tokens: Record<string, string>): string {
  return ':root{' + themeKeys.filter((k) => /^#[0-9a-f]{3,8}$/i.test(tokens[k] || '')).map((k) => `--${k}:${tokens[k]}`).join(';') + '}';
}

export const defaultUi: Record<string, L> = {
  skip: l('تخطّي إلى المحتوى', 'Skip to content'),
  menu: l('القائمة', 'Menu'),
  closeMenu: l('إغلاق القائمة', 'Close menu'),
  admin: l('لوحة التحكم', 'Dashboard'),
  signIn: l('دخول', 'Sign in'),
  switchLang: l('English', 'العربية'),
  shareCta: l('شاركنا حكاية نبتتك', 'Share your plant’s story'),
  readStory: l('الحكاية كاملة', 'Read the story'),
  allStories: l('كل حكايات الفصل', 'All stories in this chapter'),
  openStory: l('افتح الحكاية', 'Open the story'),
  prev: l('السابق', 'Previous'),
  next: l('التالي', 'Next'),
  close: l('إغلاق', 'Close'),
  zoom: l('تكبير الصورة', 'Enlarge photo'),
  photoOf: l('صورة {n} من {total}', 'Photo {n} of {total}'),
  stage: l('المرحلة', 'Stage'),
  approxDate: l('تاريخ تقريبي', 'Approximate date'),
  approxHelp: l('مستدلّ عليه من اسم الملف، وليس تاريخ التقاط مؤكّدًا.', 'Inferred from the file name, not a confirmed capture date.'),
  documentedDate: l('تاريخ موثّق', 'Documented date'),
  unknownDate: l('من الأرشيف', 'From the archive'),
  undetermined: l('لم تُحدَّد هويتها بعد', 'Not yet identified'),
  pendingOriginal: l('', ''),
  albumEmpty: l('الحكاية مستمرة؛ ستصل صور وتجارب جديدة إلى هنا.', 'The story continues; new photos and experiences will arrive here.'),
  storiesEmpty: l('ستُضاف الحكايات الجديدة حين أوثّقها.', 'New stories will be added as I document them.'),
  galleryAll: l('الكل', 'All'),
  galleryUnknown: l('فترة غير محدّدة', 'Undated'),
  photosCount: l('{n} صورة', '{n} photos'),
  noStoryYet: l('بلا حكاية بعد', 'No story yet'),
  shareLinkedIn: l('مشاركة على LinkedIn', 'Share on LinkedIn'),
  copyLinkedIn: l('نسخ منشور لـ LinkedIn', 'Copy a LinkedIn post'),
  copied: l('نُسخ النص؛ يمكنك لصقه الآن في LinkedIn.', 'Copied. Paste it into LinkedIn.'),
  copyFailed: l('تعذّر النسخ تلقائيًا؛ حدّد النص وانسخه.', 'Couldn’t copy automatically; select the text and copy it.'),
  storyBy: l('حكاية من «مزروعاتي» بقلم {author}', 'A story from Mazrouati by {author}'),
  commentsTitle: l('كلمة بين الأوراق', 'A word among the leaves'),
  commentsClosed: l('التعليقات مغلقة على هذه الحكاية.', 'Comments are closed on this story.'),
  commentsHelp: l('تظهر التعليقات بعد مراجعتها. لا يُعرض بريدك.', 'Comments appear after review. Your email is never shown.'),
  commentSend: l('إرسال التعليق', 'Send comment'),
  commentThanks: l('وصل تعليقك، وسيظهر بعد المراجعة.', 'Your comment arrived and will appear after review.'),
  name: l('الاسم الظاهر', 'Display name'),
  email: l('البريد الإلكتروني (خاص)', 'Email (private)'),
  emailOptional: l('البريد الإلكتروني (اختياري وخاص)', 'Email (optional, private)'),
  storyTitle: l('عنوان الحكاية', 'Story title'),
  plant: l('اسم النبات، إن عرفته', 'Plant name, if you know it'),
  body: l('الحكاية', 'Your story'),
  comment: l('تعليقك', 'Your comment'),
  subject: l('الموضوع', 'Subject'),
  message: l('الرسالة', 'Message'),
  photos: l('صور التجربة · حتى 5 صور، 10 ميغابايت لكل صورة (JPG أو PNG أو WebP)', 'Photos · up to 5, 10 MB each (JPG, PNG or WebP)'),
  consent: l('أقرّ بأن الصور والنصوص من إنتاجي وأملك حقوقها، أو لديّ إذن بنشرها، وأوافق على عرضها في «مزروعاتي» منسوبةً إليّ، داخل الموقع فقط.', 'I confirm the photos and text are my own or I have permission to publish them, and I agree to their display on Mazrouati, credited to me, within the site only.'),
  sendForReview: l('إرسال للمراجعة', 'Send for review'),
  sending: l('جارٍ الإرسال…', 'Sending…'),
  uploading: l('جارٍ رفع الصور… {n}/{total}', 'Uploading photos… {n}/{total}'),
  submitThanks: l('وصلت حكايتك، شكرًا لك. ستظهر هنا بعد مراجعتها والموافقة عليها.', 'Your story arrived — thank you. It will appear here once reviewed and approved.'),
  moderationHelp: l('لا تُعرض أي مشاركة قبل الموافقة عليها. يبقى بريدك خاصًا، وتبقى حقوق صورك ونصوصك لك.', 'Nothing is shown before it’s approved. Your email stays private, and your photos and words remain yours.'),
  sendMessage: l('إرسال الرسالة', 'Send message'),
  messageSaved: l('حُفظت رسالتك بأمان في صندوق «مزروعاتي» الخاص، وسأطّلع عليها من لوحة التحكم.', 'Your message was saved privately in Mazrouati’s inbox, and I’ll read it from the dashboard.'),
  messageNote: l('الرسالة تُحفظ داخل الموقع ولا تُرسل بريدًا تلقائيًا. للمراسلة المباشرة استخدم الرابط أعلاه.', 'Messages are stored on the site; no email is sent automatically. To write directly, use the link above.'),
  writeDirect: l('راسلني مباشرة', 'Write to me directly'),
  communityHeading: l('حكايات وصلت منكم', 'Stories from you'),
  communityEmpty: l('المساحة بانتظار أول حكاية معتمدة.', 'This space is waiting for its first approved story.'),
  sharedBy: l('شاركتها/شاركها: {name}', 'Shared by {name}'),
  rightsNote: l('الصور ملك لصاحبها، ولا يعني عرضها هنا إذنًا بإعادة نشرها خارج الموقع.', 'Photos belong to their owner; showing them here grants no permission to republish elsewhere.'),
  errRequired: l('هذا الحقل مطلوب.', 'This field is required.'),
  errEmail: l('اكتب بريدًا إلكترونيًا صحيحًا.', 'Please enter a valid email address.'),
  errConsent: l('يلزم الإقرار بالحقوق قبل الإرسال.', 'Please confirm the rights statement before sending.'),
  errFileType: l('نوع الملف غير مدعوم. استخدم JPG أو PNG أو WebP.', 'Unsupported file type. Please use JPG, PNG or WebP.'),
  errFileSize: l('الصورة أكبر من 10 ميغابايت.', 'The photo is larger than 10 MB.'),
  errTooMany: l('يمكن إرفاق 5 صور كحدّ أقصى.', 'You can attach up to 5 photos.'),
  errRate: l('وصلنا عدد كبير من الإرسالات من هذا الاتصال. حاول بعد قليل.', 'Too many submissions from this connection. Please try again later.'),
  errGeneric: l('تعذّر الإرسال. تحقّق من الاتصال وحاول مجددًا.', 'Sending failed. Check your connection and try again.'),
  errLoad: l('تعذّر تحميل الحكايات.', 'The stories couldn’t be loaded.'),
  retry: l('إعادة المحاولة', 'Try again'),
  loading: l('تفتح الحكايات صفحاتها…', 'The stories are opening…'),
  notFound: l('هذه الصفحة غير موجودة.', 'This page doesn’t exist.'),
  backHome: l('العودة إلى البداية', 'Back to the beginning'),
  previewBanner: l('معاينة المسودة — هذه النسخة لم تُنشر بعد', 'Draft preview — not published yet'),
  translationReview: l('', ''),
  privacy: l('الخصوصية', 'Privacy'),
  rights: l('حقوق الصور', 'Image rights'),
  terms: l('شروط المشاركة', 'Sharing terms'),
  chapter: l('الفصل', 'Chapter'),
  stagesLabel: l('مراحل الحكاية', 'Chapters of this story'),
  moreStories: l('حكايات أخرى من الفصل', 'More from this chapter'),
  growthLine: l('خط النمو', 'Growth line'),
  drag: l('اسحب للتنقل', 'Drag to explore'),
  // العضوية الاختيارية
  account: l('حسابي', 'My account'),
  accountTitle: l('حسابك في مزروعاتي', 'Your Mazrouati account'),
  accountLede: l('الحساب اختياري تمامًا: يمكنك المشاركة دونه. ومع الحساب تتابع مشاركاتك وحالتها، وتسحبها متى شئت.', 'An account is entirely optional — you can share without one. With an account you can follow your submissions, see their status, and withdraw them at any time.'),
  tabSignIn: l('الدخول', 'Sign in'),
  tabSignUp: l('حساب جديد', 'Create an account'),
  password: l('كلمة المرور', 'Password'),
  passwordHint: l('8 أحرف على الأقل.', 'At least 8 characters.'),
  signInBtn: l('دخول', 'Sign in'),
  signUpBtn: l('إنشاء الحساب', 'Create account'),
  signOut: l('خروج', 'Sign out'),
  forgotPassword: l('نسيت كلمة المرور؟ راسلنا من صفحة التواصل وسنساعدك.', 'Forgot your password? Write to us from the contact page and we’ll help.'),
  adminLoginHint: l('لإدارة الموقع: لوحة التحكم', 'To manage the site: Dashboard'),
  errCredentials: l('البريد أو كلمة المرور غير صحيحين.', 'The email or password is incorrect.'),
  errExists: l('يوجد حساب بهذا البريد. جرّب الدخول.', 'An account with this email already exists. Try signing in.'),
  errPassword: l('كلمة المرور قصيرة؛ استخدم 8 أحرف على الأقل.', 'The password is too short; use at least 8 characters.'),
  errSignupClosed: l('إنشاء الحسابات متوقف حاليًا. يمكنك المشاركة دون حساب.', 'Account creation is currently closed. You can still share without an account.'),
  checkEmail: l('أرسلنا رسالة تأكيد إلى بريدك. افتحها لتفعيل الحساب، ثم ادخل.', 'We sent a confirmation message to your email. Open it to activate your account, then sign in.'),
  welcome: l('أهلًا {name}', 'Welcome, {name}'),
  displayNameSaved: l('حُفظ الاسم.', 'Name saved.'),
  save: l('حفظ', 'Save'),
  mySubmissions: l('مشاركاتي', 'My submissions'),
  noSubmissions: l('لم تشارك بعد. حكايتك الأولى تبدأ من هنا.', 'You haven’t shared yet. Your first story starts here.'),
  newSubmission: l('مشاركة جديدة', 'New submission'),
  withdraw: l('سحب المشاركة', 'Withdraw'),
  withdrawConfirm: l('تأكيد السحب', 'Confirm withdrawal'),
  withdrawn: l('سُحبت المشاركة ولن تظهر في الموقع.', 'Withdrawn — it will no longer appear on the site.'),
  st_pending: l('بانتظار المراجعة', 'Awaiting review'),
  st_approved: l('منشورة', 'Published'),
  st_rejected: l('لم تُعتمد', 'Not approved'),
  st_archived: l('مؤرشفة', 'Archived'),
  st_withdrawn: l('مسحوبة', 'Withdrawn'),
  sharingAs: l('ستُربط المشاركة بحسابك ({email}). البريد لا يظهر لأحد.', 'This will be linked to your account ({email}). Your email is never shown.'),
  shareOptions: l('يمكنك المشاركة دون حساب، أو الدخول إلى حسابك لتتابع مشاركاتك وتسحبها متى شئت.', 'You can share without an account, or sign in to follow your submissions and withdraw them any time.'),
  signInOrJoin: l('الدخول أو إنشاء حساب', 'Sign in or create an account'),
  adminSignedIn: l('أنت داخل بحساب الإدارة.', 'You are signed in with the admin account.'),
};

export const nav = (id: string, ar: string, en: string, href: string, featured = false) =>
  ({ id, label: l(ar, en), href, visible: true, featured });

export const defaultNavigation = [
  nav('home', 'الرئيسية', 'Home', '/'),
  nav('before', 'قبل الحرب', 'Before the war', '/chapter/before'),
  nav('war', 'أثناء الحرب', 'During the war', '/chapter/war'),
  nav('growing', 'ما زلت أزرع', 'Still growing', '/growing'),
  nav('gallery', 'المعرض', 'Gallery', '/gallery'),
  nav('community', 'من مزروعاتكم', 'From your gardens', '/community'),
  nav('about', 'عن مزروعاتي', 'About', '/about'),
  nav('contact', 'اتصل بنا', 'Contact', '/contact'),
  nav('share', 'شاركنا حكاية نبتتك', 'Share your plant’s story', '/community#share', true),
];

export { l };
