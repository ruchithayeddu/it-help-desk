<?php
require_once __DIR__ . '/../includes/auth.php';
require_once __DIR__ . '/../includes/functions.php';
require_once __DIR__ . '/../includes/csrf.php';
require_role(['admin']);

$pdo = getDB();
if ($_SERVER['REQUEST_METHOD'] === 'POST' && isset($_POST['create_dept'])) {
    verify_csrf_or_die();
    $name = trim((string) ($_POST['name'] ?? ''));
    $code = strtoupper(trim((string) ($_POST['code'] ?? '')));
    $desc = trim((string) ($_POST['description'] ?? ''));
    if (strlen($name) >= 2 && strlen($code) >= 2) {
        try {
            $pdo->prepare("INSERT INTO departments (name, code, description) VALUES (?, ?, ?)")->execute([$name, $code, $desc]);
            set_flash('success', "Department {$name} added.");
        } catch (PDOException) {
            set_flash('error', 'Department name or code already exists.');
        }
    }
    header('Location: departments.php');
    exit;
}

$pageTitle = 'Departments';
$activeNav = 'departments';
require_once __DIR__ . '/../includes/layout_start.php';

$depts = $pdo->query(
    "SELECT d.*,
        (SELECT COUNT(*) FROM users u WHERE u.department_id = d.id) AS user_cnt,
        (SELECT COUNT(*) FROM tickets tk WHERE tk.department_id = d.id) AS ticket_cnt
     FROM departments d ORDER BY d.name ASC"
)->fetchAll();
?>
<form method="post" class="card-flat p-4 mb-4">
  <?= csrf_field() ?>
  <h2 class="h6 fw-semibold mb-3">Add Department</h2>
  <div class="row g-2 align-items-end">
    <div class="col-md-4"><label class="form-label small">Name</label><input type="text" name="name" class="form-control form-control-sm" required></div>
    <div class="col-md-2"><label class="form-label small">Code</label><input type="text" name="code" class="form-control form-control-sm" maxlength="12" required></div>
    <div class="col-md-4"><label class="form-label small">Description</label><input type="text" name="description" class="form-control form-control-sm"></div>
    <div class="col-md-2"><button type="submit" name="create_dept" value="1" class="btn btn-primary btn-sm w-100">Add Department</button></div>
  </div>
</form>

<div class="card-flat overflow-hidden">
  <table class="table align-middle mb-0 small">
    <thead><tr><th class="ps-3">Code</th><th>Department</th><th>Description</th><th class="text-end">Users</th><th class="text-end pe-3">Tickets</th></tr></thead>
    <tbody>
      <?php foreach ($depts as $d): ?>
        <tr>
          <td class="ps-3 mono fw-semibold text-primary"><?= e($d['code']) ?></td>
          <td class="fw-medium"><?= e($d['name']) ?></td>
          <td class="text-muted"><?= e($d['description']) ?></td>
          <td class="text-end mono"><?= (int) $d['user_cnt'] ?></td>
          <td class="text-end pe-3 mono fw-medium"><?= (int) $d['ticket_cnt'] ?></td>
        </tr>
      <?php endforeach; ?>
    </tbody>
  </table>
</div>
<?php require_once __DIR__ . '/../includes/layout_end.php'; ?>
