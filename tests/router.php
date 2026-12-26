<?php
// Local test router for the real API and a synthetic copy of the V1 database.
if (PHP_SAPI !== 'cli-server' || getenv('VIRATASK_TEST_MODE') !== '1') {
    http_response_code(404);
    exit;
}

$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
if ($path !== '/api.php') {
    if (!str_contains($path, '..') && (in_array($path, ['/', '/index.html', '/classic.html', '/glass.html', '/sw.js', '/manifest.json', '/demo-avatars.webp', '/demo-member-portraits.png'], true) ||
        preg_match('~^/(?:assets|classic-assets|glass-assets|icons)/[a-zA-Z0-9_./-]+\z~D', $path)) &&
        ($path === '/' || is_file(__DIR__.'/..'.$path))) {
        return false;
    }
    http_response_code(404);
    exit;
}

$dsn = getenv('VIRATASK_TEST_DSN');
if (!is_string($dsn) || !preg_match('/^mysql:host=127\.0\.0\.1;port=(\d+);dbname=(viratest(?:_v1|_dashboard|_support|_tools|_project_form)?);charset=utf8mb4$/D', $dsn, $match)) {
    http_response_code(500);
    exit;
}
define('DB_HOST', '127.0.0.1');
define('DB_PORT', (int)$match[1]);
define('DB_NAME', $match[2]);
define('DB_USER', getenv('VIRATASK_TEST_DB_USER'));
define('DB_PASS', getenv('VIRATASK_TEST_DB_PASSWORD'));
define('ALLOW_REGISTER', true);
define('SUPPORT_ADMIN_USER_ID', (int)(getenv('VIRATASK_TEST_SUPPORT_ADMIN_ID') ?: 1));
if (isset($_GET['test_account'])) {
    require __DIR__ . '/test-account.php';
    testAccountCreate();
}
require __DIR__ . '/../api.php';
