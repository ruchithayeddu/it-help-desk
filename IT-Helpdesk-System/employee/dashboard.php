<?php
require_once __DIR__ . '/../includes/auth.php';
require_role(['employee']);

$pageTitle = 'Employee Dashboard';
$activeNav = 'dashboard';
require_once __DIR__ . '/../includes/layout_start.php';

$empId = (int) $user['id'];
$statsStmt = $pdo->prepare(
    "SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN status IN ('Open', 'Assigned') THEN 1 ELSE 0 END) AS open_cnt,
        SUM(CASE WHEN status = 'In Progress' THEN 1 ELSE 0 END) AS in_progress_cnt,
        SUM(CASE WHEN status IN ('Resolved', 'Closed') THEN 1 ELSE 0 END) AS resolved_cnt
     FROM tickets WHERE employee_id = ?"
);
$statsStmt->execute([$empId]);
$stats = $statsStmt->fetch();

$recentStmt = $pdo->prepare(
    "SELECT tk.*, tu.full_name AS tech_name
     FROM tickets tk
     LEFT JOIN technicians t ON t.id = tk.assigned_technician_id
     LEFT JOIN users tu ON tu.id = t.user_id
     WHERE tk.employee_id = ?
     ORDER BY tk.updated_at DESC LIMIT 8"
);
$recentStmt->execute([$empId]);
$recent = $recentStmt->fetchAll();

$total = (int) ($stats['total'] ?? 0);
$resolved = (int) ($stats['resolved_cnt'] ?? 0);
$pct = $total > 0 ? round(($resolved / $total) * 100) : 0;
?>

<div class="d-flex flex-wrap align-items-end justify-content-between gap-3 mb-4">
  <div>
    <h2 class="h5 fw-semibold mb-1">Welcome back, <?= e($user['full_name']) ?></h2>
    <p class="small text-muted mb-0">Track your submitted IT support requests and resolution status.</p>
  </div>
  <a href="submit_ticket.php" class="btn btn-primary btn-sm px-3">
    <i class="bi bi-plus-circle me-1"></i> Submit New Ticket
  </a>
</div>

<div class="row g-3 mb-4">
  <div class="col-6 col-lg-3">
    <div class="stat-card">
      <div class="stat-label">Total Tickets</div>
      <div class="stat-value mt-1"><?= $total ?></div>
    </div>
  </div>
  <div class="col-6 col-lg-3">
    <div class="stat-card">
      <div class="stat-label">Open / Assigned</div>
      <div class="stat-value tone-steel mt-1"><?= (int) ($stats['open_cnt'] ?? 0) ?></div>
    </div>
  </div>
  <div class="col-6 col-lg-3">
    <div class="stat-card">
      <div class="stat-label">In Progress</div>
      <div class="stat-value tone-amber mt-1"><?= (int) ($stats['in_progress_cnt'] ?? 0) ?></div>
    </div>
  </div>
  <div class="col-6 col-lg-3">
    <div class="stat-card">
      <div class="stat-label">Resolved &amp; Closed</div>
      <div class="stat-value tone-green mt-1"><?= $resolved ?></div>
    </div>
  </div>
</div>

<?php if ($total > 0): ?>
<div class="card-flat p-3 mb-4">
  <div class="d-flex justify-content-between small mb-2">
    <span class="fw-medium">Overall Resolution Progress</span>
    <span class="mono text-muted"><?= $resolved ?> / <?= $total ?> (<?= $pct ?>%)</span>
  </div>
  <div class="progress" style="height: 8px;">
    <div class="progress-bar bg-success" style="width: <?= $pct ?>%"></div>
  </div>
</div>
<?php endif; ?>

<div class="card-flat overflow-hidden">
  <div class="px-3 py-3 border-bottom d-flex justify-content-between align-items-center">
    <h3 class="h6 mb-0 fw-semibold">Recent Tickets</h3>
    <a href="my_tickets.php" class="small text-decoration-none">View all tickets</a>
  </div>
  <?php if (empty($recent)): ?>
    <div class="p-5 text-center text-muted small">
      No tickets submitted yet. <a href="submit_ticket.php">Submit your first ticket</a>.
    </div>
  <?php else: ?>
    <div class="table-responsive">
      <table class="table table-hover align-middle mb-0 small">
        <thead>
          <tr>
            <th class="ps-3">Ticket ID</th>
            <th>Issue</th>
            <th>Priority</th>
            <th>Status</th>
            <th>Technician</th>
            <th class="text-end pe-3">Updated</th>
          </tr>
        </thead>
        <tbody>
          <?php foreach ($recent as $row): ?>
            <tr>
              <td class="ps-3 mono fw-semibold">
                <a href="view_ticket.php?id=<?= (int) $row['id'] ?>" class="text-decoration-none"><?= e($row['ticket_code']) ?></a>
              </td>
              <td>
                <div class="fw-medium text-dark"><?= e($row['title']) ?></div>
                <div class="text-muted" style="font-size:12px;"><?= e($row['category']) ?></div>
              </td>
              <td><span class="badge <?= priority_badge_class($row['priority']) ?>"><?= e($row['priority']) ?></span></td>
              <td><span class="badge <?= status_badge_class($row['status']) ?>"><?= e($row['status']) ?></span></td>
              <td><?= e($row['tech_name'] ?: 'Unassigned') ?></td>
              <td class="text-end pe-3 mono text-muted"><?= e(date('d M Y H:i', strtotime($row['updated_at']))) ?></td>
            </tr>
          <?php endforeach; ?>
        </tbody>
      </table>
    </div>
  <?php endif; ?>
</div>

<?php require_once __DIR__ . '/../includes/layout_end.php'; ?>
