<?php
// Internal messenger. The client never grants room access: every operation resolves current membership.
const CHAT_PAGE = 50;
const CHAT_MAX_FILES = 5;
const CHAT_MAX_TARGETS = 5;
const CHAT_REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🙏', '🎉', '🔥', '👏', '✅', '👀', '👎'];

// The rooms a user may read now, keyed by room key. $key limits the lookup to one room.
// Team rooms check team_members directly: v2role() also lets workspace owners and admins view
// every team, and that must not open the teams' conversations to them.
function tusChatRooms($db, $u, $key = null) {
    $all = fn($sql, $args) => v2query($db, $sql, $args)->fetchAll(PDO::FETCH_ASSOC);
    $kind = null; $id = 0;
    if ($key !== null) {
        if (!is_string($key) || !preg_match('/^(?:(direct):([1-9]\d{0,9}):([1-9]\d{0,9})|(team|project):([1-9]\d{0,9}))$/D', $key, $m)) return [];
        if ($m[1] === 'direct') {
            [$a, $b] = [(int)$m[2], (int)$m[3]];
            if ($a >= $b || !in_array($u, [$a, $b], true)) return [];
            $kind = 'direct'; $id = $a === $u ? $b : $a;
        } else { $kind = $m[4]; $id = (int)$m[5]; }
    }
    $rooms = [];
    if ($kind === null || $kind === 'direct') {
        $one = $kind ? ' AND b.user_id=?' : ''; $args = $kind ? [$u, $u, $id] : [$u, $u];
        foreach ($all("SELECT DISTINCT b.user_id, f.username, UNIX_TIMESTAMP(v.updated_at) AS avatar FROM team_members a
            JOIN team_members b ON a.team_id=b.team_id AND b.active=1
            JOIN team_settings s ON s.team_id=a.team_id AND s.archived=0
            JOIN team_roles ar ON ar.team_id=a.team_id AND ar.role_name=a.role_name AND (ar.permissions & 1024)<>0
            JOIN team_roles br ON br.team_id=b.team_id AND br.role_name=b.role_name AND (br.permissions & 1024)<>0
            LEFT JOIN user_profiles f ON f.user_id=b.user_id LEFT JOIN user_avatars v ON v.user_id=b.user_id
            WHERE a.user_id=? AND a.active=1 AND b.user_id<>?$one ORDER BY f.username", $args) as $p) {
            $peer = (int)$p['user_id']; $k = 'direct:' . min($u, $peer) . ':' . max($u, $peer);
            $rooms[$k] = ['key' => $k, 'kind' => 'direct', 'title' => $p['username'] ?: 'عضو ' . $peer, 'peer' => $peer,
                'avatar' => $p['avatar'] === null ? null : (int)$p['avatar'], 'write' => true, 'attach' => true, 'moderate' => false, 'pin' => true];
        }
    }
    $group = function ($kind, $p, $mask, $admin) use (&$rooms) {
        $k = $kind . ':' . $p['id'];
        $rooms[$k] = ['key' => $k, 'kind' => $kind, 'title' => $p['title'], 'write' => ($mask & 256) !== 0,
            'attach' => ($mask & 768) === 768, 'moderate' => $admin, 'pin' => $admin];
    };
    if ($kind === null || $kind === 'team') {
        $one = $kind ? ' AND p.id=?' : '';
        foreach ($all("SELECT p.id,p.title,s.manager_id,r.permissions FROM team_members m JOIN team_settings s ON s.team_id=m.team_id AND s.archived=0
            JOIN team_roles r ON r.team_id=m.team_id AND r.role_name=m.role_name AND (r.permissions & 1024)<>0
            JOIN projects p ON p.id=m.team_id WHERE m.user_id=? AND m.active=1$one", $kind ? [$u, $id] : [$u]) as $p)
            $group('team', $p, (int)$p['permissions'], (int)$p['manager_id'] === $u);
    }
    if ($kind === null || $kind === 'project') {
        $one = $kind ? ' AND p.id=?' : ''; $args = $kind ? [$u, $u, $u, $u, $id] : [$u, $u, $u, $u];
        foreach ($all("SELECT p.id,p.title,d.role FROM projects p LEFT JOIN workspace_kinds w ON w.project_id=p.id
            LEFT JOIN project_archives a ON a.project_id=p.id LEFT JOIN project_members d ON d.project_id=p.id AND d.user_id=?
            WHERE w.project_id IS NULL AND a.project_id IS NULL AND p.id IN (
            SELECT project_id FROM project_members WHERE user_id=?
            UNION SELECT l.project_id FROM team_projects l JOIN team_members m ON m.team_id=l.team_id AND m.active=1 WHERE m.user_id=?
            UNION SELECT project_id FROM team_project_recipients WHERE user_id=?)$one", $args) as $p) {
            $mask = v2permissionMask($db, $p['id'], $u);
            if ($mask & 1024) $group('project', $p, $mask, $p['role'] === 'admin');
        }
    }
    return $rooms;
}
function tusChatAccess($db, $u, $key, $need = null) {
    $room = is_string($key) ? tusChatRooms($db, $u, $key)[$key] ?? null : null;
    if (!$room || ($need && !$room[$need])) out(['error' => 'forbidden'], 403);
    return $room;
}
// Everyone who can read the room now. Only the name and picture version leave the server, never the email.
function tusChatPeople($db, $key) {
    $part = explode(':', $key); $id = (int)$part[1];
    if ($part[0] === 'direct') { $who = 'SELECT ? AS user_id UNION SELECT ?'; $args = [$id, (int)$part[2]]; }
    elseif ($part[0] === 'team') {
        $who = 'SELECT m.user_id FROM team_members m JOIN team_roles r ON r.team_id=m.team_id AND r.role_name=m.role_name
            WHERE m.team_id=? AND m.active=1 AND (r.permissions & 1024)<>0';
        $args = [$id];
    } else {
        $team = "JOIN team_settings s ON s.team_id=l.team_id AND s.archived=0 JOIN team_members m ON m.team_id=l.team_id AND m.active=1
            JOIN team_roles r ON r.team_id=m.team_id AND r.role_name=m.role_name AND (r.permissions & 1024)<>0";
        $who = "SELECT user_id FROM project_members WHERE project_id=?
            UNION SELECT m.user_id FROM team_projects l $team WHERE l.project_id=?
            UNION SELECT l.user_id FROM team_project_recipients l $team AND m.user_id=l.user_id WHERE l.project_id=?";
        $args = [$id, $id, $id];
    }
    $rows = v2query($db, "SELECT a.user_id AS id,f.username,UNIX_TIMESTAMP(v.updated_at) AS avatar,COALESCE(c.delivered_id,0) AS delivered,COALESCE(c.last_id,0) AS seen
        FROM ($who) a LEFT JOIN user_profiles f ON f.user_id=a.user_id LEFT JOIN user_avatars v ON v.user_id=a.user_id
        LEFT JOIN chat_reads c ON c.user_id=a.user_id AND c.room_key=? ORDER BY f.username,a.user_id", [...$args, $key])->fetchAll(PDO::FETCH_ASSOC);
    return array_map(fn($r) => ['id' => (int)$r['id'], 'username' => $r['username'], 'name' => $r['username'] ?: 'عضو ' . $r['id'],
        'avatar' => $r['avatar'] === null ? null : (int)$r['avatar'], 'read' => (int)$r['seen'], 'delivered' => max((int)$r['delivered'], (int)$r['seen'])], $rows);
}

function tusChatMarks($items) { return implode(',', array_fill(0, count($items), '?')); }
function tusChatId($value) {
    if (!is_int($value) || $value < 1) out(['error' => 'bad_request'], 400);
    return $value;
}
function tusChatUuid($value) {
    if (!is_string($value) || !preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/D', $value)) out(['error' => 'bad_request'], 400);
    return $value;
}
function tusChatHasLink($body) { return preg_match('~https?://\S~i', $body) ? 1 : 0; }

// Loads messages by condition, in the requested order, with their files, reactions, mentions and quoted reply.
function tusChatLoad($db, $u, $where, $args, $tail) {
    $rows = v2query($db, "SELECT m.id,m.sender_id,COALESCE(f.username,CONCAT('عضو ',m.sender_id)) AS sender,UNIX_TIMESTAMP(v.updated_at) AS avatar,
        m.body,m.created_at,UNIX_TIMESTAMP(m.created_at) AS at,m.reply_to,m.forwarded,m.edited_at,m.deleted_at,m.pinned_at,m.rev
        FROM chat_messages m LEFT JOIN user_profiles f ON f.user_id=m.sender_id LEFT JOIN user_avatars v ON v.user_id=m.sender_id
        WHERE $where $tail", $args)->fetchAll(PDO::FETCH_ASSOC);
    if (!$rows) return [];
    $ids = array_column($rows, 'id'); $in = tusChatMarks($ids);
    $files = []; $reactions = []; $mentions = []; $quotes = [];
    foreach (v2query($db, "SELECT l.message_id,c.id,c.filename,c.mime,c.kind,c.size,c.width,c.height,(c.thumb IS NOT NULL) AS thumb
        FROM chat_message_files l JOIN chat_files c ON c.id=l.file_id WHERE l.message_id IN ($in) ORDER BY l.message_id,l.position", $ids)->fetchAll(PDO::FETCH_ASSOC) as $r)
        $files[$r['message_id']][] = ['id' => (int)$r['id'], 'name' => $r['filename'], 'mime' => $r['mime'], 'kind' => $r['kind'], 'size' => (int)$r['size'],
            'width' => (int)$r['width'], 'height' => (int)$r['height'], 'thumb' => (bool)$r['thumb']];
    foreach (v2query($db, "SELECT message_id,emoji,COUNT(*) AS n,SUM(user_id=?) AS mine FROM chat_reactions WHERE message_id IN ($in)
        GROUP BY message_id,emoji ORDER BY n DESC,emoji", [$u, ...$ids])->fetchAll(PDO::FETCH_ASSOC) as $r)
        $reactions[$r['message_id']][] = ['emoji' => $r['emoji'], 'count' => (int)$r['n'], 'mine' => (int)$r['mine'] > 0];
    foreach (v2query($db, "SELECT n.message_id,n.user_id,f.username FROM chat_mentions n JOIN user_profiles f ON f.user_id=n.user_id
        WHERE n.message_id IN ($in)", $ids)->fetchAll(PDO::FETCH_ASSOC) as $r)
        $mentions[$r['message_id']][] = ['id' => (int)$r['user_id'], 'name' => $r['username']];
    if ($replies = array_values(array_unique(array_filter(array_column($rows, 'reply_to')))))
        foreach (tusChatBrief($db, 'm.id IN (' . tusChatMarks($replies) . ')', $replies) as $q) $quotes[$q['id']] = $q;
    return array_map(fn($r) => ['id' => (int)$r['id'], 'sender_id' => (int)$r['sender_id'], 'sender' => $r['sender'],
        'avatar' => $r['avatar'] === null ? null : (int)$r['avatar'], 'body' => $r['body'], 'created_at' => $r['created_at'], 'at' => (int)$r['at'],
        'reply' => $r['reply_to'] === null ? null : ($quotes[$r['reply_to']] ?? null), 'forwarded' => (bool)$r['forwarded'], 'edited' => $r['edited_at'] !== null,
        'deleted' => $r['deleted_at'] !== null, 'pinned' => $r['pinned_at'] !== null, 'rev' => (int)$r['rev'],
        'files' => $files[$r['id']] ?? [], 'reactions' => $reactions[$r['id']] ?? [], 'mentions' => $mentions[$r['id']] ?? []], $rows);
}
// Short form for quotes, pins and the last message of a room.
function tusChatBrief($db, $where, $args, $tail = '') {
    return array_map(fn($r) => ['id' => (int)$r['id'], 'sender_id' => (int)$r['sender_id'], 'sender' => $r['sender'], 'body' => $r['body'], 'room' => $r['room_key'],
        'deleted' => $r['deleted_at'] !== null, 'file' => $r['file'], 'created_at' => $r['created_at'], 'at' => (int)$r['at']],
        v2query($db, "SELECT m.id,m.room_key,m.sender_id,COALESCE(f.username,CONCAT('عضو ',m.sender_id)) AS sender,LEFT(m.body,160) AS body,m.deleted_at,
            m.created_at,UNIX_TIMESTAMP(m.created_at) AS at,(SELECT c.filename FROM chat_message_files l JOIN chat_files c ON c.id=l.file_id
              WHERE l.message_id=m.id ORDER BY l.position LIMIT 1) AS file
            FROM chat_messages m LEFT JOIN user_profiles f ON f.user_id=m.sender_id WHERE $where $tail", $args)->fetchAll(PDO::FETCH_ASSOC));
}

function tusChatRev($db, $key) {
    return (int)v2query($db, 'SELECT rev FROM chat_rooms WHERE room_key=?', [$key])->fetchColumn();
}
// Takes the room's write lock until the transaction ends and returns the new revision.
function tusChatBump($db, $key) {
    v2query($db, 'INSERT INTO chat_rooms(room_key,rev) VALUES(?,1) ON DUPLICATE KEY UPDATE rev=rev+1', [$key]);
    return tusChatRev($db, $key);
}
function tusChatMessage($db, $key, $id, $lock = '') {
    $row = v2query($db, "SELECT id,sender_id,body,forwarded,deleted_at FROM chat_messages WHERE room_key=? AND id=? $lock", [$key, tusChatId($id)])->fetch(PDO::FETCH_ASSOC);
    if (!$row || $row['deleted_at'] !== null) out(['error' => 'not_found'], 404);
    return $row;
}
// Stores the current members named with @ in the text and returns the ones who were added.
function tusChatMentions($db, $key, $message, $sender, $body) {
    v2query($db, 'DELETE FROM chat_mentions WHERE message_id=?', [$message]);
    if (!str_contains($body, '@') || str_starts_with($key, 'direct:')) return [];
    $found = [];
    foreach (tusChatPeople($db, $key) as $person) {
        if ($person['id'] === $sender || !$person['username']) continue;
        if (preg_match('/(?<![\p{L}\p{N}_@.])@' . preg_quote($person['username'], '/') . '(?![\p{L}\p{N}_])/u', $body)) $found[] = $person['id'];
    }
    foreach ($found as $id) v2query($db, 'INSERT INTO chat_mentions(message_id,user_id) VALUES(?,?)', [$message, $id]);
    return $found;
}
function tusChatExisting($db, $u, $client) {
    return v2query($db, 'SELECT id,room_key,body,edited_at,deleted_at FROM chat_messages WHERE sender_id=? AND client_id=?', [$u, $client])->fetch(PDO::FETCH_ASSOC);
}
// Returns [id, created]. The same client_id sent twice at once yields the first message.
function tusChatInsert($db, $u, $key, $body, $client, $files, $reply, $forwarded) {
    $rev = tusChatBump($db, $key);
    v2query($db, 'INSERT INTO chat_messages(room_key,sender_id,body,client_id,reply_to,forwarded,has_link,rev) VALUES(?,?,?,?,?,?,?,?)
        ON DUPLICATE KEY UPDATE id=LAST_INSERT_ID(id)', [$key, $u, $body, $client, $reply, $forwarded ? 1 : 0, tusChatHasLink($body), $rev]);
    $id = (int)$db->lastInsertId();
    if ((int)v2query($db, 'SELECT rev FROM chat_messages WHERE id=? AND room_key=?', [$id, $key])->fetchColumn() !== $rev) return [$id, false];
    foreach (array_values($files) as $i => $file) v2query($db, 'INSERT INTO chat_message_files(message_id,file_id,position) VALUES(?,?,?)', [$id, $file, $i]);
    return [$id, true];
}

function tusChatDispatch($db, $in, $act) {
    if (strpos($act, 'chat_') !== 0) return;
    $u = (int)auth($db, $in);
    if ($act === 'chat_rooms') tusChatList($db, $u);
    if ($act === 'chat_avatars') tusChatAvatars($db, $u, $in);
    if ($act === 'chat_forward') tusChatForward($db, $u, $in);
    tusChatFilesDispatch($db, $u, $in, $act);
    $room = tusChatAccess($db, $u, $in['room'] ?? null); $key = $room['key'];
    $need = function ($right) use ($room) { if (!$room[$right]) out(['error' => 'forbidden'], 403); };
    $rights = array_intersect_key($room, array_flip(['write', 'attach', 'moderate', 'pin']));

    switch ($act) {
    case 'chat_messages':
        // Read the revision first: a message written meanwhile is then delivered again by chat_sync, never missed.
        $rev = tusChatRev($db, $key);
        $marks = array_filter(['before' => $in['before'] ?? null, 'after' => $in['after'] ?? null, 'around' => $in['around'] ?? null], fn($v) => $v !== null);
        if (count($marks) > 1) out(['error' => 'bad_request'], 400);
        foreach ($marks as $value) tusChatId($value);
        $page = function ($where, $args, $order, $limit) use ($db, $u, $key) {
            $rows = tusChatLoad($db, $u, 'm.room_key=?' . $where, [$key, ...$args], "ORDER BY m.id $order LIMIT " . ($limit + 1));
            return [array_slice($rows, 0, $limit), count($rows) > $limit];
        };
        $newer = false;
        if (isset($marks['after'])) {
            [$rows, $newer] = $page(' AND m.id>?', [$marks['after']], 'ASC', CHAT_PAGE);
            out(['messages' => $rows, 'more' => true, 'newer' => $newer, 'rev' => $rev, 'rights' => $rights]);
        }
        if (isset($marks['around'])) {
            [$old, $more] = $page(' AND m.id<=?', [$marks['around']], 'DESC', CHAT_PAGE / 2);
            [$new, $newer] = $page(' AND m.id>?', [$marks['around']], 'ASC', CHAT_PAGE / 2);
            out(['messages' => [...array_reverse($old), ...$new], 'more' => $more, 'newer' => $newer, 'rev' => $rev, 'rights' => $rights]);
        }
        [$rows, $more] = isset($marks['before']) ? $page(' AND m.id<?', [$marks['before']], 'DESC', CHAT_PAGE) : $page('', [], 'DESC', CHAT_PAGE);
        out(['messages' => array_reverse($rows), 'more' => $more, 'newer' => false, 'rev' => $rev, 'rights' => $rights]);

    case 'chat_sync':
        $since = $in['rev'] ?? null;
        if (!is_int($since) || $since < 0) out(['error' => 'bad_request'], 400);
        $rev = tusChatRev($db, $key);
        $rows = $rev > $since ? tusChatLoad($db, $u, 'm.room_key=? AND m.rev>?', [$key, $since], 'ORDER BY m.rev LIMIT 200') : [];
        if (count($rows) === 200) $rev = end($rows)['rev'];
        $people = tusChatPeople($db, $key);
        $typing = v2query($db, 'SELECT user_id FROM chat_typing WHERE room_key=? AND user_id<>? AND until_at>?', [$key, $u, time()])->fetchAll(PDO::FETCH_COLUMN);
        out(['messages' => $rows, 'rev' => $rev, 'rights' => $rights, 'people' => $people,
            'typing' => array_values(array_intersect(array_column($people, 'id'), array_map('intval', $typing))),
            'pins' => tusChatBrief($db, 'm.room_key=? AND m.pinned_at IS NOT NULL', [$key], 'ORDER BY m.pinned_at DESC,m.id DESC LIMIT 20')]);

    case 'chat_read':
        $last = $in['last_id'] ?? null;
        if (!is_int($last) || $last < 1 || !v2query($db, 'SELECT 1 FROM chat_messages WHERE room_key=? AND id=?', [$key, $last])->fetchColumn()) out(['error' => 'bad_request'], 400);
        v2query($db, 'INSERT INTO chat_reads(user_id,room_key,last_id,delivered_id) VALUES(?,?,?,?)
            ON DUPLICATE KEY UPDATE last_id=GREATEST(last_id,VALUES(last_id)),delivered_id=GREATEST(delivered_id,VALUES(delivered_id))', [$u, $key, $last, $last]);
        out(['ok' => true]);

    case 'chat_send':
        $need('write');
        $client = tusChatUuid($in['client_id'] ?? null);
        $files = $in['files'] ?? [];
        if (!is_array($files) || count($files) > CHAT_MAX_FILES) out(['error' => 'invalid_files'], 400);
        $files = array_values(array_unique(array_map('tusChatId', $files)));
        $body = $files && trim(is_string($in['body'] ?? null) ? $in['body'] : '') === '' ? '' : v2text($in, 'body', 4000);
        if ($old = tusChatExisting($db, $u, $client)) {
            if ($old['room_key'] !== $key || ($old['body'] !== $body && $old['edited_at'] === null && $old['deleted_at'] === null)) out(['error' => 'conflict'], 409);
            out(['id' => (int)$old['id']]);
        }
        $reply = $in['reply_to'] ?? null;
        if ($files) $need('attach');
        $db->beginTransaction();
        if ($reply !== null) $reply = (int)tusChatMessage($db, $key, $reply)['id'];
        // Only your own finished uploads can be attached here. Files reach other rooms through chat_forward.
        if ($files && count(v2query($db, 'SELECT id FROM chat_files WHERE owner_id=? AND ready=1 AND id IN (' . tusChatMarks($files) . ') LOCK IN SHARE MODE',
            [$u, ...$files])->fetchAll(PDO::FETCH_COLUMN)) !== count($files)) out(['error' => 'invalid_files'], 400);
        [$id, $created] = tusChatInsert($db, $u, $key, $body, $client, $files, $reply, false);
        if ($created) foreach (tusChatMentions($db, $key, $id, $u, $body) as $person)
            v2notify($db, $person, 'chat_mention', ['room' => $key, 'message_id' => $id, 'title' => $room['title']]);
        v2query($db, 'DELETE FROM chat_typing WHERE room_key=? AND user_id=?', [$key, $u]);
        $db->commit();
        out(['id' => $id]);

    case 'chat_edit':
        $need('write');
        $db->beginTransaction();
        $rev = tusChatBump($db, $key);
        $message = tusChatMessage($db, $key, $in['message_id'] ?? null, 'FOR UPDATE'); $id = (int)$message['id'];
        if ((int)$message['sender_id'] !== $u || (int)$message['forwarded']) out(['error' => 'forbidden'], 403);
        $hasFile = v2query($db, 'SELECT 1 FROM chat_message_files WHERE message_id=? LIMIT 1', [$id])->fetchColumn();
        $body = $hasFile && ($in['body'] ?? null) === '' ? '' : v2text($in, 'body', 4000);
        v2query($db, 'UPDATE chat_messages SET body=?,has_link=?,edited_at=UTC_TIMESTAMP(),rev=? WHERE id=?', [$body, tusChatHasLink($body), $rev, $id]);
        tusChatMentions($db, $key, $id, $u, $body);
        $db->commit();
        out(['ok' => true]);

    case 'chat_delete':
        $db->beginTransaction();
        $rev = tusChatBump($db, $key);
        $message = tusChatMessage($db, $key, $in['message_id'] ?? null, 'FOR UPDATE'); $id = (int)$message['id'];
        if ((int)$message['sender_id'] !== $u && !$room['moderate']) out(['error' => 'forbidden'], 403);
        $files = v2query($db, 'SELECT file_id FROM chat_message_files WHERE message_id=?', [$id])->fetchAll(PDO::FETCH_COLUMN);
        foreach (['chat_message_files', 'chat_reactions', 'chat_mentions'] as $table) v2query($db, "DELETE FROM $table WHERE message_id=?", [$id]);
        v2query($db, "UPDATE chat_messages SET body='',has_link=0,deleted_at=UTC_TIMESTAMP(),pinned_at=NULL,pinned_by=NULL,rev=? WHERE id=?", [$rev, $id]);
        // A forwarded copy keeps the bytes alive; otherwise deleting the message deletes the file.
        foreach ($files as $file) v2query($db, 'DELETE FROM chat_files WHERE id=? AND NOT EXISTS (SELECT 1 FROM chat_message_files l WHERE l.file_id=chat_files.id)', [$file]);
        $db->commit();
        out(['ok' => true]);

    case 'chat_react':
        $need('write');
        $emoji = $in['emoji'] ?? null; $on = $in['on'] ?? null;
        if (!in_array($emoji, CHAT_REACTIONS, true) || !is_bool($on)) out(['error' => 'bad_request'], 400);
        $db->beginTransaction();
        $rev = tusChatBump($db, $key);
        $id = (int)tusChatMessage($db, $key, $in['message_id'] ?? null, 'FOR UPDATE')['id'];
        if ($on) v2query($db, 'INSERT IGNORE INTO chat_reactions(message_id,user_id,emoji) VALUES(?,?,?)', [$id, $u, $emoji]);
        else v2query($db, 'DELETE FROM chat_reactions WHERE message_id=? AND user_id=? AND emoji=?', [$id, $u, $emoji]);
        v2query($db, 'UPDATE chat_messages SET rev=? WHERE id=?', [$rev, $id]);
        $db->commit();
        out(['ok' => true]);

    case 'chat_pin':
        $need('pin');
        if (!is_bool($in['on'] ?? null)) out(['error' => 'bad_request'], 400);
        $db->beginTransaction();
        $rev = tusChatBump($db, $key);
        $id = (int)tusChatMessage($db, $key, $in['message_id'] ?? null, 'FOR UPDATE')['id'];
        v2query($db, 'UPDATE chat_messages SET pinned_at=' . ($in['on'] ? 'UTC_TIMESTAMP()' : 'NULL') . ',pinned_by=?,rev=? WHERE id=?', [$in['on'] ? $u : null, $rev, $id]);
        $db->commit();
        out(['ok' => true]);

    case 'chat_mute':
        if (!is_bool($in['muted'] ?? null)) out(['error' => 'bad_request'], 400);
        v2query($db, 'INSERT INTO chat_reads(user_id,room_key,muted) VALUES(?,?,?) ON DUPLICATE KEY UPDATE muted=VALUES(muted)', [$u, $key, $in['muted'] ? 1 : 0]);
        out(['ok' => true]);

    case 'chat_typing':
        $need('write');
        v2query($db, 'INSERT INTO chat_typing(room_key,user_id,until_at) VALUES(?,?,?) ON DUPLICATE KEY UPDATE until_at=VALUES(until_at)', [$key, $u, time() + 7]);
        out(['ok' => true]);

    case 'chat_search':
        $text = '%' . addcslashes(v2text($in, 'query', 100), '\\%_') . '%';
        $before = isset($in['before']) ? tusChatId($in['before']) : PHP_INT_MAX;
        $rows = tusChatBrief($db, 'm.room_key=? AND m.deleted_at IS NULL AND m.id<? AND m.body LIKE ?', [$key, $before, $text], 'ORDER BY m.id DESC LIMIT 31');
        out(['messages' => array_slice($rows, 0, 30), 'more' => count($rows) > 30]);

    case 'chat_media':
        $type = $in['type'] ?? null;
        $before = isset($in['before']) ? tusChatId($in['before']) : PHP_INT_MAX;
        $where = 'm.room_key=? AND m.id<? AND '; $args = [$key, $before];
        if ($type === 'link') $where .= 'm.has_link=1';
        elseif ($type === 'image' || $type === 'file') {
            $where .= 'EXISTS (SELECT 1 FROM chat_message_files l JOIN chat_files c ON c.id=l.file_id WHERE l.message_id=m.id AND c.kind=?)'; $args[] = $type;
        } else out(['error' => 'bad_request'], 400);
        $rows = tusChatLoad($db, $u, $where, $args, 'ORDER BY m.id DESC LIMIT 31');
        out(['messages' => array_slice($rows, 0, 30), 'more' => count($rows) > 30]);
    }
    out(['error' => 'bad_request'], 400);
}

function tusChatList($db, $u) {
    $rooms = tusChatRooms($db, $u);
    if (!$rooms) out(['user_id' => $u, 'rooms' => []]);
    $keys = array_keys($rooms); $in = tusChatMarks($keys);
    $last = []; $reads = []; $unread = [];
    foreach (tusChatBrief($db, "m.id IN (SELECT MAX(id) FROM chat_messages WHERE room_key IN ($in) GROUP BY room_key)", $keys) as $row) $last[$row['room']] = $row;
    foreach (v2query($db, "SELECT room_key,last_id,delivered_id,muted FROM chat_reads WHERE user_id=? AND room_key IN ($in)", [$u, ...$keys])->fetchAll(PDO::FETCH_ASSOC) as $row)
        $reads[$row['room_key']] = $row;
    foreach (v2query($db, "SELECT m.room_key,COUNT(*) AS n,COUNT(x.user_id) AS mentions FROM chat_messages m LEFT JOIN chat_reads r ON r.room_key=m.room_key AND r.user_id=?
        LEFT JOIN chat_mentions x ON x.message_id=m.id AND x.user_id=?
        WHERE m.room_key IN ($in) AND m.sender_id<>? AND m.deleted_at IS NULL AND m.id>COALESCE(r.last_id,0) GROUP BY m.room_key", [$u, $u, ...$keys, $u])->fetchAll(PDO::FETCH_ASSOC) as $row)
        $unread[$row['room_key']] = $row;
    foreach ($rooms as $key => &$room) {
        $room['last'] = $last[$key] ?? null;
        $room['unread'] = (int)($unread[$key]['n'] ?? 0); $room['mentions'] = (int)($unread[$key]['mentions'] ?? 0);
        $room['muted'] = (bool)($reads[$key]['muted'] ?? false); $room['read_id'] = (int)($reads[$key]['last_id'] ?? 0);
        // This device now knows about the message, so its sender sees it as delivered.
        if ($room['last'] && $room['last']['id'] > max((int)($reads[$key]['delivered_id'] ?? 0), $room['read_id']))
            v2query($db, 'INSERT INTO chat_reads(user_id,room_key,delivered_id) VALUES(?,?,?) ON DUPLICATE KEY UPDATE delivered_id=GREATEST(delivered_id,VALUES(delivered_id))',
                [$u, $key, $room['last']['id']]);
    }
    unset($room);
    out(['user_id' => $u, 'rooms' => array_values($rooms)]);
}

// Pictures of private-chat peers, or of one room's participants and past senders.
function tusChatAvatars($db, $u, $in) {
    $wanted = $in['user_ids'] ?? null;
    if (!is_array($wanted) || count($wanted) > 50) out(['error' => 'bad_request'], 400);
    $wanted = array_values(array_unique(array_filter($wanted, 'is_int')));
    if (!$wanted) out(['avatars' => (object)[]]);
    if (isset($in['room'])) {
        $key = tusChatAccess($db, $u, $in['room'])['key'];
        $allowed = array_column(tusChatPeople($db, $key), 'id');
        array_push($allowed, ...array_map('intval', v2query($db, 'SELECT DISTINCT sender_id FROM chat_messages WHERE room_key=? AND sender_id IN (' . tusChatMarks($wanted) . ')',
            [$key, ...$wanted])->fetchAll(PDO::FETCH_COLUMN)));
    } else $allowed = array_filter($wanted, fn($id) => $id === $u || tusChatRooms($db, $u, 'direct:' . min($u, $id) . ':' . max($u, $id)));
    $wanted = array_values(array_intersect($wanted, $allowed)); $avatars = [];
    if ($wanted) foreach (v2query($db, 'SELECT user_id,image FROM user_avatars WHERE user_id IN (' . tusChatMarks($wanted) . ')', $wanted)->fetchAll(PDO::FETCH_ASSOC) as $row)
        $avatars[$row['user_id']] = base64_encode($row['image']);
    out(['avatars' => (object)$avatars]);
}

// Copies one message to other rooms. The copy never says who wrote it or where it came from.
function tusChatForward($db, $u, $in) {
    $source = tusChatAccess($db, $u, $in['room'] ?? null)['key'];
    $targets = $in['targets'] ?? null; $plan = [];
    if (!is_array($targets) || !$targets || count($targets) > CHAT_MAX_TARGETS) out(['error' => 'bad_request'], 400);
    foreach ($targets as $target) {
        if (!is_array($target)) out(['error' => 'bad_request'], 400);
        $room = tusChatAccess($db, $u, $target['room'] ?? null, 'write');
        $plan[$room['key']] = [$room, tusChatUuid($target['client_id'] ?? null)];
    }
    if (count($plan) !== count($targets)) out(['error' => 'bad_request'], 400);
    ksort($plan); // One lock order for every request.
    $db->beginTransaction(); $ids = [];
    $message = tusChatMessage($db, $source, $in['message_id'] ?? null, 'LOCK IN SHARE MODE');
    $files = v2query($db, 'SELECT file_id FROM chat_message_files WHERE message_id=? ORDER BY position LOCK IN SHARE MODE', [$message['id']])->fetchAll(PDO::FETCH_COLUMN);
    foreach ($plan as $key => [$room, $client]) {
        if ($files && !$room['attach']) out(['error' => 'forbidden'], 403);
        if ($old = tusChatExisting($db, $u, $client)) {
            if ($old['room_key'] !== $key) out(['error' => 'conflict'], 409);
            $ids[$key] = (int)$old['id'];
        } else [$ids[$key]] = tusChatInsert($db, $u, $key, $message['body'], $client, $files, null, true);
    }
    $db->commit();
    out(['ids' => $ids]);
}
