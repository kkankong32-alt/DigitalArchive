const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const core=require('../assets/archive-core.js'),analytics=require('../assets/analytics.js');
const data=require('../data/content.json'),site=require('../data/site.json');
let checks=0;function check(name,fn){fn();checks++;console.log('PASS '+name);}
check('25 public works, stable distinct IDs',()=>{assert.equal(core.publicItems(data).length,25);assert.equal(new Set(data.map(t=>t.id)).size,25);});
check('Robot repair: classroom search, quiz and preview',()=>{
 const [robot]=core.select(data,{query:'AI 윤리 수리소',grade:6,subject:'창의적 체험활동'},site);
 assert.equal(robot.gameUrl,'https://kkankong32-alt.github.io/suspicious-ai-robot-repair/');
 assert.equal(robot.resources[0].url,'https://kkankong32-alt.github.io/robot-repair-entry-quiz/');
 assert.equal(robot.videos[0].videoId,'K20Vh3d1dj4');
});
check('Search: grade-semester, whitespace, alias, resource tag',()=>{
 assert.deepEqual(core.select(data,{query:'4-2 분수'},site).map(t=>t.id),['math-fraction-cafe']);
 assert.deepEqual(core.select(data,{query:'각 잡아라'},site).map(t=>t.id),['math-angle']);
 assert.equal(core.select(data,{query:'교사용 자료'},site).length,25);
 const posts=data.map(w=>w.resources.find(r=>r.type==='teacher-page'));
 assert.equal(new Set(posts.map(p=>p.url)).size,24);
 assert.equal(posts.filter(p=>p.files?.length).length,23);
 assert.deepEqual(data.filter(w=>!w.resources.some(r=>r.files?.length)).map(w=>w.id),['sci-body','math-fractioncraft']);
 assert.ok(posts.every(p=>p.loginRequired && !p.url.includes('?')));
 for (const [id,post] of [['etc-robot-repair','37627567'],['sci-100ttf','37625759']]) {
  const work=data.find(t=>t.id===id);
  assert.equal(work.resources.find(r=>r.type==='teacher-page').url,'https://indischool.com/boards/together/'+post);
 }
 assert.ok(core.select(data,{query:'창작 게임'},site).length>0);
 assert.equal(core.select(data,{query:'존재하지않는검색어'},site).length,0);
});
check('Future subject, collection, media kind; no curriculum required',()=>{
 const art={...structuredClone(data[0]),id:'test-ai-film',collection:'future-film',kind:'AI 영상',title:'실험용 창작 기록',subjects:[],grades:[],semester:null,units:[],curriculum:null,curriculumLabel:null,tags:['창작'],aliases:[],description:'테스트용 데이터'};
 const language={...structuredClone(art),id:'test-language',collection:'classroom',subjects:['국어','음악'],kind:'교사용 도구'};
 const fixture=[...data,art,language];
 assert.equal(core.select(fixture,{query:'AI 영상'},site)[0].id,'test-ai-film');
 assert.equal(core.select(fixture,{subject:'국어'},site)[0].id,'test-language');
 assert.ok(core.facets(fixture,site).collection.some(f=>f.value==='future-film'));
 assert.equal(core.facets(fixture,site).subject.find(f=>f.value==='음악').count,1);
 assert.equal(core.select(fixture,{collection:'future-film'},site).length,1);
});
check('private/unlisted/draft and archived items excluded everywhere',()=>{
 const hidden=['private','unlisted','draft'].map((visibility,i)=>({...data[0],id:'hidden-'+i,visibility}));
 hidden.push({...data[0],id:'archived',status:'archived'});
 assert.equal(core.publicItems([...data,...hidden]).length,25);
 assert.equal(core.select(hidden,{query:''},site).length,0);
 assert.equal(core.facets(hidden,site).collection.length,0);
 assert.equal(core.related(data[0],hidden).length,0);
});
check('Profile features Earth, Digital Demon Hunters and Body, keeping Triangle in the catalog',()=>{
 const html=fs.readFileSync('about/index.html','utf8');
 const projects=html.split('<h2>대표 프로젝트</h2>')[1].split('</section>')[0];
 const ids=[...projects.matchAll(/href="\.\.\/works\/([a-z-]+)\/"/g)].map(match=>match[1]);
 assert.deepEqual(ids,['sci-earthmotion','etc-demonhunter','sci-body']);
 for(const id of ids)assert.ok(projects.includes(data.find(w=>w.id===id).thumbnail.variants[0].src));
 assert.ok(core.publicItems(data).some(w=>w.id==='math-triangle-art'));
});
check('Whale award is creator-confirmed and shown on both public static pages',()=>{
 const body=data.find(t=>t.id==='sci-body');
 const label='네이버웨일 바이브코딩 공모전 특별상';
 const award=body.awards.find(a=>a.label===label);
 assert.equal(award.verification,'creator-confirmed');
 for(const path of ['about/index.html','works/sci-body/index.html']){
  assert.ok(fs.readFileSync(path,'utf8').includes(label),path);
 }
});
check('Official sources and NEW dates remain separately verified',()=>{
 assert.equal(core.verifiedAwards(data.find(t=>t.id==='sci-body')).length,0);
 assert.equal(core.verifiedAwards(data.find(t=>t.id==='sci-earthmotion')).length,1);
 assert.deepEqual(core.updates(data,new Date('2026-12-15')).map(t=>t.item.id),['sci-100ttf']);assert.ok(data.filter(t=>t.id!=='sci-100ttf').every(t=>!core.isNew(t)));
 assert.equal(core.updates([{...data[0],createdAt:'2099-01-01'}],new Date('2026-12-12')).length,0);
});
check('Analytics allowlist rejects raw search, URLs and personal fields; one send per call',()=>{
 const sent=[],observed=[];const a=analytics.create({ids:['math-angle'],resources:['quiz'],videoIds:['outZHPRVB04'],filterValues:['수학'],send:(...v)=>sent.push(v),onEvent:e=>observed.push(e)});
 a.emit('program_open',{content_id:'math-angle',placement:'detail',student_name:'SYNTHETIC_SECRET',url:'https://example.com/?secret=test'});
 a.emit('search_use',{result_count:1,search_term:'SYNTHETIC_SECRET'});
 a.emit('filter_change',{filter_type:'subject',filter_value:'수학',result_count:12});
 assert.equal(sent.length,3);assert.equal(observed.length,3);assert.ok(!JSON.stringify(sent).includes('SECRET'));
 assert.deepEqual(sent[0],['program_open',{content_id:'math-angle',placement:'detail'}]);
 assert.equal(a.emit('unknown_event',{}),false);assert.equal(sent.length,3);
 const local=analytics.create({ids:[],resources:[],videoIds:[],filterValues:[],local:true,send:()=>{throw Error('Local should not transmit');},onEvent:e=>observed.push(e)});
 local.emit('search_use',{result_count:0});assert.equal(observed.at(-1).mode,'local-only');
});
check('GA bootstrap uses same ID once, suppresses local hits, removes sensitive query',()=>{
 const source=fs.readFileSync(require.resolve('../assets/analytics-init.js'),'utf8');
 function run(href){const win={};const ctx={window:win,location:new URL(href),history:{state:null,replaceState:(a,b,path)=>{ctx.path=path;}},document:{referrer:'https://example.com/path?private=example'},URL,Date};
  Object.defineProperty(ctx,'gtag',{get:()=>win.gtag});vm.runInNewContext(source,ctx);return {ctx,calls:win.dataLayer.map(a=>Array.from(a))};}
 const local=run('http://127.0.0.1:8765/?student=SYNTHETIC_SECRET#work=math-angle');
 assert.equal(local.ctx.window['ga-disable-G-DC7N6KQBG0'],true);assert.equal(local.calls.filter(c=>c[0]==='event').length,0);
 const prod=run('https://kkankong32-alt.github.io/DigitalArchive/?utm_source=instagram&student=SYNTHETIC_SECRET');
 assert.equal(prod.calls.filter(c=>c[0]==='config').length,1);assert.equal(prod.calls.filter(c=>c[0]==='event'&&c[1]==='page_view').length,1);
 assert.equal(prod.calls.find(c=>c[0]==='config')[1],'G-DC7N6KQBG0');assert.ok(!JSON.stringify(prod.calls).includes('SECRET'));
 assert.equal(prod.ctx.path,'/DigitalArchive/');
});
console.log(JSON.stringify({result:'PASS',checks}));
