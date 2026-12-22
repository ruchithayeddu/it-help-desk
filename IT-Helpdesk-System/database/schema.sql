-- =====================================================================
-- IT Helpdesk & Ticket Resolution Management System
-- Normalized MySQL Database Schema: it_helpdesk
-- Compatible with MySQL 8.0+ / MariaDB 10.4+ (XAMPP)
-- =====================================================================

DROP DATABASE IF EXISTS it_helpdesk;
CREATE DATABASE it_helpdesk CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE it_helpdesk;

-- 1. departments
CREATE TABLE departments (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE,
    code VARCHAR(16) NOT NULL UNIQUE,
    description VARCHAR(255) NOT NULL DEFAULT '',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- 2. users
CREATE TABLE users (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    full_name VARCHAR(120) NOT NULL,
    email VARCHAR(160) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    role ENUM('employee', 'technician', 'admin') NOT NULL DEFAULT 'employee',
    department_id INT UNSIGNED NULL,
    phone VARCHAR(32) NOT NULL DEFAULT '',
    job_title VARCHAR(100) NOT NULL DEFAULT '',
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_users_role (role),
    INDEX idx_users_dept (department_id),
    CONSTRAINT fk_users_department
        FOREIGN KEY (department_id) REFERENCES departments(id)
        ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB;

-- 3. technicians
CREATE TABLE technicians (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id INT UNSIGNED NOT NULL UNIQUE,
    specialization VARCHAR(100) NOT NULL DEFAULT 'General IT Support',
    skill_level ENUM('L1 Support', 'L2 Specialist', 'L3 Senior Engineer') NOT NULL DEFAULT 'L1 Support',
    max_concurrent_tickets INT UNSIGNED NOT NULL DEFAULT 10,
    availability_status ENUM('Available', 'Busy', 'Away') NOT NULL DEFAULT 'Available',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_technicians_user
        FOREIGN KEY (user_id) REFERENCES users(id)
        ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;

-- 4. tickets
CREATE TABLE tickets (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    ticket_code VARCHAR(32) NOT NULL UNIQUE,
    employee_id INT UNSIGNED NOT NULL,
    department_id INT UNSIGNED NOT NULL,
    assigned_technician_id INT UNSIGNED NULL,
    title VARCHAR(180) NOT NULL,
    description TEXT NOT NULL,
    category ENUM('Hardware', 'Software', 'Network', 'Email', 'Printer', 'Account Access', 'Other') NOT NULL,
    priority ENUM('Low', 'Medium', 'High', 'Critical') NOT NULL DEFAULT 'Medium',
    status ENUM('Open', 'Assigned', 'In Progress', 'Pending', 'Resolved', 'Closed') NOT NULL DEFAULT 'Open',
    attachment_name VARCHAR(255) NULL,
    attachment_path VARCHAR(255) NULL,
    attachment_mime VARCHAR(120) NULL,
    attachment_size INT UNSIGNED NULL,
    troubleshooting_notes TEXT NULL,
    resolution_notes TEXT NULL,
    due_at DATETIME NOT NULL,
    resolved_at DATETIME NULL,
    closed_at DATETIME NULL,
    reopen_count TINYINT UNSIGNED NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_tickets_status (status),
    INDEX idx_tickets_priority (priority),
    INDEX idx_tickets_employee (employee_id),
    INDEX idx_tickets_technician (assigned_technician_id),
    INDEX idx_tickets_department (department_id),
    INDEX idx_tickets_due_at (due_at),
    INDEX idx_tickets_created_at (created_at),
    CONSTRAINT fk_tickets_employee
        FOREIGN KEY (employee_id) REFERENCES users(id)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_tickets_department
        FOREIGN KEY (department_id) REFERENCES departments(id)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_tickets_technician
        FOREIGN KEY (assigned_technician_id) REFERENCES technicians(id)
        ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB;

-- 5. ticket_assignments
CREATE TABLE ticket_assignments (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    ticket_id INT UNSIGNED NOT NULL,
    technician_id INT UNSIGNED NOT NULL,
    assigned_by INT UNSIGNED NOT NULL,
    assignment_type ENUM('Manager Assigned', 'Self Accepted', 'Reassigned') NOT NULL,
    notes VARCHAR(500) NULL,
    assigned_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_assignments_ticket (ticket_id),
    INDEX idx_assignments_tech (technician_id),
    CONSTRAINT fk_assign_ticket
        FOREIGN KEY (ticket_id) REFERENCES tickets(id)
        ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_assign_tech
        FOREIGN KEY (technician_id) REFERENCES technicians(id)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_assign_by
        FOREIGN KEY (assigned_by) REFERENCES users(id)
        ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB;

-- 6. ticket_history
CREATE TABLE ticket_history (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    ticket_id INT UNSIGNED NOT NULL,
    changed_by INT UNSIGNED NOT NULL,
    action VARCHAR(100) NOT NULL,
    old_status VARCHAR(32) NULL,
    new_status VARCHAR(32) NULL,
    old_priority VARCHAR(32) NULL,
    new_priority VARCHAR(32) NULL,
    notes TEXT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_history_ticket (ticket_id),
    CONSTRAINT fk_history_ticket
        FOREIGN KEY (ticket_id) REFERENCES tickets(id)
        ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_history_user
        FOREIGN KEY (changed_by) REFERENCES users(id)
        ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB;

-- 7. notifications
CREATE TABLE notifications (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id INT UNSIGNED NOT NULL,
    ticket_id INT UNSIGNED NULL,
    type VARCHAR(50) NOT NULL,
    title VARCHAR(160) NOT NULL,
    message VARCHAR(500) NOT NULL,
    is_read TINYINT(1) NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_notifications_user_read (user_id, is_read),
    CONSTRAINT fk_notifications_user
        FOREIGN KEY (user_id) REFERENCES users(id)
        ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_notifications_ticket
        FOREIGN KEY (ticket_id) REFERENCES tickets(id)
        ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;

-- 8. feedback
CREATE TABLE feedback (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    ticket_id INT UNSIGNED NOT NULL UNIQUE,
    employee_id INT UNSIGNED NOT NULL,
    technician_id INT UNSIGNED NULL,
    rating TINYINT UNSIGNED NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comments TEXT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_feedback_ticket
        FOREIGN KEY (ticket_id) REFERENCES tickets(id)
        ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_feedback_employee
        FOREIGN KEY (employee_id) REFERENCES users(id)
        ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_feedback_technician
        FOREIGN KEY (technician_id) REFERENCES technicians(id)
        ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB;

-- =====================================================================
-- SAMPLE DATA FOR TESTING
-- Sample Passwords (bcrypt hashed for PHP password_verify()):
--   Manager / Admin : Admin@123
--   Technician      : Tech@123
--   Employee        : Emp@123
-- =====================================================================

INSERT INTO departments (name, code, description) VALUES
('Information Technology', 'IT', 'Core infrastructure, endpoints, networking, and service desk operations.'),
('Human Resources', 'HR', 'People operations, onboarding, payroll systems, and employee records.'),
('Finance & Accounts', 'FIN', 'Accounting software, ERP workstations, billing, and audit compliance.'),
('Sales & Marketing', 'SLS', 'CRM platforms, customer communications, and presentation devices.'),
('Operations', 'OPS', 'Facility logistics, inventory scanners, warehouse printers, and floor terminals.'),
('Engineering & R&D', 'ENG', 'Developer workstations, CI/CD access, VPN gateways, and lab networks.');

INSERT INTO users (full_name, email, password_hash, role, department_id, phone, job_title, is_active) VALUES
('Gnane', 'gnane@ithelpdesk.edu', '$2y$10$Gsgo82ws3uz35X5jpLz91OODjhGwVxh9uXFXIAUjoTJFLD6D12Z52', 'admin', 1, '+91 98400 10001', 'IT Service Manager', 1),
('Arjun Mehta', 'arjun@ithelpdesk.edu', '$2y$10$eLJc3KsWA2x2MlzhauQS8.y4b/MaOz434SFkWj2SM0hKaEuWJlWZC', 'technician', 1, '+91 98400 10002', 'Senior Network Engineer', 1),
('Priya Nair', 'priya.nair@ithelpdesk.edu', '$2y$10$eLJc3KsWA2x2MlzhauQS8.y4b/MaOz434SFkWj2SM0hKaEuWJlWZC', 'technician', 1, '+91 98400 10003', 'Systems & Email Specialist', 1),
('Rohan Kulkarni', 'rohan.kulkarni@ithelpdesk.edu', '$2y$10$eLJc3KsWA2x2MlzhauQS8.y4b/MaOz434SFkWj2SM0hKaEuWJlWZC', 'technician', 1, '+91 98400 10004', 'Hardware & Deskside Support', 1),
('Ananya Sharma', 'karn@ithelpdesk.edu', '$2y$10$//rjYewH/Tqea3RrgfqIsOJ5Mfr6SOVN5KDF9GoVA9MpTxVSAJJb2', 'employee', 3, '+91 98400 20001', 'Financial Analyst', 1),
('Vikram Reddy', 'vikram.reddy@ithelpdesk.edu', '$2y$10$//rjYewH/Tqea3RrgfqIsOJ5Mfr6SOVN5KDF9GoVA9MpTxVSAJJb2', 'employee', 6, '+91 98400 20002', 'Software Engineer', 1),
('Sneha Patel', 'sneha.patel@ithelpdesk.edu', '$2y$10$//rjYewH/Tqea3RrgfqIsOJ5Mfr6SOVN5KDF9GoVA9MpTxVSAJJb2', 'employee', 2, '+91 98400 20003', 'HR Coordinator', 1),
('Karthik Iyer', 'karthik.iyer@ithelpdesk.edu', '$2y$10$//rjYewH/Tqea3RrgfqIsOJ5Mfr6SOVN5KDF9GoVA9MpTxVSAJJb2', 'employee', 5, '+91 98400 20004', 'Operations Executive', 1);

INSERT INTO technicians (user_id, specialization, skill_level, max_concurrent_tickets, availability_status) VALUES
(2, 'Network & Security', 'L3 Senior Engineer', 12, 'Available'),
(3, 'Software, Email & Identity', 'L2 Specialist', 10, 'Available'),
(4, 'Hardware & Printers', 'L1 Support', 10, 'Busy');

INSERT INTO tickets (
    ticket_code, employee_id, department_id, assigned_technician_id,
    title, description, category, priority, status,
    troubleshooting_notes, resolution_notes, due_at, resolved_at, closed_at, created_at, updated_at
) VALUES
('IT-2026-0001', 6, 6, 1, 'Corporate VPN disconnects every 10 minutes on Linux laptop',
 'Since the Monday firewall update, the WireGuard corporate VPN tunnel drops consistently after 10 minutes during remote build deployments.',
 'Network', 'Critical', 'In Progress',
 'Captured packet trace on gateway fw-02. Investigating MTU fragmentation and idle NAT keepalive settings.',
 NULL, DATE_SUB(NOW(), INTERVAL 5 HOUR), NULL, NULL, DATE_SUB(NOW(), INTERVAL 9 HOUR), DATE_SUB(NOW(), INTERVAL 1 HOUR)),

('IT-2026-0002', 5, 3, 2, 'Unable to send outbound emails with PDF invoices',
 'Outlook displays Error 0x800CCC0F when sending attachments larger than 2 MB to external vendor domains.',
 'Email', 'High', 'Assigned',
 'Queued mailbox quota and SMTP relay size limit check.',
 NULL, DATE_SUB(NOW(), INTERVAL 4 HOUR), NULL, NULL, DATE_SUB(NOW(), INTERVAL 16 HOUR), DATE_SUB(NOW(), INTERVAL 5 HOUR)),

('IT-2026-0003', 8, 5, 3, 'Warehouse barcode label printer offline on Bay 3',
 'Zebra thermal printer on Bay 3 packing station shows solid red status LED and refuses print jobs.',
 'Printer', 'High', 'Pending',
 'Tested USB and Ethernet ports. Awaiting replacement print head sensor cartridge from vendor.',
 NULL, DATE_SUB(NOW(), INTERVAL 8 HOUR), NULL, NULL, DATE_SUB(NOW(), INTERVAL 20 HOUR), DATE_SUB(NOW(), INTERVAL 3 HOUR)),

('IT-2026-0004', 7, 2, NULL, 'New hire SSO account provisioning for HR portal',
 'Onboarding scheduled for Thursday. Please provision AD login, corporate email, and Workday SSO access.',
 'Account Access', 'Medium', 'Open', NULL, NULL,
 DATE_ADD(NOW(), INTERVAL 20 HOUR), NULL, NULL, DATE_SUB(NOW(), INTERVAL 4 HOUR), DATE_SUB(NOW(), INTERVAL 4 HOUR)),

('IT-2026-0005', 5, 3, 2, 'ERP reconciliation module crashes during CSV export',
 'Running monthly Q4 ledger export to CSV freezes browser tab and returns HTTP 504 after 60 seconds.',
 'Software', 'Medium', 'In Progress',
 'Reproduced with 45k rows; coordinating streaming export flag.',
 NULL, DATE_ADD(NOW(), INTERVAL 10 HOUR), NULL, NULL, DATE_SUB(NOW(), INTERVAL 14 HOUR), DATE_SUB(NOW(), INTERVAL 2 HOUR)),

('IT-2026-0006', 6, 6, 1, 'GitLab SSH key rejected after MFA policy migration',
 'Internal GitLab server rejects ed25519 keys for push/pull operations after enabling conditional access.',
 'Account Access', 'High', 'Resolved',
 'Checked sshd authorized keys command and LDAP group sync.',
 'Added Engineering R&D security group to the GitLab SSH conditional access allowlist and verified push/pull access.',
 DATE_SUB(NOW(), INTERVAL 26 HOUR), DATE_SUB(NOW(), INTERVAL 30 HOUR), NULL, DATE_SUB(NOW(), INTERVAL 38 HOUR), DATE_SUB(NOW(), INTERVAL 30 HOUR)),

('IT-2026-0007', 7, 2, 2, 'Shared HR policy mailbox missing delegate permissions',
 'hr-policies@ithelpdesk.edu no longer appears in Outlook left folder pane for HR coordinators.',
 'Email', 'Medium', 'Resolved',
 'Reviewed Exchange Online FullAccess and Automapping flags.',
 'Re-granted FullAccess and SendAs permissions with Automapping enabled on hr-policies shared mailbox.',
 DATE_SUB(NOW(), INTERVAL 28 HOUR), DATE_SUB(NOW(), INTERVAL 45 HOUR), NULL, DATE_SUB(NOW(), INTERVAL 52 HOUR), DATE_SUB(NOW(), INTERVAL 45 HOUR)),

('IT-2026-0008', 8, 5, 3, 'Finance floor 2 HP LaserJet duplex jam on tray 2',
 'Every double-sided print job jams inside the duplex unit when feeding standard 80gsm A4 sheets.',
 'Printer', 'Medium', 'Closed',
 'Inspected tray 2 feed rollers and duplexer path.',
 'Cleaned worn pickup rollers in tray 2, cleared residual paper fragment, and ran 20-page duplex test pack cleanly.',
 DATE_SUB(NOW(), INTERVAL 116 HOUR), DATE_SUB(NOW(), INTERVAL 128 HOUR), DATE_SUB(NOW(), INTERVAL 120 HOUR), DATE_SUB(NOW(), INTERVAL 140 HOUR), DATE_SUB(NOW(), INTERVAL 120 HOUR));

INSERT INTO ticket_assignments (ticket_id, technician_id, assigned_by, assignment_type, notes) VALUES
(1, 1, 1, 'Manager Assigned', 'Critical network VPN drop assigned to L3 network engineer.'),
(2, 2, 1, 'Manager Assigned', 'Email relay investigation.'),
(3, 3, 1, 'Manager Assigned', 'On-site hardware printer inspection.'),
(5, 2, 1, 'Manager Assigned', 'Software export timeout debugging.'),
(6, 1, 1, 'Manager Assigned', 'Conditional access group sync.'),
(7, 2, 1, 'Manager Assigned', 'Shared mailbox permissions.'),
(8, 3, 1, 'Manager Assigned', 'Tray 2 roller servicing.');

INSERT INTO ticket_history (ticket_id, changed_by, action, old_status, new_status, notes) VALUES
(1, 6, 'Ticket Created', NULL, 'Open', 'Submitted under Network category.'),
(1, 1, 'Assigned to Technician', 'Open', 'Assigned', 'Assigned to Arjun Mehta.'),
(1, 2, 'Status Updated', 'Assigned', 'In Progress', 'Captured packet trace on gateway fw-02.'),
(2, 5, 'Ticket Created', NULL, 'Open', 'Submitted under Email category.'),
(2, 1, 'Assigned to Technician', 'Open', 'Assigned', 'Assigned to Priya Nair.'),
(3, 8, 'Ticket Created', NULL, 'Open', 'Submitted under Printer category.'),
(3, 1, 'Assigned to Technician', 'Open', 'Assigned', 'Assigned to Rohan Kulkarni.'),
(3, 4, 'Status Updated', 'Assigned', 'Pending', 'Waiting on replacement sensor cartridge.'),
(4, 7, 'Ticket Created', NULL, 'Open', 'Submitted under Account Access category.'),
(6, 6, 'Ticket Created', NULL, 'Open', 'Submitted under Account Access category.'),
(6, 2, 'Ticket Resolved', 'In Progress', 'Resolved', 'Updated conditional access allowlist and verified SSH push/pull.'),
(8, 4, 'Ticket Resolved', 'In Progress', 'Resolved', 'Cleaned rollers and tested 20-page duplex print.'),
(8, 1, 'Ticket Closed', 'Resolved', 'Closed', 'Verified with requester and closed ticket.');

INSERT INTO feedback (ticket_id, employee_id, technician_id, rating, comments) VALUES
(6, 6, 1, 5, 'Quick root-cause diagnosis and clear communication throughout.'),
(7, 7, 2, 4, 'Issue resolved cleanly on the first attempt.'),
(8, 8, 3, 5, 'Printer works smoothly again for batch report printing.');

INSERT INTO notifications (user_id, ticket_id, type, title, message, is_read) VALUES
(1, 1, 'ticket_created', 'New Critical Ticket IT-2026-0001', 'Corporate VPN disconnects every 10 minutes on Linux laptop', 0),
(1, 4, 'ticket_created', 'New Ticket IT-2026-0004', 'New hire SSO account provisioning for HR portal', 0),
(2, 1, 'ticket_assigned', 'Assigned IT-2026-0001', 'Manager assigned you Corporate VPN disconnects every 10 minutes.', 0),
(3, 2, 'ticket_assigned', 'Assigned IT-2026-0002', 'Manager assigned you Unable to send outbound emails with PDF invoices.', 0),
(6, 6, 'ticket_resolved', 'Ticket Resolved: IT-2026-0006', 'Your ticket has been marked Resolved. Review resolution and share feedback.', 0);
