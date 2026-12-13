import test from 'node:test';import assert from 'node:assert/strict';
import {persistentYouTube} from '../supabase/functions/social-feed/persistent.mjs';
import {database,migration,asRole} from './helpers/postgres.mjs';
const now=Date.now(),cached={checkedAt:new Date(now-2*3600000).toISOString(),posts:[{id:'youtube-fixture'}]};
test('Cold-start outage retains dated cache; shared retry lease prevents extra upstream requests',async()=>{
 let requests=0;const load=async()=>{requests++;throw Error('offline');};
 const call=async name=>name==='social_youtube_snapshot'?cached:true;
 assert.equal((await persistentYouTube(load,call,now)).stale,true);assert.equal(requests,1);
 const cooldown=async name=>name==='social_youtube_snapshot'?cached:false;
 assert.equal((await persistentYouTube(load,cooldown,now)).checkedAt,cached.checkedAt);assert.equal(requests,1);
 await assert.rejects(persistentYouTube(load,cooldown,now+8*86400000));
});
test('Successful refresh stores its actual fetch time and fresh cache avoids refresh',async()=>{
 let stored;const fresh={checkedAt:new Date(now).toISOString(),posts:[{id:'new'}],stale:false};
 const call=async(name,args)=>name==='social_youtube_snapshot'?cached:name==='social_youtube_claim'?true:(stored=args);
 assert.equal((await persistentYouTube(async()=>fresh,call,now)).stale,false);assert.equal(stored.p_checked_at,fresh.checkedAt);
 let called=false;await persistentYouTube(async()=>{called=true;},async()=>fresh,now);assert.equal(called,false);
});
test('Shared cache SQL denies clients, leases one refresh and never replaces newer data with old data',async()=>{
 const db=await database();try{await db.exec('create schema community_private');await migration(db,'20261213062311_youtube_cache.sql');
 const call=sql=>asRole(db,'service_role',null,tx=>tx.query(sql));
 assert.equal((await call('select public.social_youtube_claim() ok')).rows[0].ok,true);
 assert.equal((await call('select public.social_youtube_claim() ok')).rows[0].ok,false);
 for(const role of ['anon','authenticated'])await assert.rejects(asRole(db,role,null,tx=>tx.query('select public.social_youtube_snapshot()')),/permission denied/);
 await call(`select public.social_youtube_store('[{"id":"new"}]',now())`);
 await call(`select public.social_youtube_store('[{"id":"old"}]',now()-interval '2 hours')`);
 assert.equal((await call('select public.social_youtube_snapshot() result')).rows[0].result.posts[0].id,'new');
 }finally{await db.close();}
});
