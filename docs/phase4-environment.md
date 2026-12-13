# 4차 검수 환경과 연결 절차

2026-12-13. 운영 DB·Pages 배포·결제는 수행하지 않았다.

## 선택한 환경

현재 Windows PC에서 Docker, Supabase CLI, psql, Deno는 찾지 못했다. Node 24와 Python 3.12는 사용 가능하다. 시스템 프로그램을 설치하지 않고 프로젝트 내부에 PGlite, Supabase JS, ImageMagick WASM, esbuild를 버전 고정으로 설치했다. `package-lock.json`을 보존한다.

| 환경 | 가능한 검증 | 현재 판단 |
|---|---|---|
| Windows 로컬 Supabase | Auth·Storage·PostgREST·DB 통합 | Docker 환경이 없어 실행 안 함 |
| 별도 Supabase Free 검수 프로젝트 | 실제 PostgreSQL·PostgREST·Edge 배포 | 생성 및 DB/공개 조회 검증 완료; 익명 인증·사진·MFA는 설정 대기 |
| 프로젝트 내부 PGlite | 실제 PostgreSQL SQL·RLS·제약조건·함수 실행 | 실행 완료. Auth/Storage는 호환 검사용 스키마 |
| Node worker + magick-wasm | 실제 이미지 디코딩·변환·손상 파일 거부 | 실행 완료. Supabase 실행 한도 검증은 아님 |

PGlite는 PostgreSQL 엔진이지만 Supabase 전체를 대신하지 않는다. 단일 연결이므로 실제 병렬 트랜잭션 경쟁 테스트도 대신하지 않는다. [PGlite 문서](https://pglite.dev/docs/). Supabase 로컬 환경은 Docker 호환 실행 환경이 필요하다. [공식 로컬 개발 안내](https://supabase.com/docs/guides/local-development).

## 연결 완료 상태

사용자 승인으로 `kkankong32-alt's Org` Free 조직에 `digital-archive-staging`(`vajlwogiulcmdxvfywls`, ap-northeast-2)을 월 $0 견적으로 생성했다. 기존 프로젝트는 변경하지 않았다. 실제 PostgreSQL 17.12에 migration 4개, Edge 6개 배포 완료. 권한 contract와 동시 수정/승인 경합을 통과했고 합성 fixture를 정리했다. public/private 12개 테이블, private bucket 2개, 글/사진/계정/관리자 0건, 모든 참여 기능 OFF다. 원격 결과는 `outputs/phase4-remote-*.json`에 있다.

공개 클라이언트에는 프로젝트 URL과 publishable key만 사용한다. 서비스 비밀키를 추출하지 않는다. `python scripts/serve_public.py --staging`은 loopback 검수 서버에만 공개 조회 설정을 적용하며 배포 산출물 설정은 OFF로 유지한다.

## 사용자에게 필요한 최소 조치

1. 완료: 사용자가 Cloudflare에 직접 가입했고 무료 `DigitalArchive staging` 위젯을 생성했다. 허용 주소는 `127.0.0.1`, Managed, pre-clearance OFF다. 공개 site key만 로컬 preview 설정에 반영했다. 이메일 확인 안내가 남아 있다.
2. 현재 대기: Turnstile 비밀키를 Supabase Auth 보호 설정과 서버 Secrets로 전달·저장하는 사용자 확인. 비밀키를 파일/보고서/GitHub에 저장하지 않는다. 연결 뒤 익명 로그인을 켜고 실제 게스트 흐름을 검증한다.
3. 정식 관리자 계정과 MFA 설정은 사용자가 직접 인증하고, 검수 프로젝트에서만 역할을 등록한다. 비밀번호·인증코드·서비스 키를 채팅에 보내지 않는다.

연결 이후 담당자가 수행할 순서:

- 완료: 개발·검수용 범위 확인 및 빈 DB에 migration 001, 002, 003, 004 순서 적용.
- Anonymous Sign-ins와 공식 CAPTCHA 설정, 검수 사이트 Origin/리디렉션 주소 등록.
- 정식 Auth 계정을 미리 생성하고 관리자 UUID를 `community_admins`에 운영자가 등록. 사용자 메타데이터만으로 관리자 권한을 부여하지 않는다.
- 공개 설정에는 URL·publishable/anon key·Turnstile site key만 입력. 서버 비밀은 Supabase Secrets에만 저장.
- 완료: Edge 6종 배포. 다음 단계는 실제 텍스트 참여 검증. `verify_jwt=false`인 보호 핸들러는 공식 Auth `/user`에서 JWT를 자체 검증한다. 공개 미디어는 승인된 객체만, 정리 함수는 전용 secret만 허용한다. 자체 검증 없는 새 함수를 이 설정으로 추가하면 안 된다.
- 관리자 정식 로그인 후 TOTP MFA(aaL2) 인증. 관리자 DB/RPC와 서버가 모두 권한을 검사한다.
- `IMAGE_PROCESSOR_VERIFIED`, 공개 photosVerified, DB photos 플래그는 **실제 이미지 E2E 통과 전 false**.
- 정리 함수 전용 비밀을 생성하여 서버 측 스케줄러에서 호출. 실제 스케줄은 아직 등록하지 않았다.

## 환경 변수 경계

`supabase/.env.example`은 자리표시자만 있다. 실제 값은 저장소/보고서/브라우저 공개 JS에 넣지 않는다. 허용 Origin은 정확히 하나이며 검수 URL과 운영 URL을 혼합하지 않는다. 공개 SDK의 관리자·익명 세션 저장 키도 분리했다. 공개 키 자체는 관리자 권한을 부여하지 않는다.

브라우저는 글쓰기·공감 시에만 익명 로그인을 시작한다. 공개 읽기에는 인증을 요구하지 않는다. 익명 계정 자동 삭제는 하지 않으며 게시물 작성자 FK는 restrict로 보호한다.

## 검수 실행

저장소에서 `node --test tests/phase4-*.test.mjs tests/phase3-edge.test.mjs tests/phase3.test.mjs`, `python scripts/check_regression.py`, `node tests/core.test.cjs`, `python scripts/build_public.py`, `python scripts/check_phase4.py`를 실행한다. 공개 SDK를 변경했다면 먼저 `node scripts/build_community_sdk.mjs`를 실행한다.

`python scripts/serve_public.py`는 검증된 공개 산출물만 `127.0.0.1:8767`에서 제공한다. 저장소 전체를 공개 서버로 제공하지 않는다. 8766의 기존 시뮬레이터는 별도 보존하며 운영 화면에서 가져오지 않는다.


## 2026-12-13 연결 후 정정 기록
사용자의 연결 위임에 따라 무료 Turnstile 비밀키를 Supabase Auth 보호 설정과 서버 Secrets에 저장했다. 비밀값은 파일·GitHub·보고서에 저장하지 않았다. Anonymous Auth와 CAPTCHA 보호가 활성화됐으며, 검수 DB의 텍스트 참여 enabled만 true이다. 댓글·투표·사진·관리자 공개 기능은 계속 비활성이다. 공개 배포용 community-config.js는 전체 OFF이다. 앞선 “연결 승인 대기 / 모든 검수 기능 OFF” 기록은 연결 이전 상태다.
실제 HTTP에서 익명 가입 설정 true, CAPTCHA 없는 가입 400 captcha_failed, 인증 없는 Edge 쓰기 401, 잘못된 Origin 403을 확인했다(phase4-connected-security-http.json). 브라우저의 실제 Turnstile 검증은 빈 대화상자 후 시간 초과로 끝나 실제 익명 로그인·게시글 작성 성공은 확인하지 못했다. CAPTCHA 우회나 테스트용 키로 성공을 가장하지 않았다. 관리자 MFA·실제 사진 처리도 미검증이며 출시 NO-GO를 유지한다. 5차 디자인 작업은 이 상태와 보안 로직을 그대로 보존한다.
