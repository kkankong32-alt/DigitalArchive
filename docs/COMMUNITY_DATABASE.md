# 커뮤니티 데이터베이스와 연결 계약

상태: SQL 작성 및 정적 점검. 실제 PostgreSQL/Supabase 실행은 아직 하지 않았다.

## 기술 선택

기존 정적 GitHub Pages는 그대로 두고 Supabase를 추가하는 구조를 선택한다. 글·댓글·사진·신고·관리자·투표의 관계, 승인 트랜잭션, 집계와 소유자 조건을 SQL과 RLS로 한곳에서 관리하기 좋다. Firebase도 익명 인증을 제공하지만 Firestore는 문서형 데이터 모델이어서 이 관계 구조의 참조 일관성과 중복 집계는 별도 구현 비중이 커진다. 이것은 이 프로젝트의 유지관리 관점에서의 판단이며 Firebase가 불가능하다는 의미는 아니다. [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security), [Firebase 익명 인증](https://firebase.google.com/docs/auth/web/anonymous-auth), [Firestore 데이터 모델](https://firebase.google.com/docs/firestore/data-model).

## 테이블

| 테이블 | 주요 필드 | 관계·규칙 |
|---|---|---|
| community_posts | id, author_id, category, title/body/nickname, related_content_id, 교과·단원·팁, 공개/홍보 동의, visibility, status, revision, 검수 정보, 질문 상태·답변, 생성/수정/공개/삭제 시각 | 작성자는 auth.users. 후기의 작품 ID 필수. 기존 23개 ID CHECK. 기본 pending, visibility=public은 ‘공개 의도’이며 승인과 별개 |
| community_post_images | post_id, owner_id, 비공개 original_key, processed_key/sha256, MIME/bytes, position, processing_status, moderation_status, metadata_stripped, privacy_review, 검수자·시각 | 글당 position 0~4 유일. 변환·메타 제거·PII 검수·검수자 없이는 approved 불가 |
| community_comments | post_id, author_id, nickname/body, public_consent, status, revision, 검수자, 시각 | 기본 pending. 공개된 부모 글에만 공개 조회 |
| community_reactions | post_id, actor_id, kind(helpful/vote), created_at | 3열 복합 PK로 중복 표 방지 |
| community_reports | reporter_id, post_id 또는 comment_id, reason, status, resolution, 처리자·시각 | 대상은 정확히 하나. 신고 사유는 공개 피드 제외 |
| community_admins | user_id, role(moderator/owner), active, created_at | 서버만 부여. 사용자 metadata와 무관. 현재 두 역할의 운영 권한은 같고 owner 구분은 향후 권한 관리용 |
| community_audit_logs | actor_id, action, target_id, details.request_id, created_at | 본문·JWT·사진·IP를 기록하지 않음. 관리자 전용 |
| community_suggestions | post_id, merged_into, development_state, decision_note, updated_at | 아이디어 1:1. 원본 연결만, 투표 합산 안 함 |
| community_private.rate_buckets | actor_id, bucket, window_start, hits | 시간창별 쓰기 제한, 클라이언트 접근 없음 |
| community_private.write_receipts | actor_id, request_id, request_hash, response, created_at | 요청 재전송 멱등 처리. 동일 ID로 다른 payload 보내면 거절 |

SQL 파일 자체가 필드의 최종 명세다. 원본 작품은 정적 데이터로 유지하므로 related_content_id는 FK 대신 현재 23개 ID CHECK다. 공개 작품을 추가할 때 이 제약도 별도 migration으로 갱신해야 한다. `scripts/check_phase3.py`가 ID 목록 불일치를 검사한다.

## 조회와 쓰기

읽기 전용 공개 RPC:

- `community_public_feed(category?, content_id?, post_id?, limit=30, offset=0)`: published/public/동의된 글. 최대 50개, offset 최대 10000. author_id, 신고자, 검수 메모, 홍보 동의, 원본 키 제외. 승인 이미지의 ID만 반환한다.
- `community_public_comments(post_id)`: 승인된 댓글 최대 200개. 부모 글이 비공개가 되면 함께 제외한다. 이후 댓글이 많아지면 cursor 페이지네이션을 추가한다.
- `community_public_stats()`: 실제 연결된 DB의 승인 후기·사진 수, 출처·기간·갱신 시각. 미연결 프런트는 이 함수를 호출한 것처럼 0을 표시하지 않는다.

인증 사용자는 RLS가 허용한 본인 원본 행을 읽을 수 있고, 관리자는 검수 대상 행을 읽을 수 있다. 어떤 클라이언트도 원본 테이블을 직접 INSERT/UPDATE/DELETE하지 않는다. 관리자도 쓰기는 게이트웨이를 거친다.

쓰기 요청 형식:

```json
{"action":"create_post","requestId":"고유 UUID","payload":{"category":"review","related_content_id":"sci-body","title":"후기 제목","body":"10자 이상 본문","nickname":"익명 선생님","public_consent":true,"promotion_consent":false}}
```

Edge가 Bearer 토큰을 `/auth/v1/user`에서 검증하고 CAPTCHA를 검증한 뒤, 얻은 UID를 `community_gateway_write(p_actor,p_action,p_payload,p_request_id)`에 전달한다. 본문이 주장하는 작성자·관리자 값은 신뢰하지 않는다. 이 RPC 실행 권한은 service_role만 가진다.

지원 action: create/edit/delete_post, moderate_post, answer_question, merge_idea, create/edit/delete_comment, moderate_comment, react, report, resolve_report, moderate_image. 관리자 승인에는 `expected_revision`과 `text_reviewed=true`가 필요하다. 댓글 검수도 expected_revision을 보낸다. react는 `kind`와 `active`를 사용해 서버 상태를 명시적으로 설정한다. 클라이언트 토글을 서버에서 그대로 반복하지 않는다.

프런트 시뮬레이션은 `content`, `consent`, `questionType` 같은 UI 필드를 쓰므로 운영 어댑터에서 `related_content_id`, `public_consent`, `question_type`으로 매핑해야 한다. 오류 유형 값은 서버의 `bug`를 사용한다. create 시 선택 제목은 UI가 안전한 제목으로 채우며 서버의 최소 2자 제약을 충족해야 한다.

## Storage RPC와 불변 조건

`community_reserve_image`: 해당 작성자의 pending 글에만, 부모 행 잠금 아래 빈 position을 예약한다. 5MiB·허용 MIME·최대 5장 검증. 서버가 UID/글ID/사진ID로 경로를 만든다. 사용자 파일명을 저장 경로로 쓰지 않는다.

`community_image_uploaded`: 예약 상태를 uploaded로 전환한다. `community_image_processed`는 신뢰할 수 있는 미래 서버 처리기가 WebP 재인코딩 후 SHA-256과 고정 경로를 전달하는 계약이다. 일반 사용자는 실행할 수 없다. `community_approved_image_key`는 승인된 공개 부모와 승인 파생본일 때만 키를 반환한다.

현재 `image-process`는 501로 차단한다. 변환 워커, 원본 실패 업로드 재시도·예약 정리, 서버 이미지 삭제·순서 변경 API, 보관 기한 purge 작업은 아직 연결되지 않았다. 로컬 UI의 순서·삭제는 실제 Storage 작업이 아니다.

## DB 테스트 전달물

`supabase/tests/rls_contract.sql`은 폐기 가능한 로컬 Supabase에서 두 migration 뒤 실행하도록 작성했다. 명시적 `app.community_local_test=yes` 설정을 요구하며 transaction 전체를 rollback한다. anon 원본 접근 차단, 공개 projection, 작성자 소유권, user_metadata 권한 위조 차단, 관리자 읽기/직접 쓰기 차단, 서버 소유권 검사, revision 충돌, 멱등 요청, 비공개 bucket을 검증한다.

현재는 DB가 없어 미실행이다. 추가 실DB 검수 항목: 6장 동시 예약 경쟁, 크기·MIME 위조, 저장 중 실패 복구, 승인/수정 경쟁, 익명 세션 만료, 다른 UID로 원본 URL 접근, RLS SELECT 실제 필드 범위, DB version별 함수 문법과 권한. Node 모델 테스트의 성공은 이 DB 검증을 대체하지 않는다.
