import React, { useEffect, useState } from 'react';
import { ArrowLeft, Download, FileText, Printer } from 'lucide-react';
import { apiRequest, downloadAuthenticatedFile, formatDateTime, formatDurationHours } from '../lib/api';
import type { TechnicianSummary, TicketPriority } from '../types/helpdesk';
import { AlertBanner, PriorityBadge, ProgressBar, RatingStars } from './ui/Badges';

interface ReportsResponse {
  technicians: TechnicianSummary[];
  byCategory: Array<{ category: string; total: number; resolved: number; overdue: number }>;
  byDepartment: Array<{
    department_name: string;
    department_code: string;
    total: number;
    open_count: number;
    active_count: number;
    resolved_count: number;
    overdue_count: number;
  }>;
  byPriority: Array<{ priority: TicketPriority; count: number; overdue: number }>;
  recentFeedback: Array<{
    id: number;
    ticket_id: number;
    ticket_code: string;
    ticket_title: string;
    employee_name: string;
    technician_name: string | null;
    rating: number;
    comments: string | null;
    created_at: string;
  }>;
  avgResolutionHours: number | null;
}

function escapeHtml(value: string | number | null | undefined): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildPrintableHtml(data: ReportsResponse, generatedAt: string): string {
  const totalTickets = data.byPriority.reduce((acc, p) => acc + p.count, 0);
  const totalOverdue = data.byPriority.reduce((acc, p) => acc + p.overdue, 0);
  const maxCat = Math.max(1, ...data.byCategory.map((c) => c.total));

  const categoryRows = data.byCategory
    .map((c) => {
      const pct = Math.round((c.total / maxCat) * 100);
      return `
        <div class="bar-row">
          <div class="bar-head">
            <span class="fw-600">${escapeHtml(c.category)}</span>
            <span class="mono">${c.total} total &middot; ${c.resolved} resolved${c.overdue > 0 ? ` <span class="danger">(${c.overdue} overdue)</span>` : ''}</span>
          </div>
          <div class="bar-track"><div class="bar-fill" style="width:${pct}%;background:#286B83;"></div></div>
        </div>`;
    })
    .join('');

  const priorityColors: Record<TicketPriority, string> = {
    Critical: '#B91C1C',
    High: '#B45309',
    Medium: '#286B83',
    Low: '#64748B',
  };

  const priorityRows = data.byPriority
    .map((p) => {
      const pct = totalTickets > 0 ? Math.round((p.count / totalTickets) * 100) : 0;
      return `
        <div class="bar-row">
          <div class="bar-head">
            <span class="fw-600">${escapeHtml(p.priority)}</span>
            <span class="mono">${p.count} (${pct}%)${p.overdue > 0 ? ` <span class="danger">&middot; ${p.overdue} overdue</span>` : ''}</span>
          </div>
          <div class="bar-track"><div class="bar-fill" style="width:${pct}%;background:${priorityColors[p.priority]};"></div></div>
        </div>`;
    })
    .join('');

  const deptRows = data.byDepartment
    .map(
      (d) => `
        <tr>
          <td><strong>${escapeHtml(d.department_name)}</strong> <span class="muted mono">(${escapeHtml(d.department_code)})</span></td>
          <td class="num mono">${d.total}</td>
          <td class="num mono">${d.open_count}</td>
          <td class="num mono">${d.active_count}</td>
          <td class="num mono success">${d.resolved_count}</td>
          <td class="num mono ${d.overdue_count > 0 ? 'danger' : ''}">${d.overdue_count}</td>
        </tr>`
    )
    .join('');

  const techRows = data.technicians
    .map(
      (t) => `
        <tr>
          <td><strong>${escapeHtml(t.full_name)}</strong><div class="muted small">${escapeHtml(t.specialization)}</div></td>
          <td>${escapeHtml(t.skill_level)}</td>
          <td class="num mono">${t.assigned_count + t.in_progress_count + t.pending_count}</td>
          <td class="num mono success">${t.resolved_count}</td>
          <td class="num mono">${escapeHtml(formatDurationHours(t.avg_resolution_hours))}</td>
          <td class="num mono">${t.avg_rating ? `${escapeHtml(t.avg_rating)} / 5 (${t.feedback_count})` : '&mdash;'}</td>
        </tr>`
    )
    .join('');

  const feedbackRows = data.recentFeedback.length
    ? data.recentFeedback
        .map(
          (fb) => `
            <div class="fb-item">
              <div class="fb-head">
                <span><strong class="mono">${escapeHtml(fb.ticket_code)}</strong> ${escapeHtml(fb.ticket_title)}</span>
                <span class="mono fw-600">${fb.rating} / 5</span>
              </div>
              <p>${escapeHtml(fb.comments || 'No comment.')}</p>
              <div class="muted small mono">By ${escapeHtml(fb.employee_name)} &middot; Technician: ${escapeHtml(fb.technician_name || 'Unassigned')} &middot; ${escapeHtml(formatDateTime(fb.created_at))}</div>
            </div>`
        )
        .join('')
    : '<p class="muted">No feedback entries submitted yet.</p>';

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>IT Helpdesk System Efficiency Report</title>
  <style>
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    body { margin: 0; font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; color: #263238; background: #F3F6F8; line-height: 1.45; font-size: 13px; }
    .toolbar { background: #193B5A; color: #FFFFFF; padding: 12px 24px; display: flex; justify-content: space-between; align-items: center; gap: 12px; }
    .toolbar button { background: #319B91; color: #FFFFFF; border: 0; border-radius: 4px; padding: 8px 14px; font-weight: 600; cursor: pointer; font-size: 13px; }
    .sheet { max-width: 960px; margin: 20px auto; background: #FFFFFF; border: 1px solid #DCE3E8; border-radius: 4px; padding: 28px 32px; }
    .report-header { border-bottom: 2px solid #193B5A; padding-bottom: 14px; margin-bottom: 20px; display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; }
    .report-header h1 { margin: 0; font-size: 20px; color: #193B5A; }
    .report-header p { margin: 4px 0 0; color: #718096; font-size: 12px; }
    .kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 22px; }
    .kpi { border: 1px solid #DCE3E8; border-radius: 4px; padding: 12px 14px; }
    .kpi-label { font-size: 11px; color: #718096; margin-bottom: 4px; }
    .kpi-value { font-size: 18px; font-weight: 700; color: #193B5A; font-family: ui-monospace, SFMono-Regular, monospace; }
    .two-col { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 20px; }
    .section { border: 1px solid #DCE3E8; border-radius: 4px; padding: 16px; margin-bottom: 18px; break-inside: avoid; page-break-inside: avoid; }
    .section h2 { margin: 0 0 12px; font-size: 13px; color: #193B5A; text-transform: uppercase; letter-spacing: 0.03em; }
    .bar-row { margin-bottom: 10px; }
    .bar-head { display: flex; justify-content: space-between; font-size: 12px; margin-bottom: 4px; }
    .bar-track { height: 7px; background: #EAEFF3; border-radius: 2px; overflow: hidden; }
    .bar-fill { height: 100%; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th, td { border-bottom: 1px solid #EAEFF3; padding: 8px 6px; text-align: left; vertical-align: top; }
    th { background: #F7F9FB; color: #718096; font-weight: 600; font-size: 11px; }
    .num { text-align: right; }
    .mono { font-family: ui-monospace, SFMono-Regular, monospace; font-variant-numeric: tabular-nums; }
    .muted { color: #718096; }
    .small { font-size: 11px; }
    .fw-600 { font-weight: 600; }
    .success { color: #1F6B4E; font-weight: 600; }
    .danger { color: #9A2C2C; font-weight: 600; }
    .fb-item { padding: 10px 0; border-bottom: 1px solid #EAEFF3; break-inside: avoid; }
    .fb-item:last-child { border-bottom: 0; }
    .fb-head { display: flex; justify-content: space-between; gap: 8px; margin-bottom: 4px; }
    .fb-item p { margin: 0 0 4px; }
    @media print {
      @page { margin: 12mm; }
      body { background: #FFFFFF; }
      .toolbar { display: none !important; }
      .sheet { border: 0; margin: 0; padding: 0; max-width: none; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <div><strong>IT Helpdesk Report</strong> &middot; Ready to print or save as PDF</div>
    <button type="button" onclick="window.print()">Print / Save as PDF</button>
  </div>
  <div class="sheet">
    <div class="report-header">
      <div>
        <h1>IT Helpdesk &amp; Ticket Resolution Report</h1>
        <p>System Efficiency, SLA Adherence, Department Summary &amp; Technician Performance</p>
      </div>
      <div class="muted mono small">Generated: ${escapeHtml(generatedAt)}</div>
    </div>

    <div class="kpi-grid">
      <div class="kpi"><div class="kpi-label">Total Tickets</div><div class="kpi-value">${totalTickets}</div></div>
      <div class="kpi"><div class="kpi-label">Overdue Tickets</div><div class="kpi-value ${totalOverdue > 0 ? 'danger' : ''}">${totalOverdue}</div></div>
      <div class="kpi"><div class="kpi-label">Avg Resolution Time</div><div class="kpi-value">${escapeHtml(formatDurationHours(data.avgResolutionHours))}</div></div>
      <div class="kpi"><div class="kpi-label">Categories Tracked</div><div class="kpi-value">${data.byCategory.length}</div></div>
    </div>

    <div class="two-col">
      <div class="section"><h2>Tickets by Category</h2>${categoryRows}</div>
      <div class="section"><h2>Priority Distribution</h2>${priorityRows}</div>
    </div>

    <div class="section">
      <h2>Department-wise Summary</h2>
      <table>
        <thead><tr><th>Department</th><th class="num">Total</th><th class="num">Open</th><th class="num">Active</th><th class="num">Resolved</th><th class="num">Overdue</th></tr></thead>
        <tbody>${deptRows}</tbody>
      </table>
    </div>

    <div class="section">
      <h2>Technician Performance Summary</h2>
      <table>
        <thead><tr><th>Technician</th><th>Skill Level</th><th class="num">Active</th><th class="num">Resolved</th><th class="num">Avg Resolution</th><th class="num">Avg Rating</th></tr></thead>
        <tbody>${techRows}</tbody>
      </table>
    </div>

    <div class="section">
      <h2>Employee Feedback Log</h2>
      ${feedbackRows}
    </div>
  </div>
</body>
</html>`;
}

export function AdminReportsView({ onSelectTicket }: { onSelectTicket: (ticketId: number) => void }) {
  const [data, setData] = useState<ReportsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [printPreview, setPrintPreview] = useState(false);

  useEffect(() => {
    apiRequest<ReportsResponse>('/api/admin/reports')
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to generate reports.'))
      .finally(() => setLoading(false));
  }, []);

  async function handleExportCsv() {
    setExporting(true);
    setError(null);
    try {
      await downloadAuthenticatedFile('/api/admin/reports/export', 'it-helpdesk-tickets-report.csv');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'CSV export failed.');
    } finally {
      setExporting(false);
    }
  }

  function handleDownloadPrintableHtml() {
    if (!data) return;
    const generatedAt = new Date().toLocaleString();
    const html = buildPrintableHtml(data, generatedAt);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'it-helpdesk-report.html';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  if (loading) {
    return <div className="p-8 text-sm text-[#718096]">Generating live database reports...</div>;
  }

  const maxCat = Math.max(1, ...(data?.byCategory.map((c) => c.total) ?? [1]));
  const totalTickets = (data?.byPriority ?? []).reduce((a, b) => a + b.count, 0);
  const totalOverdue = (data?.byPriority ?? []).reduce((a, b) => a + b.overdue, 0);
  const generatedLabel = new Date().toLocaleString();

  return (
    <div className="space-y-6">
      {/* Screen Header */}
      {!printPreview ? (
        <div className="flex flex-wrap items-end justify-between gap-4 no-print">
          <div>
            <h2 className="text-[18px] font-semibold text-[#193B5A]">Reports &amp; System Efficiency</h2>
            <p className="mt-1 text-sm text-[#718096]">
              Live SQL summaries across technicians, departments, categories, SLA adherence, and employee satisfaction.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setPrintPreview(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium bg-white border border-[#CBD5DC] hover:bg-[#F3F6F8] text-[#263238] rounded-[4px] cursor-pointer"
            >
              <Printer size={15} /> Print Report
            </button>
            <button
              type="button"
              disabled={exporting}
              onClick={() => void handleExportCsv()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium bg-[#193B5A] hover:bg-[#132F48] disabled:opacity-60 text-white rounded-[4px] cursor-pointer"
            >
              <Download size={15} /> {exporting ? 'Exporting...' : 'Export CSV'}
            </button>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-[#DCE3E8] rounded-[4px] p-4 flex flex-wrap items-center justify-between gap-3 no-print">
          <div>
            <h2 className="text-[15px] font-semibold text-[#193B5A]">Report Preview</h2>
            <p className="text-xs text-[#718096]">
              Review the formatted report below or download a standalone HTML copy to open in your browser.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setPrintPreview(false)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium bg-white border border-[#CBD5DC] hover:bg-[#F3F6F8] text-[#263238] rounded-[4px] cursor-pointer"
            >
              <ArrowLeft size={14} /> Back
            </button>
            <button
              type="button"
              onClick={handleDownloadPrintableHtml}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-sm font-medium bg-[#193B5A] hover:bg-[#132F48] text-white rounded-[4px] cursor-pointer"
            >
              <FileText size={14} /> Download Printable HTML
            </button>
          </div>
        </div>
      )}

      {error && (
        <div className="no-print">
          <AlertBanner kind="error" message={error} onDismiss={() => setError(null)} />
        </div>
      )}

      {/* Printable Report Header (visible in print preview and when printing) */}
      <div className={`${printPreview ? 'block' : 'print-only'} bg-white border-b-2 border-[#193B5A] pb-4 pt-2 px-1 flex flex-wrap items-end justify-between gap-4`}>
        <div>
          <h1 className="text-[20px] font-semibold text-[#193B5A]">
            IT Helpdesk &amp; Ticket Resolution Report
          </h1>
          <p className="text-xs text-[#718096] mt-0.5">
            System Efficiency, SLA Adherence, Department Summary &amp; Technician Performance
          </p>
        </div>
        <div className="text-xs font-mono text-[#718096]">Generated: {generatedLabel}</div>
      </div>

      {/* Summary highlight row */}
      <div className={`grid grid-cols-1 gap-4 ${printPreview ? 'sm:grid-cols-4' : 'sm:grid-cols-3'}`}>
        <div className="bg-white border border-[#DCE3E8] rounded-[4px] shadow-[0_1px_2px_rgba(25,59,90,0.04)] p-5 print-avoid-break">
          <p className="text-xs font-medium text-[#718096]">Total Tickets</p>
          <p className="mt-1.5 text-[22px] font-semibold font-mono text-[#193B5A] tabular-nums">
            {totalTickets}
          </p>
        </div>
        <div className="bg-white border border-[#DCE3E8] rounded-[4px] shadow-[0_1px_2px_rgba(25,59,90,0.04)] p-5 print-avoid-break">
          <p className="text-xs font-medium text-[#718096]">System Avg Resolution Time</p>
          <p className="mt-1.5 text-[22px] font-semibold font-mono text-[#193B5A] tabular-nums">
            {formatDurationHours(data?.avgResolutionHours)}
          </p>
        </div>
        <div className="bg-white border border-[#DCE3E8] rounded-[4px] shadow-[0_1px_2px_rgba(25,59,90,0.04)] p-5 print-avoid-break">
          <p className="text-xs font-medium text-[#718096]">
            {printPreview ? 'Overdue Tickets' : 'Categories Tracked'}
          </p>
          <p
            className={`mt-1.5 text-[22px] font-semibold font-mono tabular-nums ${
              printPreview && totalOverdue > 0 ? 'text-[#9A2C2C]' : 'text-[#286B83]'
            }`}
          >
            {printPreview ? totalOverdue : data?.byCategory.length ?? 0}
          </p>
        </div>
        {printPreview && (
          <div className="bg-white border border-[#DCE3E8] rounded-[4px] shadow-[0_1px_2px_rgba(25,59,90,0.04)] p-5 print-avoid-break">
            <p className="text-xs font-medium text-[#718096]">Categories Tracked</p>
            <p className="mt-1.5 text-[22px] font-semibold font-mono text-[#286B83] tabular-nums">
              {data?.byCategory.length ?? 0}
            </p>
          </div>
        )}
      </div>

      {/* Category & Priority Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        <section className="bg-white border border-[#DCE3E8] rounded-[4px] shadow-[0_1px_2px_rgba(25,59,90,0.04)] p-6 space-y-4">
          <h3 className="text-sm font-semibold text-[#263238]">Tickets by Category</h3>
          <div className="space-y-3.5">
            {(data?.byCategory ?? []).map((c) => (
              <div key={c.category} className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="font-medium text-[#263238]">{c.category}</span>
                  <span className="font-mono text-[#546270] tabular-nums">
                    {c.total} total · {c.resolved} resolved
                    {c.overdue > 0 && <span className="text-[#9A2C2C] ml-1">({c.overdue} overdue)</span>}
                  </span>
                </div>
                <ProgressBar value={c.total} max={maxCat} tone="blue" />
              </div>
            ))}
          </div>
        </section>

        <section className="bg-white border border-[#DCE3E8] rounded-[4px] shadow-[0_1px_2px_rgba(25,59,90,0.04)] p-6 space-y-4">
          <h3 className="text-sm font-semibold text-[#263238]">Priority Distribution</h3>
          <div className="space-y-3.5">
            {(data?.byPriority ?? []).map((p) => {
              const denom = totalTickets || 1;
              return (
                <div key={p.priority} className="space-y-1.5">
                  <div className="flex justify-between items-center text-xs">
                    <PriorityBadge priority={p.priority} />
                    <span className="font-mono text-[#546270] tabular-nums">
                      {p.count} ({Math.round((p.count / denom) * 100)}%)
                      {p.overdue > 0 && <span className="text-[#9A2C2C] ml-1">· {p.overdue} overdue</span>}
                    </span>
                  </div>
                  <ProgressBar
                    value={p.count}
                    max={denom}
                    tone={p.priority === 'Critical' ? 'red' : p.priority === 'High' ? 'amber' : p.priority === 'Medium' ? 'blue' : 'slate'}
                  />
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Department-wise Summary */}
      <section className="bg-white border border-[#DCE3E8] rounded-[4px] shadow-[0_1px_2px_rgba(25,59,90,0.04)] overflow-hidden">
        <div className="px-6 py-4 border-b border-[#DCE3E8]">
          <h3 className="text-sm font-semibold text-[#263238]">Department-wise Ticket Summary</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F7F9FB] border-b border-[#DCE3E8] text-xs font-medium text-[#718096]">
                <th className="py-3 px-6">Department</th>
                <th className="py-3 px-4 text-right">Total</th>
                <th className="py-3 px-4 text-right">Open</th>
                <th className="py-3 px-4 text-right">Active</th>
                <th className="py-3 px-4 text-right">Resolved</th>
                <th className="py-3 px-6 text-right">Overdue</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAEFF3] text-sm">
              {(data?.byDepartment ?? []).map((d) => (
                <tr key={d.department_code}>
                  <td className="py-3 px-6">
                    <span className="font-medium text-[#263238]">{d.department_name}</span>
                    <span className="ml-2 text-xs font-mono text-[#718096]">({d.department_code})</span>
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-[#263238]">{d.total}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-[#286B83]">{d.open_count}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-[#8A5A10]">{d.active_count}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-[#1F6B4E] font-medium">{d.resolved_count}</td>
                  <td className={`py-3 px-6 text-right font-mono tabular-nums ${d.overdue_count > 0 ? 'text-[#9A2C2C] font-semibold' : 'text-[#546270]'}`}>
                    {d.overdue_count}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Technician Performance Report */}
      <section className="bg-white border border-[#DCE3E8] rounded-[4px] shadow-[0_1px_2px_rgba(25,59,90,0.04)] overflow-hidden">
        <div className="px-6 py-4 border-b border-[#DCE3E8]">
          <h3 className="text-sm font-semibold text-[#263238]">Technician Performance Summary</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F7F9FB] border-b border-[#DCE3E8] text-xs font-medium text-[#718096]">
                <th className="py-3 px-6">Technician</th>
                <th className="py-3 px-4">Skill Level</th>
                <th className="py-3 px-4 text-right">Active</th>
                <th className="py-3 px-4 text-right">Resolved</th>
                <th className="py-3 px-4 text-right">Avg Resolution</th>
                <th className="py-3 px-6 text-right">Avg Rating</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAEFF3] text-sm">
              {(data?.technicians ?? []).map((t) => (
                <tr key={t.id}>
                  <td className="py-3 px-6">
                    <div className="font-medium text-[#263238]">{t.full_name}</div>
                    <div className="text-xs text-[#718096]">{t.specialization}</div>
                  </td>
                  <td className="py-3 px-4 text-xs text-[#546270] whitespace-nowrap">{t.skill_level}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-[#286B83]">
                    {t.assigned_count + t.in_progress_count + t.pending_count}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-[#1F6B4E] font-medium">{t.resolved_count}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-[#37474F] whitespace-nowrap">
                    {formatDurationHours(t.avg_resolution_hours)}
                  </td>
                  <td className="py-3 px-6 text-right whitespace-nowrap">
                    {t.avg_rating ? `${t.avg_rating} / 5 (${t.feedback_count})` : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Recent Feedback Log */}
      <section className="bg-white border border-[#DCE3E8] rounded-[4px] shadow-[0_1px_2px_rgba(25,59,90,0.04)] overflow-hidden">
        <div className="px-6 py-4 border-b border-[#DCE3E8]">
          <h3 className="text-sm font-semibold text-[#263238]">Employee Feedback Log</h3>
        </div>
        <div className="divide-y divide-[#EAEFF3]">
          {(data?.recentFeedback ?? []).length === 0 ? (
            <p className="p-6 text-sm text-[#718096]">No feedback entries submitted yet.</p>
          ) : (
            data!.recentFeedback.map((fb) => (
              <div key={fb.id} className="px-6 py-4 space-y-1.5 print-avoid-break">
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
                <p className="text-sm text-[#37474F]">{fb.comments || 'No comment.'}</p>
                <p className="text-xs text-[#718096] font-mono">
                  By {fb.employee_name} · Technician: {fb.technician_name || 'Unassigned'} · {formatDateTime(fb.created_at)}
                </p>
              </div>
            ))
          )}
        </div>
      </section>

      {/* XAMPP package card hidden in print preview and print output */}
      {!printPreview && (
        <section className="bg-white border border-[#DCE3E8] rounded-[4px] shadow-[0_1px_2px_rgba(25,59,90,0.04)] p-5 flex flex-wrap items-center justify-between gap-3 no-print">
          <div>
            <p className="text-xs font-medium text-[#718096]">XAMPP Delivery Package</p>
            <p className="text-sm text-[#263238] mt-0.5">Complete PHP 8 + MySQL + Bootstrap 5 source archive for local deployment.</p>
          </div>
          <a
            href="/api/xampp-package/download"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-[#286B83] border border-[#B7CDD6] hover:bg-[#EDF4F7] rounded-[4px]"
          >
            <Download size={15} /> Download PHP + MySQL ZIP
          </a>
        </section>
      )}
    </div>
  );
}
