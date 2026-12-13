import {config,headers,respond,originAllowed,captcha,rpc,failure} from '../_shared/server.ts';
import {verifiedIdentity,publicSettings} from '../_shared/identity.ts';
import {UUID,limitedBody} from '../_shared/validation.mjs';
Deno.serve(async req=>{
 let origin='',claim:any,c:any,image='';let stored=false;
 try{
  c=config();origin=c.ALLOWED_ORIGIN;if(!originAllowed(req,c))return respond(origin,403,{error:'forbidden'});
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers:headers(origin)});
  if(req.method!=='POST')return respond(origin,405,{error:'method_not_allowed'});
  if(Deno.env.get('IMAGE_PROCESSOR_VERIFIED')!=='true')return respond(origin,503,{error:'photos_disabled'});
  const who=await verifiedIdentity(req,c);await captcha(req.headers.get('x-captcha-token')||'',c);
  const input=JSON.parse(new TextDecoder().decode(await limitedBody(req,1024)));image=input.image;
  if(!UUID.test(image))throw Error('invalid_request');const flags=await publicSettings(c);if(!flags.enabled||!flags.photos)throw Error('feature_disabled');
  claim=await rpc('community_claim_image',{p_actor:who.id,p_image:image},c);if(claim.already_processed)return respond(origin,200,{id:image,status:'pending_review'});
  const auth={apikey:c.SUPABASE_SERVICE_ROLE_KEY,authorization:'Bearer '+c.SUPABASE_SERVICE_ROLE_KEY};
  const raw=await fetch(c.SUPABASE_URL+'/storage/v1/object/community-originals/'+claim.key,{headers:auth,signal:AbortSignal.timeout(10000)});if(!raw.ok)throw Error('source_unavailable');
  const bytes=await limitedBody(raw,5242880);if(bytes.length!==claim.bytes)throw Error('invalid_image');
  const {processImage}=await import('./processor.ts');const result=await processImage(bytes);
  const sha=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',result.bytes))).map(b=>b.toString(16).padStart(2,'0')).join('');
  const target=c.SUPABASE_URL+'/storage/v1/object/community-reviewed/'+image+'.webp';
  const upload=await fetch(target,{method:'POST',headers:{...auth,'Content-Type':'image/webp','x-upsert':'false'},body:result.bytes,signal:AbortSignal.timeout(10000)});
  if(!upload.ok){const previous=await fetch(target,{headers:auth,signal:AbortSignal.timeout(10000)});if(!previous.ok)throw Error('derivative_upload_failed');const previousBytes=await limitedBody(previous,2097152);const previousSha=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',previousBytes))).map(b=>b.toString(16).padStart(2,'0')).join('');if(previousSha!==sha)throw Error('derivative_conflict');}stored=true;
  await rpc('community_finish_image',{p_image:image,p_claim:claim.claim,p_sha:sha,p_bytes:result.bytes.length},c);
  return respond(origin,200,{id:image,status:'pending_review',width:result.width,height:result.height,public:false});
 }catch(e){
  if(claim?.claim&&c){
   await rpc('community_finish_image',{p_image:image,p_claim:claim.claim,p_sha:null,p_bytes:0,p_error:'processing_failed'},c).catch(()=>{});
   // Queue a late derivative even when deletion already completed during processing.
   if(stored)await rpc('community_orphan_derivative',{p_image:image,p_claim:claim.claim},c).catch(()=>{});
  }
  return failure(origin,e);
 }
});
