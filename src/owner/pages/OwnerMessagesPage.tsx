import { useEffect, useState } from 'react';
import { Check, Mail, RefreshCw } from 'lucide-react';
import { ownerFetch } from '../lib/ownerApi.ts';
import type { OwnerMessageItem } from '../types.ts';

interface OwnerMessagesPageProps {
  onNotify: (msg: string) => void;
}

export function OwnerMessagesPage({ onNotify }: OwnerMessagesPageProps) {
  const [messages, setMessages] = useState<OwnerMessageItem[]>([]);
  const [typeFilter, setTypeFilter] = useState<'all' | 'feedback' | 'contact'>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [markingId, setMarkingId] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const query = typeFilter === 'all' ? '' : `?type=${encodeURIComponent(typeFilter)}`;
      const res = await ownerFetch<{ messages: OwnerMessageItem[] }>(`/messages${query}`);
      setMessages(res.messages);
      setSelectedId((prev) =>
        prev && res.messages.some((m) => m.id === prev) ? prev : res.messages[0]?.id ?? null
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load messages.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [typeFilter]);

  const selected = messages.find((m) => m.id === selectedId) ?? null;

  const handleMarkRead = async (msg: OwnerMessageItem) => {
    if (msg.isRead) return;
    setMarkingId(msg.id);
    try {
      await ownerFetch<{ ok: boolean }>(`/messages/${encodeURIComponent(msg.id)}/read`, {
        method: 'PATCH',
      });
      setMessages((prev) => prev.map((m) => (m.id === msg.id ? { ...m, isRead: true } : m)));
      onNotify('Marked message as read.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not update message.');
    } finally {
      setMarkingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-sans text-2xl sm:text-3xl font-semibold tracking-tight text-[#0F2A21]">
            Messages
          </h1>
          <p className="text-sm text-[#52665D] mt-1">
            Review user feedback and contact submissions sent through ARVORA.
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

      {/* Type Filter */}
      <div className="inline-flex items-center gap-1 p-1 bg-[#EBF1EE] rounded-lg">
        {(['all', 'feedback', 'contact'] as const).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => setTypeFilter(key)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors cursor-pointer ${
              typeFilter === key
                ? 'bg-white text-[#0F2A21] shadow-sm'
                : 'text-[#52665D] hover:text-[#0F2A21]'
            }`}
          >
            {key}
          </button>
        ))}
      </div>

      {error && (
        <div className="p-4 rounded-lg bg-[#FEF2F2] border border-[#DC2626]/20 text-sm text-[#991B1B]">
          {error}
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Message List */}
        <section className="lg:col-span-5 bg-white border border-[#DCE5E0] rounded-xl overflow-hidden">
          {loading ? (
            <div className="p-6 space-y-3 animate-pulse">
              {[1, 2, 3, 4].map((k) => (
                <div key={k} className="h-16 bg-[#EEF3F0] rounded" />
              ))}
            </div>
          ) : messages.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#52665D]">
              No messages found in this view.
            </div>
          ) : (
            <div className="divide-y divide-[#EDF2EF] max-h-[620px] overflow-y-auto">
              {messages.map((m) => {
                const active = m.id === selectedId;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setSelectedId(m.id)}
                    className={`w-full text-left px-5 py-4 transition-colors cursor-pointer space-y-1 ${
                      active ? 'bg-[#F0F5F2]' : 'hover:bg-[#F7F9F8]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span
                        className={`truncate ${
                          m.isRead ? 'text-[#344B41] font-medium' : 'text-[#0F2A21] font-semibold'
                        }`}
                      >
                        {m.senderName}
                      </span>
                      <span className="font-mono text-[11px] text-[#52665D] shrink-0 tabular-nums">
                        {new Date(m.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#52665D] capitalize">
                      {m.messageType} · {m.isRead ? 'Read' : 'Unread'}
                    </div>
                    {m.subject && (
                      <div className="text-xs text-[#0F2A21] font-medium truncate">{m.subject}</div>
                    )}
                    <p className="text-xs text-[#52665D] line-clamp-2 leading-relaxed">
                      {m.message}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Reader Pane */}
        <section className="lg:col-span-7 bg-white border border-[#DCE5E0] rounded-xl min-h-[320px] flex flex-col">
          {!selected ? (
            <div className="flex-1 flex flex-col items-center justify-center p-10 text-center text-sm text-[#52665D] gap-2">
              <Mail className="w-5 h-5 text-[#7E948A]" />
              <span>Select a message to read its full details.</span>
            </div>
          ) : (
            <>
              <div className="px-6 py-5 border-b border-[#E5ECE8] flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <div className="text-xs text-[#52665D] capitalize">
                    {selected.messageType} · {selected.isRead ? 'Read' : 'Unread'}
                  </div>
                  <h2 className="font-sans text-lg font-semibold text-[#0F2A21]">
                    {selected.subject || `Message from ${selected.senderName}`}
                  </h2>
                  <div className="text-xs text-[#52665D]">
                    <span className="font-medium text-[#0F2A21]">{selected.senderName}</span>
                    {' · '}
                    <a
                      href={`mailto:${selected.senderEmail}`}
                      className="text-[#1F513E] hover:underline underline-offset-4"
                    >
                      {selected.senderEmail}
                    </a>
                  </div>
                  <div className="font-mono text-[11px] text-[#6B8077] tabular-nums">
                    {new Date(selected.createdAt).toLocaleString()}
                  </div>
                </div>

                {!selected.isRead && (
                  <button
                    type="button"
                    disabled={markingId === selected.id}
                    onClick={() => handleMarkRead(selected)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#0F2A21] hover:bg-[#174032] disabled:opacity-60 text-white text-xs font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>{markingId === selected.id ? 'Updating...' : 'Mark as Read'}</span>
                  </button>
                )}
              </div>

              <div className="p-6 text-sm text-[#1F332B] leading-relaxed whitespace-pre-wrap flex-1">
                {selected.message}
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
