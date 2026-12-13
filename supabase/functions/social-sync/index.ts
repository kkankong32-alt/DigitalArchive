import {config,respond,rpc,failure} from '../_shared/server.ts';
import {authorizeJob} from '../_shared/job-auth.mjs';
import {identity,extendToken,syncConnection,publicEmbeds} from '../_shared/meta-client.mjs';

// Disabled until app registration, owner consent and server-only credentials are ready.
Deno.serve(async req=>{try{
 if(Deno.env.get('META_SYNC_ENABLED')!=='true')return respond('',503,{error:'not_connected'});
 const c=config(false),call=(name:string,args:unknown={})=>rpc(name,args,c);
 if(!await authorizeJob(req,'social-sync',call))return respond('',403,{error:'forbidden'});
 let connections=await call('social_server_connections'),bootstrapFailures=0;
 for(const platform of ['instagram','threads']){
  if(connections.some(x=>x.platform===platform))continue; // Revocation never silently re-authorizes.
  const prefix=platform.toUpperCase(),token=Deno.env.get(prefix+'_BOOTSTRAP_TOKEN');if(!token)continue;
  try{
   // Prefer a fresh short-lived token from the official app authorization screen.
   const me=await identity(platform,token);
   const longMode=Deno.env.get(prefix+'_BOOTSTRAP_KIND')==='long';
   const expiry=Date.parse(Deno.env.get(prefix+'_TOKEN_EXPIRES_AT')||'');
   if(longMode&&(!Number.isFinite(expiry)||expiry<=Date.now()||expiry>Date.now()+60*86400000))throw Error('invalid_expiry');
   const long=longMode?{token,issued_at:new Date().toISOString(),expires_at:new Date(expiry).toISOString()}:await extendToken(platform,token,{secret:Deno.env.get(prefix+'_APP_SECRET')});
   await call('social_server_token',{p_platform:platform,p_user:me.id,p_token:long.token,p_issued:long.issued_at,p_expires:long.expires_at});
  }catch{bootstrapFailures++;} // No upstream details or credentials returned.
 }
 connections=await call('social_server_connections');const results=[];
 for(const connection of connections.filter(x=>x.state==='connected')){
  const base={p_platform:connection.platform,p_generation:connection.generation};
  results.push(await syncConnection(connection,{
   // Instagram oEmbed uses the Meta app credentials, not the Instagram product ID.
   validatePublic:posts=>publicEmbeds(connection.platform,posts,{appId:Deno.env.get((connection.platform==='instagram'?'META':'THREADS')+'_APP_ID'),appSecret:Deno.env.get((connection.platform==='instagram'?'META':'THREADS')+'_APP_SECRET')}),
   saveToken:t=>call('social_server_token',{...base,p_user:connection.user_id,p_token:t.token,p_issued:t.issued_at,p_expires:t.expires_at}),
   savePosts:posts=>call('social_server_result',{...base,p_posts:posts}),
   setFailure:error=>call('social_server_result',{...base,p_error:error})
  }));
 }
 const failed=bootstrapFailures+results.filter(x=>!x.ok).length;
 await call('community_job_result',{p_name:'social-sync',p_result:{ok:failed===0,processed:results.filter(x=>x.ok).length,failed}});
 return respond('',200,{results,bootstrapFailures});
 }catch(e){return failure('',e);}});
