<?php
/**
 * ReliefPulse - Needs & Logistics REST API (v2.2)
 * Includes Captcha Validation and Admin-Only Verification Pipeline.
 */

require_once __DIR__ . '/config.php';

$pdo = getDBConnection();
if (!$pdo) {
    sendJsonResponse(false, [], 'Database connection not available. Verify credentials in api/config.php.', 503);
}

$method = $_SERVER['REQUEST_METHOD'];

// -------------------------------------------------------------
// GET: Fetch all needs (with search, dispatch filters) or Single Need
// -------------------------------------------------------------
if ($method === 'GET') {
    // 1. Single Need Detail by ID or Reference Code
    if (isset($_GET['id']) || isset($_GET['code'])) {
        $needId = isset($_GET['id']) ? (int)$_GET['id'] : 0;
        $needCode = isset($_GET['code']) ? cleanStr($_GET['code'], 32) : '';

        if ($needId > 0) {
            $stmt = $pdo->prepare("SELECT * FROM `needs` WHERE `id` = :id LIMIT 1");
            $stmt->execute([':id' => $needId]);
        } else {
            $stmt = $pdo->prepare("SELECT * FROM `needs` WHERE `reference_code` = :code LIMIT 1");
            $stmt->execute([':code' => $needCode]);
        }

        $need = $stmt->fetch();
        if (!$need) {
            sendJsonResponse(false, [], 'Need record not found', 404);
        }

        // Fetch items
        $itemsStmt = $pdo->prepare("SELECT * FROM `need_items` WHERE `need_id` = :nid ORDER BY `id` ASC");
        $itemsStmt->execute([':nid' => $need['id']]);
        $need['items'] = $itemsStmt->fetchAll();

        // Fetch photo attachments
        $imgStmt = $pdo->prepare("SELECT * FROM `need_images` WHERE `need_id` = :nid ORDER BY `created_at` ASC");
        $imgStmt->execute([':nid' => $need['id']]);
        $need['images'] = $imgStmt->fetchAll();

        // Fetch comments
        $commentsStmt = $pdo->prepare("SELECT * FROM `need_comments` WHERE `need_id` = :nid ORDER BY `created_at` DESC");
        $commentsStmt->execute([':nid' => $need['id']]);
        $need['comments'] = $commentsStmt->fetchAll();

        // Fetch followups
        $followupsStmt = $pdo->prepare("SELECT * FROM `need_followups` WHERE `need_id` = :nid ORDER BY `created_at` DESC");
        $followupsStmt->execute([':nid' => $need['id']]);
        $need['followups'] = $followupsStmt->fetchAll();

        sendJsonResponse(true, $need, 'Need details retrieved successfully');
    }

    // 2. Filtered List of Needs
    $query = "SELECT n.*, 
                     (SELECT COUNT(*) FROM `need_comments` c WHERE c.need_id = n.id) AS comments_count,
                     (SELECT COUNT(*) FROM `need_items` i WHERE i.need_id = n.id) AS items_count,
                     (SELECT COUNT(*) FROM `need_images` m WHERE m.need_id = n.id) AS images_count
              FROM `needs` n WHERE 1=1";
    $params = [];

    // Filter by Category
    $validCategories = ['lights', 'food', 'rescue', 'shelter', 'items', 'sanitation', 'other'];
    if (!empty($_GET['category']) && in_array(strtolower($_GET['category']), $validCategories, true)) {
        $query .= " AND n.category = :category";
        $params[':category'] = strtolower($_GET['category']);
    }

    // Filter by Urgency
    $validUrgencies = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];
    if (!empty($_GET['urgency']) && in_array(strtoupper($_GET['urgency']), $validUrgencies, true)) {
        $query .= " AND n.urgency = :urgency";
        $params[':urgency'] = strtoupper($_GET['urgency']);
    }

    // Filter by Status / Dispatch
    if (!empty($_GET['status']) && strtoupper($_GET['status']) !== 'ALL') {
        $statusVal = strtoupper(cleanStr($_GET['status'], 30));
        if ($statusVal === 'DISPATCHED') {
            $query .= " AND n.dispatch_status IN ('SCHEDULED', 'DISPATCHED_EN_ROUTE')";
        } elseif ($statusVal === 'SCHEDULED') {
            $query .= " AND (n.status = 'SCHEDULED' OR n.dispatch_status = 'SCHEDULED')";
        } elseif (in_array($statusVal, ['OPEN', 'IN_PROGRESS', 'PARTIALLY_FULFILLED', 'FULFILLED'], true)) {
            $query .= " AND n.status = :status";
            $params[':status'] = $statusVal;
        }
    }

    // Filter by Verification (Admin Filter)
    if (!empty($_GET['verification']) && strtoupper($_GET['verification']) !== 'ALL') {
        $verifVal = strtoupper(cleanStr($_GET['verification'], 30));
        $validVerifs = ['UNVERIFIED', 'COMMUNITY_VERIFIED', 'OFFICIAL_VERIFIED'];
        if (in_array($verifVal, $validVerifs, true)) {
            $query .= " AND n.verification = :verif";
            $params[':verif'] = $verifVal;
        }
    }

    // Search query with strict parametrization
    if (!empty($_GET['q'])) {
        $searchTerm = '%' . cleanStr($_GET['q'], 100) . '%';
        $query .= " AND (
            n.title LIKE :q1 
            OR n.description LIKE :q2 
            OR n.location_address LIKE :q3 
            OR n.contact_name LIKE :q4
            OR n.assigned_team LIKE :q5
            OR n.dispatch_vehicle LIKE :q6
            OR EXISTS (SELECT 1 FROM need_items item WHERE item.need_id = n.id AND item.item_name LIKE :q7)
        )";
        $params[':q1'] = $searchTerm;
        $params[':q2'] = $searchTerm;
        $params[':q3'] = $searchTerm;
        $params[':q4'] = $searchTerm;
        $params[':q5'] = $searchTerm;
        $params[':q6'] = $searchTerm;
        $params[':q7'] = $searchTerm;
    }

    // Sort order
    $sortBy = isset($_GET['sort']) ? cleanStr($_GET['sort'], 20) : 'urgency';
    switch ($sortBy) {
        case 'newest':
            $query .= " ORDER BY n.created_at DESC";
            break;
        case 'oldest':
            $query .= " ORDER BY n.created_at ASC";
            break;
        case 'people':
            $query .= " ORDER BY n.people_count DESC, n.created_at DESC";
            break;
        case 'dispatch':
            $query .= " ORDER BY 
                CASE n.dispatch_status
                    WHEN 'DISPATCHED_EN_ROUTE' THEN 1
                    WHEN 'SCHEDULED' THEN 2
                    WHEN 'ARRIVED' THEN 3
                    ELSE 4
                END ASC, n.estimated_arrival_at ASC";
            break;
        case 'urgency':
        default:
            $query .= " ORDER BY 
                CASE n.urgency 
                    WHEN 'CRITICAL' THEN 1 
                    WHEN 'HIGH' THEN 2 
                    WHEN 'MEDIUM' THEN 3 
                    WHEN 'LOW' THEN 4 
                    ELSE 5 
                END ASC, 
                CASE n.status
                    WHEN 'OPEN' THEN 1
                    WHEN 'SCHEDULED' THEN 2
                    WHEN 'IN_PROGRESS' THEN 3
                    WHEN 'PARTIALLY_FULFILLED' THEN 4
                    WHEN 'FULFILLED' THEN 5
                END ASC,
                n.created_at DESC";
            break;
    }

    $stmt = $pdo->prepare($query);
    $stmt->execute($params);
    $needs = $stmt->fetchAll();

    // Attach items and images preview safely
    if (!empty($needs)) {
        $needIds = array_column($needs, 'id');
        $placeholders = implode(',', array_fill(0, count($needIds), '?'));
        
        $itemStmt = $pdo->prepare("SELECT need_id, item_name, quantity, unit FROM `need_items` WHERE `need_id` IN ($placeholders)");
        $itemStmt->execute($needIds);
        $allItems = $itemStmt->fetchAll();

        $itemsByNeed = [];
        foreach ($allItems as $it) {
            $itemsByNeed[$it['need_id']][] = $it;
        }

        $imgStmt = $pdo->prepare("SELECT need_id, image_url, caption, stage FROM `need_images` WHERE `need_id` IN ($placeholders)");
        $imgStmt->execute($needIds);
        $allImages = $imgStmt->fetchAll();

        $imagesByNeed = [];
        foreach ($allImages as $im) {
            $imagesByNeed[$im['need_id']][] = $im;
        }

        foreach ($needs as &$nd) {
            $nd['items'] = $itemsByNeed[$nd['id']] ?? [];
            $nd['images'] = $imagesByNeed[$nd['id']] ?? [];
        }
    }

    sendJsonResponse(true, $needs, 'Needs retrieved successfully');
}

// -------------------------------------------------------------
// POST: Record a New Need Request (With Captcha Protection)
// -------------------------------------------------------------
if ($method === 'POST') {
    $input = getJsonInput();

    // 1. Validate Auto Captcha Token & Answer
    $captchaToken = cleanStr($input['captcha_token'] ?? '', 100);
    $captchaAnswer = cleanStr($input['captcha_answer'] ?? '', 20);
    $salt = 'ReliefPulse_Security_Salt_2026';

    if (empty($captchaToken) || empty($captchaAnswer)) {
        sendJsonResponse(false, [], 'Security verification (Captcha) is required to submit a request.', 400);
    }

    $expectedHash = hash_hmac('sha256', (string)$captchaAnswer, $salt);
    if (!hash_equals($expectedHash, $captchaToken)) {
        sendJsonResponse(false, [], 'Incorrect security Captcha answer. Please solve the security verification and try again.', 400);
    }

    $title = cleanStr($input['title'] ?? '', 255);
    $category = strtolower(cleanStr($input['category'] ?? 'other', 30));
    $urgency = strtoupper(cleanStr($input['urgency'] ?? 'HIGH', 20));
    $description = cleanStr($input['description'] ?? '', 5000);
    $locationAddress = cleanStr($input['location_address'] ?? '', 500);
    $locationPrecision = cleanStr($input['location_precision'] ?? 'TENTATIVE_500', 30);
    $latitude = (isset($input['latitude']) && $input['latitude'] !== '' && $input['latitude'] !== null && is_numeric($input['latitude'])) ? (float)$input['latitude'] : null;
    $longitude = (isset($input['longitude']) && $input['longitude'] !== '' && $input['longitude'] !== null && is_numeric($input['longitude'])) ? (float)$input['longitude'] : null;
    $peopleCount = max(1, (int)($input['people_count'] ?? 1));
    $vulnerableGroups = cleanStr($input['vulnerable_groups'] ?? '', 255);
    $coverImage = cleanStr($input['cover_image'] ?? '', 500);
    $contactName = cleanStr($input['contact_name'] ?? '', 150);
    $contactPhone = cleanStr($input['contact_phone'] ?? '', 80);
    $items = is_array($input['items'] ?? null) ? $input['items'] : [];

    if (empty($title)) {
        sendJsonResponse(false, [], 'Assessment headline is required to register a need.', 400);
    }

    // Sensible defaults for vague/partial field submissions
    if (empty($description)) {
        $description = $title;
    }
    if (empty($locationAddress)) {
        $locationAddress = 'Location details pending field verification';
    }
    if (empty($contactName)) {
        $contactName = 'Field Informant / Anonymous';
    }
    if (empty($contactPhone)) {
        $contactPhone = 'Not provided';
    }

    // Validate enum boundaries
    $validCategories = ['lights', 'food', 'rescue', 'shelter', 'items', 'sanitation', 'other'];
    if (!in_array($category, $validCategories, true)) $category = 'other';

    $validUrgencies = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];
    if (!in_array($urgency, $validUrgencies, true)) $urgency = 'HIGH';

    $validPrecisions = ['EXACT', 'TENTATIVE_500', 'TENTATIVE_2000'];
    if (!in_array($locationPrecision, $validPrecisions, true)) $locationPrecision = 'TENTATIVE_500';

    // Fallback cover image if none provided
    if (empty($coverImage)) {
        $categoryDefaults = [
            'lights'    => 'https://images.unsplash.com/photo-1509391365360-2e959784a276?auto=format&fit=crop&w=800&q=80',
            'rescue'    => 'https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?auto=format&fit=crop&w=800&q=80',
            'food'      => 'https://images.unsplash.com/photo-1541888946425-d0fbb18086f6?auto=format&fit=crop&w=800&q=80',
            'items'     => 'https://images.unsplash.com/photo-1584308666744-24d5c474f2ae?auto=format&fit=crop&w=800&q=80',
            'shelter'   => 'https://images.unsplash.com/photo-1510312305653-8ed496efae75?auto=format&fit=crop&w=800&q=80',
            'sanitation'=> 'https://images.unsplash.com/photo-1584308666744-24d5c474f2ae?auto=format&fit=crop&w=800&q=80',
            'other'     => 'https://images.unsplash.com/photo-1469571486292-0ba58a3f068b?auto=format&fit=crop&w=800&q=80'
        ];
        $coverImage = $categoryDefaults[$category] ?? $categoryDefaults['other'];
    }

    $referenceCode = 'REQ-' . date('Y') . '-' . strtoupper(bin2hex(random_bytes(2)));

    $pdo->beginTransaction();

    try {
        // Newly recorded needs start as UNVERIFIED (Awaiting Coordinator Verification)
        $insertSql = "INSERT INTO `needs` (
            `reference_code`, `title`, `category`, `urgency`, `status`, `verification`, 
            `description`, `people_count`, `vulnerable_groups`, `cover_image`,
            `location_address`, `location_precision`, `latitude`, `longitude`, 
            `contact_name`, `contact_phone`, `created_at`
        ) VALUES (
            :ref_code, :title, :category, :urgency, 'OPEN', 'UNVERIFIED',
            :description, :people_count, :vulnerable_groups, :cover_img,
            :location_address, :location_precision, :latitude, :longitude,
            :contact_name, :contact_phone, NOW()
        )";

        $stmt = $pdo->prepare($insertSql);
        $stmt->execute([
            ':ref_code'           => $referenceCode,
            ':title'              => $title,
            ':category'           => $category,
            ':urgency'            => $urgency,
            ':description'        => $description,
            ':people_count'       => $peopleCount,
            ':vulnerable_groups'  => $vulnerableGroups,
            ':cover_img'          => $coverImage,
            ':location_address'   => $locationAddress,
            ':location_precision' => $locationPrecision,
            ':latitude'           => $latitude,
            ':longitude'          => $longitude,
            ':contact_name'       => $contactName,
            ':contact_phone'      => $contactPhone
        ]);

        $newNeedId = (int)$pdo->lastInsertId();

        // Insert Item List
        if (!empty($items)) {
            $itemStmt = $pdo->prepare("INSERT INTO `need_items` (`need_id`, `item_name`, `quantity`, `unit`, `details`) VALUES (:nid, :name, :qty, :unit, :details)");
            foreach ($items as $item) {
                $itemName = cleanStr($item['name'] ?? $item['item_name'] ?? '', 200);
                $itemQty = cleanStr($item['quantity'] ?? '1', 80);
                $itemUnit = cleanStr($item['unit'] ?? 'units', 50);
                $itemDetails = cleanStr($item['details'] ?? '', 255);
                if (!empty($itemName)) {
                    $itemStmt->execute([
                        ':nid'     => $newNeedId,
                        ':name'    => $itemName,
                        ':qty'     => $itemQty,
                        ':unit'    => $itemUnit,
                        ':details' => $itemDetails
                    ]);
                }
            }
        }

        // Insert Attached Cover Image
        if (!empty($coverImage)) {
            $imgStmt = $pdo->prepare("INSERT INTO `need_images` (`need_id`, `image_url`, `caption`, `stage`, `uploaded_by`) VALUES (:nid, :url, :cap, 'REPORTED', :by)");
            $imgStmt->execute([
                ':nid' => $newNeedId,
                ':url' => $coverImage,
                ':cap' => 'Primary situation photo',
                ':by'  => $contactName
            ]);
        }

        // Initial Followup Log Entry
        $followupStmt = $pdo->prepare("INSERT INTO `need_followups` (`need_id`, `status_recorded`, `action_note`, `updated_by`, `created_at`) VALUES (:nid, 'OPEN', 'Need recorded (Unverified). Awaiting coordinator review and field verification.', 'Public Intake (Captcha Verified)', NOW())");
        $followupStmt->execute([':nid' => $newNeedId]);

        $pdo->commit();

        sendJsonResponse(true, [
            'id' => $newNeedId,
            'reference_code' => $referenceCode,
            'title' => $title
        ], 'Need has been recorded successfully and registered into the intake queue!', 201);

    } catch (Exception $e) {
        $pdo->rollBack();
        error_log("[ReliefPulse Error] " . $e->getMessage());
        sendJsonResponse(false, [], 'Failed to record need. Please try again.', 500);
    }
}

sendJsonResponse(false, [], 'Method Not Allowed', 405);
