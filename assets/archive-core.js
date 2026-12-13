(function(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ArchiveCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function() {
  'use strict';
  const publicItems = items => items.filter(t => t.visibility === 'public' && t.status === 'published');
  const normalize = text => String(text ?? '').normalize('NFKC').toLowerCase().replace(/[\p{P}\p{S}\s]+/gu, '');
  const collectionName = (t, site) => site.collections[t.collection]?.title || t.collection;
  function searchable(t, site) {
    const yearTerms = t.grades.flatMap(g => [`${g}학년`, ...[t.semester].filter(Boolean).map(s => `${g}-${s}`)]);
    return normalize([t.title,t.subtitle,t.description,...t.aliases,...t.subjects,...yearTerms,
      t.semester ? `${t.semester}학기` : '',...t.units.flatMap(u => [u.name,u.number ? `${u.number}단원` : '']),
      t.curriculumLabel,t.kind,...t.tags,collectionName(t,site),
      t.resources.some(r=>['teacher-page','download'].includes(r.type))?'교사용 자료':'',
      ...t.resources.flatMap(r=>[r.title,r.format])].join(' '));
  }
  function matches(t, query, site) {
    const haystack = searchable(t, site);
    return query.trim().split(/\s+/).filter(Boolean).every(s => haystack.includes(normalize(s)));
  }
  function select(items, state, site) {
    return publicItems(items).filter(t => (!state.collection || t.collection === state.collection) &&
      (!state.subject || t.subjects.includes(state.subject)) && (!state.kind || t.kind === state.kind) &&
      (!state.grade || t.grades.includes(Number(state.grade))) && matches(t,state.query || '',site));
  }
  function facets(items, site) {
    const publicData = publicItems(items);
    const values = (key, array) => [...new Set(publicData.flatMap(t => array ? t[key] : [t[key]]))].filter(Boolean)
      .map(value => ({value,label:key==='collection' ? site.collections[value]?.title || value : value,
        count:publicData.filter(t => array ? t[key].includes(value) : t[key]===value).length}));
    return {collection:values('collection'),subject:values('subjects',true),kind:values('kind')};
  }
  const verifiedAwards = t => t.awards.filter(a => a.verification === 'verified' && a.source);
  const validDate = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0,10)===v;
  function updates(items, now = new Date()) {
    return publicItems(items).map(t => ({item:t,date:t.updatedAt || t.createdAt})).filter(v => validDate(v.date) && new Date(v.date)<=now)
      .sort((a,b)=>b.date.localeCompare(a.date));
  }
  function isNew(t, now = new Date()) {
    const date=t.createdAt;
    return validDate(date) && now-new Date(date)>=0 && now-new Date(date)<30*86400000;
  }
  function related(t, items) {
    return publicItems(items).filter(p=>p.id!==t.id).map(p=>({item:p,score:(p.collection===t.collection?1:0)+
      p.subjects.filter(s=>t.subjects.includes(s)).length*3+(p.kind===t.kind?2:0)}))
      .filter(p=>p.score>0).sort((a,b)=>b.score-a.score).slice(0,3).map(p=>p.item);
  }
  return {publicItems,normalize,collectionName,matches,select,facets,verifiedAwards,validDate,updates,isNew,related};
});
