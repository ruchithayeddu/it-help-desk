<?php
require_once __DIR__ . '/../includes/auth.php';
require_once __DIR__ . '/../includes/functions.php';
require_role(['admin']);

$pageTitle = 'Manager Dashboard';
$activeNav = 'dashboard';
require_once __DIR__ . '/../includes/layout_start.php';

$s = $pdo->query(
    "SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN status = 'Open' THEN 1 ELSE 0 END) AS open_cnt,
        SUM(CASE WHEN status IN ('Assigned', 'In Progress', 'Pending') THEN 1 ELSE 0 END) AS active_cnt,
        SUM(CASE WHEN status IN ('Resolved', 'Closed') THEN 1 ELSE 0 END) AS resolved_cnt,
        SUM(CASE WHEN status NOT IN ('Resolved', 'Closed') AND due_at < NOW() THEN 1 ELSE 0 END) AS overdue_cnt,
        AVG(CASE WHEN resolved_at IS NOT NULL THEN TIMESTAMPDIFF(MINUTE, created_at, resolved_at) / 60.0 END) AS avg_hrs
     FROM tickets"
)->fetch();

$techs = $pdo->query(
    "SELECT
        t.id, u.full_name, t.specialization, t.max_concurrent_tickets, t.availability_status,
        SUM(CASE WHEN tk.status IN ('Assigned', 'In Progress', 'Pending') THEN 1 ELSE 0 END) AS active_cnt,
        SUM(CASE WHEN tk.status IN ('Resolved', 'Closed') THEN 1 ELSE 0 END) AS resolved_cnt
     FROM technicians t
     JOIN users u ON u.id = t.user_id
     LEFT JOIN tickets tk ON tk.assigned_technician_id = t.id
     GROUP BY t.id
     ORDER BY u.full_name ASC"
)->fetchAll();

$depts = $pdo->query(
    "SELECT
        d.name, d.code, COUNT(tk.id) AS total_cnt,
        SUM(CASE WHEN tk.status = 'Open' THEN 1 ELSE 0 END) AS open_cnt,
        SUM(CASE WHEN tk.status IN ('Resolved', 'Closed') THEN 1 ELSE 0 END) AS resolved_cnt,
        SUM(CASE WHEN tk.id IS NOT NULL AND tk.status NOT IN ('Resolved', 'Closed') AND tk.due_at < NOW() THEN 1 ELSE 0 END) AS overdue_cnt
     FROM departments d
     LEFT JOIN tickets tk ON tk.department_id = d.id
     GROUP BY d.id
     ORDER BY total_cnt DESC, d.name ASC"
)->fetchAll();

$maxDept = max(1, ...array_map(fn($r) => (int) $r['total_cnt'], $depts ?: [['total_cnt' => 1]]));
?>

<div class="d-flex flex-wrap justify-content-between align-items-end gap-2 mb-4">
  <div>
    <h2 class="h5 fw-semibold mb-1">Service Desk Overview</h2>
    <p class="small text-muted mb-0">Live MySQL metrics across tickets, SLA deadlines, technicians, and departments.</p>
  </div>
  <a href="reports.php" class="btn btn-outline-primary btn-sm">View Reports &amp; Export</a>
</div>

<div class="row g-3 mb-4">
  <div class="col-6 col-md-4 col-xl-2"><div class="stat-card"><div class="stat-label">Total Tickets</div><div class="stat-value mt-1"><?= (int) $s['total'] ?></div></div></div>
  <div class="col-6 col-md-4 col-xl-2"><div class="stat-card"><div class="stat-label">Open</div><div class="stat-value tone-steel mt-1"><?= (int) $s['open_cnt'] ?></div></div></div>
  <div class="col-6 col-md-4 col-xl-2"><div class="stat-card"><div class="stat-label">In Progress</div><div class="stat-value tone-amber mt-1"><?= (int) $s['active_cnt'] ?></div></div></div>
  <div class="col-6 col-md-4 col-xl-2"><div class="stat-card"><div class="stat-label">Resolved</div><div class="stat-value tone-green mt-1"><?= (int) $s['resolved_cnt'] ?></div></div></div>
  <div class="col-6 col-md-4 col-xl-2"><div class="stat-card"><div class="stat-label">Overdue SLA</div><div class="stat-value <?= (int) $s['overdue_cnt'] > 0 ? 'tone-red' : '' ?> mt-1"><?= (int) $s['overdue_cnt'] ?></div></div></div>
  <div class="col-6 col-md-4 col-xl-2"><div class="stat-card"><div class="stat-label">Avg Resolution</div><div class="stat-value mt-1"><?= $s['avg_hrs'] ? number_format((float) $s['avg_hrs'], 1) . 'h' : '—' ?></div></div></div>
</div>

<div class="row g-4">
  <div class="col-xl-7">
    <div class="card-flat overflow-hidden">
      <div class="px-3 py-3 border-bottom fw-semibold small">Technician Workload</div>
      <div class="table-responsive">
        <table class="table align-middle mb-0 small">
          <thead>
            <tr><th class="ps-3">Technician</th><th class="text-end">Active</th><th class="text-end">Resolved</th><th style="width:160px;">Capacity</th></tr>
          </thead>
          <tbody>
            <?php foreach ($techs as $t):
              $active = (int) $t['active_cnt'];
              $max = max(1, (int) $t['max_concurrent_tickets']);
              $pct = min(100, round(($active / $max) * 100));
            ?>
              <tr>
                <td class="ps-3">
                  <div class="fw-medium"><?= e($t['full_name']) ?></div>
                  <div class="text-muted" style="font-size:12px;"><?= e($t['specialization']) ?> · <?= e($t['availability_status']) ?></div>
                </td>
                <td class="text-end mono"><?= $active ?></td>
                <td class="text-end mono text-success fw-medium"><?= (int) $t['resolved_cnt'] ?></td>
                <td class="pe-3">
                  <div class="d-flex align-items-center gap-2">
                    <div class="progress flex-grow-1" style="height:6px;"><div class="progress-bar" style="width:<?= $pct ?>%"></div></div>
                    <span class="mono text-muted" style="font-size:11px;"><?= $active ?>/<?= $max ?></span>
                  </div>
                </td>
              </tr>
            <?php endforeach; ?>
          </tbody>
        </table>
      </div>
    </div>
  </div>

  <div class="col-xl-5">
    <div class="card-flat overflow-hidden">
      <div class="px-3 py-3 border-bottom fw-semibold small">Department-Wise Summary</div>
      <div class="table-responsive">
        <table class="table align-middle mb-0 small">
          <thead>
            <tr><th class="ps-3">Department</th><th class="text-end">Total</th><th class="text-end">Resolved</th><th style="width:110px;">Share</th></tr>
          </thead>
          <tbody>
            <?php foreach ($depts as $d):
              $pct = round(((int) $d['total_cnt'] / $maxDept) * 100);
            ?>
              <tr>
                <td class="ps-3"><span class="fw-medium"><?= e($d['name']) ?></span> <span class="mono text-muted" style="font-size:11px;"><?= e($d['code']) ?></span></td>
                <td class="text-end mono fw-medium"><?= (int) $d['total_cnt'] ?></td>
                <td class="text-end mono text-success"><?= (int) $d['resolved_cnt'] ?></td>
                <td class="pe-3"><div class="progress" style="height:6px;"><div class="progress-bar bg-primary" style="width:<?= $pct ?>%"></div></div></td>
              </tr>
            <?php endforeach; ?>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</div>

<?php require_once __DIR__ . '/../includes/layout_end.php'; ?>
