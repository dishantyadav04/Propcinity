'use client';

import { useEffect, useState } from 'react';
import { Mail, Search, Clock, MessageSquare, Send } from 'lucide-react';
import { adminFetch } from '@/lib/admin-fetch';
import StatusBadge from '@/components/admin/ui/StatusBadge';

interface ContactMessage {
  id: string;
  name: string;
  email?: string | null;
  phone?: string | null;
  subject?: string | null;
  message: string;
  status: string;
  created_at: string;
}

export default function AdminContactPage() {
  const [messages, setMessages] = useState<ContactMessage[]>([]);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [replyOpen, setReplyOpen] = useState<string | null>(null);
  const [replyBody, setReplyBody] = useState('');
  const [replySending, setReplySending] = useState(false);

  const requestKey = `${search}|${statusFilter}|${refreshKey}`;
  const isLoading = loadedKey !== requestKey;

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams({
      ...(search && { search }),
      ...(statusFilter && { status: statusFilter }),
    });
    adminFetch(`/api/admin/contact?${params}`)
      .then(r => r.json())
      .then((d: { messages?: ContactMessage[]; total?: number }) => {
        if (cancelled) return;
        setMessages(d.messages || []);
        setTotal(d.total || 0);
      })
      .catch(err => {
        if (!cancelled) console.error(err);
      })
      .finally(() => {
        if (!cancelled) setLoadedKey(requestKey);
      });
    return () => { cancelled = true; };
  }, [search, statusFilter, requestKey]);

  const sendReply = async (msgId: string) => {
    if (!replyBody.trim()) return;
    setReplySending(true);
    try {
      const res = await adminFetch('/api/admin/contact/reply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messageId: msgId, replyBody }),
      });
      if (res.ok) {
        setReplyOpen(null);
        setReplyBody('');
        setRefreshKey((k) => k + 1);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setReplySending(false);
    }
  };

  const updateStatus = async (id: string, status: string) => {
    await adminFetch(`/api/admin/contact?id=${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    setRefreshKey((k) => k + 1);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[var(--border)] pb-4">
        <div>
          <h1 className="text-2xl font-bold text-[var(--text-primary)]"
            style={{ fontFamily: 'var(--font-display)' }}>
            Contact messages
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            <span className="font-mono font-semibold text-[var(--text-primary)]">{total}</span> total messages
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" aria-hidden="true" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search by name or email..."
            aria-label="Search contact messages by name or email"
            className="w-full rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] py-2 pl-9 pr-4 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors duration-150 focus:border-[var(--primary-strong)] focus-visible:outline-none"
          />
        </div>
        <select
          value={statusFilter}
          onChange={e => setStatusFilter(e.target.value)}
          aria-label="Filter messages by status"
          className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--primary-strong)] focus-visible:outline-none"
        >
          <option value="">All status</option>
          <option value="new">New</option>
          <option value="read">Read</option>
          <option value="replied">Replied</option>
        </select>
      </div>

      {/* Messages list */}
      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map(i => (
            <div key={i} className="shimmer h-24 rounded-[var(--radius)]" />
          ))}
        </div>
      ) : messages.length === 0 ? (
        <div className="py-16 text-center">
          <MessageSquare className="mx-auto mb-3 h-10 w-10 text-[var(--text-muted)]" aria-hidden="true" />
          <p className="text-sm font-semibold text-[var(--text-muted)]">No messages yet</p>
        </div>
      ) : (
        <div className="space-y-3">
          {messages.map(msg => (
            <div key={msg.id}
              className="overflow-hidden rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)]">
              <button
                type="button"
                className="w-full p-4 text-left transition-colors duration-150 hover:bg-[var(--surface-raised)]/60"
                onClick={() => {
                  setExpanded(expanded === msg.id ? null : msg.id);
                  if (msg.status === 'new') updateStatus(msg.id, 'read');
                }}
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex min-w-0 items-start gap-3">
                    <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface-raised)] text-[var(--text-secondary)]">
                      <Mail className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-bold text-[var(--text-primary)]">{msg.name}</p>
                        {msg.subject && (
                          <span className="text-xs font-medium text-[var(--text-secondary)]">({msg.subject})</span>
                        )}
                      </div>
                      <div className="mt-0.5 flex items-center gap-3 text-xs text-[var(--text-muted)]">
                        {msg.email && <span>{msg.email}</span>}
                        {msg.phone && <span className="font-mono">{msg.phone}</span>}
                      </div>
                      <p className="mt-1 truncate text-sm text-[var(--text-secondary)]">{msg.message}</p>
                    </div>
                  </div>
                  <div className="flex flex-shrink-0 flex-col items-end gap-2">
                    <StatusBadge kind="contact" value={msg.status} />
                    <div className="flex items-center gap-1 font-mono text-xs text-[var(--text-muted)]">
                      <Clock className="h-3 w-3" aria-hidden="true" />
                      {new Date(msg.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                    </div>
                  </div>
                </div>
              </button>

              {expanded === msg.id && (
                <div className="space-y-3 border-t border-[var(--border)] px-4 pb-4 pt-0">
                  <p className="whitespace-pre-wrap pt-3 text-sm leading-relaxed text-[var(--text-secondary)]">
                    {msg.message}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <span className="text-xs font-semibold text-[var(--text-muted)]">Mark as:</span>
                    {['new', 'read', 'replied'].map(s => (
                      <button
                        type="button"
                        key={s}
                        onClick={() => updateStatus(msg.id, s)}
                        aria-pressed={msg.status === s}
                        className="rounded-full transition-opacity hover:opacity-80"
                      >
                        <StatusBadge kind="contact" value={s} className={msg.status === s ? '' : 'opacity-50'} />
                      </button>
                    ))}
                    {msg.email && (
                      <button
                        type="button"
                        onClick={() => {
                          setReplyOpen(replyOpen === msg.id ? null : msg.id);
                          setReplyBody(`Hello ${msg.name},\n\nThank you for contacting Propcinity.\n\n`);
                        }}
                        className="ml-auto flex items-center gap-1.5 text-xs font-semibold text-[var(--primary-strong)] hover:underline"
                      >
                        <Send className="h-3 w-3" aria-hidden="true" /> Reply via email
                      </button>
                    )}
                  </div>

                  {replyOpen === msg.id && (
                    <div className="space-y-3 border-t border-[var(--border)] pt-3">
                      <label htmlFor={`reply-body-${msg.id}`} className="block text-xs font-semibold text-[var(--text-secondary)]">
                        Email reply
                      </label>
                      <textarea
                        id={`reply-body-${msg.id}`}
                        aria-label="Email reply"
                        value={replyBody}
                        onChange={e => setReplyBody(e.target.value)}
                        rows={5}
                        className="w-full resize-none rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--primary-strong)] focus-visible:outline-none"
                        placeholder="Type your reply..."
                      />
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => { setReplyOpen(null); setReplyBody(''); }}
                          className="px-3 py-1.5 text-xs font-semibold text-[var(--text-muted)] transition-colors duration-150 hover:text-[var(--text-primary)]"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => sendReply(msg.id)}
                          disabled={!replyBody.trim() || replySending}
                          className="flex items-center gap-1.5 rounded-[var(--radius-xs)] bg-[var(--primary-strong)] px-4 py-1.5 text-xs font-semibold text-white transition-colors duration-150 hover:bg-[#AD2E00] disabled:opacity-50"
                        >
                          <Send className="h-3 w-3" aria-hidden="true" />
                          {replySending ? 'Sending...' : 'Send reply'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
