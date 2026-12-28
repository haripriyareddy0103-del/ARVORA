import { useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  auth,
  authFetch,
  getAdminSessionToken,
  logOut,
  setAdminSessionToken,
  signInWithGoogle,
} from './lib/firebase.ts';
import type { ProfileDTO } from './types.ts';
import { WelcomeHub, type StudentSessionData } from './components/WelcomeHub.tsx';
import { StudentPortal } from './components/StudentPortal.tsx';
import { PublicStudentRegister } from './components/PublicStudentRegister.tsx';
import { AdminShell } from './components/AdminShell.tsx';
import { OwnerPortalApp } from './owner/OwnerPortalApp.tsx';

type AppMode = 'owner' | 'welcome' | 'student' | 'register' | 'admin';

function parseLocationPath(pathname: string): {
  mode: AppMode;
  schoolSlug?: string;
} {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean.startsWith('/register/')) {
    const slug = decodeURIComponent(clean.slice('/register/'.length));
    if (slug) return { mode: 'register', schoolSlug: slug };
  }
  if (clean === '/admin' || clean.startsWith('/admin/')) {
    return { mode: 'admin' };
  }
  if (clean === '/owner' || clean.startsWith('/owner/')) {
    return { mode: 'owner' };
  }
  return { mode: 'welcome' };
}

export default function App() {
  const initial = parseLocationPath(window.location.pathname);
  const [mode, setMode] = useState<AppMode>(initial.mode);
  const [schoolSlug, setSchoolSlug] = useState<string>(initial.schoolSlug || '');

  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');
  const [profile, setProfile] = useState<ProfileDTO | null>(null);
  const [studentSession, setStudentSession] = useState<StudentSessionData | null>(null);

  const pushPath = (path: string) => {
    if (window.location.pathname !== path) {
      window.history.pushState({}, '', path);
    }
  };

  useEffect(() => {
    const onPop = () => {
      const parsed = parseLocationPath(window.location.pathname);
      setMode(parsed.mode);
      if (parsed.schoolSlug) setSchoolSlug(parsed.schoolSlug);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (getAdminSessionToken()) {
        setAuthReady(true);
        return;
      }
      if (!user) {
        setProfile(null);
        setAuthReady(true);
        return;
      }
      try {
        const res = await authFetch('/api/auth/me');
        if (res.ok) {
          const data = await res.json();
          setProfile(data.profile);
        } else {
          setProfile(null);
        }
      } catch {
        setProfile(null);
      } finally {
        setAuthReady(true);
      }
    });
    return () => unsub();
  }, []);

  const handleAdminSignIn = async () => {
    setAuthLoading(true);
    setAuthError('');
    try {
      setAdminSessionToken(null);
      await signInWithGoogle();
      const res = await authFetch('/api/auth/me');
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not verify your account.');
      if (!['super_admin', 'school_coordinator'].includes(data.profile?.role)) {
        await logOut();
        setProfile(null);
        throw new Error(
          'Only authorized Main Admins, Central Admins, or School Admins can sign in here.'
        );
      }
      setProfile(data.profile);
      setStudentSession(null);
      setMode('admin');
      pushPath('/admin');
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Admin sign-in could not be completed.'
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handleAdminIdSignIn = async (email: string, accessId: string) => {
    setAuthLoading(true);
    setAuthError('');
    try {
      const res = await fetch('/api/auth/admin-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, accessId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Invalid email or Admin Access ID.');
      setAdminSessionToken(data.adminToken);
      setProfile(data.profile);
      setStudentSession(null);
      setMode('admin');
      pushPath('/admin');
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Admin sign-in could not be completed.'
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handleAdminSignOut = async () => {
    await logOut();
    setProfile(null);
    setMode('welcome');
    pushPath('/platform');
  };

  const handleStudentAuthenticated = (session: StudentSessionData) => {
    setStudentSession(session);
    setMode('student');
    pushPath('/student');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleStudentSignOut = () => {
    setStudentSession(null);
    setMode('welcome');
    pushPath('/platform');
  };

  const openRegister = (slug: string) => {
    setSchoolSlug(slug);
    setMode('register');
    pushPath(`/register/${encodeURIComponent(slug)}`);
  };

  if (mode === 'owner') {
    return (
      <OwnerPortalApp
        onOpenExistingSite={() => {
          setMode('welcome');
          pushPath('/platform');
        }}
      />
    );
  }

  if (mode === 'register' && schoolSlug) {
    return (
      <PublicStudentRegister
        schoolSlug={schoolSlug}
        onNavigateHome={() => {
          setMode('welcome');
          pushPath('/platform');
        }}
      />
    );
  }

  if (mode === 'student' && studentSession) {
    return (
      <StudentPortal
        session={studentSession}
        onSessionUpdate={setStudentSession}
        onSignOut={handleStudentSignOut}
      />
    );
  }

  if (mode === 'admin') {
    if (!authReady) {
      return (
        <div className="min-h-screen bg-[#F6FAF7] flex items-center justify-center text-sm text-[#4B6E5C]">
          Loading ARVORA.20...
        </div>
      );
    }
    if (profile && ['super_admin', 'school_coordinator'].includes(profile.role)) {
      return (
        <AdminShell
          profile={profile}
          onSignOut={handleAdminSignOut}
          onVisitPublicSite={() => {
            setMode('welcome');
            pushPath('/');
          }}
          onOpenPublicRegister={openRegister}
        />
      );
    }
  }

  return (
    <WelcomeHub
      onAdminGoogleSignIn={handleAdminSignIn}
      onAdminIdSignIn={handleAdminIdSignIn}
      adminAuthLoading={authLoading}
      adminAuthError={authError}
      onStudentAuthenticated={handleStudentAuthenticated}
      hasAdminProfile={Boolean(profile && ['super_admin', 'school_coordinator'].includes(profile.role))}
      onEnterAdmin={() => {
        setMode('admin');
        pushPath('/admin');
      }}
      onOpenOwnerPortal={() => {
        setMode('owner');
        pushPath('/owner');
      }}
    />
  );
}
