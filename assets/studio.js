(function(){
'use strict'
const site=SITE,works=ArchiveCore.publicItems(CONTENTS)
const playlists=Array.from(document.querySelector('#playlist-frames').content.querySelectorAll('iframe'),frame=>{
 const id=new URL(frame.src).searchParams.get('list')
 return 'https://www.youtube.com/playlist?list='+encodeURIComponent(id)
})
const allVideos=VIDEOS.flatMap(g=>g.videos);
const videoId=url=>(url.match(/(?:v=|\/)([0-9A-Za-z_-]{11})/)||[])[1];
const localPreview=['localhost','127.0.0.1','[::1]',''].includes(location.hostname);
const facets=ArchiveCore.facets(works,site)
const analytics=ArchiveAnalytics.create({ids:works.map(t=>t.id),resources:works.flatMap(t=>t.resources.map(r=>r.id)),
  videoIds:[...allVideos.map(v=>videoId(v.url)),...works.flatMap(t=>t.videos.map(v=>v.videoId))],filterValues:['',...Object.values(facets).flat().map(f=>f.value),...VIDEOS.map(g=>g.id)],local:localPreview,
  send:(name,params)=>window.gtag?.('event',name,{...params,send_to:SITE.gaId}),
})
function trackOpen(link){
 const url=link.getAttribute('href')
 if(!url||url.startsWith('#'))return
 const platform=link.dataset.platform||site.creator.links.find(l=>l.url===url)?.platform
 if(platform)return analytics.emit('social_open',{platform,placement:'profile'})
 if(page==='video'&&allVideos.some(v=>v.url===url))return analytics.emit('video_open',{video_id:videoId(url),placement:'video-library'})
 for(const w of works){
  const content_id=w.id
  if(w.gameUrl===url)return analytics.emit('program_open',{content_id,placement:page==='home'?'featured':'detail'})
  const resource=w.resources.find(r=>r.url===url&&(!link.dataset.resourceId||link.dataset.resourceId===r.id))
  if(resource){
   const info={content_id,resource_id:resource.id,resource_type:resource.type}
   if(resource.type==='quiz'||resource.type==='web-worksheet')analytics.emit(resource.type==='quiz'?'quiz_open':'worksheet_open',info)
   return analytics.emit('resource_open',info)
  }
  const video=w.videos.find(v=>v.url===url)
  if(video)return analytics.emit('video_open',{content_id,video_id:video.videoId,placement:'detail'})
 }
}
let searchTimer,resultCount=0,lastSearch=''
function trackSearch(){
 clearTimeout(searchTimer)
 if(!state.q.trim()){lastSearch='';return}
 const key=page+'|'+state.q.trim()
 searchTimer=setTimeout(()=>{
  if(key!==lastSearch){analytics.emit('search_use',{result_count:resultCount});lastSearch=key}
 },600)
}
const $=s=>document.querySelector(s), esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const core=ArchiveCore,by=id=>works.find(t=>t.id===id),future=by('sci-100ttf'),robot=by('etc-robot-repair'),earth=by('sci-earthmotion'),bird=by('math-triangle-art'),exit=by('math-square-exit')
const bodyView=by('sci-body'),hunters=by('etc-demonhunter')
// Illustration indices match the four quadrants of works.webp, independent of the home lineup.
const illustrated=[robot,earth,bird,exit],exhibits=[future,...illustrated]
const slides=[future,robot,earth,hunters,exit,bodyView],subjects=['수학','과학','사회','창의적 체험활동']
const route=(t=future)=>'#work/'+t.id, prep=(t=future)=>'#prepare/'+t.id,share=t=>site.publicBaseUrl+'works/'+t.id+'/',feed=new URL('community/',location.href).href,profile='https://www.teacherville.co.kr/ssam/teacher/view.edu?teacherSeq=89'
const icons={search:'M20 20l-4.8-4.8 M17 10a7 7 0 1 1-14 0a7 7 0 1 1 14 0',arrow:'M3 12h17m-7-7 7 7-7 7',out:'M5 19 19 5M6 5h13v13',left:'M15 5l-7 7 7 7',right:'M9 5l7 7-7 7',close:'M5 5l14 14M19 5 5 19',menu:'M3 5h18M3 12h18M3 19h18',play:'M6 3.8v16.4L20 12Z',book:'M12 6q-4-3-10-2v15q6-1 10 2 4-3 10-2V4q-6-1-10 2v15',grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',home:'M3 10 12 3l9 7v11h-7v-7h-4v7H3Z',video:'M2 5h20v14H2zM10 9v6l5-3z',chat:'M3 4h18v13H9l-6 4zM7 9h10M7 13h6',user:'M4 21a8 7 0 0 1 16 0M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0',qr:'M3 3h6v6H3zM15 3h6v6h-6zM3 15h6v6H3zM15 15h2v2h-2zm6 0v6h-6',copy:'M8 8h12v13H8zM4 16V3h12',expand:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',file:'M5 2h10l4 4v16H5zM9 11h6M9 15h6',check:'M4 12l5 5 11-11',star:'M12 2l2.6 7 7.4 3-7.4 2.7L12 22l-2.8-7.3L2 12l7.2-3z',folder:'M2 5h7l2 3h11l-2 12H2Z'}
function ic(k,s=19){return `<svg aria-hidden="true" width="${s}" height="${s}" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" fill="${k==='play'?'currentColor':'none'}" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[k]}"/></svg>`}
const arrow=ic('arrow'),out=ic('out',16),pad=n=>('0'+n).slice(-2),external=(url,label,cls='')=>`<a class="${cls}" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${label}</a>`
const logo=`<a href="#home" class="logo" aria-label="쓰로인훈쌤 홈"><img src="assets/studio/throin-logo.png" width="46" height="46" alt="">쓰로인훈쌤</a>`
const menu=[['home','홈','home'],['library','작품 전시관','grid'],['materials','수업 자료실','folder'],['video','영상','video'],['community','함께 만드는 교실','chat'],['about','소개·강의·협업','user']]
const search=(q='',hint='작품명, 교과, 단원으로 검색')=>`<form class="search" role="search">${ic('search',23)}<input aria-label="작품 검색" name="q" value="${esc(q)}" type="search" placeholder="${hint}" autocomplete="off"><button aria-label="검색하기">${arrow}</button></form>`
const obj=i=>`<i class="obj o${i}" aria-hidden="true"></i>`
const short=t=>t===earth?'전지적 지구 시점':t===bird?'삼각형, 예술을 그리다':t.title
const meta=t=>[t.subjects[0]==='창의적 체험활동'?'창체':t.subjects[0],t.grades.length?(t.grades.length>1?t.grades[0]+'~'+t.grades.at(-1):t.grades[0])+'학년':'',t.semester?t.semester+'학기':''].filter(Boolean).join(' · ')
const art=(t,hero=false)=>illustrated.includes(t)?`<span role="img" aria-label="${esc(t.title)} 전시 일러스트" class="art p${illustrated.indexOf(t)}"></span>`:`<img class="art" src="${t===future?'assets/studio/future.webp':t.thumbnail.variants[hero?1:0].src}" alt="${esc(t.title)} 표지" loading="${hero||t===future?'eager':'lazy'}">`
const label=(str)=>`<span class="eyebrow">${str}</span>`
const more=(url,title)=>`<a class="more" href="${url}">${title} ${arrow}</a>`
const headline=(title,url,action)=>`<div class="sectionhead"><h2>${title}</h2>${more(url,action)}</div>`


const libraryKinds=[['quiz','입장 퀴즈','check'],['teacher-page','교사용 자료','file'],['web-worksheet','웹 학습지','book']]
const subjectLinks=subjects.map((subject,i)=>{
 const count=works.filter(w=>w.subjects.includes(subject)).length
 return `<a href="#library?subject=${encodeURIComponent(subject)}" aria-label="${subject} 작품 ${count}개">
 ${obj(i+2)}<span>${i===3?'창체':subject}<small>작품 ${count}개</small></span>${ic('right',16)}</a>`
}).join('')
function resourceLinks(){
 return libraryKinds.map(([id,name,icon])=>{
 const count=works.flatMap(t=>t.resources).filter(r=>r.type===id).length
 return `<a href="#materials?type=${id}" data-resource="${id}">${ic(icon,18)}<span>${name}</span><b>${count}</b></a>`
 }).join('')
}
const socialLinks=site.creator.links.map(l=>external(l.url,esc(l.platform==='youtube'?'YouTube':l.platform==='threads'?'Threads':'Instagram')+out)).join('')
function header(page){
 $('header').classList.remove('expanded')
 const current=page==='work'?'library':['prepare','board'].includes(page)?'materials':page
 const nav=menu.map(([id,title,key])=>`<a href="#${id}" ${current===id?'aria-current="page"':''}>${ic(key,21)}${title}</a>`).join('')
 $('header').innerHTML=`<div class="container head">${logo}<nav id="nav" aria-label="주 메뉴">
 ${nav}<section class="shortcuts"><h2>자료 바로 찾기</h2>${resourceLinks()}</section>
 <a class="studio-sign" href="#about" aria-label="김종훈 선생님 소개와 협업 안내">
 <img src="assets/studio/studio.webp" alt=""><span>교실의 질문을<br>작품으로<em>.</em></span>${ic('out',16)}</a>
 </nav><div class="quick"><a href="#library/search" aria-label="작품 검색">${ic('search',22)}<span>검색</span></a>
 <button aria-controls="nav" aria-label="메뉴 열기" aria-expanded="false" data-menu>${ic('menu',24)}</button></div></div>`
 $('footer').innerHTML=`<div class="container foot">${logo}<div><a href="#social">최근 소식</a>${socialLinks}<a href="community/policy.html">개인정보 안내</a></div><a href="#about">강의·협업 문의 ${arrow}</a></div>`
}
const prompts=new Map([
 [future,'오늘 심은 나무 한 그루가 100년 뒤 마을을 어떻게 바꿀까요?'],
 [robot,'친구의 시간표를 마음대로 바꾼 로봇, 무엇을 고쳐야 할까요?'],
 [earth,'우주에서 본 지구의 낮과 밤은 어떻게 다를까요?'],
 [hunters,'친구의 사진을 허락 없이 올리면 어떤 일이 생길까요?'],
 [bodyView,'달리기를 하면 왜 숨이 차고 심장이 빨리 뛸까요?'],
 [bird,'삼각형만으로 새의 날갯짓을 그릴 수 있을까요?'],
 [exit,'통로의 사각형에 숨은 이상한 점을 찾을 수 있나요?']
])
const featuredMeta=t=>t===hunters?'창체　·　디지털 윤리':t===robot?'창체　·　4~6학년　·　AI 윤리':t===earth?'과학　·　6학년 1학기　·　지구의 운동':t.subjects[0]+'　·　'+t.grades[0]+'학년 '+t.semester+'학기　·　'+t.units[0].number+'단원'
let slide=0
function feature(){
 const t=slides[slide]
 return `<div class="scene scene-${slide}" data-work="${t.id}">
 <a href="${route(t)}" class="scene-art" tabindex="-1" aria-label="${esc(t.title)} 자세히 보기">${art(t,true)}</a>
 <div class="scene-copy" aria-live="polite" aria-atomic="true">
 <div class="scene-label">${featuredMeta(t)}</div>
 <h2><a href="${route(t)}">${esc(short(t))}</a></h2><p>${prompts.get(t)}</p>
 <div class="actions">
 <a href="${prep(t)}" class="btn primary">${ic('book',18)} 수업 준비</a>
 <button class="btn scene-qr" data-qr="${t.id}">${ic('qr',18)} 학생 QR</button>
 ${external(t.gameUrl,ic('play',15)+' 작품 실행','scene-run')}</div>
 </div>
 <div class="controls">
 <a class="details-link" href="${route(t)}">작품 자세히 보기 ${arrow}</a>
 <div class="reel"><button data-step="-1" aria-label="이전 작품">${ic('left',20)}</button>
 <span class="position"><strong>${pad(slide+1)}</strong> / ${pad(slides.length)}</span>
 <button data-step="1" aria-label="다음 작품">${ic('right',20)}</button></div>
 </div></div>`
}
function teacherLink(r,label,cls='more'){
 return `<a class="${cls}" href="${esc(r.url)}" data-resource-id="${esc(r.id)}" target="_blank" rel="noopener noreferrer">${label} ${out}</a>`
}
const fileTypes=r=>[...new Set((r.files||[]).flatMap(file=>file.match(/PPTX?|PDF|ZIP/g)||[]))].join(' · ')
const card=t=>`<a href="${route(t)}" class="tile"><div class="picture">${art(t)}<b>${arrow}</b></div>
 <div class="tileinfo"><small>${meta(t)}</small><h3>${esc(short(t))}</h3>
 <div class="tiny">${t.resources.map(r=>({'teacher-page':fileTypes(r)||'활용 안내','quiz':'입장 퀴즈','web-worksheet':'학습지'})[r.type]).filter(Boolean).join(' · ')||esc(t.kind)}</div></div></a>`
const others=()=>slides.filter(t=>t!==slides[slide]).map(card).join('')
function home(){
 return `<div class="container deskhome">
 <div class="deskintro"><div>${label('딸깍 바이브교실')}<h1>오늘은 어떤 수업을 찾으세요?</h1></div>
 ${search('','작품명, 학년, 단원으로 검색')}</div>
 <div class="subjects">${subjectLinks}</div>
 <section id="cinema" aria-label="대표 작품" aria-roledescription="슬라이드">${feature()}</section>
 <section class="quick-materials" aria-label="자료 바로 찾기">${resourceLinks()}</section>
 <section class="discover">${headline('추천 작품','#library','전체 작품 보기')}<div id="also" class="tiles">${others()}</div></section>
 <section class="studio-note">
 <div>${label('김종훈 · 쓰로인훈쌤')}<h2>수업을 함께<br>만들어요<em>.</em></h2>
 <p>선생님이 교실에서 발견한 질문을 들려주세요. 수업 도구를 함께 만들고, 교사 연수와 공동 연구로 이어 갑니다.</p>
 <div class="actions">${more('#about','소개와 협업') }${more('#community','교실 활용 사례')}</div></div>
 <div class="press"><h3>작품과 소식</h3>
 ${awardWorks.map(t=>`<a href="${route(t)}"><span><small>${publicAwards(t).map(a=>esc(a.label)).join(" · ")}</small><b>${esc(short(t))}</b></span>${arrow}</a>`).join('')}
 ${external('https://www.yes24.com/product/goods/199976981','<span><small>공동 저서　·　길벗</small><b>교실이 달라진다! 선생님을 위한 제미나이 노트북</b></span>'+out)}</div>
 </section></div>`
}
function stepFilm(d){
 slide=(slide+Number(d)+slides.length)%slides.length
 $('#cinema').innerHTML=feature()
 $('#also').innerHTML=others()
 $('#cinema [data-step="'+d+'"]').focus({preventScroll:true})
}

const options=(list,val)=>list.map(([k,n])=>`<option value="${esc(k)}" ${val===String(k)?'selected':''}>${esc(n)}</option>`).join('')
let state={},limit=12,page='',params
const types=[libraryKinds[1],libraryKinds[0],libraryKinds[2]]
const titleBlock=(eyebrow,title)=>`<div class="titleblock">${label(eyebrow)}<h1>${title}</h1></div>`
const filter=(id,name,list)=>`<select data-filter="${id}" aria-label="${name}">${options([['',name],...list],state[id])}</select>`
function library(){
 const vid=page==='video',mat=page==='materials'
 state=Object.fromEntries(['q','grade','subject','type','group','semester'].map(k=>[k,params.get(k)||'']))
 return `<div class="container inner browse">${titleBlock(vid?'쓰로인훈쌤　 /　 YouTube':mat?'딸깍 바이브교실　 /　 수업 준비':`딸깍 바이브교실　 /　 ${works.length}개 작품`,vid?'영상 모음':mat?'수업 자료실':'작품 전시관')}
 ${vid?`<div class="playlist">${playlists.map((u,i)=>external(u,['딸깍 바이브교실','구글 AI 활용'][i]+' 재생목록 '+out,'btn')).join('')}</div><p>최신 영상은 위 재생목록에서, 주제별로 정리한 193편은 아래에서 찾아보세요.</p><details class="players"><summary>재생목록 바로 재생</summary><div>${$('#playlist-frames').innerHTML}</div></details>`:''}
 <div class="filters">${search(state.q,vid?'영상 제목 검색':mat?'작품, 자료명, 단원 검색':'작품명, 교과, 단원 검색')}${vid?filter('group','전체 주제',VIDEOS.map(g=>[g.id,g.title.replace(/^[^가-힣0-9A-Za-z]+/u,'')])):filter('grade','모든 학년',[4,5,6].map(n=>[n,n+'학년']))+filter('semester','전체 학기',[[1,'1학기'],[2,'2학기']])+filter('type','모든 자료',types)}<button data-clear>초기화</button></div>
 ${vid?'':`<div class="subjectsbar">${['',...subjects].map(s=>`<button data-sub="${s}" aria-pressed="${s===state.subject}">${s||'전체'}</button>`).join('')}</div>`}
 <p class="resultcount" role="status"></p><div id="results"></div><button class="btn load" data-load>더 보기</button></div>`
}
function renderResults(){
 let vid=page==='video',mat=page==='materials',list=[]
 const match=s=>state.q.trim().split(/\s+/).every(q=>core.normalize(s).includes(core.normalize(q)))
 if(vid)list=VIDEOS.filter(g=>!state.group||g.id===state.group).flatMap(g=>g.videos.filter(v=>match(v.title)).map(v=>({...v,group:g.title.replace(/^[^가-힣0-9A-Za-z]+/u,'')})))
 else {
  const data=[...new Set([robot,future,earth,hunters,exit,bodyView,...works])].filter(t=>(!state.semester||t.semester==state.semester)&&(!state.type||t.resources.some(r=>r.type===state.type)))
  const results=core.select(data,{...state,query:''},site)
  const related=t=>core.matches(t,state.q,site)||match([t.title,meta(t),t.curriculumLabel,...t.units.map(u=>u.name),...t.resources.flatMap(r=>[r.title,...r.files||[],types.find(([id])=>id===r.type)?.[1]])].join(' '))
  list=mat?results.flatMap(t=>t.resources.filter(r=>(!state.type||r.type===state.type)&&related({...t,resources:[r]})).map(r=>({t,r}))).sort((a,b)=>types.findIndex(([k])=>k===a.r.type)-types.findIndex(([k])=>k===b.r.type)):results.filter(related)
 }
 document.querySelectorAll('[data-resource]').forEach(el=>{if(mat&&el.dataset.resource===state.type)el.setAttribute('aria-current','true');else el.removeAttribute('aria-current')})
 resultCount=list.length
 trackSearch()
 $('.resultcount').textContent=`${vid?'영상':mat?'자료':'작품'} ${list.length}${vid?'편':'개'}`
 $('#results').className=vid||mat?'records':'tiles gallery'
 $('#results').innerHTML=list.slice(0,limit).map((v,i)=>{
 if(vid)return external(v.url,`<span class="vplay">${ic('play',16)}</span><span><small>${esc(v.group)}</small><strong>${esc(v.title)}</strong></span>${out}`,'record')
 if(mat){let {t,r}=v;return `<div class="record"><a href="${route(t)}">${art(t)}</a><a href="${route(t)}"><small>${meta(t)}　 /　${types.find(([k])=>k===r.type)?.[1]}</small><strong>${esc(t.title)}</strong>${r.files?`<small>${r.files.map(esc).join(' · ')}</small>`:''}</a>${r.type==='teacher-page'?teacherLink(r,'인디스쿨 · 로그인 필요'):external(r.url,esc(r.title)+' '+out,'more')}</div>`}
 return card(v)
 }).join('')||'<div class="empty">검색 결과가 없습니다. 학년을 바꾸거나 다른 단어로 찾아보세요.</div>'
 $('[data-load]').hidden=list.length<=limit
}
const publicAwards=t=>t.awards.filter(a=>a.verification==='creator-confirmed'||(a.verification==='verified'&&a.source))
const awardWorks=works.filter(t=>publicAwards(t).length)
const award=t=>publicAwards(t).map(a=>a.verification==='verified'?external(a.source,esc(a.label)+' '+out,'more'):`<b>${esc(a.label)}</b>`).join('')
const quiz=t=>t.resources.find(r=>r.type==='quiz')
const student=(t,kind)=>kind==='quiz'?quiz(t).url:t.gameUrl
const qrImg=(t,kind='game')=>`<img class="qrpic" src="assets/qr/${t.id}-${kind}.png" alt="${esc(t.title)} ${kind==='game'?'프로그램':'입장 퀴즈'} QR 코드">`
const copy=(url,title)=>`<button class="copy" data-copy="${esc(url)}">${ic('copy',16)} ${title}</button>`
// 대표작 설명에서 구성한 수업 제안. 자료 원문과 분리해 표시한다.
const suggestions=new Map([
 [earth,['우리나라가 낮일 때 지구 반대편은 어떨지 예상하고 공책에 그립니다.','지구를 천천히 자전시키며 햇빛을 받는 쪽이 어떻게 바뀌는지 관찰합니다.','처음 그린 그림에 태양의 위치와 지구의 자전 방향을 표시하고 낮과 밤이 생기는 까닭을 설명합니다.']],
 [bird,['표현하고 싶은 동물의 윤곽을 그린 뒤 삼각형으로 나눌 수 있는 부분을 찾습니다.','삼각형의 크기와 방향을 바꾸어 동물을 표현합니다. 날개나 꼬리에는 어떤 삼각형이 어울리는지 살펴봅니다.','짝과 작품을 바꾸어 보고 각이나 변의 길이를 기준으로 삼각형을 분류합니다.']],
 [exit,['사각형의 평행한 변과 직각을 찾고 짝에게 판단 근거를 설명합니다.','통로마다 도형 설명과 주변 모습을 함께 살핍니다. 앞으로 갈지 돌아설지 정하고 그 이유를 말합니다.','헷갈렸던 문제 하나를 골라 도형을 다시 그립니다. 조건을 하나 바꾸면 어떤 사각형이 되는지 비교합니다.']]
])
function detail(t,ready){
 let f=t===future,q=quiz(t),teachers=t.resources.filter(r=>r.type==='teacher-page'),sheet=t.resources.filter(r=>r.type==='web-worksheet'),flow=f?['입장 퀴즈로 폭염과 큰비가 생활에 미치는 영향을 떠올립니다.','2126년의 마을에서 더위와 빗물의 흔적을 찾습니다.','2026년으로 돌아가 나무를 심거나 빗물 시설을 바꾸고, 누가 어떻게 돌볼지 정합니다.','다시 미래로 가서 엽서를 비교합니다. 우리 학교에서 오래 지킬 수 있는 약속을 하나씩 제안합니다.']:(suggestions.get(t)||t.usageGuide)
 const question=prompts.get(t)||''
 const handout=teachers.map(r=>`<div class="indischool">${teacherLink(r,ic('file',18)+(r.files?.length?'인디스쿨에서 수업 자료 받기':'인디스쿨 수업 활용 글 보기'))}<small>${fileTypes(r)?fileTypes(r)+'　·　':''}로그인 필요</small></div>`).join('')
 const actions=`<div class="actions">${external(t.gameUrl,ic('play',15)+esc(t.actionLabel),'btn primary')}${q?external(q.url,'입장 퀴즈 '+out,'btn'):''}<button class="btn" data-qr="${t.id}">${ic('qr')} 학생 QR</button></div>${handout}`
 const process=`<section><h2>${suggestions.has(t)?'추천 수업 순서':'수업 진행 순서'}</h2><ol class="steps">${flow.map((s,i)=>`<li><em>${pad(i+1)}</em><div>${f?`<b>${['도입 · 생각 열기','탐구 · 미래 관찰','실험 · 현재 바꾸기','정리 · 결과 비교'][i]}</b>`:''}${esc(s)}</div></li>`).join('')}</ol>${f?'<p class="note">가상 마을을 비교하는 활동입니다. 실제 날씨나 침수 깊이를 예측하지 않습니다.</p>':''}</section>`
 const resources=(!teachers.length&&!sheet.length&&!f)?'':`<section id="docs" tabindex="-1">${teachers.length?'<h2>교사용 자료</h2>':''}${teachers.map(r=>`<p>${r.files?.length?'인디스쿨 로그인 후 원문에서 첨부 파일을 받으세요.':'인디스쿨에 로그인하면 수업에 활용하는 방법을 원문에서 볼 수 있습니다.'}</p>${r.files?`<ul class="files">${r.files.map(s=>`<li>${ic('file')}${esc(s)}</li>`).join('')}</ul>`:''}${teacherLink(r,'인디스쿨 원문 보기')}`).join('')}${sheet.length||f?'<h3>활동지</h3>':''}${sheet.map(r=>external(r.url,esc(r.title)+' '+out,'more')).join('')||(f?'<p>별도 활동지 파일은 없습니다. 아래 질문을 칠판에 쓰고 공책에 기록해 보세요.</p><blockquote>어떤 문제를 발견했나요? 무엇을 바꿨나요? 100년 뒤 어떤 차이가 생겼나요?</blockquote>':'')}</section>`
 const video=t.videos.length?`<section id="classvideo" tabindex="-1"><h2>교사용 활용 영상</h2>${t.videos.map(v=>external(v.url,ic('play',14)+esc(v.title)+' '+out,'videoLink')).join('')}</section>`:''
 const teach=`<aside><div class="pass"><h3>학생용 프로그램</h3><button data-qr="${t.id}" aria-label="학생 QR 크게 보기">${qrImg(t)}</button><button class="btn primary" data-qr="${t.id}">${ic('expand',16)} 전자칠판에 크게 띄우기</button>${copy(t.gameUrl,'학생용 실행 링크 복사')}</div><div class="share"><h3>교사에게 공유</h3>${copy(share(t),'작품 상세 링크 복사')}<small>디지털 아카이브 공개 페이지</small>${navigator.share?`<button class="copy" data-share="${t.id}">공유하기 ${out}</button>`:''}</div></aside>`
 let related=core.related(t,works).slice(0,3)
 return `<div class="container inner work ${ready?'ready':''}"><div class="crumb">${more('#library','작품 전시관')}<span>${esc(t.title)}</span></div><div class="detailhero ${exhibits.includes(t)?'exhibit':''}"><div>${label(esc(t.curriculumLabel))}<h1>${esc(t.title)}</h1>${award(t)}${question?`<p class="question">${question}</p>`:''}<p class="desc">${esc(t.description)}</p><small>${t.devices.join(' · ')}${t.players?(t.devices.length?'　/　':'')+t.players.min+(t.players.min===t.players.max?'':'~'+t.players.max)+'인':''}</small>${actions}</div><figure>${exhibits.includes(t)?art(t):`<img src="${t.thumbnail.variants[0].src}" alt="${esc(t.title)} 작품 이미지">`}</figure></div><div class="tabs"><a href="${route(t)}" aria-current="${!ready}">작품 소개</a><a href="${prep(t)}" aria-current="${ready}">수업 준비 모드 ${ic('book',17)}</a></div><div class="detailbody"><div>${ready?`<div class="teaching"><h1>${esc(t.title)}</h1><p>${esc(t.curriculumLabel)}</p><p>${esc(question||t.description)}</p>${actions}<div class="jump">${video?'<button data-jump="classvideo">활용 영상 보기</button>':''}${teachers.length||sheet.length?'<button data-jump="docs">수업 자료 보기</button>':''}</div></div>`:''}${f?'<figure class="title-screen"><img src="assets/studio/game.jpg" alt="100 투 더 퓨처 게임 타이틀 화면"><figcaption>100 투 더 퓨처　/　게임 타이틀</figcaption></figure>':''}${flow.length?process:''}${video}${resources}<section id="detail-community"><h2>교실 활용 후기</h2><p>이 작품으로 진행한 수업과 질문을 함께 나눠 보세요.</p><div class="actions">${external(feed+'?content='+t.id,'후기·사진 보기 '+out,'more')}${external(feed+'?content='+t.id+'&view=write&category=review','후기 남기기 '+out,'more')}</div></section></div>${teach}</div><section class="moreworks">${headline('관련 작품','#library','전시관으로')}<div class="tiles">${related.map(card).join('')}</div></section></div>`
}




const projectNotes={
 'etc-robot-repair':'일곱 로봇을 고치며 AI의 판단을 살펴봅니다. 교사 연수에서는 수리 과정에서 나온 질문을 AI 윤리 토론으로 연결할 수 있습니다.',
 'sci-body':'운동을 하면 왜 숨이 가빠지고 심장이 빨리 뛸까요? 3D 인체 모형을 돌려 보며 폐와 심장이 어떻게 함께 일하는지 살펴봅니다.',
 'sci-earthmotion':'지구와 달의 움직임을 직접 조절합니다. 교사 연수에서는 관찰 전 예상과 관찰 후 설명을 비교하는 탐구 수업을 함께 설계할 수 있습니다.'
}
function about(){
return `<div class="container inner bio-page">
<section class="studio-bio">
<div>${label('초등교사　/　교육 콘텐츠 개발자')}
<h1>교실의 질문을<br>작품으로<em>.</em></h1>
<h2>김종훈 <span>쓰로인훈쌤</span></h2>
<p>아이들이 “왜 그럴까?” 하고 묻는 순간부터 수업이 시작됩니다. 함께 답을 찾아갈 게임과 시뮬레이션을 만들고, 선생님들과 AI·SW·메이커교육을 연구합니다.</p>
<div class="actions">${external(profile,'강의·협업 문의 '+out,'btn primary')}${more('#library','작품 둘러보기')}</div></div>
<figure><img src="assets/studio/studio.webp" alt="펼친 책 위 종이로 만든 학교와 날아오르는 비행기"><figcaption><i>Fig. 01</i>　책 밖으로 날아가는 수업</figcaption></figure>
</section>
<section class="experience awards"><h2>프로젝트와 수상</h2><div>${awardWorks.map(t=>`<article>
<a href="${route(t)}" class="portrait">${art(t)}</a>
<div>${more(route(t),short(t))}<p>${award(t)}</p>
<p>${esc(projectNotes[t.id]||t.description)}</p></div>
</article>`).join('')}</div></section>
<section class="experience"><h2>강의와 연수</h2><div><p>2019–2025　부산교육대학교 컴퓨터교육과 강의</p><p>2024　교실혁명 선도교사 양성 연수</p><p>2024–2025　지능형 과학실 담당자 역량 강화 연수</p>${external(profile,'강사 프로필에서 확인 '+out,'more')}</div></section>
<section class="experience"><h2>출판과 공동 집필</h2><div>${external('https://www.yes24.com/product/goods/199976981','교실이 달라진다! 선생님을 위한 제미나이 노트북 '+out,'more')}<p>김종훈·최일훈 지음　/　길벗　/　2026</p></div></section><section class="experience"><h2>함께 만들고 싶다면</h2><div><p>학교와 교육청의 교사 연수부터 대학 공동 연구, 출판과 에듀테크 콘텐츠 개발까지. 대상과 일정, 함께 풀고 싶은 문제를 알려 주세요.</p>${external(profile,'강사 섭외·협업 제안 '+out,'btn primary')}</div></section></div>`
}
function community(){return `<div class="container inner">${titleBlock('교사 커뮤니티','함께 만드는 교실')}<p>수업에서 발견한 점을 나누고, 다른 선생님들의 질문과 활용 사례를 살펴보세요.</p><div class="actions">${external(feed,'공개 커뮤니티 열기 '+out,'btn primary')}${external(feed+'?view=write&category=review','후기·사진 올리기 '+out,'btn')}</div><section class="after"><div><h2>작품별 후기</h2><select id="which" aria-label="후기를 찾을 작품">${options(works.map(t=>[t.id,t.title]),future.id)}</select><p>${external(feed+'?content='+future.id,'활용 사례와 질문 보기 '+out,'more reviewLink')}</p></div><div><h2>쓰로인훈쌤 소식</h2><p>${site.creator.links.map(l=>external(l.url,esc(l.label)+out,'videoLink')).join('')}</p></div></section></div>`}
function draw(){
 clearTimeout(searchTimer)
 let hash=location.hash.slice(1)||'home'
 if(/^work=[a-z0-9-]+$/.test(hash))hash='work/'+hash.slice(5)
 const legacy=new Map([['teacher-library','materials?type=teacher-page'],['video-manual','video'],['videos','video'],['monthly','library'],['tools','library'],['updates','library'],['creator','about'],['top','home'],['featured','home']])
 hash=legacy.get(hash)||hash
 if(hash==='main'){$('main').focus();return}
 const [path,query]=hash.split('?'),[name,id]=path.split('/')
 params=new URLSearchParams(query)
 page=name==='social'?'home':name
 if(['work','prepare','board'].includes(page)&&!by(id))page='library'
 let t=by(id)||future
 limit=12
 if($('#board').open)$('#board').close()
 header(page)
 $('#social').hidden=!['home','community'].includes(page)
 $('main').innerHTML=['library','materials','video'].includes(page)?library():page==='work'||page==='prepare'||page==='board'?detail(t,page!=='work'):page==='community'?community():page==='about'?about():home()
 if($('#results'))renderResults()
 if($('#detail-community')){
  analytics.emit('content_view',{content_id:t.id,placement:'detail'})
  const notify=()=>{if($('#detail-community')&&location.hash===original)document.dispatchEvent(new CustomEvent('archive:content-open',{detail:{id:t.id}}))}
  const original=location.hash
  if(document.readyState==='loading'){
   // On first load the community module already handles #work=… links.
   if(!original.startsWith('#work='))document.addEventListener('DOMContentLoaded',notify,{once:true})
  }else notify()
 }
 document.title=($('h1')?.innerText||short(t))+' · 쓰로인훈쌤'
 if(page==='prepare'||page==='board')document.title=t.title+' · 수업 준비'
 if(page==='home')document.title='쓰로인훈쌤 · 딸깍 바이브교실'
 if(page==='about')document.title='김종훈 · 소개와 협업'
 if(page==='library' && id==='search')document.title='작품 검색 · 쓰로인훈쌤'
 if(name==='social')$('#social').scrollIntoView()
 else window.scrollTo(0,0)
 if(id==='search'&&$('.search input'))$('.search input').focus({preventScroll:true})
 if(page==='board')board(t)
}
function update(){
 let ps=new URLSearchParams()
 for(let [k,v] of Object.entries(state))if(v)ps.set(k,v)
 history.replaceState(null,'','#'+page+(ps.size?'?'+ps:''))
 limit=12;renderResults()
}
function board(t,kind='game'){
 const d=$('#board'),url=student(t,kind)
 d.innerHTML=`<div class="boardtop"><b>${esc(t.title)}</b><button aria-label="닫기" data-close>${ic('close',26)}</button></div><h2 id="boardTitle">${kind==='game'?'프로그램 시작':'입장 퀴즈'}</h2>${qrImg(t,kind)}<div class="switcher">${(quiz(t)?['game','quiz']:['game']).map(k=>`<button data-qr="${t.id}" data-kind="${k}" aria-pressed="${k===kind}">${k===kind?ic('check',16):''}${k==='game'?'프로그램':'입장 퀴즈'}</button>`).join('')}</div><div class="boardlink">${external(url,esc(url))}${copy(url,'복사')}</div><div role="status"></div>`
 if(!d.open)d.showModal()
 d.querySelector('[aria-pressed=true]').focus({preventScroll:true})
}
let timer
async function copyLink(url){
 try{await navigator.clipboard.writeText(url)}catch{window.prompt('주소를 선택해 복사하세요.',url);return}
 let toast=$('#board').open?$('#board [role=status]'):$('#toast');clearTimeout(timer);$('#toast').textContent='';toast.textContent='링크를 복사했습니다.';timer=setTimeout(()=>toast.textContent='',2200)
}
function toggle(open){$('header').classList.toggle('expanded',open);let b=$('[data-menu]');b.setAttribute('aria-expanded',open);b.setAttribute('aria-label',open?'메뉴 닫기':'메뉴 열기');b.innerHTML=ic(open?'close':'menu',23)}
document.addEventListener('click',ev=>{
 let target=ev.target.closest('button,a');if(!target)return
 if(target.matches('a'))trackOpen(target)
 let d=target.dataset
 if(target.matches('a[href^="#"]')&&target.hash===location.hash){ev.preventDefault();if(target.hash==='#social')$('#social').scrollIntoView();else window.scrollTo(0,0);if(target.hash==='#library/search')$('.search input')?.focus()}
 if('menu'in d)toggle(!$('header').classList.contains('expanded'))
 else if(target.closest('header'))toggle(false)
 if(d.step)stepFilm(d.step)
 if(d.qr)board(by(d.qr),d.kind)
 if('close'in d)$('#board').close()
 if(d.copy)copyLink(d.copy)
 if(d.share){
  const work=by(d.share),url=share(work)
  navigator.share({title:work.title,url}).then(()=>analytics.emit('social_open',{platform:'system-share',placement:'detail'})).catch(err=>{if(err.name!=='AbortError')copyLink(url)})
 }
 if(d.jump){const section=document.getElementById(d.jump);section.focus({preventScroll:true});section.scrollIntoView({block:'start'})}
 if(target.classList.contains('skip')){ev.preventDefault();$('main').focus()}
 if('sub'in d){state.subject=d.sub;document.querySelectorAll('[data-sub]').forEach(b=>b.setAttribute('aria-pressed',b===target));update();analytics.emit('filter_change',{filter_type:'subject',filter_value:d.sub,result_count:resultCount})}
 if('clear'in d){history.replaceState(null,'','#'+page);draw()}
 if('load'in d){limit+=12;renderResults();const next=$('#results').children[limit-12];(next?.matches('a')?next:next?.querySelector('a'))?.focus({preventScroll:true})}
})
document.addEventListener('submit',ev=>{
 ev.preventDefault()
 const v=ev.target.elements.q.value
 if($('#results')){state.q=v;update()}else location.hash='library?q='+encodeURIComponent(v)
})
document.addEventListener('input',e=>{if(e.target.name==='q'&&$('#results')){state.q=e.target.value;update()}})
document.addEventListener('change',e=>{let k=e.target.dataset.filter;if(k){state[k]=e.target.value;update();if(k==='group')analytics.emit('filter_change',{filter_type:'video-group',filter_value:state.group,result_count:resultCount})}if(e.target.id==='which')$('.reviewLink').href=feed+'?content='+e.target.value})
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&$('header').classList.contains('expanded')){toggle(false);$('[data-menu]').focus()}
 if(e.key==='/'&&!$('#board').open&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&!/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)){e.preventDefault();if($('.search input'))$('.search input').focus();else location.hash='library/search'}
})
$('#board').addEventListener('close',()=>{if(location.hash.startsWith('#board/'))location.replace('#prepare/'+location.hash.slice(7))})
window.addEventListener('hashchange',draw)
draw()
})();
