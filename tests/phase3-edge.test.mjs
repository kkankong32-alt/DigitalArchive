// Local Node mocks only. No Supabase, CAPTCHA or internet requests are made.
import test from 'node:test';
import assert from 'node:assert/strict';
const handlers={};let current;
const env={SUPABASE_URL:'https://fixture.invalid',SUPABASE_ANON_KEY:'test-public',SUPABASE_SERVICE_ROLE_KEY:'test-server',TURNSTILE_SECRET_KEY:'test-captcha',ALLOWED_ORIGIN:'https://archive.invalid',CAPTCHA_HOSTNAME:'archive.invalid',COMMUNITY_ENABLED:'false',COMMUNITY_MEDIA_ENABLED:'false'};
globalThis.Deno={env:{get:k=>env[k]},serve:fn=>handlers[current]=fn};
for(const name of ['community-write','community-upload','community-media','image-process']){current=name;await import(`../supabase/functions/${name}/index.ts`);}
let requests=[];const realFetch=globalThis.fetch;const uid='00000000-0000-4000-8000-000000000001';
const token='e30.'+Buffer.from(JSON.stringify({sub:uid,exp:Math.floor(Date.now()/1000)+3600,aal:'aal1'})).toString('base64url')+'.fixture';
const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}});
function mock(){requests=[];globalThis.fetch=async(url,options={})=>{requests.push({url:String(url),options});if(String(url).endsWith('/auth/v1/user'))return json({id:uid});if(String(url).includes('siteverify'))return json({success:true,hostname:'archive.invalid',action:'community'});if(String(url).includes('/rpc/'))return json({id:uid,status:'pending'});throw Error('Unexpected mock request');};}
const request=(payload,origin='https://archive.invalid')=>new Request('https://edge.invalid/write',{method:'POST',headers:{origin,authorization:'Bearer '+token,'content-type':'application/json','x-captcha-token':'fixture'},body:JSON.stringify(payload)});
const envelope={action:'create_post',requestId:uid,payload:{category:'review',title:'가상 후기',body:'로컬 테스트용 가상 후기입니다.',public_consent:true,related_content_id:'sci-body'}};
test('all server entry points fail closed before connection',async()=>{
 mock();for(const name of ['community-write','community-upload','community-media']){const r=await handlers[name](request(envelope));assert.equal(r.status,503);}
 assert.equal((await handlers['image-process'](request(envelope))).status,503);assert.equal(requests.length,0);
});
test('verified token identity is forwarded, never client identity; pending result only',async()=>{
 env.COMMUNITY_ENABLED='true';mock();const r=await handlers['community-write'](request(envelope));assert.equal(r.status,200);
 const forwarded=JSON.parse(requests.find(x=>x.url.includes('/rpc/')).options.body);assert.equal(forwarded.p_actor,uid);assert.equal(forwarded.p_action,'create_post');assert.equal((await r.json()).status,'pending');
 const bad=await handlers['community-write'](request({...envelope,payload:{...envelope.payload,author_id:'spoof'}}));assert.equal(bad.status,400);
});
test('origin mismatch and invalid bearer denied before privileged writes',async()=>{
 mock();assert.equal((await handlers['community-write'](request(envelope,'https://evil.invalid'))).status,403);assert.equal(requests.length,0);
 const req=request(envelope);req.headers.delete('authorization');assert.equal((await handlers['community-write'](req)).status,401);assert.equal(requests.length,0);
});
test('CAPTCHA failure rejects writes and cannot return upstream secrets',async()=>{
 mock();globalThis.fetch=async url=>String(url).endsWith('/auth/v1/user')?json({id:uid}):json({success:false,secret:'must-not-leak'});
 const r=await handlers['community-write'](request(envelope));assert.equal(r.status,400);assert.equal((await r.json()).error,'captcha_failed');
});
test('media remains disabled independently; processor never claims success',async()=>{
 mock();assert.equal((await handlers['community-media'](new Request('https://edge.invalid/media?id='+uid))).status,503);assert.equal(requests.length,0);
 const r=await handlers['image-process'](request(envelope));assert.equal(r.status,503);assert.equal((await r.json()).error,'photos_disabled');
});
test.after(()=>{globalThis.fetch=realFetch;delete globalThis.Deno;});
