'use strict';
const $=s=>document.querySelector(s);
const escapeHTML=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const core=ArchiveCore, publicWorks=core.publicItems(CONTENTS);
const facets=core.facets(CONTENTS,SITE), state={collection:'',subject:'',kind:'',grade:'',query:''};
const allVideos=VIDEOS.flatMap(g=>g.videos);
const videoId=url=>(url.match(/(?:v=|\/)([0-9A-Za-z_-]{11})/)||[])[1];
const localPreview=['localhost','127.0.0.1','[::1]',''].includes(location.hostname);
let eventCount=0;
const eventHistory=[];
const analytics=ArchiveAnalytics.create({ids:publicWorks.map(t=>t.id),resources:publicWorks.flatMap(t=>t.resources.map(r=>r.id)),
  videoIds:[...allVideos.map(v=>videoId(v.url)),...publicWorks.flatMap(t=>t.videos.map(v=>v.videoId))],filterValues:['',...Object.values(facets).flat().map(f=>f.value),...VIDEOS.map(g=>g.id)],local:localPreview,
  send:(name,params)=>window.gtag?.('event',name,{...params,send_to:SITE.gaId}),
  onEvent:event=>{if(!localPreview)return;eventCount++;eventHistory.push(event);if(eventHistory.length>30)eventHistory.shift();
    $('#analytics-debug').hidden=false;$('#analytics-total').textContent=`${eventCount}개 이벤트 · 외부 전송 없음`;
    $('#analytics-events').textContent=JSON.stringify(eventHistory,null,2);}});
const coverSource=t=>t.thumbnail.variants.map(v=>`${v.src} ${v.width}w`).join(', ');
function displayAwards(t){return [...core.verifiedAwards(t),...t.awards.filter(a=>a.verification==='creator-confirmed')];}
function card(t,placement='library') {
  const d=t.thumbnail.variants.at(-1), awards=displayAwards(t);
  return `<button class="card" data-tool="${t.id}" data-placement="${placement}" aria-label="${escapeHTML(t.title)} 상세 보기"><div class="cover"><picture><source type="image/webp" srcset="${coverSource(t)}" sizes="(max-width:640px) 92vw, (max-width:1100px) 44vw, 29vw"><img src="${escapeHTML(t.thumbnail.original)}" alt="${escapeHTML(t.title)}" width="${d.width}" height="${d.height}" loading="lazy" decoding="async"></picture>${core.isNew(t)?'<span class="new">NEW</span>':''}<span class="play" aria-hidden="true">▶</span></div><div class="card-info"><span class="kind">${escapeHTML(t.kind)}</span><h3>${escapeHTML(t.title)}</h3><p>${escapeHTML(t.curriculumLabel||t.subtitle||core.collectionName(t,SITE))}</p>${awards.map(a=>`<span class="award">✦ ${escapeHTML(a.label)}</span>`).join('')}<span class="card-action">체험·자료 보기 <span aria-hidden="true">→</span></span></div></button>`;
}
function renderFilters() {
  const buttons=(key,label)=>`<button class="filter" data-filter-type="${key}" data-filter-value="" aria-pressed="true">${label} <span>${publicWorks.length}</span></button>`+
    facets[key].map(f=>`<button class="filter" data-filter-type="${key}" data-filter-value="${escapeHTML(f.value)}" aria-pressed="false">${escapeHTML(f.label)} <span>${f.count}</span></button>`).join('');
  $('#collection-filters').innerHTML=buttons('collection','전체 컬렉션');
  $('#subject-filters').innerHTML=buttons('subject','모든 교과');
  $('#kind-filter').innerHTML='<option value="">모든 유형</option>'+facets.kind.map(f=>`<option value="${escapeHTML(f.value)}">${escapeHTML(f.label)} (${f.count})</option>`).join('');
}
function renderTools() {
  const items=core.select(CONTENTS,state,SITE),groups=new Map();
  items.forEach(t=>{const key=t.collection+'|'+(t.subjects[0]||'');if(!groups.has(key))groups.set(key,[]);groups.get(key).push(t);});
  $('#toolkits').innerHTML=[...groups.values()].map((list,i)=>`<section class="section"><div class="section-heading"><span class="number">${String(i+1).padStart(2,'0')}</span><h2>${escapeHTML(list[0].subjects[0]||core.collectionName(list[0],SITE))}</h2><p>${escapeHTML(core.collectionName(list[0],SITE))}</p><span class="count">${list.length}개 작품</span></div><div class="grid">${list.map(t=>card(t)).join('')}</div></section>`).join('');
  $('#empty').hidden=items.length!==0;$('#library-count').textContent=`${items.length}개 작품 / 전체 ${publicWorks.length}개`;
  $('#filter-context').textContent=[state.collection?SITE.collections[state.collection]?.title||state.collection:'모든 컬렉션',state.subject||'모든 교과',state.kind||'모든 유형',state.grade?`${state.grade}학년`:'모든 학년'].join(' · ');
  return items.length;
}
function setFilter(type,value) {
  state[type]=value;
  document.querySelectorAll(`[data-filter-type="${type}"]`).forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.filterValue===value)));
  analytics.emit('filter_change',{filter_type:type,filter_value:value,result_count:renderTools()});
}
const resourceLabels={quiz:'웹 퀴즈','web-worksheet':'웹 학습지','teacher-page':'자료 안내',download:'파일 다운로드'};
function resourceLink(r,toolId) {
  const action=r.type==='quiz'?'quiz_open':r.type==='web-worksheet'?'worksheet_open':'resource_open';
  const details=[r.format,r.version,r.fileSize,r.loginRequired?'로그인 필요':'',r.license||(['teacher-page','download'].includes(r.type)?'이용 범위는 원문 확인':'')].filter(Boolean);
  let source='';try{if(r.source)source=new URL(r.source).hostname;}catch{}
  return `<a class="resource-link" href="${escapeHTML(r.url)}" target="_blank" rel="noopener noreferrer" data-action="${action}" data-content-id="${toolId}" data-resource-id="${r.id}" data-resource-type="${r.type}"><span class="resource-type">${resourceLabels[r.type]}</span><span class="resource-title">${escapeHTML(r.title)} ↗</span>${details.length?`<small>${escapeHTML(details.join(' · '))}</small>`:''}${source?`<small>출처: ${escapeHTML(source)}</small>`:''}</a>`;
}
function renderTeacherLibrary() {
  const list=publicWorks.flatMap(t=>t.resources.filter(r=>['teacher-page','download'].includes(r.type)).map(r=>({t,r})));
  const q=$('#resource-search')?.value||'',subject=$('#resource-subject')?.value||'',grade=$('#resource-grade')?.value||'',unit=$('#resource-unit')?.value||'',format=$('#resource-format')?.value||'';
  const selected=list.filter(({t,r})=>(!q||core.normalize(t.title+' '+r.title+' '+t.curriculumLabel).includes(core.normalize(q)))&&(!subject||t.subjects.includes(subject))&&(!grade||t.grades.includes(Number(grade)))&&(!unit||t.units.some(u=>u.name===unit))&&(!format||(format==='teacher-page'?r.type===format:r.type==='download'&&r.format===format)));
  $('#teacher-count').textContent=`${selected.length}개 / 전체 ${list.length}개 자료 연결`;
  $('#teacher-grid').innerHTML=selected.length?selected.map(({t,r})=>`<article class="teacher-card"><h3>${escapeHTML(t.title)}</h3><p>${escapeHTML(t.curriculumLabel||t.kind)}</p>${resourceLink(r,t.id)}<dl class="resource-meta"><dt>형식</dt><dd>${escapeHTML(r.format||(r.type==='teacher-page'?'외부 안내 페이지':'미확인'))}</dd><dt>크기 · 버전</dt><dd>${escapeHTML([r.fileSize||'파일 미연결',r.version||'버전 미확인'].join(' · '))}</dd><dt>검증일</dt><dd>${escapeHTML(r.verifiedAt||'확인일 미기록')}</dd><dt>접근</dt><dd>${r.loginRequired?'외부 사이트 로그인 필요':'별도 로그인 안내 없음 · 원문 확인'}</dd></dl><button class="text-button" data-tool="${t.id}" data-placement="library">관련 프로그램과 웹 활동 →</button></article>`).join(''):'<p class="empty">조건에 맞는 자료가 없습니다. PPT·PDF·활동지 파일은 확인된 자료가 연결되면 표시합니다.</p>';
}
function videoCard(v,placement='video-library',className='video') {
  const id=videoId(v.url);
  return `<a class="${className}" href="${escapeHTML(v.url)}" target="_blank" rel="noopener noreferrer" data-action="video_open" data-video-id="${id}" data-placement="${placement}"><div class="cover"><img src="https://img.youtube.com/vi/${id}/hqdefault.jpg" width="480" height="360" alt="" loading="lazy" decoding="async"></div><h3>${escapeHTML(v.title)}</h3></a>`;
}
function renderVideos() {
  $('#videos').innerHTML=VIDEOS.map(g=>`<section class="section" data-video-group="${g.id}"><div class="section-heading"><h2>${escapeHTML(g.title.replace(/^[^\p{L}\p{N}]+/u,''))}</h2><span class="count">${g.videos.length} VOD</span></div><div class="video-grid" id="${g.id}">${g.videos.map(v=>videoCard(v)).join('')}</div><button class="more" data-grid="${g.id}" aria-expanded="true" aria-controls="${g.id}">목록 접기 ↑</button></section>`).join('');
  $('#video-group').innerHTML='<option value="">전체 주제</option>'+VIDEOS.map(g=>`<option value="${g.id}">${escapeHTML(g.title)} (${g.videos.length})</option>`).join('');
  $('#recommended-videos').innerHTML=SITE.recommendedVideoIds.map(id=>allVideos.find(v=>videoId(v.url)===id)).filter(Boolean).map(v=>videoCard(v,'recommended','recommend-video')).join('');
  $('#video-result-count').textContent=`${allVideos.length}개 영상`;
}
function filterVideos() {
  const q=core.normalize($('#video-search').value),group=$('#video-group').value;let total=0;
  document.querySelectorAll('[data-video-group]').forEach(section=>{
    let count=0;section.querySelectorAll('.video').forEach(v=>{v.hidden=!!q&&!core.normalize(v.textContent).includes(q);if(!v.hidden)count++;});
    section.hidden=!!group&&group!==section.dataset.videoGroup||!count;
    if(!section.hidden)total+=count;
    section.querySelector('.more').hidden=!!q;
    const grid=section.querySelector('.video-grid'),more=section.querySelector('.more');
    if(q)grid.classList.remove('collapsed');
    more.setAttribute('aria-expanded',String(!grid.classList.contains('collapsed')));
    more.textContent=grid.classList.contains('collapsed')?`전체 ${grid.children.length}개 영상 보기 ↓`:'목록 접기 ↑';
  });
  $('#video-result-count').textContent=total?`${total}개 영상`:'검색 결과가 없습니다. 다른 제목으로 찾아보세요.';
  return total;
}
const dialog=$('#detail');
let previousFocus,currentToolId=null,closingForRoute=false;
function toolIdFromUrl(){const id=new URLSearchParams(location.hash.slice(1)).get('work');return publicWorks.some(t=>t.id===id)?id:null;}
function shareUrl(id){return new URL(`works/${id}/`,new URL('.',location.href)).href;}
function optionalContext(t) {
  const groups=[['제작 의도',t.intent?[t.intent]:[]],['탐구·활용 목표',t.learningGoals],['주요 기능',t.features],['활용 순서',t.usageGuide]];
  const facts=[t.audience.length?['대상',t.audience.join(' · ')]:null,t.devices.length?['지원 기기',t.devices.join(' · ')]:null,
    t.players?['인원',t.players.min===t.players.max?`${t.players.min}인`:`${t.players.min}~${t.players.max}인`]:null,
    t.recommendedTime?['권장 시간',t.recommendedTime]:null,t.expectedOutcome?['활동 결과',t.expectedOutcome]:null].filter(Boolean);
  return groups.filter(([,v])=>v.length).map(([title,values])=>`<section><h3>${title}</h3><ul>${values.map(v=>`<li>${escapeHTML(v)}</li>`).join('')}</ul></section>`).join('')+
    (facts.length?`<dl class="usage-facts">${facts.map(([k,v])=>`<div><dt>${k}</dt><dd>${escapeHTML(v)}</dd></div>`).join('')}</dl>`:'');
}
function openTool(id,{syncUrl=true,placement='library'}={}) {
  const t=publicWorks.find(t=>t.id===id);if(!t)return;
  const wasOpen=dialog.open,changed=!wasOpen||currentToolId!==id;
  if(!dialog.open)previousFocus=document.activeElement===document.body?document.querySelector(`#toolkits [data-tool="${id}"]`):document.activeElement;
  currentToolId=id;
  $('#detail-image-source').srcset=coverSource(t);$('#detail-image').src=t.thumbnail.original;$('#detail-image').alt=t.title;
  $('#detail-title').textContent=t.title;$('#detail-subject').textContent=t.curriculumLabel||core.collectionName(t,SITE);$('#detail-desc').textContent=t.description;
  const awards=displayAwards(t);$('#detail-award').hidden=!awards.length;$('#detail-award').textContent=awards.map(a=>'✦ '+a.label).join(' · ');
  $('#detail-context').innerHTML=optionalContext(t);
  $('#detail-actions').innerHTML=`<a class="btn primary" href="${escapeHTML(t.gameUrl)}" target="_blank" rel="noopener noreferrer" data-action="program_open" data-content-id="${id}" data-placement="detail">▶ ${escapeHTML(t.actionLabel)}</a>`;
  const activities=t.resources.filter(r=>['quiz','web-worksheet'].includes(r.type));$('#detail-activities').hidden=!activities.length;
  $('#activity-links').innerHTML=activities.map(r=>resourceLink(r,id)).join('');
  const teacher=t.resources.filter(r=>['teacher-page','download'].includes(r.type));$('#teacher-links').innerHTML=teacher.map(r=>resourceLink(r,id)).join('');
  $('#teacher-empty').hidden=teacher.some(r=>r.type==='download');$('#teacher-empty').textContent=teacher.length?'아래 안내 페이지에서 자료를 확인해 주세요. 직접 다운로드 파일은 아직 연결되지 않았습니다.':'연결된 PPT·PDF·활동지 파일이 없습니다.';
  $('#detail-video-section').hidden=!t.videos.length;
  $('#detail-videos').innerHTML=t.videos.map(v=>`<a class="resource-link" href="${escapeHTML(v.url)}" target="_blank" rel="noopener noreferrer" data-action="video_open" data-content-id="${id}" data-video-id="${v.videoId}" data-placement="detail"><span class="resource-type">${escapeHTML(v.purpose)}</span><span>${escapeHTML(v.title)} ↗</span></a>`).join('');
  const credits=[t.creator?`<p>제작: ${escapeHTML(t.creator)}</p>`:'',...t.contributors.map(c=>`<p>${escapeHTML(c.name)} · ${escapeHTML(c.role)}</p>`),t.ownership?`<p>${escapeHTML(t.ownership)}</p>`:'',...awards.filter(a=>a.source).map(a=>`<a class="resource-link" href="${escapeHTML(a.source)}" target="_blank" rel="noopener noreferrer">${escapeHTML(a.label)} · 공식 결과 ↗</a>`)].join('');
  $('#detail-credits').hidden=!credits;$('#detail-credits').innerHTML=credits?'<h3>제작·수상 정보</h3>'+credits:'';
  const related=core.related(t,CONTENTS);$('#detail-related').hidden=!related.length;
  $('#related-links').innerHTML=related.map(p=>`<button class="resource-link" data-tool="${p.id}" data-placement="related"><span class="resource-type">${escapeHTML(p.kind)}</span>${escapeHTML(p.title)} →</button>`).join('');
  $('#share-status').textContent='';$('#share-fallback').hidden=true;$('#share-url').value=shareUrl(id);$('#native-share').hidden=typeof navigator.share!=='function';
  if(!dialog.open)dialog.showModal();document.body.style.overflow='hidden';dialog.scrollTop=0;
  if(syncUrl&&toolIdFromUrl()!==id){
    if(wasOpen)history.replaceState(history.state,'',`#work=${id}`);
    else history.pushState({archiveModal:true},'',`#work=${id}`);
  }
  if(wasOpen&&changed)$('.modal-close').focus({preventScroll:true});
  if(changed)analytics.emit('content_view',{content_id:id,placement});
  document.dispatchEvent(new CustomEvent('archive:content-open',{detail:{id}}));
}
function syncToolFromUrl(){const id=toolIdFromUrl();if(id){if(!dialog.open||currentToolId!==id)openTool(id,{syncUrl:false});}else if(dialog.open){closingForRoute=true;dialog.close();}}
dialog.addEventListener('close',()=>{document.body.style.overflow='';currentToolId=null;if(previousFocus?.isConnected)previousFocus.focus({preventScroll:true});else $('#search').focus({preventScroll:true});
  if(closingForRoute){closingForRoute=false;return;}if(toolIdFromUrl()){if(history.state?.archiveModal)history.back();else history.replaceState(null,'',location.pathname+'#library');}});
$('.modal-close').onclick=()=>dialog.close();
dialog.addEventListener('click',e=>{if(e.target!==dialog)return;const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();});
async function copyLink(platform) {
  const id=currentToolId;if(!id)return;
  try{await navigator.clipboard.writeText(shareUrl(id));if(id===currentToolId)$('#share-status').textContent=platform?`${platform==='instagram'?'Instagram':'Threads'}에 붙여 넣을 링크를 복사했습니다.`:'작품 링크를 복사했습니다.';}
  catch{if(id!==currentToolId)return;$('#share-status').textContent='아래 주소를 선택해 복사해 주세요.';$('#share-fallback').hidden=false;$('#share-url').focus();$('#share-url').select();}
}
$('#copy-link').onclick=()=>copyLink();
document.querySelectorAll('[data-copy-platform]').forEach(b=>b.onclick=()=>copyLink(b.dataset.copyPlatform));
$('#native-share').onclick=async()=>{const t=publicWorks.find(t=>t.id===currentToolId);if(!t)return;try{await navigator.share({title:t.title,url:shareUrl(t.id)});}catch(e){if(e.name!=='AbortError')copyLink();}};
window.addEventListener('popstate',syncToolFromUrl);window.addEventListener('hashchange',syncToolFromUrl);
document.addEventListener('click',e=>{
  const tool=e.target.closest('[data-tool]');if(tool)openTool(tool.dataset.tool,{placement:tool.dataset.placement||'library'});
  const filter=e.target.closest('[data-filter-type]');if(filter)setFilter(filter.dataset.filterType,filter.dataset.filterValue);
  const nav=e.target.closest('[data-nav]');if(nav){state.collection='';state.subject='';state.kind='';state.grade='';state.query='';$('#search').value='';if($('#grade-filter'))$('#grade-filter').value='';renderFilters();renderTools();}
  const more=e.target.closest('[data-grid]');if(more){const g=document.getElementById(more.dataset.grid),collapsed=g.classList.toggle('collapsed');more.setAttribute('aria-expanded',String(!collapsed));more.textContent=collapsed?`전체 ${g.children.length}개 영상 보기 ↓`:'목록 접기 ↑';if(collapsed)g.parentElement.scrollIntoView({block:'start'});}
  // Only this delegated handler sends link-click events; rerenders add no listeners.
  const action=e.target.closest('[data-action]');if(action)analytics.emit(action.dataset.action,{content_id:action.dataset.contentId,resource_id:action.dataset.resourceId,resource_type:action.dataset.resourceType,video_id:action.dataset.videoId,platform:action.dataset.platform,placement:action.dataset.placement});
});
let searchTimer,videoSearchTimer,lastSearch='',lastVideoSearch='';
$('#search').addEventListener('input',()=>{state.query=$('#search').value;const count=renderTools();clearTimeout(searchTimer);searchTimer=setTimeout(()=>{if(state.query.trim()&&state.query!==lastSearch){analytics.emit('search_use',{result_count:count});}lastSearch=state.query;},650);});
$('#kind-filter').addEventListener('change',e=>setFilter('kind',e.target.value));
$('#video-search').addEventListener('input',()=>{const count=filterVideos();clearTimeout(videoSearchTimer);videoSearchTimer=setTimeout(()=>{const q=$('#video-search').value;if(q.trim()&&q!==lastVideoSearch)analytics.emit('search_use',{result_count:count});lastVideoSearch=q;},650);});
$('#video-group').addEventListener('change',e=>analytics.emit('filter_change',{filter_type:'video-group',filter_value:e.target.value,result_count:filterVideos()}));
$('#featured-grid').innerHTML=SITE.featuredIds.map(id=>publicWorks.find(t=>t.id===id)).filter(Boolean).map(t=>card(t,'featured')).join('');
$('#featured').hidden=!$('#featured-grid').children.length;
const updates=core.updates(CONTENTS).slice(0,4);$('#updates').hidden=!updates.length;
$('#updates-grid').innerHTML=updates.map(({item,date})=>`<button class="resource-link" data-tool="${item.id}"><span>${escapeHTML(item.title)}</span><small>${date}</small></button>`).join('');
$('#creator-name').textContent=SITE.creator.name;$('#creator-description').textContent=SITE.creator.description;
$('#creator-links').innerHTML=SITE.creator.links.map(l=>`<a class="btn" href="${escapeHTML(l.url)}" target="_blank" rel="noopener noreferrer" data-action="social_open" data-platform="${l.platform}" data-placement="profile">${escapeHTML(l.label)} ↗</a>`).join('');
$('#content-total').innerHTML=publicWorks.length+'<span>개</span>';$('#video-total').textContent=allVideos.length+'편';
renderFilters();renderTools();renderTeacherLibrary();renderVideos();syncToolFromUrl();
