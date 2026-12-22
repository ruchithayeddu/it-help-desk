<?php
require_once __DIR__ . '/../includes/auth.php';
require_once __DIR__ . '/../includes/functions.php';
require_role(['admin']);

$pdo = getDB();

if (isset($_GET['export']) && $_GET['export'] === 'csv') {
    header('Content-Type: text/csv; charset=utf-8');
    header('Content-Disposition: attachment; filename="it-helpdesk-report.csv"');
    $out = fopen('php://output', 'w');
    fputcsv($out, ['Ticket ID', 'Title', 'Category', 'Priority', 'Status', 'Department', 'Employee', 'Technician', 'Created At', 'Due At', 'Resolved At']);
    $rows = $pdo->query(
        "SELECT tk.ticket_code, tk.title, tk.category, tk.priority, tk.status, d.name, eu.full_name, COALESCE(tu.full_name, 'Unassigned'), tk.created_at, tk.due_at, COALESCE(tk.resolved_at, '')
         FROM tickets tk JOIN departments d ON d.id = tk.department_id JOIN users eu ON eu.id = tk.employee_id
         LEFT JOIN technicians t ON t.id = tk.assigned_technician_id LEFT JOIN users tu ON tu.id = t.user_id
         ORDER BY tk.id DESC"
    )->fetchAll(PDO::FETCH_NUM);
    foreach ($rows as $r) {
        $safeRow = array_map(static function ($val) {
            $s = (string) ($val ?? '');
            return preg_match('/^[=+\-@\t\r]/', $s) ? "'" . $s : $s;
        }, $r);
        fputcsv($out, $safeRow);
    }
    fclose($out);
    exit;
}

$pageTitle = 'Reports & Efficiency';
$activeNav = 'reports';
require_once __DIR__ . '/../includes/layout_start.php';

$byCat = $pdo->query("SELECT category, COUNT(*) AS total, SUM(CASE WHEN status IN ('Resolved','Closed') THEN 1 ELSE 0 END) AS resolved FROM tickets GROUP BY category ORDER BY total DESC")->fetchAll();
$techPerf = $pdo->query(
    "SELECT u.full_name, t.specialization,
        SUM(CASE WHEN tk.status IN ('Resolved','Closed') THEN 1 ELSE 0 END) AS resolved_cnt,
        AVG(CASE WHEN tk.resolved_at IS NOT NULL THEN TIMESTAMPDIFF(MINUTE, tk.created_at, tk.resolved_at) / 60.0 END) AS avg_hrs,
        (SELECT AVG(f.rating) FROM feedback f WHERE f.technician_id = t.id) AS avg_rating
     FROM technicians t JOIN users u ON u.id = t.user_id
     LEFT JOIN tickets tk ON tk.assigned_technician_id = t.id
     GROUP BY t.id ORDER BY u.full_name ASC"
)->fetchAll();
$maxCat = max(1, ...array_map(fn($r) => (int) $r['total'], $byCat ?: [['total' => 1]]));
?>
<div class="d-flex justify-content-between align-items-center mb-4 no-print">
  <h2 class="h5 fw-semibold mb-0">System Efficiency Reports</h2>
  <div class="d-flex gap-2">
    <button type="button" onclick="window.print()" class="btn btn-sm btn-outline-secondary">Print Report</button>
    <a href="reports.php?export=csv" class="btn btn-sm btn-primary">Export CSV</a>
  </div>
</div>

<div class="print-only border-bottom border-2 pb-3 mb-4" style="border-color: #193B5A !important;">
  <div class="d-flex justify-content-between align-items-end">
    <div>
      <h1 class="h5 fw-semibold mb-1" style="color: #193B5A;">IT Helpdesk &amp; Ticket Resolution Report</h1>
      <div class="small text-muted">System Efficiency &amp; Technician Performance Summary</div>
    </div>
    <div class="small mono text-muted">Generated: <?= e(date('Y-m-d H:i')) ?></div>
  </div>
</div>

<div class="card-flat p-4 mb-4">
  <h3 class="h6 fw-semibold mb-3">Tickets by Category</h3>
  <?php foreach ($byCat as $c): $pct = round(((int) $c['total'] / $maxCat) * 100); ?>
    <div class="mb-3">
      <div class="d-flex justify-content-between small mb-1">
        <span class="fw-medium"><?= e($c['category']) ?></span>
        <span class="mono text-muted"><?= (int) $c['total'] ?> total · <?= (int) $c['resolved'] ?> resolved</span>
      </div>
      <div class="progress" style="height:8px;"><div class="progress-bar bg-primary" style="width:<?= $pct ?>%"></div></div>
    </div>
  <?php endforeach; ?>
</div>

<div class="card-flat overflow-hidden">
  <div class="px-4 py-3 border-bottom fw-semibold small">Technician Performance Summary</div>
  <div class="table-responsive">
    <table class="table align-middle mb-0 small">
      <thead><tr><th class="ps-3">Technician</th><th>Specialization</th><th class="text-end">Resolved</th><th class="text-end">Avg Time</th><th class="text-end pe-3">Rating</th></tr></thead>
      <tbody>
        <?php foreach ($techPerf as $t): ?>
          <tr>
            <td class="ps-3 fw-medium"><?= e($t['full_name']) ?></td>
            <td class="text-muted"><?= e($t['specialization']) ?></td>
            <td class="text-end mono text-success fw-medium"><?= (int) $t['resolved_cnt'] ?></td>
            <td class="text-end mono"><?= $t['avg_hrs'] ? number_format((float) $t['avg_hrs'], 1) . ' hrs' : '—' ?></td>
            <td class="text-end pe-3 mono"><?= $t['avg_rating'] ? number_format((float) $t['avg_rating'], 1) . ' / 5' : '—' ?></td>
          </tr>
        <?php endforeach; ?>
      </tbody>
    </table>
  </div>
</div>
<?php require_once __DIR__ . '/../includes/layout_end.php'; ?>
