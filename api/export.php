<?php
/**
 * ReliefPulse - Data Export API
 * Exports all needs, items, comments, and followups as a clean JSON backup file.
 */

require_once __DIR__ . '/config.php';

$pdo = getDBConnection();
if (!$pdo) {
    sendJsonResponse(false, [], 'Database connection not available.', 503);
}

try {
    $needsStmt = $pdo->query("SELECT * FROM `needs` ORDER BY id ASC");
    $needs = $needsStmt->fetchAll();

    foreach ($needs as &$need) {
        $itemsStmt = $pdo->prepare("SELECT * FROM `need_items` WHERE need_id = :id ORDER BY id ASC");
        $itemsStmt->execute([':id' => $need['id']]);
        $need['items'] = $itemsStmt->fetchAll();

        $commentsStmt = $pdo->prepare("SELECT * FROM `need_comments` WHERE need_id = :id ORDER BY id ASC");
        $commentsStmt->execute([':id' => $need['id']]);
        $need['comments'] = $commentsStmt->fetchAll();

        $followupsStmt = $pdo->prepare("SELECT * FROM `need_followups` WHERE need_id = :id ORDER BY id ASC");
        $followupsStmt->execute([':id' => $need['id']]);
        $need['followups'] = $followupsStmt->fetchAll();
    }

    $exportPayload = [
        'system'     => 'ReliefPulse Crisis Need Assessment Platform',
        'version'    => '1.0.0',
        'exported_at'=> date('c'),
        'total_needs'=> count($needs),
        'needs'      => $needs
    ];

    header('Content-Disposition: attachment; filename="reliefpulse_needs_backup_' . date('Y-m-d_His') . '.json"');
    sendJsonResponse(true, $exportPayload, 'Data export ready');

} catch (Exception $e) {
    sendJsonResponse(false, ['error' => $e->getMessage()], 'Export failed: ' . $e->getMessage(), 500);
}
