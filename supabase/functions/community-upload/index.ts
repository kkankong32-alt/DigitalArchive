import {config,headers,respond,originAllowed,captcha,rpc,failure} from '../_shared/server.ts';
import {verifiedIdentity,requireOwner} from '../_shared/identity.ts';
import {limitedBody,UUID} from '../_shared/validation.mjs';
import {imageHeader} from '../_shared/image-safety.mjs';
Deno.serve(async req=>{
 let origin='';try{
  const c=config();origin=c.ALLOWED_ORIGIN;if(!originAllowed(req,c))return respond(origin,403,{error:'forbidden'});
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers:headers(origin)});
  if(req.method!=='POST')return respond(origin,405,{error:'method_not_allowed'});
  if(Deno.env.get('IMAGE_PROCESSOR_VERIFIED')!=='true')return respond(origin,503,{error:'photos_disabled'});
  const who=await verifiedIdentity(req,c);await captcha(req.headers.get('x-captcha-token')||'',c);
  const url=new URL(req.url),post=url.searchParams.get('post')||'',image=url.searchParams.get('image')||'';
  if(!UUID.test(post)||!UUID.test(image))throw Error('invalid_request');await requireOwner(who,c,'community_posts',post);
  const bytes=await limitedBody(req,5242880),{mime}=imageHeader(bytes);
  const reserved=await rpc('community_reserve_image',{p_actor:who.id,p_post:post,p_image:image,p_mime:mime,p_size:bytes.length},c);
  const endpoint=c.SUPABASE_URL+'/storage/v1/object/community-originals/'+reserved.key;
  const auth={apikey:c.SUPABASE_SERVICE_ROLE_KEY,authorization:'Bearer '+c.SUPABASE_SERVICE_ROLE_KEY};
  const r=await fetch(endpoint,{method:'POST',headers:{...auth,'Content-Type':mime,'x-upsert':'false'},body:bytes,signal:AbortSignal.timeout(20000)});
  if(!r.ok){
   // A lost success response may be retried with the same id, but different bytes must never overwrite it.
   if(!reserved.already_reserved)throw Error('upload_failed');
   const previous=await fetch(endpoint,{headers:auth,signal:AbortSignal.timeout(10000)});if(!previous.ok)throw Error('upload_failed');
   const old=await limitedBody(previous,5242880);
   const hash=async(b:Uint8Array)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b))).join(',');
   if(await hash(old)!==await hash(bytes))throw Error('idempotency_conflict');
  }
  const result=await rpc('community_upload_completed',{p_actor:who.id,p_image:image},c);
  if(!result.accepted)throw Error('not_found');
  return respond(origin,201,{id:image,status:'private_quarantine',public:false});
 }catch(e){return failure(origin,e);}
});
