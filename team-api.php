<?php
// Permission bits are stable so custom roles can be stored without schema changes.
const TEAM_PERMISSIONS = [
 'members'=>1,'roles'=>2,'create_project'=>4,'edit_project'=>8,'archive_project'=>16,
 'assign'=>32,'edit_others'=>64,'complete'=>128,'comment'=>256,'attachment'=>512,'view'=>1024
];
function teamInit($db,$id,$owner) {
 v2query($db,'INSERT INTO team_settings(team_id,manager_id) VALUES(?,?)',[$id,$owner]);
 foreach(['Team Manager'=>2047,'Supervisor'=>2028,'Member'=>1920,'Viewer'=>1024] as $name=>$mask)
  v2query($db,'INSERT INTO team_roles VALUES(?,?,?)',[$id,$name,$mask]);
 v2query($db,"INSERT INTO team_members(team_id,user_id,role_name) VALUES(?,?,'Team Manager')",[$id,$owner]);
}
function teamLog($db,$team,$user,$action,$entity) {
 v2query($db,'INSERT INTO team_activity(team_id,actor_id,action,entity_id) VALUES(?,?,?,?)',[$team,$user,$action,$entity]);
}
function teamMask($db,$team,$user) {
 $v=v2query($db,'SELECT r.permissions FROM team_members m JOIN team_roles r ON r.team_id=m.team_id AND r.role_name=m.role_name WHERE m.team_id=? AND m.user_id=? AND m.active=1',[$team,$user])->fetchColumn();
 $workspace=teamWorkspaceRole($db,$user);
 return ($v===false?0:(int)$v)|(in_array($workspace,['Owner','Admin'],true)?1024:0);
}
function teamRequire($db,$team,$user,$permission) {
 $mask=teamMask($db,$team,$user);
 if(!($mask & TEAM_PERMISSIONS[$permission]))out(['error'=>'forbidden'],403);
 return $mask;
}
function teamWorkspaceRole($db,$user) {
 return v2query($db,'SELECT role_name FROM workspace_roles WHERE user_id=?',[$user])->fetchColumn()?:'User';
}
function teamDispatch($db,$in,$act,$u) {
 if(strpos($act,'v2_team_')!==0)return false;
 $id=(int)($in['team_id']??0);
 if($act==='v2_team_users') {
  $q=trim((string)($in['query']??''));
  $rows=v2query($db,'SELECT DISTINCT m.user_id,f.username,m.team_id,m.role_name,m.active FROM team_members m JOIN team_members mine ON mine.team_id=m.team_id AND mine.user_id=? AND mine.active=1 LEFT JOIN user_profiles f ON f.user_id=m.user_id WHERE COALESCE(f.username,\'\') LIKE ? ORDER BY f.username LIMIT 500',[$u,'%'.$q.'%'])->fetchAll(PDO::FETCH_ASSOC);
  $workspaceRole=teamWorkspaceRole($db,$u);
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
 $write=in_array($act,['v2_team_update','v2_team_member','v2_team_role','v2_team_transfer','v2_team_link','v2_team_create_project'],true);
 if($write)v2lockProject($db,$id);
 $settings=v2query($db,'SELECT * FROM team_settings WHERE team_id=?',[$id])->fetch(PDO::FETCH_ASSOC);
 if(!$settings)out(['error'=>'not_found'],404);
 if($act==='v2_team_detail') {
  teamRequire($db,$id,$u,'view');
  $settings['description']=v2query($db,'SELECT description FROM projects WHERE id=?',[$id])->fetchColumn();
  $projects=[];
  foreach(v2query($db,'SELECT p.id,p.title FROM team_projects l JOIN projects p ON p.id=l.project_id WHERE l.team_id=?',[$id])->fetchAll(PDO::FETCH_ASSOC) as $project){
   $role=v2role($db,$project['id'],$u);
   if(!$role)continue;
   $project['can_unlink']=$role==='admin'&&(bool)(teamMask($db,$id,$u)&TEAM_PERMISSIONS['create_project']);
   $projects[]=$project;
  }
  out(['team'=>$settings,'permissions'=>teamMask($db,$id,$u),'current_user_id'=>$u,
   'roles'=>v2query($db,'SELECT role_name,permissions FROM team_roles WHERE team_id=?',[$id])->fetchAll(PDO::FETCH_ASSOC),
   'members'=>v2query($db,'SELECT m.*,f.username FROM team_members m LEFT JOIN user_profiles f ON f.user_id=m.user_id WHERE m.team_id=?',[$id])->fetchAll(PDO::FETCH_ASSOC),
   'projects'=>$projects,
   'activity'=>v2query($db,'SELECT * FROM team_activity WHERE team_id=? ORDER BY id DESC LIMIT 100',[$id])->fetchAll(PDO::FETCH_ASSOC)]);
 }
 if(!$write)out(['error'=>'unknown_action'],400);
 if($act==='v2_team_update') {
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
  $db->commit();out(['id'=>$project]);
 } elseif($act==='v2_team_link') {
  teamRequire($db,$id,$u,'create_project');$project=(int)($in['project_id']??0);
  if(v2role($db,$project,$u)!=='admin'||v2query($db,'SELECT 1 FROM workspace_kinds WHERE project_id=?',[$project])->fetchColumn())out(['error'=>'forbidden'],403);
  if(!empty($in['remove']))v2query($db,'DELETE FROM team_projects WHERE team_id=? AND project_id=?',[$id,$project]);
  else v2query($db,'INSERT IGNORE INTO team_projects VALUES(?,?)',[$id,$project]);
  teamLog($db,$id,$u,!empty($in['remove'])?'unlink_project':'link_project',$project);
 }
 $db->commit();out(['ok'=>true]);
}
