<?php
// Called only through api.php. Sessions belong to the authenticated user.
function focusDispatch($db, $in, $act) {
    if ($act !== 'focus_record' && $act !== 'focus_list' && $act !== 'focus_report') return;
    $user = auth($db, $in);
    if ($act === 'focus_report') {
        // Only this user's completed personal/free focus sessions, bounded by the chosen time range.
        $from = $in['from'] ?? null;
        $to = $in['to'] ?? null;
        foreach ([$from,$to] as $value) {
            if ($value !== null && (!is_int($value) || $value < 0 || $value > 4102444800000))
                out(['error'=>'invalid_focus_range'],400);
        }
        if ($from !== null && $to !== null && $from >= $to) out(['error'=>'invalid_focus_range'],400);
        $where = "user_id=? AND phase='focus' AND context_kind IN ('personal','free')";
        $params = [$user];
        if ($from !== null) { $where .= ' AND ended_at>=?'; $params[]=$from; }
        if ($to !== null) { $where .= ' AND ended_at<?'; $params[]=$to; }
        $rows = v2query($db, "SELECT session_id,phase,ended_at,duration_seconds,context_kind FROM focus_sessions WHERE $where ORDER BY ended_at DESC LIMIT 5001", $params)->fetchAll(PDO::FETCH_ASSOC);
        $truncated=count($rows)>5000;
        if ($truncated) array_pop($rows);
        out(['sessions'=>$rows,'truncated'=>$truncated]);
    }
    if ($act === 'focus_list') {
        $rows = v2query($db, 'SELECT session_id,phase,started_at,ended_at,duration_seconds,context_kind,personal_task_id,project_id,task_id FROM focus_sessions WHERE user_id=? ORDER BY ended_at DESC LIMIT 100', [$user])->fetchAll(PDO::FETCH_ASSOC);
        out(['sessions'=>$rows]);
    }
    $id = $in['session_id'] ?? '';
    $phase = $in['phase'] ?? '';
    $started = $in['started_at'] ?? null;
    $ended = $in['ended_at'] ?? null;
    $seconds = $in['duration_seconds'] ?? null;
    $limits = ['focus'=>10800, 'short'=>3600, 'long'=>7200];
    if (!is_string($id) || !preg_match('/^[a-zA-Z0-9_-]{16,80}$/D', $id) ||
        !is_string($phase) || !isset($limits[$phase]) || !is_int($seconds) ||
        $seconds < 60 || $seconds > $limits[$phase] || $seconds % 60 !== 0 ||
        !is_int($started) || !is_int($ended) || $started < 946684800000 ||
        $ended < $started || $ended > (int)(microtime(true)*1000)+300000 ||
        $ended-$started+1000 < $seconds*1000) out(['error'=>'invalid_focus'], 400);
    $existing = v2query($db, 'SELECT session_id FROM focus_sessions WHERE user_id=? AND session_id=?', [$user,$id])->fetchColumn();
    if ($existing) out(['ok'=>true]);
    $kind = $in['context_kind'] ?? 'free';
    $personal = null; $project = null; $task = null;
    if (!in_array($kind, ['free','personal','project'], true) || ($phase !== 'focus' && $kind !== 'free'))
        out(['error'=>'invalid_focus'], 400);
    if ($kind === 'personal') {
        $personal = $in['personal_task_id'] ?? '';
        if (!is_string($personal) || !preg_match('/^[a-zA-Z0-9:_-]{1,190}$/D', $personal))
            out(['error'=>'invalid_focus'], 400);
    } elseif ($kind === 'project') {
        $project = $in['project_id'] ?? null; $task = $in['task_id'] ?? null;
        if (!is_int($project) || !is_int($task) || $project < 1 || $task < 1)
            out(['error'=>'invalid_focus'], 400);
        if (!v2role($db, $project, $user) ||
            !v2activeTask($db,$project,$task))
            out(['error'=>'forbidden'], 403);
    }
    v2query($db, 'INSERT INTO focus_sessions(user_id,session_id,phase,started_at,ended_at,duration_seconds,context_kind,personal_task_id,project_id,task_id) VALUES(?,?,?,?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE session_id=VALUES(session_id)',
        [$user,$id,$phase,$started,$ended,$seconds,$kind,$personal,$project,$task]);
    out(['ok'=>true]);
}
