<?php
require_once __DIR__ . '/../includes/auth.php';
require_once __DIR__ . '/../includes/functions.php';
require_once __DIR__ . '/../includes/csrf.php';

if (is_logged_in()) {
    redirect_by_role(current_user()['role']);
}

$error = '';
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    verify_csrf_or_die();
    $email = strtolower(trim((string) ($_POST['email'] ?? '')));
    $password = (string) ($_POST['password'] ?? '');

    if ($email === '' || $password === '') {
        $error = 'Please enter both your email address and password.';
    } else {
        $pdo = getDB();
        $stmt = $pdo->prepare(
            "SELECT u.*, d.name AS department_name, t.id AS technician_id
             FROM users u
             LEFT JOIN departments d ON d.id = u.department_id
             LEFT JOIN technicians t ON t.user_id = u.id
             WHERE LOWER(u.email) = ? LIMIT 1"
        );
        $stmt->execute([$email]);
        $user = $stmt->fetch();

        if (!$user || !password_verify($password, $user['password_hash'])) {
            $error = 'Invalid email address or password.';
        } elseif ((int) $user['is_active'] !== 1) {
            $error = 'Your account has been deactivated. Contact the IT Service Manager.';
        } else {
            login_user($user);
            redirect_by_role($user['role']);
        }
    }
}
?>
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Sign In — IT Helpdesk System</title>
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
      <a href="<?= e(APP_BASE_URL) ?>/auth/register.php" class="text-white text-decoration-none small">Register</a>
    </div>
  </div>

  <div class="flex-grow-1 d-flex align-items-center justify-content-center p-3 p-md-4">
    <div class="w-100" style="max-width: 440px;">
      <div class="auth-card p-4">
        <h1 class="h5 fw-semibold mb-1" style="color: #193B5A;">Sign in to your account</h1>
        <p class="small text-muted mb-4">Use your registered work email and password to continue.</p>

        <?php if ($error): ?>
          <div class="alert alert-danger small py-2 mb-3"><?= e($error) ?></div>
        <?php endif; ?>

        <form method="post" class="needs-validation" novalidate>
          <?= csrf_field() ?>
          <div class="mb-3">
            <label for="email" class="form-label small fw-medium">Email Address</label>
            <input type="email" class="form-control" id="email" name="email" required value="<?= e($_POST['email'] ?? '') ?>" placeholder="name@ithelpdesk.edu">
          </div>
          <div class="mb-3">
            <label for="password" class="form-label small fw-medium">Password</label>
            <input type="password" class="form-control" id="password" name="password" required placeholder="Enter your password">
          </div>
          <button type="submit" class="btn btn-primary w-100">Sign In</button>
        </form>

        <div class="text-center small text-muted mt-3">
          New employee? <a href="<?= e(APP_BASE_URL) ?>/auth/register.php" class="fw-medium text-decoration-none">Create an account</a>
        </div>

        <hr class="my-4">
        <div class="small fw-medium text-muted mb-2">Sample Accounts (click to fill)</div>
        <div class="border rounded overflow-hidden">
          <button type="button" class="btn btn-light btn-sm w-100 rounded-0 border-0 border-bottom d-flex justify-content-between text-start px-3 py-2" data-fill-email="gnane@ithelpdesk.edu" data-fill-pass="Admin@123">
            <span><strong>Manager</strong> · gnane@ithelpdesk.edu</span><span class="mono text-primary">Admin@123</span>
          </button>
          <button type="button" class="btn btn-light btn-sm w-100 rounded-0 border-0 border-bottom d-flex justify-content-between text-start px-3 py-2" data-fill-email="arjun@ithelpdesk.edu" data-fill-pass="Tech@123">
            <span><strong>Technician</strong> · arjun@ithelpdesk.edu</span><span class="mono text-primary">Tech@123</span>
          </button>
          <button type="button" class="btn btn-light btn-sm w-100 rounded-0 border-0 d-flex justify-content-between text-start px-3 py-2" data-fill-email="karn@ithelpdesk.edu" data-fill-pass="Emp@123">
            <span><strong>Employee</strong> · karn@ithelpdesk.edu</span><span class="mono text-primary">Emp@123</span>
          </button>
        </div>
      </div>
      <div class="text-center mt-3" style="font-size: 0.72rem; color: #718096;">
        Internal IT Support Portal · B.Tech CSE–Data Science Project
      </div>
    </div>
  </div>
<script src="<?= e(APP_BASE_URL) ?>/assets/js/app.js"></script>
</body>
</html>
