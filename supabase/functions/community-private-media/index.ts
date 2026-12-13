import {config,headers,respond,originAllowed,rpc,failure} from '../_shared/server.ts';
import {verifiedIdentity} from '../_shared/identity.ts';import {UUID} from '../_shared/validation.mjs';
Deno.serve(async req=>{let origin='';try{
 const c=config();origin=c.ALLOWED_ORIGIN;if(!originAllowed(req,c))return respond(origin,403,{error:'forbidden'});
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers:headers(origin)});if(req.method!=='GET')return respond(origin,405,{error:'method_not_allowed'});
 const who=await verifiedIdentity(req,c),id=new URL(req.url).searchParams.get('id')||'';if(!UUID.test(id))throw Error('invalid_request');
 const key=await rpc('community_private_image_key',{p_actor:who.id,p_image:id,p_aal:who.aal,p_anonymous:who.anonymous,p_session:who.sessionId},c);
 const r=await fetch(c.SUPABASE_URL+'/storage/v1/object/authenticated/community-reviewed/'+key,{headers:{apikey:c.SUPABASE_SERVICE_ROLE_KEY,authorization:'Bearer '+c.SUPABASE_SERVICE_ROLE_KEY},signal:AbortSignal.timeout(10000)});
 if(!r.ok)throw Error('not_found');return new Response(r.body,{headers:{...headers(origin),'Content-Type':'image/webp'}});
}catch(e){return failure(origin,e);}});
