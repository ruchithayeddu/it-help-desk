import React, { useCallback, useEffect, useState } from 'react';
import { Bell, Check, CheckCheck } from 'lucide-react';
import { apiRequest, formatDateTime } from '../lib/api';
import type { NotificationItem } from '../types/helpdesk';
import { AlertBanner, EmptyState } from './ui/Badges';

interface NotificationsViewProps {
  onSelectTicket: (ticketId: number) => void;
  onUnreadChange: (count: number) => void;
}

export function NotificationsView({ onSelectTicket, onUnreadChange }: NotificationsViewProps) {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ notifications: NotificationItem[]; unreadCount: number }>('/api/notifications');
      setItems(res.notifications);
      onUnreadChange(res.unreadCount);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load notifications.');
    } finally {
      setLoading(false);
    }
  }, [onUnreadChange]);

  useEffect(() => {
    void load();
  }, [load]);

  async function markRead(id: number) {
    try {
      const res = await apiRequest<{ unreadCount: number }>(`/api/notifications/${id}/read`, { method: 'POST' });
      setItems((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: 1 } : n)));
      onUnreadChange(res.unreadCount);
    } catch {
      setError('Could not update notification status.');
    }
  }

  async function markAllRead() {
    try {
      await apiRequest('/api/notifications/read-all', { method: 'POST' });
      setItems((prev) => prev.map((n) => ({ ...n, is_read: 1 })));
      onUnreadChange(0);
    } catch {
      setError('Could not mark all notifications as read.');
    }
  }

  const visible = filter === 'unread' ? items.filter((n) => !n.is_read) : items;
  const unreadTotal = items.filter((n) => !n.is_read).length;

  return (
    <div className="max-w-4xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-[18px] font-semibold text-[#193B5A]">Notifications</h2>
          <p className="mt-1 text-sm text-[#718096]">
            Updates for ticket submissions, assignments, status changes, resolutions, reopen requests, and feedback.
          </p>
        </div>
        {unreadTotal > 0 && (
          <button
            type="button"
            onClick={() => void markAllRead()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-white border border-[#CBD5DC] hover:bg-[#F3F6F8] text-[#263238] rounded-[4px] cursor-pointer"
          >
            <CheckCheck size={15} /> Mark all as read
          </button>
        )}
      </div>

      {error && <AlertBanner kind="error" message={error} onDismiss={() => setError(null)} />}

      <div className="flex items-center gap-1 p-1 bg-[#E6ECF1] rounded-[4px] w-fit">
        <button
          type="button"
          onClick={() => setFilter('all')}
          className={`px-3 py-1.5 text-xs font-medium rounded cursor-pointer ${
            filter === 'all' ? 'bg-white text-[#263238] shadow-xs' : 'text-[#546270] hover:text-[#263238]'
          }`}
        >
          All ({items.length})
        </button>
        <button
          type="button"
          onClick={() => setFilter('unread')}
          className={`px-3 py-1.5 text-xs font-medium rounded cursor-pointer ${
            filter === 'unread' ? 'bg-white text-[#263238] shadow-xs' : 'text-[#546270] hover:text-[#263238]'
          }`}
        >
          Unread ({unreadTotal})
        </button>
      </div>

      <div className="bg-white border border-[#DCE3E8] rounded-[4px] shadow-[0_1px_2px_rgba(25,59,90,0.04)] overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-[#718096]">Loading notifications...</div>
        ) : visible.length === 0 ? (
          <EmptyState
            title={filter === 'unread' ? 'All caught up' : 'No notifications yet'}
            description={
              filter === 'unread'
                ? 'You have no unread notifications.'
                : 'Activity alerts will appear here as tickets progress.'
            }
          />
        ) : (
          <div className="divide-y divide-[#EAEFF3]">
            {visible.map((n) => (
              <div
                key={n.id}
                className={`p-5 flex items-start justify-between gap-4 transition-colors ${
                  n.is_read ? 'bg-white' : 'bg-[#F1F6F8]'
                }`}
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className={`mt-0.5 p-2 rounded-[4px] shrink-0 ${n.is_read ? 'bg-[#EEF1F4] text-[#718096]' : 'bg-[#E0ECF1] text-[#286B83]'}`}>
                    <Bell size={15} />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`text-sm ${n.is_read ? 'font-medium text-[#263238]' : 'font-semibold text-[#263238]'}`}>
                        {n.title}
                      </span>
                      {!n.is_read && (
                        <span className="text-[11px] font-medium text-[#286B83]">· Unread</span>
                      )}
                    </div>
                    <p className="mt-1 text-sm text-[#546270]">{n.message}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
                      <span className="font-mono text-[#8A97A5] tabular-nums">{formatDateTime(n.created_at)}</span>
                      {n.ticket_id && (
                        <button
                          type="button"
                          onClick={() => {
                            if (!n.is_read) void markRead(n.id);
                            onSelectTicket(n.ticket_id!);
                          }}
                          className="font-medium text-[#286B83] hover:underline cursor-pointer"
                        >
                          Open {n.ticket_code || `Ticket #${n.ticket_id}`}
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {!n.is_read && (
                  <button
                    type="button"
                    onClick={() => void markRead(n.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#546270] hover:text-[#286B83] bg-white border border-[#DCE3E8] rounded cursor-pointer shrink-0"
                  >
                    <Check size={13} /> Mark read
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
