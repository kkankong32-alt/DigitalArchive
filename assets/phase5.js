/* Editorial UI only. Authentication, data permissions and feature flags live elsewhere. */
(() => {
  'use strict';
  const nav=document.querySelector('.nav-links'),toggle=document.querySelector('.nav-toggle');
  function closeMenu(){nav.classList.remove('is-open');toggle.setAttribute('aria-expanded','false');}
  toggle.addEventListener('click',()=>{const open=nav.classList.toggle('is-open');toggle.setAttribute('aria-expanded',String(open));});
  nav.addEventListener('click',e=>{if(e.target.closest('a'))closeMenu();});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&nav.classList.contains('is-open')){closeMenu();toggle.focus();}});
  const grade=document.querySelector('#grade-filter');
  grade.innerHTML+=[...new Set(publicWorks.flatMap(t=>t.grades))].sort().map(g=>`<option value="${g}">${g}학년</option>`).join('');
  grade.addEventListener('change',()=>{state.grade=grade.value;renderTools();});
  const resources=publicWorks.filter(t=>t.resources.some(r=>['teacher-page','download'].includes(r.type)));
  for(const [id,values,suffix] of [['resource-subject',resources.flatMap(t=>t.subjects),''],['resource-grade',resources.flatMap(t=>t.grades),'학년'],['resource-unit',resources.flatMap(t=>t.units.map(u=>u.name)),'']]){
    const select=document.getElementById(id);select.innerHTML+=[...new Set(values)].sort().map(v=>`<option value="${escapeHTML(v)}">${escapeHTML(v+suffix)}</option>`).join('');
  }
  for(const id of ['resource-search','resource-subject','resource-grade','resource-unit','resource-format'])document.getElementById(id).addEventListener(id==='resource-search'?'input':'change',renderTeacherLibrary);
  fetch('data/editorial.json').then(r=>{if(!r.ok)throw Error();return r.json();}).then(({monthly:m})=>{
    const now=new Date(),month=`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}`;
    document.getElementById('monthly-label').textContent=m.month===month?'이달의 수업 제안':`${m.month.replace('-','년 ')}월 수업 제안`;
    document.getElementById('monthly-title').textContent=m.title;document.getElementById('monthly-copy').textContent=m.description;
    document.getElementById('monthly-list').innerHTML=m.workIds.map(id=>publicWorks.find(t=>t.id===id)).filter(Boolean).map(t=>`<button class="monthly-link" data-tool="${t.id}" data-placement="recommended"><img src="${t.thumbnail.variants[0].src}" width="128" height="72" alt="" loading="lazy"><span><strong>${escapeHTML(t.title)}</strong><small>${escapeHTML(t.curriculumLabel||t.kind)}</small></span><span aria-hidden="true">↗</span></button>`).join('');
  }).catch(()=>{document.getElementById('monthly').hidden=true;});
  let socialPosts=[],checkedAt='',failed=false,automatic=false,stale=false,selectedSocial='all',socialStates={};
  const safeURL=(value,hosts)=>{try{let u=new URL(value);return u.protocol==='https:'&&hosts.some(h=>u.hostname===h||u.hostname.endsWith('.'+h))?u.href:null;}catch{return null;}};
  const hosts={youtube:['youtube.com','youtu.be'],instagram:['instagram.com'],threads:['threads.com','threads.net']};
  function renderSocial(platform='all'){
    selectedSocial=platform;
    const posts=socialPosts.filter(p=>(p.platform==='youtube'||(socialStates[p.platform]?.state==='connected'&&Date.now()-Date.parse(socialStates[p.platform]?.checkedAt)<35*60000))&&(platform==='all'||p.platform===platform)).slice(0,12);
    document.querySelectorAll('[data-social]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.social===platform)));
    document.getElementById('social-grid').innerHTML=posts.length?posts.map(p=>{
      const thumb=safeURL(p.thumbnail,['ytimg.com','instagram.com','cdninstagram.com']);
      const date=p.publishedAt?new Date(p.publishedAt):null;
      const dateLabel=date&&!Number.isNaN(+date)?new Intl.DateTimeFormat('ko-KR',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'Asia/Seoul'}).format(date):'게시일 미확인';
      if(p.platform!=='youtube'&&p.embedHTML)return `<article class="social-card"><iframe data-social-embed="${escapeHTML(p.id)}" title="${p.platform==='threads'?'Threads':'Instagram'} 게시물" sandbox="allow-scripts allow-popups" referrerpolicy="no-referrer" loading="lazy" style="width:100%;height:500px;border:0"></iframe><a href="${escapeHTML(p.url)}" target="_blank" rel="noopener noreferrer" data-action="social_open" data-platform="${p.platform}" data-placement="profile"><span class="origin">원문에서 보기 ↗</span></a></article>`;
      return `<article class="social-card"><a href="${escapeHTML(p.url)}" target="_blank" rel="noopener noreferrer" data-action="social_open" data-platform="${p.platform}" data-placement="profile">${thumb?`<img src="${escapeHTML(thumb)}" width="480" height="270" loading="lazy" alt="">`:''}<div class="social-meta"><span>${p.platform==='youtube'?(p.url.includes('/shorts/')?'YouTube Shorts':'YouTube') : p.platform==='threads'?'Threads':'Instagram'}</span><span>${escapeHTML(dateLabel)}</span></div><h3>${escapeHTML(p.title)}</h3><p>${escapeHTML(p.excerpt||'')}</p><span class="origin">원문에서 보기 ↗</span></a></article>`;
    }).join(''):`<p class="empty">${failed?'소식을 불러오지 못했습니다. 아래 공식 채널에서 확인해 주세요.':'자동 연결 후 확인된 공개 게시물이 이곳에 표시됩니다.'}</p>`;
    document.querySelectorAll('[data-social-embed]').forEach(frame=>{
      const post=posts.find(p=>p.id===frame.dataset.socialEmbed);if(!post)return;
      // Only the official widget may display content. No cached caption/photo fallback
      // can expose a post after it becomes private, even if the widget fails to load.
      const ig=post.platform==='instagram',host=ig?'www.instagram.com':'www.threads.com';
      const block=ig?`<blockquote class="instagram-media" data-instgrm-permalink="${escapeHTML(post.url)}" data-instgrm-version="14"></blockquote>`:`<blockquote class="text-post-media" data-text-post-permalink="${escapeHTML(post.url)}" data-text-post-theme="dark"></blockquote>`;
      frame.srcdoc=`<meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src https://${host}; frame-src https://${host}; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"><style>body{margin:0;background:#111318;color:#f5f4f0}</style>${block}<script async src="https://${host}/embed.js"><`+'/script>';
    });
    const labels={youtube:'YouTube',instagram:'Instagram',threads:'Threads'};
    const summaries=Object.entries(socialStates).filter(([p])=>platform==='all'||p===platform).map(([p,s])=>{
      const date=s.checkedAt?new Date(s.checkedAt).toLocaleString('ko-KR'):'';
      return labels[p]+': '+(s.state==='connected'?(p==='youtube'?'공식 피드 자동 갱신':'공식 API 자동 갱신'):s.state==='stale'?(p==='youtube'?'연결 지연 · 마지막으로 받은 소식':'연결 지연 · 공개 상태 재확인 중'):s.state==='reconnect_required'?'계정 재연결 필요':s.state==='not_connected'||s.state==='pending'?'자동 연결 준비 중':'연결 상태 확인 중')+(date?' · '+date:'');
    });
    document.getElementById('social-note').textContent=summaries.length?summaries.join(' / '):automatic?`YouTube 공식 채널에서 자동 갱신${stale?' · 연결 지연':''} · 마지막 확인: ${new Date(checkedAt).toLocaleString('ko-KR')}`:checkedAt?`${checkedAt} 확인 · 교육과 창작에 관한 소식을 골라 연결합니다.${failed?' 자동 갱신이 지연되어 저장된 소식을 표시합니다.':''}`:'공식 프로필에서 소식을 확인할 수 있습니다.';
  }
  document.getElementById('social-profiles').innerHTML=SITE.creator.links.map(l=>`<a href="${escapeHTML(l.url)}" target="_blank" rel="noopener noreferrer" data-action="social_open" data-platform="${l.platform}" data-placement="profile">${escapeHTML(l.label)} ↗</a>`).join('');
  document.querySelectorAll('[data-social]').forEach(b=>b.addEventListener('click',()=>renderSocial(b.dataset.social)));
  async function social(){
    if(!automatic)try{const r=await fetch('data/social-content.json');if(!r.ok)throw Error();const d=await r.json();checkedAt=d.checkedAt;socialPosts=(d.posts||[]).filter(p=>p.curated&&p.platform==='youtube'&&hosts[p.platform]&&safeURL(p.url,hosts[p.platform])).slice(0,12);}catch{failed=true;}
    renderSocial(selectedSocial);
    const config=window.COMMUNITY_CONFIG;
    if(!config?.enabled||!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(config.supabaseUrl)||!config.publishableKey)return;
    const key='archive-social-feed-v2',valid=d=>d?.source==='social-official-feeds-v2'&&Number.isFinite(Date.parse(d.checkedAt))&&Date.parse(d.checkedAt)<=Date.now()+300000&&Date.now()-Date.parse(d.checkedAt)<7*86400000&&d.platforms&&['youtube','instagram','threads'].every(p=>Array.isArray(d.platforms[p]?.posts));
    function apply(d){
      for(const p of ['youtube','instagram','threads']){
        const s=d.platforms[p],age=Date.now()-Date.parse(s.checkedAt),fresh=Number.isFinite(age)&&age>=-300000&&age<7*86400000;
        const displayable=fresh&&(p==='youtube'||(!d.stale&&s.state==='connected'&&age<35*60000));
        const posts=displayable?s.posts.filter(item=>item.platform===p&&item.automatic&&(p==='youtube'||typeof item.embedHTML==='string')&&safeURL(item.url,hosts[p])).slice(0,12):[];
        socialStates[p]={state:d.stale&&s.state==='connected'?'stale':s.state,checkedAt:Number.isFinite(Date.parse(s.checkedAt))?s.checkedAt:null};
        socialPosts=[...socialPosts.filter(item=>item.platform!==p),...posts];
      }
      socialPosts.sort((a,b)=>Date.parse(b.publishedAt||0)-Date.parse(a.publishedAt||0));checkedAt=d.checkedAt;automatic=true;stale=Boolean(d.stale);renderSocial(selectedSocial);
    }
    try{const r=await fetch(config.supabaseUrl+'/functions/v1/social-feed',{headers:{apikey:config.publishableKey},signal:AbortSignal.timeout(12000)});if(!r.ok)throw Error();const d=await r.json();if(!valid(d))throw Error();apply(d);try{localStorage.setItem(key,JSON.stringify(d));}catch{}}
    catch{failed=true;socialPosts=socialPosts.filter(p=>p.platform==='youtube');for(const p of ['instagram','threads'])if(socialStates[p]?.state==='connected')socialStates[p].state='stale';try{const d=JSON.parse(localStorage.getItem(key));if(valid(d))apply({...d,stale:true});}catch{}renderSocial(selectedSocial);}
  }
  social();
  // Refresh visible pages, and stop showing Meta embeds when their verification expires.
  setInterval(()=>{if(!document.hidden)social();},5*60000);
  setInterval(()=>{let expired=false;for(const p of ['instagram','threads'])if(socialStates[p]?.state==='connected'&&Date.now()-Date.parse(socialStates[p].checkedAt)>=35*60000){socialStates[p].state='stale';socialPosts=socialPosts.filter(x=>x.platform!==p);expired=true;}if(expired)renderSocial(selectedSocial);},30000);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){renderSocial(selectedSocial);social();}});
  function progress(){const range=document.documentElement.scrollHeight-innerHeight;document.querySelector('.progress').style.width=`${range>0?scrollY/range*100:0}%`;}
  addEventListener('scroll',progress,{passive:true});progress();
})();
