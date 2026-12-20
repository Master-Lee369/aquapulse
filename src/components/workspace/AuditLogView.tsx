import React, { useCallback, useEffect, useState } from 'react';
import { fetchAuditLogsApi } from '../../services/workspaceApi';
import type { AuditLogRecord, AuditLogUserOption } from '../../types/aquapulse';
import { WaterDropEmptyState } from './WaterDropEmptyState';

interface AuditLogViewProps {
  isDemoMode: boolean;
}

function formatKolkataDateTime(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '-';
  return dt.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function formatValuePairs(obj: Record<string, unknown> | null | undefined): string {
  if (!obj || typeof obj !== 'object') return '-';
  const entries = Object.entries(obj).filter(([, v]) => v !== undefined && v !== null && v !== '');
  if (entries.length === 0) return '-';
  return entries
    .map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : String(v)}`)
    .join(' · ');
}

export const AuditLogView: React.FC<AuditLogViewProps> = ({ isDemoMode }) => {
  const [items, setItems] = useState<AuditLogRecord[]>([]);
  const [users, setUsers] = useState<AuditLogUserOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [actorId, setActorId] = useState('all');
  const [action, setAction] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const loadAuditLogs = useCallback(async () => {
    if (isDemoMode) return;
    if (startDate && endDate && startDate > endDate) {
      setError('Start date cannot be after end date.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAuditLogsApi({
        search,
        actorId,
        action,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
      });
      setItems(res.items);
      setUsers(res.users);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load audit logs.');
    } finally {
      setLoading(false);
    }
  }, [isDemoMode, search, actorId, action, startDate, endDate]);

  useEffect(() => {
    void loadAuditLogs();
  }, [loadAuditLogs]);

  if (isDemoMode) {
    return (
      <div className="rounded-panel bg-surface border border-border-subtle p-8 text-center text-sm text-muted">
        Audit logging is active in authenticated MongoDB plant workspaces for plant administrators only.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="rounded-panel bg-surface border border-border-subtle p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-headline text-sm font-semibold text-deep-teal">
              Immutable Security &amp; Operations Audit Trail
            </h2>
            <p className="text-xs text-muted">
              Admin-only record of logins, failures, account creation, stock changes, purchases, production edits, and payments.
            </p>
          </div>
          <span className="text-xs font-mono text-muted">{items.length} entries</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 pt-2 border-t border-border-subtle items-end">
          <div className="lg:col-span-4">
            <label className="block text-xs font-semibold text-deep-teal mb-1">Search</label>
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search user, IP, batch, or action..."
              className="w-full rounded-md border border-border-strong px-3 py-2 text-xs focus:border-deep-teal focus:outline-none"
            />
          </div>

          <div className="lg:col-span-2">
            <label className="block text-xs font-semibold text-deep-teal mb-1">User</label>
            <select
              value={actorId}
              onChange={(e) => setActorId(e.target.value)}
              className="w-full rounded-md border border-border-strong px-3 py-2 text-xs bg-surface focus:border-deep-teal focus:outline-none"
            >
              <option value="all">All Users</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.displayName} ({u.role === 'admin' ? 'Admin' : 'Owner'})
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <label className="block text-xs font-semibold text-deep-teal mb-1">Action Category</label>
            <select
              value={action}
              onChange={(e) => setAction(e.target.value)}
              className="w-full rounded-md border border-border-strong px-3 py-2 text-xs bg-surface focus:border-deep-teal focus:outline-none"
            >
              <option value="all">All Actions</option>
              <option value="auth">Authentication (Login/Logout/Fail)</option>
              <option value="owner">Owner Account Creation</option>
              <option value="sub_brand">Sub-Brand Changes</option>
              <option value="production">Production Edits</option>
              <option value="payment">Payments (Record/Edit/Reverse)</option>
              <option value="purchase">Purchases</option>
              <option value="inventory">Inventory Stock Changes</option>
              <option value="notification">Reminders Sent</option>
            </select>
          </div>

          <div className="lg:col-span-2">
            <label className="block text-xs font-semibold text-deep-teal mb-1">From (IST)</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full rounded-md border border-border-strong px-3 py-2 text-xs focus:border-deep-teal focus:outline-none"
            />
          </div>

          <div className="lg:col-span-2">
            <label className="block text-xs font-semibold text-deep-teal mb-1">To (IST)</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full rounded-md border border-border-strong px-3 py-2 text-xs focus:border-deep-teal focus:outline-none"
            />
          </div>
        </div>
      </div>

      {error && (
        <div
          className="rounded-card bg-error/10 border border-error/30 px-4 py-3 flex items-center justify-between text-xs text-error"
          role="alert"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void loadAuditLogs()}
            className="font-semibold underline cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      <div className="rounded-panel bg-surface border border-border-subtle overflow-hidden">
        {loading && items.length === 0 ? (
          <div className="p-10 text-center text-sm text-muted">Loading audit entries...</div>
        ) : items.length > 0 ? (
          <div className="overflow-auto max-h-[560px]">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 z-10 bg-mist/95 backdrop-blur-sm">
                <tr className="border-b border-border-subtle text-xs text-muted">
                  <th className="py-3 px-4 font-medium whitespace-nowrap">When (IST)</th>
                  <th className="py-3 px-4 font-medium whitespace-nowrap">Who</th>
                  <th className="py-3 px-4 font-medium whitespace-nowrap">IP Address</th>
                  <th className="py-3 px-4 font-medium whitespace-nowrap">What</th>
                  <th className="py-3 px-4 font-medium">Old Values</th>
                  <th className="py-3 px-4 font-medium">New Values</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle text-xs">
                {items.map((entry) => (
                  <tr key={entry.id} className="hover:bg-light-aqua/20 transition-colors align-top">
                    <td className="py-3 px-4 font-mono whitespace-nowrap text-muted">
                      {formatKolkataDateTime(entry.createdAt)}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <p className="font-semibold text-deep-teal">
                        {entry.actorName || entry.actorEmail || entry.actorRole}
                      </p>
                      <p className="text-[11px] text-muted">
                        {entry.actorEmail ? `${entry.actorEmail} · ` : ''}
                        {entry.actorRole}
                      </p>
                    </td>
                    <td className="py-3 px-4 font-mono whitespace-nowrap text-on-surface">
                      {entry.ipAddress || '-'}
                    </td>
                    <td className="py-3 px-4 max-w-xs">
                      <span className="inline-flex items-center rounded-full bg-light-aqua/45 border border-vibrant-aqua/25 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-deep-teal">
                        {entry.action}
                      </span>
                      <p className="text-on-surface mt-1">{entry.summary}</p>
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-muted max-w-xs break-words">
                      {formatValuePairs(entry.oldValues)}
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-on-surface max-w-xs break-words">
                      {formatValuePairs(entry.newValues)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <WaterDropEmptyState
            title="No audit entries found"
            description="No activity matches the selected user, action, or date range filters."
          />
        )}
      </div>
    </div>
  );
};
