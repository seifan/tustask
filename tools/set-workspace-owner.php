<?php
// Explicit CLI action, no public endpoint and no default account/password.
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
$options=getopt('', ['username:', 'apply']);
$username=strtolower(trim($options['username']??''));
if(!preg_match('/^[a-z0-9_]{3,32}$/D',$username)) {
    fwrite(STDERR, "Usage: php tools/set-workspace-owner.php --username=example_owner [--apply]\n"); exit(2);
}
require __DIR__.'/../config.php';
require_once __DIR__.'/../lib/database.php';
try {
    $db=viraConnect();
    $lock='viratask-owner-'.substr(hash('sha256',DB_NAME),0,40);
    if(!(int)v2query($db,'SELECT GET_LOCK(?,5)',[$lock])->fetchColumn()) throw new RuntimeException('Owner setup is busy.');
    try {
        $db->beginTransaction();
        $user=v2query($db,'SELECT id FROM users WHERE email=? FOR UPDATE',[$username])->fetchColumn();
        if(!$user) throw new RuntimeException('Account not found. Register the account normally first.');
        $user=(int)$user;
        $owners=v2query($db,"SELECT user_id FROM workspace_roles WHERE role_name='Owner' FOR UPDATE")->fetchAll(PDO::FETCH_COLUMN);
        foreach($owners as $owner) if((int)$owner!==$user) throw new RuntimeException('A different workspace owner already exists; no change made.');
        $profile=v2query($db,'SELECT username FROM user_profiles WHERE user_id=?',[$user])->fetchColumn();
        if($profile===false && v2query($db,'SELECT 1 FROM user_profiles WHERE username=?',[$username])->fetchColumn()) {
            throw new RuntimeException('Requested profile name is already in use; no change made.');
        }
        if(!isset($options['apply'])) {
            $db->rollBack(); echo "Dry run: account $username (ID $user) eligible. Use --apply to assign owner.\n";
        } else {
            if($profile===false) v2query($db,'INSERT INTO user_profiles(user_id,username) VALUES(?,?)',[$user,$username]);
            v2query($db,"INSERT INTO workspace_roles(user_id,role_name) VALUES(?,'Owner') ON DUPLICATE KEY UPDATE role_name='Owner'",[$user]);
            $db->commit(); echo "Owner: $username (ID $user). Use this numeric ID for SUPPORT_ADMIN_USER_ID if desired.\n";
        }
    } finally {
        if($db->inTransaction()) $db->rollBack();
        v2query($db,'SELECT RELEASE_LOCK(?)',[$lock]);
    }
} catch(Throwable $e) {
    // Do not display database connection errors or credentials.
    fwrite(STDERR,($e instanceof PDOException?'Database operation failed: '.viraSqlState($e):$e->getMessage())."\n"); exit(1);
}
