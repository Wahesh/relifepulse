<?php
/**
 * ReliefPulse - Web-based Installation & Configuration Wizard
 * Production-ready for cPanel, standard LAMP, and XAMPP environments.
 */

error_reporting(E_ALL);
ini_set('display_errors', 1);

$step = isset($_GET['step']) ? (int)$_GET['step'] : 1;
$error = '';
$success = '';

// Check PHP requirements
$phpVersionOk = version_compare(PHP_VERSION, '7.4.0', '>=');
$pdoOk = extension_loaded('pdo') && extension_loaded('pdo_mysql');
$uploadsWritable = is_writable(__DIR__ . '/uploads') || @mkdir(__DIR__ . '/uploads', 0755, true);

if ($_SERVER['REQUEST_METHOD'] === 'POST' && isset($_POST['install_db'])) {
    $dbHost = trim($_POST['db_host'] ?? 'localhost');
    $dbPort = trim($_POST['db_port'] ?? '3306');
    $dbName = trim($_POST['db_name'] ?? '');
    $dbUser = trim($_POST['db_user'] ?? '');
    $dbPass = $_POST['db_pass'] ?? '';

    if (empty($dbName) || empty($dbUser)) {
        $error = 'Please enter both Database Name and Database User.';
    } else {
        try {
            // Test connection
            $dsn = "mysql:host={$dbHost};port={$dbPort};dbname={$dbName};charset=utf8mb4";
            $pdo = new PDO($dsn, $dbUser, $dbPass, [
                PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC
            ]);

            // Execute database.sql
            $sqlPath = __DIR__ . '/database.sql';
            if (file_exists($sqlPath)) {
                $sql = file_get_contents($sqlPath);
                $pdo->exec($sql);
            }

            // Update api/config.php
            $configPath = __DIR__ . '/api/config.php';
            if (file_exists($configPath)) {
                $configContent = file_get_contents($configPath);
                
                $configContent = preg_replace("/define\('DB_HOST',.*?\);/", "define('DB_HOST', '{$dbHost}');", $configContent);
                $configContent = preg_replace("/define\('DB_PORT',.*?\);/", "define('DB_PORT', '{$dbPort}');", $configContent);
                $configContent = preg_replace("/define\('DB_NAME',.*?\);/", "define('DB_NAME', '{$dbName}');", $configContent);
                $configContent = preg_replace("/define\('DB_USER',.*?\);/", "define('DB_USER', '{$dbUser}');", $configContent);
                $configContent = preg_replace("/define\('DB_PASS',.*?\);/", "define('DB_PASS', " . var_export($dbPass, true) . ");", $configContent);

                file_put_contents($configPath, $configContent);
            }

            $step = 2;
            $success = 'Database tables and sample relief records initialized successfully!';

        } catch (PDOException $e) {
            $error = 'Database Connection Failed: ' . $e->getMessage() . '. Please verify database name, user, and password created in cPanel MySQL Wizard.';
        }
    }
}
?>
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>ReliefPulse | cPanel Installation Wizard</title>
  <link href="https://fonts.googleapis.com/css2?family=Outfit:wght@500;600;700;800&family=Inter:wght@400;500;600&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg: #090d16;
      --card-bg: #131b2e;
      --border: #243452;
      --text: #f8fafc;
      --text-muted: #94a3b8;
      --brand: #0284c7;
      --brand-hover: #0369a1;
      --success: #10b981;
      --danger: #ef4444;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: 'Inter', sans-serif;
      background: var(--bg);
      color: var(--text);
      display: flex;
      align-items: center;
      justify-content: center;
      min-height: 100vh;
      padding: 1.5rem;
    }
    .wizard-card {
      background: var(--card-bg);
      border: 1px solid var(--border);
      border-radius: 12px;
      width: 100%;
      max-width: 580px;
      padding: 2rem;
      box-shadow: 0 10px 30px rgba(0, 0, 0, 0.5);
    }
    .brand-title {
      font-family: 'Outfit', sans-serif;
      font-size: 1.5rem;
      font-weight: 700;
      color: #38bdf8;
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .brand-sub {
      font-size: 0.85rem;
      color: var(--text-muted);
      margin-top: 4px;
      margin-bottom: 1.5rem;
    }
    .check-grid {
      display: flex;
      flex-direction: column;
      gap: 8px;
      background: rgba(15, 23, 42, 0.6);
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 1rem;
      margin-bottom: 1.5rem;
      font-size: 0.85rem;
    }
    .check-item {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    .status-badge {
      font-size: 0.75rem;
      font-weight: 700;
      padding: 2px 8px;
      border-radius: 9999px;
    }
    .badge-ok { background: rgba(16, 185, 129, 0.15); color: var(--success); }
    .badge-err { background: rgba(239, 68, 68, 0.15); color: var(--danger); }
    .form-group {
      display: flex;
      flex-direction: column;
      gap: 5px;
      margin-bottom: 1rem;
    }
    label { font-size: 0.8rem; font-weight: 600; color: var(--text-muted); }
    input {
      background: #0b1120;
      border: 1px solid var(--border);
      border-radius: 6px;
      padding: 0.65rem 0.85rem;
      color: #fff;
      font-size: 0.9rem;
    }
    input:focus { outline: none; border-color: var(--brand); }
    .form-row { display: grid; grid-template-columns: 2fr 1fr; gap: 10px; }
    .btn {
      background: linear-gradient(135deg, #0284c7, #0ea5e9);
      color: #fff;
      border: none;
      padding: 0.75rem 1.25rem;
      border-radius: 6px;
      font-weight: 600;
      font-size: 0.9rem;
      cursor: pointer;
      width: 100%;
      margin-top: 0.5rem;
      transition: all 0.2s ease;
    }
    .btn:hover { background: linear-gradient(135deg, #0369a1, #0284c7); }
    .btn-success { background: linear-gradient(135deg, #059669, #10b981); }
    .alert-error {
      background: rgba(239, 68, 68, 0.15);
      border: 1px solid rgba(239, 68, 68, 0.3);
      color: #fca5a5;
      padding: 0.75rem;
      border-radius: 6px;
      font-size: 0.85rem;
      margin-bottom: 1rem;
    }
    .alert-success {
      background: rgba(16, 185, 129, 0.15);
      border: 1px solid rgba(16, 185, 129, 0.3);
      color: #6ee7b7;
      padding: 0.75rem;
      border-radius: 6px;
      font-size: 0.85rem;
      margin-bottom: 1.25rem;
    }
  </style>
</head>
<body>
  <div class="wizard-card">
    <div class="brand-title">🛡️ ReliefPulse</div>
    <div class="brand-sub">cPanel Installation & Database Auto-Configuration</div>

    <?php if (!empty($error)): ?>
      <div class="alert-error">⚠️ <?= htmlspecialchars($error) ?></div>
    <?php endif; ?>

    <?php if ($step === 1): ?>
      <!-- System Pre-Check -->
      <div class="check-grid">
        <div class="check-item">
          <span>PHP Version (&gt;= 7.4)</span>
          <span class="status-badge <?= $phpVersionOk ? 'badge-ok' : 'badge-err' ?>"><?= PHP_VERSION ?> (<?= $phpVersionOk ? 'OK' : 'Upgrade Required' ?>)</span>
        </div>
        <div class="check-item">
          <span>PDO & PDO_MySQL Extensions</span>
          <span class="status-badge <?= $pdoOk ? 'badge-ok' : 'badge-err' ?>"><?= $pdoOk ? 'Enabled (OK)' : 'Missing' ?></span>
        </div>
        <div class="check-item">
          <span>Uploads Directory Write Permission</span>
          <span class="status-badge <?= $uploadsWritable ? 'badge-ok' : 'badge-err' ?>"><?= $uploadsWritable ? 'Writable (OK)' : 'Check Permissions' ?></span>
        </div>
      </div>

      <form method="POST" action="install.php">
        <div class="form-row">
          <div class="form-group">
            <label>MySQL Host</label>
            <input type="text" name="db_host" value="localhost" required />
          </div>
          <div class="form-group">
            <label>Port</label>
            <input type="text" name="db_port" value="3306" required />
          </div>
        </div>

        <div class="form-group">
          <label>Database Name (from cPanel MySQL Wizard)</label>
          <input type="text" name="db_name" placeholder="e.g. cpaneluser_relief_db" required />
        </div>

        <div class="form-group">
          <label>Database User</label>
          <input type="text" name="db_user" placeholder="e.g. cpaneluser_dbuser" required />
        </div>

        <div class="form-group">
          <label>Database Password</label>
          <input type="password" name="db_pass" placeholder="MySQL Password" />
        </div>

        <button type="submit" name="install_db" class="btn">🚀 Test Connection & Install Database</button>
      </form>

    <?php elseif ($step === 2): ?>
      <div class="alert-success">
        ✓ <strong>Setup Complete!</strong> Database tables, indexes, and initial relief registries are initialized.
      </div>
      <p style="font-size: 0.85rem; color: var(--text-muted); line-height: 1.5; margin-bottom: 1.5rem;">
        For security, you may now delete <code style="color: #38bdf8;">install.php</code> from your cPanel File Manager.
      </p>
      <a href="index.html" class="btn btn-success" style="text-align: center; text-decoration: none; display: block;">
        Launch ReliefPulse Portal →
      </a>
    <?php endif; ?>
  </div>
</body>
</html>
