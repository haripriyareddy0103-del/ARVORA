import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let runtimeUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || '';
let runtimeAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || '';

let client: SupabaseClient | null = null;
let clientKey = '';

function isPublicSupabaseKey(key: string): boolean {
  const clean = key.trim();
  if (!clean) return false;
  // Never initialize a browser client with a secret / service_role key
  if (clean.startsWith('sb_secret_')) return false;
  const parts = clean.split('.');
  if (parts.length === 3) {
    try {
      const payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')));
      if (payload?.role === 'service_role') return false;
    } catch {
      // Non-standard key format; allow if not sb_secret_
    }
  }
  return true;
}

export function isSupabaseClientConfigured(): boolean {
  return Boolean(runtimeUrl && runtimeAnonKey && isPublicSupabaseKey(runtimeAnonKey));
}

/**
 * Accepts non-sensitive public Supabase client config (project URL + anon/publishable key)
 * supplied by the server runtime when Vite build-time env vars are not available.
 * Never accepts service_role keys.
 */
export function configureSupabaseBrowserClient(url?: string | null, anonKey?: string | null): boolean {
  const nextUrl = (url || '').trim();
  const nextKey = (anonKey || '').trim();
  if (!nextUrl || !nextKey || !isPublicSupabaseKey(nextKey)) {
    return isSupabaseClientConfigured();
  }
  const combined = `${nextUrl}::${nextKey}`;
  if (combined !== clientKey) {
    runtimeUrl = nextUrl;
    runtimeAnonKey = nextKey;
    client = createClient(runtimeUrl, runtimeAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
    clientKey = combined;
  }
  return true;
}

/**
 * Returns the real Supabase browser client configured solely with the public
 * anon/publishable key. The service-role key is strictly server-side and never imported here.
 * Returns null if Supabase environment variables have not been provided yet.
 */
export function getSupabaseBrowserClient(): SupabaseClient | null {
  if (!isSupabaseClientConfigured()) return null;
  const combined = `${runtimeUrl}::${runtimeAnonKey}`;
  if (!client || clientKey !== combined) {
    client = createClient(runtimeUrl, runtimeAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
    clientKey = combined;
  }
  return client;
}
