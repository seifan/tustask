<?php
function supportAdminId() {
    return defined('SUPPORT_ADMIN_USER_ID') ? (int)SUPPORT_ADMIN_USER_ID : 0;
}

function supportDispatch($db, $input, $action) {
    if (!str_starts_with($action, 'support_')) return;
    if ($action === 'support_submit') {
        if (!supportAdminId()) out(['error' => 'support_unavailable'], 503);
        $contact = v2text($input, 'contact', 190);
        $message = v2text($input, 'message', 2000);
        $sender = hash('sha256', $_SERVER['REMOTE_ADDR'] ?? '');
        $hour = intdiv(time(), 3600);
        $db->beginTransaction();
        v2query($db, 'INSERT INTO support_limits (sender_hash,bucket,attempts) VALUES (?,?,1)
            ON DUPLICATE KEY UPDATE attempts=LEAST(attempts+1,6)', [$sender,$hour]);
        $attempts = v2query($db, 'SELECT attempts FROM support_limits WHERE sender_hash=? AND bucket=?', [$sender,$hour])->fetchColumn();
        if ($attempts > 5) out(['error' => 'rate_limit'], 429);
        v2query($db, 'INSERT INTO support_messages (contact,message) VALUES (?,?)', [$contact,$message]);
        $id = (int)$db->lastInsertId();
        $db->commit();
        out(['id' => $id], 201);
    }

    $actor = auth($db, $input);
    if ($action === 'support_access') out(['admin' => $actor === supportAdminId()]);
    if ($actor !== supportAdminId()) out(['error' => 'forbidden'], 403);

    switch ($action) {
        case 'support_list':
            $after = max(0, (int)($input['after'] ?? 0));
            $before = max(0, (int)($input['before'] ?? 0));
            $users = v2query($db, 'SELECT id,email AS username,created FROM users WHERE id>? ORDER BY id LIMIT 51', [$after])->fetchAll(PDO::FETCH_ASSOC);
            $messages = v2query($db, 'SELECT id,contact,message,created_at FROM support_messages WHERE (?=0 OR id<?) ORDER BY id DESC LIMIT 51', [$before,$before])->fetchAll(PDO::FETCH_ASSOC);
            out(['admin_id' => $actor, 'users' => array_slice($users, 0, 50), 'messages' => array_slice($messages, 0, 50),
                 'more_users' => count($users)>50, 'more_messages' => count($messages)>50]);
        case 'support_reset':
            $id = filter_var($input['user_id'] ?? null, FILTER_VALIDATE_INT, ['options'=>['min_range'=>1]]);
            $password = $input['new_password'] ?? null;
            $current = $input['admin_password'] ?? null;
            if (!$id || $id === $actor || !is_string($password) || strlen($password)<12 || strlen($password)>72 || str_contains($password, "\0")) {
                out(['error' => 'invalid_reset'], 400);
            }
            $actorHash = v2query($db, 'SELECT pass FROM users WHERE id=?', [$actor])->fetchColumn();
            if (!is_string($current) || !$actorHash || !password_verify($current, $actorHash)) {
                usleep(700000);
                out(['error' => 'bad_login'], 403);
            }
            $replacement = password_hash($password, PASSWORD_DEFAULT);
            $db->beginTransaction();
            if (!v2query($db, 'SELECT id FROM users WHERE id=? FOR UPDATE', [$id])->fetchColumn()) out(['error'=>'not_found'],404);
            v2query($db, 'UPDATE users SET pass=? WHERE id=?', [$replacement,$id]);
            v2query($db, 'DELETE FROM tokens WHERE user_id=?', [$id]);
            v2query($db, 'INSERT INTO support_reset_log (admin_id,user_id) VALUES (?,?)', [$actor,$id]);
            $db->commit();
            out(['ok' => true]);
        default:
            out(['error' => 'bad_request'], 400);
    }
}
