<?php
// Test stacks only (tests/router.php and dev/dev-config.php). Registration needs an emailed link,
// so POST api.php?test_account=1 creates a ready account here. Production never loads this file.
function testAccountCreate(): void {
    header('Content-Type: application/json');
    $in = json_decode(file_get_contents('php://input'), true);
    $email = $in['email'] ?? null;
    $pass = $in['password'] ?? null;
    if (!is_string($email) || !filter_var($email, FILTER_VALIDATE_EMAIL) || !is_string($pass) || strlen($pass) < 8) {
        http_response_code(400);
        exit('{"error":"bad_request"}');
    }
    $db = new PDO('mysql:host=' . DB_HOST . ';port=' . DB_PORT . ';dbname=' . DB_NAME . ';charset=utf8mb4', DB_USER, DB_PASS,
        [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
    $db->prepare('INSERT INTO users(email,pass) VALUES(?,?)')->execute([strtolower($email), password_hash($pass, PASSWORD_DEFAULT)]);
    exit('{"ok":true}');
}
