export const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const ACTIONS=new Set(['create_post','edit_post','delete_post','create_comment','edit_comment','delete_comment','react','report',
 'moderate_post','answer_question','merge_idea','moderate_comment','resolve_report','moderate_image','settings','image_delete','image_reorder']);
export function inspectMagic(bytes){
 if(bytes.length>=8&&[137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v))return'image/png';
 if(bytes.length>=3&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255)return'image/jpeg';
 if(bytes.length>=12&&String.fromCharCode(...bytes.slice(0,4))==='RIFF'&&String.fromCharCode(...bytes.slice(8,12))==='WEBP')return'image/webp';
 return null;
}
export function validateEnvelope(v){
 if(!v||!ACTIONS.has(v.action)||!UUID.test(v.requestId)||!v.payload||Array.isArray(v.payload)||typeof v.payload!=='object')throw Error('invalid_request');
 // No actor/role may be supplied by the client; the verified access token provides identity.
 if(Object.keys(v.payload).some(k=>['actor_id','author_id','is_admin'].includes(k)||k.startsWith('_server_')))throw Error('invalid_fields');
 return v;
}
export async function limitedBody(req,limit){
 if(Number(req.headers.get('content-length')||0)>limit)throw Error('too_large');
 const reader=req.body?.getReader();if(!reader)return new Uint8Array();let total=0;const chunks=[];
 while(true){const {value,done}=await reader.read();if(done)break;total+=value.length;if(total>limit){await reader.cancel();throw Error('too_large');}chunks.push(value);}
 const result=new Uint8Array(total);let offset=0;for(const b of chunks){result.set(b,offset);offset+=b.length;}return result;
}
