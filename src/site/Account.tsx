import { useEffect, useState } from 'react';
import { loadSupabase } from '../lib/env.ts';
import { useSite, useT, AUTH_EVENT } from './state.tsx';
import { Link } from './ui.tsx';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const announce = () => dispatchEvent(new Event(AUTH_EVENT));

interface MySub { id: string; status: string; title: string; plant: string | null; body: string; lang: string; photo_count: number; created_at: string; approved_at: string | null }

function authError(t: (k: string) => string, e: any): string {
  const m = String(e?.message || e?.code || '').toLowerCase();
  if (m.includes('invalid login') || m.includes('invalid_credentials')) return t('errCredentials');
  if (m.includes('already') || m.includes('user_already_exists')) return t('errExists');
  if (m.includes('password')) return t('errPassword');
  if (m.includes('signup') || m.includes('signups not allowed') || m.includes('disabled')) return t('errSignupClosed');
  if (m.includes('rate') || e?.status === 429) return t('errRate');
  return t('errGeneric');
}

/** صفحة «حسابي»: دخول وإنشاء حساب اختياري، ثم متابعة المشاركات */
export function Account() {
  const { signedIn, isAdmin, member } = useSite();
  const { t } = useT();
  return (
    <>
      <header className="page-head"><div className="wrap">
        <h1>{t('accountTitle')}</h1>
        <p className="lede">{t('accountLede')}</p>
      </div></header>
      <div className="wrap account">
        {!signedIn ? <AuthForms /> : isAdmin ? <AdminNote /> : member ? <MemberArea /> : <p>{t('loading')}</p>}
      </div>
    </>
  );
}

function AdminNote() {
  const { t } = useT();
  return (
    <div className="account-card">
      <p>{t('adminSignedIn')}</p>
      <div className="row"><a className="btn" href="/admin">{t('admin')}</a><SignOut /></div>
    </div>
  );
}

function SignOut() {
  const { t } = useT();
  return <button type="button" className="btn ghost" onClick={async () => { const sb = await loadSupabase(); await sb.auth.signOut(); announce(); }}>{t('signOut')}</button>;
}

function AuthForms() {
  const { t, href } = useT();
  const [tab, setTab] = useState<'in' | 'up'>('in');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [note, setNote] = useState('');
  const [fieldErr, setFieldErr] = useState<Record<string, string>>({});

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const email = String(fd.get('email') || '').trim();
    const password = String(fd.get('password') || '');
    const name = String(fd.get('name') || '').trim();
    const fe: Record<string, string> = {};
    if (!EMAIL.test(email)) fe.email = t('errEmail');
    if (tab === 'up' && password.length < 8) fe.password = t('errPassword');
    if (tab === 'in' && !password) fe.password = t('errRequired');
    if (tab === 'up' && !name) fe.name = t('errRequired');
    setFieldErr(fe); setErr(''); setNote('');
    if (Object.keys(fe).length) return;
    setBusy(true);
    try {
      const sb = await loadSupabase();
      if (tab === 'in') {
        const { error } = await sb.auth.signInWithPassword({ email, password });
        if (error) throw error;
      } else {
        const { data, error } = await sb.auth.signUp({ email, password, options: { data: { display_name: name }, emailRedirectTo: location.origin + href('/account') } });
        if (error) throw error;
        // بعض حالات Supabase تعيد مستخدمًا بلا هويات عند تكرار البريد
        if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) throw { message: 'already' };
        if (!data.session) { setNote(t('checkEmail')); setBusy(false); return; }
        const { error: pe } = await sb.from('members').upsert({ user_id: data.user!.id, display_name: name.slice(0, 80) });
        if (pe) throw pe;
      }
      announce();
    } catch (ex) {
      setErr(authError(t, ex));
    }
    setBusy(false);
  };

  return (
    <div className="account-card">
      <div className="tabs-inline" role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'in'} className="chip" aria-pressed={tab === 'in'} onClick={() => { setTab('in'); setErr(''); setFieldErr({}); }}>{t('tabSignIn')}</button>
        <button type="button" role="tab" aria-selected={tab === 'up'} className="chip" aria-pressed={tab === 'up'} onClick={() => { setTab('up'); setErr(''); setFieldErr({}); }}>{t('tabSignUp')}</button>
      </div>
      {note ? <p className="status ok" role="status">{note}</p> : (
        <form className="form" onSubmit={submit} noValidate key={tab}>
          {tab === 'up' && (
            <div className="field"><label htmlFor="a-name">{t('name')}</label>
              <input id="a-name" name="name" maxLength={80} autoComplete="nickname" aria-invalid={!!fieldErr.name} />
              {fieldErr.name && <span className="err" role="alert">{fieldErr.name}</span>}</div>
          )}
          <div className="field"><label htmlFor="a-email">{t('email')}</label>
            <input id="a-email" name="email" type="email" dir="ltr" maxLength={200} autoComplete="email" aria-invalid={!!fieldErr.email} />
            {fieldErr.email && <span className="err" role="alert">{fieldErr.email}</span>}</div>
          <div className="field"><label htmlFor="a-pass">{t('password')}</label>
            <input id="a-pass" name="password" type="password" dir="ltr" autoComplete={tab === 'up' ? 'new-password' : 'current-password'} aria-invalid={!!fieldErr.password} />
            {tab === 'up' && <span className="hint">{t('passwordHint')}</span>}
            {fieldErr.password && <span className="err" role="alert">{fieldErr.password}</span>}</div>
          {err && <p className="status bad" role="alert">{err}</p>}
          <div><button className="btn" type="submit" disabled={busy}>{busy ? t('sending') : tab === 'in' ? t('signInBtn') : t('signUpBtn')}</button></div>
          {tab === 'in' && <p className="hint-line"><Link href={href('/contact')}>{t('forgotPassword')}</Link></p>}
          {tab === 'up' && <p className="hint-line"><Link href={href('/terms')}>{t('terms')}</Link> · <Link href={href('/privacy')}>{t('privacy')}</Link></p>}
        </form>
      )}
      <p className="hint-line admin-link"><a href="/admin">{t('adminLoginHint')}</a></p>
    </div>
  );
}

function MemberArea() {
  const { member } = useSite();
  const { t, href, lang } = useT();
  const [name, setName] = useState(member!.name);
  const [saved, setSaved] = useState('');
  const [subs, setSubs] = useState<MySub[] | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [msg, setMsg] = useState('');

  const load = async () => {
    const sb = await loadSupabase();
    const { data, error } = await sb.rpc('my_submissions');
    setSubs(error ? [] : (data as MySub[]));
  };
  useEffect(() => { load(); }, []);

  const saveName = async (e: React.FormEvent) => {
    e.preventDefault();
    const v = name.trim(); if (!v) return;
    const sb = await loadSupabase();
    const { error } = await sb.from('members').upsert({ user_id: member!.id, display_name: v.slice(0, 80) });
    setSaved(error ? t('errGeneric') : t('displayNameSaved'));
    if (!error) announce();
  };
  const withdraw = async (id: string) => {
    const sb = await loadSupabase();
    const { error } = await sb.rpc('withdraw_my_submission', { p_id: id });
    setConfirm(null);
    setMsg(error ? t('errGeneric') : t('withdrawn'));
    load();
  };
  const fmt = (d: string) => new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { dateStyle: 'medium' }).format(new Date(d));

  return (
    <div className="member-grid">
      <aside className="account-card">
        <h2>{t('welcome', { name: member!.name || member!.email })}</h2>
        <p className="muted" dir="ltr">{member!.email}</p>
        <form className="form" onSubmit={saveName}>
          <div className="field"><label htmlFor="m-name">{t('name')}</label>
            <input id="m-name" value={name} maxLength={80} onChange={(e) => { setName(e.target.value); setSaved(''); }} /></div>
          <div className="row"><button className="btn ghost" type="submit">{t('save')}</button>{saved && <span className="muted" role="status">{saved}</span>}</div>
        </form>
        <div className="row" style={{ marginTop: 18 }}><SignOut /></div>
      </aside>
      <section>
        <div className="row between">
          <h2>{t('mySubmissions')}</h2>
          <Link className="btn" href={href('/community#share')}>{t('newSubmission')}</Link>
        </div>
        {msg && <p className="status ok" role="status">{msg}</p>}
        {subs === null ? <p className="muted">{t('loading')}</p> : subs.length === 0 ? <p className="muted">{t('noSubmissions')}</p> : (
          <ul className="my-subs">
            {subs.map((s) => (
              <li key={s.id}>
                <div className="row between">
                  <h3>{s.title}</h3>
                  <span className={'st st-' + s.status}>{t('st_' + s.status)}</span>
                </div>
                <p className="muted">{[s.plant, fmt(s.created_at), s.photo_count ? t('photosCount', { n: s.photo_count }) : ''].filter(Boolean).join(' — ')}</p>
                <p className="excerpt">{s.body.length > 220 ? s.body.slice(0, 220) + '…' : s.body}</p>
                {(s.status === 'pending' || s.status === 'approved') && (
                  confirm === s.id
                    ? <div className="row"><button className="btn danger" type="button" onClick={() => withdraw(s.id)}>{t('withdrawConfirm')}</button><button className="btn ghost" type="button" onClick={() => setConfirm(null)}>{t('close')}</button></div>
                    : <button className="linkish" type="button" onClick={() => setConfirm(s.id)}>{t('withdraw')}</button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
