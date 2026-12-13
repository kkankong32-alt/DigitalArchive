import {provider,metaJSON,identity,extendToken} from './meta-client.mjs';
export const stateHash=async state=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(state))),b=>b.toString(16).padStart(2,'0')).join('');
export function authorizeURL(platform,{clientId,redirect,state}){
 const p=provider(platform);if(!/^\d+$/.test(clientId)||!/^https:\/\/[a-z0-9]+\.supabase\.co\/functions\/v1\/social-oauth\/(instagram|threads)\/callback$/.test(redirect)||!redirect.endsWith('/'+platform+'/callback')||!(/^[a-f0-9]{64}$/).test(state))throw Error('not_configured');
 const u=new URL(platform==='instagram'?'https://www.instagram.com/oauth/authorize':'https://threads.com/oauth/authorize');
 for(const [k,v]of Object.entries({client_id:clientId,redirect_uri:redirect,response_type:'code',scope:p.scope,state}))u.searchParams.set(k,v);
 if(platform==='instagram')u.searchParams.set('enable_fb_login','false');return u.href;
}
export async function exchangeCode(platform,{clientId,secret,redirect,code,fetcher=fetch}){
 provider(platform);if(!/^\d+$/.test(clientId)||!secret||typeof code!=='string'||!code||code.length>4096)throw Error('invalid_authorization');
 const url=platform==='instagram'?'https://api.instagram.com/oauth/access_token':'https://graph.threads.com/oauth/access_token';
 const data=await metaJSON(url,{method:'POST',body:new URLSearchParams({client_id:clientId,client_secret:secret,grant_type:'authorization_code',redirect_uri:redirect,code})},fetcher);
 const result=Array.isArray(data.data)?data.data[0]:data;
 if(typeof result?.access_token!=='string'||result.access_token.length<16)throw Error('invalid_authorization');
 if(platform==='instagram'&&result.permissions&&!String(result.permissions).split(',').includes(provider(platform).scope))throw Error('invalid_authorization');
 const me=await identity(platform,result.access_token,fetcher);
 const long=await extendToken(platform,result.access_token,{secret,fetcher});return {me,...long};
}
