export type UserRole = 'employee' | 'technician' | 'admin';

export type TicketCategory =
  | 'Hardware'
  | 'Software'
  | 'Network'
  | 'Email'
  | 'Printer'
  | 'Account Access'
  | 'Other';

export type TicketPriority = 'Low' | 'Medium' | 'High' | 'Critical';

export type TicketStatus =
  | 'Open'
  | 'Assigned'
  | 'In Progress'
  | 'Pending'
  | 'Resolved'
  | 'Closed';

export const TICKET_CATEGORIES: TicketCategory[] = [
  'Hardware',
  'Software',
  'Network',
  'Email',
  'Printer',
  'Account Access',
  'Other',
];

export const TICKET_PRIORITIES: TicketPriority[] = [
  'Low',
  'Medium',
  'High',
  'Critical',
];

export const TICKET_STATUSES: TicketStatus[] = [
  'Open',
  'Assigned',
  'In Progress',
  'Pending',
  'Resolved',
  'Closed',
];

export interface Department {
  id: number;
  name: string;
  code: string;
  description: string;
  created_at: string;
  user_count?: number;
  ticket_count?: number;
}

export interface User {
  id: number;
  full_name: string;
  email: string;
  role: UserRole;
  department_id: number | null;
  department_name?: string | null;
  department_code?: string | null;
  phone: string;
  job_title: string;
  is_active: number;
  created_at: string;
  updated_at: string;
  technician_id?: number | null;
  specialization?: string | null;
  skill_level?: string | null;
  availability_status?: string | null;
  max_concurrent_tickets?: number | null;
}

export interface TechnicianSummary {
  id: number;
  user_id: number;
  full_name: string;
  email: string;
  phone: string;
  job_title: string;
  department_name: string | null;
  specialization: string;
  skill_level: string;
  availability_status: string;
  max_concurrent_tickets: number;
  is_active: number;
  assigned_count: number;
  in_progress_count: number;
  pending_count: number;
  resolved_count: number;
  avg_rating: number | null;
  feedback_count: number;
  avg_resolution_hours: number | null;
}

export interface Ticket {
  id: number;
  ticket_code: string;
  employee_id: number;
  employee_name?: string;
  employee_email?: string;
  employee_phone?: string;
  employee_job_title?: string;
  department_id: number;
  department_name?: string;
  department_code?: string;
  assigned_technician_id: number | null;
  technician_name?: string | null;
  technician_email?: string | null;
  technician_specialization?: string | null;
  title: string;
  description: string;
  category: TicketCategory;
  priority: TicketPriority;
  status: TicketStatus;
  attachment_name: string | null;
  attachment_path: string | null;
  attachment_mime: string | null;
  attachment_size: number | null;
  resolution_notes: string | null;
  troubleshooting_notes: string | null;
  due_at: string;
  resolved_at: string | null;
  closed_at: string | null;
  reopen_count: number;
  created_at: string;
  updated_at: string;
  is_overdue?: boolean;
  feedback?: Feedback | null;
}

export interface TicketHistoryEntry {
  id: number;
  ticket_id: number;
  changed_by: number;
  changed_by_name: string;
  changed_by_role: UserRole;
  action: string;
  old_status: string | null;
  new_status: string | null;
  old_priority: string | null;
  new_priority: string | null;
  notes: string | null;
  created_at: string;
}

export interface TicketAssignment {
  id: number;
  ticket_id: number;
  technician_id: number;
  technician_name: string;
  assigned_by: number;
  assigned_by_name: string;
  assignment_type: string;
  notes: string | null;
  assigned_at: string;
}

export interface NotificationItem {
  id: number;
  user_id: number;
  ticket_id: number | null;
  ticket_code?: string | null;
  type: string;
  title: string;
  message: string;
  is_read: number;
  created_at: string;
}

export interface Feedback {
  id: number;
  ticket_id: number;
  employee_id: number;
  employee_name?: string;
  technician_id: number | null;
  rating: number;
  comments: string | null;
  created_at: string;
}

export interface TicketDetailResponse {
  ticket: Ticket;
  history: TicketHistoryEntry[];
  assignments: TicketAssignment[];
  feedback: Feedback | null;
}

export interface PaginatedTickets {
  tickets: Ticket[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface EmployeeDashboardData {
  stats: {
    total: number;
    open: number;
    in_progress: number;
    pending: number;
    resolved: number;
    closed: number;
  };
  recentTickets: Ticket[];
}

export interface TechnicianDashboardData {
  stats: {
    assigned: number;
    pending: number;
    in_progress: number;
    resolved: number;
    unassigned_queue: number;
    overdue: number;
    avg_rating: number | null;
    avg_resolution_hours: number | null;
  };
  recentAssigned: Ticket[];
  availableTickets: Ticket[];
}

export interface AdminDashboardData {
  stats: {
    total: number;
    open: number;
    assigned: number;
    in_progress: number;
    pending: number;
    resolved: number;
    closed: number;
    overdue: number;
    avg_resolution_hours: number | null;
    avg_rating: number | null;
    total_employees: number;
    total_technicians: number;
    sla_compliance_pct: number;
  };
  technicianWorkload: TechnicianSummary[];
  departmentSummary: Array<{
    department_id: number;
    department_name: string;
    department_code: string;
    total_tickets: number;
    open_tickets: number;
    active_tickets: number;
    resolved_tickets: number;
    overdue_tickets: number;
  }>;
  priorityBreakdown: Array<{
    priority: TicketPriority;
    count: number;
    overdue: number;
  }>;
  recentTickets: Ticket[];
}
