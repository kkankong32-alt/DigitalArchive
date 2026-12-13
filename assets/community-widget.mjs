import {CommunityAPI,escapeHTML as e} from './community-api.mjs';
const api=new CommunityAPI(window.COMMUNITY_CONFIG),base=new URL('../',import.meta.url);let sequence=0;
async function show(id,target){if(!target)return;const request=++sequence,url=new URL('community/',base);url.searchParams.set('content',id);const write=new URL(url);write.searchParams.set('view','write');write.searchParams.set('category','review');
 target.innerHTML=`<h3>함께 만드는 교실</h3><p>이 작품으로 해 본 수업, 궁금한 점과 개선 의견을 나눠 주세요.</p><div class="community-work-links"><a href="${e(url)}">활용 사례·사진·질문 보기 →</a><a href="${e(write)}">활용 후기 남기기 →</a></div><div data-community-related></div>`;
 if(!api.ready)return;try{const posts=await api.feed({content:id,limit:3});if(request!==sequence)return;target.querySelector('[data-community-related]').innerHTML=posts.length?posts.map(p=>`<p><a href="${e(new URL('community/?view=post&id='+p.id,base))}">${e(p.title)}</a></p>`).join(''):'<p>첫 교실 활용 사례를 남겨 주세요.</p>';}catch{/* Community availability never controls the archive or its modal. */}
}
document.addEventListener('archive:content-open',ev=>show(ev.detail.id,document.querySelector('#detail-community')));
const staticId=document.body.dataset.contentId;if(staticId)show(staticId,document.querySelector('#work-community'));
const hashId=location.hash.match(/^#work=([a-z0-9-]+)$/)?.[1];if(hashId)show(hashId,document.querySelector('#detail-community'));
