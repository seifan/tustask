<?php
// Run locally with the deployment's existing config.php after applying migration 003.
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
if ($argc !== 3 || $argv[1] !== '--set') {
 fwrite(STDERR, "Usage: php tools/set-workspace-owner.php --set USERNAME\n");
 exit(1);
}
require __DIR__ . '/../config.php';
try {
 $db = new PDO('mysql:host='.DB_HOST.(defined('DB_PORT')?';port='.DB_PORT:'').';dbname='.DB_NAME.';charset=utf8mb4', DB_USER, DB_PASS,
  [PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION, PDO::ATTR_EMULATE_PREPARES=>false]);
 $db->beginTransaction();
 $s=$db->prepare('SELECT user_id FROM user_profiles WHERE username=? FOR UPDATE');
 $s->execute([strtolower($argv[2])]); $id=$s->fetchColumn();
 if(!$id) throw new RuntimeException('Username not found');
 if($db->query("SELECT user_id FROM workspace_roles WHERE role_name='Owner' FOR UPDATE")->fetchColumn())
  throw new RuntimeException('An owner already exists');
 $s=$db->prepare("INSERT INTO workspace_roles(user_id,role_name) VALUES(?,'Owner') ON DUPLICATE KEY UPDATE role_name='Owner'");
 $s->execute([$id]);
 $s=$db->prepare("INSERT INTO workspace_activity(actor_id,entity_id,action) VALUES(?,?,'set_owner')");
 $s->execute([$id,$id]); $db->commit();
 echo "Workspace owner configured.\n";
} catch (Throwable $e) {
 if(isset($db) && $db->inTransaction()) $db->rollBack();
 fwrite(STDERR, "Owner configuration failed. Check the account and migration.\n"); exit(1);
}
