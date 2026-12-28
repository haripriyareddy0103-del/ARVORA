import { useCallback, useEffect, useState } from 'react';
import {
  configureSupabaseBrowserClient,
  getSupabaseBrowserClient,
  isSupabaseClientConfigured,
} from './lib/supabaseClient.ts';
import {
  getOwnerSessionToken,
  ownerFetch,
  setOwnerSessionToken,
} from './lib/ownerApi.ts';
import type { OwnerPageKey, OwnerProfile } from './types.ts';
import { OwnerLoginPage } from './pages/OwnerLoginPage.tsx';
import { OwnerSidebarShell } from './components/OwnerSidebarShell.tsx';
import { OwnerOverviewPage } from './pages/OwnerOverviewPage.tsx';
import { OwnerUsersPage } from './pages/OwnerUsersPage.tsx';
import { OwnerContentPage } from './pages/OwnerContentPage.tsx';
import { OwnerMessagesPage } from './pages/OwnerMessagesPage.tsx';
import { OwnerSettingsPage } from './pages/OwnerSettingsPage.tsx';

interface OwnerPortalAppProps {
  onOpenExistingSite: () => void;
}

export function OwnerPortalApp({ onOpenExistingSite }: OwnerPortalAppProps) {
  const [serverConfigured, setServerConfigured] = useState<boolean | null>(null);
  const [clientConfigured, setClientConfigured] = useState<boolean>(
    isSupabaseClientConfigured()
  );
  const [schemaReady, setSchemaReady] = useState<boolean | null>(null);
  const [checkingSession, setCheckingSession] = useState<boolean>(true);
  const [owner, setOwner] = useState<OwnerProfile | null>(null);
  const [authError, setAuthError] = useState('');
  const [activePage, setActivePage] = useState<OwnerPageKey>('overview');
  const [toast, setToast] = useState('');

  useEffect(() => {
    const prevTitle = document.title;
    document.title = 'ARVORA — Owner Portal';
    return () => {
      document.title = prevTitle;
    };
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  const verifyOwnerSession = useCallback(async () => {
    const ownerToken = getOwnerSessionToken();
    const supabase = getSupabaseBrowserClient();

    let hasSession = Boolean(ownerToken);
    if (!hasSession && supabase) {
      const { data: sessionData } = await supabase.auth.getSession();
      hasSession = Boolean(sessionData.session);
    }

    if (!hasSession) {
      setOwner(null);
      setCheckingSession(false);
      return;
    }

    setCheckingSession(true);
    setAuthError('');
    try {
      // Strictly verify owner role on the server — never trust client-side role checks
      const res = await ownerFetch<{ owner: OwnerProfile }>('/session');
      setOwner(res.owner);
    } catch (err) {
      setOwnerSessionToken(null);
      if (supabase) await supabase.auth.signOut().catch(() => {});
      setOwner(null);
      setAuthError(
        err instanceof Error
          ? err.message
          : 'This account is not authorized to access the ARVORA Owner Portal.'
      );
    } finally {
      setCheckingSession(false);
    }
  }, []);

  // Load non-sensitive server runtime status & public Supabase client config, then verify session
  useEffect(() => {
    let active = true;
    let authUnsub: (() => void) | null = null;

    fetch('/api/owner/status')
      .then((r) => r.json())
      .then(async (data) => {
        if (!active) return;
        setServerConfigured(Boolean(data?.configured));
        setSchemaReady(typeof data?.schemaReady === 'boolean' ? data.schemaReady : null);

        const ready = configureSupabaseBrowserClient(
          data?.publicConfig?.url,
          data?.publicConfig?.anonKey
        );
        setClientConfigured(ready);

        const supabase = getSupabaseBrowserClient();
        if (supabase) {
          const {
            data: { subscription },
          } = supabase.auth.onAuthStateChange((event) => {
            if (event === 'SIGNED_OUT') {
              setOwner(null);
            } else if (event === 'TOKEN_REFRESHED') {
              verifyOwnerSession();
            }
          });
          authUnsub = () => subscription.unsubscribe();
        }

        await verifyOwnerSession();
      })
      .catch(async () => {
        if (!active) return;
        setServerConfigured(false);
        await verifyOwnerSession();
      });

    return () => {
      active = false;
      if (authUnsub) authUnsub();
    };
  }, [verifyOwnerSession]);

  const handleSignOut = async () => {
    setOwnerSessionToken(null);
    const supabase = getSupabaseBrowserClient();
    if (supabase) {
      await supabase.auth.signOut().catch(() => {});
    }
    setOwner(null);
    setActivePage('overview');
    setAuthError('');
  };

  if (checkingSession) {
    return (
      <div className="min-h-screen bg-[#F7F9F8] flex items-center justify-center text-sm text-[#52665D]">
        Verifying owner session...
      </div>
    );
  }

  if (!owner) {
    return (
      <OwnerLoginPage
        serverConfigured={serverConfigured}
        clientConfigured={clientConfigured}
        schemaReady={schemaReady}
        authError={authError}
        onAuthenticated={verifyOwnerSession}
        onOpenExistingSite={onOpenExistingSite}
      />
    );
  }

  return (
    <>
      <OwnerSidebarShell
        owner={owner}
        activePage={activePage}
        onNavigate={setActivePage}
        onSignOut={handleSignOut}
        onOpenExistingSite={onOpenExistingSite}
      >
        {activePage === 'overview' && <OwnerOverviewPage onNavigate={setActivePage} />}
        {activePage === 'users' && (
          <OwnerUsersPage currentOwnerId={owner.id} onNotify={showToast} />
        )}
        {activePage === 'content' && <OwnerContentPage onNotify={showToast} />}
        {activePage === 'messages' && <OwnerMessagesPage onNotify={showToast} />}
        {activePage === 'settings' && <OwnerSettingsPage onNotify={showToast} />}
      </OwnerSidebarShell>

      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 px-4 py-2.5 bg-[#0F2A21] text-white text-xs font-medium rounded-lg shadow-lg"
        >
          {toast}
        </div>
      )}
    </>
  );
}
