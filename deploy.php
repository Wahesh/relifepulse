<?php
/**
 * ReliefPulse - 1-Click & Webhook Continuous Auto-Deployer for cPanel
 * 
 * Works seamlessly in TWO MODES:
 * 1. Webhook Mode: Automatically triggered by GitHub on push (POST request with secret)
 * 2. Browser UI Mode: Visual 1-Click deployment dashboard with real-time terminal output
 * 
 * Features:
 * - Smart Hybrid Engine: Uses 'git pull' if git is installed, or auto-falls back to GitHub Zip Stream
 * - Safe Sync: Automatically protects and preserves 'api/config.php' and 'uploads/' media files
 * - Zero Dependencies: Pure PHP (7.4 to 8.3+), no composer or command line required
 */

session_start();

// ==============================================================================
// ⚙️ CONFIGURATION - CUSTOMIZE YOUR SETTINGS BELOW
// ==============================================================================
define('DEPLOY_SECRET', 'reliefpulse_deploy_2026'); // Change to your desired secret token
define('GITHUB_REPO', 'Wahesh/relifepulse');        // GitHub user/repo
define('GIT_BRANCH', 'main');                       // Target branch
define('TARGET_DIR', __DIR__);                      // Target deployment directory (cPanel folder)
// ==============================================================================

// Helper: Determine if running as GitHub Webhook or Browser
$isWebhook = ($_SERVER['REQUEST_METHOD'] === 'POST') || (isset($_GET['action']) && $_GET['action'] === 'webhook');

// Check Secret Token authentication
function authenticate() {
    $providedSecret = '';

    // Check query parameter
    if (!empty($_GET['secret'])) {
        $providedSecret = $_GET['secret'];
    } elseif (!empty($_POST['secret'])) {
        $providedSecret = $_POST['secret'];
    } elseif (!empty($_SESSION['deploy_auth_secret'])) {
        $providedSecret = $_SESSION['deploy_auth_secret'];
    }

    // Check GitHub Webhook signature header (X-Hub-Signature-256)
    $hubSignature = $_SERVER['HTTP_X_HUB_SIGNATURE_256'] ?? '';
    if (!empty($hubSignature)) {
        $payload = file_get_contents('php://input');
        $expectedSignature = 'sha256=' . hash_hmac('sha256', $payload, DEPLOY_SECRET);
        if (hash_equals($expectedSignature, $hubSignature)) {
            return true;
        }
    }

    if (hash_equals(DEPLOY_SECRET, (string)$providedSecret)) {
        $_SESSION['deploy_auth_secret'] = DEPLOY_SECRET;
        return true;
    }

    return false;
}

// Log storage for visual execution
$deployLogs = [];
function addLog($message, $type = 'info') {
    global $deployLogs;
    $time = date('H:i:s');
    $deployLogs[] = [
        'time' => $time,
        'msg'  => $message,
        'type' => $type // 'info', 'success', 'warning', 'error'
    ];
}

// Check available PHP execution methods
function canExecuteShell() {
    if (!function_exists('exec') && !function_exists('shell_exec') && !function_exists('proc_open') && !function_exists('passthru')) {
        return false;
    }
    $disabled = explode(',', (string)ini_get('disable_functions'));
    $disabled = array_map('trim', $disabled);
    return !in_array('exec', $disabled) && !in_array('shell_exec', $disabled);
}

// Execute deployment logic
function runDeployment() {
    addLog("Initiating ReliefPulse automated synchronization...", 'info');
    addLog("Target Directory: " . TARGET_DIR, 'info');
    addLog("Repository: " . GITHUB_REPO . " (Branch: " . GIT_BRANCH . ")", 'info');

    $usedMethod = '';
    $success = false;

    // Method 1: Git CLI Execution (if .git folder exists and shell is available)
    if (is_dir(TARGET_DIR . '/.git') && canExecuteShell()) {
        addLog("Detected existing .git repository & active shell. Attempting Git CLI pull...", 'info');
        $output = [];
        $returnVar = 0;
        
        $cmd = "cd " . escapeshellarg(TARGET_DIR) . " && git fetch origin " . escapeshellarg(GIT_BRANCH) . " 2>&1 && git reset --hard origin/" . escapeshellarg(GIT_BRANCH) . " 2>&1";
        exec($cmd, $output, $returnVar);

        foreach ($output as $line) {
            addLog("  [git] " . $line, 'info');
        }

        if ($returnVar === 0) {
            $usedMethod = 'Git CLI (git reset --hard)';
            $success = true;
            addLog("Git synchronization succeeded!", 'success');
        } else {
            addLog("Git CLI returned code $returnVar. Falling back to Direct GitHub Zip Engine...", 'warning');
        }
    }

    // Method 2: Direct GitHub Zip Stream (Fail-safe for cPanel shared hosting without Git CLI)
    if (!$success) {
        addLog("Using Direct GitHub Archive Stream Engine...", 'info');
        $zipUrl = "https://codeload.github.com/" . GITHUB_REPO . "/zip/refs/heads/" . GIT_BRANCH;
        $tempZip = TARGET_DIR . '/deploy_temp_' . time() . '.zip';
        $tempExtractDir = TARGET_DIR . '/deploy_temp_extracted_' . time();

        // 1. Download zip from GitHub
        addLog("Downloading latest repository archive from GitHub...", 'info');
        
        $ch = curl_init($zipUrl);
        $fp = fopen($tempZip, 'wb');
        curl_setopt($ch, CURLOPT_FILE, $fp);
        curl_setopt($ch, CURLOPT_HEADER, 0);
        curl_setopt($ch, CURLOPT_FOLLOWLOCATION, true);
        curl_setopt($ch, CURLOPT_USERAGENT, 'ReliefPulse-cPanel-AutoDeployer');
        curl_setopt($ch, CURLOPT_TIMEOUT, 60);
        $exec = curl_exec($ch);
        $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        fclose($fp);

        if (!$exec || $httpCode !== 200 || !file_exists($tempZip) || filesize($tempZip) < 1000) {
            // Fallback to file_get_contents if curl fails
            addLog("cURL download issue (HTTP $httpCode). Trying stream context fallback...", 'warning');
            $opts = [
                'http' => [
                    'method' => 'GET',
                    'header' => "User-Agent: ReliefPulse-cPanel-AutoDeployer\r\n"
                ]
            ];
            $context = stream_context_create($opts);
            $zipData = @file_get_contents($zipUrl, false, $context);
            if ($zipData && strlen($zipData) > 1000) {
                file_put_contents($tempZip, $zipData);
            }
        }

        if (!file_exists($tempZip) || filesize($tempZip) < 1000) {
            addLog("CRITICAL: Failed to download GitHub archive. Check server internet access or GitHub repository visibility.", 'error');
            return false;
        }

        addLog("Archive downloaded successfully (" . round(filesize($tempZip) / 1024, 1) . " KB).", 'info');

        // 2. Extract Archive
        if (!class_exists('ZipArchive')) {
            addLog("CRITICAL: PHP ZipArchive extension is not enabled on this server.", 'error');
            @unlink($tempZip);
            return false;
        }

        $zip = new ZipArchive();
        if ($zip->open($tempZip) !== true) {
            addLog("CRITICAL: Unable to unzip deployment archive.", 'error');
            @unlink($tempZip);
            return false;
        }

        addLog("Extracting files to temporary staging area...", 'info');
        mkdir($tempExtractDir, 0755, true);
        $zip->extractTo($tempExtractDir);
        $zip->close();
        @unlink($tempZip);

        // Locate extracted root folder (e.g. relifepulse-main)
        $extractedItems = scandir($tempExtractDir);
        $innerDir = '';
        foreach ($extractedItems as $item) {
            if ($item !== '.' && $item !== '..' && is_dir($tempExtractDir . '/' . $item)) {
                $innerDir = $tempExtractDir . '/' . $item;
                break;
            }
        }

        if (!$innerDir) {
            $innerDir = $tempExtractDir;
        }

        // 3. Backup sensitive local configs and preserve uploads
        $configBackup = null;
        $configFile = TARGET_DIR . '/api/config.php';
        if (file_exists($configFile)) {
            $configBackup = file_get_contents($configFile);
            addLog("Preserved existing 'api/config.php' database credentials.", 'info');
        }

        // 4. Copy files recursively
        addLog("Synchronizing files into destination folder...", 'info');
        $fileCount = copyFilesRecursive($innerDir, TARGET_DIR);
        addLog("Synchronized $fileCount production files successfully.", 'success');

        // 5. Restore config.php if it was configured
        if ($configBackup !== null) {
            @file_put_contents($configFile, $configBackup);
            addLog("Restored production 'api/config.php'.", 'info');
        }

        // 6. Ensure uploads folder and .htaccess exist
        $uploadsDir = TARGET_DIR . '/uploads';
        if (!is_dir($uploadsDir)) {
            @mkdir($uploadsDir, 0755, true);
        }
        $htaccessPath = $uploadsDir . '/.htaccess';
        if (!file_exists($htaccessPath)) {
            @file_put_contents($htaccessPath, "# Prevent execution of any scripts in the uploads directory\n<FilesMatch \"(?i)\\.(php|phtml|php3|php4|php5|php7|php8|phps|pl|py|cgi|sh|asp|aspx|exe|bat|cmd)$\">\n    Order Deny,Allow\n    Deny from all\n</FilesMatch>\nOptions -Indexes -ExecCGI\n");
            addLog("Created security protection in uploads/.htaccess.", 'info');
        }

        // 7. Cleanup temp directory
        deleteDirectory($tempExtractDir);

        $usedMethod = 'GitHub Direct Zip Stream (Zero-Dependency Engine)';
        $success = true;
    }

    // Post-deployment metadata
    addLog("==================================================", 'info');
    addLog("✅ Deployment Complete via " . $usedMethod, 'success');
    addLog("Site is live and synchronized with branch '" . GIT_BRANCH . "' at " . date('Y-m-d H:i:s T'), 'success');

    return true;
}

// Recursive file copy (skips deploy.php, uploads content, and preserves existing secrets)
function copyFilesRecursive($src, $dst) {
    $count = 0;
    $dir = opendir($src);
    @mkdir($dst, 0755, true);

    while (false !== ($file = readdir($dir))) {
        if ($file === '.' || $file === '..') continue;

        $srcFile = $src . '/' . $file;
        $dstFile = $dst . '/' . $file;

        // Skip overwriting active deployment script
        if ($file === 'deploy.php' && file_exists($dstFile)) {
            continue;
        }

        // NEVER overwrite server's api/config.php database credentials
        if ($file === 'config.php' && file_exists($dstFile)) {
            continue;
        }

        // Do not wipe out uploaded user photos
        if ($file === 'uploads' && is_dir($dstFile)) {
            continue;
        }

        if (is_dir($srcFile)) {
            $count += copyFilesRecursive($srcFile, $dstFile);
        } else {
            if (copy($srcFile, $dstFile)) {
                $count++;
            }
        }
    }
    closedir($dir);
    return $count;
}

// Recursive directory delete
function deleteDirectory($dir) {
    if (!is_dir($dir)) return;
    $items = scandir($dir);
    foreach ($items as $item) {
        if ($item === '.' || $item === '..') continue;
        $path = $dir . '/' . $item;
        if (is_dir($path)) {
            deleteDirectory($path);
        } else {
            @unlink($path);
        }
    }
    @rmdir($dir);
}

// ==============================================================================
// 🚀 ROUTING & EXECUTION
// ==============================================================================

$isAuthenticated = authenticate();

// Handle Logout
if (isset($_GET['action']) && $_GET['action'] === 'logout') {
    unset($_SESSION['deploy_auth_secret']);
    header('Location: deploy.php');
    exit;
}

// Execute deployment if authenticated and triggered
$didDeploy = false;
$deployStatus = false;

if ($isAuthenticated && (isset($_POST['deploy_now']) || $isWebhook)) {
    $deployStatus = runDeployment();
    $didDeploy = true;

    // If Webhook, return pure JSON response
    if ($isWebhook) {
        header('Content-Type: application/json');
        echo json_encode([
            'status'  => $deployStatus ? 'success' : 'error',
            'branch'  => GIT_BRANCH,
            'repo'    => GITHUB_REPO,
            'time'    => date('Y-m-d H:i:s T'),
            'logs'    => $deployLogs
        ]);
        exit;
    }
}

// If Webhook called without valid auth
if ($isWebhook && !$isAuthenticated) {
    http_response_code(403);
    header('Content-Type: application/json');
    echo json_encode(['status' => 'error', 'message' => 'Unauthorized: Invalid secret token.']);
    exit;
}

// Current host info
$protocol = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? 'https' : 'http';
$host = $_SERVER['HTTP_HOST'] ?? 'your-domain.com';
$currentUrl = $protocol . '://' . $host . $_SERVER['SCRIPT_NAME'];
$webhookUrl = $currentUrl . '?secret=' . urlencode(DEPLOY_SECRET);
?>
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>ReliefPulse Auto-Deployer | cPanel Continuous Delivery</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg: #0B1120;
      --card-bg: #111827;
      --card-border: #1F2937;
      --primary: #3B82F6;
      --primary-hover: #2563EB;
      --success: #10B981;
      --warning: #F59E0B;
      --danger: #EF4444;
      --text: #F9FAFB;
      --text-muted: #9CA3AF;
      --code-bg: #030712;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: 'Plus Jakarta Sans', sans-serif;
      background-color: var(--bg);
      color: var(--text);
      min-height: 100vh;
      display: flex;
      flex-direction: column;
      align-items: center;
      padding: 2.5rem 1rem;
    }
    .container {
      width: 100%;
      max-width: 880px;
    }
    .header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 2rem;
      flex-wrap: wrap;
      gap: 1rem;
    }
    .logo-area {
      display: flex;
      align-items: center;
      gap: 0.85rem;
    }
    .logo-icon {
      width: 44px;
      height: 44px;
      background: linear-gradient(135deg, #2563EB, #1D4ED8);
      border-radius: 12px;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 1.5rem;
      box-shadow: 0 0 20px rgba(59, 130, 246, 0.4);
    }
    .brand-title {
      font-size: 1.35rem;
      font-weight: 800;
      letter-spacing: -0.02em;
    }
    .brand-title span { color: #60A5FA; }
    .badge {
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
      padding: 0.3rem 0.75rem;
      border-radius: 9999px;
      font-size: 0.75rem;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }
    .badge-live { background: rgba(16, 185, 129, 0.15); color: #34D399; border: 1px solid rgba(16, 185, 129, 0.3); }
    .badge-warn { background: rgba(245, 158, 11, 0.15); color: #FBBF24; border: 1px solid rgba(245, 158, 11, 0.3); }
    
    .card {
      background: var(--card-bg);
      border: 1px solid var(--card-border);
      border-radius: 16px;
      padding: 1.75rem;
      margin-bottom: 1.5rem;
      box-shadow: 0 10px 30px rgba(0, 0, 0, 0.4);
    }
    .card-title {
      font-size: 1.1rem;
      font-weight: 700;
      margin-bottom: 1rem;
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }
    .grid-2 {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
      gap: 1rem;
      margin-bottom: 1.25rem;
    }
    .stat-box {
      background: rgba(255, 255, 255, 0.02);
      border: 1px solid rgba(255, 255, 255, 0.06);
      border-radius: 10px;
      padding: 1rem;
    }
    .stat-label {
      font-size: 0.75rem;
      color: var(--text-muted);
      text-transform: uppercase;
      font-weight: 600;
      letter-spacing: 0.05em;
      margin-bottom: 0.25rem;
    }
    .stat-value {
      font-size: 0.95rem;
      font-weight: 700;
      color: var(--text);
      font-family: 'JetBrains Mono', monospace;
    }
    
    .btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 0.5rem;
      padding: 0.85rem 1.5rem;
      font-size: 0.95rem;
      font-weight: 700;
      border-radius: 10px;
      cursor: pointer;
      border: none;
      transition: all 0.2s ease;
      text-decoration: none;
      width: 100%;
    }
    .btn-primary {
      background: linear-gradient(135deg, #3B82F6, #1D4ED8);
      color: white;
      box-shadow: 0 4px 15px rgba(37, 99, 235, 0.35);
    }
    .btn-primary:hover {
      background: linear-gradient(135deg, #2563EB, #1E40AF);
      transform: translateY(-1px);
      box-shadow: 0 6px 20px rgba(37, 99, 235, 0.45);
    }
    .btn-secondary {
      background: #1F2937;
      color: var(--text);
      border: 1px solid #374151;
    }
    .btn-secondary:hover { background: #374151; }

    .input-group {
      display: flex;
      gap: 0.5rem;
      margin-bottom: 1rem;
    }
    input[type="password"], input[type="text"] {
      flex: 1;
      background: var(--code-bg);
      border: 1px solid var(--card-border);
      border-radius: 8px;
      padding: 0.75rem 1rem;
      color: var(--text);
      font-size: 0.9rem;
      font-family: 'JetBrains Mono', monospace;
      outline: none;
    }
    input[type="password"]:focus, input[type="text"]:focus {
      border-color: var(--primary);
    }

    .webhook-box {
      background: var(--code-bg);
      border: 1px solid rgba(255, 255, 255, 0.08);
      border-radius: 10px;
      padding: 1rem;
      position: relative;
      margin-top: 0.75rem;
    }
    .webhook-url {
      font-family: 'JetBrains Mono', monospace;
      font-size: 0.85rem;
      color: #93C5FD;
      word-break: break-all;
    }
    .copy-btn {
      position: absolute;
      right: 0.75rem;
      top: 0.75rem;
      background: #1E293B;
      color: var(--text);
      border: 1px solid #334155;
      padding: 0.35rem 0.7rem;
      font-size: 0.75rem;
      border-radius: 6px;
      cursor: pointer;
      font-weight: 600;
    }
    .copy-btn:hover { background: #334155; }

    .terminal {
      background: var(--code-bg);
      border: 1px solid rgba(255, 255, 255, 0.1);
      border-radius: 12px;
      padding: 1.25rem;
      font-family: 'JetBrains Mono', monospace;
      font-size: 0.85rem;
      max-height: 380px;
      overflow-y: auto;
      line-height: 1.6;
    }
    .term-line {
      display: flex;
      gap: 0.75rem;
      margin-bottom: 0.25rem;
    }
    .term-time { color: #6B7280; user-select: none; }
    .term-info { color: #E5E7EB; }
    .term-success { color: #34D399; font-weight: 600; }
    .term-warning { color: #FBBF24; }
    .term-error { color: #F87171; font-weight: 600; }

    .footer {
      text-align: center;
      font-size: 0.8rem;
      color: var(--text-muted);
      margin-top: 1rem;
    }
    .footer a { color: #60A5FA; text-decoration: none; }
  </style>
</head>
<body>

  <div class="container">
    
    <!-- Top Header -->
    <div class="header">
      <div class="logo-area">
        <div class="logo-icon">🚀</div>
        <div>
          <h1 class="brand-title">Relief<span>Pulse</span> Deployer</h1>
          <div style="font-size: 0.8rem; color: var(--text-muted);">Automated Continuous Delivery for cPanel</div>
        </div>
      </div>
      <div>
        <?php if ($isAuthenticated): ?>
          <span class="badge badge-live">● Authenticated</span>
          <a href="?action=logout" style="font-size: 0.8rem; color: var(--text-muted); margin-left: 0.5rem;">Logout</a>
        <?php else: ?>
          <span class="badge badge-warn">● Locked</span>
        <?php endif; ?>
      </div>
    </div>

    <!-- Main Controller Card -->
    <div class="card">
      <div class="card-title">
        <span>⚡</span> Repository & Server Status
      </div>

      <div class="grid-2">
        <div class="stat-box">
          <div class="stat-label">GitHub Repository</div>
          <div class="stat-value"><a href="https://github.com/<?= htmlspecialchars(GITHUB_REPO) ?>" target="_blank" style="color: #60A5FA; text-decoration: none;"><?= htmlspecialchars(GITHUB_REPO) ?></a></div>
        </div>
        <div class="stat-box">
          <div class="stat-label">Target Branch</div>
          <div class="stat-value"><code><?= htmlspecialchars(GIT_BRANCH) ?></code></div>
        </div>
        <div class="stat-box">
          <div class="stat-label">PHP Engine</div>
          <div class="stat-value">PHP <?= phpversion() ?> <?= class_exists('ZipArchive') ? '(Zip ✅)' : '(Zip ❌)' ?></div>
        </div>
        <div class="stat-box">
          <div class="stat-label">Execution Engine</div>
          <div class="stat-value"><?= canExecuteShell() && is_dir(TARGET_DIR . '/.git') ? 'Git CLI + Hybrid Zip' : 'Direct GitHub Zip Stream' ?></div>
        </div>
      </div>

      <?php if (!$isAuthenticated): ?>
        <!-- Secret Key Prompt -->
        <form method="POST" style="margin-top: 1rem;">
          <label style="display: block; font-size: 0.85rem; margin-bottom: 0.5rem; color: var(--text-muted);">
            Enter Secret Token to Unlock Deployment Controls:
          </label>
          <div class="input-group">
            <input type="password" name="secret" placeholder="Enter DEPLOY_SECRET token..." required autofocus>
            <button type="submit" class="btn btn-primary" style="width: auto; padding: 0.75rem 1.5rem;">Unlock</button>
          </div>
        </form>
      <?php else: ?>
        <!-- 1-Click Deploy Action -->
        <form method="POST" style="margin-top: 1rem;">
          <input type="hidden" name="deploy_now" value="1">
          <button type="submit" class="btn btn-primary">
            <span>📥</span> Sync & Clone Latest Code from GitHub Now
          </button>
        </form>
      <?php endif; ?>
    </div>

    <!-- Live Execution Terminal -->
    <?php if ($didDeploy || !empty($deployLogs)): ?>
      <div class="card">
        <div class="card-title">
          <span>📟</span> Live Deployment Console Log
        </div>
        <div class="terminal" id="terminalLog">
          <?php foreach ($deployLogs as $log): ?>
            <div class="term-line">
              <span class="term-time">[<?= $log['time'] ?>]</span>
              <span class="term-<?= $log['type'] ?>"><?= htmlspecialchars($log['msg']) ?></span>
            </div>
          <?php endforeach; ?>
        </div>
      </div>
    <?php endif; ?>

    <!-- GitHub Webhook Auto-Deploy Instructions -->
    <div class="card">
      <div class="card-title">
        <span>🔗</span> GitHub Automatic Webhook Setup (Auto-Deploy on Push)
      </div>
      <p style="font-size: 0.85rem; color: var(--text-muted); line-height: 1.5; margin-bottom: 0.75rem;">
        To make cPanel automatically pull your site whenever you push to GitHub:
      </p>
      <ol style="font-size: 0.85rem; color: var(--text-muted); margin-left: 1.25rem; line-height: 1.7; margin-bottom: 1rem;">
        <li>Go to your GitHub Repository: <a href="https://github.com/<?= htmlspecialchars(GITHUB_REPO) ?>/settings/hooks" target="_blank" style="color: #60A5FA;">Settings ➔ Webhooks ➔ Add webhook</a></li>
        <li>Paste the <strong>Payload URL</strong> below into GitHub:</li>
        <li>Set <strong>Content type</strong> to <code>application/json</code></li>
        <li>Select <strong>Just the push event</strong> and click <strong>Add webhook</strong></li>
      </ol>

      <div class="webhook-box">
        <div class="webhook-url" id="webhookUrlText"><?= htmlspecialchars($webhookUrl) ?></div>
        <button class="copy-btn" onclick="copyWebhook()">Copy URL</button>
      </div>
    </div>

    <div class="footer">
      <p>ReliefPulse Emergency Operations Portal • <a href="index.html">Go to Application Home</a></p>
    </div>

  </div>

  <script>
    function copyWebhook() {
      const text = document.getElementById('webhookUrlText').innerText;
      navigator.clipboard.writeText(text).then(() => {
        const btn = document.querySelector('.copy-btn');
        btn.innerText = 'Copied! ✅';
        setTimeout(() => { btn.innerText = 'Copy URL'; }, 2000);
      });
    }

    // Scroll terminal to bottom
    const term = document.getElementById('terminalLog');
    if (term) { term.scrollTop = term.scrollHeight; }
  </script>
</body>
</html>
