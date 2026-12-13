(function(root, factory) {
  const api=factory();
  if(typeof module==='object' && module.exports) module.exports=api;
  else root.ArchiveAnalytics=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const rules={content_view:['content_id','placement'],program_open:['content_id','placement'],quiz_open:['content_id','resource_id'],
    worksheet_open:['content_id','resource_id'],resource_open:['content_id','resource_id','resource_type'],
    video_open:['content_id','video_id','placement'],social_open:['platform','placement'],
    search_use:['result_count'],filter_change:['filter_type','filter_value','result_count']};
  function create({ids,resources,videoIds,filterValues,send,onEvent,local=false}) {
    function emit(name,params={}) {
      if(!rules[name]) return false;
      const safe={};
      for(const key of rules[name]) {
        const v=params[key]; if(v===undefined) continue;
        if(key==='content_id' && ids.includes(v)) safe[key]=v;
        if(key==='resource_id' && resources.includes(v)) safe[key]=v;
        if(key==='video_id' && videoIds.includes(v)) safe[key]=v;
        if(key==='resource_type' && ['quiz','web-worksheet','teacher-page','download'].includes(v)) safe[key]=v;
        if(key==='platform' && ['youtube','instagram','threads','system-share'].includes(v)) safe[key]=v;
        if(key==='placement' && ['detail','library','featured','related','video-library','recommended','profile','share-page'].includes(v)) safe[key]=v;
        if(key==='filter_type' && ['collection','subject','kind','video-group'].includes(v)) safe[key]=v;
        if(key==='filter_value' && filterValues.includes(v)) safe[key]=v;
        if(key==='result_count' && Number.isInteger(v) && v>=0) safe[key]=Math.min(v,100000);
      }
      onEvent?.({event:name,params:safe,mode:local?'local-only':'production'});
      if(!local) { try { send(name,safe); } catch { /* Analytics must never block navigation. */ } }
      return true;
    }
    return {emit};
  }
  return {create,rules};
});
