<?php
require_once __DIR__ . '/../includes/auth.php';
require_role(['employee']);

$pageTitle = 'My Tickets';
$activeNav = 'tickets';
require_once __DIR__ . '/../includes/layout_start.php';

$search = trim((string) ($_GET['search'] ?? ''));
$status = (string) ($_GET['status'] ?? '');
$priority = (string) ($_GET['priority'] ?? '');
$page = max(1, (int) ($_GET['page'] ?? 1));
$limit = 10;
$offset = ($page - 1) * $limit;

$where = ['tk.employee_id = ?'];
$params = [(int) $user['id']];

if ($search !== '') {
    $where[] = '(tk.ticket_code LIKE ? OR tk.title LIKE ?)';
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

$whereSql = implode(' AND ', $where);
$cntStmt = $pdo->prepare("SELECT COUNT(*) FROM tickets tk WHERE {$whereSql}");
$cntStmt->execute($params);
$total = (int) $cntStmt->fetchColumn();
$totalPages = max(1, (int) ceil($total / $limit));

$listStmt = $pdo->prepare(
    "SELECT tk.*, tu.full_name AS tech_name
     FROM tickets tk
     LEFT JOIN technicians t ON t.id = tk.assigned_technician_id
     LEFT JOIN users tu ON tu.id = t.user_id
     WHERE {$whereSql}
     ORDER BY tk.updated_at DESC
     LIMIT {$limit} OFFSET {$offset}"
);
$listStmt->execute($params);
$tickets = $listStmt->fetchAll();
?>

<div class="card-flat overflow-hidden">
  <form method="get" class="p-3 border-bottom row g-2 align-items-center">
    <div class="col-md-5">
      <input type="text" name="search" class="form-control form-control-sm" value="<?= e($search) ?>" placeholder="Search by Ticket ID or title...">
    </div>
    <div class="col-md-3">
      <select name="status" class="form-select form-select-sm">
        <option value="">All Statuses</option>
        <?php foreach (TICKET_STATUSES as $s): ?>
          <option value="<?= e($s) ?>" <?= $status === $s ? 'selected' : '' ?>><?= e($s) ?></option>
        <?php endforeach; ?>
      </select>
    </div>
    <div class="col-md-2">
      <select name="priority" class="form-select form-select-sm">
        <option value="">All Priorities</option>
        <?php foreach (TICKET_PRIORITIES as $p): ?>
          <option value="<?= e($p) ?>" <?= $priority === $p ? 'selected' : '' ?>><?= e($p) ?></option>
        <?php endforeach; ?>
      </select>
    </div>
    <div class="col-md-2 d-flex gap-2">
      <button type="submit" class="btn btn-primary btn-sm flex-grow-1">Filter</button>
      <a href="my_tickets.php" class="btn btn-outline-secondary btn-sm">Reset</a>
    </div>
  </form>

  <?php if (empty($tickets)): ?>
    <div class="p-5 text-center text-muted small">No tickets found matching your filters.</div>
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
            <th class="text-end pe-3">Created</th>
          </tr>
        </thead>
        <tbody>
          <?php foreach ($tickets as $row): ?>
            <tr>
              <td class="ps-3 mono fw-semibold"><a href="view_ticket.php?id=<?= (int) $row['id'] ?>" class="text-decoration-none"><?= e($row['ticket_code']) ?></a></td>
              <td><div class="fw-medium"><?= e($row['title']) ?></div><div class="text-muted" style="font-size:12px;"><?= e($row['category']) ?></div></td>
              <td><span class="badge <?= priority_badge_class($row['priority']) ?>"><?= e($row['priority']) ?></span></td>
              <td><span class="badge <?= status_badge_class($row['status']) ?>"><?= e($row['status']) ?></span></td>
              <td><?= e($row['tech_name'] ?: 'Unassigned') ?></td>
              <td class="text-end pe-3 mono text-muted"><?= e(date('d M Y H:i', strtotime($row['created_at']))) ?></td>
            </tr>
          <?php endforeach; ?>
        </tbody>
      </table>
    </div>
    <?php if ($totalPages > 1): ?>
      <div class="px-3 py-2 border-top d-flex justify-content-between align-items-center small">
        <span class="text-muted mono">Page <?= $page ?> of <?= $totalPages ?></span>
        <div class="d-flex gap-2">
          <?php if ($page > 1): ?><a class="btn btn-sm btn-outline-secondary" href="?page=<?= $page - 1 ?>&search=<?= urlencode($search) ?>&status=<?= urlencode($status) ?>&priority=<?= urlencode($priority) ?>">Previous</a><?php endif; ?>
          <?php if ($page < $totalPages): ?><a class="btn btn-sm btn-outline-secondary" href="?page=<?= $page + 1 ?>&search=<?= urlencode($search) ?>&status=<?= urlencode($status) ?>&priority=<?= urlencode($priority) ?>">Next</a><?php endif; ?>
        </div>
      </div>
    <?php endif; ?>
  <?php endif; ?>
</div>

<?php require_once __DIR__ . '/../includes/layout_end.php'; ?>
