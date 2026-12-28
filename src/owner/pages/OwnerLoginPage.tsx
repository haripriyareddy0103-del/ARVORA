import { useState, type FormEvent } from 'react';
import { ArrowLeft, Lock } from 'lucide-react';
import { getSupabaseBrowserClient, isSupabaseClientConfigured } from '../lib/supabaseClient.ts';
import { setOwnerSessionToken } from '../lib/ownerApi.ts';

interface OwnerLoginPageProps {
  serverConfigured: boolean | null;
  clientConfigured: boolean;
  schemaReady: boolean | null;
  authError: string;
  onAuthenticated: () => Promise<void>;
  onOpenExistingSite: () => void;
}

export function OwnerLoginPage({
  clientConfigured,
  authError,
  onAuthenticated,
  onOpenExistingSite,
}: OwnerLoginPageProps) {
  const [mode, setMode] = useState<'id' | 'supabase'>('id');
  const [email, setEmail] = useState('');
  const [accessId, setAccessId] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState('');

  const clientReady = clientConfigured || isSupabaseClientConfigured();

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLocalError('');
    setSubmitting(true);

    try {
      if (mode === 'id') {
        const res = await fetch('/api/owner/main-admin-login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: email.trim().toLowerCase(),
            accessId: accessId.trim(),
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || 'Invalid owner email or Access ID.');
        }
        setOwnerSessionToken(data.ownerToken);
        await onAuthenticated();
        return;
      }

      const supabase = getSupabaseBrowserClient();
      if (!supabase) {
        throw new Error(
          'Supabase is not connected yet. Use Owner Email & Access ID instead.'
        );
      }
      setOwnerSessionToken(null);
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });
      if (error) {
        throw new Error(error.message || 'Invalid email or password.');
      }
      await onAuthenticated();
    } catch (err) {
      setLocalError(
        err instanceof Error ? err.message : 'Sign-in could not be completed.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const displayError = localError || authError;

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#0F2A21] grid lg:grid-cols-12">
      {/* Left Dark Green Brand Column */}
      <aside className="lg:col-span-5 bg-[#0F2A21] text-white p-8 sm:p-12 flex flex-col justify-between">
        <div>
          <div className="text-sm font-semibold tracking-[0.18em] uppercase text-white">
            ARVORA
          </div>
          <div className="mt-1 text-xs text-[#A3BDB2]">
            Owner Administration Portal · 3 Owners Max
          </div>
        </div>

        <div className="my-12 lg:my-0 space-y-5 max-w-md">
          <h1 className="font-sans text-3xl sm:text-4xl font-semibold tracking-tight leading-tight text-white">
            Private governance for the ARVORA platform.
          </h1>
          <p className="text-sm text-[#C4D6CE] leading-relaxed">
            Restricted strictly to up to 3 authorized owners. Manage registered users, publish website content, review feedback submissions, and configure platform settings.
          </p>
        </div>

        <div className="pt-8 border-t border-white/15 flex items-center justify-between gap-4 text-xs text-[#A3BDB2]">
          <span>Server-verified owner access only</span>
          <button
            type="button"
            onClick={onOpenExistingSite}
            className="inline-flex items-center gap-1.5 text-white hover:underline underline-offset-4 cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Student Site</span>
          </button>
        </div>
      </aside>

      {/* Right Crisp White Authentication Surface */}
      <main className="lg:col-span-7 bg-[#F7F9F8] flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md bg-white border border-[#DCE5E0] rounded-xl p-8 sm:p-10 space-y-6">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-medium text-[#1F513E]">
              <Lock className="w-3.5 h-3.5" />
              <span>Authorized Owner Sign In (3 Members)</span>
            </div>
            <h2 className="font-sans text-2xl font-semibold tracking-tight text-[#0F2A21]">
              Sign in to Owner Portal
            </h2>
            <p className="text-xs text-[#52665D]">
              Sign in using your Main Admin email &amp; Access ID, or your Supabase owner account.
            </p>
          </div>

          <div className="inline-flex w-full p-1 bg-[#EBF1EE] rounded-lg">
            <button
              type="button"
              onClick={() => {
                setMode('id');
                setLocalError('');
              }}
              className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                mode === 'id'
                  ? 'bg-white text-[#0F2A21] shadow-sm'
                  : 'text-[#52665D] hover:text-[#0F2A21]'
              }`}
            >
              Owner Email &amp; ID
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('supabase');
                setLocalError('');
              }}
              className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                mode === 'supabase'
                  ? 'bg-white text-[#0F2A21] shadow-sm'
                  : 'text-[#52665D] hover:text-[#0F2A21]'
              }`}
            >
              Supabase Password
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="owner-email"
                className="block text-xs font-medium text-[#0F2A21] mb-1.5"
              >
                Owner Email
              </label>
              <input
                id="owner-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="owner@organization.org"
                disabled={submitting || (mode === 'supabase' && !clientReady)}
                className="w-full px-3.5 py-2.5 bg-[#FFFFFF] border border-[#CFDAD4] rounded-lg text-sm text-[#0F2A21] placeholder:text-[#7E948A] focus:outline-none focus:border-[#0F2A21] disabled:bg-[#F3F6F4]"
              />
            </div>

            {mode === 'id' ? (
              <div>
                <label
                  htmlFor="owner-access-id"
                  className="block text-xs font-medium text-[#0F2A21] mb-1.5"
                >
                  Access ID
                </label>
                <input
                  id="owner-access-id"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={accessId}
                  onChange={(e) => setAccessId(e.target.value)}
                  placeholder="Enter your permanent Access ID"
                  disabled={submitting}
                  className="w-full px-3.5 py-2.5 bg-[#FFFFFF] border border-[#CFDAD4] rounded-lg text-sm font-mono text-[#0F2A21] placeholder:text-[#7E948A] focus:outline-none focus:border-[#0F2A21]"
                />
              </div>
            ) : (
              <div>
                <label
                  htmlFor="owner-password"
                  className="block text-xs font-medium text-[#0F2A21] mb-1.5"
                >
                  Password
                </label>
                <input
                  id="owner-password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your Supabase password"
                  disabled={!clientReady || submitting}
                  className="w-full px-3.5 py-2.5 bg-[#FFFFFF] border border-[#CFDAD4] rounded-lg text-sm text-[#0F2A21] placeholder:text-[#7E948A] focus:outline-none focus:border-[#0F2A21] disabled:bg-[#F3F6F4]"
                />
              </div>
            )}

            {displayError && (
              <div
                role="alert"
                className="p-3 rounded-lg bg-[#FEF2F2] border border-[#DC2626]/20 text-xs text-[#991B1B]"
              >
                {displayError}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || (mode === 'supabase' && !clientReady)}
              className="w-full py-2.5 px-4 bg-[#0F2A21] hover:bg-[#174032] disabled:bg-[#9FB0A8] disabled:cursor-not-allowed text-white text-sm font-medium rounded-lg transition-colors cursor-pointer"
            >
              {submitting ? 'Verifying owner access...' : 'Sign In'}
            </button>
          </form>

          <p className="text-[11px] text-[#52665D] leading-relaxed">
            Temporary access accepts your 2 saved Main Admin emails and Access IDs right now (plus a 3rd owner slot inside Settings). Switch to Supabase Password anytime once your Supabase owner account is set up.
          </p>
        </div>
      </main>
    </div>
  );
}
