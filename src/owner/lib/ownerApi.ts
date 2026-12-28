import { getSupabaseBrowserClient } from './supabaseClient.ts';

const OWNER_TOKEN_KEY = 'arvora_owner_session_token';

export function getOwnerSessionToken(): string | null {
  try {
    return sessionStorage.getItem(OWNER_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setOwnerSessionToken(token: string | null): void {
  try {
    if (token) {
      sessionStorage.setItem(OWNER_TOKEN_KEY, token);
    } else {
      sessionStorage.removeItem(OWNER_TOKEN_KEY);
    }
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export class OwnerApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function ownerFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  let token = getOwnerSessionToken();

  if (!token) {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      throw new OwnerApiError('Please sign in to continue.', 401);
    }
    const { data: sessionData } = await supabase.auth.getSession();
    token = sessionData.session?.access_token ?? null;
  }

  if (!token) {
    throw new OwnerApiError('Please sign in to continue.', 401);
  }

  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(`/api/owner${path}`, { ...init, headers });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new OwnerApiError(
      typeof json?.error === 'string' ? json.error : 'Request failed.',
      res.status,
      typeof json?.code === 'string' ? json.code : undefined
    );
  }
  return json as T;
}
