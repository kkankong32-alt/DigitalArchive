'use strict';
const id=document.body.dataset.contentId,t=CONTENTS.find(t=>t.id===id&&t.visibility==='public'&&t.status==='published');
if(t){
  const local=['localhost','127.0.0.1','[::1]',''].includes(location.hostname);
  const tracker=ArchiveAnalytics.create({ids:[id],resources:t.resources.map(r=>r.id),videoIds:t.videos.map(v=>v.videoId),filterValues:[],local,
    send:(name,p)=>window.gtag?.('event',name,{...p,send_to:SITE.gaId})});
  tracker.emit('content_view',{content_id:id,placement:'share-page'});
  document.addEventListener('click',e=>{const a=e.target.closest('[data-action]');if(a)tracker.emit(a.dataset.action,{content_id:id,resource_id:a.dataset.resourceId,resource_type:a.dataset.resourceType,video_id:a.dataset.videoId,placement:'share-page'});});
  document.querySelector('#static-copy').onclick=async()=>{const u=new URL(location.href);u.search='';u.hash='';
    try{await navigator.clipboard.writeText(u.href);document.querySelector('#static-status').textContent='작품 링크를 복사했습니다.';}
    catch{const input=document.querySelector('#static-url');input.hidden=false;input.value=u.href;input.focus();input.select();document.querySelector('#static-status').textContent='아래 주소를 선택해 복사해 주세요.';}};
}
