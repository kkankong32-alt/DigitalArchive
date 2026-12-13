// Shared last-good cache survives cold starts. All transport/RPC failures are sanitized.
export async function persistentYouTube(load,call,now=Date.now()){
 let cached;try{cached=await call('social_youtube_snapshot');}catch{return load();}
 const age=now-Date.parse(cached?.checkedAt),valid=Array.isArray(cached?.posts)&&cached.posts.length>0&&age>=-300000&&age<7*86400000;
 if(valid&&age<3600000)return {...cached,stale:false};
 let claimed=false;try{claimed=await call('social_youtube_claim');}catch{}
 if(claimed){try{const data=await load();if(!data.stale)await call('social_youtube_store',{p_posts:data.posts,p_checked_at:data.checkedAt});return data;}catch{}}
 if(valid)return {...cached,stale:true};
 throw Error('feed_unavailable');
}
