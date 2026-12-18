<?php
// Local Docker stack only: disposable database, registration open for tests. Never deploy.
define('DB_DRIVER', 'mysql');
define('DB_HOST', 'db');
define('DB_PORT', 3306);
define('DB_NAME', 'viratask');
define('DB_USER', 'viratask');
define('DB_PASS', 'viratask-dev');
define('ALLOW_REGISTER', true);
