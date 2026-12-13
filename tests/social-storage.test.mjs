import test from 'node:test';import assert from 'node:assert/strict';
import {database,migration,asRole} from './helpers/postgres.mjs';
test('Social cache SQL isolates tokens, clears revoked data and rejects stale token writers',async()=>{
 const db=await database();try{
  await db.exec(`create schema community_private;create schema vault;
   create table vault.secrets(id uuid primary key default gen_random_uuid(),secret text,name text unique,description text);
   create view vault.decrypted_secrets as select id,secret as decrypted_secret from vault.secrets;
   create function vault.create_secret(p_secret text,p_name text,p_description text) returns uuid language plpgsql as $$declare sid uuid;begin insert into vault.secrets(secret,name,description)values(p_secret,p_name,p_description)returning id into sid;return sid;end;$$;
   create function vault.update_secret(p_id uuid,p_secret text)returns void language sql as $$update vault.secrets set secret=p_secret where id=p_id$$;`);
  // Plaintext Vault fixture only; real hosted Vault encryption is not simulated.
  await migration(db,'20261213055723_social_sync.sql');
  const call=(name,args=[])=>asRole(db,'service_role',null,tx=>tx.query('select public.'+name,args));
  const none=(await call('social_server_feed()')).rows[0].social_server_feed;
  assert.equal(none.instagram.state,'not_connected');
  for(const role of ['anon','authenticated']){
   await assert.rejects(asRole(db,role,null,tx=>tx.query('select public.social_server_connections()')),/permission denied/);
   await assert.rejects(asRole(db,role,null,tx=>tx.query('select * from community_private.social_connections')),/permission denied/);
  }
  const gen=(await call("social_server_token('instagram','123','test-secret-not-live',now()-interval '2 days',now()+interval '58 days')")).rows[0].social_server_token;
  const posts=[{id:'instagram-1',platform:'instagram',url:'https://www.instagram.com/p/fixture/',title:'Synthetic',publishedAt:new Date().toISOString(),automatic:true}];
  await call("social_server_result('instagram',$1,$2,null)",[gen,JSON.stringify(posts)]);
  let feed=(await call('social_server_feed()')).rows[0].social_server_feed;
  assert.equal(feed.instagram.state,'connected');assert.equal(feed.instagram.posts.length,1);
  assert.equal(JSON.stringify(feed).includes('test-secret'),false);
  await call("social_server_result('instagram',$1,null,'rate_limited')",[gen]);
  feed=(await call('social_server_feed()')).rows[0].social_server_feed;assert.equal(feed.instagram.state,'stale');assert.equal(feed.instagram.posts.length,1);
  await assert.rejects(call("social_server_token('instagram','123','rotated-test-secret',now(),now()+interval '60 days',$1)",[crypto.randomUUID()]),/connection_changed/);
  await call("social_server_result('instagram',$1,null,'reconnect_required')",[gen]);
  feed=(await call('social_server_feed()')).rows[0].social_server_feed;assert.equal(feed.instagram.posts.length,0);assert.equal(feed.instagram.state,'reconnect_required');
  assert.equal((await db.query('select count(*)::int n from vault.secrets')).rows[0].n,0);
  await assert.rejects(call("social_server_result('instagram',$1,$2,null)",[gen,JSON.stringify(posts)]),/connection_changed/);
 }finally{await db.close();}
});
