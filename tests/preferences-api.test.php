<?php
// Pure validation checks: php tests/preferences-api.test.php
if (PHP_SAPI !== 'cli') {http_response_code(404);exit;}
function out($body,$code=200){throw new RuntimeException($body['error']??'out',$code);}
require __DIR__.'/../lib/api/preferences-api.php';
function check($value,$message){if(!$value)throw new RuntimeException($message);}
function rejects($fn){try{$fn();}catch(RuntimeException $e){check($e->getCode()===400,'expected validation failure');return;}throw new RuntimeException('expected rejection');}
$base=tusDefaultWorkflow();
$review=['id'=>'review','name'=>'در انتظار بررسی','type'=>'doing','color'=>'#8b5cf6'];
$items=tusValidateWorkflow(array_merge($base,[$review]),$base);
check(tusWorkflowChoice($items,'review','doing')['id']==='review','custom label preserved');
check(tusWorkflowChoice($items,'review','done')['id']==='done','type mismatch fallback');
check(tusWorkflowChoice($base,'review','doing')['id']==='doing','deleted label fallback');
rejects(fn()=>tusValidateWorkflow([$base[0],$base[1],$review],$base));
rejects(fn()=>tusValidateWorkflow(array_merge($base,[$base[0]]),$base));
$changed=$items;$changed[3]['type']='done';
rejects(fn()=>tusValidateWorkflow($changed,$items));
$clean=tusValidatePreferences(['accent'=>'#00c9ae','theme'=>'dark','font'=>'large','home'=>'tasks','reportRange'=>'7','reportTab'=>'personal','personalMetrics'=>[true,false,true,true],'projectMetrics'=>[true,true,true,true],'personalWorkflow'=>$items,'user_id'=>999],[]);
check(!isset($clean['user_id']),'untrusted user key ignored');
check($clean['personalWorkflow'][3]['id']==='review','custom personal workflow preserved');
check($clean['calendar']==='jalali','calendar defaults for older clients');
check(tusValidatePreferences(array_diff_key($clean,['calendar'=>1]),['calendar'=>'gregorian'])['calendar']==='gregorian','older client keeps the calendar');
rejects(fn()=>tusValidatePreferences(['calendar'=>'lunar']+$clean,[]));
echo "Preference validators passed.\n";
