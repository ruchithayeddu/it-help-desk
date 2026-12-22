import React, { useEffect, useState } from 'react';
import { Paperclip, Send, X } from 'lucide-react';
import { apiRequest, formatFileSize } from '../lib/api';
import {
  TICKET_CATEGORIES,
  TICKET_PRIORITIES,
  type Department,
  type Ticket,
  type TicketCategory,
  type TicketPriority,
  type User,
} from '../types/helpdesk';
import { AlertBanner } from './ui/Badges';

interface SubmitTicketViewProps {
  user: User;
  onSubmitted: (ticket: Ticket) => void;
  onCancel: () => void;
}

const SLA_HINTS: Record<TicketPriority, string> = {
  Low: 'Target resolution: 72 hours (minor inconvenience)',
  Medium: 'Target resolution: 24 hours (standard work impact)',
  High: 'Target resolution: 12 hours (significant disruption)',
  Critical: 'Target resolution: 4 hours (system outage or blocker)',
};

export function SubmitTicketView({ user, onSubmitted, onCancel }: SubmitTicketViewProps) {
  const [departments, setDepartments] = useState<Department[]>([]);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<TicketCategory>('Software');
  const [priority, setPriority] = useState<TicketPriority>('Medium');
  const [departmentId, setDepartmentId] = useState<string>(String(user.department_id ?? ''));
  const [file, setFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<{ departments: Department[] }>('/api/departments/public')
      .then((res) => {
        setDepartments(res.departments);
        if (!departmentId && res.departments.length > 0) {
          setDepartmentId(String(user.department_id ?? res.departments[0].id));
        }
      })
      .catch(() => {});
  }, []);

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const selected = e.target.files?.[0] ?? null;
    setError(null);
    if (!selected) {
      setFile(null);
      return;
    }
    const allowedExt = ['.jpg', '.jpeg', '.png', '.pdf', '.txt', '.log', '.doc', '.docx'];
    const lowerName = selected.name.toLowerCase();
    if (!allowedExt.some((ext) => lowerName.endsWith(ext))) {
      setError('Unsupported file type. Allowed formats: JPG, PNG, PDF, TXT, LOG, DOC, DOCX.');
      e.target.value = '';
      return;
    }
    if (selected.size > 5 * 1024 * 1024) {
      setError('File size exceeds the 5 MB limit.');
      e.target.value = '';
      return;
    }
    setFile(selected);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (title.trim().length < 5) {
      setError('Issue title must be at least 5 characters.');
      return;
    }
    if (description.trim().length < 15) {
      setError('Please provide a detailed description (at least 15 characters).');
      return;
    }

    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('title', title.trim());
      formData.append('description', description.trim());
      formData.append('category', category);
      formData.append('priority', priority);
      formData.append('department_id', departmentId);
      if (file) {
        formData.append('attachment', file);
      }

      const res = await apiRequest<{ ticket: Ticket }>('/api/tickets', {
        method: 'POST',
        body: formData,
        isFormData: true,
      });
      onSubmitted(res.ticket);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit ticket.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h2 className="text-[18px] font-semibold text-[#193B5A]">Submit New Support Ticket</h2>
        <p className="mt-1 text-sm text-[#718096]">
          A unique Ticket ID and SLA target deadline will be generated automatically upon submission.
        </p>
      </div>

      {error && <AlertBanner kind="error" message={error} onDismiss={() => setError(null)} />}

      <form onSubmit={handleSubmit} className="bg-white border border-[#DCE3E8] rounded-[4px] shadow-[0_1px_2px_rgba(25,59,90,0.04)] divide-y divide-[#DCE3E8]">
        {/* Requester summary */}
        <div className="p-5 bg-[#F7F9FB] grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div>
            <span className="text-[#718096] block">Requester</span>
            <span className="mt-0.5 font-medium text-[#263238] block">{user.full_name}</span>
          </div>
          <div>
            <span className="text-[#718096] block">Email</span>
            <span className="mt-0.5 font-mono text-[#263238] block truncate">{user.email}</span>
          </div>
          <div>
            <span className="text-[#718096] block">Ticket ID</span>
            <span className="mt-0.5 font-mono text-[#286B83] font-medium block">Auto-generated on submit</span>
          </div>
        </div>

        <div className="p-6 space-y-5">
          <div>
            <label htmlFor="ticket-title" className="block text-xs font-medium text-[#37474F] mb-1.5">
              Issue Title <span className="text-[#9A2C2C]">*</span>
            </label>
            <input
              id="ticket-title"
              type="text"
              required
              minLength={5}
              maxLength={160}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Concise summary of the technical issue (e.g. Outlook unable to connect to mail server)"
              className="w-full px-3 py-2 text-sm border border-[#CBD5DC] rounded-[4px] focus:border-[#286B83] focus:outline-none focus:ring-2 focus:ring-[#286B83]/15"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="ticket-category" className="block text-xs font-medium text-[#37474F] mb-1.5">
                Category <span className="text-[#9A2C2C]">*</span>
              </label>
              <select
                id="ticket-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as TicketCategory)}
                className="w-full px-3 py-2 text-sm border border-[#CBD5DC] rounded-[4px] bg-white focus:border-[#286B83] focus:outline-none focus:ring-2 focus:ring-[#286B83]/15"
              >
                {TICKET_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="ticket-priority" className="block text-xs font-medium text-[#37474F] mb-1.5">
                Priority <span className="text-[#9A2C2C]">*</span>
              </label>
              <select
                id="ticket-priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as TicketPriority)}
                className="w-full px-3 py-2 text-sm border border-[#CBD5DC] rounded-[4px] bg-white focus:border-[#286B83] focus:outline-none focus:ring-2 focus:ring-[#286B83]/15"
              >
                {TICKET_PRIORITIES.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="ticket-dept" className="block text-xs font-medium text-[#37474F] mb-1.5">
                Department <span className="text-[#9A2C2C]">*</span>
              </label>
              <select
                id="ticket-dept"
                value={departmentId}
                onChange={(e) => setDepartmentId(e.target.value)}
                required
                className="w-full px-3 py-2 text-sm border border-[#CBD5DC] rounded-[4px] bg-white focus:border-[#286B83] focus:outline-none focus:ring-2 focus:ring-[#286B83]/15"
              >
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            </div>
          </div>

          <p className="text-xs text-[#718096] -mt-2">{SLA_HINTS[priority]}</p>

          <div>
            <label htmlFor="ticket-desc" className="block text-xs font-medium text-[#37474F] mb-1.5">
              Detailed Issue Description <span className="text-[#9A2C2C]">*</span>
            </label>
            <textarea
              id="ticket-desc"
              rows={5}
              required
              minLength={15}
              maxLength={4000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Include exact error messages, device/location, when the issue started, and steps already attempted."
              className="w-full px-3 py-2 text-sm border border-[#CBD5DC] rounded-[4px] focus:border-[#286B83] focus:outline-none focus:ring-2 focus:ring-[#286B83]/15"
            />
            <div className="mt-1 flex justify-end text-xs text-[#8A97A5] font-mono tabular-nums">
              {description.length} / 4000
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#37474F] mb-1.5">
              Attachment (optional)
            </label>
            {file ? (
              <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 bg-[#F7F9FB] border border-[#DCE3E8] rounded-[4px] text-sm">
                <span className="flex items-center gap-2 min-w-0">
                  <Paperclip size={15} className="text-[#718096] shrink-0" />
                  <span className="truncate font-medium text-[#263238]">{file.name}</span>
                  <span className="text-xs font-mono text-[#718096] shrink-0">{formatFileSize(file.size)}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setFile(null)}
                  className="p-1 text-[#718096] hover:text-[#9A2C2C] cursor-pointer"
                  aria-label="Remove attachment"
                >
                  <X size={15} />
                </button>
              </div>
            ) : (
              <label className="flex flex-col items-center justify-center px-4 py-5 border border-dashed border-[#CBD5DC] rounded-[4px] bg-[#F9FBFC] hover:bg-[#F6F9FB] hover:border-[#286B83] cursor-pointer transition-colors">
                <Paperclip size={18} className="text-[#8A97A5] mb-1.5" />
                <span className="text-xs font-medium text-[#37474F]">Click to attach a screenshot or log file</span>
                <span className="text-xs text-[#718096] mt-0.5">JPG, PNG, PDF, TXT, LOG, DOC, DOCX · Max 5 MB</span>
                <input
                  type="file"
                  className="sr-only"
                  accept=".jpg,.jpeg,.png,.pdf,.txt,.log,.doc,.docx"
                  onChange={handleFileChange}
                />
              </label>
            )}
          </div>
        </div>

        <div className="px-6 py-4 bg-[#F7F9FB] flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 text-sm font-medium text-[#37474F] bg-white border border-[#CBD5DC] hover:bg-[#F3F6F8] rounded-[4px] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 px-5 py-2 text-sm font-medium text-white bg-[#193B5A] hover:bg-[#132F48] disabled:opacity-60 rounded-[4px] transition-colors cursor-pointer"
          >
            <Send size={15} />
            {submitting ? 'Submitting...' : 'Submit Ticket'}
          </button>
        </div>
      </form>
    </div>
  );
}
