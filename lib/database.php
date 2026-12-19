<?php
// Database boundary. MariaDB is the only supported dialect in this release.
function viraConnect(): PDO {
    $driver = defined('DB_DRIVER') ? DB_DRIVER : 'mysql';
    if ($driver !== 'mysql') {
        throw new RuntimeException('Unsupported database driver for this release');
    }
    $dsn = 'mysql:host=' . DB_HOST . (defined('DB_PORT') ? ';port=' . DB_PORT : '')
        . ';dbname=' . DB_NAME . ';charset=utf8mb4';
    return new PDO($dsn, DB_USER, DB_PASS, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_EMULATE_PREPARES => false,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC
    ]);
}
function v2query($db, $sql, $args = []) {
    $statement = $db->prepare($sql);
    $statement->execute($args);
    return $statement;
}
function viraSqlState(Throwable $e): string {
    return $e instanceof PDOException ? (string)($e->errorInfo[0] ?? $e->getCode()) : '';
}
function viraSchemaError(Throwable $e): bool {
    return in_array(viraSqlState($e), ['42S02', '42S22'], true);
}
function viraLogFailure(Throwable $e, string $action, string $requestId): void {
    // Deliberately omit SQL values, exception message, passwords, and tokens.
    $safeAction = preg_match('/^[a-z0-9_]{1,60}$/D', $action) ? $action : 'unknown';
    error_log(sprintf('ViraTask [%s] action=%s class=%s sqlstate=%s file=%s line=%d',
        $requestId, $safeAction, get_class($e), viraSqlState($e), basename($e->getFile()), $e->getLine()));
}
