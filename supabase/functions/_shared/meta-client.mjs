// Official, owner-only read APIs. Never log upstream URLs, response bodies or tokens.
export const OWNER='throin_hoon';
const providers={
 instagram:{host:'https://graph.instagram.com',version:'v27.0',scope:'instagram_business_basic',exchange:'ig_exchange_token',refresh:'ig_refresh_token'},
 threads:{host:'https://graph.threads.com',version:'v1.0',scope:'threads_basic',exchange:'th_exchange_token',refresh:'th_refresh_token'}
};
export const provider=p=>{if(!providers[p])throw Error('invalid_platform');return providers[p];};
export function tokenTiming(connection,now=Date.now()){
 const issued=Date.parse(connection.issued_at),expires=Date.parse(connection.expires_at);
 if(!Number.isFinite(issued)||!Number.isFinite(expires)||expires<=now)return 'expired';
 if(now-issued>=7*86400000||expires-now<14*86400000)return now-issued>=86400000?'refresh':'wait';
 return 'valid';
}
export async function metaJSON(url,options={},fetcher=fetch){
 let response;try{response=await fetcher(url,{...options,redirect:'error',signal:AbortSignal.timeout(12000)});}catch{throw Error('upstream_unavailable');}
 const reader=response.body?.getReader();if(!reader)throw Error('upstream_unavailable');
 let text='',size=0;const decoder=new TextDecoder();
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>500000)throw Error('invalid_response');text+=decoder.decode(value,{stream:true});}text+=decoder.decode();}finally{await reader.cancel().catch(()=>{});}
 let data;try{data=JSON.parse(text);}catch{throw Error('invalid_response');}
 if(!response.ok||data.error){
  const code=Number(data.error?.code);
  if(response.status===429||[4,17,32,613].includes(code))throw Error('rate_limited');
  const error=Error([102,190,10,200].includes(code)||response.status===401||response.status===403?'reconnect_required':'upstream_unavailable');
  // Numeric classification only; never retain the upstream message or request URL.
  error.status=response.status;error.code=code;throw error;
 }
 return data;
}
function apiURL(platform,path,params={}){const p=provider(platform),u=new URL(p.host+'/'+p.version+'/'+path);for(const [k,v]of Object.entries(params))u.searchParams.set(k,String(v));return u;}
export async function identity(platform,token,fetcher=fetch){
 const data=await metaJSON(apiURL(platform,'me',{fields:platform==='instagram'?'user_id,username,account_type':'id,username'}),{headers:{Authorization:'Bearer '+token}},fetcher);
 const me=Array.isArray(data.data)?data.data[0]:data,id=String(me?.user_id||me?.id||'');
 if(!/^\d+$/.test(id)||me?.username?.toLowerCase()!==OWNER)throw Error('wrong_account');
 if(platform==='instagram'&&!['BUSINESS','MEDIA_CREATOR','CREATOR'].includes(String(me.account_type).toUpperCase()))throw Error('professional_required');
 return {id,username:OWNER};
}
export async function extendToken(platform,token,{secret,refresh=false,fetcher=fetch,now=Date.now()}={}){
 const p=provider(platform),url=new URL(p.host+(refresh?'/refresh_access_token':'/access_token'));
 url.searchParams.set('grant_type',refresh?p.refresh:p.exchange);url.searchParams.set('access_token',token);
 if(!refresh){if(!secret)throw Error('not_configured');url.searchParams.set('client_secret',secret);}
 const data=await metaJSON(url,{},fetcher);
 if(typeof data.access_token!=='string'||data.access_token.length<16||!Number.isFinite(data.expires_in)||data.expires_in<3600||data.expires_in>61*86400)throw Error('invalid_response');
 return {token:data.access_token,issued_at:new Date(now).toISOString(),expires_at:new Date(now+data.expires_in*1000).toISOString()};
}
function permalink(platform,value){
 try{const u=new URL(value);if(u.protocol!=='https:'||u.username||u.password)return null;
 const hosts=platform==='instagram'?['instagram.com','www.instagram.com']:['threads.com','www.threads.com','threads.net','www.threads.net'];
 if(!hosts.includes(u.hostname))return null;
 const path=platform==='instagram'?/^\/(?:throin_hoon\/)?(?:p|reel|tv)\/[\w-]+\/?$/:/^\/@throin_hoon\/post\/[\w-]+\/?$/;
 if(!path.test(u.pathname))return null;u.search='';u.hash='';return u.href;
 }catch{return null;}
}
export function normalizePosts(platform,rows,now=Date.now()){
 provider(platform);if(!Array.isArray(rows))throw Error('invalid_response');const seen=new Set(),posts=[];
 for(const row of rows){const id=String(row.id||''),url=permalink(platform,row.permalink),date=Date.parse(row.timestamp);
  if(!/^\d+$/.test(id)||seen.has(id)||!url||!Number.isFinite(date)||date>now+300000||row.username?.toLowerCase()!==OWNER||row.ghost_post_status||row.media_type==='REPOST_FACADE')continue;
  seen.add(id);const text=String(row.caption||row.text||'').replace(/[\u0000-\u001f\u007f]/g,' ').trim();
  // Keep public caption metadata only. No student photos or third-party media are copied.
  posts.push({id:platform+'-'+id,platform,url,title:text.slice(0,100)||'쓰로인훈쌤의 새 소식',excerpt:text.slice(100,260),publishedAt:new Date(date).toISOString(),source:platform+'-official-api',automatic:true,curated:false});
 }
 return posts.sort((a,b)=>Date.parse(b.publishedAt)-Date.parse(a.publishedAt)).slice(0,12);
}
export async function fetchPosts(platform,token,userId,fetcher=fetch,now=Date.now()){
 if(!/^\d+$/.test(userId))throw Error('invalid_account');
 const fields=platform==='instagram'?'id,caption,media_type,permalink,username,timestamp':'id,media_type,permalink,username,timestamp';
 let after;const rows=[];
 for(let page=0;page<3;page++){
  const params={fields,limit:25,...(after?{after}:{})};
  const data=await metaJSON(apiURL(platform,userId+(platform==='instagram'?'/media':'/threads'),params),{headers:{Authorization:'Bearer '+token}},fetcher);
  if(!Array.isArray(data.data))throw Error('invalid_response');rows.push(...data.data);
  if(normalizePosts(platform,rows,now).length>=12)break;
  const cursor=data.paging?.cursors?.after;if(typeof cursor!=='string'||!cursor||cursor.length>2048||cursor===after||!data.paging?.next)break;
  after=cursor; // Never follow upstream paging.next; it may contain credentials or another host.
 }
 return normalizePosts(platform,rows,now);
}

// Official public embeds reject private/disabled/inactive posts. No owner-only Threads text is republished.
export async function publicEmbeds(platform,posts,{appId,appSecret,fetcher=fetch}={}){
 provider(platform);if(!/^\d+$/.test(appId)||!appSecret)throw Error('not_configured');
 const token=(platform==='threads'?'TH|':'')+appId+'|'+appSecret;
 const results=await Promise.all(posts.map(async post=>{
  const url=new URL(platform==='threads'?'https://graph.threads.com/v1.0/oembed':'https://graph.facebook.com/v27.0/instagram_oembed');
  url.searchParams.set('url',post.url);url.searchParams.set('maxwidth','480');if(platform==='threads')url.searchParams.set('theme','dark');
  try{
   const data=await metaJSON(url,{headers:{Authorization:'Bearer '+token}},fetcher);
   if(data.provider_name!==(platform==='threads'?'Threads':'Instagram')||typeof data.html!=='string'||data.html.length>7000)throw Error('invalid_response');
   return {...post,title:platform==='threads'?'Threads 최신 게시물':post.title,excerpt:platform==='threads'?'':post.excerpt,embedHTML:data.html};
  }catch(e){if(e.status===404||e.code===100)return null;throw e;}
 }));
 return results.filter(Boolean);
}

export async function syncConnection(connection,{saveToken,savePosts,setFailure,validatePublic=async()=>{throw Error('public_validation_required');},fetcher=fetch,now=Date.now()}={}){
 const p=connection.platform;provider(p);
 try{
  let token=connection.token;const timing=tokenTiming(connection,now);
  if(timing==='expired')throw Error('reconnect_required');
  if(timing==='refresh'){
   const refreshed=await extendToken(p,token,{refresh:true,fetcher,now});
   await saveToken(refreshed);token=refreshed.token; // Persist rotation before any media call.
  }
  const me=await identity(p,token,fetcher);if(me.id!==connection.user_id)throw Error('wrong_account');
  const posts=await validatePublic(await fetchPosts(p,token,me.id,fetcher,now));
  await savePosts(posts,new Date(now).toISOString());return {platform:p,ok:true,count:posts.length};
 }catch(error){
  const code=['reconnect_required','wrong_account','professional_required'].includes(error.message)?'reconnect_required':error.message==='rate_limited'?'rate_limited':'upstream_unavailable';
  await setFailure(code);return {platform:p,ok:false,error:code};
 }
}
