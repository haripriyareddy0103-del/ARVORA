import { useEffect, useState } from 'react';
import { ArrowRight, RefreshCw } from 'lucide-react';
import { ownerFetch } from '../lib/ownerApi.ts';
import type { OwnerOverviewData, OwnerPageKey } from '../types.ts';

interface OwnerOverviewPageProps {
  onNavigate: (page: OwnerPageKey) => void;
}

export function OwnerOverviewPage({ onNavigate }: OwnerOverviewPageProps) {
  const [data, setData] = useState<OwnerOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await ownerFetch<OwnerOverviewData>('/overview');
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load overview.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-sans text-2xl sm:text-3xl font-semibold tracking-tight text-[#0F2A21]">
            Overview
          </h1>
          <p className="text-sm text-[#52665D] mt-1">
            Live account totals, recent registrations, and incoming feedback from your ARVORA database.
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          disabled={loading}
          className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-[#CFDAD4] hover:border-[#0F2A21] text-xs font-medium text-[#0F2A21] rounded-lg whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {error && (
        <div className="p-4 rounded-lg bg-[#FEF2F2] border border-[#DC2626]/20 text-sm text-[#991B1B]">
          {error}
        </div>
      )}

      {data?.notice && (
        <div className="p-4 rounded-lg bg-[#F0F5F2] border border-[#CFDAD4] text-xs text-[#344B41]">
          {data.notice}
        </div>
      )}

      {/* Summary Metrics (single elevation, tabular figures) */}
      <section className="grid sm:grid-cols-3 gap-4">
        <div className="bg-white border border-[#DCE5E0] rounded-xl p-6">
          <div className="text-xs font-medium text-[#52665D]">Total Registered Users</div>
          {loading ? (
            <div className="h-9 w-20 bg-[#EEF3F0] rounded mt-2 animate-pulse" />
          ) : (
            <div className="font-mono text-3xl font-medium text-[#0F2A21] mt-2 tabular-nums">
              {data ? data.totalUsers.toLocaleString() : '—'}
            </div>
          )}
        </div>

        <div className="bg-white border border-[#DCE5E0] rounded-xl p-6">
          <div className="text-xs font-medium text-[#52665D]">Published Content</div>
          {loading ? (
            <div className="h-9 w-20 bg-[#EEF3F0] rounded mt-2 animate-pulse" />
          ) : (
            <div className="font-mono text-3xl font-medium text-[#0F2A21] mt-2 tabular-nums">
              {data?.publishedContentCount !== null && data?.publishedContentCount !== undefined
                ? data.publishedContentCount.toLocaleString()
                : '—'}
            </div>
          )}
        </div>

        <div className="bg-white border border-[#DCE5E0] rounded-xl p-6">
          <div className="text-xs font-medium text-[#52665D]">Unread Messages</div>
          {loading ? (
            <div className="h-9 w-20 bg-[#EEF3F0] rounded mt-2 animate-pulse" />
          ) : (
            <div className="font-mono text-3xl font-medium text-[#0F2A21] mt-2 tabular-nums">
              {data?.unreadMessagesCount !== null && data?.unreadMessagesCount !== undefined
                ? data.unreadMessagesCount.toLocaleString()
                : '—'}
            </div>
          )}
        </div>
      </section>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Recent Registrations */}
        <section className="lg:col-span-7 bg-white border border-[#DCE5E0] rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E5ECE8] flex items-center justify-between gap-4">
            <h2 className="font-sans text-sm font-semibold text-[#0F2A21]">
              Recent Registrations
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('users')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#1F513E] hover:underline cursor-pointer"
            >
              <span>Manage Users</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {loading ? (
            <div className="p-6 space-y-3 animate-pulse">
              {[1, 2, 3, 4].map((k) => (
                <div key={k} className="h-9 bg-[#EEF3F0] rounded" />
              ))}
            </div>
          ) : !data || data.recentRegistrations.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#52665D]">
              No registered users found yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E5ECE8] bg-[#F7F9F8] text-[11px] font-medium text-[#52665D]">
                    <th className="py-3 px-6">User</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-6 text-right">Joined</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDF2EF] text-xs">
                  {data.recentRegistrations.map((u) => (
                    <tr key={u.id} className="hover:bg-[#F7F9F8]">
                      <td className="py-3.5 px-6">
                        <div className="font-medium text-[#0F2A21]">{u.fullName}</div>
                        <div className="text-[#52665D]">{u.email}</div>
                      </td>
                      <td className="py-3.5 px-4 text-[#52665D] capitalize">{u.status}</td>
                      <td className="py-3.5 px-6 text-right font-mono text-[#52665D] tabular-nums">
                        {new Date(u.createdAt).toLocaleDateString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Recent Feedback */}
        <section className="lg:col-span-5 bg-white border border-[#DCE5E0] rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E5ECE8] flex items-center justify-between gap-4">
            <h2 className="font-sans text-sm font-semibold text-[#0F2A21]">
              Recent Feedback
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('messages')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#1F513E] hover:underline cursor-pointer"
            >
              <span>View Inbox</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {loading ? (
            <div className="p-6 space-y-3 animate-pulse">
              {[1, 2, 3].map((k) => (
                <div key={k} className="h-14 bg-[#EEF3F0] rounded" />
              ))}
            </div>
          ) : !data || data.recentFeedback.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#52665D]">
              No feedback or messages received yet.
            </div>
          ) : (
            <div className="divide-y divide-[#EDF2EF]">
              {data.recentFeedback.map((m) => (
                <div key={m.id} className="px-6 py-4 space-y-1">
                  <div className="flex items-center justify-between gap-3 text-xs">
                    <span className="font-medium text-[#0F2A21] truncate">
                      {m.senderName}
                    </span>
                    <span className="font-mono text-[11px] text-[#52665D] shrink-0 tabular-nums">
                      {new Date(m.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#52665D] capitalize">
                    {m.messageType} · {m.isRead ? 'Read' : 'Unread'}
                  </div>
                  <p className="text-xs text-[#344B41] line-clamp-2 leading-relaxed">
                    {m.message}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
