<?php
require_once __DIR__ . '/../includes/auth.php';
require_once __DIR__ . '/../includes/functions.php';
require_once __DIR__ . '/../includes/csrf.php';
require_role(['admin']);

$user = current_user();
$pdo = getDB();

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    verify_csrf_or_die();
    if (isset($_POST['create_user'])) {
        $name = trim((string) ($_POST['full_name'] ?? ''));
        $email = strtolower(trim((string) ($_POST['email'] ?? '')));
        $pass = (string) ($_POST['password'] ?? '');
        $role = (string) ($_POST['role'] ?? 'employee');
        $deptId = (int) ($_POST['department_id'] ?? 0) ?: null;
        if (strlen($name) >= 2 && filter_var($email, FILTER_VALIDATE_EMAIL) && strlen($pass) >= 6 && in_array($role, ['employee', 'technician', 'admin'], true)) {
            $hash = password_hash($pass, PASSWORD_DEFAULT);
            try {
                $pdo->prepare("INSERT INTO users (full_name, email, password_hash, role, department_id, job_title) VALUES (?, ?, ?, ?, ?, ?)")
                    ->execute([$name, $email, $hash, $role, $deptId, trim((string) ($_POST['job_title'] ?? ''))]);
                $uid = (int) $pdo->lastInsertId();
                if ($role === 'technician') {
                    $pdo->prepare("INSERT INTO technicians (user_id, specialization, skill_level) VALUES (?, ?, ?)")
                        ->execute([$uid, trim((string) ($_POST['specialization'] ?? 'General IT Support')), 'L1 Support']);
                }
                set_flash('success', "Created user {$name}.");
            } catch (PDOException) {
                set_flash('error', 'Email address is already registered.');
            }
        } else {
            set_flash('error', 'Please fill valid name, email, and password (min 6 characters).');
        }
    } elseif (isset($_POST['toggle_user_id'])) {
        $tid = (int) $_POST['toggle_user_id'];
        if ($tid !== (int) $user['id']) {
            $pdo->prepare("UPDATE users SET is_active = IF(is_active = 1, 0, 1) WHERE id = ?")->execute([$tid]);
            set_flash('success', 'Account status updated.');
        }
    }
    header('Location: users.php');
    exit;
}

$pageTitle = 'Users & Technicians';
$activeNav = 'users';
require_once __DIR__ . '/../includes/layout_start.php';

$users = $pdo->query(
    "SELECT u.*, d.name AS dept_name, t.specialization, t.availability_status
     FROM users u
     LEFT JOIN departments d ON d.id = u.department_id
     LEFT JOIN technicians t ON t.user_id = u.id
     ORDER BY u.role ASC, u.full_name ASC"
)->fetchAll();
$depts = $pdo->query("SELECT id, name FROM departments ORDER BY name ASC")->fetchAll();
?>
<form method="post" class="card-flat p-4 mb-4">
  <?= csrf_field() ?>
  <h2 class="h6 fw-semibold mb-3">Add User / Technician</h2>
  <div class="row g-2 align-items-end">
    <div class="col-md-2"><label class="form-label small">Full Name</label><input type="text" name="full_name" class="form-control form-control-sm" required></div>
    <div class="col-md-3"><label class="form-label small">Email</label><input type="email" name="email" class="form-control form-control-sm" required></div>
    <div class="col-md-2"><label class="form-label small">Password</label><input type="password" name="password" class="form-control form-control-sm" required minlength="6"></div>
    <div class="col-md-2"><label class="form-label small">Role</label><select name="role" class="form-select form-select-sm"><option value="employee">Employee</option><option value="technician">Technician</option><option value="admin">Admin</option></select></div>
    <div class="col-md-2"><label class="form-label small">Department</label><select name="department_id" class="form-select form-select-sm"><?php foreach ($depts as $d): ?><option value="<?= (int) $d['id'] ?>"><?= e($d['name']) ?></option><?php endforeach; ?></select></div>
    <div class="col-md-1"><button type="submit" name="create_user" value="1" class="btn btn-primary btn-sm w-100">Add</button></div>
  </div>
</form>

<div class="card-flat overflow-hidden">
  <div class="table-responsive">
    <table class="table align-middle mb-0 small">
      <thead><tr><th class="ps-3">Name &amp; Email</th><th>Role</th><th>Department</th><th>Status</th><th class="text-end pe-3">Action</th></tr></thead>
      <tbody>
        <?php foreach ($users as $u): ?>
          <tr>
            <td class="ps-3"><div class="fw-medium"><?= e($u['full_name']) ?></div><div class="mono text-muted" style="font-size:12px;"><?= e($u['email']) ?></div></td>
            <td class="text-capitalize"><?= e($u['role']) ?><?= $u['specialization'] ? ' · ' . e($u['specialization']) : '' ?></td>
            <td><?= e($u['dept_name'] ?: '—') ?></td>
            <td><span class="badge <?= $u['is_active'] ? 'badge-soft-green' : 'badge-soft-slate' ?>"><?= $u['is_active'] ? 'Active' : 'Inactive' ?></span></td>
            <td class="text-end pe-3">
              <?php if ((int) $u['id'] !== (int) $user['id']): ?>
                <form method="post" class="d-inline"><?= csrf_field() ?><input type="hidden" name="toggle_user_id" value="<?= (int) $u['id'] ?>"><button class="btn btn-sm btn-outline-secondary"><?= $u['is_active'] ? 'Deactivate' : 'Activate' ?></button></form>
              <?php endif; ?>
            </td>
          </tr>
        <?php endforeach; ?>
      </tbody>
    </table>
  </div>
</div>
<?php require_once __DIR__ . '/../includes/layout_end.php'; ?>
