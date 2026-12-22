import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import bcrypt from 'bcryptjs';

const DATA_DIR = path.resolve(process.cwd(), 'data');
export const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
const DB_PATH = path.join(DATA_DIR, 'it_helpdesk.sqlite');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

export const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');

export function computeDueDate(priority: string, fromDate = new Date()): string {
  const hoursMap: Record<string, number> = {
    Critical: 4,
    High: 12,
    Medium: 24,
    Low: 72,
  };
  const hours = hoursMap[priority] ?? 24;
  return new Date(fromDate.getTime() + hours * 3600 * 1000).toISOString();
}

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS departments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      code TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('employee', 'technician', 'admin')),
      department_id INTEGER REFERENCES departments(id) ON DELETE SET NULL,
      phone TEXT NOT NULL DEFAULT '',
      job_title TEXT NOT NULL DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS technicians (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      specialization TEXT NOT NULL DEFAULT 'General IT Support',
      skill_level TEXT NOT NULL CHECK (skill_level IN ('L1 Support', 'L2 Specialist', 'L3 Senior Engineer')) DEFAULT 'L1 Support',
      max_concurrent_tickets INTEGER NOT NULL DEFAULT 10,
      availability_status TEXT NOT NULL CHECK (availability_status IN ('Available', 'Busy', 'Away')) DEFAULT 'Available',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS tickets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ticket_code TEXT NOT NULL UNIQUE,
      employee_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      department_id INTEGER NOT NULL REFERENCES departments(id) ON DELETE RESTRICT,
      assigned_technician_id INTEGER REFERENCES technicians(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      category TEXT NOT NULL CHECK (category IN ('Hardware', 'Software', 'Network', 'Email', 'Printer', 'Account Access', 'Other')),
      priority TEXT NOT NULL CHECK (priority IN ('Low', 'Medium', 'High', 'Critical')),
      status TEXT NOT NULL CHECK (status IN ('Open', 'Assigned', 'In Progress', 'Pending', 'Resolved', 'Closed')) DEFAULT 'Open',
      attachment_name TEXT,
      attachment_path TEXT,
      attachment_mime TEXT,
      attachment_size INTEGER,
      resolution_notes TEXT,
      troubleshooting_notes TEXT,
      due_at TEXT NOT NULL,
      resolved_at TEXT,
      closed_at TEXT,
      reopen_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ticket_assignments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ticket_id INTEGER NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
      technician_id INTEGER NOT NULL REFERENCES technicians(id) ON DELETE RESTRICT,
      assigned_by INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      assignment_type TEXT NOT NULL CHECK (assignment_type IN ('Manager Assigned', 'Self Accepted', 'Reassigned')),
      notes TEXT,
      assigned_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ticket_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ticket_id INTEGER NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
      changed_by INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      action TEXT NOT NULL,
      old_status TEXT,
      new_status TEXT,
      old_priority TEXT,
      new_priority TEXT,
      notes TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      ticket_id INTEGER REFERENCES tickets(id) ON DELETE CASCADE,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS feedback (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ticket_id INTEGER NOT NULL UNIQUE REFERENCES tickets(id) ON DELETE CASCADE,
      employee_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      technician_id INTEGER REFERENCES technicians(id) ON DELETE SET NULL,
      rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
      comments TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      csrf_token TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_tickets_status ON tickets(status);
    CREATE INDEX IF NOT EXISTS idx_tickets_priority ON tickets(priority);
    CREATE INDEX IF NOT EXISTS idx_tickets_employee ON tickets(employee_id);
    CREATE INDEX IF NOT EXISTS idx_tickets_tech ON tickets(assigned_technician_id);
    CREATE INDEX IF NOT EXISTS idx_tickets_dept ON tickets(department_id);
    CREATE INDEX IF NOT EXISTS idx_tickets_created ON tickets(created_at);
    CREATE INDEX IF NOT EXISTS idx_history_ticket ON ticket_history(ticket_id);
    CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read);
  `);

  const deptCountRow = db.prepare('SELECT COUNT(*) as count FROM departments').get() as { count: number };
  if (deptCountRow.count === 0) {
    seedDatabase();
  }
}

function isoHoursAgo(hoursAgo: number): string {
  return new Date(Date.now() - hoursAgo * 3600 * 1000).toISOString();
}

function seedDatabase() {
  const now = new Date().toISOString();

  const insertDept = db.prepare(
    'INSERT INTO departments (name, code, description, created_at) VALUES (?, ?, ?, ?)'
  );
  const departments = [
    ['Information Technology', 'IT', 'Core infrastructure, endpoints, networking, and service desk operations.'],
    ['Human Resources', 'HR', 'People operations, onboarding, payroll systems, and employee records.'],
    ['Finance & Accounts', 'FIN', 'Accounting software, ERP workstations, billing, and audit compliance.'],
    ['Sales & Marketing', 'SLS', 'CRM platforms, customer communications, and presentation devices.'],
    ['Operations', 'OPS', 'Facility logistics, inventory scanners, warehouse printers, and floor terminals.'],
    ['Engineering & R&D', 'ENG', 'Developer workstations, CI/CD access, VPN gateways, and lab networks.'],
  ];
  for (const [name, code, desc] of departments) {
    insertDept.run(name, code, desc, isoHoursAgo(720));
  }

  const adminHash = bcrypt.hashSync('Admin@123', 10);
  const techHash = bcrypt.hashSync('Tech@123', 10);
  const empHash = bcrypt.hashSync('Emp@123', 10);

  const insertUser = db.prepare(`
    INSERT INTO users (full_name, email, password_hash, role, department_id, phone, job_title, is_active, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
  `);

  // 1: Admin
  insertUser.run('Gnane', 'gnane@ithelpdesk.edu', adminHash, 'admin', 1, '+91 98400 10001', 'IT Service Manager', isoHoursAgo(700), now);
  // 2, 3, 4: Technicians
  insertUser.run('Arjun Mehta', 'arjun@ithelpdesk.edu', techHash, 'technician', 1, '+91 98400 10002', 'Senior Network Engineer', isoHoursAgo(680), now);
  insertUser.run('Priya Nair', 'priya.nair@ithelpdesk.edu', techHash, 'technician', 1, '+91 98400 10003', 'Systems & Email Specialist', isoHoursAgo(660), now);
  insertUser.run('Rohan Kulkarni', 'rohan.kulkarni@ithelpdesk.edu', techHash, 'technician', 1, '+91 98400 10004', 'Hardware & Deskside Support', isoHoursAgo(640), now);
  // 5, 6, 7, 8: Employees
  insertUser.run('Ananya Sharma', 'karn@ithelpdesk.edu', empHash, 'employee', 3, '+91 98400 20001', 'Financial Analyst', isoHoursAgo(600), now);
  insertUser.run('Vikram Reddy', 'vikram.reddy@ithelpdesk.edu', empHash, 'employee', 6, '+91 98400 20002', 'Software Engineer', isoHoursAgo(590), now);
  insertUser.run('Sneha Patel', 'sneha.patel@ithelpdesk.edu', empHash, 'employee', 2, '+91 98400 20003', 'HR Coordinator', isoHoursAgo(580), now);
  insertUser.run('Karthik Iyer', 'karthik.iyer@ithelpdesk.edu', empHash, 'employee', 5, '+91 98400 20004', 'Operations Executive', isoHoursAgo(570), now);
  insertUser.run('Meera Joshi', 'meera.joshi@ithelpdesk.edu', empHash, 'employee', 4, '+91 98400 20005', 'Campaign Lead', isoHoursAgo(550), now);

  const insertTech = db.prepare(`
    INSERT INTO technicians (user_id, specialization, skill_level, max_concurrent_tickets, availability_status, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  insertTech.run(2, 'Network & Security', 'L3 Senior Engineer', 12, 'Available', isoHoursAgo(680));
  insertTech.run(3, 'Software, Email & Identity', 'L2 Specialist', 10, 'Available', isoHoursAgo(660));
  insertTech.run(4, 'Hardware & Printers', 'L1 Support', 10, 'Busy', isoHoursAgo(640));

  const insertTicket = db.prepare(`
    INSERT INTO tickets (
      ticket_code, employee_id, department_id, assigned_technician_id,
      title, description, category, priority, status,
      resolution_notes, troubleshooting_notes,
      due_at, resolved_at, closed_at, reopen_count, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertAssignment = db.prepare(`
    INSERT INTO ticket_assignments (ticket_id, technician_id, assigned_by, assignment_type, notes, assigned_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const insertHistory = db.prepare(`
    INSERT INTO ticket_history (ticket_id, changed_by, action, old_status, new_status, old_priority, new_priority, notes, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertNotification = db.prepare(`
    INSERT INTO notifications (user_id, ticket_id, type, title, message, is_read, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const insertFeedback = db.prepare(`
    INSERT INTO feedback (ticket_id, employee_id, technician_id, rating, comments, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const seedTickets: Array<{
    code: string; emp: number; dept: number; tech: number | null;
    title: string; desc: string; category: string; priority: string; status: string;
    createdH: number; updatedH: number; dueHFromCreate: number;
    resolvedH?: number; closedH?: number; resNotes?: string; troubleNotes?: string;
    rating?: number; feedbackText?: string;
  }> = [
    {
      code: 'IT-2026-0001', emp: 6, dept: 6, tech: 1,
      title: 'Corporate VPN disconnects every 10 minutes on Linux laptop',
      desc: 'Since the Monday firewall update, the WireGuard corporate VPN tunnel drops consistently after 10 minutes during remote build deployments. Error logged: handshake timeout.',
      category: 'Network', priority: 'Critical', status: 'In Progress',
      createdH: 9, updatedH: 1, dueHFromCreate: 4, // Overdue critical
      troubleNotes: 'Captured packet trace on gateway fw-02. Investigating MTU fragmentation and idle NAT keepalive settings for peer group eng-vpn.',
    },
    {
      code: 'IT-2026-0002', emp: 5, dept: 3, tech: 2,
      title: 'Unable to send outbound emails with PDF invoices',
      desc: 'Outlook displays Error 0x800CCC0F when sending attachments larger than 2 MB to external vendor domains. Inbound mail arrives normally.',
      category: 'Email', priority: 'High', status: 'Assigned',
      createdH: 16, updatedH: 5, dueHFromCreate: 12, // Overdue high
      troubleNotes: 'Queued mailbox quota and SMTP relay size limit check on mail-relay-01.',
    },
    {
      code: 'IT-2026-0003', emp: 8, dept: 5, tech: 3,
      title: 'Warehouse barcode label printer offline on Bay 3',
      desc: 'Zebra thermal printer on Bay 3 packing station shows solid red status LED and refuses print jobs sent from the dispatch terminal.',
      category: 'Printer', priority: 'High', status: 'Pending',
      createdH: 20, updatedH: 3, dueHFromCreate: 12, // Overdue high
      troubleNotes: 'Tested USB and Ethernet ports. Identified faulty print head sensor; awaiting replacement cartridge from vendor (ETA tomorrow morning).',
    },
    {
      code: 'IT-2026-0004', emp: 7, dept: 2, tech: null,
      title: 'New hire SSO account provisioning for HR portal',
      desc: 'Onboarding scheduled for Thursday. Please provision Active Directory login, corporate email, and Workday SSO access for two incoming analysts.',
      category: 'Account Access', priority: 'Medium', status: 'Open',
      createdH: 4, updatedH: 4, dueHFromCreate: 24,
    },
    {
      code: 'IT-2026-0005', emp: 9, dept: 4, tech: null,
      title: 'Figma and Adobe Creative Cloud license renewal error',
      desc: 'Desktop Creative Cloud app asks to renew team seat after password rotation. Need license re-assignment before client pitch deck review.',
      category: 'Software', priority: 'High', status: 'Open',
      createdH: 2, updatedH: 2, dueHFromCreate: 12,
    },
    {
      code: 'IT-2026-0006', emp: 5, dept: 3, tech: 2,
      title: 'ERP reconciliation module crashes during CSV export',
      desc: 'Running the monthly Q4 ledger export to CSV freezes the browser tab and returns HTTP 504 after approximately 60 seconds.',
      category: 'Software', priority: 'Medium', status: 'In Progress',
      createdH: 14, updatedH: 2, dueHFromCreate: 24,
      troubleNotes: 'Reproduced on Chrome 131 with 45k rows. Coordinating temporary memory limit adjustment and streaming export flag.',
    },
    {
      code: 'IT-2026-0007', emp: 8, dept: 5, tech: 3,
      title: 'Floor docking station USB-C charging intermittent',
      desc: 'Conference Room B dock stops charging ThinkPad T14 intermittently during standup calls and disconnects the external HDMI display.',
      category: 'Hardware', priority: 'Low', status: 'Assigned',
      createdH: 10, updatedH: 6, dueHFromCreate: 72,
    },
    {
      code: 'IT-2026-0008', emp: 6, dept: 6, tech: 1,
      title: 'GitLab SSH key rejected after MFA policy migration',
      desc: 'Internal GitLab server rejects ed25519 keys for push/pull operations after enabling conditional access policy yesterday afternoon.',
      category: 'Account Access', priority: 'High', status: 'Resolved',
      createdH: 38, updatedH: 30, dueHFromCreate: 12, resolvedH: 30,
      troubleNotes: 'Checked sshd authorized keys command and LDAP group sync.',
      resNotes: 'Added Engineering R&D security group to the GitLab SSH conditional access allowlist and triggered immediate directory sync. Verified push/pull access with user.',
      rating: 5,
      feedbackText: 'Quick root-cause diagnosis and clear communication throughout the issue.',
    },
    {
      code: 'IT-2026-0009', emp: 7, dept: 2, tech: 2,
      title: 'Shared HR policy mailbox missing delegate permissions',
      desc: 'After upgrading to Outlook 365 desktop, hr-policies@ithelpdesk.edu no longer appears in the left folder pane for HR coordinators.',
      category: 'Email', priority: 'Medium', status: 'Resolved',
      createdH: 52, updatedH: 45, dueHFromCreate: 24, resolvedH: 45,
      troubleNotes: 'Reviewed Exchange Online FullAccess and Automapping flags.',
      resNotes: 'Re-granted FullAccess and SendAs permissions with Automapping enabled on hr-policies shared mailbox. Confirmed mailbox synced properly on employee workstation.',
      rating: 4,
      feedbackText: 'Issue resolved cleanly on the first attempt.',
    },
    {
      code: 'IT-2026-0010', emp: 9, dept: 4, tech: 3,
      title: 'Second monitor flickering at 60Hz on Sales desk 14',
      desc: 'Dell 27-inch external monitor blanks out for 2 seconds whenever spreadsheets scroll quickly. DisplayPort cable appears slightly bent.',
      category: 'Hardware', priority: 'Low', status: 'Closed',
      createdH: 96, updatedH: 80, dueHFromCreate: 72, resolvedH: 84, closedH: 80,
      troubleNotes: 'Swapped DisplayPort cable and tested refresh rate at 60Hz.',
      resNotes: 'Replaced damaged DisplayPort 1.4 cable with shielded cable and updated Intel Iris Xe graphics driver to latest stable release. Verified zero flicker during 30-minute stress test.',
      rating: 5,
      feedbackText: 'Rohan replaced the cable within an hour and tested everything thoroughly.',
    },
    {
      code: 'IT-2026-0011', emp: 6, dept: 6, tech: 1,
      title: 'Lab VLAN 40 unable to reach internal package registry',
      desc: 'Test bench machines on Floor 3 Lab VLAN 40 time out on TCP 443 when pulling npm and PyPI artifacts from the internal proxy.',
      category: 'Network', priority: 'Critical', status: 'Resolved',
      createdH: 72, updatedH: 69, dueHFromCreate: 4, resolvedH: 69,
      troubleNotes: 'Inspected ACL rule changes from scheduled maintenance window.',
      resNotes: 'Restored missing outbound ACL permit entry for VLAN 40 to nexus-proxy (10.24.8.12:443) and committed firewall configuration. Confirmed artifact downloads succeed across all benches.',
      rating: 5,
      feedbackText: 'Critical lab blocker cleared in under three hours. Excellent work.',
    },
    {
      code: 'IT-2026-0012', emp: 5, dept: 3, tech: 3,
      title: 'Finance floor 2 HP LaserJet duplex jam on tray 2',
      desc: 'Every double-sided print job jams inside the duplex unit when feeding standard 80gsm A4 sheets from tray 2.',
      category: 'Printer', priority: 'Medium', status: 'Closed',
      createdH: 140, updatedH: 120, dueHFromCreate: 24, resolvedH: 128, closedH: 120,
      troubleNotes: 'Removed debris and inspected tray 2 feed rollers.',
      resNotes: 'Cleaned worn pickup and separation rollers in tray 2, cleared residual paper fragment inside duplexer path, and ran 20-page duplex test pack with zero jams.',
      rating: 4,
      feedbackText: 'Printer works smoothly again for batch report printing.',
    },
    {
      code: 'IT-2026-0013', emp: 7, dept: 2, tech: null,
      title: 'Request dual-factor token reset for payroll authenticator',
      desc: 'Replaced damaged mobile handset over the weekend and need Microsoft Authenticator MFA enrollment reset for payroll portal sign-in.',
      category: 'Account Access', priority: 'Medium', status: 'Open',
      createdH: 1, updatedH: 1, dueHFromCreate: 24,
    },
    {
      code: 'IT-2026-0014', emp: 8, dept: 5, tech: 1,
      title: 'Wi-Fi dead zone near loading dock gate 2 handheld scanners',
      desc: 'Inventory scanners lose wireless signal between aisle 9 and gate 2, forcing operators to walk back to the office to sync manifests.',
      category: 'Network', priority: 'Medium', status: 'In Progress',
      createdH: 18, updatedH: 3, dueHFromCreate: 24,
      troubleNotes: 'Conducted RSSI survey; AP-OPS-04 is showing degraded 5GHz transmit power. Testing channel reassignment and preparing AP replacement quote.',
    },
  ];

  seedTickets.forEach((t, idx) => {
    const createdAt = isoHoursAgo(t.createdH);
    const updatedAt = isoHoursAgo(t.updatedH);
    const dueAt = new Date(Date.parse(createdAt) + t.dueHFromCreate * 3600 * 1000).toISOString();
    const resolvedAt = t.resolvedH !== undefined ? isoHoursAgo(t.resolvedH) : null;
    const closedAt = t.closedH !== undefined ? isoHoursAgo(t.closedH) : null;

    const info = insertTicket.run(
      t.code, t.emp, t.dept, t.tech,
      t.title, t.desc, t.category, t.priority, t.status,
      t.resNotes ?? null, t.troubleNotes ?? null,
      dueAt, resolvedAt, closedAt, 0, createdAt, updatedAt
    );
    const ticketId = Number(info.lastInsertRowid);

    insertHistory.run(
      ticketId, t.emp, 'Ticket Created', null, 'Open', null, t.priority,
      `Submitted under ${t.category} category.`, createdAt
    );

    if (t.tech !== null) {
      const assignedAt = isoHoursAgo(Math.max(t.updatedH, t.createdH - 0.5));
      insertAssignment.run(ticketId, t.tech, 1, 'Manager Assigned', 'Assigned based on specialization and queue capacity.', assignedAt);
      insertHistory.run(ticketId, 1, 'Assigned to Technician', 'Open', 'Assigned', t.priority, t.priority, 'Assigned by IT Service Manager.', assignedAt);

      const techUserId = t.tech + 1;
      if (t.status === 'In Progress' || t.status === 'Pending' || t.status === 'Resolved' || t.status === 'Closed') {
        insertHistory.run(
          ticketId, techUserId, 'Status Updated', 'Assigned',
          t.status === 'Pending' ? 'Pending' : 'In Progress',
          t.priority, t.priority,
          t.troubleNotes ?? 'Started diagnostics and root-cause analysis.',
          isoHoursAgo(Math.max(t.updatedH + 0.2, (t.resolvedH ?? t.updatedH) + 1))
        );
      }
      if ((t.status === 'Resolved' || t.status === 'Closed') && resolvedAt) {
        insertHistory.run(ticketId, techUserId, 'Ticket Resolved', 'In Progress', 'Resolved', t.priority, t.priority, t.resNotes ?? 'Resolved.', resolvedAt);
      }
      if (t.status === 'Closed' && closedAt) {
        insertHistory.run(ticketId, 1, 'Ticket Closed', 'Resolved', 'Closed', t.priority, t.priority, 'Confirmed with employee and closed.', closedAt);
      }
    }

    if (t.rating && t.feedbackText) {
      insertFeedback.run(ticketId, t.emp, t.tech, t.rating, t.feedbackText, isoHoursAgo(Math.max(1, (t.closedH ?? t.resolvedH ?? 2) - 1)));
    }

    // Notifications for realism
    if (idx < 5) {
      insertNotification.run(
        1, ticketId, 'ticket_created',
        `New Ticket ${t.code}`,
        `${t.title} (${t.priority} priority)`,
        idx > 2 ? 1 : 0,
        createdAt
      );
    }
    if (t.tech !== null && ['Assigned', 'In Progress', 'Pending'].includes(t.status)) {
      insertNotification.run(
        t.tech + 1, ticketId, 'ticket_assigned',
        `Assigned ${t.code}`,
        `You have been assigned: ${t.title}`,
        t.status === 'In Progress' ? 1 : 0,
        isoHoursAgo(t.updatedH)
      );
    }
    if (t.status === 'Resolved') {
      insertNotification.run(
        t.emp, ticketId, 'ticket_resolved',
        `Ticket Resolved: ${t.code}`,
        'Your ticket has been marked Resolved. Please review the resolution and submit feedback.',
        0,
        resolvedAt ?? updatedAt
      );
    }
  });

  // Sample feedback notification for admin
  insertNotification.run(1, 8, 'feedback_submitted', 'New Feedback on IT-2026-0008', 'Vikram Reddy rated resolution 5/5 stars.', 0, isoHoursAgo(29));
  insertNotification.run(2, 8, 'feedback_submitted', 'New Feedback on IT-2026-0008', 'Vikram Reddy rated your resolution 5/5 stars.', 0, isoHoursAgo(29));
}

export function generateNextTicketCode(): string {
  const year = new Date().getFullYear();
  const row = db
    .prepare("SELECT ticket_code FROM tickets WHERE ticket_code LIKE ? ORDER BY id DESC LIMIT 1")
    .get(`IT-${year}-%`) as { ticket_code: string } | undefined;

  let seq = 1;
  if (row?.ticket_code) {
    const parts = row.ticket_code.split('-');
    const parsed = parseInt(parts[2] ?? '0', 10);
    if (!Number.isNaN(parsed)) seq = parsed + 1;
  }
  return `IT-${year}-${String(seq).padStart(4, '0')}`;
}
