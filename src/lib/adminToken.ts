import crypto from 'crypto';

const ADMIN_SESSION_SECRET =
  process.env['ADMIN_SESSION_SECRET']?.trim() ||
  process.env['STUDENT_SESSION_SECRET']?.trim() ||
  crypto.randomBytes(32).toString('hex');

export interface AdminTokenPayload {
  email: string;
  fullName: string;
  role: 'super_admin' | 'school_coordinator';
  isMainAdmin: boolean;
  mainAdminSlot: number | null;
  assignedSchoolId?: number | null;
  assignedSchoolName?: string | null;
  exp: number;
}

export interface OwnerTokenPayload {
  email: string;
  fullName: string;
  role: 'owner';
  slotNumber: number;
  exp: number;
}

function hmacSign(encoded: string): string {
  return crypto
    .createHmac('sha256', ADMIN_SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
}

function verifyHmac(encoded: string, sig: string): boolean {
  const expected = hmacSign(encoded);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function signAdminToken(payload: Omit<AdminTokenPayload, 'exp'>): string {
  const full: AdminTokenPayload = {
    ...payload,
    exp: Date.now() + 24 * 60 * 60 * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(full)).toString('base64url');
  return `adm.${encoded}.${hmacSign(encoded)}`;
}

export function verifyAdminToken(token: string): AdminTokenPayload | null {
  try {
    if (!token.startsWith('adm.')) return null;
    const parts = token.split('.');
    if (parts.length !== 3 || !verifyHmac(parts[1], parts[2])) return null;
    const decoded = JSON.parse(
      Buffer.from(parts[1], 'base64url').toString('utf8')
    ) as AdminTokenPayload;
    if (!decoded?.email || typeof decoded.exp !== 'number' || decoded.exp < Date.now()) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

export function signOwnerToken(payload: Omit<OwnerTokenPayload, 'exp'>): string {
  const full: OwnerTokenPayload = {
    ...payload,
    exp: Date.now() + 24 * 60 * 60 * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(full)).toString('base64url');
  return `own.${encoded}.${hmacSign(encoded)}`;
}

export function verifyOwnerToken(token: string): OwnerTokenPayload | null {
  try {
    if (!token.startsWith('own.')) return null;
    const parts = token.split('.');
    if (parts.length !== 3 || !verifyHmac(parts[1], parts[2])) return null;
    const decoded = JSON.parse(
      Buffer.from(parts[1], 'base64url').toString('utf8')
    ) as OwnerTokenPayload;
    if (
      !decoded?.email ||
      decoded.role !== 'owner' ||
      typeof decoded.exp !== 'number' ||
      decoded.exp < Date.now()
    ) {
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
