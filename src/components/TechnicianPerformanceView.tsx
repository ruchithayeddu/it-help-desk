import React, { useEffect, useState } from 'react';
import { apiRequest, formatDateTime, formatDurationHours } from '../lib/api';
import type { TechnicianSummary } from '../types/helpdesk';
import { AlertBanner, EmptyState, ProgressBar, RatingStars, StatCard } from './ui/Badges';

interface PerformanceResponse {
  summary: TechnicianSummary | null;
  feedbackList: Array<{
    id: number;
    ticket_id: number;
    ticket_code: string;
    ticket_title: string;
    employee_name: string;
    rating: number;
    comments: string | null;
    created_at: string;
  }>;
  byStatus: Array<{ status: string; count: number }>;
}

export function TechnicianPerformanceView({ onSelectTicket }: { onSelectTicket: (ticketId: number) => void }) {
  const [data, setData] = useState<PerformanceResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<PerformanceResponse>('/api/technician/performance')
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load performance metrics.'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <div className="p-8 text-sm text-[#718096]">Loading performance summary...</div>;
  }

  const s = data?.summary;
  const activeCount = (s?.assigned_count ?? 0) + (s?.in_progress_count ?? 0) + (s?.pending_count ?? 0);
  const totalHandled = activeCount + (s?.resolved_count ?? 0);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-[18px] font-semibold text-[#193B5A]">My Workload &amp; Performance</h2>
        <p className="mt-1 text-sm text-[#718096]">
          Live metrics computed from your assigned tickets, resolution timestamps, and employee ratings.
        </p>
      </div>

      {error && <AlertBanner kind="error" message={error} onDismiss={() => setError(null)} />}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Current Active Load" value={`${activeCount} / ${s?.max_concurrent_tickets ?? 10}`} meta={`Status: ${s?.availability_status ?? 'Available'}`} tone="blue" />
        <StatCard label="Tickets Resolved" value={s?.resolved_count ?? 0} meta={`${totalHandled} total handled`} tone="emerald" />
        <StatCard label="Avg Resolution Time" value={formatDurationHours(s?.avg_resolution_hours)} meta="Creation to resolved" />
        <StatCard
          label="Satisfaction Rating"
          value={s?.avg_rating ? `${s.avg_rating} / 5` : '—'}
          meta={`${s?.feedback_count ?? 0} employee reviews`}
          tone="amber"
        />
      </div>

      <section className="bg-white border border-[#DCE3E8] rounded-[4px] shadow-[0_1px_2px_rgba(25,59,90,0.04)] p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[#263238]">Capacity &amp; Status Breakdown</h3>
          <span className="text-xs font-mono text-[#718096] tabular-nums">
            {totalHandled > 0 ? `${Math.round(((s?.resolved_count ?? 0) / totalHandled) * 100)}% resolution rate` : 'No tickets yet'}
          </span>
        </div>

        <div className="space-y-3">
          {(data?.byStatus ?? []).length === 0 ? (
            <p className="text-sm text-[#718096]">No ticket history recorded yet.</p>
          ) : (
            data!.byStatus.map((row) => (
              <div key={row.status} className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="font-medium text-[#37474F]">{row.status}</span>
                  <span className="font-mono text-[#546270] tabular-nums">{row.count}</span>
                </div>
                <ProgressBar
                  value={row.count}
                  max={Math.max(1, totalHandled)}
                  tone={row.status === 'Resolved' || row.status === 'Closed' ? 'emerald' : row.status === 'Pending' ? 'amber' : 'blue'}
                />
              </div>
            ))
          )}
        </div>
      </section>

      <section className="bg-white border border-[#DCE3E8] rounded-[4px] shadow-[0_1px_2px_rgba(25,59,90,0.04)] overflow-hidden">
        <div className="px-6 py-4 border-b border-[#DCE3E8]">
          <h3 className="text-sm font-semibold text-[#263238]">Recent Employee Feedback</h3>
        </div>
        {!data || data.feedbackList.length === 0 ? (
          <EmptyState
            title="No feedback ratings yet"
            description="Employee satisfaction scores appear here once users review your resolved tickets."
          />
        ) : (
          <div className="divide-y divide-[#EAEFF3]">
            {data.feedbackList.map((fb) => (
              <div key={fb.id} className="p-5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectTicket(fb.ticket_id)}
                    className="text-sm font-medium text-[#286B83] hover:underline text-left cursor-pointer"
                  >
                    <span className="font-mono mr-2">{fb.ticket_code}</span>
                    {fb.ticket_title}
                  </button>
                  <RatingStars rating={fb.rating} />
                </div>
                <p className="text-sm text-[#37474F]">{fb.comments || 'No written comment.'}</p>
                <p className="text-xs text-[#8A97A5] font-mono">
                  {fb.employee_name} · {formatDateTime(fb.created_at)}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
