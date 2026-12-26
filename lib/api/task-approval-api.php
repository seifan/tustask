<?php
// Approval state is separate from execution status so dependencies and existing reports share one completion model.
function approvalConfig($db, $project) {
    $json = v2query($db,'SELECT configuration FROM project_approval_workflows WHERE project_id=?',[$project])->fetchColumn();
    return $json ? json_decode($json,true,512,JSON_THROW_ON_ERROR)
        : ['enabled'=>false,'reviewer_id'=>null,'phases'=>[],'stages'=>[],'statuses'=>[],'approve'=>'done','reject'=>'doing'];
}

function approvalRequired($config, $phase, $task=null) {
    return $config['enabled'] && (in_array((int)$phase,$config['phases'],true) ||
        ($task!==null && in_array((int)$task,$config['stages']??[],true)));
}

function approvalLatest($db,$task) {
    return v2query($db,'SELECT * FROM project_task_reviews WHERE task_id=? ORDER BY id DESC LIMIT 1',
        [$task])->fetch(PDO::FETCH_ASSOC) ?: null;
}

function approvalPassed($review) {
    if (!$review || $review['consumed_at'] || $review['decision']!=='approved') return false;
    $routes=is_array($review['routes'])?$review['routes']:json_decode($review['routes'],true,512,JSON_THROW_ON_ERROR);
    return $routes['approve']!=='done';
}

function approvalDecorate($db,$tasks) {
    if (!$tasks) return [];
    $projects=array_values(array_unique(array_column($tasks,'project_id')));
    $ids=array_column($tasks,'id');
    $workflows=[];
    foreach ($projects as $project) $workflows[$project]=approvalConfig($db,$project);
    $reviews=v2query($db,'SELECT task_id,decision,routes,consumed_at FROM project_task_reviews r WHERE r.task_id IN ('.
        implode(',',array_fill(0,count($ids),'?')).') AND r.id=(
        SELECT MAX(previous.id) FROM project_task_reviews previous WHERE previous.task_id=r.task_id)',$ids)->fetchAll(PDO::FETCH_ASSOC);
    $latest=array_column($reviews,null,'task_id');
    foreach ($tasks as &$task) {
        $review=$latest[$task['id']]??null;
        $passed=approvalPassed($review);
        $task['approval_required']=!$passed && approvalRequired($workflows[$task['project_id']],$task['phase_id'],$task['id']);
        $task['approval_pending']=$review && $review['decision']===null;
        $task['approval_hold']=$passed;
        $task['approval_restart']=false;
        $task['approval_status']=null;
        if (!$review) continue;
        $routes=json_decode($review['routes'],true,512,JSON_THROW_ON_ERROR);
        $target=match($review['decision']) {'approved'=>$routes['approve'],'rejected'=>$routes['reject'],default=>null};
        $task['approval_restart']=$review['decision']==='rejected' && $target==='todo';
        $task['approval_status']=$task['approval_pending']?['name'=>'در انتظار تأیید','color'=>'#eab308']
            : (!$review['consumed_at'] && $task['status']!=='done' ? ($routes['statuses'][$target]??null) : null);
    }
    unset($task);
    return $tasks;
}

function approvalConsume($db,$task) {
    v2query($db,"UPDATE project_task_reviews SET consumed_at=UTC_TIMESTAMP()
        WHERE task_id=? AND decision='approved' AND consumed_at IS NULL",[$task]);
}

function approvalCheckPending($db,$project,$task) {
    if (v2query($db,'SELECT 1 FROM project_task_reviews r JOIN project_tasks t ON t.project_id=?
        WHERE t.id=? AND (r.task_id=t.id OR r.task_id=t.parent_id) AND r.decision IS NULL',[$project,$task])->fetchColumn())
        out(['error'=>'approval_pending'],409);
}

function approvalGuard($db,$project,$task,$status) {
    $row=pgTask($db,$project,$task);
    $review=approvalLatest($db,$task);
    approvalCheckPending($db,$project,$task);
    if ($status==='done' && $row['status']!=='done' &&
        approvalRequired(approvalConfig($db,$project),$row['phase_id'],$task) && !approvalPassed($review))
        out(['error'=>'approval_required'],409);
}

function approvalProtectStructure($db,$project,$task,$phase=null) {
    approvalCheckPending($db,$project,$task);
    $row=pgTask($db,$project,$task);
    $config=approvalConfig($db,$project);
    if (approvalRequired($config,$row['phase_id'],$task) &&
        !approvalRequired($config,$phase,$phase===-1?null:$task))
        out(['error'=>'approval_required'],409);
    if (v2query($db,'SELECT 1 FROM project_task_reviews r JOIN project_tasks t ON t.id=r.task_id
        WHERE t.project_id=? AND (t.id=? OR t.parent_id=?) AND r.decision IS NULL',[$project,$task,$task])->fetchColumn())
        out(['error'=>'approval_pending'],409);
}

// Reviewers who have requests waiting and can still decide them, as [project => [user, ...]]. Call before changing access.
function approvalReviewers($db,$projects) {
    $held=[];
    if (!$projects) return $held;
    foreach (v2query($db,'SELECT DISTINCT t.project_id,r.reviewer_id FROM project_task_reviews r JOIN project_tasks t ON t.id=r.task_id
        WHERE r.decision IS NULL AND t.project_id IN ('.v2placeholders($projects).')',array_values($projects))->fetchAll(PDO::FETCH_NUM) as [$project,$reviewer])
        if (v2permission($db,(int)$project,(int)$reviewer,'complete')) $held[(int)$project][]=(int)$reviewer;
    return $held;
}

// Call after the change with the earlier list. The project owner gets one notice per reviewer who can no longer decide.
function approvalReportLost($db,$held) {
    foreach ($held as $project=>$reviewers) foreach ($reviewers as $reviewer) {
        if (v2permission($db,$project,$reviewer,'complete')) continue;
        $tasks=v2query($db,'SELECT r.task_id FROM project_task_reviews r JOIN project_tasks t ON t.id=r.task_id
            WHERE t.project_id=? AND r.reviewer_id=? AND r.decision IS NULL ORDER BY r.id',[$project,$reviewer])->fetchAll(PDO::FETCH_COLUMN);
        $owner=v2query($db,'SELECT owner_id FROM projects WHERE id=?',[$project])->fetchColumn();
        if ($tasks && $owner) v2notify($db,(int)$owner,'approval_reviewer_lost',
            ['project_id'=>$project,'task_id'=>(int)$tasks[0],'tasks'=>count($tasks)]);
    }
}

// Hands waiting requests to the new reviewer. Nobody reviews their own request, so those stay; returns how many.
function approvalReassign($db,$project,$reviewer) {
    $unmoved=0;
    foreach (v2query($db,'SELECT r.id,r.task_id,r.requester_id FROM project_task_reviews r JOIN project_tasks t ON t.id=r.task_id
        WHERE t.project_id=? AND r.decision IS NULL AND r.reviewer_id<>? ORDER BY r.id',[$project,$reviewer])->fetchAll(PDO::FETCH_ASSOC) as $review) {
        if ((int)$review['requester_id']===$reviewer) { $unmoved++; continue; }
        v2query($db,'UPDATE project_task_reviews SET reviewer_id=? WHERE id=?',[$reviewer,$review['id']]);
        v2notify($db,$reviewer,'approval_requested',['project_id'=>$project,'task_id'=>(int)$review['task_id']]);
    }
    return $unmoved;
}

function approvalSave($db,$project,$input) {
    $enabled=$input['enabled']??null;
    $phases=$input['phases']??null;
    $stages=$input['stages']??[];
    $statuses=$input['statuses']??null;
    if (!is_bool($enabled)||!is_array($phases)||count($phases)>500||!is_array($stages)||count($stages)>500||
        !is_array($statuses)||count($statuses)>30)
        out(['error'=>'invalid_workflow'],400);
    foreach ($phases as $phase) {
        if (!is_int($phase)||$phase<0) out(['error'=>'invalid_workflow'],400);
        if ($phase) pgPhase($db,$project,$phase);
    }
    foreach ($stages as $stage) {
        if (!is_int($stage)||$stage<1) out(['error'=>'invalid_workflow'],400);
        pgTask($db,$project,$stage);
    }
    $reviewer=pgId($input['reviewer_id']??null,true);
    if (($enabled && ((!$phases && !$stages) || !$reviewer)) || ($reviewer && !v2permission($db,$project,$reviewer,'complete')))
        out(['error'=>'invalid_reviewer'],400);
    $custom=[];
    foreach ($statuses as $status) {
        if (!is_array($status) || !is_string($status['id']??null) ||
            !preg_match('/^custom_[a-z0-9]{1,32}$/D',$status['id']) || isset($custom[$status['id']]) ||
            !is_string($status['color']??null) || !preg_match('/^#[0-9a-f]{6}$/iD',$status['color']))
            out(['error'=>'invalid_workflow'],400);
        $custom[$status['id']]=['id'=>$status['id'],'name'=>v2text($status,'name',64),'color'=>$status['color']];
    }
    $approve=$input['approve']??'done'; $reject=$input['reject']??'doing';
    if (($approve!=='done' && (!is_string($approve)||!isset($custom[$approve]))) ||
        (!in_array($reject,['todo','doing'],true) && (!is_string($reject)||!isset($custom[$reject]))))
        out(['error'=>'invalid_workflow'],400);
    $config=['enabled'=>$enabled,'reviewer_id'=>$reviewer,'phases'=>array_values(array_unique($phases)),
        'stages'=>array_values(array_unique($stages)),'statuses'=>$custom,'approve'=>$approve,'reject'=>$reject];
    v2query($db,'INSERT INTO project_approval_workflows(project_id,configuration) VALUES(?,?)
        ON DUPLICATE KEY UPDATE configuration=VALUES(configuration)',[$project,json_encode($config,JSON_THROW_ON_ERROR)]);
    return $reviewer?approvalReassign($db,$project,$reviewer):0;
}

function approvalCanWithdraw($db,$project,$user,$review) {
    return v2role($db,$project,$user)==='admin' ||
        ((int)$review['requester_id']===$user && v2permission($db,$project,$user,'complete'));
}

function approvalReview($db,$project,$user,$input) {
    $id=pgId($input['task_id']??null);
    $task=pgTask($db,$project,$id);
    $request=$input['operation']??null;
    $review=approvalLatest($db,$id);
    if ($request==='start') {
        pgCanComplete($db,$project,$user,$id);
        approvalGuard($db,$project,$id,'doing');
        if ($task['status']!=='todo' || !approvalRequired(approvalConfig($db,$project),$task['phase_id'],$id))
            out(['error'=>'invalid_review_state'],409);
        pgStoreStatus($db,$project,$id,'doing',0);
        pgRebuild($db,$project);
        return $id;
    }
    if ($request==='finish') {
        pgCanComplete($db,$project,$user,$id);
        approvalGuard($db,$project,$id,'done');
        if (!approvalPassed($review) || $task['status']!=='doing') out(['error'=>'invalid_review_state'],409);
        approvalCheckReady($db,$project,$id);
        pgStoreStatus($db,$project,$id,'done',100);
        pgRebuild($db,$project);
        return $id;
    }
    if ($request==='submit') {
        approvalCheckPending($db,$project,$id);
        v2requirePermission($db,$project,$user,'complete');
        if (!v2query($db,'SELECT 1 FROM task_assignees WHERE task_id=? AND user_id=?',[$id,$user])->fetchColumn())
            out(['error'=>'forbidden'],403);
        if ($review && $review['decision']===null) out(['error'=>'approval_pending'],409);
        $config=approvalConfig($db,$project);
        if (!approvalRequired($config,$task['phase_id'],$id) || $task['status']!=='doing' || approvalPassed($review))
            out(['error'=>'invalid_review_state'],409);
        $reviewer=$config['reviewer_id'];
        if ($reviewer===$user || !v2permission($db,$project,$reviewer,'complete')) out(['error'=>'invalid_reviewer'],409);
        approvalCheckReady($db,$project,$id);
        $routes=['approve'=>$config['approve'],'reject'=>$config['reject'],'statuses'=>$config['statuses']];
        v2query($db,'INSERT INTO project_task_reviews(task_id,requester_id,reviewer_id,routes,submitted_at)
            VALUES(?,?,?,?,UTC_TIMESTAMP())',[$id,$user,$reviewer,json_encode($routes,JSON_THROW_ON_ERROR)]);
        v2notify($db,$reviewer,'approval_requested',['project_id'=>$project,'task_id'=>$id]);
        return $id;
    }
    if ($request==='withdraw') {
        // Undoes the submission: the task goes back to how it was before the request.
        if (!$review || $review['decision']!==null || (int)$review['id']!==pgId($input['review_id']??null))
            out(['error'=>'review_already_decided'],409);
        if (!approvalCanWithdraw($db,$project,$user,$review)) out(['error'=>'forbidden'],403);
        v2query($db,'DELETE FROM project_task_reviews WHERE id=? AND decision IS NULL',[$review['id']]);
        pgRebuild($db,$project);
        $requester=(int)$review['requester_id'];
        if ($requester!==$user && v2permission($db,$project,$requester,'view'))
            v2notify($db,$requester,'approval_withdrawn',['project_id'=>$project,'task_id'=>$id]);
        return $id;
    }
    if (!in_array($request,['approve','reject'],true)) out(['error'=>'invalid_review_operation'],400);
    if (!$review || (int)$review['reviewer_id']!==$user) out(['error'=>'forbidden'],403);
    v2requirePermission($db,$project,$user,'complete');
    if ((int)$review['id']!==pgId($input['review_id']??null) || $review['decision']!==null)
        out(['error'=>'review_already_decided'],409);
    $reason=$request==='reject'?v2text($input,'reason',2000):null;
    $routes=json_decode($review['routes'],true,512,JSON_THROW_ON_ERROR);
    $target=$routes[$request];
    $status=in_array($target,['todo','done'],true)?$target:'doing';
    if ($request==='approve') approvalCheckReady($db,$project,$id);
    v2query($db,'UPDATE project_task_reviews SET decision=?,reason=?,decided_at=UTC_TIMESTAMP() WHERE id=?',
        [$request==='approve'?'approved':'rejected',$reason,$review['id']]);
    pgStoreStatus($db,$project,$id,$status,$status==='done'?100:0);
    pgRebuild($db,$project);
    $recipients=v2query($db,'SELECT user_id FROM task_assignees WHERE task_id=?',[$id])->fetchAll(PDO::FETCH_COLUMN);
    $recipients[]=$review['requester_id'];
    foreach (array_unique($recipients) as $recipient) if (v2permission($db,$project,$recipient,'view'))
        v2notify($db,$recipient,$request==='approve'?'approval_approved':'approval_rejected',['project_id'=>$project,'task_id'=>$id]);
    return $id;
}

function approvalCheckReady($db,$project,$task) {
    if (v2query($db,"SELECT 1 FROM task_dependencies d JOIN project_tasks p ON p.id=d.prerequisite_id
        WHERE d.task_id=? AND p.status<>'done' LIMIT 1",[$task])->fetchColumn()) out(['error'=>'blocked'],409);
    if (!pgHasChildren($db,$project,$task)) return;
    [$all,$checks]=pgReadTasks($db,[$project]);
    $calc=pgCalculate($all[$project],$checks[$project]??[]);
    if (!$calc[$task]['ready']) out(['error'=>'unfinished_children'],409);
}

function approvalDetails($db,$project,$user,$task) {
    $row=pgTask($db,$project,$task);
    $config=approvalConfig($db,$project);
    $history=v2query($db,"SELECT r.*,COALESCE(f.username,CONCAT('کاربر ',r.reviewer_id)) AS reviewer_name
        FROM project_task_reviews r LEFT JOIN user_profiles f ON f.user_id=r.reviewer_id
        WHERE r.task_id=? ORDER BY r.id DESC",[$task])->fetchAll(PDO::FETCH_ASSOC);
    foreach ($history as &$entry) $entry['routes']=json_decode($entry['routes'],true,512,JSON_THROW_ON_ERROR);
    unset($entry);
    $latest=$history[0]??null;
    $pending=$latest && $latest['decision']===null;
    $passed=approvalPassed($latest);
    $required=approvalRequired($config,$row['phase_id'],$task) && !$passed;
    $reviewer=$pending?(int)$latest['reviewer_id']:$config['reviewer_id'];
    $reviewerName=$reviewer?v2query($db,"SELECT COALESCE(f.username,CONCAT('کاربر ',u.id)) FROM users u
        LEFT JOIN user_profiles f ON f.user_id=u.id WHERE u.id=?",[$reviewer])->fetchColumn():null;
    $archived=(bool)v2query($db,'SELECT 1 FROM project_archives WHERE project_id=?',[$project])->fetchColumn();
    $canComplete=!$archived && v2permission($db,$project,$user,'complete');
    $assigned=$canComplete && v2query($db,'SELECT 1 FROM task_assignees WHERE task_id=? AND user_id=?',[$task,$user])->fetchColumn();
    return ['task'=>$row,'history'=>$history,'required'=>$required,'pending'=>$pending,'reviewer_name'=>$reviewerName,
        'can_start'=>$required && !$pending && $assigned && $row['status']==='todo',
        'revision'=>(int)v2query($db,'SELECT schedule_revision FROM projects WHERE id=?',[$project])->fetchColumn(),
        'can_finish'=>!$archived && $row['status']==='doing' && $passed &&
            ($assigned || v2permission($db,$project,$user,'edit_others')),
        'can_submit'=>$required && !$pending && $assigned && $row['status']==='doing',
        'can_decide'=>$pending && $canComplete && $reviewer===$user,
        'can_withdraw'=>$pending && !$archived && approvalCanWithdraw($db,$project,$user,$latest),
        'reviewer_lost'=>$pending && !v2permission($db,$project,$reviewer,'complete')];
}

function approvalQueue($db,$user) {
    $rows=v2query($db,'SELECT t.id,t.title,t.project_id,p.title AS project_title,r.id AS review_id
        FROM project_task_reviews r JOIN project_tasks t ON t.id=r.task_id JOIN projects p ON p.id=t.project_id
        LEFT JOIN project_archives a ON a.project_id=p.id
        WHERE r.reviewer_id=? AND r.decision IS NULL AND a.project_id IS NULL ORDER BY r.id',[$user])->fetchAll(PDO::FETCH_ASSOC);
    return array_values(array_filter($rows,fn($row)=>v2permission($db,$row['project_id'],$user,'complete')));
}
