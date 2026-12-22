import React, { useEffect, useState } from 'react';
import { apiRequest, formatDurationHours, formatRelativeTime } from '../lib/api';
import type { TechnicianDashboardData, Ticket, User } from '../types/helpdesk';
import { AlertBanner, EmptyState, PriorityBadge, StatCard, StatusBadge, TableSkeleton } from './ui/Badges';

interface TechnicianDashboardProps {
  user: User;
  onSelectTicket: (ticketId: number) => void;
  onViewAssigned: (status?: string) => void;
  onViewQueue: () => void;
  refreshToken: number;
}

export function TechnicianDashboard({
  user,
  onSelectTicket,
  onViewAssigned,
  onViewQueue,
  refreshToken,
}: TechnicianDashboardProps) {
  const [data, setData] = useState<TechnicianDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [localRefresh, setLocalRefresh] = useState(0);

  useEffect(() => {
    setLoading(true);
    apiRequest<TechnicianDashboardData>('/api/dashboard/technician')
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load technician dashboard.'))
      .finally(() => setLoading(false));
  }, [refreshToken, localRefresh]);

  async function handleAccept(e: React.MouseEvent, ticket: Ticket) {
    e.stopPropagation();
    setError(null);
    setSuccess(null);
    try {
      await apiRequest(`/api/tickets/${ticket.id}/accept`, { method: 'POST' });
      setSuccess(`Accepted ticket ${ticket.ticket_code}.`);
      setLocalRefresh((n) => n + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to accept ticket.');
    }
  }

  const s = data?.stats;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-[18px] font-semibold text-[#193B5A]">Technician Workbench</h2>
          <p className="mt-1 text-sm text-[#718096]">
            {user.full_name} · {user.specialization || 'IT Support'}{user.skill_level ? ` (${user.skill_level})` : ''}
          </p>
        </div>
        <button
          type="button"
          onClick={onViewQueue}
          className="px-4 py-2 text-sm font-medium bg-white border border-[#CBD5DC] hover:bg-[#F3F6F8] text-[#263238] rounded-[4px] cursor-pointer whitespace-nowrap"
        >
          Browse Open Queue ({s?.unassigned_queue ?? 0})
        </button>
      </div>

      {error && <AlertBanner kind="error" message={error} onDismiss={() => setError(null)} />}
      {success && <AlertBanner kind="success" message={success} onDismiss={() => setSuccess(null)} />}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Active Assigned"
          value={s?.assigned ?? 0}
          meta={`${s?.overdue ?? 0} overdue SLA`}
          tone={s && s.overdue > 0 ? 'red' : 'blue'}
          onClick={() => onViewAssigned('All')}
        />
        <StatCard
          label="In Progress"
          value={s?.in_progress ?? 0}
          meta="Currently troubleshooting"
          tone="blue"
          onClick={() => onViewAssigned('In Progress')}
        />
        <StatCard
          label="Pending"
          value={s?.pending ?? 0}
          meta="Waiting on user or vendor"
          tone="amber"
          onClick={() => onViewAssigned('Pending')}
        />
        <StatCard
          label="Resolved"
          value={s?.resolved ?? 0}
          meta={`Avg ${formatDurationHours(s?.avg_resolution_hours)} · ${s?.avg_rating ? `${s.avg_rating}/5 rating` : 'No ratings yet'}`}
          tone="emerald"
          onClick={() => onViewAssigned('Resolved')}
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
        {/* Recent Assigned Tickets */}
        <section className="xl:col-span-2 bg-white border border-[#DCE3E8] rounded-[4px] shadow-[0_1px_2px_rgba(25,59,90,0.04)] overflow-hidden">
          <div className="px-5 py-4 border-b border-[#DCE3E8] flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#263238]">Recent Assigned Tickets</h3>
            <button
              type="button"
              onClick={() => onViewAssigned('All')}
              className="text-xs font-medium text-[#286B83] hover:underline cursor-pointer"
            >
              View all assigned
            </button>
          </div>
          {loading ? (
            <TableSkeleton rows={5} cols={5} />
          ) : !data || data.recentAssigned.length === 0 ? (
            <EmptyState
              title="No tickets assigned right now"
              description="Accept an open ticket from the support queue or wait for manager assignment."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F7F9FB] border-b border-[#DCE3E8] text-xs font-medium text-[#718096]">
                    <th className="py-3 px-5 whitespace-nowrap">Ticket ID</th>
                    <th className="py-3 px-4 min-w-[200px]">Issue</th>
                    <th className="py-3 px-4 whitespace-nowrap">Priority</th>
                    <th className="py-3 px-4 whitespace-nowrap">Status</th>
                    <th className="py-3 px-5 whitespace-nowrap text-right">Updated</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EAEFF3] text-sm">
                  {data.recentAssigned.map((t) => (
                    <tr
                      key={t.id}
                      onClick={() => onSelectTicket(t.id)}
                      className="hover:bg-[#F6F9FB] transition-colors cursor-pointer"
                    >
                      <td className="py-3 px-5 font-mono text-xs font-semibold text-[#286B83] whitespace-nowrap">
                        {t.ticket_code}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-[#263238] line-clamp-1">{t.title}</div>
                        <div className="text-xs text-[#718096] mt-0.5">
                          {t.employee_name} · {t.department_code}
                          {t.is_overdue && <span className="ml-2 text-[#9A2C2C] font-medium">Overdue</span>}
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <PriorityBadge priority={t.priority} />
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <StatusBadge status={t.status} />
                      </td>
                      <td className="py-3 px-5 text-xs font-mono text-[#718096] text-right whitespace-nowrap tabular-nums">
                        {formatRelativeTime(t.updated_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Available Queue */}
        <section className="bg-white border border-[#DCE3E8] rounded-[4px] shadow-[0_1px_2px_rgba(25,59,90,0.04)] overflow-hidden">
          <div className="px-5 py-4 border-b border-[#DCE3E8] flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#263238]">Unassigned Open Queue</h3>
            <span className="text-xs font-mono text-[#718096] tabular-nums">{s?.unassigned_queue ?? 0}</span>
          </div>
          {loading ? (
            <TableSkeleton rows={3} cols={2} />
          ) : !data || data.availableTickets.length === 0 ? (
            <EmptyState title="Queue is clear" description="Every open ticket currently has an owner." />
          ) : (
            <div className="divide-y divide-[#EAEFF3]">
              {data.availableTickets.map((t) => (
                <div
                  key={t.id}
                  onClick={() => onSelectTicket(t.id)}
                  className="p-4 hover:bg-[#F6F9FB] cursor-pointer space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-[#286B83]">{t.ticket_code}</span>
                    <PriorityBadge priority={t.priority} />
                  </div>
                  <div className="text-sm font-medium text-[#263238] line-clamp-2">{t.title}</div>
                  <div className="flex items-center justify-between gap-2 text-xs text-[#718096]">
                    <span>{t.category} · {t.department_code}</span>
                    <button
                      type="button"
                      onClick={(e) => void handleAccept(e, t)}
                      className="px-2.5 py-1 text-xs font-medium bg-[#193B5A] hover:bg-[#132F48] text-white rounded cursor-pointer"
                    >
                      Accept
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
