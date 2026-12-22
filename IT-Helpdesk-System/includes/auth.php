<?php
/**
 * Session Hardening & Role-Based Access Control
 */

require_once __DIR__ . '/../config/database.php';

if (session_status() === PHP_SESSION_NONE) {
    ini_set('session.use_only_cookies', '1');
    ini_set('session.cookie_httponly', '1');
    session_set_cookie_params([
        'lifetime' => 0,
        'path' => '/',
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    session_start();
}

function current_user(): ?array
{
    return $_SESSION['user'] ?? null;
}

function is_logged_in(): bool
{
    return !empty($_SESSION['user']['id']);
}

function require_login(): void
{
    if (!is_logged_in()) {
        header('Location: ' . APP_BASE_URL . '/auth/login.php');
        exit;
    }
}

function require_role(array $allowed_roles): void
{
    require_login();
    $role = $_SESSION['user']['role'] ?? '';
    if (!in_array($role, $allowed_roles, true)) {
        http_response_code(403);
        exit('Access denied. You do not have permission to view this page.');
    }
}

function redirect_by_role(string $role): void
{
    if ($role === 'admin') {
        header('Location: ' . APP_BASE_URL . '/admin/dashboard.php');
    } elseif ($role === 'technician') {
        header('Location: ' . APP_BASE_URL . '/technician/dashboard.php');
    } else {
        header('Location: ' . APP_BASE_URL . '/employee/dashboard.php');
    }
    exit;
}

function login_user(array $userRow): void
{
    session_regenerate_id(true);
    $_SESSION['user'] = [
        'id' => (int) $userRow['id'],
        'full_name' => $userRow['full_name'],
        'email' => $userRow['email'],
        'role' => $userRow['role'],
        'department_id' => $userRow['department_id'] ? (int) $userRow['department_id'] : null,
        'department_name' => $userRow['department_name'] ?? '',
        'technician_id' => isset($userRow['technician_id']) && $userRow['technician_id'] ? (int) $userRow['technician_id'] : null,
    ];
    $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
}

function logout_user(): void
{
    $_SESSION = [];
    if (ini_get('session.use_cookies')) {
        $params = session_get_cookie_params();
        setcookie(session_name(), '', time() - 42000, $params['path'], $params['domain'], $params['secure'], $params['httponly']);
    }
    session_destroy();
}
