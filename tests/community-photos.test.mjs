import test from 'node:test';
import assert from 'node:assert/strict';
import {preparePhotoBatch,submitPhoto,PHOTO_INPUT_LIMITS} from '../assets/community-photos.mjs';
import {imageHeader} from '../assets/image-input.mjs';
const file={type:'image/png',size:100};
test('Phone source bounds allow 12MP locally while the server-sized default remains strict',()=>{
 const jpeg=(w,h)=>{const b=new Uint8Array([255,216,255,192,0,17,8,0,0,0,0,3,1,17,0,2,17,0,3,17,0,255,217]);const v=new DataView(b.buffer);v.setUint16(7,h);v.setUint16(9,w);return b;};
 assert.deepEqual(imageHeader(jpeg(4032,3024),PHOTO_INPUT_LIMITS),{mime:'image/jpeg',width:4032,height:3024});
 assert.throws(()=>imageHeader(jpeg(4032,3024)),/image_dimensions_exceeded/);
 assert.throws(()=>imageHeader(jpeg(6000,5000),PHOTO_INPUT_LIMITS),/image_dimensions_exceeded/);
 assert.throws(()=>imageHeader(jpeg(9000,100),PHOTO_INPUT_LIMITS),/image_dimensions_exceeded/);
});
test('Over-limit phone files are rejected before decoding',async()=>{
 let called=false;await assert.rejects(preparePhotoBatch([{type:'image/jpeg',size:20*1024*1024+1}],0,{prepare:async()=>{called=true;}}),/invalid_file/);assert.equal(called,false);
});
test('Mixed invalid selections are rejected without creating any hidden attachment',async()=>{
 let prepared=0;await assert.rejects(preparePhotoBatch([file,{type:'image/svg+xml',size:100}],0,{prepare:async()=>{prepared++;}}),/invalid_file/);assert.equal(prepared,0);
});
test('A decode failure discards every preview created in that batch',async()=>{
 let prepared=0;const released=[];await assert.rejects(preparePhotoBatch([file,file],0,{prepare:async()=>{if(prepared++)throw Error('invalid_image');return {url:'blob:synthetic-preview'};},revoke:url=>released.push(url)}),/invalid_image/);assert.deepEqual(released,['blob:synthetic-preview']);
});
test('The five-photo limit includes existing images before allocation',async()=>{
 let called=false;await assert.rejects(preparePhotoBatch([file,file],4,{prepare:async()=>{called=true;}}),/image_limit/);assert.equal(called,false);
});
test('Processing failure retries just processing, then further retries are a no-op',async()=>{
 const photo={id:'fixture',blob:new Blob(['fixture']),uploaded:false,done:false};let uploads=0,processes=0;const api={uploadOriginal:async()=>uploads++,processImage:async()=>{if(++processes===1)throw Error('captcha_failed');}};
 await assert.rejects(submitPhoto(api,'post',photo),/captcha_failed/);assert.equal(photo.uploaded,true);assert.equal(photo.done,false);
 await submitPhoto(api,'post',photo);await submitPhoto(api,'post',photo);assert.equal(uploads,1);assert.equal(processes,2);assert.equal(photo.done,true);
});
test('An uncertain upload remains retryable with the same id and can be removed',async()=>{
 const photo={id:'same-id',blob:new Blob(['fixture']),uploaded:false,done:false};const ids=[];let processed=0;const api={uploadOriginal:async(post,blob,id)=>{ids.push(id);if(ids.length===1)throw Error('network');},processImage:async()=>processed++};
 await assert.rejects(submitPhoto(api,'post',photo),/network/);assert.equal(photo.attempted,true);assert.equal(photo.uploaded,false);assert.equal(processed,0);
 await submitPhoto(api,'post',photo);assert.deepEqual(ids,['same-id','same-id']);assert.equal(processed,1);
});
