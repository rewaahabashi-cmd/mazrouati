const { chromium, devices } = require('playwright');
const S = process.env.E2E_DIR || require('path').join(__dirname, '.tmp') + '/'; require('fs').mkdirSync(S + 'shots', { recursive: true });
const B = process.env.E2E_BASE || 'http://localhost:8888';
const results = [];
const ok = (name, cond, extra = '') => { results.push(`${cond ? 'PASS' : 'FAIL'} ${name} ${extra}`); };

(async () => {
  const sharp = require('sharp');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900"><rect width="100%" height="100%" fill="#c9d3b8"/><text x="60" y="480" font-size="80" fill="#46352b">TEST ${Date.now()}</text></svg>`;
  await sharp(Buffer.from(svg)).jpeg().toFile(S + 'test-photo.jpg');
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1366, height: 900 } });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  p.on('response', async (r) => { if (r.url().includes('/storage/') && r.request().method() === 'POST' && r.status() >= 400) { const a = r.request().headers()['authorization'] || ''; let pl = {}; try { pl = JSON.parse(Buffer.from(a.split('.')[1] || 'e30', 'base64url').toString()); } catch {} console.log('JWT', pl.role, pl.sub, Math.round(pl.exp - Date.now()/1000)); console.log('STORAGE', r.status(), r.url().slice(-70), (await r.text()).slice(0, 160)); } });
  p.on('dialog', (d) => d.accept(d.type() === 'prompt' ? (d.message().includes('اسم اللوحة') ? 'لوحة اختبار' : d.defaultValue()) : undefined));

  // 1) دخول خاطئ ثم صحيح
  await p.goto(B + '/admin');
  await p.fill('#lg-email', 'owner@test.local'); await p.fill('#lg-pass', 'wrong-pass');
  await p.click('button:has-text("تسجيل الدخول")'); await p.waitForTimeout(800);
  ok('wrong password rejected', await p.locator('text=البريد أو كلمة المرور غير صحيحين').isVisible());
  await p.fill('#lg-pass', 'Owner-pass-123'); await p.click('button:has-text("تسجيل الدخول")');
  await p.waitForSelector('text=أهلًا رواء', { timeout: 10000 });
  ok('admin login', true);
  await p.screenshot({ path: S + 'shots/admin-overview.png' });

  // 2) تعديل عنوان حكاية وحفظ المسودة
  await p.click('.adm-side button:has-text("الحكايات")');
  await p.click('.adm-side ~ .adm-main .side .t:has-text("البندورة")');
  const stamp = 'البندورة — تجربتان ودرس (اختبار ' + Date.now().toString().slice(-5) + ')';
  const titleAr = p.locator('.f').filter({ has: p.locator('.lab', { hasText: /^العنوان/ }) }).first().locator('input').first();
  await titleAr.fill(stamp);
  await p.click('button:has-text("حفظ المسودة")'); await p.waitForSelector('text=حُفظت المسودة.');
  await p.screenshot({ path: S + 'shots/admin-story.png', fullPage: false });
  // 3) المنشور لم يتغيّر بعد
  const pub = await ctx.newPage();
  await pub.goto(B + '/story/tomato', { waitUntil: 'networkidle' });
  ok('public unchanged before publish', !(await pub.content()).includes(stamp));
  // 4) المعاينة تعرض المسودة
  await pub.goto(B + '/preview/story/tomato', { waitUntil: 'networkidle' }); await pub.waitForTimeout(600);
  ok('preview shows draft', (await pub.locator('h1').innerText()).includes('اختبار'));
  ok('preview banner', await pub.locator('.preview-banner').isVisible());
  // 5) بعد إعادة التحميل يبقى التعديل في المسودة
  await p.reload(); await p.waitForSelector('.adm-body h1');
  await p.goto(B + '/admin#stories'); await p.waitForTimeout(800);
  await p.click('.side .t:has-text("البندورة")');
  ok('draft persists after reload', (await titleAr.inputValue()) === stamp);
  // 6) النشر
  await p.click('.adm-bar button:has-text("نشر")'); await p.waitForSelector('text=نُشرت التغييرات على الموقع.', { timeout: 15000 });
  await pub.evaluate(() => localStorage.removeItem('mazrouati-public-v2'));
  await pub.goto(B + '/story/tomato', { waitUntil: 'networkidle' }); await pub.waitForTimeout(500);
  ok('public shows after publish', (await pub.locator('h1').innerText()).includes('اختبار'));
  const html = await (await fetch(B + '/story/tomato')).text();
  ok('OG meta updated after publish (server HTML)', html.includes('اختبار'));
  // إعادة العنوان الأصلي
  await titleAr.fill('البندورة: تجربتان ودرسٌ واحد');

  // 7) رفع صورة جديدة وربطها بمرحلة
  await p.click('.adm-side button:has-text("الصور")');
  await p.selectOption('.card:has-text("رفع صور جديدة") select >> nth=0', 'tomato');
  await p.setInputFiles('.card:has-text("رفع صور جديدة") input[type=file]', S + 'test-photo.jpg');
  const toastText = await p.waitForFunction(() => { const t = document.querySelector('.toast-adm')?.textContent || ''; return /صورة|jpg/.test(t) ? t : null; }, null, { timeout: 30000 }).then((h) => h.jsonValue()); console.log('UPLOAD TOAST:', toastText);
  try { await p.waitForSelector('text=رُفعت 1 صورة', { timeout: 3000 }); } catch (e) { console.log('TOAST:', await p.locator('.toast-adm').allInnerTexts(), await p.locator('.notice').allInnerTexts(), await p.locator('.card p b').allInnerTexts()); await p.screenshot({ path: S + 'shots/upload-fail.png' }); throw e; }
  const upId = await p.locator('.card p b').first().innerText();
  ok('photo uploaded', upId.startsWith('u'), upId);
  await p.setInputFiles('.card:has-text("رفع صور جديدة") input[type=file]', S + 'test-photo.jpg');
  await p.waitForTimeout(2500);
  ok('duplicate original rejected', await p.locator('text=مرفوعة من قبل').isVisible());
  await p.screenshot({ path: S + 'shots/admin-photos.png' });

  // 8) المعرض: نقل الصورة الجديدة إلى البداية
  await p.click('.adm-side button:has-text("المعرض")');
  const n = await p.locator('.sortable .item').count();
  for (let i = 0; i < n; i++) { const up = p.locator(`.sortable .item:has-text("${upId}") .updown button`).first(); if (await up.isDisabled()) break; await up.click(); }
  ok('gallery reorder', (await p.locator('.sortable .item').first().innerText()).includes(upId));
  await p.click('.adm-bar button:has-text("نشر")'); await p.waitForSelector('text=نُشرت التغييرات على الموقع.', { timeout: 15000 });
  await pub.evaluate(() => localStorage.removeItem('mazrouati-public-v2'));
  await pub.goto(B + '/gallery', { waitUntil: 'networkidle' }); await pub.waitForTimeout(500);
  ok('gallery first item is new photo', (await pub.locator('.flow-count').innerText()).includes('1') && (await pub.locator('.flow-title').innerText()).length > 0);
  await pub.goto(B + '/story/tomato', { waitUntil: 'networkidle' });
  ok('new photo appears in story', await pub.locator(`[data-photo="${upId}"]`).count() === 1);

  // 9) المظهر والألوان: تطبيق ثم استعادة
  await p.click('.adm-side button:has-text("المظهر والألوان")'); await p.waitForTimeout(800);
  await p.click('.preset:has-text("الزيتوني الهادئ")'); await p.waitForTimeout(800);
  await p.screenshot({ path: S + 'shots/admin-theme.png', fullPage: true });
  const frameBg = await p.frameLocator('iframe.preview-frame').locator('body').evaluate((el) => getComputedStyle(el).backgroundColor);
  ok('theme live preview in iframe', frameBg === 'rgb(246, 242, 234)', frameBg);
  await p.click('button:has-text("اعتماد الألوان على كل الصفحات")'); await p.waitForSelector('text=طُبّقت الألوان', { timeout: 15000 });
  await pub.evaluate(() => localStorage.removeItem('mazrouati-public-v2')); await pub.goto(B + '/', { waitUntil: 'networkidle' }); await pub.waitForTimeout(500);
  const pubBg = await pub.locator('body').evaluate((el) => getComputedStyle(el).backgroundColor);
  ok('theme applied to public', pubBg === 'rgb(246, 242, 234)', pubBg);
  await p.click('.row:has-text("قبل: تطبيق لوحة جديدة") button:has-text("استعادة")'); await p.waitForSelector('text=طُبّقت الألوان', { timeout: 15000 });
  await pub.evaluate(() => localStorage.removeItem('mazrouati-public-v2')); await pub.goto(B + '/', { waitUntil: 'networkidle' }); await pub.waitForTimeout(500);
  const back = await pub.locator('body').evaluate((el) => getComputedStyle(el).backgroundColor);
  ok('theme restored', back === 'rgb(247, 243, 236)', back);
  await p.reload(); await p.waitForTimeout(1500);
  ok('theme persists after admin reload', (await p.locator('.swatch input.hx').first().inputValue()).toLowerCase() === '#f7f3ec');

  // 10) مشاركة زائر بصورة + ملف مزيف
  const v = await b.newContext({ ...devices['iPhone 13'] }); const vp = await v.newPage();
  await vp.goto(B + '/community', { waitUntil: 'networkidle' });
  await vp.waitForTimeout(3000);
  await vp.fill('#s-name', 'زائرة الاختبار'); await vp.fill('#s-email', 'secret-visitor@example.com');
  await vp.fill('#s-title', 'نعناع على الشباك'); await vp.fill('#s-plant', 'نعناع'); await vp.fill('#s-body', 'حكاية تجريبية للاختبار.');
  await vp.setInputFiles('input[type=file]', [S + 'visitor.jpg']);
  await vp.click('button:has-text("إرسال للمراجعة")');
  ok('submit blocked without consent', await vp.locator('text=يلزم الإقرار').isVisible());
  await vp.check('#consent'); await vp.click('button:has-text("إرسال للمراجعة")');
  await vp.waitForSelector('text=وصلت حكايتك', { timeout: 20000 });
  ok('visitor submission saved', true);
  await vp.screenshot({ path: S + 'shots/visitor-submit.png' });
  await vp.reload({ waitUntil: 'networkidle' });
  ok('submission hidden before approval', !(await vp.content()).includes('نعناع على الشباك'));
  // ملف مزيف بامتداد jpg عبر الواجهة البرمجية مباشرة
  const fakeRes = await vp.evaluate(async () => {
    const init = await fetch('/api/submit', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ step: 'init', name: 'x', email: 'x@example.com', title: 'fake', body: 'b', consent: true, consentText: 'c', lang: 'ar', elapsed: 5000, files: [{ type: 'image/jpeg', size: 30 }] }) }).then((r) => r.json());
    return init;
  });
  ok('fake file: signed upload issued (to be checked on finish)', !!fakeRes.uploads?.length);

  // 11) تعليق ورسالة
  await vp.goto(B + '/story/okra', { waitUntil: 'networkidle' }); await vp.waitForTimeout(2800);
  await vp.fill('#m-name', 'معلّق'); await vp.fill('#m-email', 'commenter@example.com'); await vp.fill('#m-body', 'زهرة جميلة!');
  await vp.click('button:has-text("إرسال التعليق")'); await vp.waitForSelector('text=وصل تعليقك');
  await vp.goto(B + '/contact', { waitUntil: 'networkidle' }); await vp.waitForTimeout(2800);
  await vp.fill('#c-name', 'مرسلة'); await vp.fill('#c-email', 'sender@example.com'); await vp.fill('#c-body', 'رسالة اختبار');
  await vp.click('button:has-text("إرسال الرسالة")'); await vp.waitForSelector('text=حُفظت رسالتك');
  ok('contact saved message shown (no email claim)', !(await vp.content()).includes('أُرسلت إلى Gmail'));

  // 12) المراجعة والاعتماد من الإدارة
  await p.click('.adm-side button:has-text("المشاركات والرسائل")'); await p.waitForTimeout(1200);
  ok('admin sees private email', await p.locator('text=secret-visitor@example.com').isVisible());
  await p.screenshot({ path: S + 'shots/admin-inbox.png' });
  await p.click('.inbox-item:has-text("نعناع على الشباك") button:has-text("اعتماد ونشر")');
  await p.waitForSelector('text=اعتُمدت الحكاية', { timeout: 20000 });
  await p.click('.tabs button:has-text("التعليقات")'); await p.waitForTimeout(700);
  await p.click('.inbox-item:has-text("زهرة جميلة") button:has-text("اعتماد")'); await p.waitForTimeout(700);
  await vp.goto(B + '/community', { waitUntil: 'networkidle' }); await vp.waitForTimeout(800);
  const cpage = await vp.content();
  ok('approved submission visible', cpage.includes('نعناع على الشباك'));
  ok('email never public', !cpage.includes('secret-visitor@example.com'));
  ok('approved photo shown (re-encoded)', await vp.locator('.c-story .pics img').count() === 1);
  await vp.goto(B + '/story/okra', { waitUntil: 'networkidle' }); await vp.waitForTimeout(800);
  ok('approved comment visible, email hidden', (await vp.content()).includes('زهرة جميلة') && !(await vp.content()).includes('commenter@example.com'));

  // 13) LinkedIn
  await vp.goto(B + '/story/carrot', { waitUntil: 'networkidle' });
  const li = await vp.locator('a:has-text("مشاركة على LinkedIn")').getAttribute('href');
  ok('LinkedIn share link', li.startsWith('https://www.linkedin.com/sharing/share-offsite/?url=') && decodeURIComponent(li).includes('/story/carrot'));
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: B });
  await pub.goto(B + '/en/story/carrot', { waitUntil: 'networkidle' });
  await pub.click('button:has-text("Copy a LinkedIn post")'); await pub.waitForTimeout(400);
  const clip = await pub.evaluate(() => navigator.clipboard.readText());
  ok('LinkedIn copy text', clip.includes('Carrots') && clip.includes('/en/story/carrot') && clip.includes('Rewaa'), JSON.stringify(clip.slice(0, 120)));

  // 14) مستخدم غير مدير
  const nctx = await b.newContext(); const np = await nctx.newPage();
  await np.goto(B + '/admin'); await np.fill('#lg-email', 'visitor@test.local'); await np.fill('#lg-pass', 'Visitor-pass-123');
  await np.click('button:has-text("تسجيل الدخول")'); await np.waitForTimeout(1500);
  ok('non-admin denied', await np.locator('text=لا توجد صلاحية إدارة').isVisible());
  await np.goto(B + '/preview', { waitUntil: 'networkidle' }); await np.waitForTimeout(800);
  ok('non-admin preview blocked', !(await np.locator('.preview-banner').isVisible()));

  // 15) زر اللغة يحافظ على الصفحة
  await pub.goto(B + '/story/okra', { waitUntil: 'networkidle' });
  await pub.click('.utility a:has-text("English")'); await pub.waitForTimeout(500);
  ok('language switch keeps story', pub.url().endsWith('/en/story/okra'));

  // 16) Lightbox
  await pub.click('.spread .plate button.zoom >> nth=0'); await pub.waitForTimeout(400);
  ok('lightbox opens', await pub.locator('.lightbox').isVisible());
  await pub.keyboard.press('ArrowRight'); await pub.waitForTimeout(300);
  ok('lightbox next', (await pub.locator('.lightbox .count').innerText()).startsWith('Photo 2'));
  await pub.screenshot({ path: S + 'shots/lightbox.png' });
  await pub.keyboard.press('Escape');

  console.log(results.join('\n'));
  console.log('page errors:', errs);
  await b.close();
})().catch((e) => { console.log(results.join('\n')); console.error('E2E CRASH', e.message); process.exit(1); });
