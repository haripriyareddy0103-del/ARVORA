import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { verifyAdminToken } from '../lib/adminToken.ts';
import { db } from '../db/index.ts';
import { mainAdmins } from '../db/schema.ts';
import { getOrCreateProfile, type ProfileRecord } from '../db/queries.ts';

const FOUNDER_EMAIL = (process.env['FOUNDER_EMAIL'] || 'haripriyareddy0103@gmail.com')
  .trim()
  .toLowerCase();

export interface AuthRequest extends Request {
  user?: DecodedIdToken;
  profile?: ProfileRecord;
  isMainAdmin?: boolean;
  mainAdminSlot?: number | null;
  assignedSchoolId?: number | null;
  assignedSchoolName?: string | null;
}

export const STAFF_ROLES = [
  'super_admin',
  'school_coordinator',
  'student_guide',
  'resource_manager',
  'opportunity_coordinator',
  'viewer',
] as const;

async function resolveMainAdminFlag(email: string): Promise<{ isMain: boolean; slot: number | null }> {
  const norm = email.trim().toLowerCase();
  if (!norm) return { isMain: false, slot: null };
  const [row] = await db
    .select({ slotNumber: mainAdmins.slotNumber, email: mainAdmins.email })
    .from(mainAdmins)
    .where(eq(mainAdmins.email, norm))
    .limit(1);
  if (row) return { isMain: true, slot: row.slotNumber };
  if (norm === FOUNDER_EMAIL) {
    // Fallback only if slot 1 email has not been locked to a different email yet
    const [slot1] = await db
      .select({ email: mainAdmins.email, isLocked: mainAdmins.isLocked })
      .from(mainAdmins)
      .where(eq(mainAdmins.slotNumber, 1))
      .limit(1);
    if (!slot1 || !slot1.isLocked || !slot1.email) {
      return { isMain: true, slot: 1 };
    }
  }
  return { isMain: false, slot: null };
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Unauthorized: Please sign in to access this workspace.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Unauthorized: Missing authentication token.' });
    return;
  }

  // Option A: Email + Permanent Admin Access ID HMAC token
  if (token.startsWith('adm.')) {
    const decoded = verifyAdminToken(token);
    if (!decoded) {
      res.status(401).json({ error: 'Admin session expired. Please sign in again.' });
      return;
    }
    try {
      const profile = await getOrCreateProfile(
        `admin-id:${decoded.email.toLowerCase()}`,
        decoded.email,
        decoded.fullName
      );
      const mainInfo = await resolveMainAdminFlag(decoded.email);
      const effectiveRole =
        decoded.role === 'school_coordinator' ? 'school_coordinator' : 'super_admin';
      req.profile = { ...profile, role: effectiveRole };
      req.isMainAdmin = effectiveRole === 'super_admin' && mainInfo.isMain;
      req.mainAdminSlot = effectiveRole === 'super_admin' ? mainInfo.slot : null;
      req.assignedSchoolId =
        effectiveRole === 'school_coordinator' ? decoded.assignedSchoolId ?? null : null;
      req.assignedSchoolName =
        effectiveRole === 'school_coordinator' ? decoded.assignedSchoolName ?? null : null;
      next();
      return;
    } catch (err) {
      console.error('Admin token profile load failed:', err);
      res.status(401).json({ error: 'Unable to load admin profile.' });
      return;
    }
  }

  // Option B: Firebase Google Sign-In ID token
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.user = decoded;
    req.profile = await getOrCreateProfile(
      decoded.uid,
      decoded.email ?? '',
      decoded.name ?? '',
      decoded.picture ?? undefined
    );
    const mainInfo = await resolveMainAdminFlag(decoded.email ?? '');
    req.isMainAdmin = mainInfo.isMain;
    req.mainAdminSlot = mainInfo.slot;
    if (mainInfo.isMain) {
      req.profile = { ...req.profile, role: 'super_admin' };
    }
    next();
  } catch (error) {
    console.error('Auth verification failed:', error);
    res.status(401).json({ error: 'Unauthorized: Invalid or expired session.' });
  }
};

export const requireRoles = (allowedRoles: readonly string[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.profile) {
      res.status(401).json({ error: 'Unauthorized: Sign in required.' });
      return;
    }
    if (!allowedRoles.includes(req.profile.role)) {
      res.status(403).json({
        error: 'Access denied: Your account role does not have permission for this action.',
      });
      return;
    }
    next();
  };
};

// Strictly restricts managing the 5 Admins and locking the 2 Main Admin emails to the 2 Main Admins
export const requireMainAdmin = (req: AuthRequest, res: Response, next: NextFunction): void => {
  if (!req.profile || !req.isMainAdmin) {
    res.status(403).json({
      error: 'Only the 2 Main Admins can manage the 5 Admin accounts.',
    });
    return;
  }
  next();
};
