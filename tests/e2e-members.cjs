// اختبار العضوية الاختيارية: تسجيل، مشاركة مرتبطة بالحساب، مراجعة الإدارة، سحب، وحماية الصلاحيات.
const { chromium, devices } = require('playwright');
const B = process.env.E2E_BASE || 'http://localhost:8888';
const SB = process.env.SUPABASE_URL || 'http://127.0.0.1:54321';
const ANON = process.env.SUPABASE_ANON_KEY;
const S = require('path').join(__dirname, '.tmp') + '/'; require('fs').mkdirSync(S + 'shots', { recursive: true });
const results = [];
const ok = (name, cond, extra = '') => results.push(`${cond ? 'PASS' : 'FAIL'} ${name} ${extra}`);
const api = async (path, token, init = {}) => {
  const r = await fetch(SB + path, { ...init, headers: { apikey: ANON, authorization: `Bearer ${token || ANON}`, 'content-type': 'application/json', ...(init.headers || {}) } });
  let body = null; try { body = await r.json(); } catch {}
  return { status: r.status, body };
};

(async () => {
  const stamp = Date.now().toString().slice(-6);
  const email = `member${stamp}@test.local`, email2 = `other${stamp}@test.local`;
  const title = `ريحان العضو ${stamp}`;
  const b = await chromium.launch();

  // 1) زائر: رابط «دخول» يقود إلى صفحة الحساب، والنموذج يعرض خيار الحساب
  const m = await (await b.newContext({ ...devices['iPhone 13'] })).newPage();
  const errs = []; m.on('pageerror', (e) => errs.push(e.message));
  await m.goto(B + '/community', { waitUntil: 'networkidle' });
  ok('anon sees optional-account note', await m.locator('.share-options:has-text("يمكنك المشاركة دون حساب")').isVisible());
  ok('anon header link goes to account', (await m.locator('.utility .dash').getAttribute('href')) === '/account');
  ok('email field shown for anon', await m.locator('#s-email').isVisible());

  // 2) إنشاء حساب
  await m.goto(B + '/account', { waitUntil: 'networkidle' });
  ok('account page has dashboard link', await m.locator('a[href="/admin"]:has-text("لوحة التحكم")').count() > 0);
  await m.click('button[role=tab]:has-text("حساب جديد")');
  await m.click('button:has-text("إنشاء الحساب")');
  ok('signup validates', await m.locator('text=هذا الحقل مطلوب').first().isVisible());
  await m.fill('#a-name', 'سلمى'); await m.fill('#a-email', email); await m.fill('#a-pass', 'short');
  await m.click('button:has-text("إنشاء الحساب")');
  ok('short password rejected', await m.locator('text=كلمة المرور قصيرة').first().isVisible());
  await m.fill('#a-pass', 'Member-pass-123'); await m.click('button:has-text("إنشاء الحساب")');
  await m.waitForSelector('text=أهلًا سلمى', { timeout: 15000 });
  ok('signup creates member and signs in', true);
  ok('header shows My account', (await m.locator('.utility .dash').innerText()).includes('حسابي'));
  ok('no submissions yet', await m.locator('text=لم تشارك بعد').isVisible());
  await m.screenshot({ path: S + 'shots/member-account.png' });

  // 3) مشاركة مرتبطة بالحساب
  await m.goto(B + '/community', { waitUntil: 'networkidle' });
  await m.waitForSelector('text=ستُربط المشاركة بحسابك');
  ok('email field hidden for member', (await m.locator('#s-email').count()) === 0);
  ok('name prefilled', (await m.inputValue('#s-name')) === 'سلمى');
  await m.waitForTimeout(2600);
  await m.fill('#s-title', title); await m.fill('#s-plant', 'ريحان'); await m.fill('#s-body', 'زرعته على الشباك ونما ببطء.');
  await m.setInputFiles('input[type=file]', require('path').join(__dirname, '.tmp', 'visitor.jpg'));
  await m.check('#consent'); await m.click('button:has-text("إرسال للمراجعة")');
  await m.waitForSelector('text=وصلت حكايتك', { timeout: 20000 });
  ok('member submission saved', true);
  await m.goto(B + '/account', { waitUntil: 'networkidle' });
  await m.waitForSelector(`text=${title}`);
  ok('member sees own submission pending', await m.locator(`li:has-text("${title}") .st-pending`).isVisible());
  await m.goto(B + '/community', { waitUntil: 'networkidle' });
  ok('pending hidden from public', !(await m.content()).includes(title));

  // 4) الإدارة: شارة العضو، البريد الموثّق، قائمة الأعضاء، الاعتماد
  const a = await (await b.newContext({ viewport: { width: 1366, height: 900 } })).newPage();
  await a.goto(B + '/admin'); await a.fill('#lg-email', 'owner@test.local'); await a.fill('#lg-pass', 'Owner-pass-123');
  await a.click('button:has-text("تسجيل الدخول")'); await a.waitForSelector('text=أهلًا رواء', { timeout: 10000 });
  await a.click('.adm-side button:has-text("المشاركات والرسائل")'); await a.waitForTimeout(900);
  const item = a.locator(`.inbox-item:has-text("${title}")`);
  ok('admin sees member badge', await item.locator('.pill:has-text("عضو مسجّل")').isVisible());
  ok('verified member email shown privately', (await item.locator('.private').innerText()).includes(email));
  await a.click('.tabs button:has-text("الأعضاء")'); await a.waitForTimeout(800);
  ok('members list shows member', await a.locator(`td:has-text("${email}")`).isVisible());
  ok('admin not listed as member', !(await a.locator('td:has-text("owner@test.local")').count()));
  await a.screenshot({ path: S + 'shots/admin-members.png' });
  await a.click('.tabs button:has-text("حكايات الزوار")'); await a.waitForTimeout(700);
  await a.click(`.inbox-item:has-text("${title}") button:has-text("اعتماد ونشر")`);
  await a.waitForSelector('text=اعتُمدت الحكاية', { timeout: 20000 });
  await m.goto(B + '/account', { waitUntil: 'networkidle' }); await m.waitForSelector(`text=${title}`);
  ok('member sees published status', await m.locator(`li:has-text("${title}") .st-approved`).isVisible());
  await m.goto(B + '/community', { waitUntil: 'networkidle' }); await m.waitForTimeout(600);
  ok('approved visible publicly', (await m.content()).includes(title));
  const pub = await (await b.newContext()).newPage();
  await pub.goto(B + '/community', { waitUntil: 'networkidle' }); await pub.waitForTimeout(600);
  const pubHtml = await pub.content();
  ok('member email not public (anonymous visitor)', pubHtml.includes(title) && !pubHtml.includes(email));
  const view = await api('/rest/v1/community_public?select=*', null);
  ok('public view has no email or member id', Array.isArray(view.body) && view.body.length > 0 && !JSON.stringify(view.body).includes(email) && !('member_id' in view.body[0]) && !('email' in view.body[0]));

  // 5) سحب المشاركة
  await m.goto(B + '/account', { waitUntil: 'networkidle' }); await m.waitForSelector(`text=${title}`);
  await m.click(`li:has-text("${title}") button:has-text("سحب المشاركة")`);
  await m.click(`li:has-text("${title}") button:has-text("تأكيد السحب")`);
  await m.waitForSelector('text=سُحبت المشاركة');
  ok('withdrawn status shown', await m.locator(`li:has-text("${title}") .st-withdrawn`).isVisible());
  await m.goto(B + '/community', { waitUntil: 'networkidle' }); await m.waitForTimeout(600);
  ok('withdrawn hidden publicly', !(await m.content()).includes(title));
  await a.click('.tabs button.small:has-text("سحبها أصحابها")'); await a.waitForTimeout(800);
  const w = a.locator(`.inbox-item:has-text("${title}")`);
  ok('admin sees withdrawn', await w.isVisible());
  ok('admin cannot re-approve withdrawn', (await w.locator('button:has-text("اعتماد")').count()) === 0);

  // 6) الصلاحيات عبر API مباشرة بجلسة العضو
  const token = await m.evaluate(() => JSON.parse(localStorage.getItem('mazrouati-auth')).access_token);
  const direct = await api('/rest/v1/submissions?select=id,email', token);
  ok('member cannot read submissions table', direct.status === 200 && Array.isArray(direct.body) && direct.body.length === 0, JSON.stringify(direct.body).slice(0, 80));
  const am = await api('/rest/v1/rpc/admin_members', token, { method: 'POST', body: '{}' });
  ok('member cannot list members', am.status >= 400);
  const draft = await api('/rest/v1/rpc/save_draft', token, { method: 'POST', body: JSON.stringify({ p_doc: { stories: [], photos: [], home: {} }, p_version: 1 }) });
  ok('member cannot save draft', draft.status >= 400);
  const adm = await api('/rest/v1/admins', token, { method: 'POST', body: JSON.stringify({ user_id: JSON.parse(Buffer.from(token.split('.')[1], 'base64url')).sub }) });
  ok('member cannot make self admin', adm.status >= 400);
  const st = await api('/rest/v1/site_state?select=id', token);
  ok('member cannot read drafts', Array.isArray(st.body) && st.body.length === 0);
  const mine = await api('/rest/v1/rpc/my_submissions', token, { method: 'POST', body: '{}' });
  const ids = (mine.body || []).map((r) => r.id);
  ok('my_submissions returns own only', ids.length === 1 && !('email' in (mine.body[0] || {})) && !('admin_note' in (mine.body[0] || {})));
  const anonMine = await api('/rest/v1/rpc/my_submissions', null, { method: 'POST', body: '{}' });
  ok('anon cannot call my_submissions', anonMine.status >= 400);

  // عضو ثانٍ لا يستطيع سحب مشاركة الأول ولا رؤيتها
  const su = await api('/auth/v1/signup', null, { method: 'POST', body: JSON.stringify({ email: email2, password: 'Other-pass-123' }) });
  const t2 = su.body?.access_token;
  const other = await api('/rest/v1/rpc/my_submissions', t2, { method: 'POST', body: '{}' });
  ok('other member sees nothing', Array.isArray(other.body) && other.body.length === 0);
  const steal = await api('/rest/v1/rpc/withdraw_my_submission', t2, { method: 'POST', body: JSON.stringify({ p_id: ids[0] }) });
  ok('other member cannot withdraw', steal.status >= 400);
  const memRows = await api('/rest/v1/members?select=user_id,display_name', t2);
  ok('other member cannot read others profiles', Array.isArray(memRows.body) && memRows.body.length === 0);

  // 7) مشاركة بلا حساب تبقى ممكنة، وغير مرتبطة بعضو
  const anonCtx = await (await b.newContext({ viewport: { width: 1366, height: 900 } })).newPage();
  await anonCtx.goto(B + '/community', { waitUntil: 'networkidle' }); await anonCtx.waitForTimeout(2600);
  await anonCtx.fill('#s-name', 'زائر'); await anonCtx.fill('#s-email', 'guest@example.com'); await anonCtx.fill('#s-title', 'حكاية بلا حساب ' + stamp); await anonCtx.fill('#s-body', 'نص قصير.');
  await anonCtx.check('#consent'); await anonCtx.click('button:has-text("إرسال للمراجعة")');
  await anonCtx.waitForSelector('text=وصلت حكايتك', { timeout: 20000 });
  ok('anonymous sharing still works', true);

  // 8) الخروج
  await m.goto(B + '/account', { waitUntil: 'networkidle' });
  await m.click('button:has-text("خروج")'); await m.waitForSelector('button[role=tab]:has-text("الدخول")');
  ok('sign out', (await m.locator('.utility .dash').innerText()).includes('دخول'));
  // دخول بكلمة مرور خاطئة
  await m.fill('#a-email', email); await m.fill('#a-pass', 'wrong-pass-1'); await m.click('form button[type=submit]');
  ok('wrong member password rejected', await m.locator('text=البريد أو كلمة المرور غير صحيحين').isVisible({ timeout: 5000 }).catch(() => false) || (await m.waitForSelector('text=البريد أو كلمة المرور غير صحيحين', { timeout: 5000 }).then(() => true).catch(() => false)));

  // English
  await m.goto(B + '/en/account', { waitUntil: 'networkidle' });
  ok('english account page', await m.locator('h1:has-text("Your Mazrouati account")').isVisible());
  ok('no page errors', errs.length === 0, errs.join(' | '));
  console.log(results.join('\n'));
  await b.close();
})().catch((e) => { console.log(results.join('\n')); console.log('CRASH', e.message); process.exit(1); });
