import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleAuthProvider = new GoogleAuthProvider();

const ADMIN_TOKEN_STORAGE_KEY = 'arvora_admin_session_token';

function readStoredAdminToken(): string | null {
  try {
    return sessionStorage.getItem(ADMIN_TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

let inMemoryAdminToken: string | null = readStoredAdminToken();

export function setAdminSessionToken(token: string | null) {
  inMemoryAdminToken = token;
  try {
    if (token) {
      sessionStorage.setItem(ADMIN_TOKEN_STORAGE_KEY, token);
    } else {
      sessionStorage.removeItem(ADMIN_TOKEN_STORAGE_KEY);
    }
  } catch {
    // Safari private mode / restricted storage safe fallback
  }
}

export function getAdminSessionToken(): string | null {
  if (!inMemoryAdminToken) {
    inMemoryAdminToken = readStoredAdminToken();
  }
  return inMemoryAdminToken;
}

export const signInWithGoogle = () => signInWithPopup(auth, googleAuthProvider);
export const logOut = async () => {
  setAdminSessionToken(null);
  try {
    await signOut(auth);
  } catch {
    // ignore if no firebase user
  }
};

export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const activeToken = getAdminSessionToken();
  if (activeToken) {
    headers.set('Authorization', `Bearer ${activeToken}`);
    return fetch(input, { ...init, headers });
  }
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in to continue.');
  }
  const token = await user.getIdToken();
  headers.set('Authorization', `Bearer ${token}`);
  return fetch(input, { ...init, headers });
}
