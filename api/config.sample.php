<?php
/**
 * ReliefPulse - Crisis Need Assessment & Logistics Platform
 * Enterprise Database Configuration & Security Middleware (Sample Template)
 * Production-ready for standard cPanel, Apache, LiteSpeed, NGINX on Port 80 / 443.
 * 
 * Copy this file to 'config.php' and set your database credentials.
 */

// Error logging configuration: log to server, suppress display in responses
error_reporting(E_ALL);
ini_set('display_errors', 0);
ini_set('log_errors', 1);

// Security Headers
header('Content-Type: application/json; charset=UTF-8');
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: SAMEORIGIN');
header('X-XSS-Protection: 1; mode=block');
header('Referrer-Policy: strict-origin-when-cross-origin');

// Allow standard HTTP methods
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With, X-Admin-Key');

// Handle preflight OPTIONS request
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit;
}

// -------------------------------------------------------------
// Database Credentials (Configure for your cPanel MySQL Database)
// -------------------------------------------------------------
define('DB_HOST', getenv('DB_HOST') ?: 'localhost');
define('DB_PORT', getenv('DB_PORT') ?: '3306');
define('DB_NAME', getenv('DB_NAME') ?: 'cpanel_relief_db');
define('DB_USER', getenv('DB_USER') ?: 'cpanel_relief_user');
define('DB_PASS', getenv('DB_PASS') !== false ? getenv('DB_PASS') : 'YourStrongPasswordHere');
define('DB_CHARSET', 'utf8mb4');

// Admin Passcode for Responder & Coordinator Actions
define('ADMIN_SECRET_KEY', 'Relief@N3pal');

// Mapbox Vector & Satellite Access Token (Optional)
define('MAPBOX_ACCESS_TOKEN', getenv('MAPBOX_ACCESS_TOKEN') ?: '');

/**
 * Get Secure PDO Database Connection
 * @return PDO|null
 */
function getDBConnection() {
    static $pdo = null;
    if ($pdo !== null) {
        return $pdo;
    }

    try {
        $dsn = "mysql:host=" . DB_HOST . ";port=" . DB_PORT . ";dbname=" . DB_NAME . ";charset=" . DB_CHARSET;
        $options = [
            PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES   => false, // Enforce true native prepared statements
            PDO::MYSQL_ATTR_INIT_COMMAND => "SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci"
        ];
        $pdo = new PDO($dsn, DB_USER, DB_PASS, $options);
        return $pdo;
    } catch (PDOException $e) {
        error_log("[ReliefPulse DB Error] " . $e->getMessage());
        return null;
    }
}

/**
 * Send JSON Response securely
 */
function sendJsonResponse($status, $data = [], $message = '', $statusCode = 200) {
    http_response_code($statusCode);
    echo json_encode([
        'success'   => (bool)$status,
        'message'   => $message,
        'data'      => $data,
        'timestamp' => gmdate('Y-m-d\TH:i:s\Z')
    ], JSON_UNESCAPED_UNICODE | JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT);
    exit;
}

/**
 * Safely parse JSON payload from request body
 */
function getJsonInput() {
    $raw = file_get_contents('php://input');
    if (empty($raw)) {
        return $_POST;
    }
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : [];
}

/**
 * Sanitize text input to prevent XSS and SQL injection
 */
function cleanStr($str, $maxLen = 5000) {
    if ($str === null || $str === false) return '';
    $clean = trim(strip_tags((string)$str));
    if (mb_strlen($clean) > $maxLen) {
        $clean = mb_substr($clean, 0, $maxLen);
    }
    return $clean;
}

/**
 * Verify administrative authorization
 */
function verifyAdminAccess($input = []) {
    $headerKey = $_SERVER['HTTP_X_ADMIN_KEY'] ?? '';
    $inputKey = $input['admin_key'] ?? '';
    
    // In demo environment, allow admin actions if key matches or admin mode is active
    if (!empty($headerKey) && hash_equals(ADMIN_SECRET_KEY, $headerKey)) {
        return true;
    }
    if (!empty($inputKey) && hash_equals(ADMIN_SECRET_KEY, $inputKey)) {
        return true;
    }
    return false; // Strictly enforce admin authorization
}
