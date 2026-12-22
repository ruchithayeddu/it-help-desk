<?php
require_once __DIR__ . '/../includes/auth.php';
require_role(['employee']);

$pageTitle = 'Submit New Ticket';
$activeNav = 'submit';
require_once __DIR__ . '/../includes/layout_start.php';

$departments = $pdo->query("SELECT id, name FROM departments ORDER BY name ASC")->fetchAll();
$error = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    verify_csrf_or_die();
    $title = trim((string) ($_POST['title'] ?? ''));
    $description = trim((string) ($_POST['description'] ?? ''));
    $category = (string) ($_POST['category'] ?? '');
    $priority = (string) ($_POST['priority'] ?? '');
    $deptId = (int) ($_POST['department_id'] ?? 0);

    if (strlen($title) < 5) {
        $error = 'Issue title must be at least 5 characters.';
    } elseif (strlen($description) < 15) {
        $error = 'Detailed description must be at least 15 characters.';
    } elseif (!in_array($category, TICKET_CATEGORIES, true)) {
        $error = 'Invalid category selected.';
    } elseif (!in_array($priority, TICKET_PRIORITIES, true)) {
        $error = 'Invalid priority selected.';
    } elseif ($deptId <= 0) {
        $error = 'Please select a department.';
    } else {
        $uploadRes = handle_ticket_upload($_FILES['attachment'] ?? []);
        if (!$uploadRes['ok']) {
            $error = $uploadRes['error'];
        } else {
            $fileData = $uploadRes['data'];
            $ticketCode = generate_ticket_code($pdo);
            $dueAt = compute_due_at($priority);

            $stmt = $pdo->prepare(
                "INSERT INTO tickets (
                    ticket_code, employee_id, department_id, title, description,
                    category, priority, status,
                    attachment_name, attachment_path, attachment_mime, attachment_size, due_at
                 ) VALUES (?, ?, ?, ?, ?, ?, ?, 'Open', ?, ?, ?, ?, ?)"
            );
            $stmt->execute([
                $ticketCode,
                (int) $user['id'],
                $deptId,
                $title,
                $description,
                $category,
                $priority,
                $fileData['name'] ?? null,
                $fileData['path'] ?? null,
                $fileData['mime'] ?? null,
                $fileData['size'] ?? null,
                $dueAt,
            ]);
            $ticketId = (int) $pdo->lastInsertId();

            log_ticket_history($pdo, $ticketId, (int) $user['id'], 'Ticket Created', null, 'Open', null, $priority, "Submitted under {$category} category.");
            notify_admins($pdo, $ticketId, 'ticket_created', "New Ticket {$ticketCode}", "{$user['full_name']} submitted \"{$title}\" ({$priority}).");

            set_flash('success', "Ticket {$ticketCode} submitted successfully.");
            header('Location: view_ticket.php?id=' . $ticketId);
            exit;
        }
    }
}
?>

<div class="card-flat p-4" style="max-width: 780px;">
  <h2 class="h5 fw-semibold mb-1">Submit IT Support Ticket</h2>
  <p class="small text-muted mb-4">Ticket ID and SLA target deadline are generated automatically.</p>

  <?php if ($error): ?>
    <div class="alert alert-danger small py-2"><?= e($error) ?></div>
  <?php endif; ?>

  <form method="post" enctype="multipart/form-data" class="needs-validation" novalidate>
    <?= csrf_field() ?>
    <div class="mb-3">
      <label class="form-label small fw-medium">Issue Title *</label>
      <input type="text" name="title" class="form-control" required minlength="5" maxlength="180" value="<?= e($_POST['title'] ?? '') ?>">
    </div>
    <div class="row g-3 mb-3">
      <div class="col-md-4">
        <label class="form-label small fw-medium">Category *</label>
        <select name="category" class="form-select" required>
          <?php foreach (TICKET_CATEGORIES as $c): ?>
            <option value="<?= e($c) ?>" <?= (($_POST['category'] ?? 'Software') === $c) ? 'selected' : '' ?>><?= e($c) ?></option>
          <?php endforeach; ?>
        </select>
      </div>
      <div class="col-md-4">
        <label class="form-label small fw-medium">Priority *</label>
        <select name="priority" class="form-select" required>
          <?php foreach (TICKET_PRIORITIES as $p): ?>
            <option value="<?= e($p) ?>" <?= (($_POST['priority'] ?? 'Medium') === $p) ? 'selected' : '' ?>><?= e($p) ?></option>
          <?php endforeach; ?>
        </select>
      </div>
      <div class="col-md-4">
        <label class="form-label small fw-medium">Department *</label>
        <select name="department_id" class="form-select" required>
          <?php foreach ($departments as $d): ?>
            <option value="<?= (int) $d['id'] ?>" <?= ((int) ($_POST['department_id'] ?? $user['department_id']) === (int) $d['id']) ? 'selected' : '' ?>>
              <?= e($d['name']) ?>
            </option>
          <?php endforeach; ?>
        </select>
      </div>
    </div>
    <div class="mb-3">
      <label class="form-label small fw-medium">Detailed Description *</label>
      <textarea name="description" class="form-control" rows="5" required minlength="15"><?= e($_POST['description'] ?? '') ?></textarea>
    </div>
    <div class="mb-4">
      <label class="form-label small fw-medium">Attachment (optional · max 5 MB)</label>
      <input type="file" name="attachment" class="form-control" accept=".jpg,.jpeg,.png,.pdf,.txt,.log,.doc,.docx">
      <div class="form-text">Allowed: JPG, PNG, PDF, TXT, LOG, DOC, DOCX</div>
    </div>
    <div class="d-flex gap-2 justify-content-end">
      <a href="dashboard.php" class="btn btn-outline-secondary">Cancel</a>
      <button type="submit" class="btn btn-primary">Submit Ticket</button>
    </div>
  </form>
</div>

<?php require_once __DIR__ . '/../includes/layout_end.php'; ?>
