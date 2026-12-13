// Preserve only known community route values before the unchanged analytics bootstrap removes queries.
// The route lives in the fragment and is excluded from GA page_location.
(function(){
 const source=new URLSearchParams(location.search),safe=new URLSearchParams();
 for(const [key,value] of source){
  if(key==='view'&&['write','mine','post','stats'].includes(value)||key==='category'&&['review','question','idea','news'].includes(value)||
   key==='content'&&/^[a-z0-9-]{1,80}$/.test(value)||['id','submitted'].includes(key)&&/^[a-f0-9-]{36}$/i.test(value))safe.set(key,value);
 }
 if(safe.size)history.replaceState(history.state,'',location.pathname+'#?'+safe);
})();
