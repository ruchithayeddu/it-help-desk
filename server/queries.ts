import { db } from './db.ts';
import type { TechnicianSummary, Ticket, TicketPriority } from '../src/types/helpdesk.ts';

export function isTicketOverdue(status: string, dueAt: string): boolean {
  if (status === 'Resolved' || status === 'Closed') return false;
  return Date.parse(dueAt) < Date.now();
}

export function createNotification(
  userId: number,
  ticketId: number | null,
  type: string,
  title: string,
  message: string
) {
  db.prepare(
    'INSERT INTO notifications (user_id, ticket_id, type, title, message, is_read, created_at) VALUES (?, ?, ?, ?, ?, 0, ?)'
  ).run(userId, ticketId, type, title, message, new Date().toISOString());
}

export function notifyAllAdmins(ticketId: number | null, type: string, title: string, message: string) {
  const admins = db.prepare("SELECT id FROM users WHERE role = 'admin' AND is_active = 1").all() as Array<{ id: number }>;
  for (const admin of admins) {
    createNotification(admin.id, ticketId, type, title, message);
  }
}

export function logTicketHistory(params: {
  ticketId: number;
  changedBy: number;
  action: string;
  oldStatus?: string | null;
  newStatus?: string | null;
  oldPriority?: string | null;
  newPriority?: string | null;
  notes?: string | null;
}) {
  db.prepare(`
    INSERT INTO ticket_history (ticket_id, changed_by, action, old_status, new_status, old_priority, new_priority, notes, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    params.ticketId,
    params.changedBy,
    params.action,
    params.oldStatus ?? null,
    params.newStatus ?? null,
    params.oldPriority ?? null,
    params.newPriority ?? null,
    params.notes ?? null,
    new Date().toISOString()
  );
}

const TICKET_BASE_SELECT = `
  SELECT
    tk.*,
    emp.full_name AS employee_name,
    emp.email AS employee_email,
    emp.phone AS employee_phone,
    emp.job_title AS employee_job_title,
    d.name AS department_name,
    d.code AS department_code,
    tech_u.full_name AS technician_name,
    tech_u.email AS technician_email,
    tech.specialization AS technician_specialization
  FROM tickets tk
  JOIN users emp ON emp.id = tk.employee_id
  JOIN departments d ON d.id = tk.department_id
  LEFT JOIN technicians tech ON tech.id = tk.assigned_technician_id
  LEFT JOIN users tech_u ON tech_u.id = tech.user_id
`;

export function enrichTicket(row: Record<string, unknown>): Ticket {
  const status = String(row.status);
  const dueAt = String(row.due_at);
  return {
    ...(row as unknown as Ticket),
    is_overdue: isTicketOverdue(status, dueAt),
  };
}

export function getTicketById(ticketId: number): Ticket | null {
  const row = db.prepare(`${TICKET_BASE_SELECT} WHERE tk.id = ?`).get(ticketId) as Record<string, unknown> | undefined;
  if (!row) return null;
  return enrichTicket(row);
}

export interface TicketFilterInput {
  search?: string;
  status?: string;
  priority?: string;
  departmentId?: number | null;
  technicianId?: number | null;
  employeeId?: number | null;
  unassignedOnly?: boolean;
  overdueOnly?: boolean;
  category?: string;
  scope?: 'assigned' | 'available' | 'all';
  currentTechId?: number | null;
  sortBy?: string;
  sortDir?: 'asc' | 'desc';
  page?: number;
  limit?: number;
}

export function queryTickets(filters: TicketFilterInput) {
  const where: string[] = [];
  const params: Array<string | number> = [];

  if (filters.employeeId) {
    where.push('tk.employee_id = ?');
    params.push(filters.employeeId);
  }

  if (filters.scope === 'assigned' && filters.currentTechId) {
    where.push('tk.assigned_technician_id = ?');
    params.push(filters.currentTechId);
  } else if (filters.scope === 'available') {
    where.push("tk.assigned_technician_id IS NULL AND tk.status = 'Open'");
  } else if (filters.technicianId) {
    where.push('tk.assigned_technician_id = ?');
    params.push(filters.technicianId);
  }

  if (filters.unassignedOnly) {
    where.push('tk.assigned_technician_id IS NULL');
  }

  if (filters.status && filters.status !== 'All') {
    where.push('tk.status = ?');
    params.push(filters.status);
  }

  if (filters.priority && filters.priority !== 'All') {
    where.push('tk.priority = ?');
    params.push(filters.priority);
  }

  if (filters.category && filters.category !== 'All') {
    where.push('tk.category = ?');
    params.push(filters.category);
  }

  if (filters.departmentId) {
    where.push('tk.department_id = ?');
    params.push(filters.departmentId);
  }

  if (filters.overdueOnly) {
    where.push("tk.status NOT IN ('Resolved', 'Closed') AND tk.due_at < ?");
    params.push(new Date().toISOString());
  }

  if (filters.search && filters.search.trim().length > 0) {
    const like = `%${filters.search.trim()}%`;
    where.push('(tk.ticket_code LIKE ? OR tk.title LIKE ? OR emp.full_name LIKE ?)');
    params.push(like, like, like);
  }

  const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';

  const sortColumns: Record<string, string> = {
    created_at: 'tk.created_at',
    updated_at: 'tk.updated_at',
    due_at: 'tk.due_at',
    ticket_code: 'tk.ticket_code',
    status: 'tk.status',
    priority: "CASE tk.priority WHEN 'Critical' THEN 4 WHEN 'High' THEN 3 WHEN 'Medium' THEN 2 ELSE 1 END",
  };
  const orderCol = sortColumns[filters.sortBy ?? 'created_at'] ?? 'tk.created_at';
  const orderDir = filters.sortDir === 'asc' ? 'ASC' : 'DESC';

  const page = Math.max(1, filters.page ?? 1);
  const limit = Math.min(50, Math.max(5, filters.limit ?? 10));
  const offset = (page - 1) * limit;

  const countRow = db
    .prepare(`SELECT COUNT(*) AS total FROM tickets tk JOIN users emp ON emp.id = tk.employee_id ${whereSql}`)
    .get(...params) as { total: number };

  const rows = db
    .prepare(`${TICKET_BASE_SELECT} ${whereSql} ORDER BY ${orderCol} ${orderDir}, tk.id DESC LIMIT ? OFFSET ?`)
    .all(...params, limit, offset) as Array<Record<string, unknown>>;

  return {
    tickets: rows.map(enrichTicket),
    total: countRow.total,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(countRow.total / limit)),
  };
}

export function getTechnicianSummaries() {
  const rows = db.prepare(`
    SELECT
      t.id,
      t.user_id,
      u.full_name,
      u.email,
      u.phone,
      u.job_title,
      d.name AS department_name,
      t.specialization,
      t.skill_level,
      t.availability_status,
      t.max_concurrent_tickets,
      u.is_active,
      SUM(CASE WHEN tk.status = 'Assigned' THEN 1 ELSE 0 END) AS assigned_count,
      SUM(CASE WHEN tk.status = 'In Progress' THEN 1 ELSE 0 END) AS in_progress_count,
      SUM(CASE WHEN tk.status = 'Pending' THEN 1 ELSE 0 END) AS pending_count,
      SUM(CASE WHEN tk.status IN ('Resolved', 'Closed') THEN 1 ELSE 0 END) AS resolved_count
    FROM technicians t
    JOIN users u ON u.id = t.user_id
    LEFT JOIN departments d ON d.id = u.department_id
    LEFT JOIN tickets tk ON tk.assigned_technician_id = t.id
    GROUP BY t.id
    ORDER BY u.full_name ASC
  `).all() as Array<Record<string, unknown>>;

  return rows.map((row) => {
    const techId = Number(row.id);
    const fb = db.prepare(
      'SELECT AVG(rating) AS avg_rating, COUNT(*) AS cnt FROM feedback WHERE technician_id = ?'
    ).get(techId) as { avg_rating: number | null; cnt: number };

    const resolvedRows = db.prepare(
      "SELECT created_at, resolved_at FROM tickets WHERE assigned_technician_id = ? AND resolved_at IS NOT NULL"
    ).all(techId) as Array<{ created_at: string; resolved_at: string }>;

    let avgResolutionHours: number | null = null;
    if (resolvedRows.length > 0) {
      const totalHours = resolvedRows.reduce((acc, r) => {
        const diff = (Date.parse(r.resolved_at) - Date.parse(r.created_at)) / 3600000;
        return acc + Math.max(0.1, diff);
      }, 0);
      avgResolutionHours = Math.round((totalHours / resolvedRows.length) * 10) / 10;
    }

    return {
      ...(row as unknown as TechnicianSummary),
      assigned_count: Number(row.assigned_count ?? 0),
      in_progress_count: Number(row.in_progress_count ?? 0),
      pending_count: Number(row.pending_count ?? 0),
      resolved_count: Number(row.resolved_count ?? 0),
      avg_rating: fb.avg_rating !== null ? Math.round(fb.avg_rating * 10) / 10 : null,
      feedback_count: Number(fb.cnt ?? 0),
      avg_resolution_hours: avgResolutionHours,
    };
  });
}

export function getPriorityBreakdown(): Array<{ priority: TicketPriority; count: number; overdue: number }> {
  const nowIso = new Date().toISOString();
  const priorities: TicketPriority[] = ['Critical', 'High', 'Medium', 'Low'];
  return priorities.map((priority) => {
    const row = db.prepare(`
      SELECT
        COUNT(*) AS count,
        SUM(CASE WHEN status NOT IN ('Resolved', 'Closed') AND due_at < ? THEN 1 ELSE 0 END) AS overdue
      FROM tickets
      WHERE priority = ?
    `).get(nowIso, priority) as { count: number; overdue: number | null };
    return {
      priority,
      count: Number(row.count ?? 0),
      overdue: Number(row.overdue ?? 0),
    };
  });
}

export function computeAverageResolutionHours(): number | null {
  const rows = db.prepare('SELECT created_at, resolved_at FROM tickets WHERE resolved_at IS NOT NULL').all() as Array<{
    created_at: string;
    resolved_at: string;
  }>;
  if (rows.length === 0) return null;
  const total = rows.reduce((sum, r) => {
    const diff = (Date.parse(r.resolved_at) - Date.parse(r.created_at)) / 3600000;
    return sum + Math.max(0.1, diff);
  }, 0);
  return Math.round((total / rows.length) * 10) / 10;
}

export function csvEscape(value: unknown): string {
  const str = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}
