import {config,respond,rpc,originAllowed} from '../_shared/server.ts';
import {verifiedIdentity,requireAdmin} from '../_shared/identity.ts';
import {authorizeURL,exchangeCode,stateHash} from '../_shared/meta-oauth.mjs';

// Owner-only connect endpoint; no client secret, token, code or profile is echoed or logged.
Deno.serve(async req=>{
 const c=config(false),u=new URL(req.url),match=u.pathname.match(/\/social-oauth\/(instagram|threads)\/(start|callback)$/);
 const origin=c.ALLOWED_ORIGIN;
 if(req.method==='OPTIONS')return originAllowed(req,c)?new Response(null,{status:204,headers:{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'authorization, apikey, content-type','Access-Control-Allow-Methods':'POST, GET, OPTIONS'}}):respond('',403,{error:'forbidden'});
 if(!match)return respond('',404,{error:'not_found'});
 const [,platform,action]=match,prefix=platform.toUpperCase(),clientId=Deno.env.get(prefix+'_APP_ID')||'',secret=Deno.env.get(prefix+'_APP_SECRET')||'';
 if(Deno.env.get('META_OAUTH_ENABLED')!=='true'||!clientId||!secret)return respond(origin,503,{error:'not_connected'});
 const redirect=c.SUPABASE_URL+'/functions/v1/social-oauth/'+platform+'/callback';
 const call=(name:string,args:unknown)=>rpc(name,args,c);
 try{
  if(action==='start'){
   if(req.method!=='POST'||!originAllowed(req,c))return respond('',403,{error:'forbidden'});
   const actor=await verifiedIdentity(req,c);await requireAdmin(actor,c);
   const state=Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');
   const url=authorizeURL(platform,{clientId,redirect,state});
   await call('social_oauth_begin',{p_hash:await stateHash(state),p_platform:platform,p_actor:actor.id,p_session:actor.sessionId,p_aal:actor.aal});
   return respond(origin,200,{url});
  }
  if(req.method!=='GET')return respond('',405,{error:'method_not_allowed'});
  const state=u.searchParams.get('state')||'';if(!/^[a-f0-9]{64}$/.test(state))throw Error('invalid_state');
  const hash=await stateHash(state);if(!await call('social_oauth_consume',{p_hash:hash,p_platform:platform}))throw Error('invalid_state');
  if(u.searchParams.has('error'))throw Error('cancelled');
  const t=await exchangeCode(platform,{clientId,secret,redirect,code:u.searchParams.get('code')});
  await call('social_oauth_complete',{p_hash:hash,p_platform:platform,p_user:t.me.id,p_token:t.token,p_issued:t.issued_at,p_expires:t.expires_at});
  const back=new URL(Deno.env.get('META_ADMIN_RETURN_URL')||origin+'/community/admin.html');
  if(back.origin!==origin)throw Error('invalid_return');back.search='';back.hash='social=connected';
  return new Response(null,{status:303,headers:{Location:back.href,'Cache-Control':'no-store','Referrer-Policy':'no-referrer'}});
 }catch{return new Response('연결을 완료하지 못했습니다. 관리자 화면에서 다시 연결해 주세요.',{status:400,headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'"}});}
});
