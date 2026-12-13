// Deno Edge runtime; no third-party SDK, no logging of JWTs or content.
export function config(requireEnabled=true){
 const names=['SUPABASE_URL','SUPABASE_ANON_KEY','SUPABASE_SERVICE_ROLE_KEY','TURNSTILE_SECRET_KEY','ALLOWED_ORIGIN','CAPTCHA_HOSTNAME'];
 const values=Object.fromEntries(names.map(n=>[n,Deno.env.get(n)||'']));
 if((requireEnabled&&Deno.env.get('COMMUNITY_ENABLED')!=='true')||Object.values(values).some(v=>!v||/YOUR_|SERVER_ONLY/.test(v)))throw Error('not_connected');
 return values;
}
export function headers(origin:string){return {'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'authorization, apikey, content-type, x-captcha-token',
 'Access-Control-Allow-Methods':'POST, GET, OPTIONS','Vary':'Origin','Cache-Control':'no-store','Content-Type':'application/json','X-Content-Type-Options':'nosniff'};}
export function respond(origin:string,status:number,data:unknown){return new Response(JSON.stringify(data),{status,headers:headers(origin)});}
export function originAllowed(req:Request,c:Record<string,string>){return req.headers.get('origin')===c.ALLOWED_ORIGIN;}
export async function actor(req:Request,c:Record<string,string>){
 const authorization=req.headers.get('authorization')||'';
 if(!/^Bearer [A-Za-z0-9_.-]+$/.test(authorization))throw Error('unauthorized');
 const r=await fetch(c.SUPABASE_URL+'/auth/v1/user',{headers:{apikey:c.SUPABASE_ANON_KEY,authorization},signal:AbortSignal.timeout(8000)});
 if(!r.ok)throw Error('unauthorized');const user=await r.json();if(!user.id)throw Error('unauthorized');return user.id as string;
}
export async function captcha(token:string,c:Record<string,string>){
 if(!token||token.length>2048)throw Error('captcha_required');
 const r=await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify',{method:'POST',body:new URLSearchParams({secret:c.TURNSTILE_SECRET_KEY,response:token}),signal:AbortSignal.timeout(8000)});
 const result=await r.json();if(!r.ok||!result.success||result.hostname!==c.CAPTCHA_HOSTNAME||result.action!=='community')throw Error('captcha_failed');
}
export async function rpc(name:string,args:unknown,c:Record<string,string>){
 const r=await fetch(c.SUPABASE_URL+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:c.SUPABASE_SERVICE_ROLE_KEY,authorization:'Bearer '+c.SUPABASE_SERVICE_ROLE_KEY,'Content-Type':'application/json'},body:JSON.stringify(args),signal:AbortSignal.timeout(10000)});
 if(!r.ok){const error=await r.json().catch(()=>({}));const safe=['rate_limited','duplicate_post','forbidden','not_found','consent_required','image_limit','image_not_processed','idempotency_conflict','revision_conflict','feature_disabled','storage_limit','processing_unavailable'];
 throw Error(safe.includes(error.message)?error.message:'write_rejected');}return r.status===204?null:r.json();
}
export function failure(origin:string,e:unknown){const message=e instanceof Error?e.message:'';const statuses:Record<string,number>={not_connected:503,unauthorized:401,forbidden:403,not_found:404,rate_limited:429,too_large:413,duplicate_post:409,idempotency_conflict:409,revision_conflict:409};
 const safe=['not_connected','unauthorized','forbidden','not_found','rate_limited','too_large','duplicate_post','idempotency_conflict','captcha_required','captcha_failed','invalid_request','invalid_fields','image_limit','invalid_file','image_not_processed','revision_conflict','feature_disabled','storage_limit','processing_unavailable'];
 return respond(origin,statuses[message]||400,{error:safe.includes(message)?message:'request_rejected'});}
