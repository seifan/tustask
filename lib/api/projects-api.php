<?php
require_once __DIR__ . '/team-api.php';
// The existing api.php supplies auth() and out(); out() must roll back failed transactions and exit.
require_once __DIR__ . '/../database.php';
require_once __DIR__ . '/project-activity-api.php';
function v2ids($ids){
 return array_values(array_unique(array_map('intval',$ids)));
}
function v2placeholders($ids){
 return implode(',',array_fill(0,count($ids),'?'));
}
// Permissions a user inherits in projects through team links, as project_id => OR of the
// role masks that carry the view bit. One query for any number of projects.
function v2teamProjectMasksForProjects($db,$projects,$u){
 $ids=v2ids($projects);
 if(!$ids)return [];
 $in=v2placeholders($ids);
 $masks=[];
 foreach(v2query($db,"SELECT l.project_id,r.permissions FROM team_projects l
  JOIN team_settings s ON s.team_id=l.team_id AND s.archived=0
  JOIN team_members m ON m.team_id=l.team_id AND m.user_id=? AND m.active=1
  JOIN team_roles r ON r.team_id=m.team_id AND r.role_name=m.role_name WHERE l.project_id IN ($in)
  UNION ALL SELECT l.project_id,r.permissions FROM team_project_recipients l
  JOIN team_settings s ON s.team_id=l.team_id AND s.archived=0
  JOIN team_members m ON m.team_id=l.team_id AND m.user_id=l.user_id AND m.active=1
  JOIN team_roles r ON r.team_id=m.team_id AND r.role_name=m.role_name
  WHERE l.user_id=? AND l.project_id IN ($in)",array_merge([$u],$ids,[$u],$ids))->fetchAll(PDO::FETCH_NUM) as [$project,$value]){
  if((int)$value & 1024)$masks[(int)$project]=($masks[(int)$project]??0)|(int)$value;
 }
 return $masks;
}
// The user's role in each project (project_id => 'admin'|'member'|'viewer'|false). List
// endpoints call this once for all rows instead of v2role() per row; the query count is
// fixed no matter how many projects are passed.
function v2roles($db,$projects,$u){
 $ids=v2ids($projects);$u=(int)$u;
 if(!$ids)return [];
 $roles=[];
 $managers=v2query($db,'SELECT team_id,manager_id FROM team_settings WHERE team_id IN ('.v2placeholders($ids).')',$ids)->fetchAll(PDO::FETCH_KEY_PAIR);
 $masks=teamMasks($db,array_keys($managers),$u);
 foreach($managers as $team=>$manager){
  $mask=$masks[(int)$team];
  $roles[(int)$team]=!($mask & 1024)?false:((int)$manager===$u?'admin':(($mask & 128)?'member':'viewer'));
 }
 $plain=array_values(array_filter($ids,fn($p)=>!array_key_exists($p,$roles)));
 if($plain){
  $direct=v2query($db,'SELECT project_id,role FROM project_members WHERE user_id=? AND project_id IN ('.v2placeholders($plain).')',array_merge([$u],$plain))->fetchAll(PDO::FETCH_KEY_PAIR);
  $linked=v2teamProjectMasksForProjects($db,$plain,$u);
  foreach($plain as $p){
   $role=$direct[$p]??false;$mask=$linked[$p]??0;
   $roles[$p]=($role==='admin'||$role==='member')?$role:(($mask & 128)?'member':($role?:(($mask & 1024)?'viewer':false)));
  }
 }
 return $roles;
}
function v2role($db,$p,$u){
 return v2roles($db,[$p],$u)[(int)$p]??false;
}
function v2teamProjectMasks($db,$project,$user){
 return [v2teamProjectMasksForProjects($db,[$project],$user)[(int)$project]??0];
}
// What an admin can change about one project member. Access that a team grants is changed in the team.
function v2memberActions($db,$p,$member,$role,$direct){
 if($role==='admin')return ['can_change_role'=>false,'can_remove'=>false];
 $mask=0;foreach(v2teamProjectMasks($db,$p,$member) as $value)if((int)$value & 1024)$mask|=(int)$value;
 $linked=v2query($db,'SELECT 1 FROM team_projects l JOIN team_settings s ON s.team_id=l.team_id AND s.archived=0
  JOIN team_members m ON m.team_id=l.team_id AND m.user_id=? AND m.active=1
  JOIN team_roles r ON r.team_id=m.team_id AND r.role_name=m.role_name
  WHERE l.project_id=? AND (r.permissions & 1024)<>0 LIMIT 1',[$member,$p])->fetchColumn();
 return ['can_change_role'=>$direct&&!($mask & 128),'can_remove'=>!$linked];
}
function v2admin($db,$p,$u){if(v2role($db,$p,$u)!=='admin')out(['error'=>'forbidden'],403);}
function v2permissionMask($db,$p,$u){
 if(v2query($db,'SELECT 1 FROM team_settings WHERE team_id=?',[$p])->fetchColumn())return teamMask($db,$p,$u);
 $direct=v2query($db,'SELECT role FROM project_members WHERE project_id=? AND user_id=?',[$p,$u])->fetchColumn();
 $mask=$direct==='admin'?2047:($direct==='member'?1920:($direct==='viewer'?1024:0));
 $rows=v2teamProjectMasks($db,$p,$u);
 foreach($rows as $value)if(((int)$value & 1024)!==0)$mask|=(int)$value;
 return $mask;
}
function v2permission($db,$p,$u,$permission){
 return (v2permissionMask($db,$p,$u) & TEAM_PERMISSIONS[$permission])!==0;
}
function v2requirePermission($db,$p,$u,$permission){
 if(!v2permission($db,$p,$u,$permission))out(['error'=>'forbidden'],403);
}
function v2text($in,$key,$max=190){
 $v=$in[$key]??null;
 $count=is_string($v)?preg_match_all('/./us',trim($v)):false;
 if(!$count||$count>$max)out(['error'=>'invalid_'.$key],400);
 return trim($v);
}
function v2lockProject($db,$p){
 $db->beginTransaction();
 if(!v2query($db,'SELECT id FROM projects WHERE id=? FOR UPDATE',[$p])->fetchColumn()){
  $db->rollBack();out(['error'=>'not_found'],404);
 }
 if(v2query($db,'SELECT 1 FROM project_archives WHERE project_id=? LOCK IN SHARE MODE',[$p])->fetchColumn())out(['error'=>'archived'],409);
 activityBegin($db,$p);
}
function v2touchProject($db,$p){
 v2query($db,'UPDATE projects SET schedule_revision=schedule_revision+1 WHERE id=?',[$p]);
}
function v2activeTask($db,$p,$id){
 return (bool)v2query($db,'SELECT 1 FROM project_tasks t WHERE t.project_id=? AND t.id=?
  AND NOT EXISTS (SELECT 1 FROM project_phase_conversions c WHERE c.source_task_id=t.id)',[$p,$id])->fetchColumn();
}
function v2requireActiveTask($db,$p,$id){
 if(!v2activeTask($db,$p,$id))out(['error'=>'not_found'],404);
}
function v2notify($db,$user,$kind,$payload){
 v2query($db,'INSERT INTO notifications(user_id,kind,payload) VALUES(?,?,?)',[$user,$kind,json_encode($payload,JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR)]);
}
// The signed-in user of this request, recorded as the assigner of new assignments.
function v2actor($user=null){
 static $actor=null;
 if($user!==null)$actor=(int)$user;
 return $actor;
}
function v2due($in){
 $date=$in['due_date']??'';
 if($date==='')return null;
 if(!is_string($date)||!preg_match('/^(\d{4})-(\d{2})-(\d{2})$/D',$date,$parts)
    ||(int)$parts[1]<1000||!checkdate((int)$parts[2],(int)$parts[3],(int)$parts[1]))out(['error'=>'invalid_due_date'],400);
 return $date.' 23:59:59';
}
function v2priority($in){
 $priority=$in['priority']??'normal';
 if(!in_array($priority,['normal','important','urgent'],true))out(['error'=>'invalid_priority'],400);
 return $priority;
}
function v2optionalText($in,$key,$max){
 $value=$in[$key]??'';
 return $value===''?'':v2text($in,$key,$max);
}
function v2insertTask($db,$in,$project,$user){
 $title=v2text($in,'title');$due=v2due($in);
 $description=v2optionalText($in,'description',2000);
 $priority=v2priority($in);$category=v2optionalText($in,'category',100);
 v2query($db,'INSERT INTO project_tasks(project_id,creator_id,title,due_at,description,priority) VALUES(?,?,?,?,?,?)',[$project,$user,$title,$due,$description,$priority]);
 $id=(int)$db->lastInsertId();
 if($category!=='')v2query($db,'INSERT INTO project_task_categories(task_id,category) VALUES(?,?)',[$id,$category]);
 return $id;
}
function v2teamRecipients($db,$team,$user,$ids){
 if(!is_int($team)||$team<1||!is_array($ids)||count($ids)>100)out(['error'=>'invalid_team'],400);
 $allowed=v2query($db,"SELECT p.id FROM projects p JOIN workspace_kinds k ON k.project_id=p.id AND k.kind='team'
  JOIN team_settings s ON s.team_id=p.id AND s.archived=0
  JOIN project_members m ON m.project_id=p.id AND m.user_id=? AND m.role IN ('admin','member') WHERE p.id=? FOR UPDATE",[$user,$team])->fetchColumn();
 if(!$allowed)out(['error'=>'invalid_team'],403);
 teamRequire($db,$team,$user,'assign');
 $members=array_fill_keys(v2query($db,"SELECT m.user_id FROM team_members m JOIN team_roles r ON r.team_id=m.team_id AND r.role_name=m.role_name WHERE m.team_id=? AND m.active=1 AND (r.permissions & 1152)=1152",[$team])->fetchAll(PDO::FETCH_COLUMN),true);
 $recipients=[];
 foreach($ids as $id){
  if(!(is_int($id)||is_string($id))||!ctype_digit((string)$id)||!isset($members[$id])||(int)$id===$user)out(['error'=>'invalid_assignee'],400);
  $recipients[(int)$id]=(int)$id;
 }
 return $recipients;
}
function v2teamInvite($db,$project,$user,$recipient){
 v2query($db,"INSERT INTO invitations(project_id,inviter_id,recipient_id,role,expires_at) VALUES(?,?,?,'member',DATE_ADD(NOW(),INTERVAL 7 DAY))",[$project,$user,$recipient]);
 $id=(int)$db->lastInsertId();
 v2notify($db,$recipient,'project_invite',['project_id'=>$project,'invitation_id'=>$id]);
 return $id;
}
function v2projectDraft($db,$in,$project,$user){
 $category=v2optionalText($in,'category',100);$priority=v2priority($in);
 if($category!==''||$priority!=='normal')v2query($db,'INSERT INTO project_options(project_id,category,priority) VALUES(?,?,?)',[$project,$category,$priority]);
 $names=$in['invite_usernames']??[];$stages=$in['stages']??[];
 if(!is_array($names)||count($names)>30||!is_array($stages)||count($stages)>50)out(['error'=>'invalid_project_draft'],400);
 $invites=[];$teamInvites=[];$teamRecipients=[];
 $groups=$in['team_members']??[];
 if(!is_array($groups)||count($groups)>100)out(['error'=>'invalid_team'],400);
 $byTeam=[];
 foreach($groups as $group){
  if(!is_array($group)||!is_int($group['team_id']??null)||isset($byTeam[$group['team_id']]))out(['error'=>'invalid_team'],400);
  $byTeam[$group['team_id']]=$group['member_ids']??[];
 }
 // Accept the earlier single-team project draft format as well.
 if(!$byTeam&&isset($in['team_id'])){
  if(!is_int($in['team_id']))out(['error'=>'invalid_team'],400);
  $ids=[];foreach($stages as $stage)if(is_array($stage)&&is_array($stage['team_assignee_ids']??null))
   foreach($stage['team_assignee_ids'] as $member)$ids[(string)$member]=$member;
  $byTeam[$in['team_id']]=array_values($ids);
 }
 ksort($byTeam);
 foreach($byTeam as $team=>$ids)$teamRecipients+=v2teamRecipients($db,$team,$user,$ids);
 if(count($teamRecipients)>100)out(['error'=>'invalid_assignee'],400);
 foreach($byTeam as $team=>$ids)foreach($ids as $recipient){
  if(isset($teamInvites[$recipient]))continue;
  $teamInvites[$recipient]=v2teamInvite($db,$project,$user,$recipient);
  v2query($db,'INSERT INTO team_invitation_origins VALUES(?,?)',[$teamInvites[$recipient],$team]);
 }
 foreach($names as $name){
  if(!is_string($name)||!preg_match('/^[a-z0-9_]{3,32}$/D',$name)||isset($invites[$name]))out(['error'=>'invalid_username'],400);
  $recipient=v2query($db,'SELECT user_id FROM user_profiles WHERE username=?',[$name])->fetchColumn();
  if(!$recipient||(int)$recipient===$user)out(['error'=>'invalid_invitee','username'=>$name],400);
  $invites[$name]=$teamInvites[$recipient]??v2teamInvite($db,$project,$user,(int)$recipient);
 }
 foreach($stages as $stage){
  if(!is_array($stage)||!is_bool($stage['assign_self']??false)||!is_array($stage['assignee_usernames']??[])
   ||!is_array($stage['team_assignee_ids']??[])||count($stage['team_assignee_ids']??[])>100)out(['error'=>'invalid_project_draft'],400);
  $assignees=$stage['assignee_usernames']??[];
  if(count($assignees)>30)out(['error'=>'invalid_assignee'],400);
  $id=v2insertTask($db,$stage,$project,$user);
  if($stage['assign_self']??false)v2assign($db,['assignee_ids'=>[$user]],$project,$id);
  $seen=[];
  foreach($assignees as $name){
   if(!is_string($name)||!isset($invites[$name]))out(['error'=>'invalid_assignee'],400);
   if(isset($seen[$name]))continue;
   $seen[$name]=true;
   v2query($db,'INSERT INTO project_invitation_tasks(invitation_id,task_id) VALUES(?,?)',[$invites[$name],$id]);
  }
  foreach($stage['team_assignee_ids']??[] as $recipient){
   if(!(is_int($recipient)||is_string($recipient))||!ctype_digit((string)$recipient)||!isset($teamInvites[$recipient]))out(['error'=>'invalid_assignee'],400);
   v2query($db,'INSERT IGNORE INTO project_invitation_tasks(invitation_id,task_id) VALUES(?,?)',[$teamInvites[$recipient],$id]);
  }
 }
}
function v2storeProjectAttachment($db,$project,$attachment){
 if($attachment===null)return;
 $name=$attachment['name']??null;$data=$attachment['data']??null;
 if(!is_array($attachment)||!is_string($name)||!is_string($data)||strlen($data)>2796204
    ||!preg_match('/^[^\x00-\x1f\x7f\/\\\\]{1,190}$/uD',$name)||in_array($name,['.','..'],true))out(['error'=>'invalid_attachment'],400);
 $content=base64_decode($data,true);
 if($content===false||$content===''||strlen($content)>2097152)out(['error'=>'invalid_attachment'],400);
 v2query($db,'INSERT INTO project_attachments(project_id,filename,content) VALUES(?,?,?)',[$project,$name,$content]);
}
function v2assign($db,$in,$project,$task,$assigner=null){
 $ids=$in['assignee_ids']??(empty($in['assignee_id'])?[]:[$in['assignee_id']]);
 if(!is_array($ids)||count($ids)>100)out(['error'=>'invalid_assignee'],400);
 $next=[];
 foreach($ids as $id){
  if(!(is_int($id)||is_string($id))||!ctype_digit((string)$id)||!in_array(v2role($db,$project,(int)$id),['admin','member'],true))out(['error'=>'invalid_assignee'],400);
  if(!pgFormAllowed($db,$project,(int)$id))out(['error'=>'invalid_assignee'],400);
  $next[(int)$id]=true;
 }
 $current=v2query($db,'SELECT user_id FROM task_assignees WHERE task_id=?',[$task])->fetchAll(PDO::FETCH_COLUMN);
 foreach($current as $id){
  if(!isset($next[$id]))v2query($db,'DELETE FROM task_assignees WHERE task_id=? AND user_id=?',[$task,$id]);
  else unset($next[$id]);
 }
 foreach(array_keys($next) as $id){
  v2query($db,'INSERT INTO task_assignees(task_id,user_id) VALUES(?,?)',[$task,$id]);
  if(!v2query($db,'SELECT 1 FROM workspace_kinds WHERE project_id=?',[$project])->fetchColumn())
   v2query($db,'INSERT INTO project_assignment_times(task_id,user_id) VALUES(?,?)',[$task,$id]);
  v2notify($db,$id,'task_assigned',['project_id'=>$project,'task_id'=>$task,'assigner_id'=>$assigner??v2actor()]);
 }
}
function v2notifyReady($db,$condition,$id){
 $assignees=v2query($db,"SELECT DISTINCT t.id,t.project_id,a.user_id FROM project_tasks t
  JOIN task_assignees a ON a.task_id=t.id
  WHERE $condition AND t.status='todo'
  AND NOT EXISTS (SELECT 1 FROM project_phase_conversions c WHERE c.source_task_id=t.id)
  AND NOT EXISTS (SELECT 1 FROM task_dependencies d JOIN project_tasks pre ON pre.id=d.prerequisite_id
                  WHERE d.task_id=t.id AND pre.status<>'done')",[$id])->fetchAll(PDO::FETCH_ASSOC);
 // v2role covers people who reach the project through a team as well as direct members.
 foreach($assignees as $a)if(in_array(v2role($db,$a['project_id'],(int)$a['user_id']),['admin','member'],true))
  v2notify($db,$a['user_id'],'task_ready',['project_id'=>$a['project_id'],'task_id'=>$a['id']]);
}
// Tasks assigned to the user, with everything the My Tasks list shows.
function v2myTasks($db,$u){
 $child="FROM project_tasks c WHERE c.project_id=t.project_id AND c.parent_id=t.id AND NOT EXISTS (SELECT 1 FROM project_phase_conversions x WHERE x.source_task_id=c.id)";
 $tasks=v2query($db,"SELECT t.*,p.title AS project_title,(pa.project_id IS NOT NULL) AS project_archived,
  EXISTS (SELECT 1 FROM task_dependencies d JOIN project_tasks pre ON pre.id=d.prerequisite_id WHERE d.task_id=t.id AND pre.status<>'done') AS blocked,
  (SELECT COUNT(*) $child) AS subtask_count,(SELECT COUNT(*) $child AND c.status='done') AS subtask_done,(SELECT MAX(c.due_at) $child) AS subtask_due,
  EXISTS (SELECT 1 FROM task_checklist_items i WHERE i.project_id=t.project_id AND i.task_id=t.id AND i.promoted_task_id IS NULL) AS has_checklist
  FROM project_tasks t JOIN task_assignees a ON a.task_id=t.id JOIN projects p ON p.id=t.project_id LEFT JOIN project_archives pa ON pa.project_id=p.id WHERE a.user_id=?
  AND NOT EXISTS (SELECT 1 FROM project_phase_conversions c WHERE c.source_task_id=t.id)",[$u])->fetchAll(PDO::FETCH_ASSOC);
 // The latest assignment notice names the assigner. Notices from before this was recorded fall back to the task creator.
 $assigners=[];
 foreach(v2query($db,"SELECT payload FROM notifications WHERE user_id=? AND kind='task_assigned' ORDER BY id",[$u])->fetchAll(PDO::FETCH_COLUMN) as $payload){
  $notice=json_decode($payload,true);
  if(isset($notice['task_id']))$assigners[(int)$notice['task_id']]=$notice['assigner_id']??null;
 }
 $groups=[];$people=[];
 foreach($tasks as $task){
  $project=$task['project_id'];
  if(!array_key_exists($project,$groups))$groups[$project]=in_array(v2role($db,$project,$u),['admin','member'],true)?[]:false;
  if($groups[$project]===false)continue;
  $known=$assigners[(int)$task['id']]??null;
  $task['assigner_id']=(int)($known??$task['creator_id']);$task['assigner_recorded']=$known!==null;
  $task['subtask_count']=(int)$task['subtask_count'];$task['subtask_done']=(int)$task['subtask_done'];
  $task['has_children']=$task['subtask_count']>0||(bool)$task['has_checklist'];
  $task['effective_progress']=$task['progress']!==null?(int)$task['progress']:($task['status']==='done'?100:0);
  $task['effective_due']=max((string)$task['due_at'],(string)$task['subtask_due'])?:null;
  $people[$task['assigner_id']]=null;$groups[$project][]=$task;
 }
 if($people){
  $marks=implode(',',array_fill(0,count($people),'?'));
  foreach(v2query($db,"SELECT u.id,f.username,UNIX_TIMESTAMP(v.updated_at) AS avatar FROM users u LEFT JOIN user_profiles f ON f.user_id=u.id
   LEFT JOIN user_avatars v ON v.user_id=u.id WHERE u.id IN ($marks)",array_keys($people))->fetchAll(PDO::FETCH_ASSOC) as $row)$people[(int)$row['id']]=$row;
 }
 $visible=[];
 foreach(array_filter($groups) as $project=>$group){
  $workflow=v2query($db,'SELECT 1 FROM workspace_kinds WHERE project_id=?',[$project])->fetchColumn()?null:tusProjectWorkflow($db,$project);
  $complete=v2permission($db,$project,$u,'complete')||v2permission($db,$project,$u,'edit_others');
  foreach($workflow?tusLabelTasks($db,$project,$group,$workflow):$group as $task){
   $person=$people[$task['assigner_id']];
   $task['assigner_username']=$person['username']??null;
   $task['assigner_name']=$person['username']??'کاربر '.$task['assigner_id'];
   $task['assigner_avatar']=isset($person['avatar'])?(int)$person['avatar']:null;
   $task['can_complete']=$complete;$task['workflow']=$workflow;$task['workspace_kind']=$workflow===null?'shared':'project';$visible[]=$task;
  }
 }
 return approvalDecorate($db,$visible);
}
function v2dispatch($db,$in,$act){
 if(strpos($act,'v2_')!==0)return;
 $u=auth($db,$in);$p=(int)($in['project_id']??0);v2actor($u);
 teamDispatch($db,$in,$act,$u);
 switch($act){
 case 'v2_profile':
 $name=strtolower(v2text($in,'username',64));
 if(!preg_match('/^[a-z0-9_]{3,32}$/',$name))out(['error'=>'username'],400);
 try{v2query($db,'INSERT INTO user_profiles(user_id,username) VALUES(?,?) ON DUPLICATE KEY UPDATE username=IF(user_id=VALUES(user_id),VALUES(username),username)',[$u,$name]);}
 catch(PDOException $e){if(($e->errorInfo[1]??null)!==1062)throw $e;out(['error'=>'username_taken'],409);}
 if(v2query($db,'SELECT username FROM user_profiles WHERE user_id=?',[$u])->fetchColumn()!==$name)out(['error'=>'username_taken'],409);
 out(['ok'=>true]);
 case 'v2_projects':
 $projects=v2query($db,"SELECT p.*,m.role,m.user_id AS current_user_id,COALESCE(w.kind,'project') AS kind,o.category,o.priority,a.filename AS attachment_name,s.color AS team_color,s.icon AS team_icon,s.archived AS team_archived,(pa.project_id IS NOT NULL) AS project_archived FROM projects p JOIN project_members m ON m.project_id=p.id LEFT JOIN workspace_kinds w ON w.project_id=p.id LEFT JOIN project_options o ON o.project_id=p.id LEFT JOIN project_attachments a ON a.project_id=p.id LEFT JOIN team_settings s ON s.team_id=p.id LEFT JOIN project_archives pa ON pa.project_id=p.id WHERE m.user_id=? ORDER BY p.id DESC",[$u])->fetchAll(PDO::FETCH_ASSOC);
 $seen=array_fill_keys(array_column($projects,'id'),true);
 if(in_array(teamWorkspaceRole($db,$u),['Owner','Admin'],true)){
  foreach(v2query($db,"SELECT p.*, 'team' AS kind,s.color AS team_color,s.icon AS team_icon,s.archived AS team_archived FROM projects p JOIN team_settings s ON s.team_id=p.id",[])->fetchAll(PDO::FETCH_ASSOC) as $team){
   if(isset($seen[$team['id']]))continue;
   $team['role']='viewer';$team['current_user_id']=$u;$projects[]=$team;$seen[$team['id']]=true;
  }
 }
 foreach(v2query($db,"SELECT p.*, 'project' AS kind,o.category,o.priority,a.filename AS attachment_name,
  (pa.project_id IS NOT NULL) AS project_archived FROM projects p
  LEFT JOIN project_options o ON o.project_id=p.id
  LEFT JOIN project_attachments a ON a.project_id=p.id
  LEFT JOIN project_archives pa ON pa.project_id=p.id
  WHERE p.id IN (
  SELECT l.project_id FROM team_projects l JOIN team_settings s ON s.team_id=l.team_id AND s.archived=0 JOIN team_members m ON m.team_id=l.team_id AND m.user_id=? AND m.active=1 JOIN team_roles r ON r.team_id=m.team_id AND r.role_name=m.role_name WHERE (r.permissions & 1024)<>0
  UNION SELECT l.project_id FROM team_project_recipients l JOIN team_settings s ON s.team_id=l.team_id AND s.archived=0 JOIN team_members m ON m.team_id=l.team_id AND m.user_id=l.user_id AND m.active=1 JOIN team_roles r ON r.team_id=m.team_id AND r.role_name=m.role_name WHERE l.user_id=? AND (r.permissions & 1024)<>0
 )",[$u,$u])->fetchAll(PDO::FETCH_ASSOC) as $p2){
  if(isset($seen[$p2['id']]))continue;
  $p2['role']=v2role($db,$p2['id'],$u);$p2['current_user_id']=$u;$projects[]=$p2;
 }
 $visible=[];
 foreach($projects as $project){
  if($project['kind']==='team'){
   $summary=teamSummary($db,$project['id'],$u);
   if(!$summary)continue;
   $project['team_summary']=$summary;
   $project['team_can_assign']=(bool)(teamMask($db,$project['id'],$u)&32);
  }
  $visible[]=$project;
 }
 out(['projects'=>$visible]);
 case 'v2_create_project':
 $title=v2text($in,'title');$due=v2due($in);$kind=$in['kind']??'project';
 if(!in_array($kind,['project','team','workflow'],true))out(['error'=>'invalid_kind'],400);
  if($kind!=='project'&&(array_key_exists('structure',$in)||array_key_exists('start_date',$in)))out(['error'=>'invalid_kind'],400);
  if(isset($in['structure'])&&!empty($in['stages']))out(['error'=>'duplicate_structure'],400);
  [$start]=pgRange($in['start_date']??null,$due?substr($due,0,10):null);
 $teamOptions=$kind==='team'?teamCreateOptions($db,$in,$u):null;
 $db->beginTransaction();
 $description=$kind==='project'?v2optionalText($in,'description',2000):($teamOptions['description']??'');
 $owner=$teamOptions['manager']??$u;
 v2query($db,'INSERT INTO projects(owner_id,title,due_at,description) VALUES(?,?,?,?)',[$owner,$title,$due,$description]);$p=(int)$db->lastInsertId();
 if($kind!=='project')v2query($db,'INSERT INTO workspace_kinds(project_id,kind) VALUES(?,?)',[$p,$kind]);
 if($kind==='team')teamCreateMembers($db,$p,$u,$teamOptions);
 else v2query($db,"INSERT INTO project_members VALUES(?,?,'admin')",[$p,$u]);
 if($kind==='project'){
  if(array_key_exists('form_team_id',$in)){
   $team=$in['form_team_id'];
   if($team!==null){
    if(!is_int($team)||$team<1)out(['error'=>'invalid_team'],400);
    // Validate the creator's permission before deriving the invitation list.
    v2teamRecipients($db,$team,$u,[]);
    $ids=array_map('intval',v2query($db,"SELECT m.user_id FROM team_members m
      JOIN team_roles r ON r.team_id=m.team_id AND r.role_name=m.role_name
      WHERE m.team_id=? AND m.active=1 AND m.user_id<>? AND (r.permissions & 1152)=1152",[$team,$u])->fetchAll(PDO::FETCH_COLUMN));
    if(count($ids)>100)out(['error'=>'invalid_assignee'],400);
    $in['team_members']=[['team_id'=>$team,'member_ids'=>$ids]];
   } else $in['team_members']=[];
   if(!empty($in['stages'])||!empty($in['invite_usernames']))out(['error'=>'invalid_project_draft'],400);
   v2query($db,'INSERT INTO project_form_teams(project_id,team_id) VALUES(?,?)',[$p,$team]);
  }
  v2projectDraft($db,$in,$p,$u);
  v2storeProjectAttachment($db,$p,$in['attachment']??null);
   if($start!==null)v2query($db,'UPDATE projects SET start_on=? WHERE id=?',[$start,$p]);
   if(array_key_exists('structure',$in))pgInitialize($db,$p,$u,$in['structure']);
   activityLog($db,$p,$u,'project.create',['title'=>$title]);
 }
 $db->commit();out(['id'=>$p]);
 case 'v2_project_description':
 $description=v2optionalText($in,'description',2000);
 v2lockProject($db,$p);v2requirePermission($db,$p,$u,'edit_project');
 if(v2query($db,'SELECT 1 FROM workspace_kinds WHERE project_id=?',[$p])->fetchColumn())out(['error'=>'invalid_kind'],400);
 v2query($db,'UPDATE projects SET description=? WHERE id=?',[$description,$p]);
  v2touchProject($db,$p);
 activityCommit($db,$p,$u);out(['ok'=>true]);
 case 'v2_project_access':
 if(!v2role($db,$p,$u))out(['error'=>'forbidden'],403);
 out(['permissions'=>v2permissionMask($db,$p,$u),'current_user_id'=>$u,'archived'=>(bool)v2query($db,'SELECT 1 FROM project_archives WHERE project_id=?',[$p])->fetchColumn()]);
 case 'v2_project_archive':
 $db->beginTransaction();
 if(!v2query($db,'SELECT id FROM projects WHERE id=? FOR UPDATE',[$p])->fetchColumn())out(['error'=>'not_found'],404);
 v2requirePermission($db,$p,$u,'archive_project');
 if(v2query($db,'SELECT 1 FROM workspace_kinds WHERE project_id=?',[$p])->fetchColumn())out(['error'=>'invalid_kind'],400);
 $archive=!empty($in['archived']);
 $changed=($archive?v2query($db,'INSERT IGNORE INTO project_archives(project_id,actor_id) VALUES(?,?)',[$p,$u])
  :v2query($db,'DELETE FROM project_archives WHERE project_id=?',[$p]))->rowCount();
 if($changed)activityLog($db,$p,$u,$archive?'project.archive':'project.restore');
 $db->commit();out(['ok'=>true]);
 case 'v2_project_upload':
 v2lockProject($db,$p);v2requirePermission($db,$p,$u,'attachment');
 if(v2query($db,'SELECT 1 FROM workspace_kinds WHERE project_id=?',[$p])->fetchColumn())out(['error'=>'invalid_kind'],400);
 if(v2query($db,'SELECT 1 FROM project_attachments WHERE project_id=?',[$p])->fetchColumn())out(['error'=>'attachment_exists'],409);
 if(!isset($in['attachment']))out(['error'=>'invalid_attachment'],400);
 v2storeProjectAttachment($db,$p,$in['attachment']);
 activityCommit($db,$p,$u);out(['ok'=>true]);
 case 'v2_project_attachment':
 if(!v2role($db,$p,$u))out(['error'=>'forbidden'],403);
 $file=v2query($db,'SELECT filename,content FROM project_attachments WHERE project_id=?',[$p])->fetch(PDO::FETCH_ASSOC);
 if(!$file)out(['error'=>'not_found'],404);
 out(['name'=>$file['filename'],'data'=>base64_encode($file['content'])]);
 case 'v2_delete_project':
 v2lockProject($db,$p);v2admin($db,$p,$u);
 if(v2query($db,'SELECT 1 FROM workspace_kinds WHERE project_id=?',[$p])->fetchColumn())out(['error'=>'invalid_kind'],400);
 v2query($db,"DELETE FROM notifications WHERE kind IN ('project_invite','task_assigned','task_ready','tasks_unassigned')
  AND JSON_UNQUOTE(JSON_EXTRACT(IF(JSON_VALID(payload),payload,'{}'),'$.project_id'))=?",[(string)$p]);
 v2query($db,'DELETE FROM projects WHERE id=?',[$p]);
 $db->commit();out(['ok'=>true]);
 case 'v2_tasks':
 if(!v2role($db,$p,$u))out(['error'=>'forbidden'],403);
 out([
   'workflow'=>v2query($db,'SELECT 1 FROM workspace_kinds WHERE project_id=?',[$p])->fetchColumn()?null:tusProjectWorkflow($db,$p),
   'tasks'=>approvalDecorate($db,tusLabelTasks($db,$p,v2query($db,'SELECT t.*,c.completed_at,g.category FROM project_tasks t LEFT JOIN task_completions c ON c.task_id=t.id LEFT JOIN project_task_categories g ON g.task_id=t.id WHERE t.project_id=? AND NOT EXISTS (SELECT 1 FROM project_phase_conversions x WHERE x.source_task_id=t.id) ORDER BY t.id',[$p])->fetchAll(PDO::FETCH_ASSOC))),
  'dependencies'=>v2query($db,'SELECT task_id,prerequisite_id FROM task_dependencies WHERE project_id=?',[$p])->fetchAll(PDO::FETCH_ASSOC),
   'assignments'=>v2query($db,'SELECT a.task_id,a.user_id,UNIX_TIMESTAMP(stamp.accepted_at) AS accepted_at FROM task_assignees a JOIN project_tasks t ON t.id=a.task_id LEFT JOIN project_assignment_times stamp ON stamp.task_id=a.task_id AND stamp.user_id=a.user_id WHERE t.project_id=? AND NOT EXISTS (SELECT 1 FROM project_phase_conversions c WHERE c.source_task_id=t.id)',[$p])->fetchAll(PDO::FETCH_ASSOC),
   'declined_assignments'=>v2role($db,$p,$u)==='admin'?v2query($db,"SELECT a.task_id,i.recipient_id AS user_id,COALESCE(f.username,CONCAT('کاربر ',i.recipient_id)) AS username FROM project_invitation_tasks a JOIN invitations i ON i.id=a.invitation_id LEFT JOIN user_profiles f ON f.user_id=i.recipient_id WHERE i.project_id=? AND NOT EXISTS (SELECT 1 FROM project_phase_conversions c WHERE c.source_task_id=a.task_id) AND (i.status IN ('rejected','revoked') OR (i.status='pending' AND i.expires_at<=NOW()))",[$p])->fetchAll(PDO::FETCH_ASSOC):[],
   'pending_assignments'=>v2role($db,$p,$u)==='admin'?v2query($db,"SELECT a.task_id,i.recipient_id AS user_id,COALESCE(f.username,CONCAT('کاربر ',i.recipient_id)) AS username FROM project_invitation_tasks a JOIN invitations i ON i.id=a.invitation_id LEFT JOIN user_profiles f ON f.user_id=i.recipient_id WHERE i.project_id=? AND NOT EXISTS (SELECT 1 FROM project_phase_conversions c WHERE c.source_task_id=a.task_id) AND i.status='pending' AND i.expires_at>NOW()",[$p])->fetchAll(PDO::FETCH_ASSOC):[]
 ]);
 case 'v2_stage_edit':
 case 'v2_stage_comments':
 case 'v2_stage_comment':
 $id=(int)($in['task_id']??0);
 if($act!=='v2_stage_comments')v2lockProject($db,$p);
 $role=v2role($db,$p,$u);
 if(!$role)out(['error'=>'forbidden'],403);
 if($act==='v2_stage_edit')v2requirePermission($db,$p,$u,'edit_others');
 if($act==='v2_stage_comment')v2requirePermission($db,$p,$u,'comment');
 if(!v2query($db,'SELECT 1 FROM project_tasks t LEFT JOIN workspace_kinds w ON w.project_id=t.project_id WHERE t.id=? AND t.project_id=? AND w.project_id IS NULL',[$id,$p])->fetchColumn())out(['error'=>'not_found'],404);
 if($act==='v2_stage_comments')out(['comments'=>array_reverse(v2query($db,"SELECT c.body,COALESCE(f.username,CONCAT('کاربر ',c.user_id)) AS username FROM project_stage_comments c LEFT JOIN user_profiles f ON f.user_id=c.user_id WHERE c.task_id=? ORDER BY c.id DESC LIMIT 100",[$id])->fetchAll(PDO::FETCH_ASSOC))]);
  if($act==='v2_stage_comment'){
   v2requireActiveTask($db,$p,$id);
   v2query($db,'INSERT INTO project_stage_comments(task_id,user_id,body) VALUES(?,?,?)',[$id,$u,v2text($in,'body',2000)]);
  }
 else {
   v2requireActiveTask($db,$p,$id);
   approvalCheckPending($db,$p,$id);
   $due=v2due($in);pgLegacyDue($db,$p,$id,$due);
  v2query($db,'UPDATE project_tasks SET title=?,priority=?,description=?,due_at=? WHERE id=? AND project_id=?',
    [v2text($in,'title'),v2priority($in),v2optionalText($in,'description',2000),$due,$id,$p]);
  if(array_key_exists('assignee_ids',$in)||array_key_exists('assignee_id',$in)){
   v2requirePermission($db,$p,$u,'assign');v2assign($db,$in,$p,$id);
   if(pgFormScope($db,$p)!==null){
    v2query($db,'UPDATE project_tasks SET auto_assign=0 WHERE id=?',[$id]);
    pgRefreshAutoOwners($db,$p);
   }
  }
   v2touchProject($db,$p);
 }
 activityCommit($db,$p,$u);out(['ok'=>true]);
 case 'v2_members':
 if(!v2role($db,$p,$u))out(['error'=>'forbidden'],403);
 $isTeam=(bool)v2query($db,"SELECT 1 FROM workspace_kinds WHERE project_id=? AND kind='team'",[$p])->fetchColumn();
 $members=v2query($db,'SELECT m.user_id,m.role,f.username,UNIX_TIMESTAMP(v.updated_at) AS avatar FROM project_members m LEFT JOIN user_profiles f ON f.user_id=m.user_id LEFT JOIN user_avatars v ON v.user_id=m.user_id WHERE m.project_id=?',[$p])->fetchAll(PDO::FETCH_ASSOC);
 $seen=array_fill_keys(array_column($members,'user_id'),true);
 foreach(v2query($db,"SELECT m.user_id,f.username,UNIX_TIMESTAMP(v.updated_at) AS avatar FROM team_members m JOIN team_settings s ON s.team_id=m.team_id AND s.archived=0 JOIN team_roles r ON r.team_id=m.team_id AND r.role_name=m.role_name LEFT JOIN user_profiles f ON f.user_id=m.user_id LEFT JOIN user_avatars v ON v.user_id=m.user_id WHERE (r.permissions & 1024)<>0 AND m.active=1 AND
  (EXISTS(SELECT 1 FROM team_projects l WHERE l.team_id=m.team_id AND l.project_id=?) OR EXISTS(SELECT 1 FROM team_project_recipients l WHERE l.team_id=m.team_id AND l.user_id=m.user_id AND l.project_id=?))",[$p,$p])->fetchAll(PDO::FETCH_ASSOC) as $member){
  if(isset($seen[$member['user_id']]))continue;
  $member['role']=v2role($db,$p,$member['user_id']);$member['inherited']=true;$members[]=$member;$seen[$member['user_id']]=true;
 }
 if(!$isTeam){
  $isAdmin=v2role($db,$p,$u)==='admin';
  foreach($members as &$member){
   // A team can give a direct viewer more access.
   if($member['role']==='viewer')$member['role']=v2role($db,$p,$member['user_id']);
   if($isAdmin)$member+=v2memberActions($db,$p,$member['user_id'],$member['role'],empty($member['inherited']));
  }
  unset($member);
 }
 out(['members'=>$members]);
 case 'v2_create_task':
 v2lockProject($db,$p);v2requirePermission($db,$p,$u,'edit_others');
 if(!empty($in['assignee_ids'])||!empty($in['assignee_id']))v2requirePermission($db,$p,$u,'assign');
 $id=v2insertTask($db,$in,$p,$u);
 if(pgFormScope($db,$p)!==null&&empty($in['assignee_ids'])&&empty($in['assignee_id'])){
  v2query($db,'UPDATE project_tasks SET auto_assign=1 WHERE id=?',[$id]);
  pgSetAssignees($db,$p,$id,pgFormDefaultOwners($db,$p)??[]);
 } else v2assign($db,$in,$p,$id);
  v2touchProject($db,$p);
 activityCommit($db,$p,$u);out(['id'=>$id]);
 case 'v2_task_note':
 $id=(int)($in['task_id']??0);
 $description=($in['description']??'')===''?'':v2text($in,'description',2000);
 v2lockProject($db,$p);v2requirePermission($db,$p,$u,'edit_others');
  v2requireActiveTask($db,$p,$id);
 v2query($db,'UPDATE project_tasks SET description=? WHERE id=?',[$description,$id]);
  v2touchProject($db,$p);
 activityCommit($db,$p,$u);out(['ok'=>true]);
 case 'v2_member_access':
 $member=(int)($in['user_id']??0);$role=$in['role']??'';
 if(!in_array($role,['member','viewer','remove'],true))out(['error'=>'role'],400);
 if(v2query($db,"SELECT 1 FROM workspace_kinds WHERE project_id=? AND kind='team'",[$p])->fetchColumn()){
  teamDispatch($db,['team_id'=>$p,'user_id'=>$member,'role'=>['member'=>'Member','viewer'=>'Viewer','remove'=>'remove'][$role]],'v2_team_member',$u);
 }
 v2lockProject($db,$p);v2admin($db,$p,$u);
 $previous=v2role($db,$p,$member);
 if(!$previous||$previous==='admin')out(['error'=>'forbidden'],403);
 $reviewers=approvalReviewers($db,[$p]);
 if($role!=='member'){
  v2query($db,'DELETE a FROM task_assignees a JOIN project_tasks t ON t.id=a.task_id WHERE t.project_id=? AND a.user_id=?',[$p,$member]);
   v2query($db,'DELETE a FROM phase_assignees a JOIN project_phases f ON f.id=a.phase_id WHERE f.project_id=? AND a.user_id=?',[$p,$member]);
  v2query($db,"UPDATE invitations SET status='revoked' WHERE project_id=? AND recipient_id=? AND status='pending'",[$p,$member]);
 }
 if($role==='remove'){
  v2query($db,'DELETE FROM project_members WHERE project_id=? AND user_id=?',[$p,$member]);
  v2query($db,'DELETE FROM team_project_recipients WHERE project_id=? AND user_id=?',[$p,$member]);
 }
 else v2query($db,'UPDATE project_members SET role=? WHERE project_id=? AND user_id=?',[$role,$p,$member]);
 // A team link can still grant the old access. Undo everything, including the removed assignments.
 if(v2role($db,$p,$member)!==($role==='remove'?false:$role))out(['error'=>'inherited_access'],409);
 approvalReportLost($db,$reviewers);
  v2touchProject($db,$p);activityCommit($db,$p,$u);out(['ok'=>true]);
 case 'v2_assign':
 $id=(int)($in['task_id']??0);
 v2lockProject($db,$p);v2requirePermission($db,$p,$u,'assign');
  v2requireActiveTask($db,$p,$id);
 v2assign($db,$in,$p,$id);
  v2touchProject($db,$p);
 activityCommit($db,$p,$u);out(['ok'=>true]);
 case 'v2_schedule':
 $id=(int)($in['task_id']??0);$due=v2due($in);
 v2lockProject($db,$p);v2requirePermission($db,$p,$u,$id?'edit_others':'edit_project');
 if($id){
   v2requireActiveTask($db,$p,$id);pgLegacyDue($db,$p,$id,$due);
  v2query($db,'UPDATE project_tasks SET due_at=? WHERE id=? AND project_id=?',[$due,$id,$p]);
 }
  else {
   $start=v2query($db,'SELECT start_on FROM projects WHERE id=?',[$p])->fetchColumn();
   pgRange($start?:null,$due?substr($due,0,10):null);
   v2query($db,'UPDATE projects SET due_at=? WHERE id=?',[$due,$p]);
  }
  v2touchProject($db,$p);
 activityCommit($db,$p,$u);out(['ok'=>true]);
 case 'v2_my_tasks':
 out(['tasks'=>v2myTasks($db,$u)]);
 case 'v2_my_task_avatars':
 // Pictures are readable only for people who assigned the caller a visible task.
 $wanted=$in['user_ids']??null;
 if(!is_array($wanted)||count($wanted)>50)out(['error'=>'invalid_user_ids'],400);
 $allowed=[];foreach(v2myTasks($db,$u) as $task)if($task['assigner_avatar']!==null)$allowed[$task['assigner_id']]=$task['assigner_avatar'];
 $avatars=[];
 foreach($wanted as $id){
  if(!is_int($id)||!isset($allowed[$id])||isset($avatars[$id]))continue;
  $image=v2query($db,'SELECT image FROM user_avatars WHERE user_id=?',[$id])->fetchColumn();
  if($image!==false)$avatars[$id]=['version'=>$allowed[$id],'image'=>base64_encode($image)];
 }
 out(['avatars'=>(object)$avatars]);
 case 'v2_assignment_overview':
 // Read-only desktop overview. Historic rows identify the creator, not an unrecorded assigning actor.
 $incoming=v2query($db,"SELECT t.*,p.title AS project_title,COALESCE(f.username,CONCAT('کاربر ',t.creator_id)) AS creator_name,
  UNIX_TIMESTAMP(stamp.accepted_at) AS assigned_at,
  EXISTS (SELECT 1 FROM task_dependencies d JOIN project_tasks pre ON pre.id=d.prerequisite_id WHERE d.task_id=t.id AND pre.status<>'done') AS blocked
  FROM project_tasks t JOIN task_assignees a ON a.task_id=t.id JOIN projects p ON p.id=t.project_id
  LEFT JOIN user_profiles f ON f.user_id=t.creator_id LEFT JOIN project_assignment_times stamp ON stamp.task_id=t.id AND stamp.user_id=a.user_id
  WHERE a.user_id=? AND NOT EXISTS (SELECT 1 FROM project_phase_conversions c WHERE c.source_task_id=t.id)",[$u])->fetchAll(PDO::FETCH_ASSOC);
 $outgoing=v2query($db,"SELECT t.*,p.title AS project_title,a.user_id AS recipient_id,
  COALESCE(f.username,CONCAT('کاربر ',a.user_id)) AS recipient_name,UNIX_TIMESTAMP(stamp.accepted_at) AS assigned_at
  FROM project_tasks t JOIN task_assignees a ON a.task_id=t.id JOIN projects p ON p.id=t.project_id
  LEFT JOIN user_profiles f ON f.user_id=a.user_id LEFT JOIN project_assignment_times stamp ON stamp.task_id=t.id AND stamp.user_id=a.user_id
  WHERE t.creator_id=? AND a.user_id<>? AND NOT EXISTS (SELECT 1 FROM project_phase_conversions c WHERE c.source_task_id=t.id)",[$u,$u])->fetchAll(PDO::FETCH_ASSOC);
 $result=['received'=>[],'sent'=>[]];$visibility=[];$workflows=[];
 foreach(['received'=>$incoming,'sent'=>$outgoing] as $direction=>$rows){
  $groups=[];
  foreach($rows as $task){
   $project=$task['project_id'];
   if(!array_key_exists($project,$visibility))$visibility[$project]=in_array(v2role($db,$project,$u),['admin','member'],true);
   if(!$visibility[$project])continue;
   if($direction==='sent'&&!in_array(v2role($db,$project,(int)$task['recipient_id']),['admin','member'],true))continue;
   $groups[$project][]=$task;
  }
  foreach($groups as $project=>$group){
   if(!array_key_exists($project,$workflows))$workflows[$project]=v2query($db,'SELECT 1 FROM workspace_kinds WHERE project_id=?',[$project])->fetchColumn()?null:tusProjectWorkflow($db,$project);
   $workflow=$workflows[$project];
   foreach($workflow?tusLabelTasks($db,$project,$group,$workflow):$group as $task){$task['workflow']=$workflow;$result[$direction][]=$task;}
  }
 }
 out($result);
 case 'v2_dependency':
 case 'v2_remove_dependency':
 $id=(int)($in['task_id']??0);$pre=(int)($in['prerequisite_id']??0);
 v2lockProject($db,$p);v2admin($db,$p,$u);
  if($id===$pre || (int)v2query($db,'SELECT COUNT(*) FROM project_tasks WHERE project_id=? AND id IN (?,?)',[$p,$id,$pre])->fetchColumn()!==2){$db->rollBack();out(['error'=>'invalid_dependency'],400);}
  v2requireActiveTask($db,$p,$id);v2requireActiveTask($db,$p,$pre);
  $parents=v2query($db,'SELECT id,parent_id FROM project_tasks WHERE project_id=? AND id IN (?,?)',[$p,$id,$pre])->fetchAll(PDO::FETCH_ASSOC);
  foreach($parents as $node)if($node['parent_id']!==null&&in_array((int)$node['parent_id'],[$id,$pre],true))out(['error'=>'invalid_dependency'],400);
 if($act==='v2_remove_dependency'){
  $removed=v2query($db,"DELETE d FROM task_dependencies d JOIN project_tasks pre ON pre.id=d.prerequisite_id WHERE d.project_id=? AND d.task_id=? AND d.prerequisite_id=? AND pre.status<>'done'",[$p,$id,$pre])->rowCount();
  if($removed)v2notifyReady($db,'t.id=?',$id);
  else v2query($db,'DELETE FROM task_dependencies WHERE project_id=? AND task_id=? AND prerequisite_id=?',[$p,$id,$pre]);
   v2touchProject($db,$p);activityCommit($db,$p,$u);out(['ok'=>true]);
 }
 if(v2query($db,"SELECT 1 FROM project_tasks t JOIN project_tasks pre ON pre.id=? WHERE t.id=? AND t.status<>'todo' AND pre.status<>'done'",[$pre,$id])->fetchColumn())out(['error'=>'blocked'],409);
  $edges=pgDependencyGraph($db,$p);
 $stack=[$pre];$seen=[];
 while($stack){$x=array_pop($stack);if($x===$id){$db->rollBack();out(['error'=>'cycle'],409);}if(isset($seen[$x]))continue;$seen[$x]=true;foreach($edges as $e)if((int)$e['task_id']===$x)$stack[]=(int)$e['prerequisite_id'];}
  v2query($db,"INSERT IGNORE INTO task_dependencies(project_id,task_id,prerequisite_id,dependency_type) VALUES(?,?,?,'FS')",[$p,$id,$pre]);
  pgRebuild($db,$p);v2touchProject($db,$p);activityCommit($db,$p,$u);out(['ok'=>true]);
 case 'v2_notifications':
 out(['notifications'=>v2query($db,'SELECT * FROM notifications WHERE user_id=? ORDER BY id DESC LIMIT 100',[$u])->fetchAll(PDO::FETCH_ASSOC)]);
 case 'v2_read_notification':
 v2query($db,'UPDATE notifications SET read_at=NOW() WHERE id=? AND user_id=?',[(int)($in['id']??0),$u]);out(['ok'=>true]);
 case 'v2_project_invitations':
 v2admin($db,$p,$u);
 out(['invitations'=>v2query($db,"SELECT i.id,i.role,i.expires_at,f.username FROM invitations i LEFT JOIN user_profiles f ON f.user_id=i.recipient_id WHERE i.project_id=? AND i.status='pending' AND i.expires_at>NOW() ORDER BY i.id",[$p])->fetchAll(PDO::FETCH_ASSOC)]);
 case 'v2_reject':
 v2query($db,"UPDATE invitations SET status='rejected' WHERE id=? AND recipient_id=? AND status='pending'",[(int)($in['invitation_id']??0),$u]);
 out(['ok'=>true]);
 case 'v2_revoke':
 if(v2query($db,"SELECT 1 FROM workspace_kinds WHERE project_id=? AND kind='team'",[$p])->fetchColumn())teamRequire($db,$p,$u,'members');
 else v2admin($db,$p,$u);v2query($db,"UPDATE invitations SET status='revoked' WHERE id=? AND project_id=? AND status='pending'",[(int)($in['invitation_id']??0),$p]);out(['ok'=>true]);
 case 'v2_status':
 $id=(int)($in['task_id']??0);$status=$in['status']??'';
 if(!in_array($status,['todo','doing','done'],true))out(['error'=>'status'],400);
 $t=v2query($db,'SELECT project_id FROM project_tasks WHERE id=?',[$id])->fetchColumn();
 if(!$t||!v2role($db,$t,$u))out(['error'=>'forbidden'],403);
 v2lockProject($db,$t);
  v2requireActiveTask($db,$t,$id);
 $role=v2role($db,$t,$u);
 if(!v2permission($db,$t,$u,'edit_others')&&(!v2permission($db,$t,$u,'complete')||!v2query($db,'SELECT 1 FROM task_assignees WHERE task_id=? AND user_id=?',[$id,$u])->fetchColumn())){$db->rollBack();out(['error'=>'forbidden'],403);}
  if(pgHasChildren($db,$t,$id))out(['error'=>'derived_progress'],409);
 if($status!=='todo'&&v2query($db,"SELECT 1 FROM task_dependencies d JOIN project_tasks t ON t.id=d.prerequisite_id WHERE d.task_id=? AND t.status<>'done' LIMIT 1",[$id])->fetchColumn()){$db->rollBack();out(['error'=>'blocked'],409);}
 if($status!=='done'&&v2query($db,"SELECT 1 FROM task_dependencies d JOIN project_tasks t ON t.id=d.task_id WHERE d.prerequisite_id=? AND t.status<>'todo' LIMIT 1",[$id])->fetchColumn())out(['error'=>'blocked'],409);
 approvalGuard($db,$t,$id,$status);
 if(array_key_exists('custom_status_id',$in)){pgProjectOnly($db,$t);tusValidateProjectChoice($db,$t,$in['custom_status_id'],$status);}
 $changed=v2query($db,'UPDATE project_tasks SET status=? WHERE id=? AND status<>?',[$status,$id,$status])->rowCount();
 if($changed&&$status==='done'){
  approvalConsume($db,$id);
  v2query($db,'INSERT INTO task_completions(task_id,completed_at) VALUES(?,UTC_TIMESTAMP()) ON DUPLICATE KEY UPDATE completed_at=VALUES(completed_at)',[$id]);
  v2notifyReady($db,'EXISTS (SELECT 1 FROM task_dependencies d WHERE d.task_id=t.id AND d.prerequisite_id=?)',$id);
 }elseif($changed){
  if($status==='todo')approvalConsume($db,$id);
  v2query($db,'DELETE FROM task_completions WHERE task_id=?',[$id]);
 }
  if($changed)pgLegacyStatus($db,$t,$id,$status);
  if(array_key_exists('custom_status_id',$in))tusSetTaskLabel($db,$t,$id,$in['custom_status_id']);
  if($changed||array_key_exists('custom_status_id',$in))v2touchProject($db,$t);
 activityCommit($db,$t,$u);out(['ok'=>true]);
 case 'v2_invite':
 $isTeam=(bool)v2query($db,"SELECT 1 FROM workspace_kinds WHERE project_id=? AND kind='team'",[$p])->fetchColumn();
 if($isTeam)teamRequire($db,$p,$u,'members');else v2admin($db,$p,$u);
 $role=$in['role']??'member';
 if(!in_array($role,['member','viewer'],true))out(['error'=>'role'],400);
 if($isTeam&&((($role==='member'?1920:1024)&~teamMask($db,$p,$u))!==0))out(['error'=>'forbidden'],403);
 $name=$in['username']??'';if(!is_string($name))out(['error'=>'username'],400);
 $name=strtolower(trim($name));$recipient=null;$token=null;
 if($name!==''){$recipient=v2query($db,'SELECT user_id FROM user_profiles WHERE username=?',[$name])->fetchColumn();if(!$recipient)out(['error'=>'not_found'],404);}
 else $token=bin2hex(random_bytes(32));
 v2lockProject($db,$p);
 if($isTeam){
  $mask=teamRequire($db,$p,$u,'members');
  if((($role==='member'?1920:1024)&~$mask)!==0)out(['error'=>'forbidden'],403);
 }
 v2query($db,"INSERT INTO invitations(project_id,inviter_id,recipient_id,token_hash,role,expires_at) VALUES(?,?,?,?,?,DATE_ADD(NOW(),INTERVAL 7 DAY))",[$p,$u,$recipient,$token?hash('sha256',$token):null,$role]);
 $id=(int)$db->lastInsertId();
 if($recipient)v2notify($db,$recipient,'project_invite',['project_id'=>$p,'invitation_id'=>$id]);
 $db->commit();out(['id'=>$id,'invite_token'=>$token]);
 case 'v2_invitations':
 out(['invitations'=>v2query($db,"SELECT i.id,i.role,p.title,COALESCE(w.kind,'project') AS kind FROM invitations i JOIN projects p ON p.id=i.project_id LEFT JOIN workspace_kinds w ON w.project_id=p.id WHERE i.recipient_id=? AND i.status='pending' AND i.expires_at>NOW()",[$u])->fetchAll(PDO::FETCH_ASSOC)]);
 case 'v2_accept':
 $token=$in['invite_token']??'';
 if(is_string($token)&&strlen($token)===64)$s=v2query($db,"SELECT id,project_id FROM invitations WHERE token_hash=? AND recipient_id IS NULL AND status='pending' AND expires_at>NOW()",[hash('sha256',$token)]);
 else $s=v2query($db,"SELECT id,project_id FROM invitations WHERE id=? AND recipient_id=? AND status='pending' AND expires_at>NOW()",[(int)($in['invitation_id']??0),$u]);
 $i=$s->fetch(PDO::FETCH_ASSOC);
 if(!$i)out(['error'=>'invalid_invite'],403);
 v2lockProject($db,$i['project_id']);
 $i=v2query($db,"SELECT * FROM invitations WHERE id=? AND status='pending' AND expires_at>NOW() FOR UPDATE",[$i['id']])->fetch(PDO::FETCH_ASSOC);
 if(!$i){$db->rollBack();out(['error'=>'invalid_invite'],403);}
 $isTeam=(bool)v2query($db,"SELECT 1 FROM workspace_kinds WHERE project_id=? AND kind='team'",[$i['project_id']])->fetchColumn();
 if($isTeam){
  $teamRole=teamInviteRoleName($i['role']);
  $mask=teamMask($db,$i['project_id'],$i['inviter_id']);
  $grant=(int)v2query($db,'SELECT permissions FROM team_roles WHERE team_id=? AND role_name=?',[$i['project_id'],$teamRole])->fetchColumn();
  if(!($mask & 1)||!$grant||($grant & ~$mask)){$db->rollBack();out(['error'=>'invalid_invite'],403);}
  if(v2query($db,'SELECT 1 FROM team_members WHERE team_id=? AND user_id=? AND active=0',[$i['project_id'],$u])->fetchColumn())out(['error'=>'invalid_invite'],403);
 } elseif(v2role($db,$i['project_id'],$i['inviter_id'])!=='admin'){$db->rollBack();out(['error'=>'invalid_invite'],403);}
 $origin=v2query($db,'SELECT team_id FROM team_invitation_origins WHERE invitation_id=?',[$i['id']])->fetchColumn();
 if($origin){
  if(!v2query($db,"SELECT 1 FROM team_members m JOIN team_settings s ON s.team_id=m.team_id AND s.archived=0 JOIN team_roles r ON r.team_id=m.team_id AND r.role_name=m.role_name WHERE m.team_id=? AND m.user_id=? AND m.active=1 AND (r.permissions & 1024)<>0",[$origin,$u])->fetchColumn())out(['error'=>'invalid_invite'],403);
  v2query($db,'INSERT IGNORE INTO team_project_recipients VALUES(?,?,?)',[$origin,$i['project_id'],$u]);
 } else v2query($db,'INSERT INTO project_members(project_id,user_id,role) VALUES(?,?,?) ON DUPLICATE KEY UPDATE user_id=VALUES(user_id)',
  [$i['project_id'],$u,$isTeam?($i['role']==='viewer'?'viewer':'member'):$i['role']]);
 if($isTeam&&!v2query($db,'SELECT 1 FROM team_members WHERE team_id=? AND user_id=?',[$i['project_id'],$u])->fetchColumn()){
  v2query($db,'INSERT INTO team_members(team_id,user_id,role_name) VALUES(?,?,?)',[$i['project_id'],$u,$teamRole]);
  teamLog($db,$i['project_id'],$u,'add_member',$u);
 }
 if(in_array(v2role($db,$i['project_id'],$u),['admin','member'],true)){
  v2query($db,'INSERT IGNORE INTO phase_assignees(phase_id,user_id)
   SELECT a.phase_id,? FROM project_invitation_phases a JOIN project_phases f ON f.id=a.phase_id
   WHERE a.invitation_id=? AND f.project_id=?',[$u,$i['id'],$i['project_id']]);
  $pending=v2query($db,'SELECT a.task_id FROM project_invitation_tasks a JOIN project_tasks t ON t.id=a.task_id WHERE a.invitation_id=? AND t.project_id=?',[$i['id'],$i['project_id']])->fetchAll(PDO::FETCH_COLUMN);
  foreach($pending as $task){
   $current=v2query($db,'SELECT user_id FROM task_assignees WHERE task_id=?',[$task])->fetchAll(PDO::FETCH_COLUMN);
   if(!in_array($u,array_map('intval',$current),true))v2assign($db,['assignee_ids'=>[...$current,$u]],$i['project_id'],$task,(int)$i['inviter_id']);
  }
 }
 $kind=v2query($db,'SELECT kind FROM workspace_kinds WHERE project_id=?',[$i['project_id']])->fetchColumn()?:'project';
  v2query($db,"UPDATE invitations SET status='accepted' WHERE id=?",[$i['id']]);v2touchProject($db,$i['project_id']);activityCommit($db,$i['project_id'],$u);out(['ok'=>true,'kind'=>$kind]);
 default:out(['error'=>'unknown_action'],400);
 }
}
