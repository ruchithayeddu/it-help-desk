<?php
require_once __DIR__ . '/includes/auth.php';

if (is_logged_in()) {
    redirect_by_role(current_user()['role']);
}

header('Location: ' . APP_BASE_URL . '/auth/login.php');
exit;
