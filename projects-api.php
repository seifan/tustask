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
  JOIN project_members m ON m.project_id=p.id AND m.user_id=? AND m.role IN ('admin','member') WHERE p.id=? FOR UPDATE",[$user,$team])->fetchColumn();
 if(!$allowed)out(['error'=>'invalid_team'],403);
 $members=array_fill_keys(v2query($db,"SELECT user_id FROM project_members WHERE project_id=? AND role IN ('admin','member')",[$team])->fetchAll(PDO::FETCH_COLUMN),true);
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
 ksort($byTeam);
 foreach($byTeam as $team=>$ids)$teamRecipients+=v2teamRecipients($db,$team,$user,$ids);
 if(count($teamRecipients)>100)out(['error'=>'invalid_assignee'],400);
 foreach($teamRecipients as $recipient)$teamInvites[$recipient]=v2teamInvite($db,$project,$user,$recipient);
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
  if(!v2query($db,'SELECT 1 FROM workspace_kinds WHERE project_id=?',[$project])->fetchColumn())
   v2query($db,'INSERT INTO project_assignment_times(task_id,user_id) VALUES(?,?)',[$task,$id]);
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
 out(['projects'=>v2query($db,"SELECT p.*,m.role,m.user_id AS current_user_id,COALESCE(w.kind,'project') AS kind,o.category,o.priority,a.filename AS attachment_name FROM projects p JOIN project_members m ON m.project_id=p.id LEFT JOIN workspace_kinds w ON w.project_id=p.id LEFT JOIN project_options o ON o.project_id=p.id LEFT JOIN project_attachments a ON a.project_id=p.id WHERE m.user_id=? ORDER BY p.id DESC",[$u])->fetchAll(PDO::FETCH_ASSOC)]);
 case 'v2_create_project':
 $title=v2text($in,'title');$due=v2due($in);$kind=$in['kind']??'project';
 if(!in_array($kind,['project','team','workflow'],true))out(['error'=>'invalid_kind'],400);
 $db->beginTransaction();
 $description=$kind==='project'?v2optionalText($in,'description',2000):'';
 v2query($db,'INSERT INTO projects(owner_id,title,due_at,description) VALUES(?,?,?,?)',[$u,$title,$due,$description]);$p=(int)$db->lastInsertId();
 if($kind!=='project')v2query($db,'INSERT INTO workspace_kinds(project_id,kind) VALUES(?,?)',[$p,$kind]);
 v2query($db,"INSERT INTO project_members VALUES(?,?,'admin')",[$p,$u]);
 if($kind==='project'){
  v2projectDraft($db,$in,$p,$u);
  v2storeProjectAttachment($db,$p,$in['attachment']??null);
 }
 $db->commit();out(['id'=>$p]);
 case 'v2_project_description':
 $description=v2optionalText($in,'description',2000);
 v2lockProject($db,$p);v2admin($db,$p,$u);
 if(v2query($db,'SELECT 1 FROM workspace_kinds WHERE project_id=?',[$p])->fetchColumn())out(['error'=>'invalid_kind'],400);
 v2query($db,'UPDATE projects SET description=? WHERE id=?',[$description,$p]);
 $db->commit();out(['ok'=>true]);
 case 'v2_project_attachment':
 if(!v2role($db,$p,$u))out(['error'=>'forbidden'],403);
 $file=v2query($db,'SELECT filename,content FROM project_attachments WHERE project_id=?',[$p])->fetch(PDO::FETCH_ASSOC);
 if(!$file)out(['error'=>'not_found'],404);
 out(['name'=>$file['filename'],'data'=>base64_encode($file['content'])]);
 case 'v2_delete_project':
 v2lockProject($db,$p);v2admin($db,$p,$u);
 if(v2query($db,'SELECT 1 FROM workspace_kinds WHERE project_id=?',[$p])->fetchColumn())out(['error'=>'invalid_kind'],400);
 v2query($db,"DELETE FROM notifications WHERE kind IN ('project_invite','task_assigned','task_ready')
  AND JSON_UNQUOTE(JSON_EXTRACT(IF(JSON_VALID(payload),payload,'{}'),'$.project_id'))=?",[(string)$p]);
 v2query($db,'DELETE FROM projects WHERE id=?',[$p]);
 $db->commit();out(['ok'=>true]);
 case 'v2_tasks':
 if(!v2role($db,$p,$u))out(['error'=>'forbidden'],403);
 out([
  'tasks'=>v2query($db,'SELECT t.*,c.completed_at,g.category FROM project_tasks t LEFT JOIN task_completions c ON c.task_id=t.id LEFT JOIN project_task_categories g ON g.task_id=t.id WHERE t.project_id=? ORDER BY t.id',[$p])->fetchAll(PDO::FETCH_ASSOC),
  'dependencies'=>v2query($db,'SELECT task_id,prerequisite_id FROM task_dependencies WHERE project_id=?',[$p])->fetchAll(PDO::FETCH_ASSOC),
  'assignments'=>v2query($db,'SELECT a.task_id,a.user_id,UNIX_TIMESTAMP(stamp.accepted_at) AS accepted_at FROM task_assignees a JOIN project_tasks t ON t.id=a.task_id LEFT JOIN project_assignment_times stamp ON stamp.task_id=a.task_id AND stamp.user_id=a.user_id WHERE t.project_id=?',[$p])->fetchAll(PDO::FETCH_ASSOC),
  'declined_assignments'=>v2role($db,$p,$u)==='admin'?v2query($db,"SELECT a.task_id,i.recipient_id AS user_id,COALESCE(f.username,CONCAT('کاربر ',i.recipient_id)) AS username FROM project_invitation_tasks a JOIN invitations i ON i.id=a.invitation_id LEFT JOIN user_profiles f ON f.user_id=i.recipient_id WHERE i.project_id=? AND (i.status IN ('rejected','revoked') OR (i.status='pending' AND i.expires_at<=NOW()))",[$p])->fetchAll(PDO::FETCH_ASSOC):[],
  'pending_assignments'=>v2role($db,$p,$u)==='admin'?v2query($db,"SELECT a.task_id,i.recipient_id AS user_id,COALESCE(f.username,CONCAT('کاربر ',i.recipient_id)) AS username FROM project_invitation_tasks a JOIN invitations i ON i.id=a.invitation_id LEFT JOIN user_profiles f ON f.user_id=i.recipient_id WHERE i.project_id=? AND i.status='pending' AND i.expires_at>NOW()",[$p])->fetchAll(PDO::FETCH_ASSOC):[]
 ]);
 case 'v2_stage_edit':
 case 'v2_stage_comments':
 case 'v2_stage_comment':
 $id=(int)($in['task_id']??0);
 if($act!=='v2_stage_comments')v2lockProject($db,$p);
 $role=v2role($db,$p,$u);
 if(!$role||($act==='v2_stage_edit'&&$role!=='admin')||($act==='v2_stage_comment'&&$role==='viewer'))out(['error'=>'forbidden'],403);
 if(!v2query($db,'SELECT 1 FROM project_tasks t LEFT JOIN workspace_kinds w ON w.project_id=t.project_id WHERE t.id=? AND t.project_id=? AND w.project_id IS NULL',[$id,$p])->fetchColumn())out(['error'=>'not_found'],404);
 if($act==='v2_stage_comments')out(['comments'=>array_reverse(v2query($db,"SELECT c.body,COALESCE(f.username,CONCAT('کاربر ',c.user_id)) AS username FROM project_stage_comments c LEFT JOIN user_profiles f ON f.user_id=c.user_id WHERE c.task_id=? ORDER BY c.id DESC LIMIT 100",[$id])->fetchAll(PDO::FETCH_ASSOC))]);
 if($act==='v2_stage_comment')v2query($db,'INSERT INTO project_stage_comments(task_id,user_id,body) VALUES(?,?,?)',[$id,$u,v2text($in,'body',2000)]);
 else {
  v2query($db,'UPDATE project_tasks SET title=?,priority=?,description=?,due_at=? WHERE id=? AND project_id=?',
   [v2text($in,'title'),v2priority($in),v2optionalText($in,'description',2000),v2due($in),$id,$p]);
  v2assign($db,$in,$p,$id);
 }
 $db->commit();out(['ok'=>true]);
 case 'v2_members':
 if(!v2role($db,$p,$u))out(['error'=>'forbidden'],403);
 out(['members'=>v2query($db,'SELECT m.user_id,m.role,f.username FROM project_members m LEFT JOIN user_profiles f ON f.user_id=m.user_id WHERE m.project_id=?',[$p])->fetchAll(PDO::FETCH_ASSOC)]);
 case 'v2_create_task':
 v2lockProject($db,$p);v2admin($db,$p,$u);
 $id=v2insertTask($db,$in,$p,$u);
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
 if(in_array(v2role($db,$i['project_id'],$u),['admin','member'],true)){
  $pending=v2query($db,'SELECT a.task_id FROM project_invitation_tasks a JOIN project_tasks t ON t.id=a.task_id WHERE a.invitation_id=? AND t.project_id=?',[$i['id'],$i['project_id']])->fetchAll(PDO::FETCH_COLUMN);
  foreach($pending as $task){
   $current=v2query($db,'SELECT user_id FROM task_assignees WHERE task_id=?',[$task])->fetchAll(PDO::FETCH_COLUMN);
   if(!in_array($u,array_map('intval',$current),true))v2assign($db,['assignee_ids'=>[...$current,$u]],$i['project_id'],$task);
  }
 }
 $kind=v2query($db,'SELECT kind FROM workspace_kinds WHERE project_id=?',[$i['project_id']])->fetchColumn()?:'project';
 v2query($db,"UPDATE invitations SET status='accepted' WHERE id=?",[$i['id']]);$db->commit();out(['ok'=>true,'kind'=>$kind]);
 default:out(['error'=>'unknown_action'],400);
 }
}
