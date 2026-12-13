import {config,respond,rpc,failure} from '../_shared/server.ts';
import {UUID} from '../_shared/validation.mjs';
Deno.serve(async req=>{
 let origin='';try{
  const c=config();origin=c.ALLOWED_ORIGIN;
  if(Deno.env.get('COMMUNITY_MEDIA_ENABLED')!=='true')return respond(origin,503,{error:'media_not_ready'});
  if(req.method!=='GET')return respond(origin,405,{error:'method_not_allowed'});
  const id=new URL(req.url).searchParams.get('id')||'';if(!UUID.test(id))return respond(origin,404,{error:'not_found'});
  const key=await rpc('community_approved_image_key',{p_image:id},c);if(!key)return respond(origin,404,{error:'not_found'});
  const r=await fetch(c.SUPABASE_URL+'/storage/v1/object/authenticated/community-reviewed/'+key,{headers:{apikey:c.SUPABASE_SERVICE_ROLE_KEY,authorization:'Bearer '+c.SUPABASE_SERVICE_ROLE_KEY},signal:AbortSignal.timeout(8000)});
  if(!r.ok)return respond(origin,404,{error:'not_found'});
  return new Response(r.body,{status:200,headers:{'Content-Type':'image/webp','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Access-Control-Allow-Origin':origin}});
 }catch(e){return failure(origin,e);}
});
