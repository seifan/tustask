<?php
require_once __DIR__ . '/task-approval-api.php';
// Project hierarchy and scheduling. All mutations hold the project row lock.

function pgId($value, $nullable = false) {
    if ($nullable && $value === null) return null;
    if (!(is_int($value) || (is_string($value) && ctype_digit($value))) || (int)$value < 1)
        out(['error'=>'invalid_id'], 400);
    return (int)$value;
}

function pgDate($value) {
    if ($value === null || $value === '') return null;
    if (!is_string($value) || !preg_match('/^(\d{4})-(\d{2})-(\d{2})$/D', $value, $m)
        || (int)$m[1] < 1000 || !checkdate((int)$m[2], (int)$m[3], (int)$m[1]))
        out(['error'=>'invalid_date'], 400);
    return $value;
}

function pgRange($start, $end, $milestone = false) {
    $start = pgDate($start); $end = pgDate($end);
    if (($start && $end && $start > $end) || ($milestone && (!$start || $start !== $end)))
        out(['error'=>'invalid_range'], 400);
    return [$start, $end ? $end . ' 23:59:59' : null];
}

function pgProjectOnly($db, $project) {
    if (v2query($db, 'SELECT 1 FROM workspace_kinds WHERE project_id=?', [$project])->fetchColumn())
        out(['error'=>'invalid_kind'], 400);
}

function pgBegin($db, $project, $user, $permission, $input) {
    $db->beginTransaction();
    if (!v2query($db,'SELECT id FROM projects WHERE id=? FOR UPDATE',[$project])->fetchColumn())
        out(['error'=>'forbidden'],403);
    // Keep direct and team grants stable until the write commits.
    v2query($db,'SELECT role FROM project_members WHERE project_id=? AND user_id=? LOCK IN SHARE MODE',[$project,$user])->fetchAll();
    v2query($db,'SELECT l.team_id FROM team_projects l JOIN team_settings s ON s.team_id=l.team_id
        JOIN team_members m ON m.team_id=l.team_id JOIN team_roles r ON r.team_id=m.team_id AND r.role_name=m.role_name
        WHERE l.project_id=? AND m.user_id=? LOCK IN SHARE MODE',[$project,$user])->fetchAll();
    v2query($db,'SELECT l.team_id FROM team_project_recipients l JOIN team_settings s ON s.team_id=l.team_id
        JOIN team_members m ON m.team_id=l.team_id AND m.user_id=l.user_id
        JOIN team_roles r ON r.team_id=m.team_id AND r.role_name=m.role_name
        WHERE l.project_id=? AND l.user_id=? LOCK IN SHARE MODE',[$project,$user])->fetchAll();
    v2requirePermission($db, $project, $user, $permission);
    pgProjectOnly($db, $project);
    if (v2query($db,'SELECT 1 FROM project_archives WHERE project_id=? LOCK IN SHARE MODE',[$project])->fetchColumn())
        out(['error'=>'archived'],409);
    $revision = $input['revision'] ?? null;
    if (!is_int($revision) || $revision < 0) out(['error'=>'invalid_revision'], 400);
    $current = (int)v2query($db, 'SELECT schedule_revision FROM projects WHERE id=?', [$project])->fetchColumn();
    if ($revision !== $current) out(['error'=>'conflict','revision'=>$current], 409);
    // Previews are rolled back, so they have nothing to record.
    if (!str_ends_with((string)($input['action'] ?? ''), '_preview')) activityBegin($db, $project);
}

function pgFinish($db, $project, $user, $event, $payload = []) {
    v2touchProject($db, $project);
    activityRecord($db, $project, $user, $event);
    $revision = (int)v2query($db, 'SELECT schedule_revision FROM projects WHERE id=?', [$project])->fetchColumn();
    $db->commit();
    out(['ok'=>true,'revision'=>$revision] + $payload);
}

function pgTask($db, $project, $id) {
    $row = v2query($db, 'SELECT t.* FROM project_tasks t WHERE t.project_id=? AND t.id=?
        AND NOT EXISTS (SELECT 1 FROM project_phase_conversions c WHERE c.source_task_id=t.id)',
        [$project,$id])->fetch(PDO::FETCH_ASSOC);
    if (!$row) out(['error'=>'not_found'], 404);
    return $row;
}

function pgPhase($db, $project, $id) {
    $row = v2query($db, 'SELECT * FROM project_phases WHERE project_id=? AND id=?', [$project,$id])->fetch(PDO::FETCH_ASSOC);
    if (!$row) out(['error'=>'not_found'], 404);
    return $row;
}

function pgHasChildren($db, $project, $id) {
    return (bool)v2query($db, 'SELECT 1 FROM project_tasks WHERE project_id=? AND parent_id=?
        UNION ALL SELECT 1 FROM task_checklist_items WHERE project_id=? AND task_id=? AND promoted_task_id IS NULL LIMIT 1',
        [$project,$id,$project,$id])->fetchColumn();
}

function pgCanComplete($db, $project, $user, $task) {
    if (v2permission($db,$project,$user,'edit_others')) return;
    if (!v2permission($db,$project,$user,'complete') ||
        !v2query($db,'SELECT 1 FROM task_assignees WHERE task_id=? AND user_id=?',[$task,$user])->fetchColumn())
        out(['error'=>'forbidden'], 403);
}

function pgNextOrder($db, $table, $project, $parent = null) {
    if ($table === 'project_phases')
        return (int)v2query($db, 'SELECT COALESCE(MAX(sort_order),-1)+1 FROM project_phases WHERE project_id=?',[$project])->fetchColumn();
    if ($table === 'task_checklist_items')
        return (int)v2query($db, 'SELECT COALESCE(MAX(sort_order),-1)+1 FROM task_checklist_items WHERE project_id=? AND task_id=?',[$project,$parent])->fetchColumn();
    return (int)v2query($db, 'SELECT COALESCE(MAX(sort_order),-1)+1 FROM project_tasks WHERE project_id=? AND parent_id <=> ?',
        [$project,$parent])->fetchColumn();
}

function pgOrder($value) {
    if (!is_int($value) || $value < 0 || $value > 2147483647) out(['error'=>'invalid_order'],400);
    return $value;
}

function pgStatusValues($input, $oldStatus = 'todo', $oldProgress = null) {
    $status = $input['status'] ?? $oldStatus;
    $progress = array_key_exists('progress',$input) ? $input['progress'] : $oldProgress;
    if (!in_array($status,['todo','doing','done'],true) ||
        ($progress !== null && (!is_int($progress) || $progress < 0 || $progress > 100)))
        out(['error'=>'invalid_progress'],400);
    if (array_key_exists('status',$input) && !array_key_exists('progress',$input))
        $progress = $status === 'done' ? 100 : ($status === 'todo' ? 0 : ((int)$progress < 100 ? (int)$progress : 0));
    if (array_key_exists('progress',$input) && !array_key_exists('status',$input) && $progress !== null)
        $status = $progress === 100 ? 'done' : ($progress > 0 ? 'doing' : 'todo');
    if (($status === 'done' && $progress !== null && $progress !== 100) ||
        ($status === 'todo' && $progress !== null && $progress !== 0) ||
        ($status === 'doing' && $progress === 100)) out(['error'=>'invalid_progress'],400);
    return [$status,$progress];
}

function pgStoreStatus($db, $project, $task, $status, $progress) {
    $old = v2query($db, 'SELECT status FROM project_tasks WHERE project_id=? AND id=?',[$project,$task])->fetchColumn();
    v2query($db, 'UPDATE project_tasks SET status=?,progress=? WHERE project_id=? AND id=?',[$status,$progress,$project,$task]);
    if ($old === $status) return;
    if ($status==='todo') approvalConsume($db,$task);
    tusClearTaskLabel($db,$project,$task);
    if ($status === 'done') {
        approvalConsume($db,$task);
        v2query($db, 'INSERT INTO task_completions(task_id,completed_at) VALUES(?,UTC_TIMESTAMP())
            ON DUPLICATE KEY UPDATE completed_at=VALUES(completed_at)',[$task]);
        v2notifyReady($db,'EXISTS (SELECT 1 FROM task_dependencies d WHERE d.task_id=t.id AND d.prerequisite_id=?)',$task);
    } else {
        v2query($db,'DELETE FROM task_completions WHERE task_id=?',[$task]);
    }
}

function pgReadTasks($db, $projects) {
    if (!$projects) return [[],[]];
    $marks = implode(',',array_fill(0,count($projects),'?'));
    $tasks = v2query($db, "SELECT t.*,c.completed_at FROM project_tasks t
        LEFT JOIN task_completions c ON c.task_id=t.id
        WHERE t.project_id IN ($marks) AND NOT EXISTS
        (SELECT 1 FROM project_phase_conversions x WHERE x.source_task_id=t.id)
        ORDER BY t.sort_order,t.id", $projects)->fetchAll(PDO::FETCH_ASSOC);
    $items = v2query($db, "SELECT * FROM task_checklist_items WHERE project_id IN ($marks)
        AND promoted_task_id IS NULL ORDER BY sort_order,id", $projects)->fetchAll(PDO::FETCH_ASSOC);
    $byProject = []; $checklists = [];
    foreach (approvalDecorate($db,$tasks) as $task) $byProject[(int)$task['project_id']][(int)$task['id']]=$task;
    foreach ($items as $item) $checklists[(int)$item['project_id']][] = $item;
    return [$byProject,$checklists];
}

// Each executable leaf and each checklist item contributes one unit.
function pgCalculate($tasks, $items) {
    $children = []; $checks = []; $done = []; $visiting = [];
    foreach ($tasks as $id=>$t) if ($t['parent_id'] !== null) $children[(int)$t['parent_id']][] = $id;
    foreach ($items as $item) $checks[(int)$item['task_id']][] = $item;
    $visit = function($id) use (&$visit,&$done,&$visiting,$tasks,$children,$checks) {
        if (isset($done[$id])) return $done[$id];
        if (isset($visiting[$id]) || !isset($tasks[$id])) out(['error'=>'invalid_hierarchy'],409);
        $visiting[$id] = true; $t = $tasks[$id];
        $sum = 0; $units = 0; $started = false; $starts = []; $ends = [];
        foreach ($children[$id] ?? [] as $child) {
            $v = $visit($child); $sum += $v['sum']; $units += $v['units'];
            $started = $started || $v['started'];
            if ($v['start']) $starts[] = $v['start'];
            if ($v['end']) $ends[] = $v['end'];
        }
        foreach ($checks[$id] ?? [] as $item) {
            $sum += (int)$item['is_done'] ? 100 : 0; $units++;
            $started = $started || (bool)$item['is_done'];
        }
        $composite = $units > 0;
        if (!$composite) {
            $sum = $t['progress'] !== null ? (int)$t['progress'] : ($t['status']==='done' ? 100 : 0);
            $units = 1; $started = $t['status'] !== 'todo' || $sum > 0;
        }
        $status = $composite ? ($sum === 100*$units ? 'done' : ($started ? 'doing' : 'todo')) : $t['status'];
        $ready=$status==='done';
        if ($composite && $ready && $t['status']!=='done' &&
            (!empty($t['approval_required']) || !empty($t['approval_pending']) || !empty($t['approval_hold']))) {
            $status=$t['status']==='todo' && empty($t['approval_restart']) ? 'doing' : $t['status'];
            $sum=99*$units;
        }
        if ($t['start_on']) $starts[]=$t['start_on'];
        if ($t['due_at']) $ends[]=substr($t['due_at'],0,10);
        $start = $starts ? min($starts) : null;
        $end = $ends ? max($ends) : null;
        unset($visiting[$id]);
        return $done[$id] = compact('sum','units','started','status','start','end','composite','ready');
    };
    foreach (array_keys($tasks) as $id) $visit($id);
    return $done;
}

function pgRebuild($db, $project) {
    [$all,$checks] = pgReadTasks($db,[$project]);
    $tasks = $all[$project] ?? []; $calc = pgCalculate($tasks,$checks[$project] ?? []);
    $edges = v2query($db,'SELECT task_id,prerequisite_id FROM task_dependencies WHERE project_id=?',[$project])->fetchAll(PDO::FETCH_ASSOC);
    foreach ($edges as $edge) {
        $target = $calc[(int)$edge['task_id']] ?? null; $pre = $calc[(int)$edge['prerequisite_id']] ?? null;
        if (!$target || !$pre) out(['error'=>'invalid_dependency'],409);
        if ($target['status'] !== 'todo' && $pre['status'] !== 'done') out(['error'=>'blocked'],409);
    }
    foreach ($calc as $id=>$value) if ($value['composite']) {
        $progress = (int)round($value['sum'] / $value['units']);
        if ($tasks[$id]['status']!==$value['status'] || $tasks[$id]['progress']===null || (int)$tasks[$id]['progress']!==$progress)
            pgStoreStatus($db,$project,$id,$value['status'],$progress);
    }
}

function pgLegacyDue($db, $project, $task, $due) {
    $row = pgTask($db,$project,$task);
    $end = $due ? substr($due,0,10) : null;
    pgRange($row['start_on'],$end,(bool)$row['is_milestone']);
    if (($row['due_at'] ?: null)!==($due ?: null) &&
        v2query($db,'SELECT 1 FROM project_tasks WHERE project_id=? AND parent_id=? LIMIT 1',[$project,$task])->fetchColumn())
        out(['error'=>'derived_schedule'],409);
}

function pgLegacyStatus($db, $project, $task, $status) {
    tusClearTaskLabel($db,$project,$task);
    $previous=(int)v2query($db,'SELECT progress FROM project_tasks WHERE id=?',[$task])->fetchColumn();
    $progress = $status === 'done' ? 100 : ($status === 'todo' || $previous===100 ? 0 : $previous);
    v2query($db,'UPDATE project_tasks SET progress=? WHERE id=?',[$progress,$task]);
    pgRebuild($db,$project);
}

function pgReadStructure($db, $project) {
    $p = v2query($db,'SELECT p.*,o.category,o.priority FROM projects p LEFT JOIN project_options o ON o.project_id=p.id WHERE p.id=?',[$project])->fetch(PDO::FETCH_ASSOC);
    if (!$p) out(['error'=>'not_found'],404);
    $phases = v2query($db,'SELECT f.*,c.source_task_id FROM project_phases f LEFT JOIN project_phase_conversions c ON c.phase_id=f.id
        WHERE f.project_id=? ORDER BY f.sort_order,f.id',[$project])->fetchAll(PDO::FETCH_ASSOC);
    [$all,$checks] = pgReadTasks($db,[$project]);
    $tasks = $all[$project] ?? []; $items = $checks[$project] ?? []; $calc = pgCalculate($tasks,$items);
    $hasSubtasks=[]; $hasChecklist=[];
    foreach ($tasks as $task) if ($task['parent_id']!==null) $hasSubtasks[(int)$task['parent_id']]=true;
    foreach ($items as $item) $hasChecklist[(int)$item['task_id']]=true;
    $phaseTotals = []; $total = 0; $units = 0;
    foreach ($tasks as $id=>&$task) {
        $v = $calc[$id]; $task['effective_progress'] = (int)round($v['sum']/$v['units']);
        $task['effective_status'] = $v['status']; $task['effective_start'] = $v['start'];
        $task['effective_end'] = $v['end']; $task['has_children'] = $v['composite'];
        $task['has_subtasks'] = isset($hasSubtasks[$id]); $task['has_checklist'] = isset($hasChecklist[$id]);
        if ($task['parent_id'] === null) {
            $total += $v['sum']; $units += $v['units'];
            if ($task['phase_id'] !== null) {
                $key = (int)$task['phase_id'];
                if (!isset($phaseTotals[$key])) $phaseTotals[$key] = ['sum'=>0,'units'=>0,'starts'=>[],'ends'=>[]];
                $phaseTotals[$key]['sum'] += $v['sum']; $phaseTotals[$key]['units'] += $v['units'];
                if ($v['start']) $phaseTotals[$key]['starts'][] = $v['start'];
                if ($v['end']) $phaseTotals[$key]['ends'][] = $v['end'];
            }
        }
    }
    unset($task);
    foreach ($phases as &$phase) {
        $v = $phaseTotals[(int)$phase['id']] ?? null;
        $phase['progress'] = $v ? (int)round($v['sum']/$v['units']) : 0;
        $phase['start_on'] = $v && $v['starts'] ? min($v['starts']) : null;
        $phase['end_on'] = $v && $v['ends'] ? max($v['ends']) : null;
    }
    unset($phase);
    $p['progress'] = $units ? (int)round($total/$units) : 0;
    $p['schedule_revision'] = (int)$p['schedule_revision'];
    $workflow=tusProjectWorkflow($db,$project);
    return ['project'=>$p,'phases'=>$phases,'workflow'=>$workflow,'tasks'=>array_values(tusLabelTasks($db,$project,$tasks,$workflow)),'checklist'=>$items,
        'dependencies'=>v2query($db,'SELECT * FROM task_dependencies WHERE project_id=?',[$project])->fetchAll(PDO::FETCH_ASSOC),
        'assignments'=>v2query($db,'SELECT a.task_id,a.user_id FROM task_assignees a JOIN project_tasks t ON t.id=a.task_id
            WHERE t.project_id=? AND NOT EXISTS (SELECT 1 FROM project_phase_conversions c WHERE c.source_task_id=t.id)',[$project])->fetchAll(PDO::FETCH_ASSOC),
        'phase_assignments'=>v2query($db,'SELECT a.phase_id,a.user_id FROM phase_assignees a JOIN project_phases f ON f.id=a.phase_id
            WHERE f.project_id=?',[$project])->fetchAll(PDO::FETCH_ASSOC),
        'attachments'=>v2query($db,'SELECT id,task_id,filename,created_at FROM task_attachments WHERE project_id=?',[$project])->fetchAll(PDO::FETCH_ASSOC)];
}

// A row distinguishes a project created without a team from an older project.
function pgFormScope($db,$project) {
    return v2query($db,'SELECT team_id FROM project_form_teams WHERE project_id=?',[$project])->fetch(PDO::FETCH_ASSOC) ?: null;
}
function pgFormAllowed($db,$project,$member) {
    $scope=pgFormScope($db,$project);
    if ($scope===null) return true;
    if ($scope['team_id']===null)
        return (int)v2query($db,'SELECT owner_id FROM projects WHERE id=?',[$project])->fetchColumn()===$member;
    return (bool)v2query($db,'SELECT 1 FROM team_members m JOIN team_roles r
        ON r.team_id=m.team_id AND r.role_name=m.role_name JOIN team_settings s ON s.team_id=m.team_id
        WHERE m.team_id=? AND m.user_id=? AND m.active=1 AND s.archived=0 AND (r.permissions & 1152)=1152',
        [$scope['team_id'],$member])->fetchColumn();
}
function pgFormDefaultOwners($db,$project,$phase=null,$parent=null) {
    $scope=pgFormScope($db,$project);
    if ($scope===null) return null;
    if ($scope['team_id']===null) return [(int)v2query($db,'SELECT owner_id FROM projects WHERE id=?',[$project])->fetchColumn()];
    if ($parent!==null) {
        return array_map('intval',v2query($db,'SELECT user_id FROM task_assignees WHERE task_id=?
            UNION SELECT i.recipient_id FROM project_invitation_tasks a JOIN invitations i ON i.id=a.invitation_id
            WHERE a.task_id=? AND i.status=\'pending\' AND i.expires_at>NOW()',[$parent,$parent])->fetchAll(PDO::FETCH_COLUMN));
    }
    if ($phase!==null) {
        return array_map('intval',v2query($db,'SELECT user_id FROM phase_assignees WHERE phase_id=?
            UNION SELECT i.recipient_id FROM project_invitation_phases a JOIN invitations i ON i.id=a.invitation_id
            WHERE a.phase_id=? AND i.status=\'pending\' AND i.expires_at>NOW()',[$phase,$phase])->fetchAll(PDO::FETCH_COLUMN));
    }
    return [];
}
function pgRefreshAutoOwners($db,$project) {
    if (pgFormScope($db,$project)===null) return;
    $tasks=v2query($db,'SELECT t.id,t.phase_id,t.parent_id FROM project_tasks t
        WHERE t.project_id=? AND t.auto_assign=1 AND NOT EXISTS
        (SELECT 1 FROM project_phase_conversions c WHERE c.source_task_id=t.id)
        ORDER BY (t.parent_id IS NOT NULL),t.id',[$project])->fetchAll(PDO::FETCH_ASSOC);
    foreach ($tasks as $task) {
        $owners=pgFormDefaultOwners($db,$project,$task['phase_id'],$task['parent_id'])??[];
        $owners=array_values(array_filter($owners,fn($id)=>pgFormAllowed($db,$project,$id)));
        pgSetAssignees($db,$project,(int)$task['id'],$owners);
    }
}
function pgSetAssignees($db, $project, $task, $ids) {
    if (!is_array($ids) || count($ids)>100) out(['error'=>'invalid_assignee'],400);
    $active=[]; $pending=[];
    foreach (array_unique($ids, SORT_REGULAR) as $value) {
        $id=pgId($value);
        if (!pgFormAllowed($db,$project,$id)) out(['error'=>'invalid_assignee'],400);
        if (in_array(v2role($db,$project,$id),['admin','member'],true)) $active[]=$id;
        else {
            $invite=v2query($db,"SELECT id FROM invitations WHERE project_id=? AND recipient_id=?
                AND role='member' AND status='pending' AND expires_at>NOW() ORDER BY id DESC LIMIT 1",[$project,$id])->fetchColumn();
            if (!$invite) out(['error'=>'invalid_assignee'],400);
            $pending[]=(int)$invite;
        }
    }
    v2assign($db,['assignee_ids'=>$active],$project,$task);
    v2query($db,'DELETE a FROM project_invitation_tasks a JOIN invitations i ON i.id=a.invitation_id
        WHERE a.task_id=? AND i.project_id=? AND i.status=\'pending\' AND i.expires_at>NOW()',[$task,$project]);
    foreach ($pending as $invite) v2query($db,'INSERT IGNORE INTO project_invitation_tasks(invitation_id,task_id) VALUES(?,?)',[$invite,$task]);
}

function pgSetPhaseAssignees($db,$project,$phase,$ids) {
    if (!is_array($ids) || count($ids)>100) out(['error'=>'invalid_assignee'],400);
    $active=[];$pending=[];
    foreach (array_unique($ids,SORT_REGULAR) as $value) {
        $id=pgId($value);
        if (!pgFormAllowed($db,$project,$id)) out(['error'=>'invalid_assignee'],400);
        if (in_array(v2role($db,$project,$id),['admin','member'],true)) $active[]=$id;
        else {
            $invite=v2query($db,"SELECT id FROM invitations WHERE project_id=? AND recipient_id=?
                AND role='member' AND status='pending' AND expires_at>NOW() ORDER BY id DESC LIMIT 1",[$project,$id])->fetchColumn();
            if (!$invite) out(['error'=>'invalid_assignee'],400);
            $pending[]=(int)$invite;
        }
    }
    v2query($db,'DELETE FROM phase_assignees WHERE phase_id=?',[$phase]);
    v2query($db,'DELETE FROM project_invitation_phases WHERE phase_id=?',[$phase]);
    foreach ($active as $id) v2query($db,'INSERT INTO phase_assignees(phase_id,user_id) VALUES(?,?)',[$phase,$id]);
    foreach ($pending as $invite) v2query($db,'INSERT INTO project_invitation_phases(invitation_id,phase_id) VALUES(?,?)',[$invite,$phase]);
}
function pgPhaseSave($db, $project, $user, $data, $id=null) {
    $old=$id ? pgPhase($db,$project,$id) : [];
    $title=array_key_exists('title',$data) ? v2text($data,'title') : ($old['title'] ?? null);
    if ($title===null) out(['error'=>'invalid_title'],400);
    $description=array_key_exists('description',$data) ? v2optionalText($data,'description',2000) : ($old['description'] ?? '');
    $priority=array_key_exists('priority',$data) ? v2priority($data) : ($old['priority'] ?? 'normal');
    $color=array_key_exists('color',$data) ? $data['color'] : ($old['color'] ?? null);
    if ($color!==null && (!is_string($color) || !preg_match('/^#[0-9a-fA-F]{6}$/D',$color))) out(['error'=>'invalid_color'],400);
    $order=array_key_exists('sort_order',$data) ? pgOrder($data['sort_order']) : ($old['sort_order'] ?? pgNextOrder($db,'project_phases',$project));
    if ($id) v2query($db,'UPDATE project_phases SET title=?,description=?,priority=?,color=?,sort_order=? WHERE project_id=? AND id=?',
        [$title,$description,$priority,$color,$order,$project,$id]);
    else {
        v2query($db,'INSERT INTO project_phases(project_id,creator_id,title,description,priority,color,sort_order) VALUES(?,?,?,?,?,?,?)',
            [$project,$user,$title,$description,$priority,$color,$order]);
        $id=(int)$db->lastInsertId();
    }
    $automatic=!$old && !array_key_exists('assignee_ids',$data);
    if ($automatic) {
        $defaults=pgFormDefaultOwners($db,$project);
        if ($defaults!==null) $data['assignee_ids']=$defaults;
    }
    if (array_key_exists('assignee_ids',$data)) {
        if (!$automatic) v2requirePermission($db,$project,$user,'assign');
        pgSetPhaseAssignees($db,$project,$id,$data['assignee_ids']);
        if ($old) pgRefreshAutoOwners($db,$project);
    }
    return $id;
}

function pgTaskSave($db, $project, $user, $data, $id=null, $kind='task') {
    $old=$id ? pgTask($db,$project,$id) : [];
    if ($id) approvalCheckPending($db,$project,$id);
    if ($id && (($old['parent_id']===null ? 'task' : 'subtask')!==$kind)) out(['error'=>'invalid_parent'],400);
    $parent=$id ? $old['parent_id'] : ($data['parent_id'] ?? null);
    $phase=$id ? $old['phase_id'] : ($data['phase_id'] ?? null);
    if ($id && ((array_key_exists('parent_id',$data) && ($data['parent_id']===null ? null : pgId($data['parent_id']))!==($parent===null ? null : (int)$parent)) ||
        (array_key_exists('phase_id',$data) && ($data['phase_id']===null ? null : pgId($data['phase_id']))!==($phase===null ? null : (int)$phase))))
        out(['error'=>'use_move'],409);
    if ($kind==='subtask') {
        $parent=pgId($parent); $p=pgTask($db,$project,$parent);
        approvalCheckPending($db,$project,$parent);
        if ($p['parent_id']!==null || $p['is_milestone']) out(['error'=>'invalid_parent'],400);
        $parentPhase=$p['phase_id']===null ? null : (int)$p['phase_id'];
        if (!$id && $phase!==null && pgId($phase)!==$parentPhase) out(['error'=>'invalid_phase'],400);
        $phase=$parentPhase;
    } elseif ($parent!==null) out(['error'=>'invalid_parent'],400);
    if ($phase!==null) { $phase=pgId($phase); pgPhase($db,$project,$phase); }
    $title=array_key_exists('title',$data) ? v2text($data,'title') : ($old['title'] ?? null);
    if ($title===null) out(['error'=>'invalid_title'],400);
    $description=array_key_exists('description',$data) ? v2optionalText($data,'description',2000) : ($old['description'] ?? '');
    $priority=array_key_exists('priority',$data) ? v2priority($data) : ($old['priority'] ?? 'normal');
    $milestone=$data['is_milestone'] ?? (bool)($old['is_milestone'] ?? false);
    if (!is_bool($milestone)) out(['error'=>'invalid_milestone'],400);
    if ($milestone && $id && v2query($db,'SELECT 1 FROM project_tasks WHERE project_id=? AND parent_id=? LIMIT 1',[$project,$id])->fetchColumn())
        out(['error'=>'derived_schedule'],409);
    $start=array_key_exists('start_date',$data) ? $data['start_date'] : ($old['start_on'] ?? null);
    $end=array_key_exists('end_date',$data) ? $data['end_date'] : (!empty($old['due_at']) ? substr($old['due_at'],0,10) : null);
    [$start,$end]=pgRange($start,$end,$milestone);
    if ($id && v2query($db,'SELECT 1 FROM project_tasks WHERE project_id=? AND parent_id=? LIMIT 1',[$project,$id])->fetchColumn()
        && (array_key_exists('start_date',$data) || array_key_exists('end_date',$data) || array_key_exists('is_milestone',$data)))
        out(['error'=>'derived_schedule'],409);
    $order=array_key_exists('sort_order',$data) ? pgOrder($data['sort_order']) : ($old['sort_order'] ?? pgNextOrder($db,'project_tasks',$project,$parent));
    if ($id) v2query($db,'UPDATE project_tasks SET title=?,description=?,priority=?,start_on=?,due_at=?,is_milestone=?,sort_order=?
        WHERE project_id=? AND id=?',[$title,$description,$priority,$start,$end,(int)$milestone,$order,$project,$id]);
    else {
        v2query($db,'INSERT INTO project_tasks(project_id,creator_id,title,description,priority,phase_id,parent_id,start_on,due_at,is_milestone,sort_order)
            VALUES(?,?,?,?,?,?,?,?,?,?,?)',[$project,$user,$title,$description,$priority,$phase,$parent,$start,$end,(int)$milestone,$order]);
        $id=(int)$db->lastInsertId();
    }
    if (array_key_exists('auto_assign',$data) && !is_bool($data['auto_assign'])) out(['error'=>'invalid_assignee'],400);
    $scope=pgFormScope($db,$project);
    $auto=array_key_exists('auto_assign',$data) ? $data['auto_assign']
        : (array_key_exists('assignee_ids',$data) ? false : ($old ? (bool)$old['auto_assign'] : $scope!==null));
    if ($auto && $scope===null) out(['error'=>'invalid_assignee'],400);
    $derived=$auto && (!$old || array_key_exists('auto_assign',$data));
    if ($derived) $data['assignee_ids']=pgFormDefaultOwners($db,$project,$phase,$parent)??[];
    v2query($db,'UPDATE project_tasks SET auto_assign=? WHERE project_id=? AND id=?',[(int)$auto,$project,$id]);
    if (array_key_exists('assignee_ids',$data)) {
        if (!$derived) v2requirePermission($db,$project,$user,'assign');
        pgSetAssignees($db,$project,$id,$data['assignee_ids']);
        if ($old) pgRefreshAutoOwners($db,$project);
    }
    if (array_key_exists('status',$data) || array_key_exists('progress',$data)) {
        if (pgHasChildren($db,$project,$id)) out(['error'=>'derived_progress'],409);
        [$status,$progress]=pgStatusValues($data,$old['status'] ?? 'todo',
            isset($old['progress']) ? (int)$old['progress'] : null);
        approvalGuard($db,$project,$id,$status);
        pgStoreStatus($db,$project,$id,$status,$progress);
    }
    return $id;
}

function pgChecklistSave($db, $project, $user, $data) {
    $task=pgId($data['task_id'] ?? null); pgTask($db,$project,$task);
    approvalCheckPending($db,$project,$task);
    $id=isset($data['item_id']) ? pgId($data['item_id']) : null;
    $operation=$data['operation'] ?? 'save';
    if (!in_array($operation,['save','delete'],true)) out(['error'=>'invalid_operation'],400);
    $old=$id ? v2query($db,'SELECT * FROM task_checklist_items WHERE project_id=? AND task_id=? AND id=?',
        [$project,$task,$id])->fetch(PDO::FETCH_ASSOC) : null;
    if ($id && (!$old || $old['promoted_task_id']!==null)) out(['error'=>'not_found'],404);
    $onlyDone=$id && $operation==='save' && array_diff(array_keys($data),['revision','project_id','action','token','task_id','item_id','operation','is_done'])===[];
    if ($onlyDone) pgCanComplete($db,$project,$user,$task);
    else v2requirePermission($db,$project,$user,'edit_others');
    if ($operation==='delete') {
        if (!$id) out(['error'=>'invalid_id'],400);
        v2query($db,'DELETE FROM task_checklist_items WHERE project_id=? AND id=?',[$project,$id]);
        if (!pgHasChildren($db,$project,$task)) pgStoreStatus($db,$project,$task,'todo',0);
        return $id;
    }
    $title=array_key_exists('title',$data) ? v2text($data,'title') : ($old['title'] ?? null);
    if ($title===null) out(['error'=>'invalid_title'],400);
    $done=$data['is_done'] ?? (bool)($old['is_done'] ?? false);
    if (!is_bool($done)) out(['error'=>'invalid_status'],400);
    $order=array_key_exists('sort_order',$data) ? pgOrder($data['sort_order']) :
        ($old['sort_order'] ?? pgNextOrder($db,'task_checklist_items',$project,$task));
    if ($id) v2query($db,'UPDATE task_checklist_items SET title=?,sort_order=?,is_done=?,
        completed_at=IF(?=1,COALESCE(completed_at,UTC_TIMESTAMP()),NULL) WHERE project_id=? AND id=?',
        [$title,$order,(int)$done,(int)$done,$project,$id]);
    else {
        v2query($db,'INSERT INTO task_checklist_items(project_id,task_id,title,sort_order,is_done,completed_at)
            VALUES(?,?,?,?,?,IF(?=1,UTC_TIMESTAMP(),NULL))',[$project,$task,$title,$order,(int)$done,(int)$done]);
        $id=(int)$db->lastInsertId();
    }
    return $id;
}

function pgPromote($db, $project, $user, $itemId, $targetPhase=null, $toRoot=false) {
    $item=v2query($db,'SELECT * FROM task_checklist_items WHERE project_id=? AND id=? AND promoted_task_id IS NULL',
        [$project,$itemId])->fetch(PDO::FETCH_ASSOC);
    if (!$item) out(['error'=>'not_found'],404);
    $source=pgTask($db,$project,(int)$item['task_id']);
    approvalCheckPending($db,$project,(int)$source['id']);
    $data=['title'=>$item['title'],'status'=>$item['is_done'] ? 'done' : 'todo'];
    if ($toRoot) { $data['phase_id']=$targetPhase; $kind='task'; }
    else {
        $data['parent_id']=$source['parent_id']===null ? (int)$source['id'] : (int)$source['parent_id'];
        $data['phase_id']=$source['phase_id']===null ? null : (int)$source['phase_id']; $kind='subtask';
    }
    $id=pgTaskSave($db,$project,$user,$data,null,$kind);
    v2query($db,'UPDATE task_checklist_items SET promoted_task_id=? WHERE project_id=? AND id=?',[$id,$project,$itemId]);
    if (!$toRoot && !pgHasChildren($db,$project,(int)$source['id']))
        pgStoreStatus($db,$project,(int)$source['id'],'todo',0);
    return $id;
}

function pgKeepStageOwnersOnMove($db,$project,$source) {
    $scope=pgFormScope($db,$project);
    if ($scope!==null && $scope['team_id']!==null && $source['auto_assign'])
        v2query($db,'UPDATE project_tasks SET auto_assign=0 WHERE project_id=? AND id=?',[$project,$source['id']]);
}
function pgMoveTask($db, $project, $task, $phase) {
    $row=pgTask($db,$project,$task);
    if ($row['parent_id']!==null) out(['error'=>'invalid_parent'],400);
    if ($phase!==null) pgPhase($db,$project,$phase);
    if (($row['phase_id']===null ? null : (int)$row['phase_id'])!==$phase) {
        approvalProtectStructure($db,$project,$task,$phase);
        pgKeepStageOwnersOnMove($db,$project,$row);
    }
    v2query($db,'UPDATE project_tasks SET phase_id=? WHERE project_id=? AND (id=? OR parent_id=?)',
        [$phase,$project,$task,$task]);
    v2query($db,'UPDATE project_tasks SET sort_order=? WHERE project_id=? AND id=?',
        [pgNextOrder($db,'project_tasks',$project),$project,$task]);
    pgRefreshAutoOwners($db,$project);
}

function pgMoveStructure($db, $project, $input) {
    $kind=$input['kind'] ?? ''; $id=pgId($input['id'] ?? null);
    $parentKind=$input['parent_kind'] ?? ''; $parent=pgId($input['parent_id'] ?? null,true);
    $before=pgId($input['before_id'] ?? null,true);
    if (!in_array($kind,['phase','task'],true) || !in_array($parentKind,['root','phase','task'],true)
        || (($parentKind==='root')!==($parent===null)) || $id===$before) out(['error'=>'invalid_parent'],400);
    if ($kind==='phase') {
        pgPhase($db,$project,$id);
        if ($parentKind!=='root') out(['error'=>'invalid_parent'],400);
        $ids=array_map('intval',v2query($db,'SELECT id FROM project_phases WHERE project_id=? AND id<>? ORDER BY sort_order,id',
            [$project,$id])->fetchAll(PDO::FETCH_COLUMN));
        if ($before!==null && !in_array($before,$ids,true)) out(['error'=>'invalid_parent'],400);
        array_splice($ids,$before===null ? count($ids) : array_search($before,$ids,true),0,[$id]);
        foreach ($ids as $order=>$phase) v2query($db,'UPDATE project_phases SET sort_order=? WHERE project_id=? AND id=?',[$order,$project,$phase]);
        return;
    }
    $source=pgTask($db,$project,$id);
    $oldPhase=$source['phase_id']===null ? null : (int)$source['phase_id'];
    $oldParent=$source['parent_id']===null ? null : (int)$source['parent_id'];
    $phase=null; $newParent=null;
    if ($parentKind==='phase') { pgPhase($db,$project,$parent); $phase=$parent; }
    elseif ($parentKind==='task') {
        if ($parent===$id) out(['error'=>'invalid_parent'],400);
        $target=pgTask($db,$project,$parent);
        approvalCheckPending($db,$project,$parent);
        if ($target['parent_id']!==null || $target['is_milestone'] ||
            v2query($db,'SELECT 1 FROM project_tasks WHERE project_id=? AND parent_id=? LIMIT 1',[$project,$id])->fetchColumn())
            out(['error'=>'invalid_parent'],400);
        $phase=$target['phase_id']===null ? null : (int)$target['phase_id']; $newParent=$parent;
    }
    if ($oldPhase!==$phase || $oldParent!==$newParent) approvalProtectStructure($db,$project,$id,$phase);
    $siblings=function($phase,$parent) use ($db,$project,$id) {
        return array_map('intval',v2query($db,'SELECT id FROM project_tasks WHERE project_id=? AND phase_id <=> ?
            AND parent_id <=> ? AND id<>? ORDER BY sort_order,id',[$project,$phase,$parent,$id])->fetchAll(PDO::FETCH_COLUMN));
    };
    $ids=$siblings($phase,$newParent);
    if ($before!==null && !in_array($before,$ids,true)) out(['error'=>'invalid_parent'],400);
    array_splice($ids,$before===null ? count($ids) : array_search($before,$ids,true),0,[$id]);
    v2query($db,'UPDATE project_tasks SET phase_id=?,parent_id=? WHERE project_id=? AND id=?',[$phase,$newParent,$project,$id]);
    // A stage belongs to a group. Keep its current owners when its group changes.
    if ($newParent===null && ($oldParent!==null || $oldPhase!==$phase)) pgKeepStageOwnersOnMove($db,$project,$source);
    if ($oldParent===null) v2query($db,'UPDATE project_tasks SET phase_id=? WHERE project_id=? AND parent_id=?',[$phase,$project,$id]);
    if ($oldPhase!==$phase || $oldParent!==$newParent) {
        foreach ($siblings($oldPhase,$oldParent) as $order=>$task)
            v2query($db,'UPDATE project_tasks SET sort_order=? WHERE project_id=? AND id=?',[$order,$project,$task]);
    }
    foreach ($ids as $order=>$task) v2query($db,'UPDATE project_tasks SET sort_order=? WHERE project_id=? AND id=?',[$order,$project,$task]);
    pgRefreshAutoOwners($db,$project);
}

function pgConversionInfo($db, $project, $task) {
    $row=pgTask($db,$project,$task);
    if ($row['parent_id']!==null) out(['error'=>'invalid_parent'],400);
    $count=function($sql,$args) use ($db) { return (int)v2query($db,$sql,$args)->fetchColumn(); };
    return [
        'subtasks'=>$count('SELECT COUNT(*) FROM project_tasks WHERE project_id=? AND parent_id=?',[$project,$task]),
        'checklist'=>$count('SELECT COUNT(*) FROM task_checklist_items WHERE project_id=? AND task_id=? AND promoted_task_id IS NULL',[$project,$task]),
        'dependencies'=>$count('SELECT COUNT(*) FROM task_dependencies WHERE project_id=? AND (task_id=? OR prerequisite_id=?)',[$project,$task,$task]),
        'pending_invitations'=>$count("SELECT COUNT(*) FROM project_invitation_tasks t JOIN invitations i ON i.id=t.invitation_id
            WHERE t.task_id=? AND i.status='pending' AND i.expires_at>NOW()",[$task]),
        'assignments'=>$count('SELECT COUNT(*) FROM task_assignees WHERE task_id=?',[$task]),
        'attachments'=>$count('SELECT COUNT(*) FROM task_attachments WHERE project_id=? AND task_id=?',[$project,$task])
    ];
}

function pgConvertPhase($db, $project, $user, $task) {
    $row=pgTask($db,$project,$task);
    approvalProtectStructure($db,$project,$task,-1);
    $info=pgConversionInfo($db,$project,$task);
    if ($info['dependencies'] || $info['pending_invitations'])
        out(['error'=>'conversion_requires_resolution'],409);
    $phase=pgPhaseSave($db,$project,$user,['title'=>$row['title'],'description'=>$row['description'] ?? '',
        'priority'=>$row['priority']]);
    $members=v2query($db,'SELECT user_id FROM task_assignees WHERE task_id=?',[$task])->fetchAll(PDO::FETCH_COLUMN);
    if ($members) v2requirePermission($db,$project,$user,'assign');
    foreach ($members as $member) if (in_array(v2role($db,$project,(int)$member),['admin','member'],true))
        v2query($db,'INSERT IGNORE INTO phase_assignees(phase_id,user_id) VALUES(?,?)',[$phase,$member]);
    v2query($db,'UPDATE project_tasks SET parent_id=NULL,phase_id=? WHERE project_id=? AND parent_id=?',[$phase,$project,$task]);
    $items=v2query($db,'SELECT id FROM task_checklist_items WHERE project_id=? AND task_id=? AND promoted_task_id IS NULL ORDER BY sort_order,id',
        [$project,$task])->fetchAll(PDO::FETCH_COLUMN);
    $promoted=[];
    foreach ($items as $item) $promoted[(int)$item]=pgPromote($db,$project,$user,(int)$item,$phase,true);
    $replacement=null;
    if (!$items && !v2query($db,'SELECT 1 FROM project_tasks WHERE project_id=? AND phase_id=? AND parent_id IS NULL LIMIT 1',[$project,$phase])->fetchColumn()) {
        $data=['title'=>$row['title'],'description'=>$row['description'] ?? '', 'priority'=>$row['priority'],
            'phase_id'=>$phase,'start_date'=>$row['start_on'],'end_date'=>$row['due_at'] ? substr($row['due_at'],0,10) : null,
            'is_milestone'=>(bool)$row['is_milestone'],'status'=>$row['status'],
            'progress'=>isset($row['progress']) ? (int)$row['progress'] : null,'assignee_ids'=>array_map('intval',$members)];
        $replacement=pgTaskSave($db,$project,$user,$data);
        v2query($db,'INSERT INTO task_attachments(project_id,task_id,uploaded_by,filename,content,created_at)
            SELECT project_id,?,uploaded_by,filename,content,created_at FROM task_attachments WHERE project_id=? AND task_id=?',
            [$replacement,$project,$task]);
    }
    v2query($db,'INSERT INTO project_phase_conversions(project_id,source_task_id,phase_id,converted_by) VALUES(?,?,?,?)',
        [$project,$task,$phase,$user]);
    pgRefreshAutoOwners($db,$project);
    pgRebuild($db,$project);
    return ['phase_id'=>$phase,'source_task_id'=>$task,'replacement_task_id'=>$replacement,'promoted'=>$promoted];
}

function pgDependencyGraph($db, $project) {
    // A parent's completion also depends on its children.
    return v2query($db,'SELECT task_id,prerequisite_id FROM task_dependencies WHERE project_id=?
        UNION ALL SELECT parent_id AS task_id,id AS prerequisite_id FROM project_tasks
        WHERE project_id=? AND parent_id IS NOT NULL',[$project,$project])->fetchAll(PDO::FETCH_ASSOC);
}

function pgDependency($db, $project, $data) {
    $task=pgId($data['task_id'] ?? null); $pre=pgId($data['prerequisite_id'] ?? null);
    $a=pgTask($db,$project,$task); $b=pgTask($db,$project,$pre);
    if ($task===$pre || (int)$a['parent_id']===$pre || (int)$b['parent_id']===$task)
        out(['error'=>'invalid_dependency'],400);
    $operation=$data['operation'] ?? 'add'; $type=$data['type'] ?? 'FS';
    if (!in_array($operation,['add','remove'],true) || $type!=='FS') out(['error'=>'unsupported_dependency'],400);
    if ($operation==='remove') {
        v2query($db,'DELETE FROM task_dependencies WHERE project_id=? AND task_id=? AND prerequisite_id=?',[$project,$task,$pre]);
        return;
    }
    $edges=pgDependencyGraph($db,$project);
    $next=[];
    foreach ($edges as $edge) $next[(int)$edge['task_id']][]=(int)$edge['prerequisite_id'];
    $stack=[$pre]; $seen=[];
    while ($stack) {
        $id=array_pop($stack);
        if ($id===$task) out(['error'=>'cycle'],409);
        if (isset($seen[$id])) continue;
        $seen[$id]=true;
        foreach ($next[$id] ?? [] as $n) $stack[]=$n;
    }
    v2query($db,"INSERT IGNORE INTO task_dependencies(project_id,task_id,prerequisite_id,dependency_type) VALUES(?,?,?,'FS')",
        [$project,$task,$pre]);
    pgRebuild($db,$project);
}

function pgWarnings($db, $project) {
    [$all,$checks]=pgReadTasks($db,[$project]); $calc=pgCalculate($all[$project] ?? [],$checks[$project] ?? []);
    $edges=v2query($db,'SELECT task_id,prerequisite_id FROM task_dependencies WHERE project_id=?',[$project])->fetchAll(PDO::FETCH_ASSOC);
    $warnings=[];
    foreach ($edges as $edge) {
        $start=$calc[(int)$edge['task_id']]['start'] ?? null;
        $end=$calc[(int)$edge['prerequisite_id']]['end'] ?? null;
        if ($start && $end && $start<=$end) $warnings[]=$edge+['start_date'=>$start,'prerequisite_end'=>$end];
    }
    return $warnings;
}

function pgScheduleChanges($db, $project, $changes) {
    if (!is_array($changes) || !$changes || count($changes)>500) out(['error'=>'invalid_changes'],400);
    $seen=[];
    foreach ($changes as $change) {
        if (!is_array($change)) out(['error'=>'invalid_changes'],400);
        $id=pgId($change['task_id'] ?? null);
        if (isset($seen[$id])) out(['error'=>'duplicate_task'],400);
        $seen[$id]=true; $task=pgTask($db,$project,$id);
        if (v2query($db,'SELECT 1 FROM project_tasks WHERE project_id=? AND parent_id=? LIMIT 1',[$project,$id])->fetchColumn())
            out(['error'=>'derived_schedule'],409);
        $milestone=$change['is_milestone'] ?? (bool)$task['is_milestone'];
        if (!is_bool($milestone)) out(['error'=>'invalid_milestone'],400);
        $start=array_key_exists('start_date',$change) ? $change['start_date'] : $task['start_on'];
        $end=array_key_exists('end_date',$change) ? $change['end_date'] : ($task['due_at'] ? substr($task['due_at'],0,10) : null);
        if (array_key_exists('duration_days',$change)) {
            $days=$change['duration_days'];
            if (!is_int($days) || $days<0 || $days>365250 || !pgDate($start) || (!$milestone && $days<1) || ($milestone && $days!==0))
                out(['error'=>'invalid_duration'],400);
            $computed=(new DateTimeImmutable($start,new DateTimeZone('UTC')))->modify('+'.max(0,$days-1).' days')->format('Y-m-d');
            if (array_key_exists('end_date',$change) && $end!==$computed) out(['error'=>'invalid_duration'],400);
            $end=$computed;
        }
        [$start,$end]=pgRange($start,$end,$milestone);
        v2query($db,'UPDATE project_tasks SET start_on=?,due_at=?,is_milestone=? WHERE project_id=? AND id=?',
            [$start,$end,(int)$milestone,$project,$id]);
    }
}

function pgProjectSave($db, $project, $data) {
    $old=v2query($db,'SELECT p.*,o.category,o.priority FROM projects p LEFT JOIN project_options o ON o.project_id=p.id WHERE p.id=?',
        [$project])->fetch(PDO::FETCH_ASSOC);
    $title=array_key_exists('title',$data) ? v2text($data,'title') : $old['title'];
    $description=array_key_exists('description',$data) ? v2optionalText($data,'description',2000) : ($old['description'] ?? '');
    $start=array_key_exists('start_date',$data) ? $data['start_date'] : $old['start_on'];
    $end=array_key_exists('end_date',$data) ? $data['end_date'] : ($old['due_at'] ? substr($old['due_at'],0,10) : null);
    [$start,$end]=pgRange($start,$end);
    $category=array_key_exists('category',$data) ? v2optionalText($data,'category',100) : ($old['category'] ?? '');
    $priority=array_key_exists('priority',$data) ? v2priority($data) : ($old['priority'] ?? 'normal');
    v2query($db,'UPDATE projects SET title=?,description=?,start_on=?,due_at=? WHERE id=?',[$title,$description,$start,$end,$project]);
    v2query($db,'INSERT INTO project_options(project_id,category,priority) VALUES(?,?,?)
        ON DUPLICATE KEY UPDATE category=VALUES(category),priority=VALUES(priority)',[$project,$category,$priority]);
}

function pgInitialize($db, $project, $user, $draft) {
    if (!is_array($draft) || !is_array($draft['phases'] ?? []) || !is_array($draft['tasks'] ?? [])
        || count($draft['phases'] ?? [])>100) out(['error'=>'invalid_structure'],400);
    $taskCount=0; $itemCount=0;
    $addTask=function($task,$phase,$parent=null) use ($db,$project,$user,&$taskCount,&$itemCount) {
        if (!is_array($task) || ++$taskCount>1000 || !is_array($task['subtasks'] ?? []) || !is_array($task['checklist'] ?? []))
            out(['error'=>'invalid_structure'],400);
        $id=pgTaskSave($db,$project,$user,array_merge($task,['phase_id'=>$phase,'parent_id'=>$parent]),null,$parent ? 'subtask' : 'task');
        foreach ($task['checklist'] ?? [] as $item) {
            if (!is_array($item) || ++$itemCount>5000) out(['error'=>'invalid_structure'],400);
            pgChecklistSave($db,$project,$user,array_merge($item,['task_id'=>$id]));
        }
        return $id;
    };
    $addRoot=function($task,$phase) use ($addTask) {
        $id=$addTask($task,$phase);
        foreach ($task['subtasks'] ?? [] as $sub) {
            if (!is_array($sub) || !empty($sub['subtasks'])) out(['error'=>'invalid_structure'],400);
            $addTask($sub,$phase,$id);
        }
    };
    foreach ($draft['phases'] ?? [] as $phase) {
        if (!is_array($phase) || !is_array($phase['tasks'] ?? [])) out(['error'=>'invalid_structure'],400);
        $id=pgPhaseSave($db,$project,$user,$phase);
        foreach ($phase['tasks'] ?? [] as $task) $addRoot($task,$id);
    }
    foreach ($draft['tasks'] ?? [] as $task) $addRoot($task,null);
    pgRebuild($db,$project);
}

function pgPortfolio($db, $user, $input) {
    $team=isset($input['team_id']) ? pgId($input['team_id']) : null;
    if ($team) teamRequire($db,$team,$user,'view');
    $member=isset($input['user_id']) ? pgId($input['user_id']) : null;
    $status=$input['status'] ?? null;
    if ($status!==null && !in_array($status,['planned','doing','done','archived'],true)) out(['error'=>'invalid_status'],400);
    $today=isset($input['today']) ? pgDate($input['today']) : gmdate('Y-m-d');
    $rows=v2query($db,"SELECT p.*,o.category,o.priority,(a.project_id IS NOT NULL) AS archived FROM projects p
        LEFT JOIN project_options o ON o.project_id=p.id LEFT JOIN project_archives a ON a.project_id=p.id
        LEFT JOIN workspace_kinds k ON k.project_id=p.id WHERE k.project_id IS NULL AND p.id IN (
          SELECT project_id FROM project_members WHERE user_id=?
          UNION SELECT l.project_id FROM team_projects l JOIN team_members m ON m.team_id=l.team_id
            JOIN team_settings s ON s.team_id=l.team_id WHERE m.user_id=? AND m.active=1 AND s.archived=0
          UNION SELECT l.project_id FROM team_project_recipients l JOIN team_members m
            ON m.team_id=l.team_id AND m.user_id=l.user_id JOIN team_settings s ON s.team_id=l.team_id
            WHERE l.user_id=? AND m.active=1 AND s.archived=0)
        ORDER BY p.id DESC",[$user,$user,$user])->fetchAll(PDO::FETCH_ASSOC);
    $visible=[];
    foreach ($rows as $p) {
        $id=(int)$p['id'];
        if (!v2permission($db,$id,$user,'view')) continue;
        if ($team && !v2query($db,'SELECT 1 FROM team_projects WHERE project_id=? AND team_id=?
            UNION ALL SELECT 1 FROM team_project_recipients WHERE project_id=? AND team_id=? LIMIT 1',[$id,$team,$id,$team])->fetchColumn()) continue;
        if ($member && (int)$p['owner_id']!==$member &&
            !v2query($db,'SELECT 1 FROM task_assignees a JOIN project_tasks t ON t.id=a.task_id
                WHERE t.project_id=? AND a.user_id=? AND NOT EXISTS
                (SELECT 1 FROM project_phase_conversions c WHERE c.source_task_id=t.id)
                UNION ALL SELECT 1 FROM phase_assignees a JOIN project_phases f ON f.id=a.phase_id
                WHERE f.project_id=? AND a.user_id=? LIMIT 1',[$id,$member,$id,$member])->fetchColumn()) continue;
        $visible[$id]=$p;
    }
    $result=[];
    foreach (array_chunk(array_keys($visible),500) as $ids) {
        [$tasks,$checks]=pgReadTasks($db,$ids);
        foreach ($ids as $id) {
            $p=$visible[$id]; $ts=$tasks[$id] ?? []; $calc=pgCalculate($ts,$checks[$id] ?? []);
            $sum=0; $units=0; $started=false;
            foreach ($ts as $key=>$t) if ($t['parent_id']===null) {
                $v=$calc[$key]; $sum+=$v['sum']; $units+=$v['units']; $started=$started || $v['started'];
            }
            $state=$p['archived'] ? 'archived' : ($units && $sum===100*$units ? 'done' : ($started ? 'doing' : 'planned'));
            if ($status && $status!==$state) continue;
            $p['status']=$state; $p['progress']=$units ? (int)round($sum/$units) : 0;
            $p['overdue']=!$p['archived'] && $state!=='done' && $p['due_at'] && substr($p['due_at'],0,10)<$today;
            $p['responsible_user_id']=(int)$p['owner_id'];
            unset($p['description']);
            $result[]=$p;
        }
    }
    return $result;
}

function pgAttachment($db, $project, $user, $input, $operation) {
    $task=pgId($input['task_id'] ?? null);
    if ($operation==='download' || $operation==='list') {
        if (!v2query($db,'SELECT 1 FROM project_tasks WHERE project_id=? AND id=?',[$project,$task])->fetchColumn())
            out(['error'=>'not_found'],404);
    } else pgTask($db,$project,$task);
    if ($operation==='list') return ['attachments'=>v2query($db,
        'SELECT id,task_id,filename,created_at FROM task_attachments WHERE project_id=? AND task_id=? ORDER BY id',
        [$project,$task])->fetchAll(PDO::FETCH_ASSOC)];
    if ($operation==='download') {
        $id=pgId($input['attachment_id'] ?? null);
        $file=v2query($db,'SELECT filename,content FROM task_attachments WHERE project_id=? AND task_id=? AND id=?',
            [$project,$task,$id])->fetch(PDO::FETCH_ASSOC);
        if (!$file) out(['error'=>'not_found'],404);
        return ['name'=>$file['filename'],'data'=>base64_encode($file['content'])];
    }
    if ($operation==='delete') {
        $id=pgId($input['attachment_id'] ?? null);
        if (!v2query($db,'DELETE FROM task_attachments WHERE project_id=? AND task_id=? AND id=?',[$project,$task,$id])->rowCount())
            out(['error'=>'not_found'],404);
        return ['attachment_id'=>$id];
    }
    if ($operation!=='upload') out(['error'=>'invalid_operation'],400);
    $file=$input['attachment'] ?? null;
    if (!is_array($file) || !is_string($file['name'] ?? null) || !is_string($file['data'] ?? null))
        out(['error'=>'invalid_attachment'],400);
    $name=v2text(['filename'=>$file['name']],'filename',190);
    if (in_array($name,['.','..'],true) || str_contains($name,'/') || str_contains($name,chr(92)) ||
        preg_match('/[[:cntrl:]]/u',$name) || strlen($file['data'])>2796204) out(['error'=>'invalid_attachment'],400);
    $bytes=base64_decode($file['data'],true);
    if ($bytes===false || $bytes==='' || strlen($bytes)>2097152) out(['error'=>'invalid_attachment'],400);
    v2query($db,'INSERT INTO task_attachments(project_id,task_id,uploaded_by,filename,content) VALUES(?,?,?,?,?)',
        [$project,$task,$user,$name,$bytes]);
    return ['attachment_id'=>(int)$db->lastInsertId()];
}

function pgDispatch($db, $input, $action) {
    if ($action==='project_approval_queue') out(['tasks'=>approvalQueue($db,auth($db,$input))]);
    $actions=['project_approval_get','project_approval_settings','project_approval_save','project_approval_review','project_structure_get','project_structure_save','project_structure_delete','project_task_move','project_structure_move','project_task_convert_phase','project_task_convert_phase_preview',
        'project_checklist_save','project_checklist_promote','project_task_progress','project_schedule_update',
        'project_schedule_preview','project_dependency_save','project_portfolio_get','project_task_attachment'];
    if (!in_array($action,$actions,true)) return;
    $user=auth($db,$input); v2actor($user);
    if ($action==='project_portfolio_get') {
        $db->beginTransaction(); $projects=pgPortfolio($db,$user,$input); $db->commit();
        out(['projects'=>$projects]);
    }
    $project=pgId($input['project_id'] ?? null);
    if (in_array($action,['project_approval_get','project_approval_settings'],true)) {
        v2requirePermission($db,$project,$user,'view'); pgProjectOnly($db,$project);
        if ($action==='project_approval_get') out(approvalDetails($db,$project,$user,pgId($input['task_id']??null)));
        v2admin($db,$project,$user);
        out(['workflow'=>approvalConfig($db,$project),'revision'=>(int)v2query($db,
            'SELECT schedule_revision FROM projects WHERE id=?',[$project])->fetchColumn()]);
    }
    if ($action==='project_structure_get' || ($action==='project_task_attachment' &&
        in_array($input['operation'] ?? '',['list','download'],true))) {
        $db->beginTransaction();
        v2requirePermission($db,$project,$user,'view'); pgProjectOnly($db,$project);
        if ($action==='project_task_attachment') $result=pgAttachment($db,$project,$user,$input,$input['operation']);
        else {
            $result=pgReadStructure($db,$project); $result['warnings']=pgWarnings($db,$project);
            $scope=pgFormScope($db,$project);
            if ($scope!==null) {
                $result['form_team_id']=$scope['team_id']===null ? null : (int)$scope['team_id'];
                if (v2permission($db,$project,$user,'assign')) {
                    $candidates=$scope['team_id']===null
                        ? v2query($db,'SELECT u.id AS user_id,f.username FROM projects p JOIN users u ON u.id=p.owner_id LEFT JOIN user_profiles f ON f.user_id=u.id WHERE p.id=?',[$project])->fetchAll(PDO::FETCH_ASSOC)
                        : v2query($db,'SELECT m.user_id,f.username FROM team_members m LEFT JOIN user_profiles f ON f.user_id=m.user_id WHERE m.team_id=? AND m.active=1',[$scope['team_id']])->fetchAll(PDO::FETCH_ASSOC);
                    $result['assignment_members']=[];
                    foreach ($candidates as $member) {
                        $id=(int)$member['user_id'];
                        if (!pgFormAllowed($db,$project,$id)) continue;
                        $active=in_array(v2role($db,$project,$id),['admin','member'],true);
                        $pending=!$active && (bool)v2query($db,"SELECT 1 FROM invitations WHERE project_id=? AND recipient_id=? AND status='pending' AND expires_at>NOW()",[$project,$id])->fetchColumn();
                        if ($active||$pending) $result['assignment_members'][]=$member+['role'=>'member','pending'=>$pending];
                    }
                }
            }
            if (v2permission($db,$project,$user,'assign')) {
                $pendingTasks=v2query($db,"SELECT a.task_id,i.recipient_id AS user_id FROM project_invitation_tasks a
                    JOIN invitations i ON i.id=a.invitation_id JOIN project_tasks t ON t.id=a.task_id
                    WHERE t.project_id=? AND i.project_id=? AND i.status='pending' AND i.expires_at>NOW()",[$project,$project])->fetchAll(PDO::FETCH_ASSOC);
                $result['assignments']=array_merge($result['assignments'],$pendingTasks);
                $pending=v2query($db,"SELECT a.phase_id,i.recipient_id AS user_id FROM project_invitation_phases a
                    JOIN invitations i ON i.id=a.invitation_id JOIN project_phases f ON f.id=a.phase_id
                    WHERE f.project_id=? AND i.project_id=? AND i.status='pending' AND i.expires_at>NOW()",[$project,$project])->fetchAll(PDO::FETCH_ASSOC);
                $result['phase_assignments']=array_merge($result['phase_assignments'],$pending);
            }
        }
        $db->commit(); out($result);
    }
    $permission=match($action) {
        'project_structure_save'=>($input['entity'] ?? '')==='project' ? 'edit_project' : 'edit_others',
        'project_checklist_save','project_task_progress','project_approval_review'=>'view',
        'project_task_attachment'=>'attachment',
        'project_dependency_save'=>'edit_others',
        default=>'edit_others'
    };
    pgBegin($db,$project,$user,$permission,$input);
    $result=[];
    switch ($action) {
        case 'project_approval_save':
            v2admin($db,$project,$user);
            $result['unmoved']=approvalSave($db,$project,$input);
            break;
        case 'project_approval_review':
            $result['id']=approvalReview($db,$project,$user,$input);
            break;
        case 'project_structure_delete':
            if (($input['confirm'] ?? false)!==true) out(['error'=>'confirmation_required'],400);
            $entity=$input['entity'] ?? ''; $id=pgId($input['id'] ?? null);
            if ($entity==='phase') {
                pgPhase($db,$project,$id);
                $workflow=approvalConfig($db,$project);
                if (approvalRequired($workflow,$id)) out(['error'=>'approval_required'],409);
                foreach (v2query($db,'SELECT id FROM project_tasks WHERE project_id=? AND phase_id=?',[$project,$id])->fetchAll(PDO::FETCH_COLUMN) as $taskId)
                    approvalProtectStructure($db,$project,(int)$taskId,-1);
                v2query($db,'DELETE FROM project_phases WHERE project_id=? AND id=?',[$project,$id]);
            } elseif (in_array($entity,['task','subtask'],true)) {
                $task=pgTask($db,$project,$id);
                if (($entity==='subtask')!==($task['parent_id']!==null)) out(['error'=>'invalid_parent'],400);
                approvalProtectStructure($db,$project,$id,(int)$task['phase_id']);
                v2query($db,'DELETE FROM project_tasks WHERE project_id=? AND id=?',[$project,$id]);
            } else out(['error'=>'invalid_entity'],400);
            pgRebuild($db,$project); break;
        case 'project_structure_save':
            $entity=$input['entity'] ?? ''; $data=$input['data'] ?? null;
            if (!is_array($data)) out(['error'=>'invalid_data'],400);
            $id=isset($input['id']) ? pgId($input['id']) : null;
            if ($entity==='project') { if ($id!==null) out(['error'=>'invalid_id'],400); pgProjectSave($db,$project,$data); }
            elseif ($entity==='phase') $result['id']=pgPhaseSave($db,$project,$user,$data,$id);
            elseif (in_array($entity,['task','subtask'],true)) $result['id']=pgTaskSave($db,$project,$user,$data,$id,$entity);
            else out(['error'=>'invalid_entity'],400);
            pgRebuild($db,$project); break;
        case 'project_task_move':
            if (!array_key_exists('phase_id',$input)) out(['error'=>'invalid_phase'],400);
            pgMoveTask($db,$project,pgId($input['task_id'] ?? null),pgId($input['phase_id'],true));
            pgRebuild($db,$project); break;
        case 'project_structure_move':
            pgMoveStructure($db,$project,$input); pgRebuild($db,$project); break;
        case 'project_task_convert_phase':
            if (($input['confirm'] ?? false)!==true) out(['error'=>'confirmation_required'],400);
            $result=pgConvertPhase($db,$project,$user,pgId($input['task_id'] ?? null)); break;
        case 'project_task_convert_phase_preview':
            $info=pgConversionInfo($db,$project,pgId($input['task_id'] ?? null));
            $info['can_convert']=!$info['dependencies'] && !$info['pending_invitations'] &&
                (!$info['assignments'] || v2permission($db,$project,$user,'assign'));
            $info['revision']=(int)v2query($db,'SELECT schedule_revision FROM projects WHERE id=?',[$project])->fetchColumn();
            $db->rollBack(); out($info);
        case 'project_checklist_save':
            $result['id']=pgChecklistSave($db,$project,$user,$input); pgRebuild($db,$project); break;
        case 'project_checklist_promote':
            v2requirePermission($db,$project,$user,'edit_others');
            $result['id']=pgPromote($db,$project,$user,pgId($input['item_id'] ?? null)); pgRebuild($db,$project); break;
        case 'project_task_progress':
            $id=pgId($input['task_id'] ?? null); $task=pgTask($db,$project,$id); pgCanComplete($db,$project,$user,$id);
            if (pgHasChildren($db,$project,$id)) out(['error'=>'derived_progress'],409);
            if (!array_key_exists('status',$input) && !array_key_exists('progress',$input)) out(['error'=>'invalid_progress'],400);
            [$status,$progress]=pgStatusValues($input,$task['status'],isset($task['progress']) ? (int)$task['progress'] : null);
            approvalGuard($db,$project,$id,$status);
            if (array_key_exists('custom_status_id',$input)) tusValidateProjectChoice($db,$project,$input['custom_status_id'],$status);
            pgStoreStatus($db,$project,$id,$status,$progress);
            if (array_key_exists('custom_status_id',$input)) tusSetTaskLabel($db,$project,$id,$input['custom_status_id']);
            pgRebuild($db,$project); break;
        case 'project_schedule_update':
        case 'project_schedule_preview':
            $changes=$input['changes'] ?? null;
            if (is_array($changes) && count($changes)>1 && $action==='project_schedule_update' && ($input['confirm'] ?? false)!==true)
                out(['error'=>'confirmation_required'],400);
            pgScheduleChanges($db,$project,$changes);
            $result['warnings']=pgWarnings($db,$project);
            if ($action==='project_schedule_preview') { $db->rollBack(); out($result); }
            break;
        case 'project_dependency_save':
            pgDependency($db,$project,$input); $result['warnings']=pgWarnings($db,$project); break;
        case 'project_task_attachment':
            $result=pgAttachment($db,$project,$user,$input,$input['operation'] ?? ''); break;
    }
    pgFinish($db,$project,$user,$action,$result);
}
