<?php
/**
 * ReliefPulse - Volunteer & Public Comments API
 * Secure input handling and parameterized insertion.
 */

require_once __DIR__ . '/config.php';

$pdo = getDBConnection();
if (!$pdo) {
    sendJsonResponse(false, [], 'Database connection not available.', 503);
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $input = getJsonInput();

    $needId = (int)($input['need_id'] ?? 0);
    $authorName = cleanStr($input['author_name'] ?? 'Volunteer', 150);
    $authorRole = cleanStr($input['author_role'] ?? 'Volunteer', 100);
    $commentText = cleanStr($input['comment_text'] ?? '', 2000);
    $imageUrl = cleanStr($input['image_url'] ?? '', 500);

    if ($needId <= 0 || empty($commentText)) {
        sendJsonResponse(false, [], 'Invalid need ID or empty comment text.', 400);
    }

    try {
        $stmt = $pdo->prepare("INSERT INTO `need_comments` (`need_id`, `author_name`, `author_role`, `comment_text`, `image_url`, `created_at`) 
                               VALUES (:nid, :name, :role, :msg, :img, NOW())");
        $stmt->execute([
            ':nid'  => $needId,
            ':name' => $authorName,
            ':role' => $authorRole,
            ':msg'  => $commentText,
            ':img'  => !empty($imageUrl) ? $imageUrl : null
        ]);

        $commentId = (int)$pdo->lastInsertId();

        sendJsonResponse(true, [
            'id'           => $commentId,
            'need_id'      => $needId,
            'author_name'  => $authorName,
            'author_role'  => $authorRole,
            'comment_text' => $commentText,
            'image_url'    => $imageUrl,
            'created_at'   => gmdate('Y-m-d\TH:i:s\Z')
        ], 'Update posted successfully');

    } catch (Exception $e) {
        error_log("[ReliefPulse Comment Error] " . $e->getMessage());
        sendJsonResponse(false, [], 'Failed to post update.', 500);
    }
}

sendJsonResponse(false, [], 'Method Not Allowed', 405);
