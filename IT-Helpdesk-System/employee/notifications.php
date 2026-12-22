<?php
require_once __DIR__ . '/../includes/auth.php';
require_once __DIR__ . '/../includes/functions.php';
require_once __DIR__ . '/../includes/csrf.php';
require_role(['employee']);

$user = current_user();
$pdo = getDB();
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    verify_csrf_or_die();
    if (isset($_POST['mark_all'])) {
        $pdo->prepare("UPDATE notifications SET is_read = 1 WHERE user_id = ?")->execute([(int) $user['id']]);
    } elseif (isset($_POST['notif_id'])) {
        $pdo->prepare("UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?")->execute([(int) $_POST['notif_id'], (int) $user['id']]);
    }
    header('Location: notifications.php');
    exit;
}

$pageTitle = 'Notifications';
$activeNav = 'notifications';
require_once __DIR__ . '/../includes/layout_start.php';

$stmt = $pdo->prepare(
    "SELECT n.*, tk.ticket_code FROM notifications n
     LEFT JOIN tickets tk ON tk.id = n.ticket_id
     WHERE n.user_id = ? ORDER BY n.created_at DESC LIMIT 50"
);
$stmt->execute([(int) $user['id']]);
$items = $stmt->fetchAll();
?>
<div class="d-flex justify-content-between align-items-center mb-3">
  <h2 class="h5 fw-semibold mb-0">Notifications</h2>
  <form method="post">
    <?= csrf_field() ?>
    <button type="submit" name="mark_all" value="1" class="btn btn-sm btn-outline-secondary">Mark all as read</button>
  </form>
</div>
<div class="card-flat overflow-hidden">
  <?php if (empty($items)): ?>
    <div class="p-5 text-center text-muted small">No notifications yet.</div>
  <?php else: ?>
    <div class="list-group list-group-flush small">
      <?php foreach ($items as $n): ?>
        <div class="list-group-item d-flex justify-content-between align-items-start gap-3 <?= !$n['is_read'] ? 'bg-primary bg-opacity-10' : '' ?>">
          <div>
            <div class="fw-semibold"><?= e($n['title']) ?></div>
            <div class="text-secondary"><?= e($n['message']) ?></div>
            <div class="mt-1 mono text-muted" style="font-size:11px;">
              <?= e(date('d M Y H:i', strtotime($n['created_at']))) ?>
              <?php if ($n['ticket_id']): ?> · <a href="view_ticket.php?id=<?= (int) $n['ticket_id'] ?>">Open <?= e($n['ticket_code']) ?></a><?php endif; ?>
            </div>
          </div>
          <?php if (!$n['is_read']): ?>
            <form method="post"><?= csrf_field() ?><input type="hidden" name="notif_id" value="<?= (int) $n['id'] ?>"><button class="btn btn-sm btn-outline-primary">Read</button></form>
          <?php endif; ?>
        </div>
      <?php endforeach; ?>
    </div>
  <?php endif; ?>
</div>
<?php require_once __DIR__ . '/../includes/layout_end.php'; ?>
