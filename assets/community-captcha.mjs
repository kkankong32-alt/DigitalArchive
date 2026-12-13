// Tokens remain in memory and are single-use. Never log them or store them in analytics.
let scriptPromise;
export async function loadTurnstile(){
 if(window.turnstile)return window.turnstile;
 if(!scriptPromise)scriptPromise=new Promise((resolve,reject)=>{
  const script=document.createElement('script');script.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';script.async=true;
  let timer;const fail=()=>{clearTimeout(timer);script.remove();scriptPromise=undefined;reject(Error('captcha_unavailable'));};
  timer=setTimeout(fail,20000);script.onerror=fail;
  script.onload=()=>{clearTimeout(timer);if(window.turnstile)resolve(window.turnstile);else fail();};document.head.append(script);
 });
 return scriptPromise;
}
export async function captchaToken(sitekey,{signal}={}){
 if(!sitekey)throw Error('not_connected');signal?.throwIfAborted();
 const turnstile=await loadTurnstile();signal?.throwIfAborted();
 return new Promise((resolve,reject)=>{
  const previous=document.activeElement,d=document.createElement('dialog');d.className='community-captcha';d.setAttribute('aria-labelledby','captcha-title');
  d.innerHTML='<h2 id="captcha-title">자동 입력 방지 확인</h2><p role="status">확인 중입니다. 잠시 기다려 주세요.</p><div></div><button type="button">취소</button>';
  document.body.append(d);d.showModal();let widget,done=false;
  const finish=(token,error)=>{if(done)return;done=true;clearTimeout(timer);signal?.removeEventListener('abort',abort);if(widget!==undefined)turnstile.remove(widget);d.close();d.remove();previous?.focus?.();error?reject(Error(error)):resolve(token);};
  const abort=()=>finish(null,'cancelled'),timer=setTimeout(()=>finish(null,'captcha_timeout'),120000);
  signal?.addEventListener('abort',abort,{once:true});d.querySelector('button').onclick=abort;d.oncancel=event=>{event.preventDefault();abort();};
  try{widget=turnstile.render(d.querySelector('div'),{sitekey,action:'community',language:'ko',theme:'dark',size:'flexible',retry:'never',callback:token=>finish(token),
   'error-callback':code=>{console.warn('Community verification error',String(code).replace(/[^0-9]/g,'').slice(0,6));finish(null,['110200','110100','110110','400020','400070'].includes(String(code))?'captcha_configuration':'captcha_unavailable');return true;},
   'expired-callback':()=>finish(null,'captcha_timeout'),'timeout-callback':()=>finish(null,'captcha_timeout')});
  }catch{finish(null,'captcha_unavailable');}
 });
}
