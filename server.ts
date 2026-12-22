import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { ZipArchive } from 'archiver';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import express, { type Request, type Response, type NextFunction } from 'express';
import multer from 'multer';
import { createServer as createViteServer } from 'vite';
import { db, initDatabase, UPLOADS_DIR, computeDueDate, generateNextTicketCode } from './server/db.ts';
import {
  createSession,
  destroySession,
  extractBearerToken,
  getSafeUserById,
  requireAuth,
  requireRole,
  verifyCsrf,
  type AuthedRequest,
} from './server/auth.ts';
import {
  computeAverageResolutionHours,
  createNotification,
  csvEscape,
  enrichTicket,
  getPriorityBreakdown,
  getTechnicianSummaries,
  getTicketById,
  logTicketHistory,
  notifyAllAdmins,
  queryTickets,
} from './server/queries.ts';
import {
  TICKET_CATEGORIES,
  TICKET_PRIORITIES,
  TICKET_STATUSES,
  type TicketCategory,
  type TicketPriority,
  type TicketStatus,
  type UserRole,
} from './src/types/helpdesk.ts';

dotenv.config();
initDatabase();

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));

// Security response headers
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Secure file upload configuration
const ALLOWED_MIME_TO_EXT = new Map<string, string[]>([
  ['image/jpeg', ['.jpg', '.jpeg']],
  ['image/png', ['.png']],
  ['application/pdf', ['.pdf']],
  ['text/plain', ['.txt', '.log']],
  ['application/msword', ['.doc']],
  ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', ['.docx']],
]);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    cb(null, UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeExt = ['.jpg', '.jpeg', '.png', '.pdf', '.txt', '.log', '.doc', '.docx'].includes(ext) ? ext : '.bin';
    const randomName = `${Date.now()}-${crypto.randomBytes(12).toString('hex')}${safeExt}`;
    cb(null, randomName);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB max
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const allowedExts = ALLOWED_MIME_TO_EXT.get(file.mimetype);
    if (!allowedExts || !allowedExts.includes(ext)) {
      cb(new Error('Unsupported file type. Allowed: JPG, PNG, PDF, TXT, LOG, DOC, DOCX (max 5 MB).'));
      return;
    }
    cb(null, true);
  },
});

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 160;
}

// ---------- PUBLIC METADATA ----------
app.get('/api/departments/public', (_req, res) => {
  const departments = db.prepare('SELECT id, name, code, description, created_at FROM departments ORDER BY name ASC').all();
  res.json({ departments });
});

// ---------- AUTH ROUTES ----------
app.post('/api/auth/login', (req: Request, res: Response) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!email || !password) {
    res.status(400).json({ error: 'Please enter both email address and password.' });
    return;
  }

  const user = db.prepare('SELECT id, password_hash, is_active FROM users WHERE LOWER(email) = ?').get(email) as
    | { id: number; password_hash: string; is_active: number }
    | undefined;

  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    res.status(401).json({ error: 'Invalid email address or password.' });
    return;
  }

  if (!user.is_active) {
    res.status(403).json({ error: 'Your account has been deactivated. Contact the IT Service Manager.' });
    return;
  }

  const session = createSession(user.id);
  const safeUser = getSafeUserById(user.id);
  res.json({
    token: session.token,
    csrfToken: session.csrfToken,
    user: safeUser,
  });
});

app.post('/api/auth/register', (req: Request, res: Response) => {
  const fullName = typeof req.body?.full_name === 'string' ? req.body.full_name.trim() : '';
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const confirmPassword = typeof req.body?.confirm_password === 'string' ? req.body.confirm_password : '';
  const departmentId = Number(req.body?.department_id);
  const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim().slice(0, 32) : '';
  const jobTitle = typeof req.body?.job_title === 'string' ? req.body.job_title.trim().slice(0, 80) : '';

  if (fullName.length < 2 || fullName.length > 100) {
    res.status(400).json({ error: 'Full name must be between 2 and 100 characters.' });
    return;
  }
  if (!isValidEmail(email)) {
    res.status(400).json({ error: 'Please provide a valid email address.' });
    return;
  }
  if (password.length < 6 || password.length > 128) {
    res.status(400).json({ error: 'Password must be at least 6 characters long.' });
    return;
  }
  if (password !== confirmPassword) {
    res.status(400).json({ error: 'Passwords do not match.' });
    return;
  }
  if (!Number.isInteger(departmentId) || departmentId <= 0) {
    res.status(400).json({ error: 'Please select your department.' });
    return;
  }

  const dept = db.prepare('SELECT id FROM departments WHERE id = ?').get(departmentId);
  if (!dept) {
    res.status(400).json({ error: 'Selected department does not exist.' });
    return;
  }

  const existing = db.prepare('SELECT id FROM users WHERE LOWER(email) = ?').get(email);
  if (existing) {
    res.status(409).json({ error: 'An account with this email address already exists.' });
    return;
  }

  const now = new Date().toISOString();
  const hash = bcrypt.hashSync(password, 10);
  const info = db.prepare(`
    INSERT INTO users (full_name, email, password_hash, role, department_id, phone, job_title, is_active, created_at, updated_at)
    VALUES (?, ?, ?, 'employee', ?, ?, ?, 1, ?, ?)
  `).run(fullName, email, hash, departmentId, phone, jobTitle || 'Employee', now, now);

  const userId = Number(info.lastInsertRowid);
  const session = createSession(userId);
  const safeUser = getSafeUserById(userId);

  createNotification(
    userId,
    null,
    'welcome',
    'Welcome to IT Helpdesk',
    'Your employee account is active. You can now submit and track IT support tickets.'
  );

  res.status(201).json({
    token: session.token,
    csrfToken: session.csrfToken,
    user: safeUser,
  });
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res: Response) => {
  const safeUser = getSafeUserById(req.auth!.userId);
  const unreadRow = db
    .prepare('SELECT COUNT(*) AS cnt FROM notifications WHERE user_id = ? AND is_read = 0')
    .get(req.auth!.userId) as { cnt: number };

  res.json({
    user: safeUser,
    csrfToken: req.auth!.csrfToken,
    unreadNotifications: unreadRow.cnt,
  });
});

app.post('/api/auth/logout', requireAuth, verifyCsrf, (req: AuthedRequest, res: Response) => {
  const token = extractBearerToken(req);
  if (token) destroySession(token);
  res.json({ ok: true });
});

// ---------- DASHBOARD ROUTES ----------
app.get('/api/dashboard/employee', requireAuth, requireRole('employee'), (req: AuthedRequest, res: Response) => {
  const userId = req.auth!.userId;
  const stats = db.prepare(`
    SELECT
      COUNT(*) AS total,
      SUM(CASE WHEN status IN ('Open', 'Assigned') THEN 1 ELSE 0 END) AS open,
      SUM(CASE WHEN status = 'In Progress' THEN 1 ELSE 0 END) AS in_progress,
      SUM(CASE WHEN status = 'Pending' THEN 1 ELSE 0 END) AS pending,
      SUM(CASE WHEN status = 'Resolved' THEN 1 ELSE 0 END) AS resolved,
      SUM(CASE WHEN status = 'Closed' THEN 1 ELSE 0 END) AS closed
    FROM tickets
    WHERE employee_id = ?
  `).get(userId) as Record<string, number | null>;

  const recent = queryTickets({
    employeeId: userId,
    sortBy: 'updated_at',
    sortDir: 'desc',
    page: 1,
    limit: 6,
  }).tickets;

  res.json({
    stats: {
      total: Number(stats.total ?? 0),
      open: Number(stats.open ?? 0),
      in_progress: Number(stats.in_progress ?? 0),
      pending: Number(stats.pending ?? 0),
      resolved: Number(stats.resolved ?? 0),
      closed: Number(stats.closed ?? 0),
    },
    recentTickets: recent,
  });
});

app.get('/api/dashboard/technician', requireAuth, requireRole('technician'), (req: AuthedRequest, res: Response) => {
  const techId = req.auth!.technicianId;
  if (!techId) {
    res.status(400).json({ error: 'Technician profile is not configured for this account.' });
    return;
  }
  const nowIso = new Date().toISOString();
  const stats = db.prepare(`
    SELECT
      SUM(CASE WHEN status IN ('Assigned', 'In Progress', 'Pending') THEN 1 ELSE 0 END) AS assigned,
      SUM(CASE WHEN status = 'Pending' THEN 1 ELSE 0 END) AS pending,
      SUM(CASE WHEN status = 'In Progress' THEN 1 ELSE 0 END) AS in_progress,
      SUM(CASE WHEN status IN ('Resolved', 'Closed') THEN 1 ELSE 0 END) AS resolved,
      SUM(CASE WHEN status NOT IN ('Resolved', 'Closed') AND due_at < ? THEN 1 ELSE 0 END) AS overdue
    FROM tickets
    WHERE assigned_technician_id = ?
  `).get(nowIso, techId) as Record<string, number | null>;

  const queueRow = db.prepare("SELECT COUNT(*) AS cnt FROM tickets WHERE assigned_technician_id IS NULL AND status = 'Open'").get() as { cnt: number };
  const fbRow = db.prepare('SELECT AVG(rating) AS avg_rating FROM feedback WHERE technician_id = ?').get(techId) as { avg_rating: number | null };

  const resolvedRows = db
    .prepare('SELECT created_at, resolved_at FROM tickets WHERE assigned_technician_id = ? AND resolved_at IS NOT NULL')
    .all(techId) as Array<{ created_at: string; resolved_at: string }>;
  let avgResHours: number | null = null;
  if (resolvedRows.length > 0) {
    const sum = resolvedRows.reduce((a, r) => a + Math.max(0.1, (Date.parse(r.resolved_at) - Date.parse(r.created_at)) / 3600000), 0);
    avgResHours = Math.round((sum / resolvedRows.length) * 10) / 10;
  }

  const recentAssigned = queryTickets({
    scope: 'assigned',
    currentTechId: techId,
    sortBy: 'priority',
    sortDir: 'desc',
    page: 1,
    limit: 6,
  }).tickets;

  const availableTickets = queryTickets({
    scope: 'available',
    sortBy: 'priority',
    sortDir: 'desc',
    page: 1,
    limit: 5,
  }).tickets;

  res.json({
    stats: {
      assigned: Number(stats.assigned ?? 0),
      pending: Number(stats.pending ?? 0),
      in_progress: Number(stats.in_progress ?? 0),
      resolved: Number(stats.resolved ?? 0),
      unassigned_queue: Number(queueRow.cnt ?? 0),
      overdue: Number(stats.overdue ?? 0),
      avg_rating: fbRow.avg_rating !== null ? Math.round(fbRow.avg_rating * 10) / 10 : null,
      avg_resolution_hours: avgResHours,
    },
    recentAssigned,
    availableTickets,
  });
});

app.get('/api/dashboard/admin', requireAuth, requireRole('admin'), (_req: AuthedRequest, res: Response) => {
  const nowIso = new Date().toISOString();
  const s = db.prepare(`
    SELECT
      COUNT(*) AS total,
      SUM(CASE WHEN status = 'Open' THEN 1 ELSE 0 END) AS open,
      SUM(CASE WHEN status = 'Assigned' THEN 1 ELSE 0 END) AS assigned,
      SUM(CASE WHEN status = 'In Progress' THEN 1 ELSE 0 END) AS in_progress,
      SUM(CASE WHEN status = 'Pending' THEN 1 ELSE 0 END) AS pending,
      SUM(CASE WHEN status = 'Resolved' THEN 1 ELSE 0 END) AS resolved,
      SUM(CASE WHEN status = 'Closed' THEN 1 ELSE 0 END) AS closed,
      SUM(CASE WHEN status NOT IN ('Resolved', 'Closed') AND due_at < ? THEN 1 ELSE 0 END) AS overdue,
      SUM(CASE WHEN status IN ('Resolved', 'Closed') AND resolved_at IS NOT NULL AND resolved_at <= due_at THEN 1 ELSE 0 END) AS resolved_on_time,
      SUM(CASE WHEN status IN ('Resolved', 'Closed') AND resolved_at IS NOT NULL THEN 1 ELSE 0 END) AS resolved_total
    FROM tickets
  `).get(nowIso) as Record<string, number | null>;

  const empCount = (db.prepare("SELECT COUNT(*) AS cnt FROM users WHERE role = 'employee'").get() as { cnt: number }).cnt;
  const techCount = (db.prepare("SELECT COUNT(*) AS cnt FROM users WHERE role = 'technician'").get() as { cnt: number }).cnt;
  const avgFb = (db.prepare('SELECT AVG(rating) AS avg_r FROM feedback').get() as { avg_r: number | null }).avg_r;

  const resolvedTotal = Number(s.resolved_total ?? 0);
  const resolvedOnTime = Number(s.resolved_on_time ?? 0);
  const slaPct = resolvedTotal > 0 ? Math.round((resolvedOnTime / resolvedTotal) * 100) : 100;

  const deptRows = db.prepare(`
    SELECT
      d.id AS department_id,
      d.name AS department_name,
      d.code AS department_code,
      COUNT(tk.id) AS total_tickets,
      SUM(CASE WHEN tk.status = 'Open' THEN 1 ELSE 0 END) AS open_tickets,
      SUM(CASE WHEN tk.status IN ('Assigned', 'In Progress', 'Pending') THEN 1 ELSE 0 END) AS active_tickets,
      SUM(CASE WHEN tk.status IN ('Resolved', 'Closed') THEN 1 ELSE 0 END) AS resolved_tickets,
      SUM(CASE WHEN tk.id IS NOT NULL AND tk.status NOT IN ('Resolved', 'Closed') AND tk.due_at < ? THEN 1 ELSE 0 END) AS overdue_tickets
    FROM departments d
    LEFT JOIN tickets tk ON tk.department_id = d.id
    GROUP BY d.id
    ORDER BY total_tickets DESC, d.name ASC
  `).all(nowIso) as Array<Record<string, unknown>>;

  const recentTickets = queryTickets({
    sortBy: 'created_at',
    sortDir: 'desc',
    page: 1,
    limit: 6,
  }).tickets;

  res.json({
    stats: {
      total: Number(s.total ?? 0),
      open: Number(s.open ?? 0),
      assigned: Number(s.assigned ?? 0),
      in_progress: Number(s.in_progress ?? 0),
      pending: Number(s.pending ?? 0),
      resolved: Number(s.resolved ?? 0),
      closed: Number(s.closed ?? 0),
      overdue: Number(s.overdue ?? 0),
      avg_resolution_hours: computeAverageResolutionHours(),
      avg_rating: avgFb !== null ? Math.round(avgFb * 10) / 10 : null,
      total_employees: empCount,
      total_technicians: techCount,
      sla_compliance_pct: slaPct,
    },
    technicianWorkload: getTechnicianSummaries(),
    departmentSummary: deptRows.map((d) => ({
      department_id: Number(d.department_id),
      department_name: String(d.department_name),
      department_code: String(d.department_code),
      total_tickets: Number(d.total_tickets ?? 0),
      open_tickets: Number(d.open_tickets ?? 0),
      active_tickets: Number(d.active_tickets ?? 0),
      resolved_tickets: Number(d.resolved_tickets ?? 0),
      overdue_tickets: Number(d.overdue_tickets ?? 0),
    })),
    priorityBreakdown: getPriorityBreakdown(),
    recentTickets,
  });
});

// ---------- TICKET ROUTES ----------
app.get('/api/tickets', requireAuth, (req: AuthedRequest, res: Response) => {
  const auth = req.auth!;
  const q = req.query;

  const deptId = q.department_id ? Number(q.department_id) : null;
  const techId = q.technician_id ? Number(q.technician_id) : null;
  const page = q.page ? Number(q.page) : 1;
  const limit = q.limit ? Number(q.limit) : 10;

  let scope: 'assigned' | 'available' | 'all' = 'all';
  let employeeId: number | null = null;
  let currentTechId: number | null = null;

  if (auth.role === 'employee') {
    employeeId = auth.userId;
  } else if (auth.role === 'technician') {
    currentTechId = auth.technicianId;
    scope = q.scope === 'available' ? 'available' : 'assigned';
  }

  const result = queryTickets({
    search: typeof q.search === 'string' ? q.search : '',
    status: typeof q.status === 'string' ? q.status : 'All',
    priority: typeof q.priority === 'string' ? q.priority : 'All',
    category: typeof q.category === 'string' ? q.category : 'All',
    departmentId: deptId && Number.isInteger(deptId) ? deptId : null,
    technicianId: auth.role === 'admin' && techId && Number.isInteger(techId) ? techId : null,
    unassignedOnly: auth.role === 'admin' && q.unassigned === 'true',
    overdueOnly: q.overdue === 'true',
    employeeId,
    scope,
    currentTechId,
    sortBy: typeof q.sort_by === 'string' ? q.sort_by : 'created_at',
    sortDir: q.sort_dir === 'asc' ? 'asc' : 'desc',
    page: Number.isFinite(page) ? page : 1,
    limit: Number.isFinite(limit) ? limit : 10,
  });

  res.json(result);
});

app.post(
  '/api/tickets',
  requireAuth,
  requireRole('employee'),
  verifyCsrf,
  (req: AuthedRequest, res: Response, next: NextFunction) => {
    upload.single('attachment')(req, res, (err) => {
      if (err) {
        res.status(400).json({ error: err.message || 'File upload failed.' });
        return;
      }
      next();
    });
  },
  (req: AuthedRequest, res: Response) => {
    const auth = req.auth!;
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
    const category = typeof req.body?.category === 'string' ? req.body.category.trim() : '';
    const priority = typeof req.body?.priority === 'string' ? req.body.priority.trim() : '';
    const departmentId = Number(req.body?.department_id) || auth.departmentId || 1;

    if (title.length < 5 || title.length > 160) {
      if (req.file) fs.unlink(req.file.path, () => {});
      res.status(400).json({ error: 'Issue title must be between 5 and 160 characters.' });
      return;
    }
    if (description.length < 15 || description.length > 4000) {
      if (req.file) fs.unlink(req.file.path, () => {});
      res.status(400).json({ error: 'Detailed description must be between 15 and 4,000 characters.' });
      return;
    }
    if (!TICKET_CATEGORIES.includes(category as TicketCategory)) {
      if (req.file) fs.unlink(req.file.path, () => {});
      res.status(400).json({ error: 'Please select a valid ticket category.' });
      return;
    }
    if (!TICKET_PRIORITIES.includes(priority as TicketPriority)) {
      if (req.file) fs.unlink(req.file.path, () => {});
      res.status(400).json({ error: 'Please select a valid priority level.' });
      return;
    }
    const dept = db.prepare('SELECT id FROM departments WHERE id = ?').get(departmentId);
    if (!dept) {
      if (req.file) fs.unlink(req.file.path, () => {});
      res.status(400).json({ error: 'Please select a valid department.' });
      return;
    }

    const now = new Date();
    const nowIso = now.toISOString();
    const dueAt = computeDueDate(priority, now);
    const ticketCode = generateNextTicketCode();

    const info = db.prepare(`
      INSERT INTO tickets (
        ticket_code, employee_id, department_id, title, description,
        category, priority, status,
        attachment_name, attachment_path, attachment_mime, attachment_size,
        due_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'Open', ?, ?, ?, ?, ?, ?, ?)
    `).run(
      ticketCode,
      auth.userId,
      departmentId,
      title,
      description,
      category,
      priority,
      req.file ? req.file.originalname.slice(0, 180) : null,
      req.file ? req.file.filename : null,
      req.file ? req.file.mimetype : null,
      req.file ? req.file.size : null,
      dueAt,
      nowIso,
      nowIso
    );

    const ticketId = Number(info.lastInsertRowid);
    logTicketHistory({
      ticketId,
      changedBy: auth.userId,
      action: 'Ticket Created',
      oldStatus: null,
      newStatus: 'Open',
      oldPriority: null,
      newPriority: priority,
      notes: `Submitted by ${auth.fullName} under ${category}.`,
    });

    notifyAllAdmins(
      ticketId,
      'ticket_created',
      `New Ticket ${ticketCode}`,
      `${auth.fullName} submitted "${title}" (${priority} priority).`
    );

    // Notify technicians when Critical or High ticket arrives
    if (priority === 'Critical' || priority === 'High') {
      const techs = db.prepare("SELECT id FROM users WHERE role = 'technician' AND is_active = 1").all() as Array<{ id: number }>;
      for (const t of techs) {
        createNotification(
          t.id,
          ticketId,
          'ticket_created',
          `${priority} Ticket ${ticketCode}`,
          `New unassigned ${priority.toLowerCase()} priority ticket in queue: ${title}`
        );
      }
    }

    res.status(201).json({ ticket: getTicketById(ticketId) });
  }
);

app.get('/api/tickets/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  const auth = req.auth!;
  const ticketId = Number(req.params.id);
  if (!Number.isInteger(ticketId) || ticketId <= 0) {
    res.status(400).json({ error: 'Invalid ticket ID.' });
    return;
  }

  const ticket = getTicketById(ticketId);
  if (!ticket) {
    res.status(404).json({ error: 'Ticket not found.' });
    return;
  }

  // Strict authorization check
  if (auth.role === 'employee' && ticket.employee_id !== auth.userId) {
    res.status(403).json({ error: 'You are not authorized to view this ticket.' });
    return;
  }
  if (
    auth.role === 'technician' &&
    ticket.assigned_technician_id !== auth.technicianId &&
    !(ticket.assigned_technician_id === null && ticket.status === 'Open')
  ) {
    res.status(403).json({ error: 'You are not authorized to view another technician’s assigned ticket.' });
    return;
  }

  const history = db.prepare(`
    SELECT h.*, u.full_name AS changed_by_name, u.role AS changed_by_role
    FROM ticket_history h
    JOIN users u ON u.id = h.changed_by
    WHERE h.ticket_id = ?
    ORDER BY h.created_at DESC, h.id DESC
  `).all(ticketId);

  const assignments = db.prepare(`
    SELECT
      ta.*,
      tu.full_name AS technician_name,
      au.full_name AS assigned_by_name
    FROM ticket_assignments ta
    JOIN technicians t ON t.id = ta.technician_id
    JOIN users tu ON tu.id = t.user_id
    JOIN users au ON au.id = ta.assigned_by
    WHERE ta.ticket_id = ?
    ORDER BY ta.assigned_at DESC, ta.id DESC
  `).all(ticketId);

  const feedback = db.prepare(`
    SELECT f.*, u.full_name AS employee_name
    FROM feedback f
    JOIN users u ON u.id = f.employee_id
    WHERE f.ticket_id = ?
  `).get(ticketId) ?? null;

  res.json({ ticket, history, assignments, feedback });
});

app.get('/api/tickets/:id/attachment', requireAuth, (req: AuthedRequest, res: Response) => {
  const auth = req.auth!;
  const ticketId = Number(req.params.id);
  const ticket = getTicketById(ticketId);
  if (!ticket || !ticket.attachment_path) {
    res.status(404).json({ error: 'Attachment not found.' });
    return;
  }

  if (auth.role === 'employee' && ticket.employee_id !== auth.userId) {
    res.status(403).json({ error: 'Forbidden.' });
    return;
  }
  if (
    auth.role === 'technician' &&
    ticket.assigned_technician_id !== auth.technicianId &&
    ticket.assigned_technician_id !== null
  ) {
    res.status(403).json({ error: 'Forbidden.' });
    return;
  }

  const safeFilename = path.basename(ticket.attachment_path);
  const resolved = path.resolve(UPLOADS_DIR, safeFilename);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolved)) {
    res.status(404).json({ error: 'Attachment file is missing on server.' });
    return;
  }

  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.download(resolved, ticket.attachment_name || safeFilename);
});

// Manager assigns / reassigns ticket
app.post('/api/tickets/:id/assign', requireAuth, requireRole('admin'), verifyCsrf, (req: AuthedRequest, res: Response) => {
  const auth = req.auth!;
  const ticketId = Number(req.params.id);
  const technicianId = Number(req.body?.technician_id);
  const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim().slice(0, 500) : '';

  const ticket = getTicketById(ticketId);
  if (!ticket) {
    res.status(404).json({ error: 'Ticket not found.' });
    return;
  }

  const tech = db.prepare(`
    SELECT t.id, t.user_id, u.full_name, u.is_active
    FROM technicians t
    JOIN users u ON u.id = t.user_id
    WHERE t.id = ?
  `).get(technicianId) as { id: number; user_id: number; full_name: string; is_active: number } | undefined;

  if (!tech || !tech.is_active) {
    res.status(400).json({ error: 'Please select an active technician.' });
    return;
  }

  const nowIso = new Date().toISOString();
  const isReassign = ticket.assigned_technician_id !== null && ticket.assigned_technician_id !== tech.id;
  const newStatus: TicketStatus = ticket.status === 'Open' ? 'Assigned' : ticket.status;

  db.prepare(
    'UPDATE tickets SET assigned_technician_id = ?, status = ?, updated_at = ? WHERE id = ?'
  ).run(tech.id, newStatus, nowIso, ticketId);

  db.prepare(`
    INSERT INTO ticket_assignments (ticket_id, technician_id, assigned_by, assignment_type, notes, assigned_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(
    ticketId,
    tech.id,
    auth.userId,
    isReassign ? 'Reassigned' : 'Manager Assigned',
    notes || `Assigned to ${tech.full_name}.`,
    nowIso
  );

  logTicketHistory({
    ticketId,
    changedBy: auth.userId,
    action: isReassign ? 'Ticket Reassigned' : 'Assigned to Technician',
    oldStatus: ticket.status,
    newStatus,
    notes: notes ? `Assigned to ${tech.full_name}. Note: ${notes}` : `Assigned to ${tech.full_name}.`,
  });

  createNotification(
    tech.user_id,
    ticketId,
    'ticket_assigned',
    `Ticket ${ticket.ticket_code} Assigned`,
    `${auth.fullName} assigned "${ticket.title}" (${ticket.priority} priority) to you.`
  );
  createNotification(
    ticket.employee_id,
    ticketId,
    'status_changed',
    `Ticket ${ticket.ticket_code} Assigned`,
    `Your support ticket has been assigned to technician ${tech.full_name}.`
  );

  res.json({ ticket: getTicketById(ticketId) });
});

// Technician accepts available open ticket
app.post('/api/tickets/:id/accept', requireAuth, requireRole('technician'), verifyCsrf, (req: AuthedRequest, res: Response) => {
  const auth = req.auth!;
  const ticketId = Number(req.params.id);
  const techId = auth.technicianId;
  if (!techId) {
    res.status(400).json({ error: 'Technician profile missing.' });
    return;
  }

  const ticket = getTicketById(ticketId);
  if (!ticket) {
    res.status(404).json({ error: 'Ticket not found.' });
    return;
  }
  if (ticket.assigned_technician_id !== null || ticket.status !== 'Open') {
    res.status(409).json({ error: 'This ticket has already been assigned to a technician.' });
    return;
  }

  const nowIso = new Date().toISOString();
  db.prepare(
    "UPDATE tickets SET assigned_technician_id = ?, status = 'Assigned', updated_at = ? WHERE id = ?"
  ).run(techId, nowIso, ticketId);

  db.prepare(`
    INSERT INTO ticket_assignments (ticket_id, technician_id, assigned_by, assignment_type, notes, assigned_at)
    VALUES (?, ?, ?, 'Self Accepted', 'Accepted from available support queue.', ?)
  `).run(ticketId, techId, auth.userId, nowIso);

  logTicketHistory({
    ticketId,
    changedBy: auth.userId,
    action: 'Accepted Ownership',
    oldStatus: 'Open',
    newStatus: 'Assigned',
    notes: `${auth.fullName} accepted ticket from the open queue.`,
  });

  createNotification(
    ticket.employee_id,
    ticketId,
    'ticket_assigned',
    `Ticket ${ticket.ticket_code} Accepted`,
    `${auth.fullName} has taken ownership of your support ticket.`
  );
  notifyAllAdmins(
    ticketId,
    'ticket_assigned',
    `${ticket.ticket_code} Accepted`,
    `${auth.fullName} accepted ticket "${ticket.title}" from the open queue.`
  );

  res.json({ ticket: getTicketById(ticketId) });
});

// Update status, priority, troubleshooting notes, resolution
app.patch('/api/tickets/:id', requireAuth, requireRole('technician', 'admin'), verifyCsrf, (req: AuthedRequest, res: Response) => {
  const auth = req.auth!;
  const ticketId = Number(req.params.id);
  const ticket = getTicketById(ticketId);
  if (!ticket) {
    res.status(404).json({ error: 'Ticket not found.' });
    return;
  }

  if (auth.role === 'technician' && ticket.assigned_technician_id !== auth.technicianId) {
    res.status(403).json({ error: 'You can only update tickets assigned to you.' });
    return;
  }

  const nextStatus = typeof req.body?.status === 'string' ? req.body.status : ticket.status;
  const nextPriority = typeof req.body?.priority === 'string' ? req.body.priority : ticket.priority;
  const troubleshootingNotes =
    typeof req.body?.troubleshooting_notes === 'string'
      ? req.body.troubleshooting_notes.trim().slice(0, 4000)
      : ticket.troubleshooting_notes;
  const resolutionNotes =
    typeof req.body?.resolution_notes === 'string'
      ? req.body.resolution_notes.trim().slice(0, 4000)
      : ticket.resolution_notes;
  const historyNote = typeof req.body?.notes === 'string' ? req.body.notes.trim().slice(0, 1000) : '';

  if (!TICKET_STATUSES.includes(nextStatus as TicketStatus)) {
    res.status(400).json({ error: 'Invalid ticket status.' });
    return;
  }
  if (!TICKET_PRIORITIES.includes(nextPriority as TicketPriority)) {
    res.status(400).json({ error: 'Invalid ticket priority.' });
    return;
  }

  if (nextStatus === 'Resolved' && (!resolutionNotes || resolutionNotes.length < 15)) {
    res.status(400).json({ error: 'A resolution description (minimum 15 characters) is required before marking a ticket as Resolved.' });
    return;
  }

  if (nextStatus === 'Closed' && auth.role !== 'admin') {
    res.status(403).json({ error: 'Only IT Managers can permanently close a ticket.' });
    return;
  }

  const nowIso = new Date().toISOString();
  const statusChanged = nextStatus !== ticket.status;
  const priorityChanged = nextPriority !== ticket.priority;
  const resolvedAt = nextStatus === 'Resolved' ? nowIso : nextStatus === 'Closed' ? ticket.resolved_at ?? nowIso : ticket.resolved_at;
  const closedAt = nextStatus === 'Closed' ? nowIso : ticket.closed_at;
  const dueAt = priorityChanged ? computeDueDate(nextPriority, new Date(ticket.created_at)) : ticket.due_at;

  db.prepare(`
    UPDATE tickets
    SET status = ?, priority = ?, troubleshooting_notes = ?, resolution_notes = ?,
        due_at = ?, resolved_at = ?, closed_at = ?, updated_at = ?
    WHERE id = ?
  `).run(
    nextStatus,
    nextPriority,
    troubleshootingNotes ?? null,
    resolutionNotes ?? null,
    dueAt,
    resolvedAt ?? null,
    closedAt ?? null,
    nowIso,
    ticketId
  );

  const actionLabel =
    nextStatus === 'Resolved' && statusChanged
      ? 'Ticket Resolved'
      : nextStatus === 'Closed' && statusChanged
      ? 'Ticket Closed'
      : statusChanged
      ? 'Status Updated'
      : priorityChanged
      ? 'Priority Updated'
      : 'Troubleshooting Note Added';

  const summaryNote =
    historyNote ||
    (nextStatus === 'Resolved' && statusChanged ? resolutionNotes : troubleshootingNotes) ||
    `Updated by ${auth.fullName}.`;

  logTicketHistory({
    ticketId,
    changedBy: auth.userId,
    action: actionLabel,
    oldStatus: statusChanged ? ticket.status : null,
    newStatus: statusChanged ? nextStatus : null,
    oldPriority: priorityChanged ? ticket.priority : null,
    newPriority: priorityChanged ? nextPriority : null,
    notes: summaryNote,
  });

  if (statusChanged) {
    const notifType = nextStatus === 'Resolved' ? 'ticket_resolved' : 'status_changed';
    const notifTitle =
      nextStatus === 'Resolved'
        ? `Ticket Resolved: ${ticket.ticket_code}`
        : `Status Changed: ${ticket.ticket_code}`;
    const notifMsg =
      nextStatus === 'Resolved'
        ? `${auth.fullName} resolved your ticket. Please review the resolution details and share feedback.`
        : `Status changed from ${ticket.status} to ${nextStatus}.`;

    createNotification(ticket.employee_id, ticketId, notifType, notifTitle, notifMsg);
    if (auth.role !== 'admin') {
      notifyAllAdmins(ticketId, notifType, notifTitle, `${auth.fullName} updated ${ticket.ticket_code} to ${nextStatus}.`);
    }
  } else if (priorityChanged) {
    createNotification(
      ticket.employee_id,
      ticketId,
      'priority_changed',
      `Priority Updated: ${ticket.ticket_code}`,
      `Ticket priority changed from ${ticket.priority} to ${nextPriority}.`
    );
  }

  res.json({ ticket: getTicketById(ticketId) });
});

// Employee reopens resolved ticket
app.post('/api/tickets/:id/reopen', requireAuth, requireRole('employee'), verifyCsrf, (req: AuthedRequest, res: Response) => {
  const auth = req.auth!;
  const ticketId = Number(req.params.id);
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 1000) : '';

  const ticket = getTicketById(ticketId);
  if (!ticket) {
    res.status(404).json({ error: 'Ticket not found.' });
    return;
  }
  if (ticket.employee_id !== auth.userId) {
    res.status(403).json({ error: 'You can only reopen your own tickets.' });
    return;
  }
  if (ticket.status !== 'Resolved') {
    res.status(400).json({ error: 'Only tickets in Resolved status can be reopened.' });
    return;
  }
  if (ticket.reopen_count >= 2) {
    res.status(400).json({ error: 'This ticket has reached the maximum reopen limit (2). Please submit a new ticket.' });
    return;
  }
  if (reason.length < 10) {
    res.status(400).json({ error: 'Please provide a brief reason (minimum 10 characters) for reopening.' });
    return;
  }

  const now = new Date();
  const nowIso = now.toISOString();
  const newStatus: TicketStatus = ticket.assigned_technician_id ? 'In Progress' : 'Open';
  const newDueAt = computeDueDate(ticket.priority, now);

  db.prepare(`
    UPDATE tickets
    SET status = ?, reopen_count = reopen_count + 1, due_at = ?, updated_at = ?
    WHERE id = ?
  `).run(newStatus, newDueAt, nowIso, ticketId);

  logTicketHistory({
    ticketId,
    changedBy: auth.userId,
    action: 'Ticket Reopened',
    oldStatus: 'Resolved',
    newStatus,
    notes: reason,
  });

  if (ticket.assigned_technician_id) {
    const tech = db.prepare('SELECT user_id FROM technicians WHERE id = ?').get(ticket.assigned_technician_id) as { user_id: number } | undefined;
    if (tech) {
      createNotification(
        tech.user_id,
        ticketId,
        'ticket_reopened',
        `Ticket Reopened: ${ticket.ticket_code}`,
        `${auth.fullName} reopened this ticket: "${reason}"`
      );
    }
  }
  notifyAllAdmins(
    ticketId,
    'ticket_reopened',
    `Ticket Reopened: ${ticket.ticket_code}`,
    `${auth.fullName} reopened "${ticket.title}".`
  );

  res.json({ ticket: getTicketById(ticketId) });
});

// Employee feedback on resolved/closed ticket
app.post('/api/tickets/:id/feedback', requireAuth, requireRole('employee'), verifyCsrf, (req: AuthedRequest, res: Response) => {
  const auth = req.auth!;
  const ticketId = Number(req.params.id);
  const rating = Number(req.body?.rating);
  const comments = typeof req.body?.comments === 'string' ? req.body.comments.trim().slice(0, 1000) : '';

  const ticket = getTicketById(ticketId);
  if (!ticket) {
    res.status(404).json({ error: 'Ticket not found.' });
    return;
  }
  if (ticket.employee_id !== auth.userId) {
    res.status(403).json({ error: 'You can only rate your own tickets.' });
    return;
  }
  if (!['Resolved', 'Closed'].includes(ticket.status)) {
    res.status(400).json({ error: 'Feedback can only be submitted after the ticket is resolved.' });
    return;
  }
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    res.status(400).json({ error: 'Rating must be between 1 and 5 stars.' });
    return;
  }

  const existing = db.prepare('SELECT id FROM feedback WHERE ticket_id = ?').get(ticketId);
  if (existing) {
    res.status(409).json({ error: 'Feedback has already been submitted for this ticket.' });
    return;
  }

  const nowIso = new Date().toISOString();
  db.prepare(`
    INSERT INTO feedback (ticket_id, employee_id, technician_id, rating, comments, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(ticketId, auth.userId, ticket.assigned_technician_id, rating, comments || null, nowIso);

  logTicketHistory({
    ticketId,
    changedBy: auth.userId,
    action: 'Feedback Submitted',
    notes: `Rated ${rating}/5${comments ? ` — "${comments}"` : ''}`,
  });

  if (ticket.assigned_technician_id) {
    const tech = db.prepare('SELECT user_id FROM technicians WHERE id = ?').get(ticket.assigned_technician_id) as { user_id: number } | undefined;
    if (tech) {
      createNotification(
        tech.user_id,
        ticketId,
        'feedback_submitted',
        `Feedback Received: ${ticket.ticket_code}`,
        `${auth.fullName} rated your resolution ${rating}/5 stars.`
      );
    }
  }
  notifyAllAdmins(
    ticketId,
    'feedback_submitted',
    `New Feedback: ${ticket.ticket_code}`,
    `${auth.fullName} submitted ${rating}/5 feedback on "${ticket.title}".`
  );

  const feedback = db.prepare(
    'SELECT f.*, u.full_name AS employee_name FROM feedback f JOIN users u ON u.id = f.employee_id WHERE f.ticket_id = ?'
  ).get(ticketId);
  res.status(201).json({ feedback });
});

// ---------- NOTIFICATIONS ----------
app.get('/api/notifications', requireAuth, (req: AuthedRequest, res: Response) => {
  const userId = req.auth!.userId;
  const items = db.prepare(`
    SELECT n.*, tk.ticket_code
    FROM notifications n
    LEFT JOIN tickets tk ON tk.id = n.ticket_id
    WHERE n.user_id = ?
    ORDER BY n.created_at DESC, n.id DESC
    LIMIT 60
  `).all(userId);

  const unreadCount = (db.prepare('SELECT COUNT(*) AS cnt FROM notifications WHERE user_id = ? AND is_read = 0').get(userId) as { cnt: number }).cnt;
  res.json({ notifications: items, unreadCount });
});

app.post('/api/notifications/:id/read', requireAuth, verifyCsrf, (req: AuthedRequest, res: Response) => {
  const id = Number(req.params.id);
  db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?').run(id, req.auth!.userId);
  const unreadCount = (db.prepare('SELECT COUNT(*) AS cnt FROM notifications WHERE user_id = ? AND is_read = 0').get(req.auth!.userId) as { cnt: number }).cnt;
  res.json({ ok: true, unreadCount });
});

app.post('/api/notifications/read-all', requireAuth, verifyCsrf, (req: AuthedRequest, res: Response) => {
  db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(req.auth!.userId);
  res.json({ ok: true, unreadCount: 0 });
});

// ---------- TECHNICIAN PERFORMANCE ----------
app.get('/api/technician/performance', requireAuth, requireRole('technician'), (req: AuthedRequest, res: Response) => {
  const techId = req.auth!.technicianId;
  if (!techId) {
    res.status(400).json({ error: 'Technician profile not found.' });
    return;
  }
  const all = getTechnicianSummaries();
  const summary = all.find((t) => Number(t.id) === techId) ?? null;

  const feedbackList = db.prepare(`
    SELECT f.*, tk.ticket_code, tk.title AS ticket_title, u.full_name AS employee_name
    FROM feedback f
    JOIN tickets tk ON tk.id = f.ticket_id
    JOIN users u ON u.id = f.employee_id
    WHERE f.technician_id = ?
    ORDER BY f.created_at DESC
    LIMIT 20
  `).all(techId);

  const byStatus = db.prepare(`
    SELECT status, COUNT(*) AS count
    FROM tickets
    WHERE assigned_technician_id = ?
    GROUP BY status
  `).all(techId);

  res.json({ summary, feedbackList, byStatus });
});

// ---------- ADMIN ROUTES ----------
app.get('/api/admin/users', requireAuth, requireRole('admin'), (req: AuthedRequest, res: Response) => {
  const roleFilter = typeof req.query.role === 'string' && ['employee', 'technician', 'admin'].includes(req.query.role)
    ? req.query.role
    : null;

  const sql = `
    SELECT
      u.id, u.full_name, u.email, u.role, u.department_id,
      d.name AS department_name, d.code AS department_code,
      u.phone, u.job_title, u.is_active, u.created_at, u.updated_at,
      t.id AS technician_id, t.specialization, t.skill_level,
      t.availability_status, t.max_concurrent_tickets
    FROM users u
    LEFT JOIN departments d ON d.id = u.department_id
    LEFT JOIN technicians t ON t.user_id = u.id
    ${roleFilter ? 'WHERE u.role = ?' : ''}
    ORDER BY u.role ASC, u.full_name ASC
  `;
  const users = roleFilter ? db.prepare(sql).all(roleFilter) : db.prepare(sql).all();
  res.json({ users });
});

app.post('/api/admin/users', requireAuth, requireRole('admin'), verifyCsrf, (req: AuthedRequest, res: Response) => {
  const fullName = typeof req.body?.full_name === 'string' ? req.body.full_name.trim() : '';
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const role = req.body?.role as UserRole;
  const departmentId = Number(req.body?.department_id) || null;
  const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim().slice(0, 32) : '';
  const jobTitle = typeof req.body?.job_title === 'string' ? req.body.job_title.trim().slice(0, 80) : '';
  const specialization = typeof req.body?.specialization === 'string' ? req.body.specialization.trim().slice(0, 80) : 'General IT Support';
  const skillLevel = ['L1 Support', 'L2 Specialist', 'L3 Senior Engineer'].includes(req.body?.skill_level)
    ? req.body.skill_level
    : 'L1 Support';

  if (fullName.length < 2 || !isValidEmail(email) || password.length < 6) {
    res.status(400).json({ error: 'Valid name, email, and password (min 6 chars) are required.' });
    return;
  }
  if (!['employee', 'technician', 'admin'].includes(role)) {
    res.status(400).json({ error: 'Invalid user role.' });
    return;
  }
  const existing = db.prepare('SELECT id FROM users WHERE LOWER(email) = ?').get(email);
  if (existing) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const nowIso = new Date().toISOString();
  const hash = bcrypt.hashSync(password, 10);
  const info = db.prepare(`
    INSERT INTO users (full_name, email, password_hash, role, department_id, phone, job_title, is_active, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
  `).run(fullName, email, hash, role, departmentId, phone, jobTitle, nowIso, nowIso);
  const userId = Number(info.lastInsertRowid);

  if (role === 'technician') {
    db.prepare(`
      INSERT INTO technicians (user_id, specialization, skill_level, max_concurrent_tickets, availability_status, created_at)
      VALUES (?, ?, ?, 10, 'Available', ?)
    `).run(userId, specialization, skillLevel, nowIso);
  }

  res.status(201).json({ user: getSafeUserById(userId) });
});

app.patch('/api/admin/users/:id', requireAuth, requireRole('admin'), verifyCsrf, (req: AuthedRequest, res: Response) => {
  const userId = Number(req.params.id);
  const target = db.prepare('SELECT id, role, is_active FROM users WHERE id = ?').get(userId) as
    | { id: number; role: UserRole; is_active: number }
    | undefined;
  if (!target) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  if (userId === req.auth!.userId && req.body?.is_active === 0) {
    res.status(400).json({ error: 'You cannot deactivate your own admin account.' });
    return;
  }

  const nowIso = new Date().toISOString();
  const isActive = req.body?.is_active === 0 || req.body?.is_active === false ? 0 : req.body?.is_active === 1 || req.body?.is_active === true ? 1 : target.is_active;
  const fullName = typeof req.body?.full_name === 'string' && req.body.full_name.trim().length >= 2 ? req.body.full_name.trim() : null;
  const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim().slice(0, 32) : null;
  const jobTitle = typeof req.body?.job_title === 'string' ? req.body.job_title.trim().slice(0, 80) : null;
  const deptId = req.body?.department_id !== undefined ? Number(req.body.department_id) || null : undefined;

  if (fullName !== null) {
    db.prepare('UPDATE users SET full_name = ?, phone = COALESCE(?, phone), job_title = COALESCE(?, job_title), is_active = ?, updated_at = ? WHERE id = ?')
      .run(fullName, phone, jobTitle, isActive, nowIso, userId);
  } else {
    db.prepare('UPDATE users SET is_active = ?, updated_at = ? WHERE id = ?').run(isActive, nowIso, userId);
  }
  if (deptId !== undefined) {
    db.prepare('UPDATE users SET department_id = ?, updated_at = ? WHERE id = ?').run(deptId, nowIso, userId);
  }

  if (target.role === 'technician' && typeof req.body?.availability_status === 'string') {
    if (['Available', 'Busy', 'Away'].includes(req.body.availability_status)) {
      db.prepare('UPDATE technicians SET availability_status = ? WHERE user_id = ?').run(req.body.availability_status, userId);
    }
  }
  if (target.role === 'technician' && typeof req.body?.specialization === 'string') {
    db.prepare('UPDATE technicians SET specialization = ? WHERE user_id = ?').run(req.body.specialization.trim().slice(0, 80), userId);
  }

  res.json({ user: getSafeUserById(userId) });
});

app.get('/api/admin/technicians', requireAuth, requireRole('admin'), (_req: AuthedRequest, res: Response) => {
  res.json({ technicians: getTechnicianSummaries() });
});

app.get('/api/admin/departments', requireAuth, requireRole('admin'), (_req: AuthedRequest, res: Response) => {
  const departments = db.prepare(`
    SELECT
      d.*,
      (SELECT COUNT(*) FROM users u WHERE u.department_id = d.id) AS user_count,
      (SELECT COUNT(*) FROM tickets tk WHERE tk.department_id = d.id) AS ticket_count
    FROM departments d
    ORDER BY d.name ASC
  `).all();
  res.json({ departments });
});

app.post('/api/admin/departments', requireAuth, requireRole('admin'), verifyCsrf, (req: AuthedRequest, res: Response) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 80) : '';
  const code = typeof req.body?.code === 'string' ? req.body.code.trim().toUpperCase().slice(0, 12) : '';
  const description = typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 240) : '';

  if (name.length < 2 || code.length < 2) {
    res.status(400).json({ error: 'Department name and short code are required.' });
    return;
  }
  try {
    const info = db.prepare('INSERT INTO departments (name, code, description, created_at) VALUES (?, ?, ?, ?)')
      .run(name, code, description, new Date().toISOString());
    const created = db.prepare('SELECT * FROM departments WHERE id = ?').get(Number(info.lastInsertRowid));
    res.status(201).json({ department: created });
  } catch {
    res.status(409).json({ error: 'A department with that name or code already exists.' });
  }
});

app.get('/api/admin/reports', requireAuth, requireRole('admin'), (_req: AuthedRequest, res: Response) => {
  const nowIso = new Date().toISOString();
  const byCategory = db.prepare(`
    SELECT
      category,
      COUNT(*) AS total,
      SUM(CASE WHEN status IN ('Resolved', 'Closed') THEN 1 ELSE 0 END) AS resolved,
      SUM(CASE WHEN status NOT IN ('Resolved', 'Closed') AND due_at < ? THEN 1 ELSE 0 END) AS overdue
    FROM tickets
    GROUP BY category
    ORDER BY total DESC
  `).all(nowIso);

  const byDepartment = db.prepare(`
    SELECT
      d.name AS department_name,
      d.code AS department_code,
      COUNT(tk.id) AS total,
      SUM(CASE WHEN tk.status = 'Open' THEN 1 ELSE 0 END) AS open_count,
      SUM(CASE WHEN tk.status IN ('Assigned', 'In Progress', 'Pending') THEN 1 ELSE 0 END) AS active_count,
      SUM(CASE WHEN tk.status IN ('Resolved', 'Closed') THEN 1 ELSE 0 END) AS resolved_count,
      SUM(CASE WHEN tk.id IS NOT NULL AND tk.status NOT IN ('Resolved', 'Closed') AND tk.due_at < ? THEN 1 ELSE 0 END) AS overdue_count
    FROM departments d
    LEFT JOIN tickets tk ON tk.department_id = d.id
    GROUP BY d.id
    ORDER BY total DESC, d.name ASC
  `).all(nowIso);

  const recentFeedback = db.prepare(`
    SELECT
      f.*,
      tk.ticket_code,
      tk.title AS ticket_title,
      eu.full_name AS employee_name,
      tu.full_name AS technician_name
    FROM feedback f
    JOIN tickets tk ON tk.id = f.ticket_id
    JOIN users eu ON eu.id = f.employee_id
    LEFT JOIN technicians t ON t.id = f.technician_id
    LEFT JOIN users tu ON tu.id = t.user_id
    ORDER BY f.created_at DESC
    LIMIT 15
  `).all();

  res.json({
    technicians: getTechnicianSummaries(),
    byCategory,
    byDepartment,
    byPriority: getPriorityBreakdown(),
    recentFeedback,
    avgResolutionHours: computeAverageResolutionHours(),
  });
});

app.get('/api/admin/reports/export', requireAuth, requireRole('admin'), (_req: AuthedRequest, res: Response) => {
  const rows = db.prepare(`
    SELECT
      tk.ticket_code, tk.title, tk.category, tk.priority, tk.status,
      d.name AS department, emp.full_name AS employee,
      COALESCE(tu.full_name, 'Unassigned') AS technician,
      tk.created_at, tk.due_at, COALESCE(tk.resolved_at, '') AS resolved_at,
      COALESCE(f.rating, '') AS rating
    FROM tickets tk
    JOIN departments d ON d.id = tk.department_id
    JOIN users emp ON emp.id = tk.employee_id
    LEFT JOIN technicians t ON t.id = tk.assigned_technician_id
    LEFT JOIN users tu ON tu.id = t.user_id
    LEFT JOIN feedback f ON f.ticket_id = tk.id
    ORDER BY tk.id DESC
  `).all() as Array<Record<string, unknown>>;

  const header = ['Ticket ID', 'Title', 'Category', 'Priority', 'Status', 'Department', 'Employee', 'Technician', 'Created At', 'Due At', 'Resolved At', 'Rating'];
  const lines = [header.map(csvEscape).join(',')];
  for (const r of rows) {
    lines.push([
      r.ticket_code, r.title, r.category, r.priority, r.status,
      r.department, r.employee, r.technician, r.created_at, r.due_at, r.resolved_at, r.rating,
    ].map(csvEscape).join(','));
  }

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="it-helpdesk-tickets-report.csv"');
  res.send(lines.join('\r\n'));
});

// Download complete PHP + MySQL + Bootstrap 5 XAMPP package
app.get('/api/xampp-package/download', (_req: Request, res: Response) => {
  const phpDir = path.resolve(process.cwd(), 'IT-Helpdesk-System');
  if (!fs.existsSync(phpDir)) {
    res.status(404).json({ error: 'PHP/MySQL XAMPP package directory not found.' });
    return;
  }
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', 'attachment; filename="IT-Helpdesk-System-XAMPP.zip"');

  const archive = new ZipArchive({ zlib: { level: 9 } });
  archive.on('error', () => {
    if (!res.headersSent) res.status(500).json({ error: 'Failed to build ZIP archive.' });
  });
  archive.pipe(res);
  archive.directory(phpDir, 'IT-Helpdesk-System');
  void archive.finalize();
});

app.get('/api/xampp-package/files', (_req: Request, res: Response) => {
  const phpDir = path.resolve(process.cwd(), 'IT-Helpdesk-System');
  if (!fs.existsSync(phpDir)) {
    res.json({ files: [] });
    return;
  }
  const collected: Array<{ path: string; size: number }> = [];
  const walk = (dir: string, relBase: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      const rel = relBase ? `${relBase}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        walk(full, rel);
      } else {
        collected.push({ path: rel, size: fs.statSync(full).size });
      }
    }
  };
  walk(phpDir, '');
  collected.sort((a, b) => a.path.localeCompare(b.path));
  res.json({ files: collected });
});

// JSON error handler for API
app.use('/api', (err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error('API Error:', err.message);
  res.status(500).json({ error: 'An unexpected server error occurred. Please try again.' });
});

// Keep enrichTicket referenced for type checking
void enrichTicket;

async function startServer() {
  const PORT = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`IT Helpdesk server listening on http://localhost:${PORT}`);
  });
}

void startServer();
