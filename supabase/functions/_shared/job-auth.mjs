export async function authorizeJob(request,name,rpc){
 if(request.method!=='POST')return false;
 const match=/^Bearer ([a-f0-9]{64})$/.exec(request.headers.get('authorization')||'');
 if(!match)return false;
 const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(match[1])));
 const hash=[...bytes].map(n=>n.toString(16).padStart(2,'0')).join('');
 return await rpc('community_job_authorized',{p_name:name,p_hash:hash})===true;
}
