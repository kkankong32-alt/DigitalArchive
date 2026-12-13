# 최종 출시·운영 절차

기준: 2026-12-13, 승인된 5차 디자인. 이 문서는 실행 기록이 아니라 공개 전환 절차다. 2026-12-13 사용자가 현재 검수본의 커밋·푸시·공개 배포를 승인했다. 배포 완료 기록은 별도 실행 보고서에서 확인한다. 앱 비밀키, 계정 주소, 인증 코드, 사용자 사진은 이 문서와 배포 파일에 넣지 않는다.

## 현재 상태와 출시 조건

- 기존 owner의 Google 로그인·글/사진 승인·공개·숨김은 실검수 완료. Google 세션은 AAL1 대체 경로이며 AAL2로 표시하지 않는다. 활성 owner는 한 명이다.
- 관리자 서버 검사에는 실제 Auth 세션 존재·만료, 회원 권한, Google OAuth 인증 방식, 검증된 Google identity, 명시적 owner 허용값이 필요하다. 기존 AAL2 경로에도 실제 세션 검사를 적용한다.
- Meta 등록은 휴대폰 인증까지 완료했으나 이메일 코드 제출 후 **새 기기 보호 제한**으로 막혔다. 앱 생성·계정 OAuth·실제 게시물 동기화는 아직 완료되지 않았다. 제한을 우회하거나 반복 인증·신용카드 등록으로 해결하지 않는다.
- `ARCHIVE_LAUNCH_READY`는 사용자가 승인한 현재 기능 범위의 공개 배포 허용값이다. Meta 연결은 별도 `ARCHIVE_META_OAUTH_READY`로 구분하며 실제 계정 연결 검수 전에는 false로 유지한다. Instagram·Threads 자동 연동 완료를 뜻하지 않는다.
- 외부 서비스의 실 데이터 검증을 모의 테스트로 대체하지 않는다. Instagram/Threads 토큰 갱신·권한 철회·실제 삽입 화면은 계정 연결 뒤 확인해야 한다.

## 준비된 파일과 로컬 확인

```powershell
python scripts/build_release.py
python scripts/check_integration.py
python scripts/check_regression.py
node --test tests/*.test.mjs tests/core.test.cjs
python scripts/serve_integration.py --admin
```

마지막 명령은 127.0.0.1:8767만 사용한다. 이미 실행 중인 검수 서버가 있으면 중복 실행하지 않는다. `dist/site`에는 공개 허용 목록의 파일 157개만 들어간다. `outputs/DigitalArchive-release-review.zip`은 서비스 연결이 기본 꺼진 검토용 정적 꾸러미다. 실제 연결된 검수는 8767 서버가 공개 설정값만 주입한다. 내부 SQL·테스트·운영 문서·백업·개인정보는 artifact에서 제외한다.

95개 Node 테스트(기본 핵심 검사 7개를 수행하는 한 파일 포함), 원본 24개/파생 에셋 49개, 작품 23개, 영상 193개, 재생목록 2개, 공유 페이지 23개를 확인했다. `--portable` 회귀 검사는 공개 SHA-256 기준표로 검증하므로 CI에 개인 로컬 백업을 업로드할 필요가 없다.

## 운영 주소 전환표 — 승인 후 적용

| 설정 | 운영 값 |
|---|---|
| 홈페이지 | `https://kkankong32-alt.github.io/DigitalArchive/` |
| 관리자·Supabase Auth 허용 복귀 주소 | `https://kkankong32-alt.github.io/DigitalArchive/community/admin.html` |
| Google OAuth JavaScript origin | `https://kkankong32-alt.github.io` |
| Google OAuth 승인 redirect | `https://vajlwogiulcmdxvfywls.supabase.co/auth/v1/callback` (동일) |
| Edge `ALLOWED_ORIGIN` | `https://kkankong32-alt.github.io` (경로 제외) |
| Turnstile 운영 hostname와 Edge `CAPTCHA_HOSTNAME` | `kkankong32-alt.github.io` (프로토콜·경로 제외) |
| Meta Instagram callback | `https://vajlwogiulcmdxvfywls.supabase.co/functions/v1/social-oauth/instagram/callback` |
| Meta Threads callback | `https://vajlwogiulcmdxvfywls.supabase.co/functions/v1/social-oauth/threads/callback` |
| `META_ADMIN_RETURN_URL` | `https://kkankong32-alt.github.io/DigitalArchive/community/admin.html` |
| Meta 앱 개인정보·데이터 삭제 안내 | 운영 사이트의 `/DigitalArchive/community/policy.html` |

새 도메인은 필요 없다. Google 테스트 사용자와 관리자 권한은 기존 owner 한 명으로 유지한다. URL은 정확하게 등록하고 광범위한 와일드카드를 사용하지 않는다. 기존 localhost 설정은 검수용으로 유지하되, Edge의 단일 origin 전환 뒤에는 localhost 글쓰기가 막히는 것이 정상이다. 승인된 현재 공개 버전은 기존 Free 프로젝트를 그대로 사용한다. 추가 프로젝트/유료 전환을 자동 실행하지 않는다.

## Meta 등록 완료 후 연결

1. 현재 계정의 개발자 등록을 완료한다. Instagram 프로페셔널 계정은 확인돼 있다. Instagram Login 방식은 Facebook **Page** 연결을 요구하지 않는다. 앱 생성용 개발자 인증은 별도다. [공식 등록](https://developers.facebook.com/documentation/development/register/), [Instagram Login](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login)
2. Meta 앱에 Instagram/Threads 용도와 본인 역할·테스터를 설정한다. 요청할 사용자 권한은 `instagram_business_basic`, `threads_basic`뿐이다. 실제 Dashboard가 요구하는 공개 oEmbed 기능 접근/앱 검수도 확인한다. 본인 계정의 Standard Access 가능 여부와 공개 삽입 기능 승인 여부를 혼동하지 않는다.
3. Meta 앱 ID/비밀키, Instagram 제품 ID/비밀키, Threads 제품 ID/비밀키를 구분해 Supabase 서버 비밀 저장소에만 넣는다. Instagram oEmbed는 Meta 앱 자격, OAuth는 Instagram 제품 자격을 사용한다. GitHub와 브라우저 저장소에 넣지 않는다.
4. 서버 `META_OAUTH_ENABLED=true`와 로컬 `outputs/meta-oauth-ready.flag`를 준비한다. 관리자 ‘공개 기능’ 화면에서 서비스별 연결 버튼을 사용한다. 사용자가 OAuth 읽기 권한을 승인한다. 10분 상태값·일회용 처리·현재 owner 세션을 통과해야 토큰이 Vault에 저장된다. 수동 token/bootstrap 전달은 기본 절차로 사용하지 않는다.
5. `META_SYNC_ENABLED=true` 후 서버 작업을 한 번 실행한다. `/me`가 본인이고 공개 글만 들어오는지, 실제 확인 시각, 공식 삽입 화면을 확인한다. 성공 후 `archive-staging-social-30m` 예약을 활성화한다. 아직 비활성인 현재 상태를 연결 완료로 보고하지 않는다.
6. 공개 글의 삭제/비공개 전환, 권한 철회·재승인, 429/장애, 24시간 이후 갱신을 검수한다. 30분 단위 수집, 35분 공개 검증 만료, 화면 복귀/5분 갱신을 적용한다. 즉시 푸시 동기화는 아니다. 장애 때 정상 캐시는 서버 내부에 유지하고 공개 여부가 불확실한 Meta 게시물은 숨긴다.

Threads 본인 조회 데이터의 공개 재게시 대신 [공식 oEmbed](https://developers.facebook.com/documentation/threads/tools-and-resources/embed-a-threads-post)를 사용한다. Instagram도 [공식 삽입](https://developers.facebook.com/documentation/instagram-platform/oembed)으로 표시한다. 사본 사진·본문을 별도 공개하지 않는다. 공식 위젯 로딩 실패 시 옛 사진/본문으로 대체하지 않는다.

## 공개 배포 — 명시적 승인 후만

1. 로컬 diff와 검사 결과를 확인받고 커밋·푸시 승인을 받는다. `dist`, `.env`, `outputs`, 비밀정보를 커밋하지 않는다. 원본 에셋·생성된 공유 페이지와 `.sha256` 파일은 보존한다.
2. GitHub Pages의 Source를 GitHub Actions로 설정한다. 공개 변경 전에 기존 배포 버전과 공개 artifact를 보관한다. 내부 데이터/인증 정보를 백업에 섞지 않는다.
3. 위 운영 주소와 Turnstile hostname을 등록하고 실제 Google 복귀·게스트 제출·사진 검수·공개/숨김·SNS 확인을 수행한다. 서버 검사나 권한을 낮춰 통과시키지 않는다.
4. 저장소 Variables에 `ARCHIVE_SUPABASE_URL`, `ARCHIVE_PUBLISHABLE_KEY`, `ARCHIVE_TURNSTILE_SITE_KEY`의 공개 값만 등록한다. 검수와 공개 승인이 끝난 뒤 `ARCHIVE_LAUNCH_READY=true`를 둔다.
5. `.github/workflows/pages-artifact.yml`을 수동 실행하고 공개 승인 체크를 선택한다. push 트리거가 없으며 체크와 ready 변수가 모두 없으면 배포하지 않는다. `dist/site`만 업로드·배포한다. 실행 권한은 최소 `contents:read`, 배포 작업의 `pages:write`와 `id-token:write`다. [GitHub 공식 절차](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)
6. 운영 주소에서 검색/필터/모달/공유 페이지/자료/VOD, GA4 이벤트의 개인정보 제외, 401~640px, Google owner·다른 계정 차단, 사진 승인·숨김, SNS 시각을 확인한다. 실행별 결과는 GitHub Actions의 해당 실행 기록으로 확인한다.

## 운영과 무료 한도

- 글/사진은 각각 승인한다. 수정된 글은 재검수한다. 삭제·숨김은 공개 조회를 즉시 막는다. 삭제 요청은 글 신고 또는 공식 Instagram 비공개 메시지로 받는다. 공개 안내에 운영자 로그인 이메일을 넣지 않았다.
- 사진 원본은 브라우저에서 1600px 이하 WebP로 줄여 전송한다. 입력 최대 20MiB/24MP/8192px, 출력 최대 2MiB, 글당 5장이다. 서버는 기존 5MiB/4MP 입력 제한과 재인코딩·메타데이터 제거를 유지한다. HEIC는 JPG 변환이 필요하다.
- 삭제 사진은 다음 정리 작업, 승인 원본은 7일, 반려 사진은 7일, 실패·미완료 업로드는 1일 후 정리한다. 숨김은 삭제와 구분한다. 정리는 매시간 17분, 실패는 재시도한다. 2026-12-13 17:17 KST 예약 실행과 `ok=true`를 확인했다.
- 원본/가공본 8개를 이번 작업에서 삭제했고 이전 검수 2개를 포함해 테스트 객체는 0개다. 테스트 글 4개는 삭제 상태의 내부 기록으로 남고 공개되지 않는다. 익명 계정 자동 삭제는 하지 않는다.
- 저장 예산 1GiB, 처리 예정량을 합쳐 90%를 넘으면 새 사진을 거절한다. DB 약 13.3MB, 사진 객체 0개, 삭제 대기 0개를 확인했다. 대시보드에서 DB·전송량·함수 호출량도 확인한다. 한도 초과 시 기능을 멈추며 자동 유료 전환하지 않는다.
- [Supabase Free](https://supabase.com/pricing)는 DB 500MB/Storage 1GB와 전송량 한도가 있고 비활성 프로젝트가 정지될 수 있다. [Turnstile Free](https://developers.cloudflare.com/turnstile/plans/)를 사용한다. 새 유료 결제·도메인 구매 없음.
- Supabase 보안·성능·상태 검사 모두 실행했고 critical 0, 기존 warning 5종은 동일하다. [공개 읽기 RPC 경고](https://supabase.com/docs/guides/database/database-linter?lint=0028_anon_security_definer_function_executable)는 의도한 공개 투영 함수만 허용, [로그인 사용자 RPC](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable)는 내부 권한 검사로 제한한다. [익명 RLS](https://supabase.com/docs/guides/database/database-advisors?queryGroups=lint&lint=0012_auth_allow_anonymous_sign_ins)는 본인 제출 접근용이며 관리자 승격을 허용하지 않는다. [RLS 성능](https://supabase.com/docs/guides/database/database-linter?lint=0003_auth_rls_initplan) 경고 7개와 [유출 비밀번호 보호](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection) 경고는 남는다. 현재 운영자 방식은 Google OAuth이다.

## 복구

문제가 생기면 새 배포 실행을 멈추고, 사용자 승인 후 직전 정상 공개 artifact를 재배포한다. 커뮤니티 장애는 서버의 참여/사진 기능을 끄되 기존 데이터와 owner 권한을 삭제하지 않는다. SNS 문제는 해당 동기화 예약을 멈추고 공개 데이터 만료 정책을 유지한다. 롤백을 위해 RLS를 풀거나 관리자 Google 예외를 전체 계정으로 확대하지 않는다.

현재 DB에 적용된 migration은 MCP의 서버 시각 버전으로 기록되므로 로컬 파일명을 근거로 `supabase db push`를 바로 실행하면 안 된다. 기존 이력과 내용 해시를 대조해 적용 여부를 먼저 확인한다. 최신 로컬 `20261213074809_final_release_safety.sql`의 실제 적용 버전은 `20261213082855`, 이름은 `final_release_safety`다. 이 작업을 다시 적용하지 않는다. 공개 전환에는 DB 스키마를 다시 생성할 필요가 없다.
