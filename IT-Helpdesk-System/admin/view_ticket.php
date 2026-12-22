<?php
require_once __DIR__ . '/../includes/auth.php';
require_once __DIR__ . '/../includes/functions.php';
require_once __DIR__ . '/../includes/csrf.php';
require_role(['admin']);

$user = current_user();
$pdo = getDB();
$ticketId = (int) ($_GET['id'] ?? 0);

$stmt = $pdo->prepare(
    "SELECT tk.*, eu.full_name AS emp_name, eu.email AS emp_email, d.name AS dept_name, tu.full_name AS tech_name
     FROM tickets tk
     JOIN users eu ON eu.id = tk.employee_id
     JOIN departments d ON d.id = tk.department_id
     LEFT JOIN technicians t ON t.id = tk.assigned_technician_id
     LEFT JOIN users tu ON tu.id = t.user_id
     WHERE tk.id = ?"
);
$stmt->execute([$ticketId]);
$ticket = $stmt->fetch();
if (!$ticket) {
    http_response_code(404);
    exit('Ticket not found.');
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    verify_csrf_or_die();
    $action = (string) ($_POST['action'] ?? '');

    if ($action === 'assign') {
        $techId = (int) ($_POST['technician_id'] ?? 0);
        $notes = trim((string) ($_POST['notes'] ?? ''));
        $tInfo = $pdo->prepare("SELECT t.id, t.user_id, u.full_name FROM technicians t JOIN users u ON u.id = t.user_id WHERE t.id = ?");
        $tInfo->execute([$techId]);
        $tech = $tInfo->fetch();
        if ($tech) {
            $newStatus = $ticket['status'] === 'Open' ? 'Assigned' : $ticket['status'];
            $assignType = $ticket['assigned_technician_id'] ? 'Reassigned' : 'Manager Assigned';
            $pdo->prepare("UPDATE tickets SET assigned_technician_id = ?, status = ? WHERE id = ?")->execute([$techId, $newStatus, $ticketId]);
            $pdo->prepare("INSERT INTO ticket_assignments (ticket_id, technician_id, assigned_by, assignment_type, notes) VALUES (?, ?, ?, ?, ?)")
                ->execute([$ticketId, $techId, (int) $user['id'], $assignType, $notes ?: "Assigned to {$tech['full_name']}."]);
            log_ticket_history($pdo, $ticketId, (int) $user['id'], $assignType, $ticket['status'], $newStatus, null, null, "Assigned to {$tech['full_name']}. {$notes}");
            create_notification($pdo, (int) $tech['user_id'], $ticketId, 'ticket_assigned', "Assigned {$ticket['ticket_code']}", "Manager assigned you: {$ticket['title']}");
            create_notification($pdo, (int) $ticket['employee_id'], $ticketId, 'status_changed', "Ticket {$ticket['ticket_code']} Assigned", "Assigned to {$tech['full_name']}.");
            set_flash('success', "Ticket assigned to {$tech['full_name']}.");
        }
    } elseif ($action === 'update') {
        $newStatus = (string) ($_POST['status'] ?? $ticket['status']);
        $newPriority = (string) ($_POST['priority'] ?? $ticket['priority']);
        $resolution = trim((string) ($_POST['resolution_notes'] ?? ''));
        if ($newStatus === 'Resolved' && strlen($resolution) < 15) {
            set_flash('error', 'Resolution description (minimum 15 characters) is required.');
        } else {
            $resolvedAt = $newStatus === 'Resolved' ? date('Y-m-d H:i:s') : $ticket['resolved_at'];
            $closedAt = $newStatus === 'Closed' ? date('Y-m-d H:i:s') : $ticket['closed_at'];
            $pdo->prepare("UPDATE tickets SET status = ?, priority = ?, resolution_notes = ?, resolved_at = ?, closed_at = ? WHERE id = ?")
                ->execute([$newStatus, $newPriority, $resolution, $resolvedAt, $closedAt, $ticketId]);
            log_ticket_history($pdo, $ticketId, (int) $user['id'], 'Manager Update', $ticket['status'], $newStatus, $ticket['priority'], $newPriority, $resolution ?: 'Updated by manager.');
            set_flash('success', 'Ticket status updated.');
        }
    }
    header('Location: view_ticket.php?id=' . $ticketId);
    exit;
}

$techList = $pdo->query("SELECT t.id, u.full_name, t.availability_status FROM technicians t JOIN users u ON u.id = t.user_id WHERE u.is_active = 1 ORDER BY u.full_name ASC")->fetchAll();
$histStmt = $pdo->prepare("SELECT h.*, u.full_name AS actor_name FROM ticket_history h JOIN users u ON u.id = h.changed_by WHERE h.ticket_id = ? ORDER BY h.created_at DESC");
$histStmt->execute([$ticketId]);
$history = $histStmt->fetchAll();

$pageTitle = $ticket['ticket_code'];
$activeNav = 'tickets';
require_once __DIR__ . '/../includes/layout_start.php';
?>
<div class="mb-3">
  <a href="tickets.php" class="small text-decoration-none"><i class="bi bi-arrow-left"></i> Back to All Tickets</a>
  <div class="d-flex gap-2 align-items-center mt-2">
    <span class="mono fw-semibold text-primary"><?= e($ticket['ticket_code']) ?></span>
    <span class="badge <?= status_badge_class($ticket['status']) ?>"><?= e($ticket['status']) ?></span>
    <span class="badge <?= priority_badge_class($ticket['priority']) ?>"><?= e($ticket['priority']) ?></span>
  </div>
  <h2 class="h5 fw-semibold mt-1"><?= e($ticket['title']) ?></h2>
</div>

<div class="row g-4">
  <div class="col-lg-8 d-flex flex-column gap-3">
    <div class="card-flat p-4">
      <h3 class="h6 fw-semibold mb-2">Issue Description</h3>
      <p class="small mb-0" style="white-space: pre-wrap;"><?= e($ticket['description']) ?></p>
      <?php if (!empty($ticket['attachment_name'])): ?>
        <div class="mt-3 pt-3 border-top d-flex justify-content-between small">
          <span><i class="bi bi-paperclip"></i> <?= e($ticket['attachment_name']) ?></span>
          <a href="<?= e(APP_BASE_URL) ?>/download.php?ticket_id=<?= $ticketId ?>" class="btn btn-sm btn-outline-primary">Download</a>
        </div>
      <?php endif; ?>
    </div>

    <form method="post" class="card-flat p-4">
      <?= csrf_field() ?>
      <input type="hidden" name="action" value="update">
      <h3 class="h6 fw-semibold mb-3">Update Status / Close Ticket</h3>
      <div class="row g-3 mb-3">
        <div class="col-md-6">
          <label class="form-label small">Status</label>
          <select name="status" class="form-select form-select-sm">
            <?php foreach (TICKET_STATUSES as $s): ?><option value="<?= e($s) ?>" <?= $ticket['status'] === $s ? 'selected' : '' ?>><?= e($s) ?></option><?php endforeach; ?>
          </select>
        </div>
        <div class="col-md-6">
          <label class="form-label small">Priority</label>
          <select name="priority" class="form-select form-select-sm">
            <?php foreach (TICKET_PRIORITIES as $p): ?><option value="<?= e($p) ?>" <?= $ticket['priority'] === $p ? 'selected' : '' ?>><?= e($p) ?></option><?php endforeach; ?>
          </select>
        </div>
      </div>
      <div class="mb-3">
        <label class="form-label small">Resolution Notes</label>
        <textarea name="resolution_notes" class="form-control form-control-sm" rows="3"><?= e($ticket['resolution_notes'] ?? '') ?></textarea>
      </div>
      <button type="submit" class="btn btn-primary btn-sm">Save Changes</button>
    </form>

    <div class="card-flat overflow-hidden">
      <div class="px-4 py-3 border-bottom fw-semibold small">Audit History</div>
      <div class="list-group list-group-flush small">
        <?php foreach ($history as $h): ?>
          <div class="list-group-item">
            <div class="d-flex justify-content-between"><strong><?= e($h['action']) ?></strong><span class="mono text-muted"><?= e(date('d M Y H:i', strtotime($h['created_at']))) ?></span></div>
            <?php if ($h['notes']): ?><div class="text-secondary mt-1"><?= e($h['notes']) ?></div><?php endif; ?>
            <div class="text-muted" style="font-size:11px;">By <?= e($h['actor_name']) ?></div>
          </div>
        <?php endforeach; ?>
      </div>
    </div>
  </div>

  <div class="col-lg-4 d-flex flex-column gap-3">
    <form method="post" class="card-flat p-4">
      <?= csrf_field() ?>
      <input type="hidden" name="action" value="assign">
      <h3 class="h6 fw-semibold mb-2">Assign / Reassign Technician</h3>
      <select name="technician_id" class="form-select form-select-sm mb-2" required>
        <option value="">Select technician...</option>
        <?php foreach ($techList as $t): ?>
          <option value="<?= (int) $t['id'] ?>" <?= ((int) $ticket['assigned_technician_id'] === (int) $t['id']) ? 'selected' : '' ?>>
            <?= e($t['full_name']) ?> (<?= e($t['availability_status']) ?>)
          </option>
        <?php endforeach; ?>
      </select>
      <input type="text" name="notes" class="form-control form-control-sm mb-2" placeholder="Optional note...">
      <button type="submit" class="btn btn-primary btn-sm w-100">Save Assignment</button>
    </form>

    <div class="card-flat p-4 small">
      <h3 class="h6 fw-semibold mb-3">Metadata</h3>
      <dl class="row mb-0 g-2">
        <dt class="col-5 text-muted">Requester</dt><dd class="col-7"><?= e($ticket['emp_name']) ?></dd>
        <dt class="col-5 text-muted">Department</dt><dd class="col-7"><?= e($ticket['dept_name']) ?></dd>
        <dt class="col-5 text-muted">Technician</dt><dd class="col-7"><?= e($ticket['tech_name'] ?: 'Unassigned') ?></dd>
        <dt class="col-5 text-muted">SLA Due</dt><dd class="col-7 mono"><?= e(date('d M Y H:i', strtotime($ticket['due_at']))) ?></dd>
      </dl>
    </div>
  </div>
</div>
<?php require_once __DIR__ . '/../includes/layout_end.php'; ?>
