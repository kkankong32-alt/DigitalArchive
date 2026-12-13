import {config,respond,rpc,failure} from '../_shared/server.ts';
import {authorizeJob} from '../_shared/job-auth.mjs';
Deno.serve(async req=>{try{
 if(Deno.env.get('COMMUNITY_MAINTENANCE_ENABLED')!=='true')return respond('',503,{error:'maintenance_disabled'});
 const c=config(false);if(!await authorizeJob(req,'cleanup',(name,args)=>rpc(name,args,c)))return respond('',403,{error:'forbidden'});
 await rpc('community_cleanup_plan',{},c);const tasks=await rpc('community_cleanup_claim',{},c);let removed=0,failed=0;const deadline=Date.now()+70000;
 for(const q of tasks){if(Date.now()>deadline)break;let ok=false;try{const r=await fetch(c.SUPABASE_URL+'/storage/v1/object/'+q.bucket,{method:'DELETE',headers:{apikey:c.SUPABASE_SERVICE_ROLE_KEY,authorization:'Bearer '+c.SUPABASE_SERVICE_ROLE_KEY,'Content-Type':'application/json'},body:JSON.stringify({prefixes:[q.object_key]}),signal:AbortSignal.timeout(10000)});ok=r.ok||r.status===404;}catch{}
  await rpc('community_cleanup_done',{p_bucket:q.bucket,p_key:q.object_key,p_claim:q.claim,p_ok:ok},c);if(ok)removed++;else failed++;
 }
 await rpc('community_job_result',{p_name:'cleanup',p_result:{ok:failed===0,processed:removed,failed}},c);
 return respond('',200,{removed,failed});
}catch(e){return failure('',e);}});
