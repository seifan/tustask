<?php
// Copy to config.php only for a new installation. Keep your existing private config.php during upgrades.
define('DB_DRIVER', 'mysql');
define('DB_HOST', 'localhost');
define('DB_PORT', 3306);
define('DB_NAME', 'CHANGE_ME');
define('DB_USER', 'CHANGE_ME');
define('DB_PASS', 'CHANGE_ME');
define('ALLOW_REGISTER', false);
// Enable registration temporarily only when setting up the first account.
// define('SUPPORT_ADMIN_USER_ID', 1);
// Optional synthetic portraits for a project imported with tools/demo/import-website.php.
// define('VIRATASK_WEBSITE_DEMO_PROJECT_ID', 123);
// Optional Web Push: PUSH_PUBLIC_KEY, PUSH_PRIVATE_KEY, PUSH_SUBJECT.
// Optional failed-login limits per hour (0 disables): LOGIN_MAX_FAILURES_PER_ACCOUNT (default 10),
// LOGIN_MAX_FAILURES_PER_IP (default 20). Behind a proxy every visitor shares one IP; raise or disable it.
