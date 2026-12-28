import { useEffect, useState } from 'react';
import { Search, X } from 'lucide-react';
import { ownerFetch } from '../lib/ownerApi.ts';
import type { OwnerUserItem } from '../types.ts';

interface OwnerUsersPageProps {
  currentOwnerId: string;
  onNotify: (msg: string) => void;
}

export function OwnerUsersPage({ currentOwnerId, onNotify }: OwnerUsersPageProps) {
  const [users, setUsers] = useState<OwnerUserItem[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'suspended'>('all');
  const [selected, setSelected] = useState<OwnerUserItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (statusFilter !== 'all') params.set('status', statusFilter);
      const res = await ownerFetch<{ users: OwnerUserItem[] }>(
        `/users?${params.toString()}`
      );
      setUsers(res.users);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load users.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(load, 200);
    return () => clearTimeout(timer);
  }, [search, statusFilter]);

  const handleToggleStatus = async (user: OwnerUserItem) => {
    const nextStatus = user.status === 'suspended' ? 'active' : 'suspended';
    setUpdatingId(user.id);
    try {
      const res = await ownerFetch<{ user: OwnerUserItem }>(
        `/users/${encodeURIComponent(user.id)}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status: nextStatus }),
        }
      );
      setUsers((prev) => prev.map((u) => (u.id === user.id ? res.user : u)));
      if (selected?.id === user.id) setSelected(res.user);
      onNotify(
        nextStatus === 'suspended'
          ? `Suspended ${user.email}.`
          : `Reactivated ${user.email}.`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not update user status.');
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-sans text-2xl sm:text-3xl font-semibold tracking-tight text-[#0F2A21]">
          User Management
        </h1>
        <p className="text-sm text-[#52665D] mt-1">
          Search registered accounts, inspect user details, and suspend or reactivate access.
        </p>
      </div>

      {/* Search & Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#6B8077] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name or email..."
            className="w-full pl-10 pr-4 py-2.5 bg-white border border-[#CFDAD4] rounded-lg text-sm text-[#0F2A21] placeholder:text-[#7E948A] focus:outline-none focus:border-[#0F2A21]"
          />
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-[#EBF1EE] rounded-lg self-start">
          {(['all', 'active', 'suspended'] as const).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setStatusFilter(key)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors cursor-pointer ${
                statusFilter === key
                  ? 'bg-white text-[#0F2A21] shadow-sm'
                  : 'text-[#52665D] hover:text-[#0F2A21]'
              }`}
            >
              {key}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-lg bg-[#FEF2F2] border border-[#DC2626]/20 text-sm text-[#991B1B]">
          {error}
        </div>
      )}

      <div className="bg-white border border-[#DCE5E0] rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3 animate-pulse">
            {[1, 2, 3, 4, 5].map((k) => (
              <div key={k} className="h-10 bg-[#EEF3F0] rounded" />
            ))}
          </div>
        ) : users.length === 0 ? (
          <div className="p-12 text-center text-sm text-[#52665D]">
            No matching users found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F7F9F8] border-b border-[#E5ECE8] text-[11px] font-medium text-[#52665D]">
                  <th className="py-3 px-6">Name & Email</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Joined</th>
                  <th className="py-3 px-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDF2EF] text-xs">
                {users.map((u) => {
                  const isSelf = u.id === currentOwnerId;
                  return (
                    <tr key={u.id} className="hover:bg-[#F7F9F8]">
                      <td className="py-3.5 px-6">
                        <div className="font-medium text-[#0F2A21]">{u.fullName}</div>
                        <div className="text-[#52665D]">{u.email}</div>
                      </td>
                      <td className="py-3.5 px-4 text-[#52665D] capitalize">{u.role}</td>
                      <td className="py-3.5 px-4">
                        <span
                          className={
                            u.status === 'suspended'
                              ? 'text-[#991B1B] font-medium'
                              : 'text-[#1F513E] font-medium'
                          }
                        >
                          {u.status === 'suspended' ? 'Suspended' : 'Active'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-[#52665D] tabular-nums">
                        {new Date(u.createdAt).toLocaleDateString()}
                      </td>
                      <td className="py-3.5 px-6 text-right space-x-4 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setSelected(u)}
                          className="font-medium text-[#0F2A21] hover:underline underline-offset-4 cursor-pointer"
                        >
                          Details
                        </button>
                        {!isSelf && (
                          <button
                            type="button"
                            disabled={updatingId === u.id}
                            onClick={() => handleToggleStatus(u)}
                            className={`font-medium hover:underline underline-offset-4 cursor-pointer disabled:opacity-50 ${
                              u.status === 'suspended' ? 'text-[#1F513E]' : 'text-[#991B1B]'
                            }`}
                          >
                            {u.status === 'suspended' ? 'Reactivate' : 'Suspend'}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* User Detail Modal / Drawer */}
      {selected && (
        <div className="fixed inset-0 z-50 bg-black/35 flex justify-end">
          <div className="bg-white w-full max-w-md h-full border-l border-[#DCE5E0] p-6 sm:p-8 flex flex-col justify-between overflow-y-auto">
            <div className="space-y-6">
              <div className="flex items-start justify-between gap-4 border-b border-[#E5ECE8] pb-4">
                <div>
                  <h2 className="font-sans text-xl font-semibold text-[#0F2A21]">
                    {selected.fullName}
                  </h2>
                  <p className="text-xs text-[#52665D] mt-0.5">{selected.email}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="p-1.5 text-[#52665D] hover:text-[#0F2A21] cursor-pointer"
                  aria-label="Close"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <dl className="divide-y divide-[#EDF2EF] text-sm">
                <div className="py-3 flex justify-between gap-4">
                  <dt className="text-[#52665D]">Account ID</dt>
                  <dd className="font-mono text-xs text-[#0F2A21] truncate max-w-[200px]">
                    {selected.id}
                  </dd>
                </div>
                <div className="py-3 flex justify-between gap-4">
                  <dt className="text-[#52665D]">Role</dt>
                  <dd className="text-[#0F2A21] capitalize">{selected.role}</dd>
                </div>
                <div className="py-3 flex justify-between gap-4">
                  <dt className="text-[#52665D]">Status</dt>
                  <dd className="text-[#0F2A21] capitalize">{selected.status}</dd>
                </div>
                <div className="py-3 flex justify-between gap-4">
                  <dt className="text-[#52665D]">Registered</dt>
                  <dd className="font-mono text-xs text-[#0F2A21] tabular-nums">
                    {new Date(selected.createdAt).toLocaleString()}
                  </dd>
                </div>
              </dl>
            </div>

            {selected.id !== currentOwnerId && (
              <div className="pt-6 border-t border-[#E5ECE8]">
                <button
                  type="button"
                  disabled={updatingId === selected.id}
                  onClick={() => handleToggleStatus(selected)}
                  className={`w-full py-2.5 px-4 rounded-lg text-sm font-medium transition-colors cursor-pointer disabled:opacity-50 ${
                    selected.status === 'suspended'
                      ? 'bg-[#0F2A21] hover:bg-[#174032] text-white'
                      : 'bg-white border border-[#DC2626]/40 text-[#991B1B] hover:bg-[#FEF2F2]'
                  }`}
                >
                  {updatingId === selected.id
                    ? 'Updating...'
                    : selected.status === 'suspended'
                      ? 'Reactivate Account'
                      : 'Suspend Account'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
