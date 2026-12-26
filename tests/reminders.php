<?php
require __DIR__.'/../lib/api/projects-api.php';
require __DIR__.'/../lib/api/reminders.php';
$dsn=getenv('VIRATASK_TEST_DSN');
if (!preg_match('/^mysql:host=127\.0\.0\.1;port=\d+;dbname=viratest(?:_tools)?;charset=utf8mb4$/D',$dsn?:'')) exit(1);
$db=new PDO($dsn,getenv('VIRATASK_TEST_DB_USER'),getenv('VIRATASK_TEST_DB_PASSWORD'),[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION]);
$task=['id'=>'test-reminder','status'=>'todo','reminderAt'=>'2090-07-14T09:00','reminderUtc'=>'2090-07-14T05:30:00.000Z'];
$due=fn()=>v2query($db,'SELECT due_at FROM reminder_jobs WHERE user_id=1 AND task_key=? ORDER BY due_at',[hash('sha256','test-reminder')])->fetchAll(PDO::FETCH_COLUMN);
$db->beginTransaction();
try {
    reminderSync($db,1,[$task]);
    reminderSync($db,1,[$task]);
    if ($due()!==['2090-07-14 05:30:00']) throw new RuntimeException('Initial or duplicate reminder');
    $task['reminderUtc']='2090-07-14T08:30:00.000Z';
    reminderSync($db,1,[$task]);
    if ($due()!==['2090-07-14 08:30:00']) throw new RuntimeException('Edited reminder was not replaced');
    reminderSync($db,1,[array_replace($task,['status'=>'done'])]);
    if ($due()!==[]) throw new RuntimeException('Completed reminder was not canceled');
    reminderSync($db,1,[$task]);
    reminderSync($db,1,[]);
    if ($due()!==[]) throw new RuntimeException('Deleted reminder was not canceled');
    unset($task['reminderUtc']);
    reminderSync($db,1,[$task],new DateTimeZone('Asia/Tehran'));
    if ($due()!==['2090-07-14 05:30:00']) throw new RuntimeException('Legacy reminder time zone');
    $many=$task+['reminderUtc'=>'2090-07-14T05:30:00.000Z','reminderUtcs'=>['2090-07-14T05:30:00.000Z','2090-07-14T06:00:00.000Z']];
    reminderSync($db,1,[$many]);
    reminderSync($db,1,[$many]);
    if ($due()!==['2090-07-14 05:30:00','2090-07-14 06:00:00']) throw new RuntimeException('Several reminders');
    reminderSync($db,1,[$many+['remindedAt'=>'2090-07-14T09:00','remindedUtc'=>'2090-07-14T05:30:00.000Z']]);
    if ($due()!==['2090-07-14 06:00:00']) throw new RuntimeException('Delivered reminder kept the later one');
    reminderSync($db,1,[array_replace($many,['reminderUtc'=>'2090-07-14T07:00:00.000Z'])]);
    if ($due()!==['2090-07-14 07:00:00']) throw new RuntimeException('Stale reminder list from an older client');
    echo "Passed: reminder scheduling, edits, completion, deletion and legacy dates\n";
} finally {
    $db->rollBack();
}
