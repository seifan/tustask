// Creates an account on a disposable test stack and returns its login token.
import assert from 'node:assert/strict';
export async function createAccount(root,email,password){
  const api=new URL('api.php',root);
  assert.ok(['127.0.0.1','localhost','[::1]'].includes(api.hostname),'test accounts are for loopback stacks only');
  const post=async(url,body)=>{
    const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(10000)});
    const text=await response.text();
    assert.equal(response.status,200,'test account: '+text);
    return JSON.parse(text);
  };
  await post(new URL('?test_account=1',api),{email,password});
  const {token}=await post(api,{action:'login',email,password});
  assert.ok(token,'login returns a token');
  return token;
}
