export const CHANNEL='UCWX_KwUv-U3rIXW3koI0dwQ';
export const FEED_URL='https://www.youtube.com/feeds/videos.xml?channel_id='+CHANNEL;
const decode=s=>s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi,(_,x)=>{
 if(x[0]==='#'){const n=x[1].toLowerCase()==='x'?parseInt(x.slice(2),16):Number(x.slice(1));return n>0&&n<=0x10ffff?String.fromCodePoint(n):'';}
 return {amp:'&',lt:'<',gt:'>',quot:'"',apos:"'"}[x.toLowerCase()];
});
export function parseFeed(xml,now=new Date()){
 if(typeof xml!=='string'||xml.length>300000||/<!DOCTYPE|<!ENTITY/i.test(xml)||!xml.includes('<feed'))throw Error('invalid_feed');
 const seen=new Set(),posts=[];
 for(const [,entry] of xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)){
  const get=tag=>decode(entry.match(new RegExp('<'+tag+'>([\\s\\S]*?)</'+tag+'>'))?.[1]||'').trim();
  const id=get('yt:videoId'),title=get('title'),publishedAt=get('published');
  if(!/^[\w-]{11}$/.test(id)||get('yt:channelId')!==CHANNEL||!title||!Number.isFinite(Date.parse(publishedAt))||seen.has(id))continue;
  if(Date.parse(publishedAt)>now.getTime()+86400000)continue;
  seen.add(id);
  // Build URLs ourselves. The source feed can never supply arbitrary HTML or an external host.
  const shorts=entry.includes('https://www.youtube.com/shorts/'+id+'"');
  posts.push({id:'youtube-'+id,platform:'youtube',title:title.slice(0,180),url:shorts?'https://www.youtube.com/shorts/'+id:'https://www.youtube.com/watch?v='+id,
   thumbnail:'https://i.ytimg.com/vi/'+id+'/hqdefault.jpg',excerpt:get('media:description').replace(/https?:\/\/\S+/g,'').replace(/\s+/g,' ').slice(0,140),publishedAt,source:'youtube-official-atom',curated:false,automatic:true});
 }
 if(!posts.length)throw Error('empty_feed');
 return posts.sort((a,b)=>Date.parse(b.publishedAt)-Date.parse(a.publishedAt)).slice(0,12);
}
export function createFeedService(fetcher=fetch,clock=()=>Date.now()){
 let cached,pending,nextAttempt=0;
 async function refresh(){
  const response=await fetcher(FEED_URL,{headers:{Accept:'application/atom+xml'},signal:AbortSignal.timeout(8000),redirect:'error'});
  if(!response.ok)throw Error('upstream_unavailable');
  const reader=response.body.getReader(),decoder=new TextDecoder();let xml='',size=0;
  try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>300000)throw Error('invalid_feed');xml+=decoder.decode(value,{stream:true});}xml+=decoder.decode();}finally{await reader.cancel().catch(()=>{});}
  const checkedAt=new Date(clock()).toISOString();cached={checkedAt,posts:parseFeed(xml,new Date(clock())),source:'youtube-official-atom'};
  nextAttempt=clock()+3600000;return {...cached,stale:false};
 }
 return async()=>{
  if(clock()<nextAttempt){if(cached&&clock()-Date.parse(cached.checkedAt)<7*86400000)return {...cached,stale:clock()-Date.parse(cached.checkedAt)>3600000};throw Error('upstream_unavailable');}
  if(!pending)pending=refresh().catch(error=>{nextAttempt=clock()+300000;if(cached&&clock()-Date.parse(cached.checkedAt)<7*86400000)return {...cached,stale:true};throw error;}).finally(()=>{pending=undefined;});
  return pending;
 };
}
