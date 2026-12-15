<?php
// Local test router for the synthetic V1 contract. Never deploy this file.
if (PHP_SAPI !== 'cli-server' || getenv('VIRATASK_TEST_MODE') !== '1') {
    http_response_code(404);
    exit;
}

$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
if ($path !== '/api.php') {
    if (in_array($path, ['/', '/index.html', '/projects-ui.js', '/sw.js', '/manifest.json',
        '/icons/icon-192.png', '/icons/icon-512.png', '/icons/icon-maskable-512.png',
        '/icons/apple-touch-icon.png'], true)) {
        return false;
    }
    http_response_code(404);
    exit;
}

function out($data, $status = 200) {
    global $db;
    if (isset($db) && $db->inTransaction()) {
        $db->rollBack();
    }
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($data, JSON_THROW_ON_ERROR);
    exit;
}

function auth($db, $input) {
    $tokens = ['fixture-owner' => 1, 'fixture-member' => 2, 'fixture-viewer' => 3, 'fixture-outsider' => 4];
    $token = $input['token'] ?? null;
    if (!is_string($token) || !isset($tokens[$token])) {
        out(['error' => 'unauthorized'], 401);
    }
    return $tokens[$token];
}

try {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') out(['error' => 'method'], 405);
    $input = json_decode(file_get_contents('php://input'), true);
    $action = $input['action'] ?? null;
    if (!is_string($action)) out(['error' => 'invalid_action'], 400);
    $dsn = getenv('VIRATASK_TEST_DSN');
    if (!is_string($dsn) || !preg_match('/^mysql:host=127\.0\.0\.1;port=\d+;dbname=viratest;charset=utf8mb4$/D', $dsn)) {
        throw new RuntimeException('Fixture expects a loopback viratest database');
    }
    $db = new PDO($dsn, getenv('VIRATASK_TEST_DB_USER'), getenv('VIRATASK_TEST_DB_PASSWORD'), [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_EMULATE_PREPARES => false,
    ]);

    require_once __DIR__ . '/../projects-api.php';
    v2dispatch($db, $input, $action);
    if ($action === 'login') {
        $name = $input['email'] ?? null;
        if (($input['password'] ?? null) !== 'fixture-password' || !in_array($name, ['owner', 'member', 'viewer', 'outsider'], true)) {
            out(['error' => 'bad_login'], 401);
        }
        out(['token' => 'fixture-' . $name]);
    }
    $user = auth($db, $input);
    if ($action === 'load') {
        $tasks = v2query($db, 'SELECT personal_data FROM users WHERE id=?', [$user])->fetchColumn();
        out(['data' => json_decode($tasks, true, 512, JSON_THROW_ON_ERROR)]);
    }
    if ($action === 'save' && is_array($input['data'] ?? null)) {
        v2query($db, 'UPDATE users SET personal_data=? WHERE id=?', [json_encode($input['data'], JSON_THROW_ON_ERROR), $user]);
        out(['ok' => true]);
    }
    if ($action === 'logout') out(['ok' => true]);
    out(['error' => 'unknown_action'], 400);
} catch (Throwable $error) {
    error_log((string)$error);
    out(['error' => 'server'], 500);
}
