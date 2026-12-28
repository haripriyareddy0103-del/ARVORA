import { useEffect, useState, type FormEvent } from 'react';
import { Lock, Plus, Trash2 } from 'lucide-react';
import { ownerFetch } from '../lib/ownerApi.ts';
import type { OwnerSiteSettings } from '../types.ts';

interface OwnerSettingsPageProps {
  onNotify: (msg: string) => void;
}

interface OwnerSlot {
  slotNumber: number;
  fullName: string;
  email: string;
  accessId: string;
  isLocked: boolean;
  updatedAt: string;
}

const DEFAULT_SETTINGS: OwnerSiteSettings = {
  siteName: 'ARVORA',
  tagline: '',
  supportEmail: '',
  publicSiteUrl: '',
  footerText: '',
  contactFormEnabled: true,
  maintenanceMode: false,
};

export function OwnerSettingsPage({ onNotify }: OwnerSettingsPageProps) {
  const [form, setForm] = useState<OwnerSiteSettings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notInitialized, setNotInitialized] = useState(false);

  // 3 Authorized Owners State
  const [owners, setOwners] = useState<OwnerSlot[]>([]);
  const [maxOwners, setMaxOwners] = useState(3);
  const [newOwnerName, setNewOwnerName] = useState('');
  const [newOwnerEmail, setNewOwnerEmail] = useState('');
  const [ownerBusy, setOwnerBusy] = useState(false);
  const [ownerError, setOwnerError] = useState('');

  const loadOwners = async () => {
    try {
      const res = await ownerFetch<{ maxOwners: number; owners: OwnerSlot[] }>('/owners');
      setOwners(res.owners || []);
      setMaxOwners(res.maxOwners || 3);
    } catch {
      // Keep quiet if unavailable
    }
  };

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const res = await ownerFetch<{ settings: OwnerSiteSettings | null }>('/settings');
        if (!active) return;
        if (res.settings) {
          setForm(res.settings);
          setNotInitialized(false);
        } else {
          setNotInitialized(true);
        }
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load settings.');
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    loadOwners();
    return () => {
      active = false;
    };
  }, []);

  const handleAddOwner = async (e: FormEvent) => {
    e.preventDefault();
    setOwnerError('');
    setOwnerBusy(true);
    try {
      const res = await ownerFetch<{ owner: OwnerSlot }>('/owners', {
        method: 'POST',
        body: JSON.stringify({ fullName: newOwnerName, email: newOwnerEmail }),
      });
      setOwners((prev) => [...prev, res.owner].sort((a, b) => a.slotNumber - b.slotNumber));
      setNewOwnerName('');
      setNewOwnerEmail('');
      onNotify(`Added Owner Slot ${res.owner.slotNumber}. Copy their Access ID shown below.`);
    } catch (err) {
      setOwnerError(err instanceof Error ? err.message : 'Could not add owner.');
    } finally {
      setOwnerBusy(false);
    }
  };

  const handleRemoveOwner = async (slotNumber: number) => {
    setOwnerError('');
    setOwnerBusy(true);
    try {
      await ownerFetch<{ ok: boolean }>(`/owners/${slotNumber}`, { method: 'DELETE' });
      setOwners((prev) => prev.filter((o) => o.slotNumber !== slotNumber));
      onNotify(`Removed Owner Slot ${slotNumber}.`);
    } catch (err) {
      setOwnerError(err instanceof Error ? err.message : 'Unable to remove owner.');
    } finally {
      setOwnerBusy(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const res = await ownerFetch<{ settings: OwnerSiteSettings }>('/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          siteName: form.siteName.trim(),
          tagline: form.tagline.trim(),
          supportEmail: form.supportEmail.trim(),
          publicSiteUrl: form.publicSiteUrl.trim(),
          footerText: form.footerText.trim(),
          contactFormEnabled: form.contactFormEnabled,
          maintenanceMode: form.maintenanceMode,
        }),
      });
      setForm(res.settings);
      setNotInitialized(false);
      onNotify('Website settings saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-8 max-w-3xl">
      <div>
        <h1 className="font-sans text-2xl sm:text-3xl font-semibold tracking-tight text-[#0F2A21]">
          Settings
        </h1>
        <p className="text-sm text-[#52665D] mt-1">
          Manage your 3 authorized owner accounts and basic ARVORA website configuration.
        </p>
      </div>

      {/* Authorized Owners (Max 3) */}
      <section className="bg-white border border-[#DCE5E0] rounded-xl p-6 sm:p-8 space-y-5">
        <div className="flex items-start justify-between gap-4 border-b border-[#E5ECE8] pb-4">
          <div>
            <h2 className="font-sans text-lg font-semibold text-[#0F2A21]">
              Authorized Owners ({owners.length} / {maxOwners})
            </h2>
            <p className="text-xs text-[#52665D] mt-0.5">
              Strictly limited to {maxOwners} members. Slots 1 and 2 use your saved Main Admin emails &amp; Access IDs.
            </p>
          </div>
          <Lock className="w-4 h-4 text-[#1F513E] shrink-0 mt-1" />
        </div>

        <div className="divide-y divide-[#EDF2EF]">
          {owners.map((o) => (
            <div
              key={o.slotNumber}
              className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
            >
              <div>
                <div className="font-medium text-[#0F2A21]">
                  Owner {o.slotNumber} · {o.fullName}
                </div>
                <div className="text-[#52665D]">{o.email}</div>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-mono text-[11px] px-2.5 py-1 bg-[#F0F5F2] border border-[#DCE5E0] rounded text-[#0F2A21] select-all">
                  {o.accessId}
                </span>
                {o.slotNumber > 2 ? (
                  <button
                    type="button"
                    disabled={ownerBusy}
                    onClick={() => handleRemoveOwner(o.slotNumber)}
                    className="inline-flex items-center gap-1 text-[#991B1B] hover:underline cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Remove</span>
                  </button>
                ) : (
                  <span className="text-[11px] text-[#52665D]">Primary</span>
                )}
              </div>
            </div>
          ))}
        </div>

        {owners.length < maxOwners && (
          <form onSubmit={handleAddOwner} className="pt-4 border-t border-[#E5ECE8] space-y-3">
            <div className="text-xs font-medium text-[#0F2A21]">Add 3rd Owner Slot</div>
            <div className="grid sm:grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={newOwnerName}
                onChange={(e) => setNewOwnerName(e.target.value)}
                placeholder="Full name"
                className="px-3.5 py-2 bg-white border border-[#CFDAD4] rounded-lg text-sm text-[#0F2A21] focus:outline-none focus:border-[#0F2A21]"
              />
              <input
                type="email"
                required
                value={newOwnerEmail}
                onChange={(e) => setNewOwnerEmail(e.target.value)}
                placeholder="owner3@organization.org"
                className="px-3.5 py-2 bg-white border border-[#CFDAD4] rounded-lg text-sm text-[#0F2A21] focus:outline-none focus:border-[#0F2A21]"
              />
            </div>
            {ownerError && (
              <div className="text-xs text-[#991B1B]">{ownerError}</div>
            )}
            <button
              type="submit"
              disabled={ownerBusy}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0F2A21] hover:bg-[#174032] disabled:opacity-60 text-white text-xs font-medium rounded-lg cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{ownerBusy ? 'Adding...' : 'Add Owner & Generate ID'}</span>
            </button>
          </form>
        )}
      </section>

      {notInitialized && !loading && (
        <div className="p-4 rounded-lg bg-[#F0F5F2] border border-[#CFDAD4] text-xs text-[#344B41]">
          No website settings row exists yet in Supabase. Saving this form will create it.
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="p-4 rounded-lg bg-[#FEF2F2] border border-[#DC2626]/20 text-sm text-[#991B1B]"
        >
          {error}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="bg-white border border-[#DCE5E0] rounded-xl p-6 sm:p-8 space-y-6"
      >
        <h2 className="font-sans text-lg font-semibold text-[#0F2A21] border-b border-[#E5ECE8] pb-3">
          Website Settings
        </h2>

        {loading ? (
          <div className="space-y-4 animate-pulse">
            {[1, 2, 3, 4].map((k) => (
              <div key={k} className="h-11 bg-[#EEF3F0] rounded" />
            ))}
          </div>
        ) : (
          <>
            <div className="grid sm:grid-cols-2 gap-5">
              <div>
                <label
                  htmlFor="setting-site-name"
                  className="block text-xs font-medium text-[#0F2A21] mb-1.5"
                >
                  Site Name
                </label>
                <input
                  id="setting-site-name"
                  type="text"
                  required
                  maxLength={100}
                  value={form.siteName}
                  onChange={(e) => setForm((f) => ({ ...f, siteName: e.target.value }))}
                  className="w-full px-3.5 py-2.5 bg-white border border-[#CFDAD4] rounded-lg text-sm text-[#0F2A21] focus:outline-none focus:border-[#0F2A21]"
                />
              </div>

              <div>
                <label
                  htmlFor="setting-support-email"
                  className="block text-xs font-medium text-[#0F2A21] mb-1.5"
                >
                  Support Email
                </label>
                <input
                  id="setting-support-email"
                  type="email"
                  value={form.supportEmail}
                  onChange={(e) => setForm((f) => ({ ...f, supportEmail: e.target.value }))}
                  placeholder="support@arvora.org"
                  className="w-full px-3.5 py-2.5 bg-white border border-[#CFDAD4] rounded-lg text-sm text-[#0F2A21] placeholder:text-[#7E948A] focus:outline-none focus:border-[#0F2A21]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="setting-tagline"
                className="block text-xs font-medium text-[#0F2A21] mb-1.5"
              >
                Tagline
              </label>
              <input
                id="setting-tagline"
                type="text"
                maxLength={240}
                value={form.tagline}
                onChange={(e) => setForm((f) => ({ ...f, tagline: e.target.value }))}
                placeholder="Organization tagline"
                className="w-full px-3.5 py-2.5 bg-white border border-[#CFDAD4] rounded-lg text-sm text-[#0F2A21] placeholder:text-[#7E948A] focus:outline-none focus:border-[#0F2A21]"
              />
            </div>

            <div>
              <label
                htmlFor="setting-public-url"
                className="block text-xs font-medium text-[#0F2A21] mb-1.5"
              >
                Public Website URL
              </label>
              <input
                id="setting-public-url"
                type="url"
                value={form.publicSiteUrl}
                onChange={(e) => setForm((f) => ({ ...f, publicSiteUrl: e.target.value }))}
                placeholder="https://arvora.org"
                className="w-full px-3.5 py-2.5 bg-white border border-[#CFDAD4] rounded-lg text-sm text-[#0F2A21] placeholder:text-[#7E948A] focus:outline-none focus:border-[#0F2A21]"
              />
            </div>

            <div>
              <label
                htmlFor="setting-footer"
                className="block text-xs font-medium text-[#0F2A21] mb-1.5"
              >
                Footer Text
              </label>
              <input
                id="setting-footer"
                type="text"
                maxLength={240}
                value={form.footerText}
                onChange={(e) => setForm((f) => ({ ...f, footerText: e.target.value }))}
                placeholder="Copyright notice or short line"
                className="w-full px-3.5 py-2.5 bg-white border border-[#CFDAD4] rounded-lg text-sm text-[#0F2A21] placeholder:text-[#7E948A] focus:outline-none focus:border-[#0F2A21]"
              />
            </div>

            <div className="pt-4 border-t border-[#E5ECE8] space-y-3">
              <label className="flex items-start gap-3 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={form.contactFormEnabled}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, contactFormEnabled: e.target.checked }))
                  }
                  className="mt-0.5 w-4 h-4 accent-[#0F2A21] rounded"
                />
                <span>
                  <span className="block text-sm font-medium text-[#0F2A21]">
                    Enable contact form submissions
                  </span>
                  <span className="block text-xs text-[#52665D]">
                    Allow visitors on the public website to submit messages and feedback.
                  </span>
                </span>
              </label>

              <label className="flex items-start gap-3 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={form.maintenanceMode}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, maintenanceMode: e.target.checked }))
                  }
                  className="mt-0.5 w-4 h-4 accent-[#0F2A21] rounded"
                />
                <span>
                  <span className="block text-sm font-medium text-[#0F2A21]">
                    Maintenance mode
                  </span>
                  <span className="block text-xs text-[#52665D]">
                    Flag the public website as temporarily paused for scheduled updates.
                  </span>
                </span>
              </label>
            </div>

            <div className="pt-4 border-t border-[#E5ECE8] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-[#6B8077] font-mono tabular-nums">
                {form.updatedAt
                  ? `Last saved: ${new Date(form.updatedAt).toLocaleString()}`
                  : 'Not saved yet'}
              </div>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 bg-[#0F2A21] hover:bg-[#174032] disabled:opacity-60 text-white text-xs font-medium rounded-lg cursor-pointer whitespace-nowrap"
              >
                {saving ? 'Saving...' : 'Save Settings'}
              </button>
            </div>
          </>
        )}
      </form>
    </div>
  );
}
