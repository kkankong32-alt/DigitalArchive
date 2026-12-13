/* One GA4 configuration per document. Local previews do not transmit analytics. */
(function(){
  const id='G-DC7N6KQBG0';
  const url=new URL(location.href);
  const local=['localhost','127.0.0.1','[::1]',''].includes(url.hostname);
  window['ga-disable-'+id]=local;
  window.dataLayer=window.dataLayer||[];
  window.gtag=window.gtag||function(){window.dataLayer.push(arguments);};
  // Only known incoming campaign sources are retained. No raw query is sent.
  const source=url.searchParams.get('utm_source');
  const campaign=['youtube','instagram','threads'].includes(source)?{campaign_source:source,campaign_medium:'social'}:{};
  if(url.search) {url.search='';history.replaceState(history.state,'',url.pathname+url.hash);}
  let referrer='';
  try { const r=new URL(document.referrer);referrer=r.origin+r.pathname; } catch {}
  gtag('js',new Date());
  gtag('config',id,{send_page_view:false,page_location:url.origin+url.pathname,page_referrer:referrer,...campaign});
  if(!local) gtag('event','page_view',{send_to:id,page_location:url.origin+url.pathname,page_referrer:referrer});
})();
