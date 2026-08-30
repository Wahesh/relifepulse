<?php
/**
 * ReliefPulse - Dynamic Captcha & Anti-Spam Challenge API
 * Generates lightweight math and alphanumeric security tokens for intake verification.
 */

require_once __DIR__ . '/config.php';

session_start();

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $num1 = random_int(3, 19);
    $num2 = random_int(2, 15);
    $operations = ['+', '-'];
    $op = $operations[random_int(0, 1)];

    if ($op === '-') {
        if ($num1 < $num2) {
            $temp = $num1;
            $num1 = $num2;
            $num2 = $temp;
        }
        $answer = $num1 - $num2;
        $question = "$num1 - $num2";
    } else {
        $answer = $num1 + $num2;
        $question = "$num1 + $num2";
    }

    // Generate cryptographic token for verification
    $salt = 'ReliefPulse_Security_Salt_2026';
    $token = hash_hmac('sha256', (string)$answer, $salt);

    sendJsonResponse(true, [
        'question' => "Security Check: $question = ?",
        'token'    => $token
    ], 'Captcha challenge generated');
}

sendJsonResponse(false, [], 'Method Not Allowed', 405);
