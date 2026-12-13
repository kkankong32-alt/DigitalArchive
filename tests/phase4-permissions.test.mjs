import test from 'node:test';import assert from 'node:assert/strict';import {writeFile} from 'node:fs/promises';import {database,migration,asRole} from './helpers/postgres.mjs';
const A='00000000-0000-4000-8000-000000000001',B='00000000-0000-4000-8000-000000000002',ADMIN='00000000-0000-4000-8000-000000000003';
test('PostgreSQL permissions, revisions, features, image lifecycle and cleanup',async t=>{
 const db=await database(),results=[];let post,comment,idea;const call=(actor,action,payload,id=crypto.randomUUID())=>asRole(db,'service_role',null,async tx=>(await tx.query('select public.community_gateway_write($1,$2,$3,$4) result',[actor,action,JSON.stringify(payload),id])).rows[0].result);
 const adminPayload=p=>({...p,_server_aal:'aal2',_server_anonymous:false});
 const check=async(name,fn)=>{await t.test(name,fn);results.push(name);};
 try{
 for(const f of ['202612120001_community.sql','202612120002_storage.sql','202612130003_operations.sql','202612130004_media_guards.sql'])await migration(db,f);
 await db.query('insert into auth.users(id,raw_user_meta_data) values($1,$4),($2,$4),($3,$4)',[A,B,ADMIN,'{"is_admin":true}']);await db.query("insert into public.community_admins(user_id,role) values($1,'owner')",[ADMIN]);
 await check('MFA and non-anonymous identity required for real admin reads',async()=>{
  for(const [who,aal,anonymous,want] of [[A,'aal2',false,false],[ADMIN,'aal1',false,false],[ADMIN,'aal2',true,false],[ADMIN,'aal2',false,true]]){
   const r=await asRole(db,'authenticated',who,async tx=>(await tx.query('select public.community_is_admin() ok')).rows[0].ok,{aal,anonymous});assert.equal(r,want);
  }
 });
 await check('Features default off; forged admin blocked; owner enables staging flags',async()=>{
  await assert.rejects(()=>call(A,'create_post',{category:'review',title:'후기 제목',body:'충분히 긴 테스트 후기 내용입니다.',related_content_id:'sci-body',public_consent:true}),/feature_disabled/);
  await assert.rejects(()=>call(A,'settings',adminPayload({enabled:true})),/forbidden/);
  await assert.rejects(()=>call(ADMIN,'settings',{enabled:true}),/forbidden/);
  const r=await call(ADMIN,'settings',adminPayload({enabled:true,comments:true,votes:true,photos:true}));assert.equal(r.enabled,true);
 });
 await check('Pending is owner-only; raw writes and cross-owner writes blocked',async()=>{
  post=(await call(A,'create_post',{category:'review',title:'공개 전 후기',body:'가상 데이터로 구성한 충분히 긴 후기입니다.',related_content_id:'sci-body',public_consent:true})).id;
  assert.equal((await asRole(db,'anon',null,tx=>tx.query('select * from public.community_public_feed(null,null,$1)',[post]))).rows.length,0);
  assert.equal((await asRole(db,'authenticated',B,tx=>tx.query('select * from public.community_posts where id=$1',[post]))).rows.length,0);
  assert.equal((await asRole(db,'authenticated',A,tx=>tx.query('select * from public.community_posts where id=$1',[post]))).rows.length,1);
  await assert.rejects(()=>asRole(db,'authenticated',A,tx=>tx.query("update public.community_posts set title='위조' where id=$1",[post])),/permission denied/);
  await assert.rejects(()=>call(B,'edit_post',{id:post,title:'변경 시도',body:'다른 작성자의 글을 바꾸려는 테스트입니다.',public_consent:true}),/forbidden/);
  await assert.rejects(()=>asRole(db,'service_role',null,tx=>tx.query("select public.community_gateway_write_base($1,'delete_post',$2,$3)",[A,JSON.stringify({id:post}),crypto.randomUUID()])),/permission denied/);
 });
 await check('Approval revision rejects stale review; post edit returns to pending',async()=>{
  await assert.rejects(()=>call(ADMIN,'moderate_post',adminPayload({id:post,status:'published',text_reviewed:true,expected_revision:0})),/revision_conflict/);
  await call(ADMIN,'moderate_post',adminPayload({id:post,status:'published',text_reviewed:true,expected_revision:1}));
  assert.equal((await asRole(db,'anon',null,tx=>tx.query('select * from public.community_public_feed(null,null,$1)',[post]))).rows.length,1);
  await call(A,'edit_post',{id:post,title:'후기 수정',body:'수정하면 다시 검수를 받아야 하는 테스트 후기입니다.',public_consent:true});
  assert.equal((await asRole(db,'anon',null,tx=>tx.query('select * from public.community_public_feed(null,null,$1)',[post]))).rows.length,0);
  await assert.rejects(()=>call(ADMIN,'moderate_post',adminPayload({id:post,status:'published',text_reviewed:true,expected_revision:1})),/revision_conflict/);
  await call(ADMIN,'moderate_post',adminPayload({id:post,status:'published',text_reviewed:true,expected_revision:2}));
 });
 await check('Unapproved comments are private; duplicate vote stays one; receipt is idempotent',async()=>{
  comment=(await call(B,'create_comment',{post_id:post,body:'검수 전 댓글입니다.',public_consent:true})).id;
  assert.equal((await asRole(db,'anon',null,tx=>tx.query('select * from public.community_public_comments($1)',[post]))).rows.length,0);
  await call(ADMIN,'moderate_comment',adminPayload({id:comment,status:'published',expected_revision:1}));
  assert.equal((await asRole(db,'anon',null,tx=>tx.query('select * from public.community_public_comments($1)',[post]))).rows.length,1);
  idea=(await call(B,'create_post',{category:'idea',title:'지도 제안',body:'교실에서 사용할 가상의 지도 도구를 제안합니다.',public_consent:true})).id;
  await call(ADMIN,'moderate_post',adminPayload({id:idea,status:'published',text_reviewed:true,expected_revision:1}));
  const req=crypto.randomUUID(),payload={post_id:idea,kind:'vote',active:true};await call(A,'react',payload,req);await call(A,'react',payload,req);await call(A,'react',payload);
  assert.equal((await db.query('select count(*)::int n from public.community_reactions where post_id=$1',[idea])).rows[0].n,1);
  await assert.rejects(()=>call(A,'react',{...payload,active:false},req),/idempotency_conflict/);
 });
 await check('Hide/delete immediately remove public post and comments',async()=>{
  await call(ADMIN,'moderate_post',adminPayload({id:post,status:'hidden',expected_revision:2}));
  assert.equal((await asRole(db,'anon',null,tx=>tx.query('select * from public.community_public_comments($1)',[post]))).rows.length,0);
  await call(A,'delete_post',{id:post});await assert.rejects(()=>call(ADMIN,'moderate_post',adminPayload({id:post,status:'published',text_reviewed:true,expected_revision:2})),/invalid_transition/);
 });
 await check('Five image limit, order change, delete queue and new slot are enforced',async()=>{
  post=(await call(A,'create_post',{category:'review',title:'사진 테스트',body:'사진 저장과 삭제를 검증하는 가상 후기입니다.',related_content_id:'sci-body',public_consent:true})).id;
  const ids=Array.from({length:5},()=>crypto.randomUUID());
  for(const id of ids)await db.query('select public.community_reserve_image($1,$2,$3,$4,$5)',[A,post,id,'image/png',100]);
  await assert.rejects(()=>db.query('select public.community_reserve_image($1,$2,$3,$4,$5)',[B,post,crypto.randomUUID(),'image/png',100]),/forbidden/);
  await assert.rejects(()=>db.query('select public.community_reserve_image($1,$2,$3,$4,$5)',[A,post,crypto.randomUUID(),'image/png',100]),/image_limit/);
  await call(A,'image_reorder',{post_id:post,ids:[...ids].reverse()});assert.equal((await db.query('select id from public.community_post_images where post_id=$1 order by position',[post])).rows[0].id,ids[4]);
  await call(A,'image_delete',{post_id:post,id:ids[0]});assert.equal((await db.query('select count(*)::int n from community_private.object_deletions')).rows[0].n>=2,true);
  const id=crypto.randomUUID();await db.query('select public.community_reserve_image($1,$2,$3,$4,$5)',[A,post,id,'image/png',100]);
  await db.query("update public.community_post_images set processing_status='uploaded' where id=$1",[id]);const claim=(await db.query('select public.community_claim_image($1,$2) r',[A,id])).rows[0].r;
  await db.query('select public.community_finish_image($1,$2,$3,$4,null)',[id,claim.claim,'a'.repeat(64),99]);
  await call(ADMIN,'moderate_post',adminPayload({id:post,status:'published',text_reviewed:true,expected_revision:1}));
  assert.equal((await db.query('select public.community_approved_image_key($1) k',[id])).rows[0].k,null);
  await call(ADMIN,'moderate_image',adminPayload({id,decision:'approve',privacy_clear:true}));
  assert.equal((await db.query('select public.community_approved_image_key($1) k',[id])).rows[0].k,id+'.webp');
  await call(A,'image_delete',{post_id:post,id});
  await assert.rejects(()=>call(ADMIN,'moderate_image',adminPayload({id,decision:'approve',privacy_clear:true})),/not_found/);
  const late=(await db.query('select public.community_upload_completed($1,$2) r',[A,id])).rows[0].r;assert.equal(late.accepted,false);
  assert.equal((await db.query('select public.community_approved_image_key($1) k',[id])).rows[0].k,null);
 });
 await check('SECURITY DEFINER functions have fixed search paths and private tables deny clients',async()=>{
  const funcs=(await db.query("select proname,proconfig from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in('public','community_private') and prosecdef")).rows;assert.ok(funcs.length>10);for(const f of funcs)assert.ok(f.proconfig?.some(x=>x.startsWith('search_path=')),f.proname);
  for(const role of ['anon','authenticated'])await assert.rejects(()=>asRole(db,role,A,tx=>tx.query('select * from community_private.object_deletions')),/permission denied/);
 });
 await check('Storage cleanup is leased/retryable; dashboard requires admin MFA',async()=>{
  const tasks=(await db.query('select * from public.community_cleanup_claim()')).rows;assert.ok(tasks.length>0);
  const q=tasks[0];await db.query('select public.community_cleanup_done($1,$2,$3,$4)',[q.bucket,q.object_key,q.claim,false]);
  assert.equal((await db.query('select last_error from community_private.object_deletions where bucket=$1 and object_key=$2',[q.bucket,q.object_key])).rows[0].last_error,'storage_delete_failed');
  await assert.rejects(()=>asRole(db,'authenticated',A,tx=>tx.query('select public.community_admin_stats()')),/forbidden/);
  const stats=(await asRole(db,'authenticated',ADMIN,tx=>tx.query('select public.community_admin_stats() r'),{aal:'aal2',anonymous:false})).rows[0].r;assert.ok(stats.storage_bytes>0);assert.equal(stats.source,'community_postgres');
 });
 await writeFile(new URL('../../../outputs/phase4-permission-results.json',import.meta.url),JSON.stringify({engine:'Actual PostgreSQL in PGlite; fixture auth/storage schemas',checks:results,migrations:4,limitations:['No actual Supabase Auth or object service','Single database connection; revision staleness tested sequentially, not parallel transaction race']},null,2));
 }finally{await db.close();}
});
