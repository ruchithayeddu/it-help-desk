<?php
require_once __DIR__ . '/../includes/auth.php';
require_once __DIR__ . '/../includes/functions.php';
require_role(['admin']);

$pageTitle = 'All Tickets';
$activeNav = 'tickets';
require_once __DIR__ . '/../includes/layout_start.php';

$search = trim((string) ($_GET['search'] ?? ''));
$status = (string) ($_GET['status'] ?? '');
$priority = (string) ($_GET['priority'] ?? '');
$deptId = (int) ($_GET['department_id'] ?? 0);
$techId = (int) ($_GET['technician_id'] ?? 0);
$page = max(1, (int) ($_GET['page'] ?? 1));
$limit = 12;
$offset = ($page - 1) * $limit;

$where = ['1=1'];
$params = [];
if ($search !== '') {
    $where[] = '(tk.ticket_code LIKE ? OR tk.title LIKE ? OR eu.full_name LIKE ?)';
    $params[] = "%{$search}%";
    $params[] = "%{$search}%";
    $params[] = "%{$search}%";
}
if ($status !== '' && in_array($status, TICKET_STATUSES, true)) {
    $where[] = 'tk.status = ?';
    $params[] = $status;
}
if ($priority !== '' && in_array($priority, TICKET_PRIORITIES, true)) {
    $where[] = 'tk.priority = ?';
    $params[] = $priority;
}
if ($deptId > 0) {
    $where[] = 'tk.department_id = ?';
    $params[] = $deptId;
}
if ($techId > 0) {
    $where[] = 'tk.assigned_technician_id = ?';
    $params[] = $techId;
}

$whereSql = implode(' AND ', $where);
$cntStmt = $pdo->prepare("SELECT COUNT(*) FROM tickets tk JOIN users eu ON eu.id = tk.employee_id WHERE {$whereSql}");
$cntStmt->execute($params);
$total = (int) $cntStmt->fetchColumn();
$totalPages = max(1, (int) ceil($total / $limit));

$stmt = $pdo->prepare(
    "SELECT tk.*, eu.full_name AS emp_name, d.code AS dept_code, tu.full_name AS tech_name
     FROM tickets tk
     JOIN users eu ON eu.id = tk.employee_id
     JOIN departments d ON d.id = tk.department_id
     LEFT JOIN technicians t ON t.id = tk.assigned_technician_id
     LEFT JOIN users tu ON tu.id = t.user_id
     WHERE {$whereSql}
     ORDER BY tk.created_at DESC
     LIMIT {$limit} OFFSET {$offset}"
);
$stmt->execute($params);
$tickets = $stmt->fetchAll();

$depts = $pdo->query("SELECT id, name FROM departments ORDER BY name ASC")->fetchAll();
$techs = $pdo->query("SELECT t.id, u.full_name FROM technicians t JOIN users u ON u.id = t.user_id ORDER BY u.full_name ASC")->fetchAll();
?>
<div class="card-flat overflow-hidden">
  <form method="get" class="p-3 border-bottom row g-2">
    <div class="col-md-3"><input type="text" name="search" class="form-control form-control-sm" value="<?= e($search) ?>" placeholder="Search ID, title, employee..."></div>
    <div class="col-md-2">
      <select name="status" class="form-select form-select-sm"><option value="">All Statuses</option><?php foreach (TICKET_STATUSES as $s): ?><option value="<?= e($s) ?>" <?= $status === $s ? 'selected' : '' ?>><?= e($s) ?></option><?php endforeach; ?></select>
    </div>
    <div class="col-md-2">
      <select name="priority" class="form-select form-select-sm"><option value="">All Priorities</option><?php foreach (TICKET_PRIORITIES as $p): ?><option value="<?= e($p) ?>" <?= $priority === $p ? 'selected' : '' ?>><?= e($p) ?></option><?php endforeach; ?></select>
    </div>
    <div class="col-md-2">
      <select name="department_id" class="form-select form-select-sm"><option value="">All Depts</option><?php foreach ($depts as $d): ?><option value="<?= (int) $d['id'] ?>" <?= $deptId === (int) $d['id'] ? 'selected' : '' ?>><?= e($d['name']) ?></option><?php endforeach; ?></select>
    </div>
    <div class="col-md-2">
      <select name="technician_id" class="form-select form-select-sm"><option value="">All Techs</option><?php foreach ($techs as $t): ?><option value="<?= (int) $t['id'] ?>" <?= $techId === (int) $t['id'] ? 'selected' : '' ?>><?= e($t['full_name']) ?></option><?php endforeach; ?></select>
    </div>
    <div class="col-md-1"><button class="btn btn-primary btn-sm w-100">Go</button></div>
  </form>

  <div class="table-responsive">
    <table class="table table-hover align-middle mb-0 small">
      <thead>
        <tr><th class="ps-3">Ticket ID</th><th>Issue</th><th>Priority</th><th>Status</th><th>Requester</th><th>Technician</th><th class="text-end pe-3">Created</th></tr>
      </thead>
      <tbody>
        <?php if (empty($tickets)): ?>
          <tr><td colspan="7" class="text-center py-5 text-muted">No tickets match your filter criteria.</td></tr>
        <?php else: foreach ($tickets as $row): ?>
          <tr>
            <td class="ps-3 mono fw-semibold"><a href="view_ticket.php?id=<?= (int) $row['id'] ?>" class="text-decoration-none"><?= e($row['ticket_code']) ?></a></td>
            <td>
              <div class="fw-medium"><?= e($row['title']) ?></div>
              <?php if (is_ticket_overdue($row['status'], $row['due_at'])): ?><span class="text-danger fw-medium" style="font-size:11px;">Overdue SLA</span><?php endif; ?>
            </td>
            <td><span class="badge <?= priority_badge_class($row['priority']) ?>"><?= e($row['priority']) ?></span></td>
            <td><span class="badge <?= status_badge_class($row['status']) ?>"><?= e($row['status']) ?></span></td>
            <td><?= e($row['emp_name']) ?> · <?= e($row['dept_code']) ?></td>
            <td><?= e($row['tech_name'] ?: 'Unassigned') ?></td>
            <td class="text-end pe-3 mono text-muted"><?= e(date('d M Y', strtotime($row['created_at']))) ?></td>
          </tr>
        <?php endforeach; endif; ?>
      </tbody>
    </table>
  </div>

  <?php if ($totalPages > 1): ?>
    <div class="px-3 py-2 border-top d-flex justify-content-between small">
      <span class="mono text-muted">Page <?= $page ?> / <?= $totalPages ?> (<?= $total ?> total)</span>
      <div class="d-flex gap-2">
        <?php if ($page > 1): ?><a class="btn btn-sm btn-outline-secondary" href="?page=<?= $page - 1 ?>">Previous</a><?php endif; ?>
        <?php if ($page < $totalPages): ?><a class="btn btn-sm btn-outline-secondary" href="?page=<?= $page + 1 ?>">Next</a><?php endif; ?>
      </div>
    </div>
  <?php endif; ?>
</div>
<?php require_once __DIR__ . '/../includes/layout_end.php'; ?>
