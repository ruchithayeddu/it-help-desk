<?php
require_once __DIR__ . '/../includes/auth.php';
require_once __DIR__ . '/../includes/functions.php';
require_once __DIR__ . '/../includes/csrf.php';

if (is_logged_in()) {
    redirect_by_role(current_user()['role']);
}

$pdo = getDB();
$departments = $pdo->query("SELECT id, name FROM departments ORDER BY name ASC")->fetchAll();
$error = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    verify_csrf_or_die();
    $fullName = trim((string) ($_POST['full_name'] ?? ''));
    $email = strtolower(trim((string) ($_POST['email'] ?? '')));
    $deptId = (int) ($_POST['department_id'] ?? 0);
    $phone = trim((string) ($_POST['phone'] ?? ''));
    $jobTitle = trim((string) ($_POST['job_title'] ?? ''));
    $password = (string) ($_POST['password'] ?? '');
    $confirm = (string) ($_POST['confirm_password'] ?? '');

    if (strlen($fullName) < 2) {
        $error = 'Please enter your full name.';
    } elseif (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
        $error = 'Please enter a valid email address.';
    } elseif ($deptId <= 0) {
        $error = 'Please select your department.';
    } elseif (strlen($password) < 6) {
        $error = 'Password must be at least 6 characters.';
    } elseif ($password !== $confirm) {
        $error = 'Passwords do not match.';
    } else {
        $check = $pdo->prepare("SELECT id FROM users WHERE LOWER(email) = ?");
        $check->execute([$email]);
        if ($check->fetch()) {
            $error = 'An account with this email address already exists.';
        } else {
            $hash = password_hash($password, PASSWORD_DEFAULT);
            $stmt = $pdo->prepare(
                "INSERT INTO users (full_name, email, password_hash, role, department_id, phone, job_title, is_active)
                 VALUES (?, ?, ?, 'employee', ?, ?, ?, 1)"
            );
            $stmt->execute([$fullName, $email, $hash, $deptId, $phone, $jobTitle ?: 'Employee']);
            $newId = (int) $pdo->lastInsertId();

            create_notification($pdo, $newId, null, 'welcome', 'Welcome to IT Helpdesk', 'Your employee account is active. You can now submit and track support tickets.');

            $fetch = $pdo->prepare("SELECT u.*, d.name AS department_name FROM users u LEFT JOIN departments d ON d.id = u.department_id WHERE u.id = ?");
            $fetch->execute([$newId]);
            login_user($fetch->fetch());
            redirect_by_role('employee');
        }
    }
}
?>
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Employee Registration — IT Helpdesk System</title>
  <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" rel="stylesheet">
  <link href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.3/font/bootstrap-icons.css" rel="stylesheet">
  <link href="<?= e(APP_BASE_URL) ?>/assets/css/style.css" rel="stylesheet">
</head>
<body class="auth-page d-flex flex-column">
  <div class="auth-header-band py-3 px-4">
    <div class="container d-flex align-items-center justify-content-between" style="max-width: 960px;">
      <div class="d-flex align-items-center gap-2">
        <div class="brand-mark d-flex align-items-center justify-content-center"><i class="bi bi-headset"></i></div>
        <span class="fw-semibold" style="font-size: 0.92rem;">IT Helpdesk &amp; Ticket Resolution System</span>
      </div>
      <a href="<?= e(APP_BASE_URL) ?>/auth/login.php" class="text-white text-decoration-none small">Sign In</a>
    </div>
  </div>

  <div class="flex-grow-1 d-flex align-items-center justify-content-center p-3 p-md-4">
    <div class="w-100" style="max-width: 520px;">
      <div class="auth-card p-4">
        <h1 class="h5 fw-semibold mb-1" style="color: #193B5A;">Employee Registration</h1>
        <p class="small text-muted mb-4">Create an account to submit IT support requests and track resolutions.</p>

        <?php if ($error): ?>
          <div class="alert alert-danger small py-2 mb-3"><?= e($error) ?></div>
        <?php endif; ?>

        <form method="post" class="needs-validation" novalidate>
          <?= csrf_field() ?>
          <div class="mb-3">
            <label class="form-label small fw-medium">Full Name *</label>
            <input type="text" name="full_name" class="form-control" required value="<?= e($_POST['full_name'] ?? '') ?>">
          </div>
          <div class="mb-3">
            <label class="form-label small fw-medium">Work Email *</label>
            <input type="email" name="email" class="form-control" required value="<?= e($_POST['email'] ?? '') ?>">
          </div>
          <div class="row g-3 mb-3">
            <div class="col-md-6">
              <label class="form-label small fw-medium">Department *</label>
              <select name="department_id" class="form-select" required>
                <option value="">Select department...</option>
                <?php foreach ($departments as $d): ?>
                  <option value="<?= (int) $d['id'] ?>" <?= ((int) ($_POST['department_id'] ?? 0) === (int) $d['id']) ? 'selected' : '' ?>>
                    <?= e($d['name']) ?>
                  </option>
                <?php endforeach; ?>
              </select>
            </div>
            <div class="col-md-6">
              <label class="form-label small fw-medium">Phone</label>
              <input type="text" name="phone" class="form-control" value="<?= e($_POST['phone'] ?? '') ?>">
            </div>
          </div>
          <div class="mb-3">
            <label class="form-label small fw-medium">Job Title</label>
            <input type="text" name="job_title" class="form-control" value="<?= e($_POST['job_title'] ?? '') ?>">
          </div>
          <div class="row g-3 mb-4">
            <div class="col-md-6">
              <label class="form-label small fw-medium">Password *</label>
              <input type="password" name="password" class="form-control" required minlength="6">
            </div>
            <div class="col-md-6">
              <label class="form-label small fw-medium">Confirm Password *</label>
              <input type="password" name="confirm_password" class="form-control" required minlength="6">
            </div>
          </div>
          <button type="submit" class="btn btn-primary w-100">Create Account</button>
        </form>

        <div class="text-center small text-muted mt-3">
          Already registered? <a href="<?= e(APP_BASE_URL) ?>/auth/login.php" class="fw-medium text-decoration-none">Sign in</a>
        </div>
      </div>
    </div>
  </div>
</body>
</html>
