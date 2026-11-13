import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const configured = !!(url && anon);
// المفتاح العام (anon) آمن في الواجهة: الصلاحيات الفعلية تفرضها قواعد RLS في قاعدة البيانات.
export const supabase: SupabaseClient = createClient(url || 'http://invalid.local', anon || 'missing', {
  auth: { persistSession: true, autoRefreshToken: true, storageKey: 'mazrouati-auth' },
});

export { mediaUrl } from './env.ts';
