<?php
/**
 * ReliefPulse - Aggregate Stats API
 * Provides live counts of total needs, critical urgency, in-progress, fulfilled, and affected individuals.
 */

require_once __DIR__ . '/config.php';

$pdo = getDBConnection();
if (!$pdo) {
    sendJsonResponse(false, [], 'Database connection not available.', 503);
}

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    try {
        $stats = [
            'total_needs'       => 0,
            'critical_needs'    => 0,
            'in_progress_needs' => 0,
            'fulfilled_needs'   => 0,
            'people_impacted'   => 0,
            'by_category'       => [],
            'by_urgency'        => [],
            'mapbox_token'      => defined('MapBoxKey') ? MapBoxKey : (defined('MAPBOX_ACCESS_TOKEN') ? MAPBOX_ACCESS_TOKEN : (defined('MAPBOX_TOKEN') ? MAPBOX_TOKEN : (getenv('MAPBOX_ACCESS_TOKEN') ?: (getenv('MapBoxKey') ?: ''))))
        ];

        // Overall counts
        $stmt = $pdo->query("SELECT 
            COUNT(*) as total,
            SUM(CASE WHEN urgency = 'CRITICAL' AND status != 'FULFILLED' THEN 1 ELSE 0 END) as critical_cnt,
            SUM(CASE WHEN status IN ('IN_PROGRESS', 'SCHEDULED', 'PARTIALLY_FULFILLED') OR dispatch_status IN ('SCHEDULED', 'DISPATCHED_EN_ROUTE') THEN 1 ELSE 0 END) as progress_cnt,
            SUM(CASE WHEN status = 'FULFILLED' THEN 1 ELSE 0 END) as fulfilled_cnt,
            SUM(people_count) as total_people
        FROM `needs`");
        
        $row = $stmt->fetch();
        if ($row) {
            $stats['total_needs']       = (int)($row['total'] ?? 0);
            $stats['critical_needs']    = (int)($row['critical_cnt'] ?? 0);
            $stats['in_progress_needs'] = (int)($row['progress_cnt'] ?? 0);
            $stats['fulfilled_needs']   = (int)($row['fulfilled_cnt'] ?? 0);
            $stats['people_impacted']   = (int)($row['total_people'] ?? 0);
        }

        // Breakdown by Category
        $catStmt = $pdo->query("SELECT category, COUNT(*) as cnt FROM `needs` GROUP BY category");
        $stats['by_category'] = $catStmt->fetchAll(PDO::FETCH_KEY_PAIR);

        // Breakdown by Urgency
        $urgStmt = $pdo->query("SELECT urgency, COUNT(*) as cnt FROM `needs` GROUP BY urgency");
        $stats['by_urgency'] = $urgStmt->fetchAll(PDO::FETCH_KEY_PAIR);

        sendJsonResponse(true, $stats, 'Stats loaded');

    } catch (Exception $e) {
        sendJsonResponse(false, ['error' => $e->getMessage()], 'Failed to load stats', 500);
    }
}

sendJsonResponse(false, [], 'Method Not Allowed', 405);
