<?php
// Read-only, command-line use. Never prints record contents or credentials.
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
if (PHP_VERSION_ID < 80000) { fwrite(STDERR,"PHP 8+ is required.\n"); exit(2); }
if (!is_file(__DIR__.'/../config.php')) { fwrite(STDERR,"Missing config.php\n"); exit(2); }
require __DIR__.'/../config.php';
require_once __DIR__.'/../lib/database.php';
try {
    $db = viraConnect();
    $expected = json_decode(file_get_contents(__DIR__.'/../database/expected-schema.json'), true, 512, JSON_THROW_ON_ERROR);
    $actual = [];
    foreach(v2query($db, "SELECT TABLE_NAME,COLUMN_NAME,COLUMN_TYPE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE()")->fetchAll() as $row) {
        $actual[$row['TABLE_NAME']][$row['COLUMN_NAME']] = $row['COLUMN_TYPE'];
    }
    $missing=0;
    foreach($expected as $table=>$columns) {
        if(!isset($actual[$table])) { echo "MISSING TABLE: $table\n"; $missing++; continue; }
        foreach($columns as $column) {
            if(!isset($actual[$table][$column])) { echo "MISSING COLUMN: $table.$column\n"; $missing++; }
        }
    }
    // Existing legacy IDs must match new foreign-key definitions: signed INT.
    foreach (['users'=>'id','projects'=>'id','project_tasks'=>'id','invitations'=>'id'] as $table=>$column) {
        $type=$actual[$table][$column]??'';
        if($type && !preg_match('/^int(?:\(\d+\))?$/iD',$type)) {
            echo "TYPE REVIEW REQUIRED: $table.$column ($type; expected signed INT)\n"; $missing++;
        }
    }
    echo $missing ? "Schema needs review ($missing findings). Do not switch production database.\n" : "All ".count($expected)." expected tables and column names are present. Constraints and data still require integration tests.\n";
    exit($missing ? 1 : 0);
} catch(Throwable $e) {
    fwrite(STDERR,"Database check failed. SQLSTATE: ".viraSqlState($e)."\n");
    exit(2);
}
