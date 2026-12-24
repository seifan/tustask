<?php
// The client never grants room access: every operation resolves current membership.
function tusChatRooms($db,$u) {
 $rooms=[];
 $people=v2query($db,"SELECT DISTINCT b.user_id, f.username FROM team_members a
 JOIN team_members b ON a.team_id=b.team_id AND b.active=1
 JOIN team_settings s ON s.team_id=a.team_id AND s.archived=0
 JOIN team_roles ar ON ar.team_id=a.team_id AND ar.role_name=a.role_name AND (ar.permissions & 1024)<>0
 JOIN team_roles br ON br.team_id=b.team_id AND br.role_name=b.role_name AND (br.permissions & 1024)<>0
 LEFT JOIN user_profiles f ON f.user_id=b.user_id
 WHERE a.user_id=? AND a.active=1 AND b.user_id<>? ORDER BY f.username",[$u,$u])->fetchAll();
 foreach($people as $p){$id=(int)$p['user_id'];$key='direct:'.min($u,$id).':'.max($u,$id);
  $rooms[$key]=['key'=>$key,'kind'=>'direct','title'=>$p['username']?:'عضو '.$id];}
 foreach(v2query($db,"SELECT p.id,p.title FROM team_members m JOIN team_settings s ON s.team_id=m.team_id AND s.archived=0
 JOIN team_roles r ON r.team_id=m.team_id AND r.role_name=m.role_name AND (r.permissions & 1024)<>0
 JOIN projects p ON p.id=m.team_id WHERE m.user_id=? AND m.active=1",[$u])->fetchAll() as $p){
  $key='team:'.$p['id'];$rooms[$key]=['key'=>$key,'kind'=>'team','title'=>$p['title']];}
 $projects=v2query($db,"SELECT p.id,p.title FROM projects p LEFT JOIN workspace_kinds w ON w.project_id=p.id
 LEFT JOIN project_archives a ON a.project_id=p.id WHERE w.project_id IS NULL AND a.project_id IS NULL AND p.id IN (
 SELECT project_id FROM project_members WHERE user_id=?
 UNION SELECT l.project_id FROM team_projects l JOIN team_members m ON m.team_id=l.team_id AND m.active=1 WHERE m.user_id=?
 UNION SELECT project_id FROM team_project_recipients WHERE user_id=?)",[$u,$u,$u])->fetchAll();
 foreach($projects as $p){if(!v2role($db,$p['id'],$u))continue;$key='project:'.$p['id'];
  $rooms[$key]=['key'=>$key,'kind'=>'project','title'=>$p['title']];}
 return $rooms;
}
function tusChatDispatch($db,$in,$act) {
 if(strpos($act,'chat_')!==0)return;
 $u=auth($db,$in);
 $rooms=tusChatRooms($db,$u);
 if($act==='chat_rooms'){
  foreach($rooms as $key=>&$room){
   $last=v2query($db,'SELECT id,body,created_at FROM chat_messages WHERE room_key=? ORDER BY id DESC LIMIT 1',[$key])->fetch();
   $room['last']=$last?:null;
   $room['unread']=(int)v2query($db,'SELECT COUNT(*) FROM chat_messages m LEFT JOIN chat_reads r ON r.room_key=m.room_key AND r.user_id=? WHERE m.room_key=? AND m.sender_id<>? AND m.id>COALESCE(r.last_id,0)',[$u,$key,$u])->fetchColumn();
  }unset($room);
  out(['user_id'=>$u,'rooms'=>array_values($rooms)]);
 }
 $key=$in['room']??'';
 if(!is_string($key)||!isset($rooms[$key]))out(['error'=>'forbidden'],403);
 if($act==='chat_messages'){
  $before=$in['before']??null;
  if($before!==null&&(!is_int($before)||$before<1))out(['error'=>'bad_request'],400);
  $args=[$key];$where='';
  if($before!==null){$where=' AND m.id<?';$args[]=$before;}
  $rows=v2query($db,"SELECT m.id,m.sender_id,COALESCE(f.username,CONCAT('عضو ',m.sender_id)) AS sender,m.body,m.created_at FROM chat_messages m LEFT JOIN user_profiles f ON f.user_id=m.sender_id WHERE m.room_key=?".$where.' ORDER BY m.id DESC LIMIT 51',$args)->fetchAll();
  $more=count($rows)>50;$rows=array_slice($rows,0,50);
  out(['messages'=>array_reverse($rows),'more'=>$more]);
 }
 if($act==='chat_read'){
  $last=$in['last_id']??null;
  if(!is_int($last)||$last<1||!v2query($db,'SELECT 1 FROM chat_messages WHERE room_key=? AND id=?',[$key,$last])->fetchColumn())out(['error'=>'bad_request'],400);
  v2query($db,'INSERT INTO chat_reads(user_id,room_key,last_id) VALUES(?,?,?) ON DUPLICATE KEY UPDATE last_id=GREATEST(last_id,VALUES(last_id))',[$u,$key,$last]);
  out(['ok'=>true]);
 }
 if($act==='chat_send'){
  $body=v2text($in,'body',4000);$client=$in['client_id']??'';
  if(!is_string($client)||!preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/D',$client))out(['error'=>'bad_request'],400);
  v2query($db,'INSERT INTO chat_messages(room_key,sender_id,body,client_id) VALUES(?,?,?,?) ON DUPLICATE KEY UPDATE id=id',[$key,$u,$body,$client]);
  $saved=v2query($db,'SELECT id,room_key,body FROM chat_messages WHERE sender_id=? AND client_id=?',[$u,$client])->fetch();
  if(!$saved||$saved['room_key']!==$key||$saved['body']!==$body)out(['error'=>'conflict'],409);
  out(['id'=>(int)$saved['id']]);
 }
 out(['error'=>'bad_request'],400);
}
