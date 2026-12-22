<?php
require_once __DIR__ . '/../includes/auth.php';
require_once __DIR__ . '/../includes/functions.php';
require_role(['technician']);

$pageTitle = 'My Performance';
$activeNav = 'performance';
require_once __DIR__ . '/../includes/layout_start.php';

$techId = (int) ($user['technician_id'] ?? 0);
$statsStmt = $pdo->prepare(
    "SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN status IN ('Resolved', 'Closed') THEN 1 ELSE 0 END) AS resolved_cnt,
        AVG(CASE WHEN resolved_at IS NOT NULL THEN TIMESTAMPDIFF(MINUTE, created_at, resolved_at) / 60.0 END) AS avg_hrs
     FROM tickets WHERE assigned_technician_id = ?"
);
$statsStmt->execute([$techId]);
$s = $statsStmt->fetch();

$fbStmt = $pdo->prepare("SELECT AVG(rating) AS avg_r, COUNT(*) AS cnt FROM feedback WHERE technician_id = ?");
$fbStmt->execute([$techId]);
$fb = $fbStmt->fetch();

$feedbacks = $pdo->prepare(
    "SELECT f.*, tk.ticket_code, u.full_name AS emp_name FROM feedback f
     JOIN tickets tk ON tk.id = f.ticket_id JOIN users u ON u.id = f.employee_id
     WHERE f.technician_id = ? ORDER BY f.created_at DESC LIMIT 20"
);
$feedbacks->execute([$techId]);
$fbList = $feedbacks->fetchAll();
?>
<div class="row g-3 mb-4">
  <div class="col-md-4"><div class="card-flat p-3"><div class="small text-muted">Total Handled</div><div class="stat-value mt-1"><?= (int) ($s['total'] ?? 0) ?></div></div></div>
  <div class="col-md-4"><div class="card-flat p-3"><div class="small text-muted">Resolved</div><div class="stat-value text-success mt-1"><?= (int) ($s['resolved_cnt'] ?? 0) ?></div></div></div>
  <div class="col-md-4"><div class="card-flat p-3"><div class="small text-muted">Avg Resolution / Rating</div><div class="stat-value mt-1"><?= $s['avg_hrs'] ? number_format((float) $s['avg_hrs'], 1) . 'h' : '—' ?> · <?= $fb['avg_r'] ? number_format((float) $fb['avg_r'], 1) . '/5' : '—' ?></div></div></div>
</div>
<div class="card-flat overflow-hidden">
  <div class="px-3 py-3 border-bottom fw-semibold small">Employee Feedback (<?= (int) ($fb['cnt'] ?? 0) ?>)</div>
  <div class="list-group list-group-flush small">
    <?php if (empty($fbList)): ?>
      <div class="p-4 text-center text-muted">No feedback received yet.</div>
    <?php else: foreach ($fbList as $f): ?>
      <div class="list-group-item">
        <div class="d-flex justify-content-between"><span class="mono fw-semibold"><?= e($f['ticket_code']) ?></span><span class="fw-semibold text-warning"><?= (int) $f['rating'] ?>/5</span></div>
        <div class="mt-1"><?= e($f['comments'] ?: 'No comment.') ?></div>
        <div class="text-muted" style="font-size:11px;">By <?= e($f['emp_name']) ?></div>
      </div>
    <?php endforeach; endif; ?>
  </div>
</div>
<?php require_once __DIR__ . '/../includes/layout_end.php'; ?>
