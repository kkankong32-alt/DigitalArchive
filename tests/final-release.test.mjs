import test from 'node:test';import assert from 'node:assert/strict';
import {database,migration,asRole} from './helpers/postgres.mjs';
const owner='00000000-0000-4000-8000-000000000011',other='00000000-0000-4000-8000-000000000012',session='00000000-0000-4000-8000-000000000013';
test('Final server guards, private cache and OAuth state lifecycle',async t=>{
 const db=await database();try{
 await db.exec(`alter table auth.users add is_anonymous boolean default false,add email_confirmed_at timestamptz default now();
 create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);
 create table auth.mfa_amr_claims(session_id uuid,authentication_method text);
 create table auth.identities(user_id uuid,provider text,identity_data jsonb);
 create schema vault;create table vault.secrets(id uuid primary key default gen_random_uuid(),secret text,name text unique,description text);
 create view vault.decrypted_secrets as select id,secret as decrypted_secret from vault.secrets;
 create function vault.create_secret(p_secret text,p_name text,p_description text) returns uuid language plpgsql as $$declare sid uuid;begin insert into vault.secrets(secret,name,description)values(p_secret,p_name,p_description)returning id into sid;return sid;end;$$;
 create function vault.update_secret(p_id uuid,p_secret text)returns void language sql as $$update vault.secrets set secret=p_secret where id=p_id$$;`);
 // Hosted Vault encryption and real OAuth consent are separate live checks.
 for(const f of ['202612120001_community.sql','202612120002_storage.sql','202612130003_operations.sql','202612130004_media_guards.sql','20261213064805_owner_google_login.sql','20261213055723_social_sync.sql','20261213074809_final_release_safety.sql'])await migration(db,f);
 await db.query('insert into auth.users(id)values($1),($2)',[owner,other]);
 await db.query("insert into public.community_admins(user_id,role,google_login_allowed)values($1,'owner',true)",[owner]);
 await db.query('insert into auth.sessions(id,user_id)values($1,$2)',[session,owner]);
 await db.query("insert into auth.mfa_amr_claims values($1,'oauth')",[session]);
 await db.query("insert into auth.identities values($1,'google','{\"email_verified\":true}')",[owner]);
 const check=async(aal='aal1',actor=owner)=>asRole(db,'authenticated',actor,async tx=>{await tx.query("select set_config('request.jwt.claims',$1,true)",[JSON.stringify({sub:actor,aal,session_id:session,is_anonymous:false})]);return (await tx.query('select public.community_is_admin() ok')).rows[0].ok;});
 const call=async(sql,args=[])=>asRole(db,'service_role',null,tx=>tx.query('select public.'+sql,args));
 await t.test('Only live owner sessions; exception withdrawal and expired AAL2 fail closed',async()=>{
  assert.equal(await check(),true);assert.equal(await check('aal1',other),false);
  await db.exec('update public.community_admins set google_login_allowed=false');assert.equal(await check(),false);assert.equal(await check('aal2'),true);
  await db.exec('update public.community_admins set google_login_allowed=true');
  await db.exec("update auth.sessions set not_after=now()-interval '1 minute'");assert.equal(await check(),false);assert.equal(await check('aal2'),false);await db.exec('update auth.sessions set not_after=null');
 });
 const begin=(h='a'.repeat(64))=>call("social_oauth_begin($1,'threads',$2,$3,'aal1')",[h,owner,session]);
 const consume=h=>call("social_oauth_consume($1,'threads') ok",[h]);
 const complete=h=>call("social_oauth_complete($1,'threads','123','synthetic-token-only',now(),now()+interval '60 days')",[h]);
 await t.test('State cannot be forged, replayed, completed before consumption, or used by clients',async()=>{
  for(const role of ['anon','authenticated'])await assert.rejects(asRole(db,role,owner,tx=>tx.query("select public.social_oauth_begin($1,'threads',$2,$3,'aal1')",['b'.repeat(64),owner,session])),/permission denied/);
  await begin();await assert.rejects(complete('a'.repeat(64)),/forbidden/);
  assert.equal((await consume('b'.repeat(64))).rows[0].ok,false);
  assert.equal((await consume('a'.repeat(64))).rows[0].ok,true);assert.equal((await consume('a'.repeat(64))).rows[0].ok,false);
  await complete('a'.repeat(64));await assert.rejects(complete('a'.repeat(64)),/forbidden/);
  const feed=(await call('social_server_feed() feed')).rows[0].feed;assert.equal(JSON.stringify(feed).includes('synthetic-token'),false);
 });
 await t.test('Last normal cache survives failures privately; deleted posts replace the old list',async()=>{
  const gen=(await db.query("select generation from community_private.social_connections where platform='threads'")).rows[0].generation;
  const posts=JSON.stringify([{id:'threads-1',url:'https://www.threads.com/@throin_hoon/post/abc',embedHTML:'fixture'}]);
  const feed=async()=>(await call('social_server_feed() feed')).rows[0].feed.threads;
  await call("social_server_result('threads',$1,$2,null)",[gen,posts]);assert.equal((await feed()).posts.length,1);
  await call("social_server_result('threads',$1,null,'upstream_unavailable')",[gen]);assert.equal((await feed()).posts.length,0);assert.equal((await feed()).state,'stale');
  assert.equal((await db.query("select jsonb_array_length(posts) n from community_private.social_connections")).rows[0].n,1);
  await call("social_server_result('threads',$1,'[]',null)",[gen]);assert.equal((await feed()).posts.length,0);
  await call("social_server_result('threads',$1,$2,null)",[gen,posts]);await db.exec("update community_private.social_connections set last_checked_at=now()-interval '36 minutes'");assert.equal((await feed()).posts.length,0);
 });
 await t.test('Private photo access checks the same live owner policy; no client can call the key RPC',async()=>{
  const post=crypto.randomUUID(),image=crypto.randomUUID(),key=image+'.webp';
  await db.query("insert into public.community_posts(id,author_id,category,title,body,content_hash)values($1,$2,'question','Synthetic','Synthetic private photo test','fixture')",[post,other]);
  await db.query("insert into public.community_post_images(id,post_id,owner_id,original_key,processed_key,mime_type,byte_size,position,processing_status,metadata_stripped)values($1,$2,$3,'fixture',$4,'image/webp',100,0,'processed',true)",[image,post,other,key]);
  const read=(anonymous=false,sid=session)=>call("community_private_image_key($1,$2,'aal1',$3,$4) key",[owner,image,anonymous,sid]);
  assert.equal((await read()).rows[0].key,key);await assert.rejects(read(true),/forbidden/);await assert.rejects(read(false,crypto.randomUUID()),/forbidden/);
  await db.exec('update public.community_admins set google_login_allowed=false');await assert.rejects(read(),/forbidden/);await db.exec('update public.community_admins set google_login_allowed=true');
  for(const role of ['anon','authenticated'])await assert.rejects(asRole(db,role,owner,tx=>tx.query("select public.community_private_image_key($1,$2,'aal1',false,$3)",[owner,image,session])),/permission denied/);
  await db.query('update public.community_post_images set deleted_at=now() where id=$1',[image]);await assert.rejects(read(),/not_found/);
 });
 await t.test('Revoked sessions and expired states cannot authorize new social tokens',async()=>{
  await begin('c'.repeat(64));await db.exec("update community_private.social_oauth_states set expires_at=now()-interval '1 second'");assert.equal((await consume('c'.repeat(64))).rows[0].ok,false);
  await begin('d'.repeat(64));await db.exec('delete from auth.sessions');assert.equal(await check(),false);assert.equal(await check('aal2'),false);assert.equal((await consume('d'.repeat(64))).rows[0].ok,false);
 });
 }finally{await db.close();}
});
