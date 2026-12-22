<?php
require_once __DIR__ . '/../includes/auth.php';
require_once __DIR__ . '/../includes/functions.php';
require_once __DIR__ . '/../includes/csrf.php';
require_role(['technician']);

$user = current_user();
$pdo = getDB();
$techId = (int) ($user['technician_id'] ?? 0);
$scope = ($_GET['scope'] ?? 'assigned') === 'available' ? 'available' : 'assigned';

if ($_SERVER['REQUEST_METHOD'] === 'POST' && isset($_POST['accept_ticket_id'])) {
    verify_csrf_or_die();
    $tid = (int) $_POST['accept_ticket_id'];
    $upd = $pdo->prepare("UPDATE tickets SET assigned_technician_id = ?, status = 'Assigned' WHERE id = ? AND assigned_technician_id IS NULL AND status = 'Open'");
    $upd->execute([$techId, $tid]);
    if ($upd->rowCount() > 0) {
        $pdo->prepare("INSERT INTO ticket_assignments (ticket_id, technician_id, assigned_by, assignment_type, notes) VALUES (?, ?, ?, 'Self Accepted', 'Accepted from open queue.')")
            ->execute([$tid, $techId, (int) $user['id']]);
        log_ticket_history($pdo, $tid, (int) $user['id'], 'Accepted Ownership', 'Open', 'Assigned', null, null, "{$user['full_name']} accepted ticket.");
        $empStmt = $pdo->prepare("SELECT employee_id FROM tickets WHERE id = ?");
        $empStmt->execute([$tid]);
        $empId = (int) $empStmt->fetchColumn();
        if ($empId) create_notification($pdo, $empId, $tid, 'ticket_assigned', 'Technician Assigned', "{$user['full_name']} accepted your ticket.");
        set_flash('success', 'Ticket accepted and moved to your assigned queue.');
    }
    header('Location: tickets.php?scope=assigned');
    exit;
}

$pageTitle = $scope === 'available' ? 'Open Queue' : 'Assigned Tickets';
$activeNav = $scope;
require_once __DIR__ . '/../includes/layout_start.php';

if ($scope === 'available') {
    $rows = $pdo->query(
        "SELECT tk.*, eu.full_name AS emp_name, d.code AS dept_code
         FROM tickets tk JOIN users eu ON eu.id = tk.employee_id JOIN departments d ON d.id = tk.department_id
         WHERE tk.assigned_technician_id IS NULL AND tk.status = 'Open'
         ORDER BY FIELD(tk.priority, 'Critical', 'High', 'Medium', 'Low'), tk.created_at ASC"
    )->fetchAll();
} else {
    $stmt = $pdo->prepare(
        "SELECT tk.*, eu.full_name AS emp_name, d.code AS dept_code
         FROM tickets tk JOIN users eu ON eu.id = tk.employee_id JOIN departments d ON d.id = tk.department_id
         WHERE tk.assigned_technician_id = ?
         ORDER BY FIELD(tk.priority, 'Critical', 'High', 'Medium', 'Low'), tk.updated_at DESC"
    );
    $stmt->execute([$techId]);
    $rows = $stmt->fetchAll();
}
?>
<div class="card-flat overflow-hidden">
  <div class="px-3 py-3 border-bottom fw-semibold small"><?= e($pageTitle) ?> (<?= count($rows) ?>)</div>
  <?php if (empty($rows)): ?>
    <div class="p-5 text-center text-muted small">No tickets in this queue right now.</div>
  <?php else: ?>
    <div class="table-responsive">
      <table class="table table-hover align-middle mb-0 small">
        <thead>
          <tr><th class="ps-3">Ticket ID</th><th>Issue</th><th>Priority</th><th>Status</th><th>Requester</th><th class="text-end pe-3">Action</th></tr>
        </thead>
        <tbody>
          <?php foreach ($rows as $row): ?>
            <tr>
              <td class="ps-3 mono fw-semibold"><a href="view_ticket.php?id=<?= (int) $row['id'] ?>" class="text-decoration-none"><?= e($row['ticket_code']) ?></a></td>
              <td><div class="fw-medium"><?= e($row['title']) ?></div><div class="text-muted" style="font-size:12px;"><?= e($row['category']) ?></div></td>
              <td><span class="badge <?= priority_badge_class($row['priority']) ?>"><?= e($row['priority']) ?></span></td>
              <td><span class="badge <?= status_badge_class($row['status']) ?>"><?= e($row['status']) ?></span></td>
              <td><?= e($row['emp_name']) ?> · <?= e($row['dept_code']) ?></td>
              <td class="text-end pe-3">
                <?php if ($scope === 'available'): ?>
                  <form method="post" class="d-inline">
                    <?= csrf_field() ?>
                    <input type="hidden" name="accept_ticket_id" value="<?= (int) $row['id'] ?>">
                    <button type="submit" class="btn btn-primary btn-sm">Accept</button>
                  </form>
                <?php else: ?>
                  <a href="view_ticket.php?id=<?= (int) $row['id'] ?>" class="btn btn-outline-primary btn-sm">Manage</a>
                <?php endif; ?>
              </td>
            </tr>
          <?php endforeach; ?>
        </tbody>
      </table>
    </div>
  <?php endif; ?>
</div>
<?php require_once __DIR__ . '/../includes/layout_end.php'; ?>
