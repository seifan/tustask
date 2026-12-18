<?php
// Explicit CLI action, no public endpoint. Without --apply it only counts.
// The same cleanup runs hourly from login and reminder-worker.php; use this to see what
// it would remove, or to clear a large backlog once before relying on the hourly runs.
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
$options = getopt('', ['apply', 'help']);
if (isset($options['help'])) {
    fwrite(STDERR, "Usage: php tools/prune-data.php [--apply]\n"); exit(2);
}
require __DIR__.'/../config.php';
require_once __DIR__.'/../lib/retention.php';
try {
    $db = viraConnect();
    if (!isset($options['apply'])) {
        foreach (viraPruneCounts($db) as $name => $count) echo "$name: $count\n";
        echo "Dry run: nothing deleted. Back up the database, then use --apply.\n";
        exit(0);
    }
    $lock = 'viratask-prune-'.substr(hash('sha256', DB_NAME), 0, 40);
    if (!(int)v2query($db, 'SELECT GET_LOCK(?,5)', [$lock])->fetchColumn()) throw new RuntimeException('Another cleanup is running.');
    foreach (viraPruneStaleData($db, 0) as $name => $count) echo "$name: $count deleted\n";
} catch (Throwable $e) {
    // Database errors are reported without SQL values or details, like viraLogFailure().
    $detail = $e instanceof PDOException ? 'sqlstate='.viraSqlState($e) : $e->getMessage();
    fwrite(STDERR, 'Cleanup failed: '.$detail."\n"); exit(1);
}
