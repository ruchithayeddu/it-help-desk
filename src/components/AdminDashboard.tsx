import React, { useEffect, useState } from 'react';
import { apiRequest, formatDurationHours, formatRelativeTime } from '../lib/api';
import type { AdminDashboardData } from '../types/helpdesk';
import { AlertBanner, PriorityBadge, ProgressBar, RatingStars, StatCard, StatusBadge, TableSkeleton } from './ui/Badges';

interface AdminDashboardProps {
  onSelectTicket: (ticketId: number) => void;
  onNavigateTickets: (opts?: { status?: string; overdue?: boolean; unassigned?: boolean }) => void;
  onNavigateReports: () => void;
  refreshToken: number;
}

export function AdminDashboard({
  onSelectTicket,
  onNavigateTickets,
  onNavigateReports,
  refreshToken,
}: AdminDashboardProps) {
  const [data, setData] = useState<AdminDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    apiRequest<AdminDashboardData>('/api/dashboard/admin')
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load dashboard.'))
      .finally(() => setLoading(false));
  }, [refreshToken]);

  const s = data?.stats;
  const maxDeptTickets = Math.max(1, ...(data?.departmentSummary.map((d) => d.total_tickets) ?? [1]));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-[18px] font-semibold text-[#193B5A]">Service Desk Overview</h2>
          <p className="mt-1 text-sm text-[#718096]">
            System-wide ticket statistics, SLA performance, technician workload, and department summaries.
          </p>
        </div>
        <button
          type="button"
          onClick={onNavigateReports}
          className="px-4 py-2 text-sm font-medium bg-white border border-[#CBD5DC] hover:bg-[#F3F6F8] text-[#263238] rounded-[4px] cursor-pointer whitespace-nowrap"
        >
          View Reports &amp; Export
        </button>
      </div>

      {error && <AlertBanner kind="error" message={error} onDismiss={() => setError(null)} />}

      {/* Primary KPI Row */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
        <StatCard
          label="Total Tickets"
          value={s?.total ?? 0}
          meta={`${s?.total_employees ?? 0} employees`}
          onClick={() => onNavigateTickets({ status: 'All' })}
        />
        <StatCard
          label="Open Queue"
          value={s?.open ?? 0}
          meta="Unassigned"
          tone="blue"
          onClick={() => onNavigateTickets({ status: 'Open' })}
        />
        <StatCard
          label="In Progress"
          value={(s?.in_progress ?? 0) + (s?.assigned ?? 0)}
          meta={`${s?.pending ?? 0} pending`}
          tone="blue"
          onClick={() => onNavigateTickets({ status: 'In Progress' })}
        />
        <StatCard
          label="Resolved & Closed"
          value={(s?.resolved ?? 0) + (s?.closed ?? 0)}
          meta={`${s?.sla_compliance_pct ?? 100}% on-time SLA`}
          tone="emerald"
          onClick={() => onNavigateTickets({ status: 'Resolved' })}
        />
        <StatCard
          label="Overdue SLA"
          value={s?.overdue ?? 0}
          meta="Action required"
          tone={s && s.overdue > 0 ? 'red' : 'default'}
          onClick={() => onNavigateTickets({ overdue: true })}
        />
        <StatCard
          label="Avg Resolution"
          value={formatDurationHours(s?.avg_resolution_hours)}
          meta={s?.avg_rating ? `Avg rating ${s.avg_rating}/5` : 'No feedback yet'}
        />
      </div>

      {/* Priority Progress + Technician Workload */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
        <section className="xl:col-span-2 bg-white border border-[#DCE3E8] rounded-[4px] shadow-[0_1px_2px_rgba(25,59,90,0.04)] overflow-hidden">
          <div className="px-5 py-4 border-b border-[#DCE3E8] flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#263238]">Technician Workload</h3>
            <span className="text-xs text-[#718096]">{s?.total_technicians ?? 0} active engineers</span>
          </div>
          {loading ? (
            <TableSkeleton rows={3} cols={6} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F7F9FB] border-b border-[#DCE3E8] text-xs font-medium text-[#718096]">
                    <th className="py-3 px-5">Technician</th>
                    <th className="py-3 px-3 text-right">Assigned</th>
                    <th className="py-3 px-3 text-right">In Prog</th>
                    <th className="py-3 px-3 text-right">Pending</th>
                    <th className="py-3 px-3 text-right">Resolved</th>
                    <th className="py-3 px-4 min-w-[140px]">Capacity</th>
                    <th className="py-3 px-5 text-right whitespace-nowrap">Rating</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EAEFF3] text-sm">
                  {(data?.technicianWorkload ?? []).map((t) => {
                    const active = t.assigned_count + t.in_progress_count + t.pending_count;
                    return (
                      <tr key={t.id} className="hover:bg-[#F7F9FB]">
                        <td className="py-3 px-5">
                          <div className="font-medium text-[#263238] whitespace-nowrap">{t.full_name}</div>
                          <div className="text-xs text-[#718096]">{t.specialization} · {t.availability_status}</div>
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-[#37474F]">{t.assigned_count}</td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-[#286B83] font-medium">{t.in_progress_count}</td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-[#8A5A10]">{t.pending_count}</td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-[#1F6B4E] font-medium">{t.resolved_count}</td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2">
                            <ProgressBar
                              value={active}
                              max={t.max_concurrent_tickets}
                              tone={active >= t.max_concurrent_tickets ? 'red' : active >= t.max_concurrent_tickets * 0.7 ? 'amber' : 'blue'}
                            />
                            <span className="text-xs font-mono text-[#718096] tabular-nums shrink-0">
                              {active}/{t.max_concurrent_tickets}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-5 text-right whitespace-nowrap">
                          {t.avg_rating ? (
                            <div className="inline-flex items-center gap-1.5">
                              <RatingStars rating={t.avg_rating} size={12} />
                              <span className="text-xs font-mono text-[#37474F] tabular-nums">{t.avg_rating}</span>
                            </div>
                          ) : (
                            <span className="text-xs text-[#8A97A5]">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Priority Summary (progress indicators, no charts) */}
        <section className="bg-white border border-[#DCE3E8] rounded-[4px] shadow-[0_1px_2px_rgba(25,59,90,0.04)] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#263238]">Tickets by Priority</h3>
            <span className="text-xs font-mono text-[#718096] tabular-nums">{s?.total ?? 0} total</span>
          </div>
          <div className="space-y-4">
            {(data?.priorityBreakdown ?? []).map((row) => (
              <div key={row.priority} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <PriorityBadge priority={row.priority} />
                  <span className="font-mono text-[#37474F] tabular-nums">
                    {row.count}
                    {row.overdue > 0 && <span className="ml-1.5 text-[#9A2C2C]">({row.overdue} overdue)</span>}
                  </span>
                </div>
                <ProgressBar
                  value={row.count}
                  max={Math.max(1, s?.total ?? 1)}
                  tone={
                    row.priority === 'Critical'
                      ? 'red'
                      : row.priority === 'High'
                      ? 'amber'
                      : row.priority === 'Medium'
                      ? 'blue'
                      : 'slate'
                  }
                />
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Department-wise Summary */}
      <section className="bg-white border border-[#DCE3E8] rounded-[4px] shadow-[0_1px_2px_rgba(25,59,90,0.04)] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#DCE3E8]">
          <h3 className="text-sm font-semibold text-[#263238]">Department-Wise Ticket Summary</h3>
        </div>
        {loading ? (
          <TableSkeleton rows={4} cols={6} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F7F9FB] border-b border-[#DCE3E8] text-xs font-medium text-[#718096]">
                  <th className="py-3 px-5">Department</th>
                  <th className="py-3 px-4 text-right">Total</th>
                  <th className="py-3 px-4 text-right">Open</th>
                  <th className="py-3 px-4 text-right">Active</th>
                  <th className="py-3 px-4 text-right">Resolved</th>
                  <th className="py-3 px-4 text-right">Overdue</th>
                  <th className="py-3 px-5 min-w-[160px]">Volume Share</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAEFF3] text-sm">
                {(data?.departmentSummary ?? []).map((d) => (
                  <tr key={d.department_id} className="hover:bg-[#F7F9FB]">
                    <td className="py-3 px-5">
                      <span className="font-medium text-[#263238]">{d.department_name}</span>
                      <span className="ml-2 text-xs font-mono text-[#8A97A5]">{d.department_code}</span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-[#263238]">{d.total_tickets}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#37474F]">{d.open_tickets}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#286B83]">{d.active_tickets}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#1F6B4E]">{d.resolved_tickets}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      <span className={d.overdue_tickets > 0 ? 'text-[#9A2C2C] font-semibold' : 'text-[#8A97A5]'}>
                        {d.overdue_tickets}
                      </span>
                    </td>
                    <td className="py-3 px-5">
                      <ProgressBar value={d.total_tickets} max={maxDeptTickets} tone="blue" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Recent Tickets */}
      <section className="bg-white border border-[#DCE3E8] rounded-[4px] shadow-[0_1px_2px_rgba(25,59,90,0.04)] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#DCE3E8] flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[#263238]">Recently Submitted Tickets</h3>
          <button
            type="button"
            onClick={() => onNavigateTickets({ status: 'All' })}
            className="text-xs font-medium text-[#286B83] hover:underline cursor-pointer"
          >
            Manage all tickets
          </button>
        </div>
        {loading ? (
          <TableSkeleton rows={5} cols={6} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F7F9FB] border-b border-[#DCE3E8] text-xs font-medium text-[#718096]">
                  <th className="py-3 px-5 whitespace-nowrap">Ticket ID</th>
                  <th className="py-3 px-4 min-w-[220px]">Issue</th>
                  <th className="py-3 px-4 whitespace-nowrap">Priority</th>
                  <th className="py-3 px-4 whitespace-nowrap">Status</th>
                  <th className="py-3 px-4 whitespace-nowrap">Technician</th>
                  <th className="py-3 px-5 whitespace-nowrap text-right">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAEFF3] text-sm">
                {(data?.recentTickets ?? []).map((t) => (
                  <tr
                    key={t.id}
                    onClick={() => onSelectTicket(t.id)}
                    className="hover:bg-[#F6F9FB] cursor-pointer"
                  >
                    <td className="py-3 px-5 font-mono text-xs font-semibold text-[#286B83] whitespace-nowrap">{t.ticket_code}</td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-[#263238] line-clamp-1">{t.title}</div>
                      <div className="text-xs text-[#718096] mt-0.5">
                        {t.employee_name} · {t.department_code}
                        {t.is_overdue && <span className="ml-2 text-[#9A2C2C] font-medium">Overdue</span>}
                      </div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap"><PriorityBadge priority={t.priority} /></td>
                    <td className="py-3 px-4 whitespace-nowrap"><StatusBadge status={t.status} /></td>
                    <td className="py-3 px-4 text-xs text-[#37474F] whitespace-nowrap">{t.technician_name || 'Unassigned'}</td>
                    <td className="py-3 px-5 text-xs font-mono text-[#718096] text-right whitespace-nowrap tabular-nums">
                      {formatRelativeTime(t.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
