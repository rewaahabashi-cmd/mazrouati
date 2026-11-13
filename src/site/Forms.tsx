import { useEffect, useRef, useState } from 'react';
import { mediaUrl, rest, loadSupabase } from '../lib/env.ts';
import { useT, useSite } from './state.tsx';
import { Link } from './ui.tsx';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX = 10 * 1024 * 1024;

async function post(path: string, body: unknown, token?: string) {
  const r = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(data.error || 'failed'), { code: data.code || r.status });
  return data;
}

function useFormState() {
  const started = useRef(Date.now());
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [state, setState] = useState<'idle' | 'sending' | 'ok' | 'error'>('idle');
  const [msg, setMsg] = useState('');
  return { started, errors, setErrors, state, setState, msg, setMsg };
}

function Field({ id, label, error, hint, children }: { id: string; label: string; error?: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children}
      {hint && <span className="hint" id={id + '-hint'}>{hint}</span>}
      {error && <span className="err" id={id + '-err'} role="alert">{error}</span>}
    </div>
  );
}

const errText = (t: (k: string) => string, e: any) => (e?.code === 429 || e?.code === 'rate') ? t('errRate') : t('errGeneric');

export function ShareForm() {
  const { t, lang, href } = useT();
  const { member, isAdmin } = useSite();
  const f = useFormState();
  const [files, setFiles] = useState<{ file: File; url: string }[]>([]);
  const [progress, setProgress] = useState('');
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => () => files.forEach((x) => URL.revokeObjectURL(x.url)), []);

  const addFiles = (list: FileList | null) => {
    if (!list) return;
    const next = [...files]; let err = '';
    for (const file of Array.from(list)) {
      if (!TYPES.includes(file.type)) { err = t('errFileType'); continue; }
      if (file.size > MAX) { err = t('errFileSize'); continue; }
      if (next.length >= 5) { err = t('errTooMany'); break; }
      next.push({ file, url: URL.createObjectURL(file) });
    }
    setFiles(next); f.setErrors((e) => ({ ...e, photos: err }));
    if (input.current) input.current.value = '';
  };

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const v = Object.fromEntries(['name', 'email', 'title', 'plant', 'body', 'website'].map((k) => [k, String(fd.get(k) || '').trim()]));
    const consent = fd.get('consent') === 'on';
    const errors: Record<string, string> = {};
    if (!v.name) errors.name = t('errRequired');
    if (!member && !EMAIL.test(v.email)) errors.email = t('errEmail');
    if (!v.title) errors.title = t('errRequired');
    if (!v.body) errors.body = t('errRequired');
    if (!consent) errors.consent = t('errConsent');
    f.setErrors(errors);
    if (Object.keys(errors).length) { document.getElementById(Object.keys(errors)[0] === 'consent' ? 'consent' : 's-' + Object.keys(errors)[0])?.focus(); return; }
    f.setState('sending');
    try {
      // العضو: نرسل رمز جلسته ليُربط بحسابه ويؤخذ بريده الموثّق من الخادم
      let token: string | undefined;
      if (member) { const sb = await loadSupabase(); token = (await sb.auth.getSession()).data.session?.access_token; }
      const init = await post('/api/submit', {
        step: 'init', name: v.name, email: v.email, title: v.title, plant: v.plant, body: v.body, website: v.website,
        consent, consentText: t('consent'), lang, elapsed: Date.now() - f.started.current,
        files: files.map((x) => ({ type: x.file.type, size: x.file.size })),
      }, token);
      const supabase = files.length ? await loadSupabase() : null;
      for (let i = 0; i < files.length; i++) {
        setProgress(t('uploading', { n: i + 1, total: files.length }));
        const u = init.uploads[i];
        const { error } = await supabase!.storage.from('submissions').uploadToSignedUrl(u.path, u.token, files[i].file, { contentType: files[i].file.type });
        if (error) throw error;
      }
      setProgress('');
      await post('/api/submit', { step: 'finish', id: init.id, ticket: init.ticket });
      f.setState('ok'); f.setMsg(t('submitThanks'));
      (e.target as HTMLFormElement).reset(); setFiles([]);
    } catch (err) {
      setProgress(''); f.setState('error'); f.setMsg(errText(t, err));
    }
  };

  if (f.state === 'ok') return (
    <div>
      <p className="status ok" role="status">{f.msg}</p>
      {member && <p className="hint-line"><Link href={href('/account')}>{t('mySubmissions')}</Link></p>}
    </div>
  );
  return (
    <form className="form" onSubmit={submit} noValidate>
      {!member && !isAdmin && <p className="share-options">{t('shareOptions')} <Link href={href('/account')}>{t('signInOrJoin')}</Link></p>}
      <Field id="s-name" label={t('name')} error={f.errors.name}><input id="s-name" name="name" maxLength={80} autoComplete="nickname" defaultValue={member?.name || ''} key={member?.id || 'anon'} aria-invalid={!!f.errors.name} /></Field>
      {member
        ? <p className="share-options" dir="auto">{t('sharingAs', { email: member.email })}</p>
        : <Field id="s-email" label={t('email')} error={f.errors.email}><input id="s-email" name="email" type="email" maxLength={200} autoComplete="email" dir="ltr" aria-invalid={!!f.errors.email} /></Field>}
      <Field id="s-title" label={t('storyTitle')} error={f.errors.title}><input id="s-title" name="title" maxLength={160} aria-invalid={!!f.errors.title} /></Field>
      <Field id="s-plant" label={t('plant')}><input id="s-plant" name="plant" maxLength={80} /></Field>
      <Field id="s-body" label={t('body')} error={f.errors.body}><textarea id="s-body" name="body" maxLength={8000} aria-invalid={!!f.errors.body} /></Field>
      <div className="field">
        <span style={{ font: '600 var(--step--1)/1.4 var(--f-ui)' }}>{t('photos')}</span>
        <div className="drop" role="button" tabIndex={0} onClick={() => input.current?.click()} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && input.current?.click()}
          onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); addFiles(e.dataTransfer.files); }}>
          {lang === 'ar' ? 'اختر صورًا أو اسحبها إلى هنا' : 'Choose photos or drop them here'}
        </div>
        <input ref={input} type="file" accept={TYPES.join(',')} multiple hidden onChange={(e) => addFiles(e.target.files)} />
        {files.length > 0 && (
          <div className="files">
            {files.map((x, i) => (
              <div className="f" key={x.url}><img src={x.url} alt="" /><button type="button" aria-label={lang === 'ar' ? 'إزالة' : 'Remove'} onClick={() => { URL.revokeObjectURL(x.url); setFiles(files.filter((_, k) => k !== i)); }}>×</button></div>
            ))}
          </div>
        )}
        {f.errors.photos && <span className="err" role="alert">{f.errors.photos}</span>}
      </div>
      <div className="hp" aria-hidden="true"><label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
      <label className="check"><input id="consent" type="checkbox" name="consent" aria-invalid={!!f.errors.consent} /><span>{t('consent')}</span></label>
      {f.errors.consent && <span className="err" role="alert" style={{ color: 'var(--danger)', fontSize: '.85rem' }}>{f.errors.consent}</span>}
      <p className="hint" style={{ fontSize: '.85rem', color: 'var(--text-soft)', margin: 0 }}>{t('moderationHelp')}</p>
      {f.state === 'error' && <p className="status bad" role="alert">{f.msg}</p>}
      <div><button className="btn" type="submit" disabled={f.state === 'sending'}>{f.state === 'sending' ? (progress || t('sending')) : t('sendForReview')}</button></div>
    </form>
  );
}

export function ContactForm() {
  const { t, lang } = useT();
  const f = useFormState();
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const v = Object.fromEntries(['name', 'email', 'subject', 'body', 'website'].map((k) => [k, String(fd.get(k) || '').trim()]));
    const errors: Record<string, string> = {};
    if (!v.name) errors.name = t('errRequired');
    if (!EMAIL.test(v.email)) errors.email = t('errEmail');
    if (!v.body) errors.body = t('errRequired');
    f.setErrors(errors); if (Object.keys(errors).length) return;
    f.setState('sending');
    try { await post('/api/contact', { ...v, lang, elapsed: Date.now() - f.started.current }); f.setState('ok'); f.setMsg(t('messageSaved')); }
    catch (err) { f.setState('error'); f.setMsg(errText(t, err)); }
  };
  if (f.state === 'ok') return <p className="status ok" role="status">{f.msg}</p>;
  return (
    <form className="form" onSubmit={submit} noValidate>
      <Field id="c-name" label={t('name')} error={f.errors.name}><input id="c-name" name="name" maxLength={80} autoComplete="name" aria-invalid={!!f.errors.name} /></Field>
      <Field id="c-email" label={t('email')} error={f.errors.email}><input id="c-email" name="email" type="email" dir="ltr" maxLength={200} autoComplete="email" aria-invalid={!!f.errors.email} /></Field>
      <Field id="c-subject" label={t('subject')}><input id="c-subject" name="subject" maxLength={160} /></Field>
      <Field id="c-body" label={t('message')} error={f.errors.body}><textarea id="c-body" name="body" maxLength={5000} aria-invalid={!!f.errors.body} /></Field>
      <div className="hp" aria-hidden="true"><label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
      {f.state === 'error' && <p className="status bad" role="alert">{f.msg}</p>}
      <div><button className="btn" type="submit" disabled={f.state === 'sending'}>{f.state === 'sending' ? t('sending') : t('sendMessage')}</button></div>
    </form>
  );
}

export function CommentForm({ storyId }: { storyId: string }) {
  const { t, lang } = useT();
  const f = useFormState();
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const v = Object.fromEntries(['name', 'email', 'body', 'website'].map((k) => [k, String(fd.get(k) || '').trim()]));
    const errors: Record<string, string> = {};
    if (!v.name) errors.name = t('errRequired');
    if (v.email && !EMAIL.test(v.email)) errors.email = t('errEmail');
    if (!v.body) errors.body = t('errRequired');
    f.setErrors(errors); if (Object.keys(errors).length) return;
    f.setState('sending');
    try { await post('/api/comment', { ...v, storyId, lang, elapsed: Date.now() - f.started.current }); f.setState('ok'); f.setMsg(t('commentThanks')); }
    catch (err) { f.setState('error'); f.setMsg(errText(t, err)); }
  };
  if (f.state === 'ok') return <p className="status ok" role="status">{f.msg}</p>;
  return (
    <form className="form" onSubmit={submit} noValidate style={{ marginTop: 24 }}>
      <Field id="m-name" label={t('name')} error={f.errors.name}><input id="m-name" name="name" maxLength={80} aria-invalid={!!f.errors.name} /></Field>
      <Field id="m-email" label={t('emailOptional')} error={f.errors.email}><input id="m-email" name="email" type="email" dir="ltr" maxLength={200} aria-invalid={!!f.errors.email} /></Field>
      <Field id="m-body" label={t('comment')} error={f.errors.body} hint={t('commentsHelp')}><textarea id="m-body" name="body" maxLength={2000} style={{ minHeight: 110 }} aria-invalid={!!f.errors.body} /></Field>
      <div className="hp" aria-hidden="true"><label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
      {f.state === 'error' && <p className="status bad" role="alert">{f.msg}</p>}
      <div><button className="btn" type="submit" disabled={f.state === 'sending'}>{f.state === 'sending' ? t('sending') : t('commentSend')}</button></div>
    </form>
  );
}

export function Comments({ storyId }: { storyId: string }) {
  const [rows, setRows] = useState<{ id: string; display_name: string; body: string }[]>([]);
  useEffect(() => {
    rest<{ id: string; display_name: string; body: string }[]>(`comments_public?select=id,display_name,body&story_id=eq.${encodeURIComponent(storyId)}&order=approved_at&limit=200`)
      .then(setRows, () => setRows([]));
  }, [storyId]);
  return <>{rows.map((c) => <div className="comment" key={c.id}><b>{c.display_name}</b><p style={{ margin: 0, whiteSpace: 'pre-line' }}>{c.body}</p></div>)}</>;
}

export function CommunityList() {
  const { t } = useT();
  const [rows, setRows] = useState<any[] | null>(null);
  useEffect(() => {
    rest<any[]>('community_public?select=*&order=approved_at.desc&limit=60').then(setRows, () => setRows([]));
  }, []);
  if (!rows) return null;
  if (!rows.length) return <p style={{ color: 'var(--text-soft)' }}>{t('communityEmpty')}</p>;
  return (
    <div className="community-list">
      {rows.map((r) => (
        <article className="c-story" key={r.id} lang={r.lang} dir={r.lang === 'ar' ? 'rtl' : 'ltr'}>
          <h3>{r.title}</h3>
          <div className="by">{t('sharedBy', { name: r.display_name })}{r.plant ? ` — ${r.plant}` : ''}</div>
          <p style={{ whiteSpace: 'pre-line' }}>{r.body}</p>
          {Array.isArray(r.public_photos) && r.public_photos.length > 0 && (
            <div className="pics">{r.public_photos.map((p: any) => <img key={p.path} src={mediaUrl(p.path)} width={p.width} height={p.height} alt={r.title} loading="lazy" />)}</div>
          )}
          <p style={{ fontSize: '.8rem', color: 'var(--text-soft)', marginTop: 10 }}>{t('rightsNote')}</p>
        </article>
      ))}
    </div>
  );
}
