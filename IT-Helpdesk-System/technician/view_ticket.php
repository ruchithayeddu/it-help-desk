<?php
require_once __DIR__ . '/../includes/auth.php';
require_once __DIR__ . '/../includes/functions.php';
require_once __DIR__ . '/../includes/csrf.php';
require_role(['technician']);

$user = current_user();
$pdo = getDB();
$techId = (int) ($user['technician_id'] ?? 0);
$ticketId = (int) ($_GET['id'] ?? 0);

$stmt = $pdo->prepare(
    "SELECT tk.*, eu.full_name AS emp_name, eu.email AS emp_email, d.name AS dept_name
     FROM tickets tk JOIN users eu ON eu.id = tk.employee_id JOIN departments d ON d.id = tk.department_id
     WHERE tk.id = ? AND (tk.assigned_technician_id = ? OR (tk.assigned_technician_id IS NULL AND tk.status = 'Open'))"
);
$stmt->execute([$ticketId, $techId]);
$ticket = $stmt->fetch();

if (!$ticket) {
    http_response_code(404);
    exit('Ticket not found or not authorized.');
}

if ($_SERVER['REQUEST_METHOD'] === 'POST' && (int) $ticket['assigned_technician_id'] === $techId) {
    verify_csrf_or_die();
    $newStatus = (string) ($_POST['status'] ?? $ticket['status']);
    $newPriority = (string) ($_POST['priority'] ?? $ticket['priority']);
    $trouble = trim((string) ($_POST['troubleshooting_notes'] ?? ''));
    $resolution = trim((string) ($_POST['resolution_notes'] ?? ''));

    if (!in_array($newStatus, ['Open', 'Assigned', 'In Progress', 'Pending', 'Resolved'], true)) {
        set_flash('error', 'Invalid status selected.');
    } elseif ($newStatus === 'Resolved' && strlen($resolution) < 15) {
        set_flash('error', 'Resolution description (at least 15 characters) is required before resolving.');
    } else {
        $resolvedAt = $newStatus === 'Resolved' ? date('Y-m-d H:i:s') : $ticket['resolved_at'];
        $pdo->prepare(
            "UPDATE tickets SET status = ?, priority = ?, troubleshooting_notes = ?, resolution_notes = ?, resolved_at = ? WHERE id = ?"
        )->execute([$newStatus, $newPriority, $trouble, $resolution, $resolvedAt, $ticketId]);

        log_ticket_history(
            $pdo, $ticketId, (int) $user['id'],
            $newStatus === 'Resolved' ? 'Ticket Resolved' : 'Ticket Updated',
            $ticket['status'], $newStatus, $ticket['priority'], $newPriority,
            $newStatus === 'Resolved' ? $resolution : $trouble
        );

        create_notification($pdo, (int) $ticket['employee_id'], $ticketId, $newStatus === 'Resolved' ? 'ticket_resolved' : 'status_changed',
            "Ticket {$ticket['ticket_code']} Updated", "Status is now {$newStatus}.");
        notify_admins($pdo, $ticketId, 'status_changed', "{$ticket['ticket_code']} → {$newStatus}", "Updated by {$user['full_name']}.");

        set_flash('success', 'Ticket updated successfully.');
        header('Location: view_ticket.php?id=' . $ticketId);
        exit;
    }
}

$historyStmt = $pdo->prepare("SELECT h.*, u.full_name AS actor_name FROM ticket_history h JOIN users u ON u.id = h.changed_by WHERE h.ticket_id = ? ORDER BY h.created_at DESC");
$historyStmt->execute([$ticketId]);
$history = $historyStmt->fetchAll();

$pageTitle = $ticket['ticket_code'];
$activeNav = 'assigned';
require_once __DIR__ . '/../includes/layout_start.php';
?>
<div class="mb-3">
  <a href="tickets.php?scope=assigned" class="small text-decoration-none"><i class="bi bi-arrow-left"></i> Back</a>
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
      <h3 class="h6 fw-semibold mb-2">Description</h3>
      <p class="small mb-0" style="white-space: pre-wrap;"><?= e($ticket['description']) ?></p>
      <?php if (!empty($ticket['attachment_name'])): ?>
        <div class="mt-3 pt-3 border-top d-flex justify-content-between small">
          <span><i class="bi bi-paperclip"></i> <?= e($ticket['attachment_name']) ?></span>
          <a href="<?= e(APP_BASE_URL) ?>/download.php?ticket_id=<?= $ticketId ?>" class="btn btn-sm btn-outline-primary">Download</a>
        </div>
      <?php endif; ?>
    </div>

    <?php if ((int) $ticket['assigned_technician_id'] === $techId): ?>
      <form method="post" class="card-flat p-4">
        <?= csrf_field() ?>
        <h3 class="h6 fw-semibold mb-3">Update Ticket Progress</h3>
        <div class="row g-3 mb-3">
          <div class="col-md-6">
            <label class="form-label small fw-medium">Status</label>
            <select name="status" class="form-select form-select-sm">
              <?php foreach (['Open', 'Assigned', 'In Progress', 'Pending', 'Resolved'] as $s): ?>
                <option value="<?= e($s) ?>" <?= $ticket['status'] === $s ? 'selected' : '' ?>><?= e($s) ?></option>
              <?php endforeach; ?>
            </select>
          </div>
          <div class="col-md-6">
            <label class="form-label small fw-medium">Priority</label>
            <select name="priority" class="form-select form-select-sm">
              <?php foreach (TICKET_PRIORITIES as $p): ?>
                <option value="<?= e($p) ?>" <?= $ticket['priority'] === $p ? 'selected' : '' ?>><?= e($p) ?></option>
              <?php endforeach; ?>
            </select>
          </div>
        </div>
        <div class="mb-3">
          <label class="form-label small fw-medium">Troubleshooting Notes</label>
          <textarea name="troubleshooting_notes" class="form-control form-control-sm" rows="3"><?= e($ticket['troubleshooting_notes'] ?? '') ?></textarea>
        </div>
        <div class="mb-3">
          <label class="form-label small fw-medium">Resolution Description (required to mark Resolved)</label>
          <textarea name="resolution_notes" class="form-control form-control-sm" rows="3"><?= e($ticket['resolution_notes'] ?? '') ?></textarea>
        </div>
        <button type="submit" class="btn btn-primary btn-sm">Save Update</button>
      </form>
    <?php endif; ?>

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
  <div class="col-lg-4">
    <div class="card-flat p-4 small">
      <h3 class="h6 fw-semibold mb-3">Requester Info</h3>
      <dl class="row mb-0 g-2">
        <dt class="col-5 text-muted">Name</dt><dd class="col-7"><?= e($ticket['emp_name']) ?></dd>
        <dt class="col-5 text-muted">Email</dt><dd class="col-7 mono"><?= e($ticket['emp_email']) ?></dd>
        <dt class="col-5 text-muted">Department</dt><dd class="col-7"><?= e($ticket['dept_name']) ?></dd>
        <dt class="col-5 text-muted">SLA Due</dt><dd class="col-7 mono"><?= e(date('d M Y H:i', strtotime($ticket['due_at']))) ?></dd>
      </dl>
    </div>
  </div>
</div>
<?php require_once __DIR__ . '/../includes/layout_end.php'; ?>
