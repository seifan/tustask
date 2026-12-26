<?php
// Permission bits are stable so custom roles can be stored without schema changes.
const TEAM_PERMISSIONS = [
 'members'=>1,'roles'=>2,'create_project'=>4,'edit_project'=>8,'archive_project'=>16,
 'assign'=>32,'edit_others'=>64,'complete'=>128,'comment'=>256,'attachment'=>512,'view'=>1024
];
// People join a team only by accepting an invitation. invitations.role can carry only these
// built-in roles; custom roles are assigned after the person has joined.
const TEAM_INVITE_ROLES = ['Supervisor'=>'admin','Member'=>'member','Viewer'=>'viewer'];
function teamInviteRoleName($invitationRole) {
 return array_search($invitationRole,TEAM_INVITE_ROLES,true)?:'Member';
}
function teamInvite($db,$team,$inviter,$recipient,$roleName) {
 if(!isset(TEAM_INVITE_ROLES[$roleName]))out(['error'=>'invite_role'],400);
 if(v2query($db,"SELECT 1 FROM invitations WHERE project_id=? AND recipient_id=? AND status='pending' AND expires_at>NOW()",[$team,$recipient])->fetchColumn())
  out(['error'=>'already_invited'],409);
 v2query($db,"INSERT INTO invitations(project_id,inviter_id,recipient_id,role,expires_at) VALUES(?,?,?,?,DATE_ADD(NOW(),INTERVAL 7 DAY))",
  [$team,$inviter,$recipient,TEAM_INVITE_ROLES[$roleName]]);
 $id=(int)$db->lastInsertId();
 v2notify($db,$recipient,'project_invite',['project_id'=>$team,'invitation_id'=>$id]);
 teamLog($db,$team,$inviter,'invite_member',$recipient);
 return $id;
}
function teamInit($db,$id,$owner) {
 v2query($db,'INSERT INTO team_settings(team_id,manager_id) VALUES(?,?)',[$id,$owner]);
 foreach(['Team Manager'=>2047,'Supervisor'=>2028,'Member'=>1920,'Viewer'=>1024] as $name=>$mask)
  v2query($db,'INSERT INTO team_roles VALUES(?,?,?)',[$id,$name,$mask]);
 v2query($db,"INSERT INTO team_members(team_id,user_id,role_name) VALUES(?,?,'Team Manager')",[$id,$owner]);
}
function teamCreateOptions($db,$in,$creator) {
 $description=v2optionalText($in,'description',2000);
 $color=$in['color']??'#5477c4';$icon=$in['icon']??'people';
 if(!is_string($color)||!preg_match('/^#[0-9a-fA-F]{6}$/D',$color)||!in_array($icon,['people','code','design','briefcase','star'],true))out(['error'=>'invalid_team'],400);
 $manager=$in['manager_id']??$creator;$members=$in['members']??[];
 if(!(is_int($manager)||is_string($manager))||!ctype_digit((string)$manager)||!(int)$manager||!is_array($members)||count($members)>100)out(['error'=>'invalid_members'],400);
 $manager=(int)$manager;
 // Nobody is made manager without consent; the creator can hand over later with v2_team_transfer.
 if($manager!==$creator)out(['error'=>'manager_invite'],400);
 $roles=[];
 foreach($members as $member){
  if(!is_array($member))out(['error'=>'invalid_members'],400);
  $id=$member['user_id']??null;$role=$member['role']??'Member';
  if(!(is_int($id)||is_string($id))||!ctype_digit((string)$id)||!(int)$id||!in_array($role,['Supervisor','Member','Viewer'],true))out(['error'=>'invalid_members'],400);
  $id=(int)$id;
  if(isset($roles[$id]))out(['error'=>'invalid_members'],400);
  $roles[$id]=$role;
 }
 unset($roles[$manager]);
 foreach(array_merge([$manager],array_keys($roles)) as $id)
  if(!v2query($db,'SELECT 1 FROM users WHERE id=?',[$id])->fetchColumn())out(['error'=>'invalid_members'],400);
 return compact('description','color','icon','manager','roles');
}
function teamCreateMembers($db,$team,$creator,$options) {
 $manager=$options['manager'];
 teamInit($db,$team,$manager);
 v2query($db,'UPDATE team_settings SET color=?,icon=? WHERE team_id=?',[$options['color'],$options['icon'],$team]);
 v2query($db,"INSERT INTO project_members VALUES(?,?,'admin')",[$team,$manager]);
 teamLog($db,$team,$creator,'create',$team);
 foreach($options['roles'] as $id=>$role)teamInvite($db,$team,$manager,$id,$role);
}
function teamLog($db,$team,$user,$action,$entity) {
 v2query($db,'INSERT INTO team_activity(team_id,actor_id,action,entity_id) VALUES(?,?,?,?)',[$team,$user,$action,$entity]);
}
function teamMasks($db,$teams,$user) {
 $teams=v2ids($teams);
 if(!$teams)return [];
 $masks=array_fill_keys($teams,in_array(teamWorkspaceRole($db,$user),['Owner','Admin'],true)?1024:0);
 foreach(v2query($db,'SELECT m.team_id,r.permissions FROM team_members m JOIN team_roles r ON r.team_id=m.team_id AND r.role_name=m.role_name WHERE m.user_id=? AND m.active=1 AND m.team_id IN ('.v2placeholders($teams).')',array_merge([$user],$teams))->fetchAll(PDO::FETCH_NUM) as [$team,$value])
  $masks[(int)$team]|=(int)$value;
 return $masks;
}
function teamMask($db,$team,$user) {
 return teamMasks($db,[$team],$user)[(int)$team];
}
function teamRequire($db,$team,$user,$permission) {
 $mask=teamMask($db,$team,$user);
 if(!($mask & TEAM_PERMISSIONS[$permission]))out(['error'=>'forbidden'],403);
 return $mask;
}
function teamWorkspaceRole($db,$user) {
 return v2query($db,'SELECT role_name FROM workspace_roles WHERE user_id=?',[$user])->fetchColumn()?:'User';
}
// Card data for the teams list (team_id => summary), only for teams the user can view.
// The query count is fixed no matter how many teams are passed.
function teamSummaries($db,$ids,$user) {
 $ids=v2ids($ids);
 if(!$ids)return [];
 $settings=v2query($db,'SELECT s.team_id,s.manager_id,f.username FROM team_settings s LEFT JOIN user_profiles f ON f.user_id=s.manager_id WHERE s.team_id IN ('.v2placeholders($ids).')',$ids)->fetchAll(PDO::FETCH_ASSOC);
 $masks=teamMasks($db,array_column($settings,'team_id'),$user);
 $summaries=[];
 foreach($settings as $s)if($masks[(int)$s['team_id']] & 1024)
  $summaries[(int)$s['team_id']]=['manager_id'=>$s['manager_id'],'manager_name'=>$s['username'],'member_count'=>0,'members'=>[],'projects'=>[]];
 if(!$summaries)return [];
 $teams=array_keys($summaries);$in=v2placeholders($teams);
 // Manager first, then by user id; the card shows the first four.
 foreach(v2query($db,"SELECT m.team_id,m.user_id,f.username,m.role_name FROM team_members m JOIN team_settings s ON s.team_id=m.team_id LEFT JOIN user_profiles f ON f.user_id=m.user_id
  WHERE m.team_id IN ($in) AND m.active=1 ORDER BY m.team_id,(m.user_id=s.manager_id) DESC,m.user_id",$teams)->fetchAll(PDO::FETCH_ASSOC) as $member){
  $team=(int)$member['team_id'];unset($member['team_id']);
  if($summaries[$team]['member_count']++<4)$summaries[$team]['members'][]=$member;
 }
 $links=v2query($db,"SELECT l.team_id,p.id,p.title FROM (SELECT team_id,project_id FROM team_projects WHERE team_id IN ($in)
  UNION SELECT team_id,project_id FROM team_project_recipients WHERE team_id IN ($in)) l JOIN projects p ON p.id=l.project_id ORDER BY l.team_id,p.id",array_merge($teams,$teams))->fetchAll(PDO::FETCH_ASSOC);
 $roles=v2roles($db,array_column($links,'id'),$user);
 foreach($links as $link)if($roles[(int)$link['id']])
  $summaries[(int)$link['team_id']]['projects'][]=['id'=>$link['id'],'title'=>$link['title']];
 return $summaries;
}
function teamSummary($db,$id,$user) { return teamSummaries($db,[$id],$user)[(int)$id]??null; }
// People who can hold tasks in the team or its projects now, as [project => [user, ...]]. Call before changing
// the team: it also locks those projects, so nobody is assigned while access is being removed.
function teamAssignees($db,$team) {
 $projects=v2query($db,'SELECT id FROM projects WHERE id=? OR id IN (SELECT project_id FROM team_projects WHERE team_id=?)
  OR id IN (SELECT project_id FROM team_project_recipients WHERE team_id=?) ORDER BY id FOR UPDATE',[$team,$team,$team])->fetchAll(PDO::FETCH_COLUMN);
 $held=[];
 foreach($projects as $project)
  foreach(v2query($db,'SELECT m.user_id FROM team_members m WHERE m.team_id=? AND (
    EXISTS(SELECT 1 FROM task_assignees a JOIN project_tasks t ON t.id=a.task_id WHERE t.project_id=? AND a.user_id=m.user_id)
    OR EXISTS(SELECT 1 FROM phase_assignees a JOIN project_phases f ON f.id=a.phase_id WHERE f.project_id=? AND a.user_id=m.user_id))
    ORDER BY m.user_id LOCK IN SHARE MODE',[$team,$project,$project])->fetchAll(PDO::FETCH_COLUMN) as $member)
   if(in_array(v2role($db,$project,(int)$member),['admin','member'],true))$held[(int)$project][]=(int)$member;
 return $held;
}
// Call after the change with the earlier list. Whoever can no longer work on a project is unassigned from its
// tasks and phases, and the project manager gets one notice per project.
function teamReleaseAssignees($db,$held,$actor) {
 foreach($held as $project=>$members){
  $lost=array_values(array_filter($members,fn($member)=>!in_array(v2role($db,$project,$member),['admin','member'],true)));
  if(!$lost)continue;
  $before=activitySnapshot($db,$project);
  $marks=implode(',',array_fill(0,count($lost),'?'));
  $tasks=v2query($db,"SELECT COUNT(DISTINCT t.id) FROM task_assignees a JOIN project_tasks t ON t.id=a.task_id WHERE t.project_id=? AND a.user_id IN ($marks)
   AND NOT EXISTS (SELECT 1 FROM project_phase_conversions c WHERE c.source_task_id=t.id)",[$project,...$lost])->fetchColumn();
  $phases=v2query($db,"SELECT COUNT(DISTINCT f.id) FROM phase_assignees a JOIN project_phases f ON f.id=a.phase_id WHERE f.project_id=? AND a.user_id IN ($marks)",[$project,...$lost])->fetchColumn();
  v2query($db,"DELETE a FROM task_assignees a JOIN project_tasks t ON t.id=a.task_id WHERE t.project_id=? AND a.user_id IN ($marks)",[$project,...$lost]);
  v2query($db,"DELETE a FROM phase_assignees a JOIN project_phases f ON f.id=a.phase_id WHERE f.project_id=? AND a.user_id IN ($marks)",[$project,...$lost]);
  v2touchProject($db,$project);
  if($before!==null)foreach(activityDiff($before,activitySnapshot($db,$project)) as [$event,$payload])activityLog($db,$project,$actor,$event,$payload);
  $info=v2query($db,'SELECT owner_id,title FROM projects WHERE id=?',[$project])->fetch(PDO::FETCH_ASSOC);
  $people=v2query($db,"SELECT u.id AS user_id,f.username FROM users u LEFT JOIN user_profiles f ON f.user_id=u.id WHERE u.id IN ($marks) ORDER BY u.id",$lost)->fetchAll(PDO::FETCH_ASSOC);
  if((int)$tasks||(int)$phases)v2notify($db,(int)$info['owner_id'],'tasks_unassigned',['project_id'=>$project,'title'=>$info['title'],
   'people'=>array_map('activityName',$people),'tasks'=>(int)$tasks,'phases'=>(int)$phases]);
 }
}
function teamDispatch($db,$in,$act,$u) {
 if(strpos($act,'v2_team_')!==0)return false;
 $id=(int)($in['team_id']??0);
 if($act==='v2_team_my_roles')out(['workspace_role'=>teamWorkspaceRole($db,$u),
  'team_roles'=>v2query($db,"SELECT m.role_name FROM team_members m JOIN team_settings s ON s.team_id=m.team_id AND s.archived=0
   WHERE m.user_id=? AND m.active=1 GROUP BY m.role_name
   ORDER BY CASE m.role_name WHEN 'Team Manager' THEN 0 WHEN 'Supervisor' THEN 1 WHEN 'Viewer' THEN 3 ELSE 2 END,m.role_name",[$u])->fetchAll(PDO::FETCH_COLUMN)]);
 if($act==='v2_team_directory'){
  $q=$in['query']??'';
  if(!is_string($q)||strlen($q)>64||!preg_match('/^[a-zA-Z0-9_]*$/D',$q))out(['error'=>'username'],400);
  $q=strtolower(trim($q));
  $global=in_array(teamWorkspaceRole($db,$u),['Owner','Admin'],true);
  $rows=v2query($db,"SELECT f.user_id,f.username FROM user_profiles f WHERE LOCATE(?,f.username)>0
   AND (?=1 OR f.user_id=? OR f.username=? OR EXISTS(
    SELECT 1 FROM team_members a JOIN team_members b ON a.team_id=b.team_id
    WHERE a.user_id=? AND b.user_id=f.user_id AND a.active=1 AND b.active=1))
   ORDER BY f.username LIMIT 100",[$q,$global?1:0,$u,$q,$u])->fetchAll(PDO::FETCH_ASSOC);
  out(['users'=>$rows,'current_user_id'=>$u]);
 }
 if($act==='v2_team_users') {
  $q=trim((string)($in['query']??''));
  $workspaceRole=teamWorkspaceRole($db,$u);
  $global=in_array($workspaceRole,['Owner','Admin'],true);
  $rows=v2query($db,"SELECT DISTINCT m.user_id,f.username,m.team_id,p.title AS team_title,m.role_name,m.active FROM team_members m JOIN projects p ON p.id=m.team_id LEFT JOIN user_profiles f ON f.user_id=m.user_id WHERE (?=1 OR EXISTS(SELECT 1 FROM team_members mine WHERE mine.team_id=m.team_id AND mine.user_id=? AND mine.active=1)) AND COALESCE(f.username,'') LIKE ? ORDER BY f.username LIMIT 500",[$global?1:0,$u,'%'.$q.'%'])->fetchAll(PDO::FETCH_ASSOC);
  $accounts=in_array($workspaceRole,['Owner','Admin'],true)?v2query($db,"SELECT u.id AS user_id,f.username,COALESCE(w.role_name,'User') AS role_name FROM users u LEFT JOIN user_profiles f ON f.user_id=u.id LEFT JOIN workspace_roles w ON w.user_id=u.id ORDER BY u.id LIMIT 500")->fetchAll(PDO::FETCH_ASSOC):[];
  $activity=in_array($workspaceRole,['Owner','Admin'],true)?v2query($db,'SELECT * FROM workspace_activity ORDER BY id DESC LIMIT 100')->fetchAll(PDO::FETCH_ASSOC):[];
  out(['users'=>$rows,'workspace_role'=>$workspaceRole,'accounts'=>$accounts,'activity'=>$activity]);
 }
 if($act==='v2_team_workspace_role') {
  if(teamWorkspaceRole($db,$u)!=='Owner')out(['error'=>'forbidden'],403);
  $target=(int)($in['user_id']??0);$role=$in['role']??'';
  if(!in_array($role,['Admin','User'],true)||$target===$u||!v2query($db,'SELECT 1 FROM users WHERE id=?',[$target])->fetchColumn())out(['error'=>'role'],400);
  $db->beginTransaction();
  v2query($db,'INSERT INTO workspace_roles VALUES(?,?) ON DUPLICATE KEY UPDATE role_name=VALUES(role_name)',[$target,$role]);
  v2query($db,"INSERT INTO workspace_activity(actor_id,entity_id,action) VALUES(?,?,'change_role')",[$u,$target]);
  $db->commit();
  out(['ok'=>true]);
 }
 $write=in_array($act,['v2_team_update','v2_team_member','v2_team_role','v2_team_transfer','v2_team_link','v2_team_create_project','v2_team_delete'],true);
 if($write)v2lockProject($db,$id);
 $settings=v2query($db,'SELECT * FROM team_settings WHERE team_id=?',[$id])->fetch(PDO::FETCH_ASSOC);
 if(!$settings)out(['error'=>'not_found'],404);
 if($act==='v2_team_detail') {
  teamRequire($db,$id,$u,'view');
  $info=v2query($db,'SELECT title,description FROM projects WHERE id=?',[$id])->fetch(PDO::FETCH_ASSOC);
  $settings['title']=$info['title'];$settings['description']=$info['description'];
  $projects=[];
  foreach(v2query($db,'SELECT p.id,p.title,(a.project_id IS NOT NULL) AS archived,
   EXISTS(SELECT 1 FROM team_projects l WHERE l.project_id=p.id AND l.team_id=?) AS linked
   FROM projects p LEFT JOIN project_archives a ON a.project_id=p.id WHERE p.id IN (
   SELECT project_id FROM team_projects WHERE team_id=? UNION SELECT project_id FROM team_project_recipients WHERE team_id=?)',[$id,$id,$id])->fetchAll(PDO::FETCH_ASSOC) as $project){
   $role=v2role($db,$project['id'],$u);
   if(!$role)continue;
   $project['role']=$role;
   $counts=v2query($db,"SELECT COUNT(*) AS total,COALESCE(SUM(status='done'),0) AS completed FROM project_tasks WHERE project_id=?",[$project['id']])->fetch(PDO::FETCH_ASSOC);
   $project['total']=$counts['total'];$project['completed']=$counts['completed'];
   $project['can_unlink']=$role==='admin'&&(bool)(teamMask($db,$id,$u)&TEAM_PERMISSIONS['create_project']);
   $projects[]=$project;
  }
  $mask=teamMask($db,$id,$u);
  out(['team'=>$settings,'permissions'=>$mask,'current_user_id'=>$u,
   'invitations'=>($mask & TEAM_PERMISSIONS['members'])?v2query($db,"SELECT i.id,i.role,i.expires_at,i.recipient_id AS user_id,f.username FROM invitations i LEFT JOIN user_profiles f ON f.user_id=i.recipient_id WHERE i.project_id=? AND i.status='pending' AND i.expires_at>NOW() ORDER BY i.id",[$id])->fetchAll(PDO::FETCH_ASSOC):[],
   'roles'=>v2query($db,'SELECT role_name,permissions FROM team_roles WHERE team_id=?',[$id])->fetchAll(PDO::FETCH_ASSOC),
   'members'=>v2query($db,'SELECT m.*,f.username FROM team_members m LEFT JOIN user_profiles f ON f.user_id=m.user_id WHERE m.team_id=? ORDER BY (m.user_id=?) DESC,m.user_id',[$id,$settings['manager_id']])->fetchAll(PDO::FETCH_ASSOC),
   'projects'=>$projects,
   'activity'=>v2query($db,'SELECT * FROM team_activity WHERE team_id=? ORDER BY id DESC LIMIT 100',[$id])->fetchAll(PDO::FETCH_ASSOC)]);
 }
 if(!$write)out(['error'=>'unknown_action'],400);
 $access=in_array($act,['v2_team_update','v2_team_member','v2_team_role','v2_team_link','v2_team_delete'],true);
 $held=$access?teamAssignees($db,$id):[];
 $reviewers=$access?approvalReviewers($db,v2query($db,'SELECT project_id FROM team_projects WHERE team_id=? UNION SELECT project_id FROM team_project_recipients WHERE team_id=?',[$id,$id])->fetchAll(PDO::FETCH_COLUMN)):[];
 if($act==='v2_team_delete') {
  if((int)$settings['manager_id']!==$u)out(['error'=>'forbidden'],403);
  v2query($db,"UPDATE invitations i JOIN team_invitation_origins o ON o.invitation_id=i.id SET i.status='revoked' WHERE o.team_id=? AND i.status='pending'",[$id]);
  v2query($db,'DELETE FROM team_members WHERE team_id=?',[$id]);
  v2query($db,"DELETE FROM notifications WHERE kind IN ('project_invite','task_assigned','task_ready','tasks_unassigned') AND JSON_UNQUOTE(JSON_EXTRACT(IF(JSON_VALID(payload),payload,'{}'),'$.project_id'))=?",[(string)$id]);
  v2query($db,'DELETE FROM projects WHERE id=?',[$id]);
  unset($held[$id]);
 } elseif($act==='v2_team_update') {
  if((int)$settings['manager_id']!==$u)out(['error'=>'forbidden'],403);
  $title=v2text($in,'title');$description=v2optionalText($in,'description',2000);
  $color=$in['color']??'';$icon=$in['icon']??'';$archived=!empty($in['archived'])?1:0;
  if(!is_string($color)||!preg_match('/^#[0-9a-fA-F]{6}$/D',$color)||!in_array($icon,['people','code','design','briefcase','star'],true))out(['error'=>'invalid_team'],400);
  v2query($db,'UPDATE projects SET title=?,description=? WHERE id=?',[$title,$description,$id]);
  v2query($db,'UPDATE team_settings SET color=?,icon=?,archived=? WHERE team_id=?',[$color,$icon,$archived,$id]);
  teamLog($db,$id,$u,$archived!=(int)$settings['archived']?'archive':'update',$id);
 } elseif($act==='v2_team_member') {
  $mask=teamRequire($db,$id,$u,'members');$target=(int)($in['user_id']??0);$role=$in['role']??'Member';
  if(!is_string($role)||strlen($role)>64)out(['error'=>'role'],400);
  if(isset($in['username'])&&!is_string($in['username']))out(['error'=>'username'],400);
  if(!empty($in['username']))$target=(int)v2query($db,'SELECT user_id FROM user_profiles WHERE username=?',[strtolower(trim($in['username']))])->fetchColumn();
  if(!$target||!v2query($db,'SELECT 1 FROM users WHERE id=?',[$target])->fetchColumn()||$target===(int)$settings['manager_id'])out(['error'=>'forbidden'],403);
  $old=v2query($db,'SELECT r.permissions FROM team_members m JOIN team_roles r ON r.team_id=m.team_id AND r.role_name=m.role_name WHERE m.team_id=? AND m.user_id=?',[$id,$target])->fetchColumn();
  if($old!==false&&((int)$old & ~$mask))out(['error'=>'forbidden'],403);
  $oldRole=v2query($db,'SELECT role_name FROM team_members WHERE team_id=? AND user_id=?',[$id,$target])->fetchColumn();
  if($old===false) {
   // Not a member yet: invite instead of adding them directly.
   if($role==='remove')out(['error'=>'not_found'],404);
   $grant=v2query($db,'SELECT permissions FROM team_roles WHERE team_id=? AND role_name=?',[$id,$role])->fetchColumn();
   if($grant===false||((int)$grant & ~$mask))out(['error'=>'forbidden'],403);
   $invitation=teamInvite($db,$id,$u,$target,$role);
   $db->commit();out(['ok'=>true,'invited'=>true,'invitation_id'=>$invitation]);
  }
  if($old!==false&&$role!=='remove'&&$role!==$oldRole&&!($mask & TEAM_PERMISSIONS['roles']))out(['error'=>'forbidden'],403);
  if($role==='remove') {
   v2query($db,'DELETE FROM team_members WHERE team_id=? AND user_id=?',[$id,$target]);
   v2query($db,'DELETE FROM project_members WHERE project_id=? AND user_id=?',[$id,$target]);
  } else {
   if($role==='Team Manager')out(['error'=>'forbidden'],403);
   $grant=v2query($db,'SELECT permissions FROM team_roles WHERE team_id=? AND role_name=?',[$id,$role])->fetchColumn();
   if($grant===false||((int)$grant & ~$mask))out(['error'=>'forbidden'],403);
   $active=array_key_exists('active',$in)?(!empty($in['active'])?1:0):1;
   v2query($db,'INSERT INTO team_members VALUES(?,?,?,?) ON DUPLICATE KEY UPDATE role_name=VALUES(role_name),active=VALUES(active)',[$id,$target,$role,$active]);
   $legacy=$role==='Viewer'?'viewer':'member';
   if($active)v2query($db,'INSERT INTO project_members VALUES(?,?,?) ON DUPLICATE KEY UPDATE role=VALUES(role)',[$id,$target,$legacy]);
   else v2query($db,'DELETE FROM project_members WHERE project_id=? AND user_id=?',[$id,$target]);
  }
  if($role==='remove'||(isset($active)&&!$active)){
   v2query($db,"UPDATE invitations SET status='revoked' WHERE project_id=? AND recipient_id=? AND status='pending'",[$id,$target]);
   v2query($db,"UPDATE invitations i JOIN team_invitation_origins o ON o.invitation_id=i.id SET i.status='revoked' WHERE o.team_id=? AND i.recipient_id=? AND i.status='pending'",[$id,$target]);
  }
  teamLog($db,$id,$u,$role==='remove'?'remove_member':($old===false?'add_member':'change_member'),$target);
 } elseif($act==='v2_team_role') {
  $mask=teamRequire($db,$id,$u,'roles');$name=v2text($in,'role_name',64);$grant=(int)($in['permissions']??0);
  if(in_array($name,['Team Manager','Supervisor','Member','Viewer'],true)||$grant<0||$grant>2047||($grant & ~$mask))out(['error'=>'forbidden'],403);
  $old=v2query($db,'SELECT permissions FROM team_roles WHERE team_id=? AND role_name=?',[$id,$name])->fetchColumn();
  if($old!==false&&((int)$old & ~$mask))out(['error'=>'forbidden'],403);
  v2query($db,'INSERT INTO team_roles VALUES(?,?,?) ON DUPLICATE KEY UPDATE permissions=VALUES(permissions)',[$id,$name,$grant]);
  teamLog($db,$id,$u,'change_permission',$id);
 } elseif($act==='v2_team_transfer') {
  if((int)$settings['manager_id']!==$u)out(['error'=>'forbidden'],403);
  $target=(int)($in['user_id']??0);
  if($target===$u||!v2query($db,'SELECT 1 FROM team_members WHERE team_id=? AND user_id=? AND active=1',[$id,$target])->fetchColumn())out(['error'=>'forbidden'],403);
  v2query($db,"UPDATE team_members SET role_name='Member' WHERE team_id=? AND user_id=?",[$id,$u]);
  v2query($db,"UPDATE team_members SET role_name='Team Manager' WHERE team_id=? AND user_id=?",[$id,$target]);
  v2query($db,"UPDATE project_members SET role='member' WHERE project_id=? AND user_id=?",[$id,$u]);
  v2query($db,"UPDATE project_members SET role='admin' WHERE project_id=? AND user_id=?",[$id,$target]);
  v2query($db,'UPDATE team_settings SET manager_id=? WHERE team_id=?',[$target,$id]);
  v2query($db,'UPDATE projects SET owner_id=? WHERE id=?',[$target,$id]);
  teamLog($db,$id,$u,'transfer',$target);
 } elseif($act==='v2_team_create_project') {
  teamRequire($db,$id,$u,'create_project');
  if((int)$settings['archived'])out(['error'=>'archived'],409);
  $title=v2text($in,'title');$description=v2optionalText($in,'description',2000);
  v2query($db,'INSERT INTO projects(owner_id,title,description) VALUES(?,?,?)',[$u,$title,$description]);
  $project=(int)$db->lastInsertId();
  v2query($db,"INSERT INTO project_members VALUES(?,?,'admin')",[$project,$u]);
  v2query($db,'INSERT INTO team_projects VALUES(?,?)',[$id,$project]);
  teamLog($db,$id,$u,'create_project',$project);
  activityLog($db,$project,$u,'project.create',['title'=>$title]);
  $db->commit();out(['id'=>$project]);
 } elseif($act==='v2_team_link') {
  teamRequire($db,$id,$u,'create_project');$project=(int)($in['project_id']??0);
  if(v2role($db,$project,$u)!=='admin'||v2query($db,'SELECT 1 FROM workspace_kinds WHERE project_id=?',[$project])->fetchColumn())out(['error'=>'forbidden'],403);
  if(empty($in['remove'])&&((int)$settings['archived']||v2query($db,'SELECT 1 FROM project_archives WHERE project_id=?',[$project])->fetchColumn()))out(['error'=>'archived'],409);
  if(!empty($in['remove'])){
   v2query($db,'DELETE FROM team_projects WHERE team_id=? AND project_id=?',[$id,$project]);
   v2query($db,'DELETE FROM team_project_recipients WHERE team_id=? AND project_id=?',[$id,$project]);
   v2query($db,"UPDATE invitations i JOIN team_invitation_origins o ON o.invitation_id=i.id SET i.status='revoked' WHERE o.team_id=? AND i.project_id=? AND i.status='pending'",[$id,$project]);
  } else v2query($db,'INSERT IGNORE INTO team_projects VALUES(?,?)',[$id,$project]);
  teamLog($db,$id,$u,!empty($in['remove'])?'unlink_project':'link_project',$project);
 }
 teamReleaseAssignees($db,$held,$u);
 approvalReportLost($db,$reviewers);
 $db->commit();out(['ok'=>true]);
}
