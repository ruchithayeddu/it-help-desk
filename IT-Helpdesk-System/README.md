# IT Helpdesk & Ticket Resolution Management System

A complete, role-based IT Service Management (ITSM) web application designed for final-year **B.Tech CSE–Data Science** academic submission.

## Technology Stack

- **Frontend:** HTML5, CSS3, JavaScript, Bootstrap 5, Bootstrap Icons
- **Backend:** PHP 8.x (PDO with prepared statements)
- **Database:** MySQL / MariaDB (`it_helpdesk`)
- **Local Server:** XAMPP (Apache + MySQL)
- **Editor:** Visual Studio Code

---

## Project Folder Structure

```text
IT-Helpdesk-System/
├── admin/
│   ├── dashboard.php
│   ├── departments.php
│   ├── notifications.php
│   ├── reports.php
│   ├── tickets.php
│   ├── users.php
│   └── view_ticket.php
├── assets/
│   ├── css/style.css
│   └── js/app.js
├── auth/
│   ├── login.php
│   ├── logout.php
│   └── register.php
├── config/
│   └── database.php
├── database/
│   └── schema.sql
├── employee/
│   ├── dashboard.php
│   ├── my_tickets.php
│   ├── notifications.php
│   ├── submit_ticket.php
│   └── view_ticket.php
├── includes/
│   ├── auth.php
│   ├── csrf.php
│   ├── functions.php
│   ├── layout_end.php
│   └── layout_start.php
├── technician/
│   ├── dashboard.php
│   ├── notifications.php
│   ├── performance.php
│   ├── tickets.php
│   └── view_ticket.php
├── uploads/
│   └── .htaccess
├── download.php
├── index.php
└── README.md
```

---

## Database Schema (`it_helpdesk`)

Normalized relational schema with 8 tables, primary/foreign keys, and indexes:

1. `departments` — Organizational departments and short codes
2. `users` — Employees, technicians, and managers with `password_hash()` credentials
3. `technicians` — Specialization, skill level, capacity, availability status
4. `tickets` — Auto-generated `IT-YYYY-NNNN` IDs, category, priority, status, SLA deadline (`due_at`), attachment metadata, troubleshooting and resolution notes
5. `ticket_assignments` — Assignment and reassignment audit records
6. `ticket_history` — Complete timestamped audit log for every status, priority, and resolution action
7. `notifications` — In-app notification inbox with read/unread tracking
8. `feedback` — 1–5 star ratings and comments submitted after resolution

---

## Sample Login Credentials

| Role | Email | Password |
| :--- | :--- | :--- |
| **Manager / Admin** | `gnane@ithelpdesk.edu` | `Admin@123` |
| **Technician (Network)** | `arjun@ithelpdesk.edu` | `Tech@123` |
| **Technician (Email/Soft)** | `priya.nair@ithelpdesk.edu` | `Tech@123` |
| **Technician (Hardware)** | `rohan.kulkarni@ithelpdesk.edu` | `Tech@123` |
| **Employee** | `karn@ithelpdesk.edu` | `Emp@123` |
| **Employee** | `vikram.reddy@ithelpdesk.edu` | `Emp@123` |

---

## Step-by-Step Setup Instructions (XAMPP on Windows)

1. **Install XAMPP**
   Download and install XAMPP (PHP 8.1+ recommended) from `https://www.apachefriends.org/`.

2. **Copy Project Folder**
   Copy the entire `IT-Helpdesk-System` folder into:
   ```text
   C:\xampp\htdocs\IT-Helpdesk-System
   ```

3. **Start Apache and MySQL**
   Open **XAMPP Control Panel** and click **Start** next to both **Apache** and **MySQL**. Ensure both turn green.

4. **Import the Database Schema**
   - Open your browser and go to: `http://localhost/phpmyadmin`
   - Click the **Import** tab at the top.
   - Click **Choose File** and select:
     ```text
     C:\xampp\htdocs\IT-Helpdesk-System\database\schema.sql
     ```
   - Click **Import** (or **Go**) at the bottom. This automatically creates the `it_helpdesk` database, all 8 tables, indexes, foreign keys, and realistic sample data.

5. **Verify Database Configuration**
   Open `C:\xampp\htdocs\IT-Helpdesk-System\config\database.php` in VS Code. Default XAMPP settings are already configured:
   - Host: `127.0.0.1`
   - Database: `it_helpdesk`
   - User: `root`
   - Password: `` (empty by default on XAMPP)

6. **Run the Application**
   Open your browser and navigate to:
   ```text
   http://localhost/IT-Helpdesk-System
   ```

7. **Test All Three Roles**
   - Log in as **Manager / Admin** to view system-wide metrics, assign tickets, manage users/departments, and export CSV reports.
   - Log in as **Employee** to submit a ticket with optional attachment, track progress, reopen resolved tickets, and submit feedback ratings.
   - Log in as **Technician** to accept open queue tickets, update troubleshooting notes/status/priority, provide resolution descriptions, and review personal performance.

---

## Security Features Implemented

- **Password Hashing:** PHP `password_hash()` and `password_verify()` (bcrypt)
- **SQL Injection Prevention:** PDO prepared statements (`EMULATE_PREPARES => false`)
- **XSS Protection:** Context-safe output escaping via `e()` (`htmlspecialchars(..., ENT_QUOTES, 'UTF-8')`)
- **CSRF Protection:** Timing-safe `hash_equals()` token validation on all state-changing forms
- **Session Hardening:** `HttpOnly` cookies, `SameSite=Lax`, and `session_regenerate_id(true)` on login
- **Role-Based Access Control:** Strict server-side `require_role()` and ticket ownership verification
- **Secure File Uploads:** Allowlist extension + `finfo` MIME validation, 5 MB limit, random filenames, `uploads/.htaccess` blocking PHP execution, and path-confined downloads via `download.php`
