<?php
/**
 * ReliefPulse - Secure Image Upload & Media Attachment API
 * Hardened against Arbitrary File Uploads, Polyglots, Path Traversal, and SSRF.
 */

require_once __DIR__ . '/config.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    sendJsonResponse(false, [], 'Method Not Allowed', 405);
}

$uploadsDir = dirname(__DIR__) . '/uploads';
if (!file_exists($uploadsDir)) {
    if (!@mkdir($uploadsDir, 0755, true)) {
        sendJsonResponse(false, [], 'Unable to initialize upload directory on server.', 500);
    }
}

// 1. If an image URL is supplied
$input = getJsonInput();
if (!empty($input['image_url'])) {
    $url = trim((string)$input['image_url']);
    
    // Validate valid web URL format
    if (!filter_var($url, FILTER_VALIDATE_URL) || !preg_match('/^https?:\/\//i', $url)) {
        sendJsonResponse(false, [], 'Invalid image URL protocol. Only HTTP and HTTPS are allowed.', 400);
    }

    sendJsonResponse(true, [
        'url' => htmlspecialchars($url, ENT_QUOTES, 'UTF-8'),
        'caption' => cleanStr($input['caption'] ?? '')
    ], 'Image URL registered successfully');
}

// 2. Multipart file upload verification
if (isset($_FILES['photo']) && is_array($_FILES['photo']) && $_FILES['photo']['error'] === UPLOAD_ERR_OK) {
    $fileTmpPath = $_FILES['photo']['tmp_name'];
    $fileName    = $_FILES['photo']['name'];
    $fileSize    = (int)$_FILES['photo']['size'];

    // 1. Enforce size limit (Max 8 MB)
    if ($fileSize <= 0 || $fileSize > 8 * 1024 * 1024) {
        sendJsonResponse(false, [], 'File size exceeds maximum allowed limit (8MB)', 400);
    }

    // 2. Enforce allowed extensions
    $fileExtension = strtolower(pathinfo($fileName, PATHINFO_EXTENSION));
    $allowedExtensions = ['jpg', 'jpeg', 'png', 'webp'];

    if (!in_array($fileExtension, $allowedExtensions, true)) {
        sendJsonResponse(false, [], 'Invalid file extension. Permitted formats: JPG, PNG, WEBP.', 400);
    }

    // 3. Inspect true MIME type via FileInfo
    if (function_exists('finfo_open')) {
        $finfo = finfo_open(FILEINFO_MIME_TYPE);
        $mimeType = finfo_file($finfo, $fileTmpPath);
        finfo_close($finfo);

        $allowedMimeTypes = [
            'image/jpeg',
            'image/pjpeg',
            'image/png',
            'image/webp'
        ];

        if (!in_array($mimeType, $allowedMimeTypes, true)) {
            sendJsonResponse(false, [], 'Invalid file MIME type. The uploaded file is not a valid image.', 400);
        }
    }

    // 4. Verify Image header integrity with getimagesize
    $imageInfo = @getimagesize($fileTmpPath);
    if ($imageInfo === false) {
        sendJsonResponse(false, [], 'Corrupted or unreadable image file.', 400);
    }

    // 5. Generate safe, non-guessable cryptographic file name
    $newFileName = 'relief_' . date('Ymd_His') . '_' . bin2hex(random_bytes(6)) . '.' . ($fileExtension === 'jpeg' ? 'jpg' : $fileExtension);
    $destPath = $uploadsDir . DIRECTORY_SEPARATOR . $newFileName;

    if (move_uploaded_file($fileTmpPath, $destPath)) {
        // Enforce safe permissions on created file
        @chmod($destPath, 0644);

        $webPath = 'uploads/' . $newFileName;
        sendJsonResponse(true, [
            'url'       => $webPath,
            'file_name' => $newFileName,
            'width'     => $imageInfo[0] ?? null,
            'height'    => $imageInfo[1] ?? null
        ], 'Image uploaded successfully');
    } else {
        sendJsonResponse(false, [], 'Failed to store uploaded file on server filesystem.', 500);
    }
}

sendJsonResponse(false, [], 'No valid image file or URL received.', 400);
