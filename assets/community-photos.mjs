import {imageHeader} from './image-input.mjs';
// Local phone originals are bounded before decoding; the server limits stay unchanged.
export const PHOTO_INPUT_LIMITS=Object.freeze({bytes:20971520,pixels:24000000,side:8192});

async function preparePhoto(file){
 imageHeader(new Uint8Array(await file.arrayBuffer()),PHOTO_INPUT_LIMITS);
 const bitmap=await createImageBitmap(file,{imageOrientation:'from-image'});
 let blob;
 try{
  const scale=Math.min(1,1600/Math.max(bitmap.width,bitmap.height)),canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
  canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);
  blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',.82));
 }finally{bitmap.close();}
 if(!blob||blob.size>2097152)throw Error('invalid_image');
 imageHeader(new Uint8Array(await blob.arrayBuffer()));
 return {id:crypto.randomUUID(),blob,url:URL.createObjectURL(blob),uploaded:false,done:false};
}

// A rejected batch must not leave invisible photos attached to the form.
export async function preparePhotoBatch(files,existingCount=0,{prepare=preparePhoto,revoke=url=>URL.revokeObjectURL(url)}={}){
 const batch=[...files],prepared=[];
 if(existingCount+batch.length>5)throw Error('image_limit');
 for(const file of batch)if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>PHOTO_INPUT_LIMITS.bytes)throw Error('invalid_file');
 try{for(const file of batch)prepared.push(await prepare(file));return prepared;}
 catch(error){for(const photo of prepared)revoke(photo.url);throw error;}
}

// Mark upload completion only after a server response; processing retries reuse it.
export async function submitPhoto(api,post,photo,signal,onProgress=()=>{}){
 if(photo.done)return;
 try{
  if(!photo.uploaded){photo.attempted=true;photo.phase='uploading';onProgress();await api.uploadOriginal(post,photo.blob,photo.id,signal);photo.uploaded=true;}
  photo.phase='processing';onProgress();await api.processImage(photo.id,signal);photo.done=true;
 }finally{photo.phase='';onProgress();}
}
