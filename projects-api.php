<?php
// The existing api.php supplies auth() and out(); out() must roll back failed transactions and exit.
function v2query($db,$sql,$args=[]){$s=$db->prepare($sql);$s->execute($args);return $s;}
function v2role($db,$p,$u){return v2query($db,'SELECT role FROM project_members WHERE project_id=? AND user_id=?',[$p,$u])->fetchColumn();}
function v2admin($db,$p,$u){if(v2role($db,$p,$u)!=='admin')out(['error'=>'forbidden'],403);}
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
}
function v2notify($db,$user,$kind,$payload){
 v2query($db,'INSERT INTO notifications(user_id,kind,payload) VALUES(?,?,?)',[$user,$kind,json_encode($payload,JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR)]);
}
function v2due($in){
 $date=$in['due_date']??'';
 if($date==='')return null;
 if(!is_string($date)||!preg_match('/^(\d{4})-(\d{2})-(\d{2})$/D',$date,$parts)
    ||(int)$parts[1]<1000||!checkdate((int)$parts[2],(int)$parts[3],(int)$parts[1]))out(['error'=>'invalid_due_date'],400);
 return $date.' 23:59:59';
}
function v2assign($db,$in,$project,$task){
 $ids=$in['assignee_ids']??(empty($in['assignee_id'])?[]:[$in['assignee_id']]);
 if(!is_array($ids)||count($ids)>100)out(['error'=>'invalid_assignee'],400);
 $next=[];
 foreach($ids as $id){
  if(!(is_int($id)||is_string($id))||!ctype_digit((string)$id)||!in_array(v2role($db,$project,(int)$id),['admin','member'],true))out(['error'=>'invalid_assignee'],400);
  $next[(int)$id]=true;
 }
 $current=v2query($db,'SELECT user_id FROM task_assignees WHERE task_id=?',[$task])->fetchAll(PDO::FETCH_COLUMN);
 foreach($current as $id){
  if(!isset($next[$id]))v2query($db,'DELETE FROM task_assignees WHERE task_id=? AND user_id=?',[$task,$id]);
  else unset($next[$id]);
 }
 foreach(array_keys($next) as $id){
  v2query($db,'INSERT INTO task_assignees(task_id,user_id) VALUES(?,?)',[$task,$id]);
  v2notify($db,$id,'task_assigned',['project_id'=>$project,'task_id'=>$task]);
 }
}
function v2notifyReady($db,$condition,$id){
 $assignees=v2query($db,"SELECT DISTINCT t.id,t.project_id,a.user_id FROM project_tasks t
  JOIN task_assignees a ON a.task_id=t.id
  JOIN project_members m ON m.project_id=t.project_id AND m.user_id=a.user_id
  WHERE $condition AND t.status='todo' AND m.role IN ('admin','member')
  AND NOT EXISTS (SELECT 1 FROM task_dependencies d JOIN project_tasks pre ON pre.id=d.prerequisite_id
                  WHERE d.task_id=t.id AND pre.status<>'done')",[$id])->fetchAll(PDO::FETCH_ASSOC);
 foreach($assignees as $a)v2notify($db,$a['user_id'],'task_ready',['project_id'=>$a['project_id'],'task_id'=>$a['id']]);
}
function v2dispatch($db,$in,$act){
 if(strpos($act,'v2_')!==0)return;
 $u=auth($db,$in);$p=(int)($in['project_id']??0);
 switch($act){
 case 'v2_profile':
 $name=strtolower(v2text($in,'username',64));
 if(!preg_match('/^[a-z0-9_]{3,32}$/',$name))out(['error'=>'username'],400);
 try{v2query($db,'INSERT INTO user_profiles(user_id,username) VALUES(?,?) ON DUPLICATE KEY UPDATE username=IF(user_id=VALUES(user_id),VALUES(username),username)',[$u,$name]);}
 catch(PDOException $e){if(($e->errorInfo[1]??null)!==1062)throw $e;out(['error'=>'username_taken'],409);}
 if(v2query($db,'SELECT username FROM user_profiles WHERE user_id=?',[$u])->fetchColumn()!==$name)out(['error'=>'username_taken'],409);
 out(['ok'=>true]);
 case 'v2_projects':
 out(['projects'=>v2query($db,"SELECT p.*,m.role,COALESCE(w.kind,'project') AS kind FROM projects p JOIN project_members m ON m.project_id=p.id LEFT JOIN workspace_kinds w ON w.project_id=p.id WHERE m.user_id=? ORDER BY p.id DESC",[$u])->fetchAll(PDO::FETCH_ASSOC)]);
 case 'v2_create_project':
 $title=v2text($in,'title');$due=v2due($in);$kind=$in['kind']??'project';
 if(!in_array($kind,['project','team','workflow'],true))out(['error'=>'invalid_kind'],400);
 $db->beginTransaction();
 v2query($db,'INSERT INTO projects(owner_id,title,due_at) VALUES(?,?,?)',[$u,$title,$due]);$p=(int)$db->lastInsertId();
 if($kind!=='project')v2query($db,'INSERT INTO workspace_kinds(project_id,kind) VALUES(?,?)',[$p,$kind]);
 v2query($db,"INSERT INTO project_members VALUES(?,?,'admin')",[$p,$u]);$db->commit();out(['id'=>$p]);
 case 'v2_tasks':
 if(!v2role($db,$p,$u))out(['error'=>'forbidden'],403);
 out([
  'tasks'=>v2query($db,'SELECT t.*,c.completed_at FROM project_tasks t LEFT JOIN task_completions c ON c.task_id=t.id WHERE t.project_id=? ORDER BY t.id',[$p])->fetchAll(PDO::FETCH_ASSOC),
  'dependencies'=>v2query($db,'SELECT task_id,prerequisite_id FROM task_dependencies WHERE project_id=?',[$p])->fetchAll(PDO::FETCH_ASSOC),
  'assignments'=>v2query($db,'SELECT a.task_id,a.user_id FROM task_assignees a JOIN project_tasks t ON t.id=a.task_id WHERE t.project_id=?',[$p])->fetchAll(PDO::FETCH_ASSOC)
 ]);
 case 'v2_members':
 if(!v2role($db,$p,$u))out(['error'=>'forbidden'],403);
 out(['members'=>v2query($db,'SELECT m.user_id,m.role,f.username FROM project_members m LEFT JOIN user_profiles f ON f.user_id=m.user_id WHERE m.project_id=?',[$p])->fetchAll(PDO::FETCH_ASSOC)]);
 case 'v2_create_task':
 $title=v2text($in,'title');$due=v2due($in);
 $description=($in['description']??'')===''?'':v2text($in,'description',2000);
 v2lockProject($db,$p);v2admin($db,$p,$u);
 v2query($db,'INSERT INTO project_tasks(project_id,creator_id,title,due_at,description) VALUES(?,?,?,?,?)',[$p,$u,$title,$due,$description]);$id=(int)$db->lastInsertId();
 v2assign($db,$in,$p,$id);
 $db->commit();out(['id'=>$id]);
 case 'v2_task_note':
 $id=(int)($in['task_id']??0);
 $description=($in['description']??'')===''?'':v2text($in,'description',2000);
 v2lockProject($db,$p);v2admin($db,$p,$u);
 if(!v2query($db,'SELECT 1 FROM project_tasks WHERE id=? AND project_id=?',[$id,$p])->fetchColumn())out(['error'=>'not_found'],404);
 v2query($db,'UPDATE project_tasks SET description=? WHERE id=?',[$description,$id]);
 $db->commit();out(['ok'=>true]);
 case 'v2_member_access':
 $member=(int)($in['user_id']??0);$role=$in['role']??'';
 if(!in_array($role,['member','viewer','remove'],true))out(['error'=>'role'],400);
 v2lockProject($db,$p);v2admin($db,$p,$u);
 $previous=v2role($db,$p,$member);
 if(!$previous||$previous==='admin')out(['error'=>'forbidden'],403);
 if($role!=='member'){
  v2query($db,'DELETE a FROM task_assignees a JOIN project_tasks t ON t.id=a.task_id WHERE t.project_id=? AND a.user_id=?',[$p,$member]);
  v2query($db,"UPDATE invitations SET status='revoked' WHERE project_id=? AND recipient_id=? AND status='pending'",[$p,$member]);
 }
 if($role==='remove')v2query($db,'DELETE FROM project_members WHERE project_id=? AND user_id=?',[$p,$member]);
 else v2query($db,'UPDATE project_members SET role=? WHERE project_id=? AND user_id=?',[$role,$p,$member]);
 $db->commit();out(['ok'=>true]);
 case 'v2_assign':
 $id=(int)($in['task_id']??0);
 v2lockProject($db,$p);v2admin($db,$p,$u);
 if(!v2query($db,'SELECT id FROM project_tasks WHERE project_id=? AND id=?',[$p,$id])->fetchColumn())out(['error'=>'not_found'],404);
 v2assign($db,$in,$p,$id);
 $db->commit();out(['ok'=>true]);
 case 'v2_schedule':
 $id=(int)($in['task_id']??0);$due=v2due($in);
 v2lockProject($db,$p);v2admin($db,$p,$u);
 if($id){
  if(!v2query($db,'SELECT 1 FROM project_tasks WHERE id=? AND project_id=?',[$id,$p])->fetchColumn())out(['error'=>'not_found'],404);
  v2query($db,'UPDATE project_tasks SET due_at=? WHERE id=? AND project_id=?',[$due,$id,$p]);
 }
 else v2query($db,'UPDATE projects SET due_at=? WHERE id=?',[$due,$p]);
 $db->commit();out(['ok'=>true]);
 case 'v2_my_tasks':
 out(['tasks'=>v2query($db,"SELECT t.*,p.title AS project_title,
  EXISTS (SELECT 1 FROM task_dependencies d JOIN project_tasks pre ON pre.id=d.prerequisite_id WHERE d.task_id=t.id AND pre.status<>'done') AS blocked
  FROM project_tasks t JOIN task_assignees a ON a.task_id=t.id JOIN projects p ON p.id=t.project_id JOIN project_members m ON m.project_id=p.id AND m.user_id=a.user_id WHERE a.user_id=? AND m.role IN ('admin','member')",[$u])->fetchAll(PDO::FETCH_ASSOC)]);
 case 'v2_dependency':
 case 'v2_remove_dependency':
 $id=(int)($in['task_id']??0);$pre=(int)($in['prerequisite_id']??0);
 v2lockProject($db,$p);v2admin($db,$p,$u);
 if($id===$pre || (int)v2query($db,'SELECT COUNT(*) FROM project_tasks WHERE project_id=? AND id IN (?,?)',[$p,$id,$pre])->fetchColumn()!==2){$db->rollBack();out(['error'=>'invalid_dependency'],400);}
 if($act==='v2_remove_dependency'){
  $removed=v2query($db,"DELETE d FROM task_dependencies d JOIN project_tasks pre ON pre.id=d.prerequisite_id WHERE d.project_id=? AND d.task_id=? AND d.prerequisite_id=? AND pre.status<>'done'",[$p,$id,$pre])->rowCount();
  if($removed)v2notifyReady($db,'t.id=?',$id);
  else v2query($db,'DELETE FROM task_dependencies WHERE project_id=? AND task_id=? AND prerequisite_id=?',[$p,$id,$pre]);
  $db->commit();out(['ok'=>true]);
 }
 if(v2query($db,"SELECT 1 FROM project_tasks t JOIN project_tasks pre ON pre.id=? WHERE t.id=? AND t.status<>'todo' AND pre.status<>'done'",[$pre,$id])->fetchColumn())out(['error'=>'blocked'],409);
 $edges=v2query($db,'SELECT task_id,prerequisite_id FROM task_dependencies WHERE project_id=?',[$p])->fetchAll(PDO::FETCH_ASSOC);
 $stack=[$pre];$seen=[];
 while($stack){$x=array_pop($stack);if($x===$id){$db->rollBack();out(['error'=>'cycle'],409);}if(isset($seen[$x]))continue;$seen[$x]=true;foreach($edges as $e)if((int)$e['task_id']===$x)$stack[]=(int)$e['prerequisite_id'];}
 v2query($db,'INSERT IGNORE INTO task_dependencies VALUES(?,?,?)',[$p,$id,$pre]);$db->commit();out(['ok'=>true]);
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
 v2admin($db,$p,$u);v2query($db,"UPDATE invitations SET status='revoked' WHERE id=? AND project_id=? AND status='pending'",[(int)($in['invitation_id']??0),$p]);out(['ok'=>true]);
 case 'v2_status':
 $id=(int)($in['task_id']??0);$status=$in['status']??'';
 if(!in_array($status,['todo','doing','done'],true))out(['error'=>'status'],400);
 $t=v2query($db,'SELECT t.project_id FROM project_tasks t JOIN project_members m ON m.project_id=t.project_id WHERE t.id=? AND m.user_id=?',[$id,$u])->fetchColumn();
 if(!$t)out(['error'=>'forbidden'],403);
 v2lockProject($db,$t);
 $role=v2role($db,$t,$u);
 if($role!=='admin'&&($role!=='member'||!v2query($db,'SELECT 1 FROM task_assignees WHERE task_id=? AND user_id=?',[$id,$u])->fetchColumn())){$db->rollBack();out(['error'=>'forbidden'],403);}
 if($status!=='todo'&&v2query($db,"SELECT 1 FROM task_dependencies d JOIN project_tasks t ON t.id=d.prerequisite_id WHERE d.task_id=? AND t.status<>'done' LIMIT 1",[$id])->fetchColumn()){$db->rollBack();out(['error'=>'blocked'],409);}
 if($status!=='done'&&v2query($db,"SELECT 1 FROM task_dependencies d JOIN project_tasks t ON t.id=d.task_id WHERE d.prerequisite_id=? AND t.status<>'todo' LIMIT 1",[$id])->fetchColumn())out(['error'=>'blocked'],409);
 $changed=v2query($db,'UPDATE project_tasks SET status=? WHERE id=? AND status<>?',[$status,$id,$status])->rowCount();
 if($changed&&$status==='done'){
  v2query($db,'INSERT INTO task_completions(task_id,completed_at) VALUES(?,UTC_TIMESTAMP()) ON DUPLICATE KEY UPDATE completed_at=VALUES(completed_at)',[$id]);
  v2notifyReady($db,'EXISTS (SELECT 1 FROM task_dependencies d WHERE d.task_id=t.id AND d.prerequisite_id=?)',$id);
 }elseif($changed)v2query($db,'DELETE FROM task_completions WHERE task_id=?',[$id]);
 $db->commit();out(['ok'=>true]);
 case 'v2_invite':
 v2admin($db,$p,$u);$role=$in['role']??'member';
 if(!in_array($role,['member','viewer'],true))out(['error'=>'role'],400);
 $name=$in['username']??'';if(!is_string($name))out(['error'=>'username'],400);
 $name=strtolower(trim($name));$recipient=null;$token=null;
 if($name!==''){$recipient=v2query($db,'SELECT user_id FROM user_profiles WHERE username=?',[$name])->fetchColumn();if(!$recipient)out(['error'=>'not_found'],404);}
 else $token=bin2hex(random_bytes(32));
 v2lockProject($db,$p);
 v2query($db,"INSERT INTO invitations(project_id,inviter_id,recipient_id,token_hash,role,expires_at) VALUES(?,?,?,?,?,DATE_ADD(NOW(),INTERVAL 7 DAY))",[$p,$u,$recipient,$token?hash('sha256',$token):null,$role]);
 $id=(int)$db->lastInsertId();
 if($recipient)v2notify($db,$recipient,'project_invite',['project_id'=>$p,'invitation_id'=>$id]);
 $db->commit();out(['id'=>$id,'invite_token'=>$token]);
 case 'v2_invitations':
 out(['invitations'=>v2query($db,"SELECT i.id,i.role,p.title FROM invitations i JOIN projects p ON p.id=i.project_id WHERE i.recipient_id=? AND i.status='pending' AND i.expires_at>NOW()",[$u])->fetchAll(PDO::FETCH_ASSOC)]);
 case 'v2_accept':
 $token=$in['invite_token']??'';
 if(is_string($token)&&strlen($token)===64)$s=v2query($db,"SELECT id,project_id FROM invitations WHERE token_hash=? AND recipient_id IS NULL AND status='pending' AND expires_at>NOW()",[hash('sha256',$token)]);
 else $s=v2query($db,"SELECT id,project_id FROM invitations WHERE id=? AND recipient_id=? AND status='pending' AND expires_at>NOW()",[(int)($in['invitation_id']??0),$u]);
 $i=$s->fetch(PDO::FETCH_ASSOC);
 if(!$i)out(['error'=>'invalid_invite'],403);
 v2lockProject($db,$i['project_id']);
 $i=v2query($db,"SELECT * FROM invitations WHERE id=? AND status='pending' AND expires_at>NOW() FOR UPDATE",[$i['id']])->fetch(PDO::FETCH_ASSOC);
 if(!$i||v2role($db,$i['project_id'],$i['inviter_id'])!=='admin'){$db->rollBack();out(['error'=>'invalid_invite'],403);}
 v2query($db,'INSERT INTO project_members(project_id,user_id,role) VALUES(?,?,?) ON DUPLICATE KEY UPDATE user_id=VALUES(user_id)',[$i['project_id'],$u,$i['role']]);
 $kind=v2query($db,'SELECT kind FROM workspace_kinds WHERE project_id=?',[$i['project_id']])->fetchColumn()?:'project';
 v2query($db,"UPDATE invitations SET status='accepted' WHERE id=?",[$i['id']]);$db->commit();out(['ok'=>true,'kind'=>$kind]);
 default:out(['error'=>'unknown_action'],400);
 }
}
