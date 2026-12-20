import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  fetchNotificationsApi,
  markAllNotificationsReadApi,
  markNotificationReadApi,
  sendPaymentReminderApi,
} from '../../services/workspaceApi';
import type {
  NotificationRecord,
  NotificationType,
  ProductionBatch,
} from '../../types/aquapulse';
import { formatInr } from '../../utils/gst';
import { WaterDropEmptyState } from './WaterDropEmptyState';

interface NotificationsViewProps {
  isAccountAdmin: boolean;
  isSubBrandView: boolean;
  batches: ProductionBatch[];
  isDemoMode: boolean;
  onNotificationsChanged?: (items: NotificationRecord[], unreadCount: number) => void;
}

function formatKolkataTimestamp(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '-';
  return dt.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatTypeLabel(type: NotificationType): string {
  if (type === 'payment_reminder') return 'Payment Reminder';
  if (type === 'low_stock') return 'Low Stock';
  return 'Payment Received';
}

export const NotificationsView: React.FC<NotificationsViewProps> = ({
  isAccountAdmin,
  isSubBrandView,
  batches,
  isDemoMode,
  onNotificationsChanged,
}) => {
  const canAdminActions = isAccountAdmin && !isSubBrandView;

  const [typeFilter, setTypeFilter] = useState<'all' | NotificationType>('all');
  const [items, setItems] = useState<NotificationRecord[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const unpaidBatches = useMemo(
    () =>
      batches.filter((b) => {
        const bal = b.balanceAmount ?? Math.max(0, (b.totalAmount ?? 0) - (b.paidAmount ?? 0));
        return bal > 0;
      }),
    [batches]
  );

  const [selectedBatchId, setSelectedBatchId] = useState('');
  const [reminderMessage, setReminderMessage] = useState('');
  const [sendingReminder, setSendingReminder] = useState(false);

  useEffect(() => {
    if (!canAdminActions && typeFilter === 'low_stock') {
      setTypeFilter('all');
    }
  }, [canAdminActions, typeFilter]);

  useEffect(() => {
    if (unpaidBatches.length > 0 && !unpaidBatches.some((b) => b.id === selectedBatchId)) {
      setSelectedBatchId(unpaidBatches[0].id);
    }
  }, [unpaidBatches, selectedBatchId]);

  const loadNotifications = useCallback(async () => {
    if (isDemoMode) return;
    setLoading(true);
    setError(null);
    try {
      const effectiveType = !canAdminActions && typeFilter === 'low_stock' ? 'all' : typeFilter;
      const res = await fetchNotificationsApi({ type: effectiveType });
      setItems(res.items);
      setUnreadCount(res.unreadCount);
      if (effectiveType === 'all') {
        onNotificationsChanged?.(res.items, res.unreadCount);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load notifications.');
    } finally {
      setLoading(false);
    }
  }, [isDemoMode, canAdminActions, typeFilter, onNotificationsChanged]);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  const handleMarkRead = async (id: string) => {
    setError(null);
    try {
      const res = await markNotificationReadApi(id);
      setItems((prev) => prev.map((n) => (n.id === id ? res.item : n)));
      setUnreadCount(res.unreadCount);
      const all = await fetchNotificationsApi();
      onNotificationsChanged?.(all.items, all.unreadCount);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to mark notification as read.');
    }
  };

  const handleMarkAllRead = async () => {
    setError(null);
    try {
      const res = await markAllNotificationsReadApi(typeFilter);
      setItems((prev) => prev.map((n) => ({ ...n, read: true })));
      setUnreadCount(res.unreadCount);
      const all = await fetchNotificationsApi();
      onNotificationsChanged?.(all.items, all.unreadCount);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to mark all notifications as read.');
    }
  };

  const handleSendReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBatchId) return;
    setSendingReminder(true);
    setError(null);
    setNotice(null);
    try {
      await sendPaymentReminderApi({
        productionRecordId: selectedBatchId,
        message: reminderMessage.trim() || undefined,
      });
      setReminderMessage('');
      setNotice('Payment reminder sent to the sub-brand owner.');
      await loadNotifications();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send payment reminder.');
    } finally {
      setSendingReminder(false);
    }
  };

  if (isDemoMode) {
    return (
      <div className="rounded-panel bg-surface border border-border-subtle p-8 text-center text-sm text-muted">
        Sign in to view live stock alerts, payment receipts, and sub-brand payment reminders.
      </div>
    );
  }

  const filterOptions: Array<{ id: 'all' | NotificationType; label: string }> = canAdminActions
    ? [
        { id: 'all', label: 'All' },
        { id: 'payment_reminder', label: 'Payment Reminders' },
        { id: 'payment_received', label: 'Payment Received' },
        { id: 'low_stock', label: 'Low Stock' },
      ]
    : [
        { id: 'all', label: 'All' },
        { id: 'payment_reminder', label: 'Payment Reminders' },
        { id: 'payment_received', label: 'Payment Received' },
      ];

  return (
    <div className="space-y-6">
      {/* Admin-only Send Payment Reminder Bar */}
      {canAdminActions && (
        <form
          onSubmit={(e) => void handleSendReminder(e)}
          className="rounded-panel bg-surface border border-border-subtle p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-headline text-sm font-semibold text-deep-teal">
                Send Payment Reminder
              </h2>
              <p className="text-xs text-muted">
                Notify a sub-brand owner about an unpaid production balance.
              </p>
            </div>
            {notice && <span className="text-xs font-semibold text-success">{notice}</span>}
          </div>

          {unpaidBatches.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              <div className="md:col-span-5">
                <label className="block text-xs font-semibold text-deep-teal mb-1">
                  Production Batch with Balance
                </label>
                <select
                  value={selectedBatchId}
                  onChange={(e) => setSelectedBatchId(e.target.value)}
                  className="w-full rounded-md border border-border-strong px-3 py-2 text-xs bg-surface focus:border-deep-teal focus:outline-none"
                >
                  {unpaidBatches.map((b) => {
                    const bal = b.balanceAmount ?? Math.max(0, (b.totalAmount ?? 0) - (b.paidAmount ?? 0));
                    return (
                      <option key={b.id} value={b.id}>
                        {b.subBrandName} · {b.batchCode} (Balance {formatInr(bal)})
                      </option>
                    );
                  })}
                </select>
              </div>
              <div className="md:col-span-5">
                <label className="block text-xs font-semibold text-deep-teal mb-1">
                  Custom Note (Optional)
                </label>
                <input
                  type="text"
                  value={reminderMessage}
                  onChange={(e) => setReminderMessage(e.target.value)}
                  placeholder="Leave blank for automatic balance summary..."
                  className="w-full rounded-md border border-border-strong px-3 py-2 text-xs focus:border-deep-teal focus:outline-none"
                />
              </div>
              <div className="md:col-span-2">
                <button
                  type="submit"
                  disabled={sendingReminder || !selectedBatchId}
                  className="w-full rounded-full bg-deep-teal text-on-deep-teal px-4 py-2 text-xs font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  {sendingReminder ? 'Sending...' : 'Send Reminder'}
                </button>
              </div>
            </div>
          ) : (
            <p className="text-xs text-muted">No production batches currently have an unpaid balance.</p>
          )}
        </form>
      )}

      {/* Filter & Mark All Bar */}
      <div className="rounded-panel bg-surface border border-border-subtle overflow-hidden">
        <div className="p-4 border-b border-border-subtle flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-1 p-1 bg-mist rounded-lg overflow-x-auto">
            {filterOptions.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTypeFilter(opt.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer ${
                  typeFilter === opt.id
                    ? 'bg-surface text-deep-teal shadow-sm font-semibold'
                    : 'text-muted hover:text-deep-teal'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs text-muted font-mono tabular-nums">
              {unreadCount} unread
            </span>
            <button
              type="button"
              onClick={() => void handleMarkAllRead()}
              disabled={unreadCount === 0 || loading}
              className="rounded-full border border-border-strong bg-surface px-4 py-1.5 text-xs font-semibold text-deep-teal hover:bg-mist disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              Mark all as read
            </button>
          </div>
        </div>

        {error && (
          <div
            className="mx-4 mt-4 rounded-card bg-error/10 border border-error/30 px-4 py-3 text-xs text-error"
            role="alert"
          >
            {error}
          </div>
        )}

        {loading && items.length === 0 ? (
          <div className="p-10 text-center text-sm text-muted">Loading notifications...</div>
        ) : items.length > 0 ? (
          <div className="divide-y divide-border-subtle">
            {items.map((n) => (
              <div
                key={n.id}
                className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                  n.read ? 'bg-surface' : 'bg-light-aqua/20'
                }`}
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                    <span
                      className={`font-semibold ${
                        n.type === 'low_stock'
                          ? 'text-error'
                          : n.type === 'payment_reminder'
                          ? 'text-warning'
                          : 'text-success'
                      }`}
                    >
                      {formatTypeLabel(n.type)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{formatKolkataTimestamp(n.createdAt)} IST</span>
                    {!n.read && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-deep-teal">Unread</span>
                      </>
                    )}
                  </div>
                  <p className="text-sm font-semibold text-deep-teal">{n.title}</p>
                  <p className="text-xs text-on-surface">{n.message}</p>
                </div>

                {!n.read && (
                  <button
                    type="button"
                    onClick={() => void handleMarkRead(n.id)}
                    className="self-start sm:self-center shrink-0 rounded-full border border-border-strong px-3.5 py-1.5 text-xs font-semibold text-deep-teal hover:bg-mist cursor-pointer whitespace-nowrap"
                  >
                    Mark as read
                  </button>
                )}
              </div>
            ))}
          </div>
        ) : (
          <WaterDropEmptyState
            title="All caught up"
            description="No notifications match this filter right now."
          />
        )}
      </div>
    </div>
  );
};
