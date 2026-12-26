<?php
// Chat files are stored in the database in chunks. Nothing is written to a public folder, and each
// download rechecks the caller's access to the message that carries the file.
const CHAT_CHUNK = 524288;
const CHAT_MAX_BYTES = 10485760;
const CHAT_DAILY_BYTES = 104857600;
const CHAT_TYPES = [
    'jpg' => 'image/jpeg', 'jpeg' => 'image/jpeg', 'png' => 'image/png', 'gif' => 'image/gif', 'webp' => 'image/webp',
    'pdf' => 'application/pdf', 'txt' => 'text/plain', 'csv' => 'text/csv', 'zip' => 'application/zip',
    'doc' => 'application/msword', 'xls' => 'application/vnd.ms-excel', 'ppt' => 'application/vnd.ms-powerpoint',
    'docx' => 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'xlsx' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'pptx' => 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
];

function tusChatFileName($in) {
    $name = v2text($in, 'name', 190);
    // Control and direction characters can disguise an extension.
    if (in_array($name, ['.', '..'], true) || strpbrk($name, '/\\') !== false || preg_match('/[[:cntrl:]\x{202A}-\x{202E}\x{2066}-\x{2069}]/u', $name)) out(['error' => 'invalid_name'], 400);
    if (!isset(CHAT_TYPES[strtolower(pathinfo($name, PATHINFO_EXTENSION))])) out(['error' => 'invalid_type'], 400);
    return $name;
}
// Compares the content with the extension. Returns [mime, kind, width, height], or null when they disagree.
function tusChatInspect($name, $bytes) {
    $ext = strtolower(pathinfo($name, PATHINFO_EXTENSION)); $mime = CHAT_TYPES[$ext];
    if (str_starts_with($mime, 'image/')) {
        $info = @getimagesizefromstring($bytes);
        if (!$info || $info['mime'] !== $mime || $info[0] < 1 || $info[1] < 1 || $info[0] * $info[1] > 50000000) return null;
        return [$mime, 'image', $info[0], $info[1]];
    }
    $starts = fn(...$list) => (bool)array_filter($list, fn($s) => str_starts_with($bytes, $s));
    $ok = match ($ext) {
        'pdf' => $starts('%PDF-'),
        'zip' => $starts("PK\x03\x04", "PK\x05\x06"),
        'docx', 'xlsx', 'pptx' => $starts("PK\x03\x04") && str_contains($bytes, '[Content_Types].xml'),
        'doc', 'xls', 'ppt' => $starts("\xD0\xCF\x11\xE0\xA1\xB1\x1A\xE1"),
        default => $starts("\xFF\xFE", "\xFE\xFF") || !str_contains($bytes, "\0"),
    };
    return $ok ? [$mime, 'file', null, null] : null;
}
function tusChatThumb($encoded) {
    if (!is_string($encoded) || $encoded === '' || strlen($encoded) > 90000) return null;
    $bytes = base64_decode($encoded, true); $info = $bytes ? @getimagesizefromstring($bytes) : false;
    return $info && $info[2] === IMAGETYPE_JPEG && $info[0] <= 480 && $info[1] <= 480 ? $bytes : null;
}

function tusChatFilesDispatch($db, $u, $in, $act) {
    if (!in_array($act, ['chat_upload_start', 'chat_upload_chunk', 'chat_upload_finish', 'chat_upload_cancel', 'chat_file', 'chat_thumbs'], true)) return;
    if ($act === 'chat_file' || $act === 'chat_thumbs') tusChatFileRead($db, $u, $in, $act);

    if ($act === 'chat_upload_start') {
        tusChatAccess($db, $u, $in['room'] ?? null, 'attach');
        $key = tusChatUuid($in['upload_key'] ?? null); $name = tusChatFileName($in); $size = $in['size'] ?? null;
        if (!is_int($size) || $size < 1) out(['error' => 'invalid_size'], 400);
        if ($size > CHAT_MAX_BYTES) out(['error' => 'too_big'], 413);
        $find = fn() => v2query($db, 'SELECT id,filename,size,ready FROM chat_files WHERE owner_id=? AND upload_key=?', [$u, $key])->fetch(PDO::FETCH_ASSOC);
        if (!($file = $find())) {
            v2query($db, 'DELETE FROM chat_files WHERE owner_id=? AND created_at<NOW()-INTERVAL 1 DAY
                AND NOT EXISTS (SELECT 1 FROM chat_message_files l WHERE l.file_id=chat_files.id)', [$u]);
            $used = (int)v2query($db, 'SELECT COALESCE(SUM(size),0) FROM chat_files WHERE owner_id=? AND created_at>NOW()-INTERVAL 1 DAY', [$u])->fetchColumn();
            if ($used + $size > CHAT_DAILY_BYTES) out(['error' => 'quota'], 429);
            v2query($db, 'INSERT INTO chat_files(owner_id,upload_key,filename,size) VALUES(?,?,?,?) ON DUPLICATE KEY UPDATE id=id', [$u, $key, $name, $size]);
            $file = $find();
        }
        if ($file['filename'] !== $name || (int)$file['size'] !== $size) out(['error' => 'conflict'], 409);
        $next = (int)v2query($db, 'SELECT COUNT(*) FROM chat_file_chunks WHERE file_id=?', [$file['id']])->fetchColumn();
        out(['file_id' => (int)$file['id'], 'chunk' => CHAT_CHUNK, 'next' => $next, 'ready' => (bool)$file['ready']]);
    }

    $id = tusChatId($in['file_id'] ?? null);
    $db->beginTransaction();
    $file = v2query($db, 'SELECT id,filename,size,ready,kind FROM chat_files WHERE id=? AND owner_id=? FOR UPDATE', [$id, $u])->fetch(PDO::FETCH_ASSOC);
    if (!$file) out(['error' => 'not_found'], 404);
    $size = (int)$file['size']; $count = intdiv($size + CHAT_CHUNK - 1, CHAT_CHUNK);

    if ($act === 'chat_upload_cancel') {
        if (v2query($db, 'SELECT 1 FROM chat_message_files WHERE file_id=? LIMIT 1', [$id])->fetchColumn()) out(['error' => 'conflict'], 409);
        v2query($db, 'DELETE FROM chat_files WHERE id=?', [$id]);
        $db->commit();
        out(['ok' => true]);
    }
    if ($act === 'chat_upload_chunk') {
        $seq = $in['seq'] ?? null; $data = $in['data'] ?? null;
        if ($file['ready']) out(['error' => 'conflict'], 409);
        // Chunks arrive in order, so the count of stored rows is where a broken upload resumes.
        $next = (int)v2query($db, 'SELECT COUNT(*) FROM chat_file_chunks WHERE file_id=?', [$id])->fetchColumn();
        if (!is_int($seq) || $seq < 0 || $seq >= $count || $seq > $next || !is_string($data)) out(['error' => 'invalid_chunk'], 400);
        $bytes = base64_decode($data, true);
        if ($bytes === false || strlen($bytes) !== min(CHAT_CHUNK, $size - $seq * CHAT_CHUNK)) out(['error' => 'invalid_chunk'], 400);
        $save = $db->prepare('INSERT INTO chat_file_chunks(file_id,seq,data) VALUES(?,?,?) ON DUPLICATE KEY UPDATE data=VALUES(data)');
        $save->bindValue(1, $id, PDO::PARAM_INT); $save->bindValue(2, $seq, PDO::PARAM_INT); $save->bindValue(3, $bytes, PDO::PARAM_LOB);
        $save->execute();
        $db->commit();
        out(['next' => max($next, $seq + 1)]);
    }
    // chat_upload_finish: nobody can attach the file until its real content has been checked.
    if (!$file['ready']) {
        $bytes = '';
        for ($seq = 0; $seq < $count; $seq++) $bytes .= (string)v2query($db, 'SELECT data FROM chat_file_chunks WHERE file_id=? AND seq=?', [$id, $seq])->fetchColumn();
        if (strlen($bytes) !== $size) out(['error' => 'incomplete'], 409);
        $type = tusChatInspect($file['filename'], $bytes);
        if (!$type) {
            v2query($db, 'DELETE FROM chat_files WHERE id=?', [$id]);
            $db->commit();
            out(['error' => 'invalid_type'], 400);
        }
        $save = $db->prepare('UPDATE chat_files SET mime=?,kind=?,width=?,height=?,thumb=?,ready=1 WHERE id=?');
        foreach ([$type[0], $type[1], $type[2], $type[3]] as $i => $value) $save->bindValue($i + 1, $value, $value === null ? PDO::PARAM_NULL : PDO::PARAM_STR);
        $thumb = $type[1] === 'image' ? tusChatThumb($in['thumb'] ?? null) : null;
        $save->bindValue(5, $thumb, $thumb === null ? PDO::PARAM_NULL : PDO::PARAM_LOB); $save->bindValue(6, $id, PDO::PARAM_INT);
        $save->execute();
        $file['kind'] = $type[1];
    }
    $db->commit();
    out(['file_id' => $id, 'kind' => $file['kind']]);
}

function tusChatFileRead($db, $u, $in, $act) {
    $room = tusChatAccess($db, $u, $in['room'] ?? null);
    $from = 'FROM chat_message_files l JOIN chat_messages m ON m.id=l.message_id AND m.room_key=? AND m.deleted_at IS NULL JOIN chat_files c ON c.id=l.file_id AND c.ready=1';
    if ($act === 'chat_thumbs') {
        $ids = $in['file_ids'] ?? null; $thumbs = [];
        if (!is_array($ids) || !$ids || count($ids) > 20) out(['error' => 'bad_request'], 400);
        $ids = array_values(array_map('tusChatId', $ids));
        foreach (v2query($db, "SELECT DISTINCT c.id,c.thumb $from WHERE c.thumb IS NOT NULL AND c.id IN (" . tusChatMarks($ids) . ')', [$room['key'], ...$ids])->fetchAll(PDO::FETCH_ASSOC) as $row)
            $thumbs[$row['id']] = base64_encode($row['thumb']);
        out(['thumbs' => (object)$thumbs]);
    }
    $id = tusChatId($in['file_id'] ?? null); $seq = $in['seq'] ?? 0;
    if (!is_int($seq) || $seq < 0) out(['error' => 'bad_request'], 400);
    $file = v2query($db, "SELECT c.id,c.filename,c.mime,c.size $from WHERE m.id=? AND c.id=?", [$room['key'], tusChatId($in['message_id'] ?? null), $id])->fetch(PDO::FETCH_ASSOC);
    $data = $file ? v2query($db, 'SELECT data FROM chat_file_chunks WHERE file_id=? AND seq=?', [$id, $seq])->fetchColumn() : false;
    if ($data === false) out(['error' => 'not_found'], 404);
    out(['name' => $file['filename'], 'mime' => $file['mime'], 'size' => (int)$file['size'], 'chunks' => intdiv((int)$file['size'] + CHAT_CHUNK - 1, CHAT_CHUNK), 'data' => base64_encode($data)]);
}
