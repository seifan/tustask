<?php
// Run once per minute via the host scheduler.
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require __DIR__.'/config.php';
require __DIR__.'/reminders.php';

require_once __DIR__.'/lib/database.php';
require_once __DIR__.'/lib/session.php';
require_once __DIR__.'/lib/retention.php';

function pushBase64($value) {
    return rtrim(strtr(base64_encode($value),'+/','-_'),'=');
}
function pushToken($host,$contact,$key) {
    $claims=pushBase64(json_encode(['alg'=>'ES256','typ'=>'JWT'])).'.'.pushBase64(json_encode([
        'aud'=>'https://'.$host,'exp'=>time()+3600,'sub'=>$contact
    ]));
    if (!openssl_sign($claims,$der,$key,OPENSSL_ALGO_SHA256) || strlen($der)<8
        || $der[0]!=="\x30" || ord($der[1])!==strlen($der)-2) {
        throw new RuntimeException('Invalid push signature');
    }
    // P-256 DER signatures use short lengths. JOSE uses two fixed-width integers.
    $offset=2;$raw='';
    for($i=0;$i<2;$i++){
        if (($der[$offset]??'')!=="\x02") throw new RuntimeException('Invalid push signature');
        $length=ord($der[$offset+1]);
        $value=ltrim(substr($der,$offset+2,$length),"\0");
        if ($length<1 || strlen($value)>32) throw new RuntimeException('Invalid push signature');
        $raw.=str_pad($value,32,"\0",STR_PAD_LEFT);
        $offset+=2+$length;
    }
    if ($offset!==strlen($der)) throw new RuntimeException('Invalid push signature');
    return $claims.'.'.pushBase64($raw);
}

$public=reminderPushKey();
if (!$public) { fwrite(STDERR,"Web Push is not configured.\n"); exit(1); }
$key=openssl_pkey_get_private(PUSH_PRIVATE_KEY);
$curve=$key?openssl_pkey_get_details($key)['ec']??[]:[];
if (($curve['curve_name']??'')!=='prime256v1' || pushBase64("\x04".
       str_pad($curve['x'],32,"\0",STR_PAD_LEFT).str_pad($curve['y'],32,"\0",STR_PAD_LEFT))!==$public) {
    fwrite(STDERR,"VAPID key pair does not match.\n"); exit(1);
}
$db=viraConnect();
if (!(int)v2query($db,'SELECT GET_LOCK(?,0)',['viratask-reminders-'.substr(hash('sha256',DB_NAME),0,40)])->fetchColumn()) exit;
// Expired sessions lose their push subscriptions through the cleanup below.
viraPruneAuthState($db);
v2query($db,'DELETE s FROM reminder_subscriptions s LEFT JOIN tokens t ON t.hash=s.session_hash AND t.user_id=s.user_id WHERE t.hash IS NULL');
// Old notifications, past reminder jobs and finished invitations, once an hour.
try { if (viraPruneDue($db)) viraPruneStaleData($db, 20); }
catch (Throwable $e) { viraLogFailure($e, 'prune', bin2hex(random_bytes(8))); }
$pending=v2query($db,"SELECT j.user_id,j.task_key,j.due_at,s.endpoint_hash,s.endpoint
    FROM reminder_jobs j JOIN reminder_subscriptions s ON s.user_id=j.user_id
    JOIN tokens t ON t.hash=s.session_hash AND t.user_id=s.user_id
    LEFT JOIN reminder_deliveries d ON d.user_id=j.user_id AND d.task_key=j.task_key AND d.due_at=j.due_at AND d.endpoint_hash=s.endpoint_hash
    WHERE j.due_at<=UTC_TIMESTAMP() AND j.due_at>=UTC_TIMESTAMP()-INTERVAL 1 DAY
      AND (d.endpoint_hash IS NULL OR d.retry_at<=UTC_TIMESTAMP())
    ORDER BY j.due_at LIMIT 100")->fetchAll(PDO::FETCH_ASSOC);
$webTokens=[];
foreach ($pending as $job) {
    $host=reminderPushHost($job['endpoint']);
    if (!$host) continue;
    $ids=[$job['user_id'],$job['task_key'],$job['due_at'],$job['endpoint_hash']];
    if (!v2query($db,'SELECT 1 FROM reminder_jobs j JOIN reminder_subscriptions s ON s.user_id=j.user_id
        JOIN tokens t ON t.hash=s.session_hash AND t.user_id=s.user_id
        WHERE j.user_id=? AND j.task_key=? AND j.due_at=? AND s.endpoint_hash=?',$ids)->fetchColumn()) continue;
    $jwt=$webTokens[$host]??=pushToken($host,PUSH_SUBJECT,$key);
    $context=stream_context_create(['http'=>[
        'method'=>'POST','header'=>"Authorization: vapid t=$jwt, k=$public\r\nTTL: 3600\r\nContent-Length: 0",
        'content'=>'','follow_location'=>0,'ignore_errors'=>true,'timeout'=>5,
    ]]);
    $http_response_header=[];
    @file_get_contents($job['endpoint'],false,$context,0,1);
    preg_match('/^HTTP\/\S+ (\d{3})/', $http_response_header[0]??'', $status);
    $code=(int)($status[1]??0);
    if (in_array($code,[404,410],true)) {
        v2query($db,'DELETE FROM reminder_subscriptions WHERE endpoint_hash=?',[$job['endpoint_hash']]);
        continue;
    }
    // A concurrent edit can remove the job. The SELECT then inserts nothing.
    v2query($db,'INSERT INTO reminder_deliveries(user_id,task_key,due_at,endpoint_hash,retry_at)
        SELECT j.user_id,j.task_key,j.due_at,s.endpoint_hash,? FROM reminder_jobs j
        JOIN reminder_subscriptions s ON j.user_id=s.user_id
        WHERE j.user_id=? AND j.task_key=? AND j.due_at=? AND s.endpoint_hash=?
        ON DUPLICATE KEY UPDATE retry_at=VALUES(retry_at)',
        [($code>=200&&$code<300)?null:gmdate('Y-m-d H:i:s',time()+300),...$ids]);
}
