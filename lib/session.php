<?php
require_once __DIR__ . '/database.php';
// Sessions expire after this many days without use. tokens.created is refreshed on use
// (at most hourly), so it holds the last-use time rather than the login time.
const VIRA_SESSION_DAYS = 15;
// Failed logins are counted per clock hour in support_limits under hashed "login-*" keys.
const VIRA_LOGIN_DEFAULT_ACCOUNT_LIMIT = 10;
const VIRA_LOGIN_DEFAULT_IP_LIMIT = 20;

function viraSessionUser(PDO $db, string $token): ?int {
    $hash = hash('sha256', $token);
    $row = v2query($db, 'SELECT user_id, created < NOW() - INTERVAL ? DAY AS expired,
        created < NOW() - INTERVAL 1 HOUR AS stale FROM tokens WHERE hash = ?', [VIRA_SESSION_DAYS, $hash])->fetch();
    if (!$row) return null;
    if ($row['expired']) {
        v2query($db, 'DELETE FROM tokens WHERE hash = ?', [$hash]);
        return null;
    }
    if ($row['stale']) v2query($db, 'UPDATE tokens SET created = NOW() WHERE hash = ?', [$hash]);
    return (int)$row['user_id'];
}

// Removes expired sessions and finished rate-limit windows (login and support share the table).
function viraPruneAuthState(PDO $db): void {
    v2query($db, 'DELETE FROM tokens WHERE created < NOW() - INTERVAL ? DAY', [VIRA_SESSION_DAYS]);
    v2query($db, 'DELETE FROM support_limits WHERE bucket < ?', [intdiv(time(), 3600)]);
}

function viraLoginLimit(string $name, int $default): int {
    // 0 disables a limit; TINYINT counters cap at 127.
    return defined($name) ? max(0, min(127, (int)constant($name))) : $default;
}

function viraLoginKeys(string $email): array {
    $keys = [];
    $perIp = viraLoginLimit('LOGIN_MAX_FAILURES_PER_IP', VIRA_LOGIN_DEFAULT_IP_LIMIT);
    $perAccount = viraLoginLimit('LOGIN_MAX_FAILURES_PER_ACCOUNT', VIRA_LOGIN_DEFAULT_ACCOUNT_LIMIT);
    if ($perIp) $keys[hash('sha256', 'login-ip:' . ($_SERVER['REMOTE_ADDR'] ?? ''))] = $perIp;
    if ($perAccount) $keys[hash('sha256', 'login-user:' . $email)] = $perAccount;
    return $keys;
}

// Reserves an attempt before the password is checked, so parallel requests cannot all
// slip under the limit. Must run outside a transaction: out() rolls transactions back.
function viraLoginReserve(PDO $db, array $keys, int $bucket): bool {
    $blocked = false;
    foreach ($keys as $key => $limit) {
        v2query($db, 'INSERT INTO support_limits(sender_hash,bucket,attempts) VALUES(?,?,1)
            ON DUPLICATE KEY UPDATE attempts=LEAST(attempts+1,127)', [$key, $bucket]);
        $count = (int)v2query($db, 'SELECT attempts FROM support_limits WHERE sender_hash=? AND bucket=?', [$key, $bucket])->fetchColumn();
        if ($count > $limit) $blocked = true;
    }
    return $blocked;
}

// A successful login gives its reserved attempt back, so only failures count.
function viraLoginRefund(PDO $db, array $keys, int $bucket): void {
    foreach (array_keys($keys) as $key) {
        v2query($db, 'UPDATE support_limits SET attempts=GREATEST(attempts-1,0) WHERE sender_hash=? AND bucket=?', [$key, $bucket]);
    }
}
