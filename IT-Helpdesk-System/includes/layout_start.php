<?php
/**
 * Shared Authenticated Layout Header + Sidebar (Bootstrap 5)
 * Usage: define $pageTitle and $activeNav before requiring this file.
 */
require_once __DIR__ . '/auth.php';
require_once __DIR__ . '/functions.php';
require_once __DIR__ . '/csrf.php';

$user = current_user();
$pdo = getDB();
$unreadCount = $user ? unread_notification_count($pdo, (int) $user['id']) : 0;
$pageTitle = $pageTitle ?? 'Dashboard';
$activeNav = $activeNav ?? 'dashboard';
$flash = get_flash();
$role = $user['role'] ?? 'employee';
$roleLabel = match ($role) {
    'admin'      => 'Manager / Admin',
    'technician' => 'IT Technician',
    default      => 'Employee',
};

$initials = '';
if (!empty($user['full_name'])) {
    $parts = preg_split('/\s+/', trim($user['full_name']));
    $initials = strtoupper(substr($parts[0], 0, 1) . (count($parts) > 1 ? substr(end($parts), 0, 1) : ''));
}
?>
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title><?= e($pageTitle) ?> — IT Helpdesk System</title>
  <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" rel="stylesheet">
  <link href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.3/font/bootstrap-icons.css" rel="stylesheet">
  <link href="<?= e(APP_BASE_URL) ?>/assets/css/style.css" rel="stylesheet">
</head>
<body>
<div class="d-flex min-vh-100">
  <div id="sidebarBackdrop" class="sidebar-backdrop d-lg-none"></div>

  <!-- Deep Navy Sidebar -->
  <aside id="sidebar" class="sidebar d-flex flex-column">
    <div class="sidebar-brand d-flex align-items-center gap-2 px-3">
      <div class="brand-mark d-flex align-items-center justify-content-center flex-shrink-0">
        <i class="bi bi-headset"></i>
      </div>
      <div class="lh-sm">
        <div class="fw-semibold text-white" style="font-size: 0.875rem;">IT Helpdesk</div>
        <div style="font-size: 0.7rem; color: #9CB6CC;">Support Management</div>
      </div>
    </div>

    <nav class="flex-grow-1 p-2 d-flex flex-column gap-1">
      <div class="sidebar-section-label">Workspace</div>
      <?php if ($role === 'employee'): ?>
        <a href="<?= e(APP_BASE_URL) ?>/employee/dashboard.php" class="sidebar-link <?= $activeNav === 'dashboard' ? 'active' : '' ?>"><i class="bi bi-speedometer2"></i> Dashboard</a>
        <a href="<?= e(APP_BASE_URL) ?>/employee/submit_ticket.php" class="sidebar-link <?= $activeNav === 'submit' ? 'active' : '' ?>"><i class="bi bi-plus-square"></i> Submit Ticket</a>
        <a href="<?= e(APP_BASE_URL) ?>/employee/my_tickets.php" class="sidebar-link <?= $activeNav === 'tickets' ? 'active' : '' ?>"><i class="bi bi-ticket-detailed"></i> My Tickets</a>
        <div class="sidebar-section-label mt-2">Updates</div>
        <a href="<?= e(APP_BASE_URL) ?>/employee/notifications.php" class="sidebar-link <?= $activeNav === 'notifications' ? 'active' : '' ?>">
          <i class="bi bi-bell"></i> Notifications
          <?php if ($unreadCount > 0): ?><span class="sidebar-count"><?= $unreadCount ?></span><?php endif; ?>
        </a>
      <?php elseif ($role === 'technician'): ?>
        <a href="<?= e(APP_BASE_URL) ?>/technician/dashboard.php" class="sidebar-link <?= $activeNav === 'dashboard' ? 'active' : '' ?>"><i class="bi bi-speedometer2"></i> Dashboard</a>
        <a href="<?= e(APP_BASE_URL) ?>/technician/tickets.php?scope=assigned" class="sidebar-link <?= $activeNav === 'assigned' ? 'active' : '' ?>"><i class="bi bi-clipboard-check"></i> Assigned Tickets</a>
        <a href="<?= e(APP_BASE_URL) ?>/technician/tickets.php?scope=available" class="sidebar-link <?= $activeNav === 'available' ? 'active' : '' ?>"><i class="bi bi-inbox"></i> Open Queue</a>
        <a href="<?= e(APP_BASE_URL) ?>/technician/performance.php" class="sidebar-link <?= $activeNav === 'performance' ? 'active' : '' ?>"><i class="bi bi-award"></i> My Performance</a>
        <div class="sidebar-section-label mt-2">Updates</div>
        <a href="<?= e(APP_BASE_URL) ?>/technician/notifications.php" class="sidebar-link <?= $activeNav === 'notifications' ? 'active' : '' ?>">
          <i class="bi bi-bell"></i> Notifications
          <?php if ($unreadCount > 0): ?><span class="sidebar-count"><?= $unreadCount ?></span><?php endif; ?>
        </a>
      <?php else: ?>
        <a href="<?= e(APP_BASE_URL) ?>/admin/dashboard.php" class="sidebar-link <?= $activeNav === 'dashboard' ? 'active' : '' ?>"><i class="bi bi-speedometer2"></i> Dashboard</a>
        <a href="<?= e(APP_BASE_URL) ?>/admin/tickets.php" class="sidebar-link <?= $activeNav === 'tickets' ? 'active' : '' ?>"><i class="bi bi-ticket-detailed"></i> All Tickets</a>
        <a href="<?= e(APP_BASE_URL) ?>/admin/users.php" class="sidebar-link <?= $activeNav === 'users' ? 'active' : '' ?>"><i class="bi bi-people"></i> Users &amp; Technicians</a>
        <a href="<?= e(APP_BASE_URL) ?>/admin/departments.php" class="sidebar-link <?= $activeNav === 'departments' ? 'active' : '' ?>"><i class="bi bi-building"></i> Departments</a>
        <div class="sidebar-section-label mt-2">Administration</div>
        <a href="<?= e(APP_BASE_URL) ?>/admin/reports.php" class="sidebar-link <?= $activeNav === 'reports' ? 'active' : '' ?>"><i class="bi bi-file-earmark-spreadsheet"></i> Reports</a>
        <a href="<?= e(APP_BASE_URL) ?>/admin/notifications.php" class="sidebar-link <?= $activeNav === 'notifications' ? 'active' : '' ?>">
          <i class="bi bi-bell"></i> Notifications
          <?php if ($unreadCount > 0): ?><span class="sidebar-count"><?= $unreadCount ?></span><?php endif; ?>
        </a>
      <?php endif; ?>
    </nav>

    <div class="sidebar-footer p-3">
      <div class="small fw-semibold text-white text-truncate"><?= e($user['full_name'] ?? '') ?></div>
      <div class="mb-2" style="font-size: 0.72rem; color: #9CB6CC;"><?= e($roleLabel) ?></div>
      <a href="<?= e(APP_BASE_URL) ?>/auth/logout.php" class="sidebar-logout">
        <i class="bi bi-box-arrow-right"></i> Sign Out
      </a>
    </div>
  </aside>

  <!-- Main Wrapper -->
  <div class="flex-grow-1 d-flex flex-column min-w-0">
    <header class="topbar px-3 px-md-4 d-flex align-items-center justify-content-between">
      <div class="d-flex align-items-center gap-2 min-w-0">
        <button class="topbar-icon-btn d-lg-none" type="button" id="sidebarToggle" aria-label="Toggle Menu">
          <i class="bi bi-list"></i>
        </button>
        <h1 class="topbar-title mb-0 text-truncate"><?= e($pageTitle) ?></h1>
      </div>
      <div class="d-flex align-items-center gap-3 flex-shrink-0">
        <a href="<?= e(APP_BASE_URL) ?>/<?= e($role) ?>/notifications.php" class="topbar-icon-btn" aria-label="Notifications">
          <i class="bi bi-bell"></i>
          <?php if ($unreadCount > 0): ?>
            <span class="notif-count-dot"><?= $unreadCount > 9 ? '9+' : $unreadCount ?></span>
          <?php endif; ?>
        </a>
        <div class="d-flex align-items-center gap-2 ps-2 border-start">
          <span class="avatar-square"><?= e($initials ?: 'U') ?></span>
          <div class="d-none d-sm-block lh-sm">
            <div class="fw-semibold" style="font-size: 0.78rem; color: #263238;"><?= e($user['full_name'] ?? '') ?></div>
            <div style="font-size: 0.7rem; color: #718096;"><?= e($roleLabel) ?></div>
          </div>
        </div>
      </div>
    </header>

    <main class="p-3 p-md-4 flex-grow-1">
      <?php if ($flash): ?>
        <div class="alert alert-<?= $flash['type'] === 'success' ? 'success' : 'danger' ?> alert-dismissible fade show small py-2" role="alert">
          <?= e($flash['message']) ?>
          <button type="button" class="btn-close" data-bs-dismiss="alert" aria-label="Close"></button>
        </div>
      <?php endif; ?>
