import React from 'react';
import { AlertCircle, CheckCircle2, Inbox, Star } from 'lucide-react';
import type { TicketPriority, TicketStatus } from '../../types/helpdesk';

const STATUS_STYLES: Record<TicketStatus, string> = {
  Open: 'bg-[#E6F1F8] text-[#1E4F72] border-[#C5DCEC]',
  Assigned: 'bg-[#EBF2F5] text-[#286B83] border-[#C9DCE4]',
  'In Progress': 'bg-[#FEF6E7] text-[#8A5A10] border-[#F0DBB0]',
  Pending: 'bg-[#EEF1F4] text-[#4A5568] border-[#D5DCE2]',
  Resolved: 'bg-[#E7F4EE] text-[#1F6B4E] border-[#C0E0D2]',
  Closed: 'bg-[#E9EEF2] text-[#455464] border-[#CFD8E0]',
};

export function StatusBadge({ status }: { status: TicketStatus | string }) {
  const cls = STATUS_STYLES[status as TicketStatus] ?? 'bg-[#EEF1F4] text-[#4A5568] border-[#D5DCE2]';
  return (
    <span className={`inline-flex items-center px-2 py-0.5 text-[11.5px] font-medium rounded-[3px] border whitespace-nowrap ${cls}`}>
      {status}
    </span>
  );
}

const PRIORITY_STYLES: Record<TicketPriority, string> = {
  Low: 'bg-[#EEF1F4] text-[#4A5568] border-[#D5DCE2]',
  Medium: 'bg-[#EBF2F5] text-[#286B83] border-[#C9DCE4]',
  High: 'bg-[#FEF6E7] text-[#8A5A10] border-[#F0DBB0]',
  Critical: 'bg-[#FBECEC] text-[#9A2C2C] border-[#EBC6C6]',
};

export function PriorityBadge({ priority }: { priority: TicketPriority | string }) {
  const cls = PRIORITY_STYLES[priority as TicketPriority] ?? 'bg-[#EEF1F4] text-[#4A5568] border-[#D5DCE2]';
  return (
    <span className={`inline-flex items-center px-2 py-0.5 text-[11.5px] font-medium rounded-[3px] border whitespace-nowrap ${cls}`}>
      {priority}
    </span>
  );
}

export function ProgressBar({
  value,
  max,
  tone = 'blue',
  height = 'h-[7px]',
}: {
  value: number;
  max: number;
  tone?: 'blue' | 'emerald' | 'amber' | 'red' | 'slate';
  height?: string;
}) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  const fillMap = {
    blue: 'bg-[#286B83]',
    emerald: 'bg-[#319B91]',
    amber: 'bg-[#C28624]',
    red: 'bg-[#B34747]',
    slate: 'bg-[#7D8C9A]',
  };
  return (
    <div className={`w-full bg-[#E6ECF1] rounded-[3px] overflow-hidden ${height}`} role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
      <div className={`${fillMap[tone]} h-full transition-opacity duration-200`} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function RatingStars({ rating, size = 13 }: { rating: number; size?: number }) {
  return (
    <div className="inline-flex items-center gap-0.5" aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          size={size}
          className={star <= Math.round(rating) ? 'text-[#C28624] fill-[#C28624]' : 'text-[#CBD5DC]'}
        />
      ))}
    </div>
  );
}

export function AlertBanner({
  kind,
  message,
  onDismiss,
}: {
  kind: 'success' | 'error' | 'info';
  message: string;
  onDismiss?: () => void;
}) {
  const styles =
    kind === 'success'
      ? 'bg-[#E7F4EE] border-[#C0E0D2] text-[#1A5840]'
      : kind === 'info'
      ? 'bg-[#EBF2F5] border-[#C9DCE4] text-[#1E4F72]'
      : 'bg-[#FBECEC] border-[#EBC6C6] text-[#842626]';
  return (
    <div
      role={kind === 'error' ? 'alert' : 'status'}
      className={`flex items-start justify-between gap-3 px-4 py-2.5 text-[13px] rounded-[4px] border ${styles}`}
    >
      <div className="flex items-start gap-2.5">
        {kind === 'success' ? (
          <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-[#1F6B4E]" />
        ) : (
          <AlertCircle size={15} className={`mt-0.5 shrink-0 ${kind === 'info' ? 'text-[#286B83]' : 'text-[#9A2C2C]'}`} />
        )}
        <span>{message}</span>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          className="text-xs font-medium underline opacity-80 hover:opacity-100 whitespace-nowrap cursor-pointer"
        >
          Dismiss
        </button>
      )}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="py-10 px-6 text-center">
      <div className="mx-auto mb-3 w-9 h-9 rounded-[4px] bg-[#F3F6F8] border border-[#DCE3E8] flex items-center justify-center text-[#718096]">
        <Inbox size={17} />
      </div>
      <h3 className="text-sm font-semibold text-[#263238]">{title}</h3>
      <p className="mt-1 text-[13px] text-[#718096] max-w-md mx-auto">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function StatCard({
  label,
  value,
  meta,
  tone = 'default',
  onClick,
}: {
  label: string;
  value: string | number;
  meta?: string;
  tone?: 'default' | 'blue' | 'amber' | 'emerald' | 'red';
  onClick?: () => void;
}) {
  const valueTone = {
    default: 'text-[#193B5A]',
    blue: 'text-[#286B83]',
    amber: 'text-[#9A640E]',
    emerald: 'text-[#1F6B4E]',
    red: 'text-[#9A2C2C]',
  }[tone];

  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`text-left w-full bg-white border border-[#DCE3E8] rounded-[4px] px-4 py-3.5 shadow-[0_1px_2px_rgba(25,59,90,0.04)] transition-colors ${
        onClick ? 'hover:border-[#286B83]/60 hover:bg-[#F8FAFB] cursor-pointer' : ''
      }`}
    >
      <p className="text-[12px] font-medium text-[#718096]">{label}</p>
      <p className={`mt-1.5 text-[22px] font-semibold font-mono tabular-nums leading-tight ${valueTone}`}>
        {value}
      </p>
      {meta && <p className="mt-1 text-[11.5px] text-[#718096] truncate">{meta}</p>}
    </Tag>
  );
}

export function TableSkeleton({ rows = 5, cols = 6 }: { rows?: number; cols?: number }) {
  return (
    <div className="animate-pulse divide-y divide-[#EAEFF3]">
      {Array.from({ length: rows }).map((_, rIdx) => (
        <div key={rIdx} className="grid gap-4 px-4 py-3" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
          {Array.from({ length: cols }).map((__, cIdx) => (
            <div key={cIdx} className="h-3.5 bg-[#EDF1F4] rounded-[2px]" />
          ))}
        </div>
      ))}
    </div>
  );
}
