<?php
/**
 * ReliefPulse - Database Auto-Installer / Diagnostics
 * Access via: http://your-domain-or-localhost/api/setup.php
 */

require_once __DIR__ . '/config.php';

$pdo = getDBConnection();

if (!$pdo) {
    // Try to connect without database name to attempt creating it
    try {
        $dsnNoDb = "mysql:host=" . DB_HOST . ";port=" . DB_PORT . ";charset=" . DB_CHARSET;
        $tempPdo = new PDO($dsnNoDb, DB_USER, DB_PASS, [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION
        ]);
        $tempPdo->exec("CREATE DATABASE IF NOT EXISTS `" . DB_NAME . "` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;");
        $pdo = getDBConnection();
    } catch (PDOException $ex) {
        sendJsonResponse(false, [
            'db_host' => DB_HOST,
            'db_name' => DB_NAME,
            'db_user' => DB_USER,
            'error'   => $ex->getMessage(),
            'instructions' => 'Please create the database in cPanel MySQL Database Wizard and configure api/config.php.'
        ], 'Database connection failed. Please verify DB credentials in api/config.php.', 500);
    }
}

try {
    $sqlFile = dirname(__DIR__) . '/database.sql';
    if (!file_exists($sqlFile)) {
        throw new Exception("database.sql file not found at " . $sqlFile);
    }

    $sqlContent = file_get_contents($sqlFile);
    
    // Execute SQL script
    $pdo->exec($sqlContent);

    // Ensure uploads directory exists
    $uploadsDir = dirname(__DIR__) . '/uploads';
    if (!file_exists($uploadsDir)) {
        @mkdir($uploadsDir, 0777, true);
    }

    // Verify count of needs
    $stmt = $pdo->query("SELECT COUNT(*) as cnt FROM `needs`");
    $count = $stmt->fetchColumn();

    sendJsonResponse(true, [
        'database_name' => DB_NAME,
        'records_initialized' => (int)$count,
        'status' => 'Database tables and sample relief data are ready.'
    ], 'Setup completed successfully!');

} catch (Exception $e) {
    sendJsonResponse(false, ['error' => $e->getMessage()], 'Failed to run setup: ' . $e->getMessage(), 500);
}
