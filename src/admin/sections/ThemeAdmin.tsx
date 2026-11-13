import { useEffect, useRef, useState } from 'react';
import { useStore, friendly } from '../store.tsx';
import { supabase } from '../../lib/supabase.ts';
import { themeKeys, themeLabels, themePresets, contrastPairs, contrastRatio, defaultTheme, type ThemeKey } from '../../lib/defaults.ts';
import { newId } from '../kit.tsx';

const GROUPS: [string, string][] = [['main', 'الألوان الأساسية'], ['text', 'العناوين والنصوص'], ['buttons', 'الأزرار'], ['details', 'تفاصيل أخرى']];
const PAGES: [string, string][] = [['/', 'الرئيسية'], ['/gallery', 'المعرض'], ['/story/tomato', 'حكاية'], ['/chapter/war', 'فصل'], ['/about', 'عن مزروعاتي'], ['/community', 'المشاركة']];
const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

export function ThemeAdmin() {
  const { doc, dirty, save, reload, update, toast } = useStore();
  const current = { ...defaultTheme, ...doc.theme };
  const [tokens, setTokens] = useState<Record<string, string>>(current);
  const [page, setPage] = useState('/');
  const [busy, setBusy] = useState(false);
  const [history, setHistory] = useState<{ id: number; label: string; theme: Record<string, string>; created_at: string }[]>([]);
  const frame = useRef<HTMLIFrameElement>(null);
  const changed = themeKeys.some((k) => (tokens[k] || '').toLowerCase() !== (current[k] || '').toLowerCase());

  const loadHistory = async () => {
    const { data } = await supabase.from('theme_history').select('*').order('id', { ascending: false }).limit(20);
    setHistory((data as any) || []);
  };
  useEffect(() => { loadHistory(); }, []);

  // المعاينة الحية داخل الإطار (دون حفظ)
  const send = () => frame.current?.contentWindow?.postMessage({ type: 'mazrouati-theme', tokens }, location.origin);
  useEffect(send, [tokens]);
  useEffect(() => {
    const on = (e: MessageEvent) => { if (e.origin === location.origin && e.data?.type === 'mazrouati-theme-ready') send(); };
    addEventListener('message', on); return () => removeEventListener('message', on);
  });

  const apply = async (theme: Record<string, string>, label: string) => {
    const clean = Object.fromEntries(themeKeys.filter((k) => HEX.test(theme[k] || '')).map((k) => [k, theme[k].toLowerCase()]));
    if (Object.keys(clean).length !== themeKeys.length) { toast('بعض قيم الألوان غير صالحة.'); return; }
    if (dirty && !(await save())) return;
    setBusy(true);
    const { error } = await supabase.rpc('publish_theme', { p_theme: clean, p_label: label });
    setBusy(false);
    if (error) { toast(friendly(error)); return; }
    await reload(); await loadHistory();
    setTokens(clean);
    toast('طُبّقت الألوان على كل صفحات الموقع.');
  };

  const savePreset = () => {
    const name = prompt('اسم اللوحة:', 'لوحتي');
    if (!name) return;
    update((d) => { d.themePresets = [...(d.themePresets || []), { id: newId('preset'), name, tokens: { ...tokens } }]; });
    toast('أُضيفت اللوحة. اضغطي «حفظ المسودة» لحفظها بشكل دائم.');
  };

  const presets = [...themePresets.map((p) => ({ ...p, builtin: true })), ...(doc.themePresets || []).map((p) => ({ ...p, note: 'لوحة محفوظة', builtin: false }))];
  return (
    <>
      <h1>المظهر والألوان</h1>
      <p className="lead">غيّري ألوان الموقع دون تعديل أي كود. جرّبي على المعاينة أولًا؛ لا يتغيّر شيء للزوار حتى تضغطي «اعتماد الألوان على كل الصفحات». المحتوى والصور لا يتأثران.</p>

      <div className="card">
        <h2>لوحات جاهزة</h2>
        <div className="presets">
          {presets.map((p) => (
            <div key={p.id} style={{ display: 'grid', gap: 4 }}>
              <button type="button" className="preset" onClick={() => setTokens({ ...defaultTheme, ...p.tokens })}>
                <b>{p.name}</b>
                <span className="chips">{(['paper', 'heading', 'text-soft', 'accent', 'olive'] as ThemeKey[]).map((k) => <i key={k} style={{ background: p.tokens[k] }} />)}</span>
                <span style={{ fontSize: '.78rem', color: 'var(--text-soft)' }}>{p.note}</span>
              </button>
              {!p.builtin && <button className="b small" onClick={() => update((d) => { d.themePresets = d.themePresets.filter((x) => x.id !== p.id); })}>حذف اللوحة</button>}
            </div>
          ))}
        </div>
        <p className="help" style={{ fontSize: '.82rem', color: 'var(--text-soft)', marginBottom: 0 }}>الضغط على لوحة يجرّبها في المعاينة فقط.</p>
      </div>

      <div className="card">
        <h2>تخصيص الألوان</h2>
        {GROUPS.map(([g, title]) => (
          <div key={g} style={{ marginBottom: 16 }}>
            <h3 style={{ fontSize: '1rem', margin: '0 0 8px' }}>{title}</h3>
            <div className="swatches">
              {themeKeys.filter((k) => themeLabels[k].group === g).map((k) => (
                <div className="swatch" key={k}>
                  <input type="color" value={HEX.test(tokens[k]) && tokens[k].length === 7 ? tokens[k] : '#000000'} aria-label={themeLabels[k].label} onChange={(e) => setTokens({ ...tokens, [k]: e.target.value })} />
                  <div>
                    <div className="nm">{themeLabels[k].label}</div>
                    <input className="hx" value={tokens[k]} aria-label={themeLabels[k].label + ' (رمز)'} onChange={(e) => setTokens({ ...tokens, [k]: e.target.value.trim() })} />
                    {themeLabels[k].help && <div className="hp2">{themeLabels[k].help}</div>}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
        <h3 style={{ fontSize: '1rem' }}>وضوح القراءة</h3>
        <div className="contrast">
          {contrastPairs.map(([a, b, name]) => {
            const ok = HEX.test(tokens[a]) && HEX.test(tokens[b]);
            const r = ok ? contrastRatio(tokens[a], tokens[b]) : 0;
            return <div key={name}><span>{name}</span><span>{ok ? (r >= 4.5 ? <span className="pill ok">واضح · {r.toFixed(1)}</span> : r >= 3 ? <span className="pill warn">ضعيف للنص الصغير · {r.toFixed(1)}</span> : <span className="pill warn">غير مقروء · {r.toFixed(1)}</span>) : '—'}</span></div>;
          })}
        </div>
        <p className="help" style={{ fontSize: '.8rem', color: 'var(--text-soft)' }}>المعيار المعتمد للقراءة المريحة 4.5 أو أكثر.</p>
      </div>

      <div className="card">
        <h2>المعاينة</h2>
        <div className="preview-tabs">{PAGES.map(([p, n]) => <button key={p} className={'b small' + (page === p ? ' dark' : '')} onClick={() => setPage(p)}>{n}</button>)}</div>
        <iframe ref={frame} className="preview-frame" title="معاينة الألوان" src={`${page}?themePreview=1`} onLoad={send} />
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 14 }}>
          <button className="b primary" disabled={busy || !changed} onClick={() => { if (confirm('تطبيق هذه الألوان على كل صفحات الموقع الآن؟')) apply(tokens, 'تطبيق لوحة جديدة'); }}>{busy ? 'جارٍ التطبيق…' : 'اعتماد الألوان على كل الصفحات'}</button>
          <button className="b" disabled={!changed} onClick={() => setTokens(current)}>تراجع عن التجربة</button>
          <button className="b" onClick={savePreset}>حفظ كلوحة جاهزة</button>
        </div>
      </div>

      <div className="card">
        <h2>استعادة ألوان سابقة</h2>
        {!history.length && <p className="sub">لا توجد تغييرات سابقة بعد. كل تطبيق للألوان يحفظ النسخة التي قبله هنا.</p>}
        <div className="list">
          {history.map((h) => (
            <div className="row" key={h.id}>
              <span className="chips" style={{ display: 'flex', gap: 4 }}>{(['paper', 'heading', 'accent', 'olive'] as ThemeKey[]).map((k) => <i key={k} style={{ width: 18, height: 18, borderRadius: '50%', background: h.theme[k], border: '1px solid #0001', display: 'inline-block' }} />)}</span>
              <div className="grow"><div className="t">{h.label}</div><div className="m">{new Date(h.created_at).toLocaleString('ar-PS-u-nu-latn', { dateStyle: 'medium', timeStyle: 'short' })}</div></div>
              <button className="b small" onClick={() => setTokens({ ...defaultTheme, ...h.theme })}>معاينة</button>
              <button className="b small" disabled={busy || !Object.keys(h.theme).length} onClick={() => { if (confirm('استعادة هذه الألوان على كل الصفحات؟')) apply({ ...defaultTheme, ...h.theme }, 'استعادة ألوان سابقة'); }}>استعادة</button>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
