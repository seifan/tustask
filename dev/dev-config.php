<?php
// Local Docker stack only: disposable database, registration open for tests. Never deploy.
define('DB_DRIVER', 'mysql');
define('DB_HOST', 'db');
define('DB_PORT', 3306);
define('DB_NAME', 'viratask');
define('DB_USER', 'viratask');
define('DB_PASS', 'viratask-dev');
define('ALLOW_REGISTER', true);
// Every local request comes from the Docker host IP; keep repeated smoke runs from locking it out.
define('LOGIN_MAX_FAILURES_PER_IP', 0);
// Lets the smoke test create accounts without the emailed registration link.
if (PHP_SAPI !== 'cli' && isset($_GET['test_account'])) {
    require '/var/www/html/tests/test-account.php';
    testAccountCreate();
}
