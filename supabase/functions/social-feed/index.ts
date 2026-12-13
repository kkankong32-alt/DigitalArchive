import {createFeedService} from './feed.mjs';
import {config,rpc} from '../_shared/server.ts';
import {persistentYouTube} from './persistent.mjs';
const feed=createFeedService();
// Public read-only feed; own publishable-key check, no JWT required and no user data queried.
Deno.serve(async req=>{
 const origin=req.headers.get('origin')||'',allowed=Deno.env.get('ALLOWED_ORIGIN')||'';
 const headers={'Content-Type':'application/json; charset=utf-8','Access-Control-Allow-Origin':allowed,'Access-Control-Allow-Headers':'apikey','Access-Control-Allow-Methods':'GET, OPTIONS','Vary':'Origin','X-Content-Type-Options':'nosniff','Cache-Control':'no-store'};
 const reply=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers});
 if(origin!==allowed)return reply({error:'forbidden'},403);
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(req.method!=='GET')return reply({error:'method_not_allowed'},405);
 let publicKeys:string[]=[];try{publicKeys=Object.values(JSON.parse(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS')||'{}'));}catch{}
 if(!publicKeys.includes(req.headers.get('apikey')||''))return reply({error:'unauthorized'},401);
 const serverCall=(name:string,args:unknown={})=>rpc(name,args,config(false));
 const [youtube,meta]=await Promise.allSettled([persistentYouTube(feed,serverCall),Promise.resolve().then(()=>serverCall('social_server_feed'))]);
 const unavailable={state:'unavailable',checkedAt:null,posts:[]};
 const platforms={youtube:youtube.status==='fulfilled'?{state:youtube.value.stale?'stale':'connected',checkedAt:youtube.value.checkedAt,posts:youtube.value.posts}:unavailable,
  instagram:meta.status==='fulfilled'?meta.value.instagram:unavailable,threads:meta.status==='fulfilled'?meta.value.threads:unavailable};
 if(youtube.status==='rejected'&&meta.status==='rejected')return reply({error:'feed_unavailable'},503);
 return reply({source:'social-official-feeds-v2',checkedAt:new Date().toISOString(),platforms});
});
