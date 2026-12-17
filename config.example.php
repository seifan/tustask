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
// Optional Web Push: PUSH_PUBLIC_KEY, PUSH_PRIVATE_KEY, PUSH_SUBJECT.
