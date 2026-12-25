<?php
// Local test router for the real API and a synthetic copy of the V1 database.
if (PHP_SAPI !== 'cli-server' || getenv('VIRATASK_TEST_MODE') !== '1') {
    http_response_code(404);
    exit;
}

$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
if ($path !== '/api.php') {
    if (in_array($path, ['/', '/index.html', '/assets/js/projects-ui.js', '/assets/js/support-ui.js', '/assets/css/ui-v2.css', '/assets/css/login.css', '/assets/js/personal-sync.js', '/assets/js/personal-backup.js',
        '/assets/js/roadmap-ui.js', '/assets/css/roadmap-ui.css', '/assets/js/assigned-tasks.js', '/assets/css/assigned-tasks.css', '/assets/js/project-activity.js', '/assets/css/project-activity.css', '/assets/js/project-members.js', '/assets/css/project-members.css', '/assets/js/task-schedule.js', '/assets/js/task-form.js', '/assets/css/task-form.css', '/assets/js/chat-core.js', '/assets/js/chat-files.js', '/assets/js/chat-demo.js', '/assets/js/chat-ui.js', '/assets/css/chat-ui.css', '/assets/js/focus-core.js', '/assets/js/focus-ui.js', '/assets/css/focus-ui.css', '/sw.js', '/manifest.json',
        '/icons/icon-192.png', '/icons/icon-512.png', '/icons/icon-maskable-512.png',
        '/icons/apple-touch-icon.png', '/icons/viratask-logo.png', '/icons/pomodoro-icon-192.png',
        '/icons/tustask-wordmark.svg', '/icons/tustask-wordmark-on-dark.svg', '/icons/login-astrolabe.svg'], true)) {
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
