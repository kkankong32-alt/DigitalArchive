import test from 'node:test';
import assert from 'node:assert/strict';
import {submissionFailureState,previewPhotoState,storedPhotoState,storedPostState} from '../assets/community-save-state.mjs';
import {submitPhoto} from '../assets/community-photos.mjs';

test('A failed edit cannot use the existing post id as proof the current body was saved',()=>{
 const state=submissionFailureState({bodyConfirmed:false,hasPrevious:true});
 assert.equal(state.title,'저장 확인 필요');assert.match(state.detail,/이번 수정 내용의 저장은 확인되지/);assert.doesNotMatch(state.title,/저장 완료/);
});
test('A lost create response is uncertain rather than falsely claiming success or absence',()=>{
 const state=submissionFailureState({bodyConfirmed:false});
 assert.equal(state.title,'저장 확인 필요');assert.match(state.detail,/다시 시도하거나 나의 제출 내역/);
});
test('Partial photo processing and an unconfirmed order have different recovery states',()=>{
 const photos=[{done:true},{uploaded:true,done:false}];
 assert.match(submissionFailureState({bodyConfirmed:true,photos,phase:'photos'}).title,/부분 저장/);
 assert.match(submissionFailureState({bodyConfirmed:true,photos,phase:'photos'}).detail,/2장 중 1장/);
 photos[1].done=true;
 assert.match(submissionFailureState({bodyConfirmed:true,photos,phase:'order'}).title,/순서 확인 필요/);
});
test('Photo progress never reports saved before upload acknowledgement or complete before processing acknowledgement',async()=>{
 let acceptUpload,acceptProcessing;const upload=new Promise(r=>acceptUpload=r),processing=new Promise(r=>acceptProcessing=r);
 const photo={id:'fixture',blob:new Blob(['fixture']),uploaded:false,done:false},states=[];
 const pending=submitPhoto({uploadOriginal:()=>upload,processImage:()=>processing},'post',photo,undefined,()=>states.push(previewPhotoState(photo)));
 assert.equal(states.at(-1),'사진 저장 중');assert.equal(photo.uploaded,false);
 acceptUpload();await new Promise(r=>setImmediate(r));assert.equal(photo.uploaded,true);assert.equal(photo.done,false);assert.equal(states.at(-1),'원본 저장 완료 · 사진 처리 중');
 acceptProcessing();await pending;assert.equal(states.at(-1),'저장·처리 완료 · 검수 대기');
});
test('Photo approval is not presented as public when the parent post is hidden or pending',()=>{
 for(const post of ['pending','hidden','rejected'])assert.match(storedPhotoState({processing_status:'processed',moderation_status:'approved'},post),/글은 비공개/);
 assert.match(storedPhotoState({processing_status:'processed',moderation_status:'approved'},'published'),/공개 승인/);
 assert.equal(storedPostState('pending'),'저장 완료 · 검수 대기');assert.equal(storedPostState('published'),'저장 완료 · 공개');assert.equal(storedPostState('deleted'),'삭제됨');
});
