<?php
/**
 * Secure Attachment Download Endpoint with Authorization & Path Confinement
 */
require_once __DIR__ . '/includes/auth.php';
require_once __DIR__ . '/includes/functions.php';

require_login();
$user = current_user();
$ticketId = (int) ($_GET['ticket_id'] ?? 0);

$pdo = getDB();
$stmt = $pdo->prepare("SELECT employee_id, assigned_technician_id, status, attachment_name, attachment_path, attachment_mime FROM tickets WHERE id = ?");
$stmt->execute([$ticketId]);
$ticket = $stmt->fetch();

if (!$ticket || empty($ticket['attachment_path'])) {
    http_response_code(404);
    exit('Attachment not found.');
}

if ($user['role'] === 'employee' && (int) $ticket['employee_id'] !== (int) $user['id']) {
    http_response_code(403);
    exit('Access denied.');
}
if ($user['role'] === 'technician' && (int) $ticket['assigned_technician_id'] !== (int) ($user['technician_id'] ?? 0) && $ticket['assigned_technician_id'] !== null) {
    http_response_code(403);
    exit('Access denied.');
}

$safeFile = basename($ticket['attachment_path']);
$baseDir = realpath(UPLOAD_DIR);
$fullPath = $baseDir ? realpath($baseDir . DIRECTORY_SEPARATOR . $safeFile) : false;

if (!$fullPath || !$baseDir || strpos($fullPath, $baseDir . DIRECTORY_SEPARATOR) !== 0 || !is_file($fullPath)) {
    http_response_code(404);
    exit('File missing on server.');
}

header('X-Content-Type-Options: nosniff');
header('Content-Type: application/octet-stream');
header('Content-Disposition: attachment; filename="' . str_replace('"', '', $ticket['attachment_name'] ?: $safeFile) . '"');
header('Content-Length: ' . filesize($fullPath));
readfile($fullPath);
exit;
