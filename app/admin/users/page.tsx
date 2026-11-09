'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Search, Users, MapPin, Target, Clock, Wallet, Trash2, Eye } from 'lucide-react';
import { toast } from 'sonner';
import { adminFetch } from '@/lib/admin-fetch';
import { createResourceCache } from '@/lib/client-cache';
import { formatIndianPrice } from '@/lib/utils';
import { useConfirm } from '@/components/admin/ui/ConfirmDialog';

type AdminUser = {
  id: string
  display_name?: string | null
  email?: string | null
  phone?: string | null
  location?: string | null
  work_location?: string | null
  purpose?: string | null
  timeline?: string | null
  budget?: { min?: number | null; max?: number | null } | null
  property_types?: string[]
  updated_at?: string | null
}

// 20s TTL — short enough that admin data still feels fresh, long enough to
// skip a full refetch when just switching tabs and coming back.
const usersCache = createResourceCache<AdminUser[]>('admin:users', 20 * 1000);

export default function AdminUsersPage() {
  const confirm = useConfirm();
  const [users, setUsers] = useState<AdminUser[]>(usersCache.get() ?? []);
  const [isLoading, setIsLoading] = useState(usersCache.get() === null);
  const [search, setSearch] = useState('');

  useEffect(() => {
    const cached = usersCache.get();
    if (cached) {
      setUsers(cached);
      setIsLoading(false);
      return;
    }

    adminFetch('/api/admin/users')
      .then(r => {
        if (!r.ok) console.error('[admin/users] API error', r.status, r.statusText);
        return r.json();
      })
      .then(d => {
        if (d.error) console.error('[admin/users] Response error:', d.error);
        const list = (d.users || []) as AdminUser[];
        setUsers(list);
        usersCache.set(list);
      })
      .catch(console.error)
      .finally(() => setIsLoading(false));
  }, []);

  const filtered = users.filter(u => {
    if (!search.trim()) return true;
    const term = search.toLowerCase();
    return (
      (u.location ?? '').toLowerCase().includes(term) ||
      (u.purpose ?? '').toLowerCase().includes(term) ||
      (u.timeline ?? '').toLowerCase().includes(term)
    );
  });

  const formatBudget = (budget: AdminUser['budget']) => {
    if (!budget?.min && !budget?.max) return 'Not set';
    const fmt = (v?: number | null) => (v ? formatIndianPrice(v, 1).replace(' ', '') : '—');
    return `${fmt(budget.min)} – ${fmt(budget.max)}`;
  };

  const handleDelete = async (user: AdminUser) => {
    const ok = await confirm({
      title: 'Delete user?',
      description: `This permanently deletes ${user.display_name || user.email || 'this user'}, their profile, preferences and saved data. Their leads are kept but unlinked.`,
      confirmLabel: 'Delete user',
      tone: 'danger',
    });
    if (!ok) return;
    const res = await adminFetch('/api/admin/users', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids: [user.id] }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.failed?.length) {
      toast.error(data.error || 'Could not delete user');
      return;
    }
    const next = users.filter(u => u.id !== user.id);
    setUsers(next);
    usersCache.set(next);
    toast.success('User deleted');
  };

  return (
    <div className="p-0 space-y-6 max-w-6xl">
      <div>
        <h1 className="text-2xl font-black text-[var(--text-primary)]"
          style={{ fontFamily: 'var(--font-display)' }}>Users</h1>
        <p className="text-sm text-[var(--text-muted)] mt-0.5">
          {users.length} registered user profile{users.length !== 1 ? 's' : ''} with search preferences
        </p>
      </div>

      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--text-muted)]" />
        <input value={search} onChange={e => setSearch(e.target.value)}
          placeholder="Search by city, purpose, timeline..."
          className="w-full pl-9 pr-4 py-2.5 bg-white border border-[var(--border)]
            rounded-[var(--radius-xs)] text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] focus:border-[var(--primary)]" />
      </div>

      {isLoading ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1,2,3].map(i => <div key={i} className="h-36 bg-[var(--surface-raised)] rounded-[var(--radius)] animate-pulse" />)}
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-20 space-y-3">
          <Users className="w-12 h-12 text-[var(--text-muted)] mx-auto" />
          <p className="font-bold text-[var(--text-primary)]">No users yet</p>
          <p className="text-sm text-[var(--text-muted)]">Users appear here after completing onboarding</p>
        </div>
      ) : (
        <>
          {/* Summary pills */}
          <div className="flex flex-wrap gap-2">
            {['self-use', 'investment', 'both'].map(purpose => {
              const count = users.filter(u => u.purpose === purpose).length;
              if (!count) return null;
              return (
                <span key={purpose}
                  className="px-3 py-1 bg-[var(--primary-light)] text-[var(--primary)]
                    text-xs font-bold rounded-full capitalize">
                  {purpose.replace(/-/g, ' ')}: {count}
                </span>
              );
            })}
          </div>

          <ul className="space-y-3 md:hidden">
            {filtered.map(user => (
              <li key={user.id} className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <Link href={`/admin/users/${user.id}`} className="block truncate text-sm font-bold text-[var(--text-primary)] hover:text-[var(--primary)]">{user.display_name || '—'}</Link>
                    <p className="truncate text-xs text-[var(--text-muted)]">{user.email || '—'}</p>
                    {user.phone && <p className="text-xs text-[var(--text-muted)]">{user.phone}</p>}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDelete(user)}
                    aria-label="Delete user"
                    className="inline-flex min-h-10 min-w-10 shrink-0 items-center justify-center rounded-[var(--radius-xs)] text-[var(--danger)] hover:bg-[var(--danger-light)]"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
                <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
                  <div><dt className="text-[var(--text-muted)]">City</dt><dd className="font-semibold">{user.location || '—'}</dd></div>
                  <div><dt className="text-[var(--text-muted)]">Purpose</dt><dd className="font-semibold capitalize">{user.purpose || '—'}</dd></div>
                  <div><dt className="text-[var(--text-muted)]">Budget</dt><dd className="font-semibold">{formatBudget(user.budget)}</dd></div>
                  <div><dt className="text-[var(--text-muted)]">Timeline</dt><dd className="font-semibold">{user.timeline || '—'}</dd></div>
                </dl>
              </li>
            ))}
          </ul>

          <div className="hidden overflow-hidden rounded-[var(--radius)] border border-[var(--border)] bg-white md:block">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--border)] bg-[var(--surface-raised)]/50">
                  {['User', 'City', 'Purpose', 'Budget', 'BHK Type', 'Timeline', 'Updated', 'Actions'].map(h => (
                    <th key={h} className="px-4 py-3 text-xs font-black text-[var(--text-muted)] uppercase tracking-wider">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {filtered.map((user) => (
                  <tr key={user.id} className="hover:bg-[var(--surface-raised)]/30 transition-colors">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-full bg-[var(--primary-light)] flex items-center justify-center flex-shrink-0">
                          <span className="text-xs font-black text-[var(--primary)] uppercase">
                            {(user.display_name || user.email || '?').charAt(0)}
                          </span>
                        </div>
                        <div className="min-w-0">
                          <Link href={`/admin/users/${user.id}`} className="block truncate text-sm font-semibold text-[var(--text-primary)] hover:text-[var(--primary)]">
                            {user.display_name || '—'}
                          </Link>
                          <p className="text-xs text-[var(--text-muted)] truncate">{user.email || '—'}</p>
                          {user.phone && (
                            <p className="text-xs text-[var(--text-muted)]">{user.phone}</p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5 text-sm font-semibold text-[var(--text-primary)]">
                        <MapPin className="w-3 h-3 text-[var(--primary)]" />
                        {user.location || '—'}
                      </div>
                      {user.work_location && (
                        <p className="text-xs text-[var(--text-muted)] mt-0.5">
                          Work: {user.work_location}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`text-xs font-bold px-2 py-0.5 rounded-full capitalize ${
                        user.purpose === 'investment' ? 'bg-amber-50 text-amber-700' :
                        user.purpose === 'both' ? 'bg-purple-50 text-purple-700' :
                        'bg-green-50 text-green-700'
                      }`}>
                        {(user.purpose || '—').replace(/-/g, ' ')}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-sm text-[var(--text-secondary)]">
                      {formatBudget(user.budget)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {(user.property_types || []).slice(0, 2).map((t: string) => (
                          <span key={t} className="text-xs font-bold px-1.5 py-0.5
                            bg-[var(--surface-raised)] border border-[var(--border)] rounded">{t}</span>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-sm text-[var(--text-secondary)] capitalize">
                      {(user.timeline || '—').replace(/_/g, ' ')}
                    </td>
                    <td className="px-4 py-3 text-xs text-[var(--text-muted)]">
                      {user.updated_at ? new Date(user.updated_at).toLocaleDateString('en-IN') : '—'}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        href={`/admin/users/${user.id}`}
                        aria-label={`View ${user.display_name || user.email || 'user'}`}
                        className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-[var(--radius-xs)] text-[var(--text-muted)] hover:bg-[var(--surface-raised)] hover:text-[var(--primary)]"
                      >
                        <Eye className="h-4 w-4" aria-hidden="true" />
                      </Link>
                      <button
                        type="button"
                        onClick={() => handleDelete(user)}
                        aria-label={`Delete ${user.display_name || user.email || 'user'}`}
                        className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-[var(--radius-xs)] text-[var(--danger)] hover:bg-[var(--danger-light)]"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
