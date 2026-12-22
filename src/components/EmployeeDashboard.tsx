import React, { useEffect, useState } from 'react';
import { PlusCircle } from 'lucide-react';
import { apiRequest, formatRelativeTime } from '../lib/api';
import type { EmployeeDashboardData, User } from '../types/helpdesk';
import { AlertBanner, EmptyState, PriorityBadge, ProgressBar, StatCard, StatusBadge, TableSkeleton } from './ui/Badges';

interface EmployeeDashboardProps {
  user: User;
  onCreateTicket: () => void;
  onViewAll: (status?: string) => void;
  onSelectTicket: (ticketId: number) => void;
  refreshToken: number;
}

export function EmployeeDashboard({
  user,
  onCreateTicket,
  onViewAll,
  onSelectTicket,
  refreshToken,
}: EmployeeDashboardProps) {
  const [data, setData] = useState<EmployeeDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    apiRequest<EmployeeDashboardData>('/api/dashboard/employee')
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load dashboard.'))
      .finally(() => setLoading(false));
  }, [refreshToken]);

  const stats = data?.stats;
  const resolvedPlusClosed = (stats?.resolved ?? 0) + (stats?.closed ?? 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-[18px] font-semibold text-[#193B5A]">Welcome back, {user.full_name}</h2>
          <p className="mt-1 text-sm text-[#718096]">
            {user.department_name ? `${user.department_name} · ` : ''}Track your IT support requests and resolution status.
          </p>
        </div>
        <button
          type="button"
          onClick={onCreateTicket}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-[#193B5A] hover:bg-[#132F48] text-white rounded-[4px] transition-colors cursor-pointer whitespace-nowrap"
        >
          <PlusCircle size={16} /> Submit New Ticket
        </button>
      </div>

      {error && <AlertBanner kind="error" message={error} onDismiss={() => setError(null)} />}

      {/* Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Total Submitted"
          value={stats?.total ?? 0}
          meta="All time tickets"
          onClick={() => onViewAll('All')}
        />
        <StatCard
          label="Open / Assigned"
          value={stats?.open ?? 0}
          meta="Awaiting work"
          tone="blue"
          onClick={() => onViewAll('Open')}
        />
        <StatCard
          label="In Progress"
          value={stats?.in_progress ?? 0}
          meta={`${stats?.pending ?? 0} pending action`}
          tone="amber"
          onClick={() => onViewAll('In Progress')}
        />
        <StatCard
          label="Resolved & Closed"
          value={resolvedPlusClosed}
          meta={`${stats?.resolved ?? 0} awaiting feedback`}
          tone="emerald"
          onClick={() => onViewAll('Resolved')}
        />
      </div>

      {/* Resolution progress summary */}
      {stats && stats.total > 0 && (
        <section className="bg-white border border-[#DCE3E8] rounded-[4px] shadow-[0_1px_2px_rgba(25,59,90,0.04)] p-5 space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-[#263238]">Overall Resolution Progress</span>
            <span className="font-mono text-[#546270] tabular-nums">
              {resolvedPlusClosed} of {stats.total} completed ({Math.round((resolvedPlusClosed / stats.total) * 100)}%)
            </span>
          </div>
          <ProgressBar value={resolvedPlusClosed} max={stats.total} tone="emerald" />
        </section>
      )}

      {/* Recent Tickets Table */}
      <section className="bg-white border border-[#DCE3E8] rounded-[4px] shadow-[0_1px_2px_rgba(25,59,90,0.04)] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#DCE3E8] flex items-center justify-between gap-4">
          <h3 className="text-sm font-semibold text-[#263238]">Recent Tickets</h3>
          <button
            type="button"
            onClick={() => onViewAll('All')}
            className="text-xs font-medium text-[#286B83] hover:underline cursor-pointer"
          >
            View all tickets
          </button>
        </div>

        {loading ? (
          <TableSkeleton rows={5} cols={5} />
        ) : !data || data.recentTickets.length === 0 ? (
          <EmptyState
            title="You have not submitted any tickets yet"
            description="When you encounter a hardware, software, network, or account access issue, submit a ticket for rapid IT assistance."
            action={
              <button
                type="button"
                onClick={onCreateTicket}
                className="px-4 py-2 text-xs font-medium bg-[#193B5A] hover:bg-[#132F48] text-white rounded-[4px] cursor-pointer"
              >
                Submit Your First Ticket
              </button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F7F9FB] border-b border-[#DCE3E8] text-xs font-medium text-[#718096]">
                  <th className="py-3 px-5 whitespace-nowrap">Ticket ID</th>
                  <th className="py-3 px-4 min-w-[240px]">Issue</th>
                  <th className="py-3 px-4 whitespace-nowrap">Priority</th>
                  <th className="py-3 px-4 whitespace-nowrap">Status</th>
                  <th className="py-3 px-4 whitespace-nowrap">Technician</th>
                  <th className="py-3 px-5 whitespace-nowrap text-right">Updated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAEFF3] text-sm">
                {data.recentTickets.map((t) => (
                  <tr
                    key={t.id}
                    onClick={() => onSelectTicket(t.id)}
                    className="hover:bg-[#F6F9FB] transition-colors cursor-pointer"
                  >
                    <td className="py-3 px-5 font-mono text-xs font-semibold text-[#286B83] whitespace-nowrap tabular-nums">
                      {t.ticket_code}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-[#263238] line-clamp-1">{t.title}</div>
                      <div className="text-xs text-[#718096] mt-0.5">{t.category}</div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <PriorityBadge priority={t.priority} />
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <StatusBadge status={t.status} />
                    </td>
                    <td className="py-3 px-4 text-xs text-[#37474F] whitespace-nowrap">
                      {t.technician_name || 'Unassigned'}
                    </td>
                    <td className="py-3 px-5 text-xs font-mono text-[#718096] whitespace-nowrap text-right tabular-nums">
                      {formatRelativeTime(t.updated_at)}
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
