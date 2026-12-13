import test from 'node:test';import assert from 'node:assert/strict';
import {identity,tokenTiming,normalizePosts,fetchPosts,extendToken,syncConnection,metaJSON,publicEmbeds} from '../supabase/functions/_shared/meta-client.mjs';
const now=Date.parse('2026-12-13T00:00:00Z');
const row=(id='123')=>({id,username:'throin_hoon',text:'교실에서 활용하는 새 소식',timestamp:'2026-12-12T00:00:00Z',permalink:'https://www.threads.com/@throin_hoon/post/abc123'});
const json=(v,status=200)=>new Response(JSON.stringify(v),{status});
test('Owner-only public metadata excludes arbitrary hosts, other users, ghosts and copyright-missing links',()=>{
 const rows=[row(),row(),{...row('124'),username:'another'},{...row('125'),permalink:'https://evil.invalid/post/x'},{...row('126'),ghost_post_status:'ACTIVE'},{...row('127'),permalink:undefined}];
 const posts=normalizePosts('threads',rows,now);assert.equal(posts.length,1);assert.equal(posts[0].automatic,true);assert.equal('thumbnail' in posts[0],false);
 assert.equal(normalizePosts('instagram',[{...row(),caption:'수업 사진',permalink:'https://www.instagram.com/reel/Abc_123/?secret=bad'}],now)[0].url,'https://www.instagram.com/reel/Abc_123/');
});
test('Identity requires the intended owner and a professional Instagram account',async()=>{
 assert.deepEqual(await identity('instagram','fixture',async()=>json({data:[{user_id:'123',username:'throin_hoon',account_type:'MEDIA_CREATOR'}]})),{id:'123',username:'throin_hoon'});
 await assert.rejects(identity('instagram','fixture',async()=>json({user_id:'123',username:'throin_hoon',account_type:'PERSONAL'})),/professional_required/);
 await assert.rejects(identity('threads','fixture',async()=>json({id:'123',username:'other'})),/wrong_account/);
});
test('Pagination never follows upstream next URLs or exposes credentials in returned posts',async()=>{
 const requests=[];const posts=await fetchPosts('threads','private-fixture','123',async(url,opts)=>{
  requests.push({url:String(url),opts});return json({data:[row(String(123+requests.length))],paging:requests.length<2?{next:'https://evil.invalid/?access_token=leak',cursors:{after:'cursor'}}:{}});
 },now);
 assert.equal(posts.length,2);assert.equal(requests.length,2);for(const r of requests){assert.equal(new URL(r.url).host,'graph.threads.com');assert.equal(r.url.includes('private-fixture'),false);assert.equal(r.opts.redirect,'error');}
 assert.equal(JSON.stringify(posts).includes('private-fixture'),false);
});
test('Refresh timing does not refresh tokens under 24 hours old or refresh expired tokens',()=>{
 const conn=(age,life)=>({issued_at:new Date(now-age*86400000).toISOString(),expires_at:new Date(now+life*86400000).toISOString()});
 assert.equal(tokenTiming(conn(1,59),now),'valid');assert.equal(tokenTiming(conn(7,53),now),'refresh');assert.equal(tokenTiming(conn(.5,2),now),'wait');assert.equal(tokenTiming(conn(61,-1),now),'expired');
});
test('Token refresh uses the official endpoint and validates expiry',async()=>{
 const token=await extendToken('threads','old',{refresh:true,now,fetcher:async url=>{assert.equal(new URL(url).pathname,'/refresh_access_token');assert.equal(new URL(url).searchParams.get('grant_type'),'th_refresh_token');return json({access_token:'new-token-fixture-12345',expires_in:5184000});}});
 assert.equal(token.expires_at,new Date(now+60*86400000).toISOString());
 await assert.rejects(extendToken('instagram','old',{refresh:true,fetcher:async()=>json({access_token:'short',expires_in:0})}),/invalid_response/);
});
test('Refresh is persisted before posts; failure is classified without upstream secret details',async()=>{
 const events=[],connection={platform:'threads',user_id:'123',token:'old-private-token',issued_at:new Date(now-8*86400000).toISOString(),expires_at:new Date(now+52*86400000).toISOString()};
 const options={now,validatePublic:async posts=>posts,saveToken:async()=>events.push('token-saved'),savePosts:async posts=>{events.push('posts-saved');assert.equal(posts.length,1);},setFailure:async e=>events.push(e),fetcher:async url=>{
  if(new URL(url).pathname==='/refresh_access_token')return json({access_token:'new-token-fixture-12345',expires_in:5184000});
  assert.equal(events[0],'token-saved');return json(new URL(url).pathname.endsWith('/me')?{id:'123',username:'throin_hoon'}:{data:[row()]});
 }};
 assert.equal((await syncConnection(connection,options)).ok,true);assert.deepEqual(events,['token-saved','posts-saved']);
 events.length=0;const result=await syncConnection(connection,{...options,fetcher:async()=>json({error:{code:190,message:'SECRET TOKEN CONTENT'}},400)});
 assert.equal(result.error,'reconnect_required');assert.deepEqual(events,['reconnect_required']);assert.equal(JSON.stringify(result).includes('SECRET'),false);
});
test('Oversized upstream bodies and rate limits are bounded and sanitized',async()=>{
 await assert.rejects(metaJSON('https://example.invalid',{},async()=>new Response('x'.repeat(500001))),/invalid_response/);
 await assert.rejects(metaJSON('https://example.invalid',{},async()=>json({error:{message:'private'}},429)),/rate_limited/);
});
test('Public embeds drop unavailable posts; credential failures fail the sync instead of looking successful',async()=>{
 const posts=normalizePosts('threads',[row()],now);
 const options={appId:'123',appSecret:'synthetic-not-live',fetcher:async(u,o)=>{assert.equal(new URL(u).host,'graph.threads.com');assert.equal(o.headers.Authorization,'Bearer TH|123|synthetic-not-live');return json({provider_name:'Threads',html:'<blockquote></blockquote>'});}};
 assert.equal((await publicEmbeds('threads',posts,options)).length,1);
 assert.equal((await publicEmbeds('threads',posts,{...options,fetcher:async()=>json({error:{code:100}},400)})).length,0);
 await assert.rejects(publicEmbeds('threads',posts,{...options,fetcher:async()=>json({error:{code:190}},400)}),/reconnect_required/);
 await assert.rejects(publicEmbeds('threads',posts,{...options,fetcher:async()=>json({error:{code:4}},429)}),/rate_limited/);
 await assert.rejects(publicEmbeds('threads',posts,{...options,fetcher:async()=>json({provider_name:'Other',html:'x'})}),/invalid_response/);
});
