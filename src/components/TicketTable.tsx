import React, { useCallback, useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, RotateCcw, Search } from 'lucide-react';
import { apiRequest, formatRelativeTime } from '../lib/api';
import {
  TICKET_CATEGORIES,
  TICKET_PRIORITIES,
  TICKET_STATUSES,
  type Department,
  type PaginatedTickets,
  type TechnicianSummary,
  type Ticket,
  type UserRole,
} from '../types/helpdesk';
import { AlertBanner, EmptyState, PriorityBadge, StatusBadge, TableSkeleton } from './ui/Badges';

interface TicketTableProps {
  role: UserRole;
  scope?: 'assigned' | 'available' | 'all';
  initialStatus?: string;
  initialOverdue?: boolean;
  initialUnassigned?: boolean;
  title: string;
  description: string;
  onSelectTicket: (ticketId: number) => void;
  onCreateTicket?: () => void;
  refreshToken?: number;
}

export function TicketTable({
  role,
  scope = 'all',
  initialStatus = 'All',
  initialOverdue = false,
  initialUnassigned = false,
  title,
  description,
  onSelectTicket,
  onCreateTicket,
  refreshToken = 0,
}: TicketTableProps) {
  const [data, setData] = useState<PaginatedTickets | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  const [departments, setDepartments] = useState<Department[]>([]);
  const [technicians, setTechnicians] = useState<TechnicianSummary[]>([]);

  const [search, setSearch] = useState('');
  const [status, setStatus] = useState(initialStatus);
  const [priority, setPriority] = useState('All');
  const [category, setCategory] = useState('All');
  const [departmentId, setDepartmentId] = useState('');
  const [technicianId, setTechnicianId] = useState('');
  const [overdueOnly, setOverdueOnly] = useState(initialOverdue);
  const [unassignedOnly, setUnassignedOnly] = useState(initialUnassigned);
  const [sortBy, setSortBy] = useState('created_at');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);

  useEffect(() => {
    setStatus(initialStatus);
    setOverdueOnly(initialOverdue);
    setUnassignedOnly(initialUnassigned);
    setPage(1);
  }, [initialStatus, initialOverdue, initialUnassigned, scope]);

  useEffect(() => {
    apiRequest<{ departments: Department[] }>('/api/departments/public')
      .then((res) => setDepartments(res.departments))
      .catch(() => {});
    if (role === 'admin') {
      apiRequest<{ technicians: TechnicianSummary[] }>('/api/admin/technicians')
        .then((res) => setTechnicians(res.technicians))
        .catch(() => {});
    }
  }, [role]);

  const fetchTickets = useCallback(async () => {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams();
    params.set('page', String(page));
    params.set('limit', '10');
    params.set('sort_by', sortBy);
    params.set('sort_dir', sortDir);
    if (role === 'technician') params.set('scope', scope);
    if (search.trim()) params.set('search', search.trim());
    if (status !== 'All') params.set('status', status);
    if (priority !== 'All') params.set('priority', priority);
    if (category !== 'All') params.set('category', category);
    if (departmentId) params.set('department_id', departmentId);
    if (role === 'admin' && technicianId) params.set('technician_id', technicianId);
    if (overdueOnly) params.set('overdue', 'true');
    if (role === 'admin' && unassignedOnly) params.set('unassigned', 'true');

    try {
      const res = await apiRequest<PaginatedTickets>(`/api/tickets?${params.toString()}`);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load tickets.');
    } finally {
      setLoading(false);
    }
  }, [page, sortBy, sortDir, role, scope, search, status, priority, category, departmentId, technicianId, overdueOnly, unassignedOnly]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchTickets();
    }, search ? 200 : 0);
    return () => clearTimeout(timer);
  }, [fetchTickets, refreshToken]);

  function toggleSort(column: string) {
    if (sortBy === column) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(column);
      setSortDir('desc');
    }
    setPage(1);
  }

  function resetFilters() {
    setSearch('');
    setStatus('All');
    setPriority('All');
    setCategory('All');
    setDepartmentId('');
    setTechnicianId('');
    setOverdueOnly(false);
    setUnassignedOnly(false);
    setSortBy('created_at');
    setSortDir('desc');
    setPage(1);
  }

  async function handleAccept(e: React.MouseEvent, ticket: Ticket) {
    e.stopPropagation();
    setError(null);
    setActionMsg(null);
    try {
      await apiRequest(`/api/tickets/${ticket.id}/accept`, { method: 'POST' });
      setActionMsg(`You accepted ticket ${ticket.ticket_code}. It is now in your Assigned Tickets list.`);
      void fetchTickets();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not accept ticket.');
    }
  }

  function SortIndicator({ col }: { col: string }) {
    if (sortBy !== col) return null;
    return sortDir === 'asc' ? <ArrowUp size={13} /> : <ArrowDown size={13} />;
  }

  const hasActiveFilters =
    Boolean(search) ||
    status !== 'All' ||
    priority !== 'All' ||
    category !== 'All' ||
    Boolean(departmentId) ||
    Boolean(technicianId) ||
    overdueOnly ||
    unassignedOnly;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-[18px] font-semibold text-[#193B5A]">{title}</h2>
          <p className="mt-1 text-sm text-[#718096]">{description}</p>
        </div>
        {onCreateTicket && (
          <button
            type="button"
            onClick={onCreateTicket}
            className="px-4 py-2 text-sm font-medium bg-[#193B5A] hover:bg-[#132F48] text-white rounded-[4px] transition-colors cursor-pointer whitespace-nowrap"
          >
            Submit New Ticket
          </button>
        )}
      </div>

      {error && <AlertBanner kind="error" message={error} onDismiss={() => setError(null)} />}
      {actionMsg && <AlertBanner kind="success" message={actionMsg} onDismiss={() => setActionMsg(null)} />}

      <div className="bg-white border border-[#DCE3E8] rounded-[4px] shadow-[0_1px_2px_rgba(25,59,90,0.04)] overflow-hidden">
        {/* Search & Filter Toolbar */}
        <div className="p-4 border-b border-[#DCE3E8] space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#8A97A5]" />
              <input
                type="text"
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                placeholder="Search by Ticket ID, title, or employee..."
                className="w-full pl-9 pr-3 py-2 text-sm border border-[#CBD5DC] rounded-[4px] bg-white focus:border-[#286B83] focus:outline-none focus:ring-2 focus:ring-[#286B83]/15"
              />
            </div>

            {scope !== 'available' && (
              <select
                value={status}
                onChange={(e) => { setStatus(e.target.value); setPage(1); }}
                aria-label="Filter by status"
                className="px-3 py-2 text-sm border border-[#CBD5DC] rounded-[4px] bg-white text-[#37474F] focus:border-[#286B83] focus:outline-none"
              >
                <option value="All">All Statuses</option>
                {TICKET_STATUSES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            )}

            <select
              value={priority}
              onChange={(e) => { setPriority(e.target.value); setPage(1); }}
              aria-label="Filter by priority"
              className="px-3 py-2 text-sm border border-[#CBD5DC] rounded-[4px] bg-white text-[#37474F] focus:border-[#286B83] focus:outline-none"
            >
              <option value="All">All Priorities</option>
              {TICKET_PRIORITIES.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>

            <select
              value={category}
              onChange={(e) => { setCategory(e.target.value); setPage(1); }}
              aria-label="Filter by category"
              className="px-3 py-2 text-sm border border-[#CBD5DC] rounded-[4px] bg-white text-[#37474F] focus:border-[#286B83] focus:outline-none"
            >
              <option value="All">All Categories</option>
              {TICKET_CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>

            {role !== 'employee' && (
              <select
                value={departmentId}
                onChange={(e) => { setDepartmentId(e.target.value); setPage(1); }}
                aria-label="Filter by department"
                className="px-3 py-2 text-sm border border-[#CBD5DC] rounded-[4px] bg-white text-[#37474F] focus:border-[#286B83] focus:outline-none"
              >
                <option value="">All Departments</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            )}

            {role === 'admin' && (
              <select
                value={technicianId}
                onChange={(e) => { setTechnicianId(e.target.value); setUnassignedOnly(false); setPage(1); }}
                aria-label="Filter by technician"
                className="px-3 py-2 text-sm border border-[#CBD5DC] rounded-[4px] bg-white text-[#37474F] focus:border-[#286B83] focus:outline-none"
              >
                <option value="">All Technicians</option>
                {technicians.map((t) => (
                  <option key={t.id} value={t.id}>{t.full_name}</option>
                ))}
              </select>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-4 text-xs text-[#546270]">
              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={overdueOnly}
                  onChange={(e) => { setOverdueOnly(e.target.checked); setPage(1); }}
                  className="rounded border-[#CBD5DC] text-[#286B83] focus:ring-[#286B83]"
                />
                Overdue SLA only
              </label>
              {role === 'admin' && (
                <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={unassignedOnly}
                    onChange={(e) => { setUnassignedOnly(e.target.checked); setTechnicianId(''); setPage(1); }}
                    className="rounded border-[#CBD5DC] text-[#286B83] focus:ring-[#286B83]"
                  />
                  Unassigned only
                </label>
              )}
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex items-center gap-1 text-[#286B83] hover:underline font-medium cursor-pointer"
                >
                  <RotateCcw size={12} />
                  Clear filters
                </button>
              )}
            </div>

            {data && (
              <span className="text-xs text-[#718096] font-mono tabular-nums">
                {data.total} {data.total === 1 ? 'ticket' : 'tickets'}
              </span>
            )}
          </div>
        </div>

        {/* Data Table */}
        {loading ? (
          <TableSkeleton rows={6} cols={6} />
        ) : !data || data.tickets.length === 0 ? (
          <EmptyState
            title="No tickets match your criteria"
            description={
              hasActiveFilters
                ? 'Try clearing your search query or adjusting the active filters.'
                : scope === 'available'
                ? 'All open tickets are currently assigned to technicians.'
                : 'No support tickets have been recorded here yet.'
            }
            action={
              hasActiveFilters ? (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="px-3.5 py-2 text-xs font-medium bg-[#EEF1F4] hover:bg-[#E2E8EE] text-[#263238] rounded-[4px] cursor-pointer"
                >
                  Reset Filters
                </button>
              ) : onCreateTicket ? (
                <button
                  type="button"
                  onClick={onCreateTicket}
                  className="px-3.5 py-2 text-xs font-medium bg-[#193B5A] hover:bg-[#132F48] text-white rounded-[4px] cursor-pointer"
                >
                  Submit First Ticket
                </button>
              ) : undefined
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F7F9FB] border-b border-[#DCE3E8] text-xs font-medium text-[#718096]">
                  <th className="py-3 px-4 whitespace-nowrap">
                    <button type="button" onClick={() => toggleSort('ticket_code')} className="inline-flex items-center gap-1 hover:text-[#263238] cursor-pointer">
                      Ticket ID <SortIndicator col="ticket_code" />
                    </button>
                  </th>
                  <th className="py-3 px-4 min-w-[240px]">Issue</th>
                  <th className="py-3 px-4 whitespace-nowrap">
                    <button type="button" onClick={() => toggleSort('priority')} className="inline-flex items-center gap-1 hover:text-[#263238] cursor-pointer">
                      Priority <SortIndicator col="priority" />
                    </button>
                  </th>
                  <th className="py-3 px-4 whitespace-nowrap">
                    <button type="button" onClick={() => toggleSort('status')} className="inline-flex items-center gap-1 hover:text-[#263238] cursor-pointer">
                      Status <SortIndicator col="status" />
                    </button>
                  </th>
                  <th className="py-3 px-4 whitespace-nowrap">
                    {role === 'employee' ? 'Assigned To' : 'Department / Requester'}
                  </th>
                  <th className="py-3 px-4 whitespace-nowrap text-right">
                    <button type="button" onClick={() => toggleSort('updated_at')} className="inline-flex items-center gap-1 hover:text-[#263238] cursor-pointer">
                      Updated <SortIndicator col="updated_at" />
                    </button>
                  </th>
                  {role === 'technician' && scope === 'available' && (
                    <th className="py-3 px-4 whitespace-nowrap text-right">Action</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAEFF3] text-sm">
                {data.tickets.map((ticket) => (
                  <tr
                    key={ticket.id}
                    onClick={() => onSelectTicket(ticket.id)}
                    className="hover:bg-[#F6F9FB] transition-colors cursor-pointer"
                  >
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className="font-mono text-xs font-semibold text-[#286B83] tabular-nums">
                        {ticket.ticket_code}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-[#263238] line-clamp-1">{ticket.title}</div>
                      <div className="mt-0.5 text-xs text-[#718096]">
                        {ticket.category}
                        {ticket.is_overdue && (
                          <span className="ml-2 text-[#9A2C2C] font-medium">· Overdue SLA</span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <PriorityBadge priority={ticket.priority} />
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <StatusBadge status={ticket.status} />
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap text-xs">
                      {role === 'employee' ? (
                        <span className="text-[#37474F]">{ticket.technician_name || 'Unassigned'}</span>
                      ) : (
                        <div>
                          <div className="text-[#263238] font-medium">{ticket.employee_name}</div>
                          <div className="text-[#718096]">{ticket.department_name}</div>
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap text-right text-xs font-mono text-[#718096] tabular-nums">
                      {formatRelativeTime(ticket.updated_at)}
                    </td>
                    {role === 'technician' && scope === 'available' && (
                      <td className="py-3 px-4 whitespace-nowrap text-right">
                        <button
                          type="button"
                          onClick={(e) => void handleAccept(e, ticket)}
                          className="px-3 py-1.5 text-xs font-medium bg-[#193B5A] hover:bg-[#132F48] text-white rounded cursor-pointer"
                        >
                          Accept Ticket
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {data && data.totalPages > 1 && (
          <div className="px-4 py-3 border-t border-[#DCE3E8] flex items-center justify-between gap-4 text-xs text-[#546270]">
            <span className="font-mono tabular-nums">
              Page {data.page} of {data.totalPages} ({data.total} total)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={data.page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-[#CBD5DC] rounded bg-white hover:bg-[#F3F6F8] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              >
                <ChevronLeft size={14} /> Previous
              </button>
              <button
                type="button"
                disabled={data.page >= data.totalPages}
                onClick={() => setPage((p) => Math.min(data.totalPages, p + 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-[#CBD5DC] rounded bg-white hover:bg-[#F3F6F8] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              >
                Next <ChevronRight size={14} />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
