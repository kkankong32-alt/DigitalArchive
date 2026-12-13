import test from 'node:test';import assert from 'node:assert/strict';
import {database,migration,asRole} from './helpers/postgres.mjs';
import {CommunityAPI} from '../assets/community-api.mjs';
const OWNER='00000000-0000-4000-8000-000000000011',OTHER='00000000-0000-4000-8000-000000000012',SESSION='00000000-0000-4000-8000-000000000013';
test('Google-only owner access checks real session, membership, provider and rollout flag',async t=>{
 const db=await database();
 try{
 await db.exec(`alter table auth.users add is_anonymous boolean default false,add email_confirmed_at timestamptz default now();
 create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);
 create table auth.mfa_amr_claims(session_id uuid,authentication_method text);
 create table auth.identities(user_id uuid,provider text,identity_data jsonb);`);
 for(const f of ['202612120001_community.sql','202612120002_storage.sql','202612130003_operations.sql','202612130004_media_guards.sql','20261213064805_owner_google_login.sql'])await migration(db,f);
 await db.query("insert into auth.users(id,raw_user_meta_data) values($1,'{\"admin\":true,\"provider\":\"google\"}'),($2,'{\"admin\":true}')",[OWNER,OTHER]);
 await db.query("insert into public.community_admins(user_id,role) values($1,'owner')",[OWNER]);
 await db.query('insert into auth.sessions(id,user_id) values($1,$2)',[SESSION,OWNER]);
 await db.query("insert into auth.mfa_amr_claims values($1,'oauth')",[SESSION]);
 await db.query("insert into auth.identities values($1,'google','{\"email_verified\":true}')",[OWNER]);
 const check=async({actor=OWNER,aal='aal1',anonymous=false,session=SESSION}={})=>asRole(db,'authenticated',actor,async tx=>{
  await tx.query("select set_config('request.jwt.claims',$1,true)",[JSON.stringify({sub:actor,aal,is_anonymous:anonymous,session_id:session,user_metadata:{admin:true,provider:'google'}})]);
  return (await tx.query('select public.community_is_admin() ok')).rows[0].ok;
 });
 await t.test('Disabled by default; existing AAL2 still works',async()=>{assert.equal(await check(),false);assert.equal(await check({aal:'aal2'}),true);});
 await db.query('update public.community_admins set google_login_allowed=true where user_id=$1',[OWNER]);
 await t.test('Only an opted-in existing owner with a Google OAuth session is admitted',async()=>{assert.equal(await check(),true);assert.equal(await check({actor:OTHER}),false);assert.equal(await check({anonymous:true}),false);assert.equal(await check({session:null}),false);});
 await t.test('A linked Google identity does not elevate an email/password session',async()=>{await db.exec("update auth.mfa_amr_claims set authentication_method='otp'");assert.equal(await check(),false);await db.exec("update auth.mfa_amr_claims set authentication_method='oauth'");});
 await t.test('Ambiguous other OAuth provider and unverified Google identity fail closed',async()=>{
  await db.query("insert into auth.identities values($1,'github','{}')",[OWNER]);assert.equal(await check(),false);await db.exec("delete from auth.identities where provider='github'");
  await db.exec("update auth.identities set identity_data='{\"email_verified\":false}'");assert.equal(await check(),false);await db.exec("update auth.identities set identity_data='{\"email_verified\":true}'");
 });
 await t.test('Expired, revoked and another user’s sessions are denied',async()=>{
  await db.exec("update auth.sessions set not_after=now()-interval '1 minute'");assert.equal(await check(),false);await db.exec('update auth.sessions set not_after=null');
  await db.query('update auth.sessions set user_id=$1',[OTHER]);assert.equal(await check(),false);await db.query('update auth.sessions set user_id=$1',[OWNER]);
  await db.exec('update public.community_admins set active=false');assert.equal(await check(),false);await db.exec('update public.community_admins set active=true');
 });
 await t.test('Clients cannot enable themselves or call the private guard',async()=>{
  await assert.rejects(asRole(db,'authenticated',OWNER,tx=>tx.exec('update public.community_admins set google_login_allowed=true')),/permission denied/);
  await assert.rejects(asRole(db,'authenticated',OWNER,tx=>tx.query('select community_private.admin_session($1,$2,false,$3)',[OWNER,'aal1',SESSION])),/permission denied/);
 });
 await t.test('Privileged gateway independently rechecks the session; AAL1 claims alone fail',async()=>{
  const call=(session)=>asRole(db,'service_role',null,tx=>tx.query("select public.community_gateway_write($1,'settings',$2,$3) result",[OWNER,JSON.stringify({enabled:true,_server_aal:'aal1',_server_anonymous:false,_server_session_id:session}),crypto.randomUUID()]));
  await assert.rejects(call(null),/forbidden/);assert.equal((await call(SESSION)).rows[0].result.enabled,true);
  await db.exec('delete from auth.sessions');assert.equal(await check(),false);await assert.rejects(call(SESSION),/forbidden/);
 });
 }finally{await db.close();}
});
test('Google login uses the admin store, clean return URL and no extra Google scopes',async()=>{
 const old=globalThis.location;let request;globalThis.location=new URL('http://127.0.0.1:8767/community/admin.html?old=private#private');
 try{
  const config={enabled:true,adminEnabled:true,googleLoginEnabled:true,supabaseUrl:'https://fixture.supabase.co',publishableKey:'public-fixture'};
  const factory=()=>({auth:{signInWithOAuth:async r=>{request=r;return {error:null};}}});
  await new CommunityAPI(config,{admin:true,clientFactory:factory}).loginGoogle();
  assert.equal(request.provider,'google');assert.equal(request.options.redirectTo,'http://127.0.0.1:8767/community/admin.html');
  assert.deepEqual(request.options.queryParams,{prompt:'select_account'});assert.equal(request.options.scopes,undefined);
  await assert.rejects(new CommunityAPI(config,{clientFactory:factory}).loginGoogle(),/not_connected/);
  await assert.rejects(new CommunityAPI({...config,googleLoginEnabled:false},{admin:true,clientFactory:factory}).loginGoogle(),/not_connected/);
 }finally{if(old===undefined)delete globalThis.location;else globalThis.location=old;}
});
