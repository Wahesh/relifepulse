<?php
/**
 * ReliefPulse - Secure Admin & Coordinator Operations API (v2.4)
 * Handles Dynamic Coordinator Passcode Authentication, Verification, and Dispatch.
 */

require_once __DIR__ . '/config.php';

$pdo = getDBConnection();
if (!$pdo) {
    sendJsonResponse(false, [], 'Database connection not available.', 503);
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    sendJsonResponse(false, [], 'Method Not Allowed', 405);
}

$input = getJsonInput();
$action = cleanStr($input['action'] ?? 'update_status', 50);

// 1. Action: Check / Validate Coordinator Passcode from UI
if ($action === 'check_auth') {
    $submittedKey = trim((string)($input['admin_key'] ?? ($_SERVER['HTTP_X_ADMIN_KEY'] ?? '')));
    if (!empty($submittedKey) && hash_equals(ADMIN_SECRET_KEY, $submittedKey)) {
        sendJsonResponse(true, ['authenticated' => true], 'Coordinator authentication successful');
    } else {
        sendJsonResponse(false, ['authenticated' => false], 'Invalid coordinator passcode', 401);
    }
}

// For all other admin actions, verify need_id and admin authorization
$needId = (int)($input['need_id'] ?? 0);
if ($needId <= 0) {
    sendJsonResponse(false, [], 'Invalid need identifier.', 400);
}

// Verify coordinator / administrative authorization
if (!verifyAdminAccess($input)) {
    sendJsonResponse(false, [], 'Unauthorized administrative access. Coordinator authentication required.', 403);
}

try {
    // 2. Action: Admin Verify & Approve Need Request
    if ($action === 'verify_need' || $action === 'approve_need') {
        $verification = strtoupper(cleanStr($input['verification'] ?? 'OFFICIAL_VERIFIED', 30));
        $status = strtoupper(cleanStr($input['status'] ?? 'OPEN', 30));
        $assignedTeam = cleanStr($input['assigned_team'] ?? '', 150);
        $coordinatorName = cleanStr($input['coordinator_name'] ?? 'Relief Desk Officer', 120);
        $verificationNote = cleanStr($input['verification_note'] ?? 'Assessment verified and approved for response.', 2000);

        $validVerifs = ['UNVERIFIED', 'COMMUNITY_VERIFIED', 'OFFICIAL_VERIFIED'];
        if (!in_array($verification, $validVerifs, true)) $verification = 'OFFICIAL_VERIFIED';

        $updateSql = "UPDATE `needs` SET `verification` = :verif, `status` = :st, `assigned_team` = :team WHERE `id` = :id";
        $stmt = $pdo->prepare($updateSql);
        $stmt->execute([
            ':verif' => $verification,
            ':st'    => $status,
            ':team'  => !empty($assignedTeam) ? $assignedTeam : null,
            ':id'    => $needId
        ]);

        $logNote = "Assessment VERIFIED as [$verification] by $coordinatorName. " . $verificationNote;
        $fSql = "INSERT INTO `need_followups` (`need_id`, `status_recorded`, `assigned_team`, `action_note`, `updated_by`, `created_at`) 
                 VALUES (:nid, :st, :team, :note, :upby, NOW())";
        $fStmt = $pdo->prepare($fSql);
        $fStmt->execute([
            ':nid'  => $needId,
            ':st'   => $status,
            ':team' => !empty($assignedTeam) ? $assignedTeam : null,
            ':note' => $logNote,
            ':upby' => $coordinatorName
        ]);

        sendJsonResponse(true, [
            'need_id'      => $needId,
            'verification' => $verification,
            'status'       => $status
        ], 'Need request verified and approved successfully!');
    }

    // 3. Action: Schedule Dispatch
    if ($action === 'schedule_dispatch') {
        $assignedTeam = cleanStr($input['assigned_team'] ?? '', 150);
        $scheduledAt = cleanStr($input['dispatch_scheduled_at'] ?? '', 50);
        $eta = cleanStr($input['estimated_arrival_at'] ?? '', 50);
        $vehicle = cleanStr($input['dispatch_vehicle'] ?? '', 120);
        $driverContact = cleanStr($input['dispatch_driver_contact'] ?? '', 120);
        $notes = cleanStr($input['dispatch_notes'] ?? '', 2000);

        $updateSql = "UPDATE `needs` SET 
                        `status` = 'SCHEDULED',
                        `dispatch_status` = 'SCHEDULED',
                        `assigned_team` = :team,
                        `dispatch_scheduled_at` = :sched,
                        `estimated_arrival_at` = :eta,
                        `dispatch_vehicle` = :veh,
                        `dispatch_driver_contact` = :drv,
                        `dispatch_notes` = :notes
                      WHERE `id` = :id";
        $stmt = $pdo->prepare($updateSql);
        $stmt->execute([
            ':team'  => !empty($assignedTeam) ? $assignedTeam : 'Field Response Team',
            ':sched' => !empty($scheduledAt) ? $scheduledAt : gmdate('Y-m-d H:i:s'),
            ':eta'   => !empty($eta) ? $eta : null,
            ':veh'   => $vehicle,
            ':drv'   => $driverContact,
            ':notes' => $notes,
            ':id'    => $needId
        ]);

        $logNote = "Dispatch SCHEDULED for " . ($scheduledAt ?: 'planned time') . " via " . ($vehicle ?: 'Relief Vehicle') . ". ETA: " . ($eta ?: 'TBD');
        if (!empty($notes)) $logNote .= " | Notes: " . $notes;

        $fSql = "INSERT INTO `need_followups` (`need_id`, `status_recorded`, `assigned_team`, `action_note`, `updated_by`, `created_at`) 
                 VALUES (:nid, 'SCHEDULED', :team, :note, 'Dispatch Coordinator', NOW())";
        $fStmt = $pdo->prepare($fSql);
        $fStmt->execute([
            ':nid'  => $needId,
            ':team' => $assignedTeam,
            ':note' => $logNote
        ]);

        sendJsonResponse(true, ['need_id' => $needId, 'dispatch_status' => 'SCHEDULED'], 'Dispatch schedule recorded successfully!');
    }

    // 4. Action: Mark Dispatched & En Route
    if ($action === 'mark_dispatched') {
        $assignedTeam = cleanStr($input['assigned_team'] ?? '', 150);
        $eta = cleanStr($input['estimated_arrival_at'] ?? '', 50);
        $vehicle = cleanStr($input['dispatch_vehicle'] ?? '', 120);
        $driverContact = cleanStr($input['dispatch_driver_contact'] ?? '', 120);
        $notes = cleanStr($input['dispatch_notes'] ?? '', 2000);
        $photoUrl = cleanStr($input['dispatch_photo_url'] ?? '', 500);

        $updateSql = "UPDATE `needs` SET 
                        `status` = 'IN_PROGRESS',
                        `dispatch_status` = 'DISPATCHED_EN_ROUTE',
                        `dispatched_at` = NOW(),
                        `estimated_arrival_at` = :eta,
                        `dispatch_vehicle` = :veh,
                        `dispatch_driver_contact` = :drv,
                        `dispatch_notes` = :notes
                      WHERE `id` = :id";
        $stmt = $pdo->prepare($updateSql);
        $stmt->execute([
            ':eta'   => !empty($eta) ? $eta : null,
            ':veh'   => $vehicle,
            ':drv'   => $driverContact,
            ':notes' => $notes,
            ':id'    => $needId
        ]);

        if (!empty($photoUrl)) {
            $imgStmt = $pdo->prepare("INSERT INTO `need_images` (`need_id`, `image_url`, `caption`, `stage`, `uploaded_by`) VALUES (:nid, :url, :cap, 'DISPATCH', :by)");
            $imgStmt->execute([
                ':nid' => $needId,
                ':url' => $photoUrl,
                ':cap' => 'Dispatched Vehicle & Supplies Loaded',
                ':by'  => $assignedTeam ?: 'Dispatch Team'
            ]);
        }

        $logNote = "DISPATCHED & EN ROUTE! Vehicle: " . ($vehicle ?: 'Dispatched unit') . ($driverContact ? " (Contact: $driverContact)" : '') . ". ETA: " . ($eta ?: 'Underway');
        if (!empty($notes)) $logNote .= " | " . $notes;

        $fSql = "INSERT INTO `need_followups` (`need_id`, `status_recorded`, `assigned_team`, `action_note`, `updated_by`, `created_at`) 
                 VALUES (:nid, 'IN_PROGRESS', :team, :note, 'Dispatch Desk', NOW())";
        $fStmt = $pdo->prepare($fSql);
        $fStmt->execute([
            ':nid'  => $needId,
            ':team' => $assignedTeam,
            ':note' => $logNote
        ]);

        sendJsonResponse(true, ['need_id' => $needId, 'dispatch_status' => 'DISPATCHED_EN_ROUTE'], 'Dispatched status recorded!');
    }

    // 5. Action: General Status & Verification Update
    if ($action === 'update_status') {
        $status = strtoupper(cleanStr($input['status'] ?? 'OPEN', 30));
        $verification = strtoupper(cleanStr($input['verification'] ?? 'UNVERIFIED', 30));
        $assignedTeam = cleanStr($input['assigned_team'] ?? '', 150);
        $followupNote = cleanStr($input['followup_note'] ?? '', 2000);
        $updatedBy = cleanStr($input['updated_by'] ?? 'Relief Coordinator', 150);

        $validStatuses = ['OPEN', 'SCHEDULED', 'IN_PROGRESS', 'PARTIALLY_FULFILLED', 'FULFILLED'];
        if (!in_array($status, $validStatuses, true)) $status = 'OPEN';

        $validVerifs = ['UNVERIFIED', 'COMMUNITY_VERIFIED', 'OFFICIAL_VERIFIED'];
        if (!in_array($verification, $validVerifs, true)) $verification = 'UNVERIFIED';

        $updateSql = "UPDATE `needs` SET `status` = :status, `verification` = :verification, `assigned_team` = :team WHERE `id` = :id";
        $stmt = $pdo->prepare($updateSql);
        $stmt->execute([
            ':status'       => $status,
            ':verification' => $verification,
            ':team'         => !empty($assignedTeam) ? $assignedTeam : null,
            ':id'           => $needId
        ]);

        if (!empty($followupNote)) {
            $fSql = "INSERT INTO `need_followups` (`need_id`, `status_recorded`, `assigned_team`, `action_note`, `updated_by`, `created_at`) 
                     VALUES (:nid, :st, :team, :note, :upby, NOW())";
            $fStmt = $pdo->prepare($fSql);
            $fStmt->execute([
                ':nid'  => $needId,
                ':st'   => $status,
                ':team' => !empty($assignedTeam) ? $assignedTeam : null,
                ':note' => $followupNote,
                ':upby' => $updatedBy
            ]);
        }

        sendJsonResponse(true, [
            'need_id'      => $needId,
            'status'       => $status,
            'verification' => $verification,
            'assigned_team'=> $assignedTeam
        ], 'Need status and verification updated successfully');
    }

    // 6. Action: Attach Photo
    if ($action === 'add_image') {
        $imageUrl = cleanStr($input['image_url'] ?? '', 500);
        $caption = cleanStr($input['caption'] ?? 'Field photo', 255);
        $stage = strtoupper(cleanStr($input['stage'] ?? 'REPORTED', 30));
        $uploadedBy = cleanStr($input['uploaded_by'] ?? 'Volunteer', 120);

        if (empty($imageUrl)) {
            sendJsonResponse(false, [], 'Image URL is required', 400);
        }

        $validStages = ['REPORTED', 'DISPATCH', 'FULFILLMENT'];
        if (!in_array($stage, $validStages, true)) $stage = 'REPORTED';

        $imgStmt = $pdo->prepare("INSERT INTO `need_images` (`need_id`, `image_url`, `caption`, `stage`, `uploaded_by`) VALUES (:nid, :url, :cap, :stg, :by)");
        $imgStmt->execute([
            ':nid' => $needId,
            ':url' => $imageUrl,
            ':cap' => $caption,
            ':stg' => $stage,
            ':by'  => $uploadedBy
        ]);

        sendJsonResponse(true, ['image_id' => (int)$pdo->lastInsertId()], 'Photo attached successfully');
    }

    // 7. Action: Fulfill & Close Need
    if ($action === 'fulfill_and_close') {
        $fulfilledBy = cleanStr($input['fulfilled_by'] ?? 'Field Response Team', 150);
        $resourcesDelivered = cleanStr($input['fulfillment_resources'] ?? '', 2000);
        $remarks = cleanStr($input['fulfillment_remarks'] ?? '', 2000);
        $proofPhoto = cleanStr($input['fulfillment_proof_image'] ?? '', 500);

        if (empty($fulfilledBy) || empty($resourcesDelivered)) {
            sendJsonResponse(false, [], 'Please specify the delivering party and summary of delivered resources.', 400);
        }

        $closeSql = "UPDATE `needs` SET 
                        `status` = 'FULFILLED',
                        `dispatch_status` = 'DELIVERED',
                        `fulfilled_at` = NOW(),
                        `fulfilled_by` = :by,
                        `fulfillment_resources` = :res,
                        `fulfillment_remarks` = :rem,
                        `fulfillment_proof_image` = :proof
                     WHERE `id` = :id";
        $stmt = $pdo->prepare($closeSql);
        $stmt->execute([
            ':by'    => $fulfilledBy,
            ':res'   => $resourcesDelivered,
            ':rem'   => $remarks,
            ':proof' => !empty($proofPhoto) ? $proofPhoto : null,
            ':id'    => $needId
        ]);

        if (!empty($proofPhoto)) {
            $imgStmt = $pdo->prepare("INSERT INTO `need_images` (`need_id`, `image_url`, `caption`, `stage`, `uploaded_by`) VALUES (:nid, :url, :cap, 'FULFILLMENT', :by)");
            $imgStmt->execute([
                ':nid' => $needId,
                ':url' => $proofPhoto,
                ':cap' => 'Fulfillment & Handover Verification Proof',
                ':by'  => $fulfilledBy
            ]);
        }

        $closeNote = "Need FULFILLED & CLOSED by " . $fulfilledBy . ". Delivered: " . $resourcesDelivered;
        if (!empty($remarks)) {
            $closeNote .= " | Remarks: " . $remarks;
        }

        $fSql = "INSERT INTO `need_followups` (`need_id`, `status_recorded`, `assigned_team`, `action_note`, `updated_by`, `created_at`) 
                 VALUES (:nid, 'FULFILLED', :team, :note, :upby, NOW())";
        $fStmt = $pdo->prepare($fSql);
        $fStmt->execute([
            ':nid'  => $needId,
            ':team' => $fulfilledBy,
            ':note' => $closeNote,
            ':upby' => 'Relief Desk Admin'
        ]);

        sendJsonResponse(true, [
            'need_id' => $needId,
            'status'  => 'FULFILLED',
            'fulfilled_at' => gmdate('Y-m-d\TH:i:s\Z'),
            'fulfilled_by' => $fulfilledBy
        ], 'Need marked as Fulfilled & Closed successfully!');
    }

    sendJsonResponse(false, [], 'Invalid action requested.', 400);

} catch (Exception $e) {
    error_log("[ReliefPulse Admin Error] " . $e->getMessage());
    sendJsonResponse(false, [], 'Action execution failed.', 500);
}
