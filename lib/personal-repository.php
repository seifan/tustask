<?php
require_once __DIR__ . '/database.php';
// Keep the revisioned document contract so existing phones and offline sync remain compatible.
function viraPersonalSnapshot(PDO $db, int $userId, bool $lock = false): array {
    $row = v2query($db, 'SELECT body, rev FROM userdata WHERE user_id = ?' . ($lock ? ' FOR UPDATE' : ''), [$userId])->fetch();
    return ['data' => $row ? json_decode($row['body'], true, 512, JSON_THROW_ON_ERROR) : null,
        'rev' => $row ? (int)$row['rev'] : 0, 'exists' => (bool)$row];
}
function viraPersonalWrite(PDO $db, int $userId, string $body, int $nextRevision, bool $exists): void {
    if ($exists) {
        v2query($db, 'UPDATE userdata SET body=?, rev=? WHERE user_id=?', [$body, $nextRevision, $userId]);
    } else {
        v2query($db, 'INSERT INTO userdata(user_id,body,rev) VALUES(?,?,?)', [$userId,$body,$nextRevision]);
    }
}
