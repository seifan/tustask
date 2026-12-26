<?php
function reminderPushKey() {
    return defined('PUSH_PUBLIC_KEY') && defined('PUSH_PRIVATE_KEY') && defined('PUSH_SUBJECT')
        && preg_match('/^[A-Za-z0-9_-]{87}$/D', PUSH_PUBLIC_KEY) ? PUSH_PUBLIC_KEY : '';
}

function reminderPushHost($endpoint) {
    if (!is_string($endpoint) || strlen($endpoint)>2048 || preg_match('/[\x00-\x20\x7f\\\\]/', $endpoint)) return null;
    $url = parse_url($endpoint);
    if (!$url || ($url['scheme']??'')!=='https' || isset($url['user']) || isset($url['pass'])
        || isset($url['fragment']) || (isset($url['port']) && $url['port']!==443) || empty($url['path'])) return null;
    $host = strtolower($url['host']??'');
    return in_array($host,['fcm.googleapis.com','updates.push.services.mozilla.com'],true)
        || preg_match('/^[a-z0-9.-]+\.push\.apple\.com$/D',$host) ? $host : null;
}

function reminderDispatch($db,$input,$action) {
    if (!in_array($action,['reminder_config','reminder_subscribe','reminder_subscription'],true)) return;
    $user=auth($db,$input);
    $key=reminderPushKey();
    if ($action==='reminder_config') out(['public_key'=>$key]);
    $endpoint=$input['endpoint']??null;
    if (!$key || !reminderPushHost($endpoint)) out(['error'=>'push_unavailable'],400);
    $hash=hash('sha256',$endpoint);
    $session=hash('sha256',$input['token']);
    if ($action==='reminder_subscription') {
        out(['active'=>(bool)v2query($db,'SELECT 1 FROM reminder_subscriptions WHERE endpoint_hash=? AND session_hash=? AND user_id=?',[$hash,$session,$user])->fetchColumn()]);
    }
    $zone=$input['time_zone']??'';
    if (!is_string($zone) || !in_array($zone,DateTimeZone::listIdentifiers(DateTimeZone::ALL_WITH_BC),true)) $zone='UTC';
    $db->beginTransaction();
    $saved=v2query($db,'SELECT body FROM userdata WHERE user_id=? FOR UPDATE',[$user])->fetchColumn();
    v2query($db,'INSERT INTO reminder_subscriptions(endpoint_hash,user_id,session_hash,endpoint) VALUES(?,?,?,?)
        ON DUPLICATE KEY UPDATE user_id=VALUES(user_id),session_hash=VALUES(session_hash),endpoint=VALUES(endpoint)',[$hash,$user,$session,$endpoint]);
    $snapshot=$saved?json_decode($saved,true):null;
    if (is_array($snapshot)) reminderSync($db,$user,$snapshot,new DateTimeZone($zone));
    $db->commit();
    out(['ok'=>true]);
}

// Called inside the same transaction that writes the personal task snapshot.
function reminderSync($db,$user,$tasks,$fallbackZone=null) {
    $wanted=[];
    foreach ($tasks as $task) {
        if (!is_array($task) || ($task['status']??'')==='done' || empty($task['reminderAt']) || !is_string($task['id']??null)) continue;
        $utc=$task['reminderUtc']??'';
        $seen=($task['remindedAt']??null)===$task['reminderAt'];
        $all=$task['reminderUtcs']??null;
        // An older client edits reminderUtc only, so a list that does not start with it is stale.
        $several=is_array($all) && is_string($utc) && $utc!=='' && ($all[0]??null)===$utc;
        if ($seen && !$several) continue;
        if ($utc==='' && $fallbackZone && is_string($task['reminderAt'])
            && preg_match('/^\d{4}-\d\d-\d\dT\d\d:\d\d$/D',$task['reminderAt'])) {
            $local=DateTimeImmutable::createFromFormat('!Y-m-d\TH:i',$task['reminderAt'],$fallbackZone);
            if ($local&&$local->format('Y-m-d\TH:i')===$task['reminderAt']) $utc=$local->setTimezone(new DateTimeZone('UTC'))->format('Y-m-d\TH:i:s\Z');
        }
        $hash=hash('sha256',$task['id']);
        $after=is_string($task['remindedUtc']??null)?$task['remindedUtc']:($seen?$utc:'');
        foreach ($several?array_slice($all,0,10):[$utc] as $moment) {
            if (!is_string($moment) || !preg_match('/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/D',$moment)) continue;
            if ($several && $moment<=$after) continue;
            $date=DateTimeImmutable::createFromFormat('!Y-m-d\TH:i:s',substr($moment,0,19),new DateTimeZone('UTC'));
            if (!$date || $date->format('Y-m-d\TH:i:s')!==substr($moment,0,19)) continue;
            $wanted[$hash][$date->format('Y-m-d H:i:s')]=true;
        }
    }
    $existing=v2query($db,'SELECT task_key,due_at FROM reminder_jobs WHERE user_id=?',[$user])->fetchAll(PDO::FETCH_ASSOC);
    foreach ($existing as $row) {
        $hash=$row['task_key'];
        if (isset($wanted[$hash][$row['due_at']])) unset($wanted[$hash][$row['due_at']]);
        else v2query($db,'DELETE FROM reminder_jobs WHERE user_id=? AND task_key=? AND due_at=?',[$user,$hash,$row['due_at']]);
    }
    foreach ($wanted as $hash=>$dates) foreach (array_keys($dates) as $date) {
        if ($date>gmdate('Y-m-d H:i:s',time()-60)) v2query($db,'INSERT INTO reminder_jobs VALUES(?,?,?)',[$user,$hash,$date]);
    }
}
