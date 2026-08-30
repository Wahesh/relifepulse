<?php
/**
 * ReliefPulse - Database Reset & Re-seed Utility
 * Resets database tables and reloads either sample seed data or clean empty tables.
 * Access via: http://your-domain/api/reset.php?mode=seed OR mode=empty
 */

require_once __DIR__ . '/config.php';

$pdo = getDBConnection();
if (!$pdo) {
    sendJsonResponse(false, [], 'Database connection not available.', 503);
}

$mode = isset($_GET['mode']) ? strtolower(trim($_GET['mode'])) : 'seed';
$adminKey = $_GET['key'] ?? ($_SERVER['HTTP_X_ADMIN_KEY'] ?? '');

// In production, you can enforce key check:
if (!empty($adminKey) && !hash_equals(ADMIN_SECRET_KEY, $adminKey)) {
    sendJsonResponse(false, [], 'Invalid authorization key for reset.', 403);
}

try {
    $pdo->exec("SET FOREIGN_KEY_CHECKS = 0;");
    $pdo->exec("TRUNCATE TABLE `need_followups`;");
    $pdo->exec("TRUNCATE TABLE `need_comments`;");
    $pdo->exec("TRUNCATE TABLE `need_images`;");
    $pdo->exec("TRUNCATE TABLE `need_items`;");
    $pdo->exec("TRUNCATE TABLE `needs`;");
    $pdo->exec("SET FOREIGN_KEY_CHECKS = 1;");

    if ($mode === 'empty') {
        sendJsonResponse(true, [
            'mode' => 'empty',
            'status' => 'All tables truncated. Database is completely clean and ready for real-world relief operations.'
        ], 'Database reset to clean empty state successfully.');
    }

    // Otherwise re-seed with standard database.sql
    $sqlFile = dirname(__DIR__) . '/database.sql';
    if (!file_exists($sqlFile)) {
        throw new Exception("database.sql file not found at " . $sqlFile);
    }

    $sqlContent = file_get_contents($sqlFile);
    $pdo->exec($sqlContent);

    $stmt = $pdo->query("SELECT COUNT(*) FROM `needs`");
    $count = $stmt->fetchColumn();

    sendJsonResponse(true, [
        'mode' => 'seed',
        'records_reloaded' => (int)$count,
        'status' => 'Database successfully reset and re-seeded with official sample relief dataset.'
    ], 'Database reset and sample dataset re-seeded successfully!');

} catch (Exception $e) {
    sendJsonResponse(false, ['error' => $e->getMessage()], 'Failed to reset database: ' . $e->getMessage(), 500);
}
