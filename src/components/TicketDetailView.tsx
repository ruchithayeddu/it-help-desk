import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Clock,
  Download,
  Paperclip,
  RefreshCcw,
  Save,
  Star,
  UserPlus,
} from 'lucide-react';
import {
  apiRequest,
  downloadAuthenticatedFile,
  formatDateTime,
  formatFileSize,
} from '../lib/api';
import {
  TICKET_PRIORITIES,
  TICKET_STATUSES,
  type TechnicianSummary,
  type TicketDetailResponse,
  type TicketPriority,
  type TicketStatus,
  type User,
} from '../types/helpdesk';
import { AlertBanner, PriorityBadge, RatingStars, StatusBadge } from './ui/Badges';

interface TicketDetailViewProps {
  ticketId: number;
  user: User;
  onBack: () => void;
  onTicketUpdated: () => void;
}

export function TicketDetailView({ ticketId, user, onBack, onTicketUpdated }: TicketDetailViewProps) {
  const [detail, setDetail] = useState<TicketDetailResponse | null>(null);
  const [technicians, setTechnicians] = useState<TechnicianSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Admin assignment form
  const [assignTechId, setAssignTechId] = useState('');
  const [assignNotes, setAssignNotes] = useState('');

  // Tech / Admin status update form
  const [editStatus, setEditStatus] = useState<TicketStatus>('Open');
  const [editPriority, setEditPriority] = useState<TicketPriority>('Medium');
  const [troubleNotes, setTroubleNotes] = useState('');
  const [resolutionNotes, setResolutionNotes] = useState('');
  const [updateNote, setUpdateNote] = useState('');

  // Employee reopen form
  const [showReopen, setShowReopen] = useState(false);
  const [reopenReason, setReopenReason] = useState('');

  // Employee feedback form
  const [rating, setRating] = useState(5);
  const [feedbackComments, setFeedbackComments] = useState('');

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<TicketDetailResponse>(`/api/tickets/${ticketId}`);
      setDetail(res);
      setEditStatus(res.ticket.status);
      setEditPriority(res.ticket.priority);
      setTroubleNotes(res.ticket.troubleshooting_notes ?? '');
      setResolutionNotes(res.ticket.resolution_notes ?? '');
      setAssignTechId(res.ticket.assigned_technician_id ? String(res.ticket.assigned_technician_id) : '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load ticket details.');
    } finally {
      setLoading(false);
    }
  }, [ticketId]);

  useEffect(() => {
    void loadDetail();
    if (user.role === 'admin') {
      apiRequest<{ technicians: TechnicianSummary[] }>('/api/admin/technicians')
        .then((res) => setTechnicians(res.technicians))
        .catch(() => {});
    }
  }, [loadDetail, user.role]);

  async function handleAssign(e: React.FormEvent) {
    e.preventDefault();
    if (!assignTechId) return;
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      await apiRequest(`/api/tickets/${ticketId}/assign`, {
        method: 'POST',
        body: { technician_id: Number(assignTechId), notes: assignNotes.trim() },
      });
      setAssignNotes('');
      setSuccess('Ticket assignment saved and notifications sent.');
      await loadDetail();
      onTicketUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to assign ticket.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAccept() {
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      await apiRequest(`/api/tickets/${ticketId}/accept`, { method: 'POST' });
      setSuccess('You have taken ownership of this ticket.');
      await loadDetail();
      onTicketUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to accept ticket.');
    } finally {
      setBusy(false);
    }
  }

  async function handleUpdateTicket(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    if (editStatus === 'Resolved' && resolutionNotes.trim().length < 15) {
      setError('Please enter a detailed resolution description (minimum 15 characters) before marking Resolved.');
      return;
    }
    setBusy(true);
    try {
      await apiRequest(`/api/tickets/${ticketId}`, {
        method: 'PATCH',
        body: {
          status: editStatus,
          priority: editPriority,
          troubleshooting_notes: troubleNotes.trim(),
          resolution_notes: resolutionNotes.trim(),
          notes: updateNote.trim(),
        },
      });
      setUpdateNote('');
      setSuccess('Ticket updated and audit history recorded.');
      await loadDetail();
      onTicketUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update ticket.');
    } finally {
      setBusy(false);
    }
  }

  async function handleReopen(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    if (reopenReason.trim().length < 10) {
      setError('Please provide at least 10 characters explaining why the ticket should be reopened.');
      return;
    }
    setBusy(true);
    try {
      await apiRequest(`/api/tickets/${ticketId}/reopen`, {
        method: 'POST',
        body: { reason: reopenReason.trim() },
      });
      setReopenReason('');
      setShowReopen(false);
      setSuccess('Ticket has been reopened and the IT team has been notified.');
      await loadDetail();
      onTicketUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reopen ticket.');
    } finally {
      setBusy(false);
    }
  }

  async function handleFeedback(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      await apiRequest(`/api/tickets/${ticketId}/feedback`, {
        method: 'POST',
        body: { rating, comments: feedbackComments.trim() },
      });
      setSuccess('Thank you! Your resolution feedback has been recorded.');
      await loadDetail();
      onTicketUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit feedback.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDownloadAttachment() {
    if (!detail?.ticket.attachment_name) return;
    try {
      await downloadAuthenticatedFile(`/api/tickets/${ticketId}/attachment`, detail.ticket.attachment_name);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to download attachment.');
    }
  }

  if (loading) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="h-7 w-48 bg-[#E2E8EE] rounded" />
        <div className="h-64 bg-white border border-[#DCE3E8] rounded-[4px] shadow-[0_1px_2px_rgba(25,59,90,0.04)]" />
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="space-y-4">
        <button type="button" onClick={onBack} className="inline-flex items-center gap-1.5 text-sm text-[#286B83] hover:underline cursor-pointer">
          <ArrowLeft size={15} /> Back to Tickets
        </button>
        <AlertBanner kind="error" message={error || 'Ticket not found.'} />
      </div>
    );
  }

  const { ticket, history, assignments, feedback } = detail;
  const canTechEdit =
    user.role === 'admin' ||
    (user.role === 'technician' && ticket.assigned_technician_id === user.technician_id);
  const canTechAccept =
    user.role === 'technician' && ticket.assigned_technician_id === null && ticket.status === 'Open';
  const canEmployeeReopen =
    user.role === 'employee' && ticket.status === 'Resolved' && ticket.reopen_count < 2;
  const canEmployeeFeedback =
    user.role === 'employee' && ['Resolved', 'Closed'].includes(ticket.status) && !feedback;

  const allowedStatuses =
    user.role === 'admin'
      ? TICKET_STATUSES
      : TICKET_STATUSES.filter((s) => s !== 'Closed');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#718096] hover:text-[#286B83] cursor-pointer"
          >
            <ArrowLeft size={14} /> Back to list
          </button>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="font-mono text-sm font-semibold text-[#286B83]">{ticket.ticket_code}</span>
            <StatusBadge status={ticket.status} />
            <PriorityBadge priority={ticket.priority} />
            {ticket.is_overdue && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium bg-[#FBECEC] text-[#9A2C2C] border border-[#EBC6C6] rounded">
                <Clock size={12} /> Overdue SLA
              </span>
            )}
          </div>
          <h2 className="text-[18px] font-semibold text-[#193B5A]">{ticket.title}</h2>
        </div>

        <div className="flex items-center gap-2.5">
          {canTechAccept && (
            <button
              type="button"
              disabled={busy}
              onClick={handleAccept}
              className="px-4 py-2 text-sm font-medium bg-[#193B5A] hover:bg-[#132F48] text-white rounded-[4px] cursor-pointer"
            >
              Accept Ownership
            </button>
          )}
          {canEmployeeReopen && (
            <button
              type="button"
              onClick={() => setShowReopen((v) => !v)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium bg-white border border-[#CBD5DC] hover:bg-[#F3F6F8] text-[#263238] rounded-[4px] cursor-pointer"
            >
              <RefreshCcw size={14} /> Reopen Ticket
            </button>
          )}
        </div>
      </div>

      {error && <AlertBanner kind="error" message={error} onDismiss={() => setError(null)} />}
      {success && <AlertBanner kind="success" message={success} onDismiss={() => setSuccess(null)} />}

      {/* Reopen Form */}
      {showReopen && canEmployeeReopen && (
        <form onSubmit={handleReopen} className="bg-[#FEF6E7] border border-[#F0DBB0] rounded-[4px] p-5 space-y-3">
          <h3 className="text-sm font-semibold text-[#5C3B08]">Reopen Resolved Ticket</h3>
          <p className="text-xs text-[#734A0C]">
            Explain why the issue persists. Reopen attempts used: {ticket.reopen_count} of 2.
          </p>
          <textarea
            rows={3}
            required
            value={reopenReason}
            onChange={(e) => setReopenReason(e.target.value)}
            placeholder="Describe what is still failing after the technician's fix..."
            className="w-full px-3 py-2 text-sm bg-white border border-[#E8CE96] rounded-[4px] focus:outline-none focus:ring-2 focus:ring-amber-500/30"
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowReopen(false)} className="px-3.5 py-1.5 text-xs font-medium bg-white border border-[#CBD5DC] rounded cursor-pointer">
              Cancel
            </button>
            <button type="submit" disabled={busy} className="px-3.5 py-1.5 text-xs font-medium bg-[#9A640E] hover:bg-[#7D510B] text-white rounded cursor-pointer">
              Confirm Reopen
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Left Main Column */}
        <div className="lg:col-span-2 space-y-6">
          {/* Issue description */}
          <section className="bg-white border border-[#DCE3E8] rounded-[4px] shadow-[0_1px_2px_rgba(25,59,90,0.04)] p-6 space-y-4">
            <h3 className="text-sm font-semibold text-[#263238]">Issue Description</h3>
            <p className="text-sm text-[#37474F] leading-relaxed whitespace-pre-wrap">{ticket.description}</p>

            {ticket.attachment_name && (
              <div className="pt-4 border-t border-[#EAEFF3] flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs text-[#546270] min-w-0">
                  <Paperclip size={14} className="shrink-0 text-[#8A97A5]" />
                  <span className="truncate font-medium text-[#263238]">{ticket.attachment_name}</span>
                  <span className="font-mono text-[#718096] shrink-0">{formatFileSize(ticket.attachment_size)}</span>
                </div>
                <button
                  type="button"
                  onClick={() => void handleDownloadAttachment()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#286B83] bg-[#EBF2F5] hover:bg-[#E1ECEF] rounded border border-[#C9DCE4] cursor-pointer shrink-0"
                >
                  <Download size={13} /> Download
                </button>
              </div>
            )}
          </section>

          {/* Troubleshooting & Resolution Summary (read view for everyone) */}
          {(ticket.troubleshooting_notes || ticket.resolution_notes) && (
            <section className="bg-white border border-[#DCE3E8] rounded-[4px] shadow-[0_1px_2px_rgba(25,59,90,0.04)] p-6 space-y-5">
              {ticket.resolution_notes && (
                <div>
                  <h3 className="text-sm font-semibold text-[#1F6B4E]">Resolution Details</h3>
                  <p className="mt-2 text-sm text-[#37474F] leading-relaxed whitespace-pre-wrap">
                    {ticket.resolution_notes}
                  </p>
                  {ticket.resolved_at && (
                    <p className="mt-2 text-xs text-[#718096] font-mono">
                      Resolved on {formatDateTime(ticket.resolved_at)}
                    </p>
                  )}
                </div>
              )}
              {ticket.troubleshooting_notes && (
                <div className={ticket.resolution_notes ? 'pt-4 border-t border-[#EAEFF3]' : ''}>
                  <h3 className="text-sm font-semibold text-[#263238]">Technician Troubleshooting Notes</h3>
                  <p className="mt-2 text-sm text-[#546270] leading-relaxed whitespace-pre-wrap">
                    {ticket.troubleshooting_notes}
                  </p>
                </div>
              )}
            </section>
          )}

          {/* Technician / Manager Update Form */}
          {canTechEdit && (
            <form onSubmit={handleUpdateTicket} className="bg-white border border-[#DCE3E8] rounded-[4px] shadow-[0_1px_2px_rgba(25,59,90,0.04)] p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[#263238]">Update Progress &amp; Resolution</h3>
                <span className="text-xs text-[#718096]">Logged automatically to ticket history</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="edit-status" className="block text-xs font-medium text-[#37474F] mb-1">
                    Ticket Status
                  </label>
                  <select
                    id="edit-status"
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as TicketStatus)}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5DC] rounded-[4px] bg-white focus:border-[#286B83] focus:outline-none"
                  >
                    {allowedStatuses.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="edit-priority" className="block text-xs font-medium text-[#37474F] mb-1">
                    Priority
                  </label>
                  <select
                    id="edit-priority"
                    value={editPriority}
                    onChange={(e) => setEditPriority(e.target.value as TicketPriority)}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5DC] rounded-[4px] bg-white focus:border-[#286B83] focus:outline-none"
                  >
                    {TICKET_PRIORITIES.map((p) => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="trouble-notes" className="block text-xs font-medium text-[#37474F] mb-1">
                  Troubleshooting Notes
                </label>
                <textarea
                  id="trouble-notes"
                  rows={3}
                  value={troubleNotes}
                  onChange={(e) => setTroubleNotes(e.target.value)}
                  placeholder="Document diagnostics performed, logs checked, or pending parts..."
                  className="w-full px-3 py-2 text-sm border border-[#CBD5DC] rounded-[4px] focus:border-[#286B83] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="resolution-notes" className="block text-xs font-medium text-[#37474F] mb-1">
                  Resolution Description {editStatus === 'Resolved' && <span className="text-[#9A2C2C]">* (required to resolve)</span>}
                </label>
                <textarea
                  id="resolution-notes"
                  rows={3}
                  value={resolutionNotes}
                  onChange={(e) => setResolutionNotes(e.target.value)}
                  placeholder="Explain the root cause and final fix verified with the user..."
                  className="w-full px-3 py-2 text-sm border border-[#CBD5DC] rounded-[4px] focus:border-[#286B83] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="update-note" className="block text-xs font-medium text-[#37474F] mb-1">
                  Audit History Remark (optional)
                </label>
                <input
                  id="update-note"
                  type="text"
                  value={updateNote}
                  onChange={(e) => setUpdateNote(e.target.value)}
                  placeholder="Short note describing this update..."
                  className="w-full px-3 py-2 text-sm border border-[#CBD5DC] rounded-[4px] focus:border-[#286B83] focus:outline-none"
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-[#193B5A] hover:bg-[#132F48] disabled:opacity-60 text-white rounded-[4px] cursor-pointer"
                >
                  <Save size={15} />
                  {busy ? 'Saving...' : 'Save Ticket Update'}
                </button>
              </div>
            </form>
          )}

          {/* Employee Feedback Section */}
          {feedback ? (
            <section className="bg-white border border-[#DCE3E8] rounded-[4px] shadow-[0_1px_2px_rgba(25,59,90,0.04)] p-6 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-[#263238]">Employee Feedback</h3>
                <RatingStars rating={feedback.rating} />
              </div>
              <p className="text-sm text-[#37474F]">
                {feedback.comments || 'No additional comments provided.'}
              </p>
              <p className="text-xs text-[#718096] font-mono">
                Submitted by {feedback.employee_name} · {formatDateTime(feedback.created_at)}
              </p>
            </section>
          ) : canEmployeeFeedback ? (
            <form onSubmit={handleFeedback} className="bg-white border border-[#DCE3E8] rounded-[4px] shadow-[0_1px_2px_rgba(25,59,90,0.04)] p-6 space-y-4">
              <h3 className="text-sm font-semibold text-[#263238]">Rate Resolution Feedback</h3>
              <p className="text-xs text-[#718096]">
                How satisfied are you with how this support request was resolved?
              </p>
              <div className="flex items-center gap-2">
                {[1, 2, 3, 4, 5].map((value) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setRating(value)}
                    className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded border cursor-pointer transition-colors ${
                      rating >= value
                        ? 'bg-[#FEF6E7] border-[#E8CE96] text-[#8A5A10]'
                        : 'bg-white border-[#DCE3E8] text-[#718096]'
                    }`}
                  >
                    <Star size={13} className={rating >= value ? 'fill-[#C28624] text-[#C28624]' : ''} />
                    {value}
                  </button>
                ))}
              </div>
              <textarea
                rows={3}
                value={feedbackComments}
                onChange={(e) => setFeedbackComments(e.target.value)}
                placeholder="Share comments about response time, clarity, and resolution quality..."
                className="w-full px-3 py-2 text-sm border border-[#CBD5DC] rounded-[4px] focus:border-[#286B83] focus:outline-none"
              />
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 text-sm font-medium bg-[#193B5A] hover:bg-[#132F48] text-white rounded-[4px] cursor-pointer"
                >
                  Submit Feedback
                </button>
              </div>
            </form>
          ) : null}

          {/* Ticket History Audit Trail */}
          <section className="bg-white border border-[#DCE3E8] rounded-[4px] shadow-[0_1px_2px_rgba(25,59,90,0.04)] overflow-hidden">
            <div className="px-6 py-4 border-b border-[#DCE3E8]">
              <h3 className="text-sm font-semibold text-[#263238]">Ticket History &amp; Audit Log</h3>
            </div>
            <div className="divide-y divide-[#EAEFF3]">
              {history.map((entry) => (
                <div key={entry.id} className="px-6 py-4 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-medium text-[#263238]">
                      {entry.action}
                      {entry.old_status && entry.new_status && (
                        <span className="ml-2 text-xs font-normal text-[#718096]">
                          ({entry.old_status} → {entry.new_status})
                        </span>
                      )}
                      {entry.old_priority && entry.new_priority && (
                        <span className="ml-2 text-xs font-normal text-[#718096]">
                          (Priority: {entry.old_priority} → {entry.new_priority})
                        </span>
                      )}
                    </div>
                    <span className="text-xs font-mono text-[#718096] tabular-nums">
                      {formatDateTime(entry.created_at)}
                    </span>
                  </div>
                  {entry.notes && (
                    <p className="mt-1.5 text-xs text-[#546270] whitespace-pre-wrap">{entry.notes}</p>
                  )}
                  <p className="mt-1 text-xs text-[#8A97A5]">
                    By {entry.changed_by_name} · {entry.changed_by_role === 'admin' ? 'Manager' : entry.changed_by_role}
                  </p>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Right Metadata & Assignment Column */}
        <div className="space-y-6">
          {user.role === 'admin' && (
            <form onSubmit={handleAssign} className="bg-white border border-[#DCE3E8] rounded-[4px] shadow-[0_1px_2px_rgba(25,59,90,0.04)] p-5 space-y-3.5">
              <div className="flex items-center gap-2">
                <UserPlus size={16} className="text-[#286B83]" />
                <h3 className="text-sm font-semibold text-[#263238]">
                  {ticket.assigned_technician_id ? 'Reassign Technician' : 'Assign Technician'}
                </h3>
              </div>
              <select
                required
                value={assignTechId}
                onChange={(e) => setAssignTechId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-[#CBD5DC] rounded-[4px] bg-white focus:border-[#286B83] focus:outline-none"
              >
                <option value="">Select technician...</option>
                {technicians
                  .filter((t) => t.is_active)
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.full_name} ({t.assigned_count + t.in_progress_count + t.pending_count} active · {t.availability_status})
                    </option>
                  ))}
              </select>
              <textarea
                rows={2}
                value={assignNotes}
                onChange={(e) => setAssignNotes(e.target.value)}
                placeholder="Optional assignment instructions..."
                className="w-full px-3 py-2 text-xs border border-[#CBD5DC] rounded-[4px] focus:border-[#286B83] focus:outline-none"
              />
              <button
                type="submit"
                disabled={busy || !assignTechId}
                className="w-full py-2 px-4 text-sm font-medium bg-[#193B5A] hover:bg-[#132F48] disabled:opacity-50 text-white rounded-[4px] cursor-pointer"
              >
                {ticket.assigned_technician_id ? 'Update Assignment' : 'Assign Ticket'}
              </button>
            </form>
          )}

          <section className="bg-white border border-[#DCE3E8] rounded-[4px] shadow-[0_1px_2px_rgba(25,59,90,0.04)] p-5 space-y-4">
            <h3 className="text-sm font-semibold text-[#263238]">Ticket Properties</h3>
            <dl className="space-y-3 text-xs">
              <div className="flex justify-between gap-3 pb-2.5 border-b border-[#EAEFF3]">
                <dt className="text-[#718096]">Category</dt>
                <dd className="font-medium text-[#263238]">{ticket.category}</dd>
              </div>
              <div className="flex justify-between gap-3 pb-2.5 border-b border-[#EAEFF3]">
                <dt className="text-[#718096]">Department</dt>
                <dd className="font-medium text-[#263238]">{ticket.department_name}</dd>
              </div>
              <div className="flex justify-between gap-3 pb-2.5 border-b border-[#EAEFF3]">
                <dt className="text-[#718096]">Requester</dt>
                <dd className="font-medium text-[#263238] text-right">
                  {ticket.employee_name}
                  <div className="font-normal text-[#718096]">{ticket.employee_job_title}</div>
                </dd>
              </div>
              <div className="flex justify-between gap-3 pb-2.5 border-b border-[#EAEFF3]">
                <dt className="text-[#718096]">Contact</dt>
                <dd className="font-mono text-[#37474F] text-right break-all">{ticket.employee_email}</dd>
              </div>
              <div className="flex justify-between gap-3 pb-2.5 border-b border-[#EAEFF3]">
                <dt className="text-[#718096]">Assigned Tech</dt>
                <dd className="font-medium text-[#263238] text-right">
                  {ticket.technician_name || 'Unassigned'}
                  {ticket.technician_specialization && (
                    <div className="font-normal text-[#718096]">{ticket.technician_specialization}</div>
                  )}
                </dd>
              </div>
              <div className="flex justify-between gap-3 pb-2.5 border-b border-[#EAEFF3]">
                <dt className="text-[#718096]">Submitted</dt>
                <dd className="font-mono text-[#37474F] text-right tabular-nums">{formatDateTime(ticket.created_at)}</dd>
              </div>
              <div className="flex justify-between gap-3 pb-2.5 border-b border-[#EAEFF3]">
                <dt className="text-[#718096]">Last Updated</dt>
                <dd className="font-mono text-[#37474F] text-right tabular-nums">{formatDateTime(ticket.updated_at)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-[#718096]">SLA Deadline</dt>
                <dd className={`font-mono text-right tabular-nums font-medium ${ticket.is_overdue ? 'text-[#9A2C2C]' : 'text-[#263238]'}`}>
                  {formatDateTime(ticket.due_at)}
                </dd>
              </div>
            </dl>
          </section>

          {assignments.length > 0 && (
            <section className="bg-white border border-[#DCE3E8] rounded-[4px] shadow-[0_1px_2px_rgba(25,59,90,0.04)] p-5 space-y-3">
              <h3 className="text-sm font-semibold text-[#263238]">Assignment Log</h3>
              <div className="space-y-3">
                {assignments.map((a) => (
                  <div key={a.id} className="text-xs pb-3 last:pb-0 border-b last:border-b-0 border-[#EAEFF3]">
                    <div className="font-medium text-[#263238]">{a.technician_name}</div>
                    <div className="text-[#718096] mt-0.5">{a.assignment_type} by {a.assigned_by_name}</div>
                    <div className="font-mono text-[#8A97A5] mt-0.5 tabular-nums">{formatDateTime(a.assigned_at)}</div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
