import test from 'node:test';
import assert from 'node:assert/strict';
import {initial,mutate,published,visible,photos} from '../../../outputs/phase3-preview/model.mjs';
import {inspectMagic,validateEnvelope,limitedBody} from '../supabase/functions/_shared/validation.mjs';
test('anonymous visitor sees only published consenting public records',()=>{
 const s=initial(),pending=s.posts.find(p=>p.status==='pending');s.actor='other';assert.equal(visible(s,pending),false);
 s.actor=pending.author;assert.equal(visible(s,pending),true);assert.equal(published({...pending,status:'published',consent:false}),false);
 assert.equal(published({...pending,status:'published',visibility:'private'}),false);
});
test('create pending; consent separate; duplicate rejected; only owner edits',()=>{
 const s=initial(),data={category:'review',content:'sci-body',body:'가입 없이 남기는 충분히 긴 가상 후기입니다.',nickname:'익명 선생님',consent:true,promotion:false};
 const p=mutate(s,'create',data);assert.equal(p.status,'pending');assert.equal(p.promotion,false);
 assert.throws(()=>mutate(s,'create',data));s.actor='other';assert.throws(()=>mutate(s,'edit',{id:p.id,body:'다른 작성자의 글은 수정할 수 없습니다.',consent:true}));
 assert.throws(()=>mutate(s,'create',{...data,body:'공개 동의가 없는 가상 후기입니다.',consent:false}));
});
test('moderation requires simulated admin and review; edit requeues; deleted never resurrects',()=>{
 const s=initial(),p=s.posts.find(p=>p.status==='pending');assert.throws(()=>mutate(s,'moderate',{id:p.id,status:'published',reviewed:true}));s.admin=true;
 assert.throws(()=>mutate(s,'moderate',{id:p.id,status:'published'}));mutate(s,'moderate',{id:p.id,status:'published',reviewed:true});assert.ok(published(p));
 mutate(s,'edit',{id:p.id,body:'수정 후에는 다시 검수를 받아야 하는 후기입니다.',consent:true});assert.equal(p.status,'pending');
 mutate(s,'delete',{id:p.id});assert.equal(p.visibility,'private');assert.throws(()=>mutate(s,'moderate',{id:p.id,status:'published',reviewed:true}));
});
test('image cannot publish before processing AND privacy review; text approval separate',()=>{
 const s=initial(),p=s.posts[0];p.images=[{id:'x',status:'pending',processed:false,clear:false}];assert.equal(photos(s,p).length,0);s.admin=true;
 assert.throws(()=>mutate(s,'photo',{id:p.id,image:'x',approve:true,clear:true}));p.images[0].processed=true;
 assert.throws(()=>mutate(s,'photo',{id:p.id,image:'x',approve:true,clear:false}));mutate(s,'photo',{id:p.id,image:'x',approve:true,clear:true});
 s.admin=false;assert.equal(photos(s,p).length,1);p.status='hidden';assert.equal(photos(s,p).length,0);
});
test('one simulated reaction per actor; comment pending and own management',()=>{
 const s=initial(),p=s.posts[0];mutate(s,'react',{id:p.id});assert.equal(p.reactions.length,1);mutate(s,'react',{id:p.id});assert.equal(p.reactions.length,0);
 mutate(s,'comment',{id:p.id,body:'검수 후 공개되는 댓글입니다.',consent:true});const c=s.comments.at(-1);assert.equal(c.status,'pending');
 s.actor='other';assert.throws(()=>mutate(s,'commentEdit',{comment:c.id,body:'다른 작성자 변경'}));
});
test('news admin only; merge no cycles and no combined votes',()=>{
 const s=initial();assert.throws(()=>mutate(s,'create',{category:'news',body:'일반 이용자는 새소식을 게시할 수 없습니다.',nickname:'익명',consent:true}));
 s.admin=true;mutate(s,'merge',{id:'sample-6',target:'sample-5'});assert.equal(s.posts.find(p=>p.id==='sample-6').merged,'sample-5');
 assert.throws(()=>mutate(s,'merge',{id:'sample-5',target:'sample-6'}));assert.throws(()=>mutate(s,'react',{id:'sample-6',vote:true}));
});
test('question state and report resolution require admin',()=>{
 const s=initial();mutate(s,'report',{id:'sample-1',reason:'개인정보 검토가 필요합니다.'});const r=s.reports[0];assert.throws(()=>mutate(s,'resolve',{report:r.id}));s.admin=true;
 mutate(s,'resolve',{report:r.id});assert.equal(r.status,'resolved');mutate(s,'answer',{id:'sample-4',questionState:'answered',answer:'가상 답변입니다.'});assert.equal(s.posts.find(p=>p.id==='sample-4').questionState,'answered');
});
test('server envelope rejects spoofed identities and unsupported action',()=>{
 const v={action:'create_post',requestId:'00000000-0000-4000-8000-000000000001',payload:{title:'test'}};assert.equal(validateEnvelope(v),v);
 for(const key of ['actor_id','author_id','is_admin'])assert.throws(()=>validateEnvelope({...v,payload:{[key]:'spoof'}}));
 assert.throws(()=>validateEnvelope({...v,action:'grant_admin'}));assert.throws(()=>validateEnvelope({...v,requestId:'bad'}));
});
test('file signatures reject disguised HTML; type hints alone insufficient',()=>{
 assert.equal(inspectMagic(new TextEncoder().encode('<html>bad</html>')),null);
 assert.equal(inspectMagic(Uint8Array.from([137,80,78,71,13,10,26,10])),'image/png');
 assert.equal(inspectMagic(Uint8Array.from([255,216,255])),'image/jpeg');assert.equal(inspectMagic(new TextEncoder().encode('RIFF0000WEBP')),'image/webp');
});
test('stream body limits work even without content length',async()=>{
 const make=()=>new Request('https://example.invalid',{method:'POST',body:'123456789',duplex:'half'});
 await assert.rejects(()=>limitedBody(make(),5),/too_large/);assert.equal((await limitedBody(make(),9)).length,9);
});
