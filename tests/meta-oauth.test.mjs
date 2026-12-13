import test from 'node:test';import assert from 'node:assert/strict';
import {authorizeURL,stateHash,exchangeCode} from '../supabase/functions/_shared/meta-oauth.mjs';
const redirect=p=>'https://fixture.supabase.co/functions/v1/social-oauth/'+p+'/callback';
const state='a'.repeat(64);const json=v=>new Response(JSON.stringify(v));
test('OAuth asks only for owner read scopes and binds each callback to its platform',async()=>{
 for(const p of ['instagram','threads']){
  const u=new URL(authorizeURL(p,{clientId:'123',redirect:redirect(p),state}));
  assert.equal(u.searchParams.get('scope'),p==='instagram'?'instagram_business_basic':'threads_basic');
  assert.equal(u.searchParams.get('state'),state);assert.equal(u.searchParams.get('redirect_uri'),redirect(p));
  assert.equal(u.searchParams.has('client_secret'),false);
 }
 assert.throws(()=>authorizeURL('threads',{clientId:'123',redirect:redirect('instagram'),state}),/not_configured/);
 assert.throws(()=>authorizeURL('threads',{clientId:'123',redirect:'https://evil.invalid',state}),/not_configured/);
 assert.equal((await stateHash(state)).length,64);assert.notEqual(await stateHash(state),state);
});
test('Code exchange checks the intended account before long-token storage',async()=>{
 const calls=[];const result=await exchangeCode('threads',{clientId:'123',secret:'synthetic-secret',redirect:redirect('threads'),code:'synthetic-code',fetcher:async(u,o)=>{
  calls.push(new URL(u).pathname);
  if(o.method==='POST'){assert.equal(new URL(u).host,'graph.threads.com');assert.equal(o.body.get('redirect_uri'),redirect('threads'));return json({access_token:'short-synthetic-token'});}
  if(new URL(u).pathname.endsWith('/me'))return json({id:'42',username:'throin_hoon'});
  return json({access_token:'long-synthetic-token',expires_in:5184000});
 }});
 assert.deepEqual(calls,['/oauth/access_token','/v1.0/me','/access_token']);assert.equal(result.me.id,'42');assert.equal(result.token,'long-synthetic-token');
 await assert.rejects(exchangeCode('threads',{clientId:'123',secret:'fixture',redirect:redirect('threads'),code:'fixture',fetcher:async(u,o)=>json(o.method==='POST'?{access_token:'short-synthetic-token'}:{id:'43',username:'another'})}),/wrong_account/);
});
