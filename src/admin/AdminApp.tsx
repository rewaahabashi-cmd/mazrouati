import { useCallback, useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase, configured } from '../lib/supabase.ts';
import { themeCss } from '../lib/defaults.ts';
import { StoreCtx, useDraftStore, friendly, type Store } from './store.tsx';
import { Overview } from './sections/Overview.tsx';
import { Stories } from './sections/Stories.tsx';
import { Photos } from './sections/Photos.tsx';
import { GalleryAdmin } from './sections/GalleryAdmin.tsx';
import { HomeAdmin } from './sections/HomeAdmin.tsx';
import { PagesAdmin } from './sections/PagesAdmin.tsx';
import { ThemeAdmin } from './sections/ThemeAdmin.tsx';
import { Inbox } from './sections/Inbox.tsx';
import { Backup } from './sections/Backup.tsx';
import { Setup } from './Setup.tsx';
import './admin.css';

const SECTIONS = [
  ['overview', 'نظرة عامة'], ['stories', 'الحكايات'], ['photos', 'الصور'], ['gallery', 'المعرض'], ['home', 'الرئيسية والألبومات'],
  ['pages', 'الصفحات والقوائم'], ['theme', 'المظهر والألوان'], ['inbox', 'المشاركات والرسائل'], ['backup', 'النسخ والتصدير'],
] as const;
type SectionId = typeof SECTIONS[number][0];

export default function AdminApp() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [recovery, setRecovery] = useState(false);
  useEffect(() => {
    document.documentElement.lang = 'ar'; document.documentElement.dir = 'rtl'; document.title = 'لوحة التحكم — مزروعاتي';
    let m = document.querySelector('meta[name=robots]') as HTMLMetaElement | null;
    if (!m) { m = document.createElement('meta'); m.name = 'robots'; document.head.appendChild(m); }
    m.content = 'noindex, nofollow';
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((ev, s) => { setSession(s); if (ev === 'PASSWORD_RECOVERY') setRecovery(true); });
    return () => data.subscription.unsubscribe();
  }, []);
  useEffect(() => {
    if (!session) { setIsAdmin(null); return; }
    supabase.from('admins').select('role').eq('user_id', session.user.id).maybeSingle().then(({ data }) => setIsAdmin(!!data));
  }, [session]);

  if (!configured) return <div className="login"><div className="notice bad">لم تُضبط متغيرات Supabase في إعدادات النشر (VITE_SUPABASE_URL وVITE_SUPABASE_ANON_KEY). راجعي الدليل.</div></div>;
  if (session === undefined) return <div className="login"><p>جارٍ التحقق من الجلسة…</p></div>;
  if (recovery && session) return <NewPassword onDone={() => setRecovery(false)} />;
  if (!session) return <Login />;
  if (isAdmin === null) return <div className="login"><p>جارٍ التحقق من الصلاحيات…</p></div>;
  if (!isAdmin) return (
    <div className="login"><div className="card" style={{ maxWidth: 420 }}>
      <h1>لا توجد صلاحية إدارة</h1>
      <p>الحساب <b dir="ltr">{session.user.email}</b> مسجّل، لكنه ليس حساب إدارة. تُمنح الصلاحية من قاعدة البيانات فقط (راجعي الدليل).</p>
      <button className="b" onClick={() => supabase.auth.signOut()}>تسجيل الخروج</button> <a className="b" href="/">العودة إلى الموقع</a>
    </div></div>
  );
  return <Dashboard email={session.user.email || ''} />;
}

function Login() {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ t: 'bad' | 'ok'; m: string } | null>(null);
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setBusy(true); setMsg(null);
    const { error } = await supabase.auth.signInWithPassword({ email: String(fd.get('email')).trim(), password: String(fd.get('password')) });
    setBusy(false);
    if (error) setMsg({ t: 'bad', m: /Invalid login/i.test(error.message) ? 'البريد أو كلمة المرور غير صحيحين.' : friendly(error) });
  };
  const reset = async () => {
    const email = (document.getElementById('lg-email') as HTMLInputElement).value.trim();
    if (!email) { setMsg({ t: 'bad', m: 'اكتبي بريدك أولًا ثم اضغطي «نسيت كلمة المرور».' }); return; }
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: location.origin + '/admin' });
    setMsg(error ? { t: 'bad', m: friendly(error) } : { t: 'ok', m: 'إن كان البريد مسجّلًا، ستصلك رسالة لتعيين كلمة مرور جديدة.' });
  };
  return (
    <div className="login">
      <form onSubmit={submit}>
        <h1>لوحة التحكم</h1>
        <p style={{ color: 'var(--text-soft)', marginTop: 0 }}>مزروعاتي | MAZROUATI</p>
        <div className="f"><label htmlFor="lg-email">البريد الإلكتروني</label><input id="lg-email" name="email" type="email" dir="ltr" autoComplete="username" required /></div>
        <div className="f"><label htmlFor="lg-pass">كلمة المرور</label><input id="lg-pass" name="password" type="password" dir="ltr" autoComplete="current-password" required /></div>
        {msg && <div className={'notice ' + msg.t} role="alert">{msg.m}</div>}
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <button className="b primary" disabled={busy}>{busy ? 'جارٍ الدخول…' : 'تسجيل الدخول'}</button>
          <button type="button" className="b small" onClick={reset}>نسيت كلمة المرور</button>
        </div>
        <p style={{ marginTop: 18, fontSize: '.85rem' }}><a href="/">العودة إلى الموقع</a></p>
      </form>
    </div>
  );
}

function NewPassword({ onDone }: { onDone: () => void }) {
  const [msg, setMsg] = useState('');
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const p = String(new FormData(e.currentTarget).get('password'));
    if (p.length < 10) { setMsg('اختاري كلمة مرور من 10 أحرف على الأقل.'); return; }
    const { error } = await supabase.auth.updateUser({ password: p });
    if (error) setMsg(friendly(error)); else onDone();
  };
  return (
    <div className="login"><form onSubmit={submit}>
      <h1>كلمة مرور جديدة</h1>
      <div className="f"><label htmlFor="np">كلمة المرور الجديدة</label><input id="np" name="password" type="password" dir="ltr" autoComplete="new-password" required /></div>
      {msg && <div className="notice bad">{msg}</div>}
      <button className="b primary">حفظ</button>
    </form></div>
  );
}

function Dashboard({ email }: { email: string }) {
  const [toastMsg, setToast] = useState('');
  const toast = useCallback((m: string) => setToast(m), []);
  useEffect(() => { if (!toastMsg) return; const t = setTimeout(() => setToast(''), 3500); return () => clearTimeout(t); }, [toastMsg]);
  const store = useDraftStore(toast);
  const [section, setSection] = useState<SectionId>(() => (location.hash.slice(1) as SectionId) || 'overview');
  const [counts, setCounts] = useState({ inbox: 0 });
  // جهاز المديرة لا يُحسب في عدّاد الزيارات
  useEffect(() => { try { localStorage.setItem('mazrouati-no-count', '1'); } catch { /* */ } }, []);
  useEffect(() => { history.replaceState(null, '', '/admin#' + section); window.scrollTo({ top: 0 }); }, [section]);
  const loadCounts = useCallback(async () => {
    const [a, b, c] = await Promise.all([
      supabase.from('submissions').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
      supabase.from('comments').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
      supabase.from('messages').select('id', { count: 'exact', head: true }).eq('status', 'new'),
    ]);
    setCounts({ inbox: (a.count || 0) + (b.count || 0) + (c.count || 0) });
  }, []);
  useEffect(() => { loadCounts(); }, [loadCounts, section]);

  if ('loading' in store) {
    if (store.error === 'EMPTY') return (
      <div className="adm" style={{ display: 'block' }}><div className="adm-body" style={{ margin: '0 auto' }}>
        <h1>أهلًا رواء — خطوة التهيئة الأولى</h1>
        <p className="lead">قاعدة البيانات جاهزة لكنها فارغة. استوردي محتوى الموقع السابق مرة واحدة، ثم تبدئين التحرير.</p>
        <Setup mode="full" onDone={() => location.reload()} />
      </div></div>
    );
    return <div className="login"><div>{store.error ? <div className="notice bad">{store.error}</div> : <p>جارٍ تحميل المسودة…</p>}</div></div>;
  }
  const s = store as Store;
  const preview = async () => {
    if (s.dirty && !(await s.save())) return;
    window.open('/preview', '_blank', 'noopener');
  };
  const nav = SECTIONS.map(([id, label]) => (
    <button key={id} aria-current={section === id ? 'page' : undefined} onClick={() => setSection(id)}>
      <span>{label}</span>{id === 'inbox' && counts.inbox > 0 && <span className="badge">{counts.inbox}</span>}
    </button>
  ));
  return (
    <StoreCtx.Provider value={s}>
      <style>{themeCss(s.doc.theme)}</style>
      <div className="adm">
        <aside className="adm-side">
          <div className="brand">مزروعاتي<small>لوحة التحكم</small></div>
          {nav}
          <div className="foot">
            <a href="/" target="_blank" rel="noopener">فتح الموقع المنشور</a>
            <span dir="ltr" style={{ padding: '0 10px', overflow: 'hidden', textOverflow: 'ellipsis' }}>{email}</span>
            <button onClick={() => { if (!s.dirty || confirm('توجد تغييرات غير محفوظة. الخروج على أي حال؟')) supabase.auth.signOut(); }}>تسجيل الخروج</button>
          </div>
        </aside>
        <div className="adm-main">
          <div className="mobile-nav">
            <select value={section} onChange={(e) => setSection(e.target.value as SectionId)} aria-label="القسم">
              {SECTIONS.map(([id, label]) => <option key={id} value={id}>{label}{id === 'inbox' && counts.inbox ? ` (${counts.inbox})` : ''}</option>)}
            </select>
          </div>
          <div className="adm-bar">
            <div className="state">
              <span className={'dot' + (s.dirty ? ' dirty' : '')} />
              {s.busy || (s.dirty ? 'تغييرات غير محفوظة في المسودة' : 'المسودة محفوظة') }
              {s.publishedAt && <span>· آخر نشر: {new Date(s.publishedAt).toLocaleString('ar-PS-u-nu-latn', { dateStyle: 'medium', timeStyle: 'short' })}</span>}
            </div>
            <button className="b" onClick={s.save} disabled={!s.dirty || !!s.busy}>حفظ المسودة</button>
            <button className="b" onClick={preview} disabled={!!s.busy}>معاينة</button>
            <button className="b primary" onClick={() => { if (confirm('نشر المسودة الحالية على الموقع للجميع؟')) s.publish(); }} disabled={!!s.busy}>نشر</button>
          </div>
          <div className="adm-body">
            {section === 'overview' && <Overview go={setSection} counts={counts} />}
            {section === 'stories' && <Stories />}
            {section === 'photos' && <Photos />}
            {section === 'gallery' && <GalleryAdmin />}
            {section === 'home' && <HomeAdmin />}
            {section === 'pages' && <PagesAdmin />}
            {section === 'theme' && <ThemeAdmin />}
            {section === 'inbox' && <Inbox onChange={loadCounts} />}
            {section === 'backup' && <Backup />}
          </div>
        </div>
      </div>
      {toastMsg && <div className="toast-adm" role="status">{toastMsg}</div>}
    </StoreCtx.Provider>
  );
}
