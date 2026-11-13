import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { SiteDoc } from '../lib/types.ts';
import { supabase } from '../lib/supabase.ts';
import { toPublic, buildMeta } from '../lib/content.ts';

export interface Store {
  doc: SiteDoc;
  version: number;
  dirty: boolean;
  busy: string;
  publishedAt: string | null;
  update: (fn: (d: SiteDoc) => void) => void;
  save: () => Promise<boolean>;
  publish: () => Promise<boolean>;
  reload: () => Promise<void>;
  toast: (m: string) => void;
}
export const StoreCtx = createContext<Store>(null as unknown as Store);
export const useStore = () => useContext(StoreCtx);

export function friendly(e: any): string {
  const m = String(e?.message || e || '');
  if (/JWT|session|token/i.test(m)) return 'انتهت الجلسة. سجّلي الدخول من جديد.';
  if (/Failed to fetch|NetworkError/i.test(m)) return 'تعذّر الاتصال. تحقّقي من الإنترنت ثم أعيدي المحاولة.';
  return m || 'حدث خطأ غير متوقع.';
}

export function useDraftStore(toast: (m: string) => void): Store | { loading: true; error?: string } {
  const [state, setState] = useState<{ doc: SiteDoc; version: number; publishedAt: string | null } | null>(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const docRef = useRef<SiteDoc | null>(null);

  const reload = useCallback(async () => {
    const [{ data, error: e }, { data: pub }] = await Promise.all([
      supabase.from('site_state').select('doc,version').eq('id', 'draft').maybeSingle(),
      supabase.from('public_content').select('published_at').eq('id', 'site').maybeSingle(),
    ]);
    if (e || !data) { setError(e ? friendly(e) : 'EMPTY'); return; }
    const doc = data.doc as SiteDoc;
    doc.gallery ||= { order: doc.photos.filter((p) => p.status === 'published').map((p) => p.id) };
    doc.themePresets ||= [];
    docRef.current = doc;
    setState({ doc, version: data.version, publishedAt: pub?.published_at || null });
    setDirty(false);
  }, []);
  useEffect(() => { reload(); }, [reload]);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } };
    addEventListener('beforeunload', warn); return () => removeEventListener('beforeunload', warn);
  }, [dirty]);

  const update = useCallback((fn: (d: SiteDoc) => void) => {
    setState((s) => {
      if (!s) return s;
      const next = structuredClone(s.doc); fn(next); docRef.current = next;
      return { ...s, doc: next };
    });
    setDirty(true);
  }, []);

  const save = useCallback(async () => {
    if (!state || !docRef.current) return false;
    setBusy('جارٍ حفظ المسودة…');
    const { data, error: e } = await supabase.rpc('save_draft', { p_doc: docRef.current, p_version: state.version });
    setBusy('');
    if (e) { toast(friendly(e)); return false; }
    setState((s) => (s ? { ...s, version: data as number } : s));
    setDirty(false); toast('حُفظت المسودة.');
    return true;
  }, [state, toast]);

  const publish = useCallback(async () => {
    if (!state || !docRef.current) return false;
    let version = state.version;
    if (dirty) {
      setBusy('جارٍ حفظ المسودة…');
      const { data, error: e } = await supabase.rpc('save_draft', { p_doc: docRef.current, p_version: version });
      if (e) { setBusy(''); toast(friendly(e)); return false; }
      version = data as number; setDirty(false);
    }
    setBusy('جارٍ النشر…');
    const pub = toPublic(docRef.current, version);
    const meta = buildMeta(pub);
    const label = new Date().toLocaleString('ar-PS-u-nu-latn', { dateStyle: 'medium', timeStyle: 'short' });
    const { error: e } = await supabase.rpc('publish_site', { p_version: version, p_public: pub, p_meta: meta, p_label: label });
    setBusy('');
    if (e) { toast(friendly(e)); return false; }
    setState((s) => (s ? { ...s, version, publishedAt: new Date().toISOString() } : s));
    toast('نُشرت التغييرات على الموقع.');
    return true;
  }, [state, dirty, toast]);

  if (!state) return { loading: true, error };
  return { doc: state.doc, version: state.version, publishedAt: state.publishedAt, dirty, busy, update, save, publish, reload, toast };
}
