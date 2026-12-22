<?php
require_once __DIR__ . '/../includes/auth.php';
require_once __DIR__ . '/../includes/functions.php';
require_once __DIR__ . '/../includes/csrf.php';
require_role(['employee']);

$user = current_user();
$ticketId = (int) ($_GET['id'] ?? 0);
$pdo = getDB();

$stmt = $pdo->prepare(
    "SELECT tk.*, d.name AS dept_name, tu.full_name AS tech_name
     FROM tickets tk
     JOIN departments d ON d.id = tk.department_id
     LEFT JOIN technicians t ON t.id = tk.assigned_technician_id
     LEFT JOIN users tu ON tu.id = t.user_id
     WHERE tk.id = ? AND tk.employee_id = ?"
);
$stmt->execute([$ticketId, (int) $user['id']]);
$ticket = $stmt->fetch();

if (!$ticket) {
    http_response_code(404);
    exit('Ticket not found or access denied.');
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    verify_csrf_or_die();
    $action = (string) ($_POST['action'] ?? '');

    if ($action === 'reopen' && $ticket['status'] === 'Resolved' && (int) $ticket['reopen_count'] < 2) {
        $reason = trim((string) ($_POST['reason'] ?? ''));
        if (strlen($reason) < 10) {
            set_flash('error', 'Please provide at least 10 characters explaining why you are reopening this ticket.');
        } else {
            $newStatus = $ticket['assigned_technician_id'] ? 'In Progress' : 'Open';
            $pdo->prepare("UPDATE tickets SET status = ?, reopen_count = reopen_count + 1, due_at = ? WHERE id = ?")
                ->execute([$newStatus, compute_due_at($ticket['priority']), $ticketId]);
            log_ticket_history($pdo, $ticketId, (int) $user['id'], 'Ticket Reopened', 'Resolved', $newStatus, null, null, $reason);
            notify_admins($pdo, $ticketId, 'ticket_reopened', "Reopened {$ticket['ticket_code']}", "{$user['full_name']} reopened this ticket.");
            if ($ticket['assigned_technician_id']) {
                $techUid = $pdo->prepare("SELECT user_id FROM technicians WHERE id = ?");
                $techUid->execute([$ticket['assigned_technician_id']]);
                if ($uid = $techUid->fetchColumn()) {
                    create_notification($pdo, (int) $uid, $ticketId, 'ticket_reopened', "Reopened {$ticket['ticket_code']}", $reason);
                }
            }
            set_flash('success', 'Ticket reopened and IT team notified.');
            header('Location: view_ticket.php?id=' . $ticketId);
            exit;
        }
    } elseif ($action === 'feedback' && in_array($ticket['status'], ['Resolved', 'Closed'], true)) {
        $rating = (int) ($_POST['rating'] ?? 0);
        $comments = trim((string) ($_POST['comments'] ?? ''));
        if ($rating >= 1 && $rating <= 5) {
            $pdo->prepare("INSERT IGNORE INTO feedback (ticket_id, employee_id, technician_id, rating, comments) VALUES (?, ?, ?, ?, ?)")
                ->execute([$ticketId, (int) $user['id'], $ticket['assigned_technician_id'], $rating, $comments]);
            log_ticket_history($pdo, $ticketId, (int) $user['id'], 'Feedback Submitted', null, null, null, null, "Rated {$rating}/5");
            notify_admins($pdo, $ticketId, 'feedback_submitted', "Feedback on {$ticket['ticket_code']}", "Rated {$rating}/5 by {$user['full_name']}.");
            set_flash('success', 'Thank you for submitting your feedback.');
            header('Location: view_ticket.php?id=' . $ticketId);
            exit;
        }
    }
}

$historyStmt = $pdo->prepare(
    "SELECT h.*, u.full_name AS actor_name, u.role AS actor_role
     FROM ticket_history h JOIN users u ON u.id = h.changed_by
     WHERE h.ticket_id = ? ORDER BY h.created_at DESC, h.id DESC"
);
$historyStmt->execute([$ticketId]);
$history = $historyStmt->fetchAll();

$fbStmt = $pdo->prepare("SELECT * FROM feedback WHERE ticket_id = ?");
$fbStmt->execute([$ticketId]);
$feedback = $fbStmt->fetch();

$pageTitle = $ticket['ticket_code'];
$activeNav = 'tickets';
require_once __DIR__ . '/../includes/layout_start.php';
?>

<div class="mb-3">
  <a href="my_tickets.php" class="small text-decoration-none"><i class="bi bi-arrow-left"></i> Back to My Tickets</a>
  <div class="d-flex flex-wrap align-items-center gap-2 mt-2">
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
      <p class="small text-secondary mb-0" style="white-space: pre-wrap;"><?= e($ticket['description']) ?></p>
      <?php if (!empty($ticket['attachment_name'])): ?>
        <div class="mt-3 pt-3 border-top d-flex justify-content-between align-items-center small">
          <span><i class="bi bi-paperclip me-1"></i><?= e($ticket['attachment_name']) ?></span>
          <a href="<?= e(APP_BASE_URL) ?>/download.php?ticket_id=<?= $ticketId ?>" class="btn btn-sm btn-outline-primary">Download</a>
        </div>
      <?php endif; ?>
    </div>

    <?php if (!empty($ticket['resolution_notes'])): ?>
      <div class="card-flat p-4 border-success-subtle">
        <h3 class="h6 fw-semibold text-success mb-2">Resolution Details</h3>
        <p class="small mb-0" style="white-space: pre-wrap;"><?= e($ticket['resolution_notes']) ?></p>
      </div>
    <?php endif; ?>

    <?php if ($ticket['status'] === 'Resolved' && (int) $ticket['reopen_count'] < 2): ?>
      <form method="post" class="card-flat p-4">
        <?= csrf_field() ?>
        <input type="hidden" name="action" value="reopen">
        <h3 class="h6 fw-semibold mb-2">Issue not resolved? Reopen ticket</h3>
        <textarea name="reason" class="form-control form-control-sm mb-2" rows="2" required minlength="10" placeholder="Explain why this issue needs further attention..."></textarea>
        <button type="submit" class="btn btn-outline-warning btn-sm">Reopen Ticket</button>
      </form>
    <?php endif; ?>

    <?php if ($feedback): ?>
      <div class="card-flat p-4">
        <h3 class="h6 fw-semibold mb-1">Your Feedback (<?= (int) $feedback['rating'] ?>/5)</h3>
        <p class="small text-secondary mb-0"><?= e($feedback['comments'] ?: 'No comment provided.') ?></p>
      </div>
    <?php elseif (in_array($ticket['status'], ['Resolved', 'Closed'], true)): ?>
      <form method="post" class="card-flat p-4">
        <?= csrf_field() ?>
        <input type="hidden" name="action" value="feedback">
        <h3 class="h6 fw-semibold mb-2">Submit Feedback</h3>
        <div class="mb-2">
          <label class="form-label small">Rating (1–5)</label>
          <select name="rating" class="form-select form-select-sm" style="max-width: 140px;" required>
            <option value="5">5 - Excellent</option>
            <option value="4">4 - Good</option>
            <option value="3">3 - Average</option>
            <option value="2">2 - Poor</option>
            <option value="1">1 - Unsatisfied</option>
          </select>
        </div>
        <textarea name="comments" class="form-control form-control-sm mb-2" rows="2" placeholder="Optional comments..."></textarea>
        <button type="submit" class="btn btn-primary btn-sm">Submit Feedback</button>
      </form>
    <?php endif; ?>

    <div class="card-flat overflow-hidden">
      <div class="px-4 py-3 border-bottom fw-semibold small">Ticket History</div>
      <div class="list-group list-group-flush small">
        <?php foreach ($history as $h): ?>
          <div class="list-group-item">
            <div class="d-flex justify-content-between">
              <strong><?= e($h['action']) ?></strong>
              <span class="mono text-muted"><?= e(date('d M Y H:i', strtotime($h['created_at']))) ?></span>
            </div>
            <?php if ($h['notes']): ?><div class="text-secondary mt-1"><?= e($h['notes']) ?></div><?php endif; ?>
            <div class="text-muted" style="font-size:11px;">By <?= e($h['actor_name']) ?></div>
          </div>
        <?php endforeach; ?>
      </div>
    </div>
  </div>

  <div class="col-lg-4">
    <div class="card-flat p-4 small">
      <h3 class="h6 fw-semibold mb-3">Ticket Details</h3>
      <dl class="row mb-0 g-2">
        <dt class="col-5 text-muted">Category</dt><dd class="col-7"><?= e($ticket['category']) ?></dd>
        <dt class="col-5 text-muted">Department</dt><dd class="col-7"><?= e($ticket['dept_name']) ?></dd>
        <dt class="col-5 text-muted">Assigned Tech</dt><dd class="col-7"><?= e($ticket['tech_name'] ?: 'Unassigned') ?></dd>
        <dt class="col-5 text-muted">SLA Deadline</dt><dd class="col-7 mono"><?= e(date('d M Y H:i', strtotime($ticket['due_at']))) ?></dd>
        <dt class="col-5 text-muted">Created</dt><dd class="col-7 mono"><?= e(date('d M Y H:i', strtotime($ticket['created_at']))) ?></dd>
      </dl>
    </div>
  </div>
</div>

<?php require_once __DIR__ . '/../includes/layout_end.php'; ?>
