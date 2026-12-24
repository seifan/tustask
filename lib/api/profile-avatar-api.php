<?php
// Called only through api.php. Avatar operations are scoped to the authenticated user.
function tusAvatarDispatch($db, $in, $act) {
    if (!in_array($act, ['avatar_get', 'avatar_set', 'avatar_remove'], true)) return;
    $uid = auth($db, $in);
    if ($act === 'avatar_get') {
        $q = $db->prepare('SELECT image FROM user_avatars WHERE user_id=?');
        $q->execute([$uid]);
        $image = $q->fetchColumn();
        out(['avatar' => $image === false ? null : base64_encode($image)]);
    }
    if ($act === 'avatar_remove') {
        $db->prepare('DELETE FROM user_avatars WHERE user_id=?')->execute([$uid]);
        out(['avatar'=>null]);
    }
    $encoded = $in['avatar'] ?? null;
    if (!is_string($encoded) || strlen($encoded) > 160000 || strlen($encoded) === 0)
        out(['error'=>'invalid_avatar'],400);
    $binary = base64_decode($encoded,true);
    if ($binary === false || strlen($binary)>120000 || strlen($binary)<100)
        out(['error'=>'invalid_avatar'],400);
    $info = @getimagesizefromstring($binary);
    if (!$info || $info[0]!==256 || $info[1]!==256 || $info[2]!==IMAGETYPE_JPEG)
        out(['error'=>'invalid_avatar'],400);
    // Store bytes privately; never trust an uploaded filename or publish executable files.
    $q = $db->prepare('INSERT INTO user_avatars(user_id,image) VALUES(?,?) ON DUPLICATE KEY UPDATE image=VALUES(image)');
    $q->bindValue(1,$uid,PDO::PARAM_INT);
    $q->bindValue(2,$binary,PDO::PARAM_LOB);
    $q->execute();
    out(['avatar'=>base64_encode($binary)]);
}
