<?php
// Preference data is private to the authenticated account. Workflow definitions are project-owned.
function tusDefaultWorkflow() {
    return [
        ['id'=>'todo','name'=>'در انتظار شروع','type'=>'todo','color'=>'#94a3b8'],
        ['id'=>'doing','name'=>'در حال انجام','type'=>'doing','color'=>'#3b82f6'],
        ['id'=>'done','name'=>'تکمیل شده','type'=>'done','color'=>'#10b981']
    ];
}
function tusValidateWorkflow($items, $previous=[]) {
    if (!is_array($items) || array_values($items)!==$items || count($items)<3 || count($items)>60)
        out(['error'=>'invalid_workflow'],400);
    $ids=[]; $names=[]; $types=[]; $old=array_column($previous,'type','id'); $clean=[];
    foreach ($items as $item) {
        if (!is_array($item)) out(['error'=>'invalid_workflow'],400);
        $id=$item['id']??null; $name=$item['name']??null; $type=$item['type']??null; $color=$item['color']??null;
        if (!is_string($id) || !preg_match('/^[a-zA-Z0-9_-]{1,80}$/D',$id) ||
            !is_string($name) || !preg_match('/^.{1,60}$/usD',trim($name)) || !is_string($color) ||
            !preg_match('/^#[0-9a-fA-F]{6}$/D',$color) || !in_array($type,['todo','doing','done'],true) ||
            isset($ids[$id]) || isset($names[trim($name)]) || (isset($old[$id]) && $old[$id]!==$type))
            out(['error'=>'invalid_workflow'],400);
        $ids[$id]=true; $names[trim($name)]=true; $types[$type]=true;
        $clean[]=['id'=>$id,'name'=>trim($name),'type'=>$type,'color'=>strtolower($color)];
    }
    if (count($types)!==3) out(['error'=>'invalid_workflow'],400);
    return $clean;
}
function tusValidatePreferences($input, $previous) {
    if (!is_array($input)) out(['error'=>'invalid_preferences'],400);
    $allowed=[
        'accent'=>['#00c9ae','#3b82f6','#8b5cf6','#10b981','#f59e0b','#ec7292','#94a3b8'],
        'theme'=>['','light','dark'],'font'=>['small','normal','large'],
        'home'=>['dashboard','tasks','projects'],'reportRange'=>['all','7','30','90'],'reportTab'=>['personal','project']
    ];
    $clean=[];
    foreach ($allowed as $key=>$values) {
        if (!in_array($input[$key]??null,$values,true)) out(['error'=>'invalid_preferences'],400);
        $clean[$key]=$input[$key];
    }
    // Optional: clients installed before this setting do not send it, and must not reset it.
    $calendar=$input['calendar']??$previous['calendar']??'jalali';
    if (!in_array($calendar,['jalali','gregorian'],true)) out(['error'=>'invalid_preferences'],400);
    $clean['calendar']=$calendar;
    foreach (['personalMetrics','projectMetrics'] as $key) {
        $v=$input[$key]??null;
        if (!is_array($v)||array_values($v)!==$v||count($v)!==4) out(['error'=>'invalid_preferences'],400);
        foreach ($v as $flag) if (!is_bool($flag)) out(['error'=>'invalid_preferences'],400);
        $clean[$key]=$v;
    }
    $clean['personalWorkflow']=tusValidateWorkflow($input['personalWorkflow']??null,$previous['personalWorkflow']??tusDefaultWorkflow());
    return $clean;
}
function tusProjectWorkflow($db,$project) {
    $raw=v2query($db,'SELECT body FROM project_workflows WHERE project_id=?',[$project])->fetchColumn();
    return $raw===false?tusDefaultWorkflow():json_decode($raw,true,512,JSON_THROW_ON_ERROR);
}
function tusWorkflowChoice($items,$id,$type) {
    if (is_string($id)) foreach ($items as $item) if ($item['id']===$id && $item['type']===$type) return $item;
    foreach ($items as $item) if ($item['type']===$type) return $item;
    return null;
}
function tusValidateProjectChoice($db,$project,$id,$type) {
    if (!is_string($id)) out(['error'=>'invalid_workflow'],400);
    foreach (tusProjectWorkflow($db,$project) as $item) if ($item['id']===$id && $item['type']===$type) return $item;
    out(['error'=>'invalid_workflow'],409);
}
function tusClearTaskLabel($db,$project,$task) {
    v2query($db,'DELETE FROM project_task_workflow_labels WHERE project_id=? AND task_id=?',[$project,$task]);
}
function tusSetTaskLabel($db,$project,$task,$id) {
    v2query($db,'INSERT INTO project_task_workflow_labels(project_id,task_id,status_id) VALUES(?,?,?) ON DUPLICATE KEY UPDATE status_id=VALUES(status_id)',[$project,$task,$id]);
}
function tusLabelTasks($db,$project,$tasks,$items=null) {
    $items=$items??tusProjectWorkflow($db,$project);
    $labels=v2query($db,'SELECT task_id,status_id FROM project_task_workflow_labels WHERE project_id=?',[$project])->fetchAll(PDO::FETCH_KEY_PAIR);
    foreach ($tasks as &$task) {
        $type=$task['effective_status']??$task['status'];
        $choice=tusWorkflowChoice($items,empty($task['has_children'])?($labels[$task['id']]??null):null,$type);
        $task['custom_status_id']=$choice['id']??null;
        $task['custom_status_name']=$choice['name']??null;
        $task['custom_status_color']=$choice['color']??null;
    }
    unset($task);
    return $tasks;
}
function tusSaveProjectWorkflow($db,$project,$items) {
    $old=tusProjectWorkflow($db,$project);
    $items=tusValidateWorkflow($items,$old);
    $new=array_column($items,'type','id');
    foreach ($old as $item) if (!isset($new[$item['id']])) {
        $replacement=tusWorkflowChoice($items,null,$item['type']);
        v2query($db,'UPDATE project_task_workflow_labels SET status_id=? WHERE project_id=? AND status_id=?',[$replacement['id'],$project,$item['id']]);
    }
    v2query($db,'INSERT INTO project_workflows(project_id,body) VALUES(?,?) ON DUPLICATE KEY UPDATE body=VALUES(body)',[$project,json_encode($items,JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR)]);
    return $items;
}
function tusPreferencesDispatch($db,$input,$action) {
    if (!in_array($action,['preferences_get','preferences_save','project_workflow_get','project_workflow_save'],true)) return;
    $user=auth($db,$input);
    if ($action==='preferences_get' || $action==='preferences_save') {
        $db->beginTransaction();
        // Serializes both first insert and subsequent updates for the account.
        if (!v2query($db,'SELECT id FROM users WHERE id=? FOR UPDATE',[$user])->fetchColumn()) out(['error'=>'auth'],401);
        $row=v2query($db,'SELECT body,revision FROM user_preferences WHERE user_id=?',[$user])->fetch(PDO::FETCH_ASSOC);
        $revision=$row?(int)$row['revision']:0;
        $body=$row?json_decode($row['body'],true,512,JSON_THROW_ON_ERROR):null;
        if ($action==='preferences_get') {$db->commit();out(['preferences'=>$body,'revision'=>$revision]);}
        if (($input['revision']??null)!==$revision) out(['error'=>'conflict','revision'=>$revision],409);
        $body=tusValidatePreferences($input['preferences']??null,$body??[]);
        $revision++;
        v2query($db,'INSERT INTO user_preferences(user_id,body,revision) VALUES(?,?,?) ON DUPLICATE KEY UPDATE body=VALUES(body),revision=VALUES(revision)',[$user,json_encode($body,JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR),$revision]);
        $db->commit();out(['preferences'=>$body,'revision'=>$revision]);
    }
    $project=pgId($input['project_id']??null);
    if ($action==='project_workflow_get') {
        $db->beginTransaction();
        v2requirePermission($db,$project,$user,'view'); pgProjectOnly($db,$project);
        $result=['workflow'=>tusProjectWorkflow($db,$project),
            'revision'=>(int)v2query($db,'SELECT schedule_revision FROM projects WHERE id=?',[$project])->fetchColumn(),
            'can_manage'=>v2permission($db,$project,$user,'edit_project')&&!v2query($db,'SELECT 1 FROM project_archives WHERE project_id=?',[$project])->fetchColumn()];
        $db->commit();out($result);
    }
    pgBegin($db,$project,$user,'edit_project',$input);
    $items=tusSaveProjectWorkflow($db,$project,$input['workflow']??null);
    pgFinish($db,$project,$user,'project_workflow_save',['workflow'=>$items]);
}
