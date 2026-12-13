export async function verifiedIdentity(req:Request,c:Record<string,string>){
 const authorization=req.headers.get('authorization')||'';
 if(!/^Bearer [A-Za-z0-9_.-]+$/.test(authorization))throw Error('unauthorized');
 const response=await fetch(c.SUPABASE_URL+'/auth/v1/user',{headers:{apikey:c.SUPABASE_ANON_KEY,authorization},signal:AbortSignal.timeout(8000)});
 if(!response.ok)throw Error('unauthorized');const user=await response.json();
 // Decode claims only after this exact token was validated by the official Auth endpoint.
 let claims;try{const part=authorization.slice(7).split('.')[1].replace(/-/g,'+').replace(/_/g,'/');claims=JSON.parse(atob(part.padEnd(Math.ceil(part.length/4)*4,'=')));}catch{throw Error('unauthorized');}
 if(!user.id||claims.sub!==user.id||!Number.isFinite(claims.exp)||claims.exp*1000<=Date.now())throw Error('unauthorized');
 const sessionId=typeof claims.session_id==='string'&&/^[0-9a-f-]{36}$/i.test(claims.session_id)?claims.session_id:null;
 return {id:user.id,aal:claims.aal||'aal1',anonymous:user.is_anonymous!==false,sessionId,authorization};
}
export async function requireAdmin(identity:Awaited<ReturnType<typeof verifiedIdentity>>,c:Record<string,string>){
 if(identity.anonymous)throw Error('forbidden');
 // The database checks either existing AAL2 or the explicitly enabled owner Google session.
 const r=await fetch(c.SUPABASE_URL+'/rest/v1/rpc/community_is_admin',{method:'POST',headers:{apikey:c.SUPABASE_ANON_KEY,authorization:identity.authorization,'Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(8000)});
 if(!r.ok||await r.json()!==true)throw Error('forbidden');
}
export async function requireOwner(identity:Awaited<ReturnType<typeof verifiedIdentity>>,c:Record<string,string>,table:string,id:string){
 if(!['community_posts','community_comments'].includes(table)||!/^[0-9a-f-]{36}$/i.test(id))throw Error('invalid_request');
 const r=await fetch(c.SUPABASE_URL+'/rest/v1/'+table+'?id=eq.'+id+'&select=author_id',{headers:{apikey:c.SUPABASE_ANON_KEY,authorization:identity.authorization},signal:AbortSignal.timeout(8000)});
 if(!r.ok)throw Error('forbidden');const rows=await r.json();if(rows.length!==1||rows[0].author_id!==identity.id)throw Error('forbidden');
}
export async function publicSettings(c:Record<string,string>){
 const r=await fetch(c.SUPABASE_URL+'/rest/v1/rpc/community_public_settings',{method:'POST',headers:{apikey:c.SUPABASE_ANON_KEY,'Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(8000)});
 if(!r.ok)throw Error('not_connected');return r.json();
}
