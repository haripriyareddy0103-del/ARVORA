import crypto from 'crypto';

const ADMIN_SESSION_SECRET =
  process.env['ADMIN_SESSION_SECRET']?.trim() ||
  process.env['STUDENT_SESSION_SECRET']?.trim() ||
  crypto.randomBytes(32).toString('hex');

export interface AdminTokenPayload {
  email: string;
  fullName: string;
  role: 'super_admin';
  isMainAdmin: boolean;
  mainAdminSlot: number | null;
  exp: number;
}

export function signAdminToken(payload: Omit<AdminTokenPayload, 'exp'>): string {
  const full: AdminTokenPayload = {
    ...payload,
    exp: Date.now() + 24 * 60 * 60 * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(full)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', ADMIN_SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `adm.${encoded}.${sig}`;
}

export function verifyAdminToken(token: string): AdminTokenPayload | null {
  try {
    if (!token.startsWith('adm.')) return null;
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const encoded = parts[1];
    const sig = parts[2];
    const expected = crypto
      .createHmac('sha256', ADMIN_SESSION_SECRET)
      .update(encoded)
      .digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const decoded = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as AdminTokenPayload;
    if (!decoded?.email || typeof decoded.exp !== 'number' || decoded.exp < Date.now()) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

export function safeEqualString(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}
