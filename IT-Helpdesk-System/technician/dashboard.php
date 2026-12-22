<?php
require_once __DIR__ . '/../includes/auth.php';
require_once __DIR__ . '/../includes/functions.php';
require_role(['technician']);

$pageTitle = 'Technician Dashboard';
$activeNav = 'dashboard';
require_once __DIR__ . '/../includes/layout_start.php';

$techId = (int) ($user['technician_id'] ?? 0);
$stmt = $pdo->prepare(
    "SELECT
        SUM(CASE WHEN status IN ('Assigned', 'In Progress', 'Pending') THEN 1 ELSE 0 END) AS assigned_cnt,
        SUM(CASE WHEN status = 'Pending' THEN 1 ELSE 0 END) AS pending_cnt,
        SUM(CASE WHEN status = 'In Progress' THEN 1 ELSE 0 END) AS in_progress_cnt,
        SUM(CASE WHEN status IN ('Resolved', 'Closed') THEN 1 ELSE 0 END) AS resolved_cnt
     FROM tickets WHERE assigned_technician_id = ?"
);
$stmt->execute([$techId]);
$stats = $stmt->fetch();

$recentStmt = $pdo->prepare(
    "SELECT tk.*, eu.full_name AS emp_name, d.code AS dept_code
     FROM tickets tk
     JOIN users eu ON eu.id = tk.employee_id
     JOIN departments d ON d.id = tk.department_id
     WHERE tk.assigned_technician_id = ?
     ORDER BY FIELD(tk.priority, 'Critical', 'High', 'Medium', 'Low'), tk.updated_at DESC
     LIMIT 8"
);
$recentStmt->execute([$techId]);
$recent = $recentStmt->fetchAll();

$queueCnt = (int) $pdo->query("SELECT COUNT(*) FROM tickets WHERE assigned_technician_id IS NULL AND status = 'Open'")->fetchColumn();
?>

<div class="d-flex flex-wrap justify-content-between align-items-end gap-2 mb-4">
  <div>
    <h2 class="h5 fw-semibold mb-1">Technician Workbench</h2>
    <p class="small text-muted mb-0">Manage your assigned tickets, update progress, and resolve incidents.</p>
  </div>
  <a href="tickets.php?scope=available" class="btn btn-outline-primary btn-sm">Open Queue (<?= $queueCnt ?>)</a>
</div>

<div class="row g-3 mb-4">
  <div class="col-6 col-lg-3"><div class="stat-card"><div class="stat-label">Active Assigned</div><div class="stat-value tone-steel mt-1"><?= (int) ($stats['assigned_cnt'] ?? 0) ?></div></div></div>
  <div class="col-6 col-lg-3"><div class="stat-card"><div class="stat-label">In Progress</div><div class="stat-value tone-amber mt-1"><?= (int) ($stats['in_progress_cnt'] ?? 0) ?></div></div></div>
  <div class="col-6 col-lg-3"><div class="stat-card"><div class="stat-label">Pending</div><div class="stat-value mt-1"><?= (int) ($stats['pending_cnt'] ?? 0) ?></div></div></div>
  <div class="col-6 col-lg-3"><div class="stat-card"><div class="stat-label">Resolved</div><div class="stat-value tone-green mt-1"><?= (int) ($stats['resolved_cnt'] ?? 0) ?></div></div></div>
</div>

<div class="card-flat overflow-hidden">
  <div class="px-3 py-3 border-bottom d-flex justify-content-between align-items-center">
    <h3 class="h6 mb-0 fw-semibold">Recent Assigned Tickets</h3>
    <a href="tickets.php?scope=assigned" class="small text-decoration-none">View all assigned</a>
  </div>
  <?php if (empty($recent)): ?>
    <div class="p-5 text-center text-muted small">No tickets currently assigned. Check the <a href="tickets.php?scope=available">open queue</a>.</div>
  <?php else: ?>
    <div class="table-responsive">
      <table class="table table-hover align-middle mb-0 small">
        <thead>
          <tr><th class="ps-3">Ticket ID</th><th>Issue</th><th>Priority</th><th>Status</th><th>Requester</th><th class="text-end pe-3">Due</th></tr>
        </thead>
        <tbody>
          <?php foreach ($recent as $row): ?>
            <tr>
              <td class="ps-3 mono fw-semibold"><a href="view_ticket.php?id=<?= (int) $row['id'] ?>" class="text-decoration-none"><?= e($row['ticket_code']) ?></a></td>
              <td>
                <div class="fw-medium"><?= e($row['title']) ?></div>
                <?php if (is_ticket_overdue($row['status'], $row['due_at'])): ?><span class="text-danger fw-medium" style="font-size:11px;">Overdue SLA</span><?php endif; ?>
              </td>
              <td><span class="badge <?= priority_badge_class($row['priority']) ?>"><?= e($row['priority']) ?></span></td>
              <td><span class="badge <?= status_badge_class($row['status']) ?>"><?= e($row['status']) ?></span></td>
              <td><?= e($row['emp_name']) ?> · <?= e($row['dept_code']) ?></td>
              <td class="text-end pe-3 mono text-muted"><?= e(date('d M H:i', strtotime($row['due_at']))) ?></td>
            </tr>
          <?php endforeach; ?>
        </tbody>
      </table>
    </div>
  <?php endif; ?>
</div>

<?php require_once __DIR__ . '/../includes/layout_end.php'; ?>
