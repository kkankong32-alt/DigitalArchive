import {config,headers,respond,originAllowed,captcha,rpc,failure} from '../_shared/server.ts';
import {verifiedIdentity,requireAdmin,requireOwner} from '../_shared/identity.ts';
import {limitedBody,validateEnvelope} from '../_shared/validation.mjs';
Deno.serve(async req=>{
 let origin='';try{
  const c=config();origin=c.ALLOWED_ORIGIN;if(!originAllowed(req,c))return respond(origin,403,{error:'forbidden'});
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers:headers(origin)});
  if(req.method!=='POST')return respond(origin,405,{error:'method_not_allowed'});
  const who=await verifiedIdentity(req,c);const input=validateEnvelope(JSON.parse(new TextDecoder().decode(await limitedBody(req,32768))));
  if(['moderate_post','moderate_comment','moderate_image','answer_question','merge_idea','resolve_report','settings'].includes(input.action)||(input.action==='create_post'&&input.payload.category==='news'))await requireAdmin(who,c);
  if(['edit_post','delete_post'].includes(input.action))await requireOwner(who,c,'community_posts',input.payload.id);
  if(['edit_comment','delete_comment'].includes(input.action))await requireOwner(who,c,'community_comments',input.payload.id);
  if(['image_delete','image_reorder'].includes(input.action))await requireOwner(who,c,'community_posts',input.payload.post_id);
  await captcha(req.headers.get('x-captcha-token')||'',c);
  const result=await rpc('community_gateway_write',{p_actor:who.id,p_action:input.action,p_payload:{...input.payload,_server_aal:who.aal,_server_anonymous:who.anonymous,_server_session_id:who.sessionId},p_request_id:input.requestId},c);
  return respond(origin,200,result);
 }catch(e){return failure(origin,e);}
});
