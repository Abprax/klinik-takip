import { createClient } from '@supabase/supabase-js';

const rawUrl = String(import.meta.env.VITE_SUPABASE_URL || '').trim();
const rawKey = String(import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();

const hasValidUrl = /^https?:\/\/.+/i.test(rawUrl);
export const isSupabaseConfigured = Boolean(hasValidUrl && rawKey);

let client = null;
try {
  client = createClient(
    hasValidUrl ? rawUrl : 'https://placeholder.supabase.co',
    rawKey || 'placeholder-anon-key'
  );
} catch {
  client = null;
}

export const supabase = client;
