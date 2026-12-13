// A timeout can lose a successful server response, so do not label it unsaved.
export function submissionFailureState({bodyConfirmed,hasPrevious=false,photos=[],phase='body'}){
 if(!bodyConfirmed)return {title:'저장 확인 필요',detail:(hasPrevious?'이전에 저장된 글은 있지만 이번 수정 내용의 저장은 확인되지 않았습니다. ':'이번 본문의 저장 완료를 확인하지 못했습니다. ')+'입력 내용은 이 화면에 남아 있습니다. 다시 시도하거나 나의 제출 내역을 확인해 주세요.'};
 const complete=photos.filter(p=>p.done).length;
 if(complete<photos.length)return {title:'부분 저장 · 본문 저장 완료',detail:`새 사진 ${photos.length}장 중 ${complete}장만 처리 완료했습니다. 나머지 사진은 다시 시도해 주세요. 아직 전체 제출이 완료되지 않았으며 공개 전 검수가 필요합니다.`};
 if(phase==='order')return {title:'글·사진 저장 완료 · 순서 확인 필요',detail:'본문과 사진은 저장되었지만 사진 순서 저장을 확인하지 못했습니다. 다시 시도하거나 나의 제출 내역에서 확인해 주세요. 공개 전 검수가 필요합니다.'};
 return {title:'저장 완료 · 검수 대기',detail:'서버에 저장되었습니다. 공개 여부는 나의 제출 내역에서 확인해 주세요.'};
}

export function previewPhotoState(photo){
 if(photo.done)return '저장·처리 완료 · 검수 대기';
 if(photo.error)return photo.uploaded?'원본 저장 완료 · 사진 처리 재시도 필요':'사진 저장 확인 필요 · 다시 시도 가능';
 if(photo.phase==='uploading')return '사진 저장 중';
 if(photo.phase==='processing'||photo.uploaded)return '원본 저장 완료 · 사진 처리 중';
 return '미리보기만 준비됨 · 아직 저장 안 됨';
}

export function storedPhotoState(image,postStatus){
 const processing={reserved:'사진 저장 확인 필요',uploaded:'원본 저장 완료 · 변환 대기',processing:'원본 저장 완료 · 변환 중',processed:'저장·처리 완료',failed:'사진 처리 실패 · 재시도 필요'}[image.processing_status]||'사진 상태 확인 필요';
 const moderation={pending:'검수 대기',approved:postStatus==='published'?'공개 승인':'사진 승인 · 글은 비공개',rejected:'보완 요청'}[image.moderation_status]||'검수 상태 확인 필요';
 return processing+' · '+moderation;
}

export const storedPostState=status=>({pending:'저장 완료 · 검수 대기',published:'저장 완료 · 공개',rejected:'저장 완료 · 보완 요청',hidden:'저장 완료 · 비공개',deleted:'삭제됨'})[status]||'상태 확인 필요';
