<?php
/**
 * Shared Utility Functions, XSS Escaping, Ticket Helpers, Notifications, Upload Validation
 */

require_once __DIR__ . '/../config/database.php';

const TICKET_CATEGORIES = ['Hardware', 'Software', 'Network', 'Email', 'Printer', 'Account Access', 'Other'];
const TICKET_PRIORITIES = ['Low', 'Medium', 'High', 'Critical'];
const TICKET_STATUSES   = ['Open', 'Assigned', 'In Progress', 'Pending', 'Resolved', 'Closed'];

function e(?string $value): string
{
    return htmlspecialchars((string) $value, ENT_QUOTES, 'UTF-8');
}

function set_flash(string $type, string $message): void
{
    $_SESSION['flash'] = ['type' => $type, 'message' => $message];
}

function get_flash(): ?array
{
    if (!empty($_SESSION['flash'])) {
        $flash = $_SESSION['flash'];
        unset($_SESSION['flash']);
        return $flash;
    }
    return null;
}

function compute_due_at(string $priority): string
{
    $hours = match ($priority) {
        'Critical' => 4,
        'High'     => 12,
        'Medium'   => 24,
        default    => 72,
    };
    return date('Y-m-d H:i:s', time() + ($hours * 3600));
}

function generate_ticket_code(PDO $pdo): string
{
    $year = date('Y');
    $stmt = $pdo->prepare("SELECT ticket_code FROM tickets WHERE ticket_code LIKE ? ORDER BY id DESC LIMIT 1");
    $stmt->execute(["IT-{$year}-%"]);
    $last = $stmt->fetchColumn();
    $seq = 1;
    if ($last) {
        $parts = explode('-', $last);
        if (isset($parts[2]) && is_numeric($parts[2])) {
            $seq = ((int) $parts[2]) + 1;
        }
    }
    return sprintf('IT-%s-%04d', $year, $seq);
}

function create_notification(PDO $pdo, int $userId, ?int $ticketId, string $type, string $title, string $message): void
{
    $stmt = $pdo->prepare(
        "INSERT INTO notifications (user_id, ticket_id, type, title, message, is_read) VALUES (?, ?, ?, ?, ?, 0)"
    );
    $stmt->execute([$userId, $ticketId, $type, $title, $message]);
}

function notify_admins(PDO $pdo, ?int $ticketId, string $type, string $title, string $message): void
{
    $admins = $pdo->query("SELECT id FROM users WHERE role = 'admin' AND is_active = 1")->fetchAll(PDO::FETCH_COLUMN);
    foreach ($admins as $adminId) {
        create_notification($pdo, (int) $adminId, $ticketId, $type, $title, $message);
    }
}

function log_ticket_history(
    PDO $pdo,
    int $ticketId,
    int $changedBy,
    string $action,
    ?string $oldStatus = null,
    ?string $newStatus = null,
    ?string $oldPriority = null,
    ?string $newPriority = null,
    ?string $notes = null
): void {
    $stmt = $pdo->prepare(
        "INSERT INTO ticket_history (ticket_id, changed_by, action, old_status, new_status, old_priority, new_priority, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
    );
    $stmt->execute([$ticketId, $changedBy, $action, $oldStatus, $newStatus, $oldPriority, $newPriority, $notes]);
}

function unread_notification_count(PDO $pdo, int $userId): int
{
    $stmt = $pdo->prepare("SELECT COUNT(*) FROM notifications WHERE user_id = ? AND is_read = 0");
    $stmt->execute([$userId]);
    return (int) $stmt->fetchColumn();
}

function is_ticket_overdue(string $status, string $dueAt): bool
{
    if (in_array($status, ['Resolved', 'Closed'], true)) {
        return false;
    }
    return strtotime($dueAt) < time();
}

function status_badge_class(string $status): string
{
    return match ($status) {
        'Open'        => 'badge-soft-open',
        'Assigned'    => 'badge-soft-blue',
        'In Progress' => 'badge-soft-amber',
        'Pending'     => 'badge-soft-pending',
        'Resolved'    => 'badge-soft-green',
        'Closed'      => 'badge-soft-slate',
        default       => 'badge-soft-slate',
    };
}

function priority_badge_class(string $priority): string
{
    return match ($priority) {
        'Critical' => 'badge-soft-red',
        'High'     => 'badge-soft-amber',
        'Medium'   => 'badge-soft-blue',
        default    => 'badge-soft-pending',
    };
}

function handle_ticket_upload(array $file): array
{
    if (!isset($file['error']) || $file['error'] === UPLOAD_ERR_NO_FILE) {
        return ['ok' => true, 'data' => null];
    }
    if ($file['error'] !== UPLOAD_ERR_OK) {
        return ['ok' => false, 'error' => 'File upload failed with error code ' . (int) $file['error']];
    }
    if ($file['size'] > MAX_UPLOAD_BYTES) {
        return ['ok' => false, 'error' => 'Uploaded file exceeds the maximum allowed size of 5 MB.'];
    }

    $allowed = [
        'jpg'  => 'image/jpeg',
        'jpeg' => 'image/jpeg',
        'png'  => 'image/png',
        'pdf'  => 'application/pdf',
        'txt'  => 'text/plain',
        'log'  => 'text/plain',
        'doc'  => 'application/msword',
        'docx' => 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ];

    $origName = basename((string) $file['name']);
    $ext = strtolower(pathinfo($origName, PATHINFO_EXTENSION));
    if (!isset($allowed[$ext])) {
        return ['ok' => false, 'error' => 'Invalid file type. Allowed: JPG, PNG, PDF, TXT, LOG, DOC, DOCX.'];
    }

    $finfo = new finfo(FILEINFO_MIME_TYPE);
    $mime = $finfo->file($file['tmp_name']);
    if ($mime !== $allowed[$ext]) {
        return ['ok' => false, 'error' => 'File content MIME type does not match its extension.'];
    }

    if (!is_dir(UPLOAD_DIR)) {
        mkdir(UPLOAD_DIR, 0755, true);
    }

    $storedName = time() . '-' . bin2hex(random_bytes(10)) . '.' . $ext;
    $destination = UPLOAD_DIR . $storedName;
    if (!move_uploaded_file($file['tmp_name'], $destination)) {
        return ['ok' => false, 'error' => 'Unable to save uploaded file on server.'];
    }

    return [
        'ok' => true,
        'data' => [
            'name' => substr($origName, 0, 180),
            'path' => $storedName,
            'mime' => $mime,
            'size' => (int) $file['size'],
        ],
    ];
}
