# 이미지 처리와 보안 검증 범위

2026-12-13. 실제 학생 사진을 사용하지 않았다. 처리기는 구현했으나 호스팅 검증 전 사진 기능은 꺼져 있다.

## 실제 구현

사진 선택 → 클라이언트 헤더/크기 검사·캔버스 축소 미리보기 → Auth 검증·작성자 RLS 확인·CAPTCHA → DB 예약 → 비공개 original bucket → WASM 디코딩 → 방향 보정·최대 변 1600px → strip → WebP 재인코딩 → 재디코딩하여 프로파일 제거 확인 → 비공개 reviewed bucket → 사진별 사람 검수 → 승인된 게시물/사진만 media 프록시 제공.

확장자나 브라우저 MIME만 신뢰하지 않는다. JPG/PNG/WebP 헤더 구조와 실제 해상도를 먼저 확인한다. 서버 기본 한도는 입력 5MiB, 4백만 픽셀, 한 변 4096px; 파생본 2MiB와 1600px다. SVG/HTML/애니메이션·부정확한 구조·너무 큰 치수를 거부한다. 디코더의 경고도 손상으로 취급한다. PNG CRC 오류 및 JPEG 바디 절단도 실제 디코더로 거부했다.

ImageMagick 정책은 외부 delegate/filter를 막고 JPEG/PNG/WebP와 내부 단색 초기화 XC만 허용한다. 입력은 파싱한 형식을 명시하므로 XC를 사용자 입력 형식으로 받지 않는다. 캐시 메모리와 단일 할당 한도 64MiB, 디스크 캐시 0, 픽셀/프레임/프로파일 제한을 둔다. 이것이 WASM 전체 메모리를 64MiB로 보증하는 것은 아니다. 로컬 Node worker의 8초 종료와 V8 힙 제한 역시 Edge 런타임의 보안 경계가 아니다.

[Supabase 공식 예제](https://supabase.com/docs/guides/functions/examples/image-manipulation)는 네이티브 Sharp 대신 WASM 처리를 안내한다. 이 구현은 고정 버전 `@imagemagick/magick-wasm@0.0.47`을 사용한다. [라이브러리 원문](https://github.com/dlemstra/magick-wasm).

## 아직 통과하지 않은 운영 검증

[호스팅 제한](https://supabase.com/docs/guides/functions/limits): worker 메모리 256MB, CPU 2초, Free wall-clock 150초. 현재 설치된 WASM은 약 15.6MB이며 실제 번들 전송 방식/호스트에서 로드되는지 확인해야 한다. 원격 번들 용량 제한과 npm 정적 파일 포함 여부도 검증 대상이다. Node에서의 처리 성공이나 평균 시간만으로 호스팅 적합 판정을 내리지 않는다.

다중 CPU worker 또는 별도 컨테이너 처리기로 옮기면 메모리·실행시간을 직접 제한할 수 있지만 새 호스팅 운영과 비용이 필요하다. 이번에는 외부 이미지 서비스를 연결하지 않았다. 호스팅 WASM 검증 실패 시 텍스트 커뮤니티부터 운영하고 사진은 닫아 둔다.

## 삭제·복구·경쟁 처리

- 게시물당 활성 사진 5장, 활성 position 고유 인덱스, 부모/예약 advisory lock, 서버 결정 경로를 사용한다.
- 업로드 재시도는 같은 ID/메타데이터만 허용하며 저장 파일은 SHA 비교 후 재사용한다. 덮어쓰지 않는다.
- 처리 claim/만료/완료 검증, 실패 상태, 처리 횟수 제한이 있다. 변경된 claim은 승인하지 않는다.
- 삭제는 먼저 tombstone을 기록하고 공개 조회를 막은 뒤 객체 정리 큐에 추가한다. 늦게 완료된 업로드도 정리 큐에 다시 들어간다. 삭제된 사진을 다시 승인할 수 없다.
- 원본과 파생본은 모두 private bucket. 공개 프록시는 매번 승인·공개 동의·글 상태를 조회하고 `no-store`로 응답한다. 별도 비공개 프록시는 작성자 또는 MFA 관리자만 허용한다. 이미 이용자가 내려받은 파일까지 회수할 수 있다고 주장하지 않는다.
- 예약/실패/업로드 후 미처리 1일, 반려 7일, 승인 원본 7일 기준으로 정리 후보를 만든다. SKIP LOCKED lease, 재시도/backoff, 완료 시각을 기록한다. 실제 Storage와 스케줄러 실행은 연결 대기다.
- 원본 접근은 작성자 또는 MFA 관리자에게만 Storage RLS가 허용한다. 일반 UI는 원본 URL이나 장기 signed URL을 공개하지 않는다.

## 보안 경계

공개 조회 RPC는 내부 author UUID를 제외한다. 직접 client mutation은 권한이 없으며 쓰기는 Edge → service RPC로 한정한다. Edge는 `/auth/v1/user` 검증 후에만 동일 JWT의 sub/exp/aal을 읽고, 서버 필드를 덮어쓴다. 관리자 작업과 소유자 작업은 user JWT를 사용한 DB 조회로 먼저 확인하며 RPC에서도 재검사한다. 사용자 입력 `_server_*`, author_id, actor_id, is_admin은 거부한다.

SECURITY DEFINER는 빈 search_path와 스키마 한정 참조를 사용한다. 이전 내부 gateway 함수의 service_role 실행 권한을 회수했다. **service_role 키 자체는 신뢰된 서버 비밀이며 DB RLS 우회 권한이 있다. 키 유출을 이 코드가 막아 준다고 주장하지 않는다.** 키는 공개 산출물에 넣지 않는다.

평문 본문을 HTML escape하여 표시한다. 임의 HTML을 렌더링하지 않는다. 요청 body 크기, 정확한 Origin, 서버 CAPTCHA hostname/action, 사용자별 작성 횟수, 멱등 키, stale revision 차단을 적용한다. 실패 요청 자체의 대량 발생과 학교 공유 IP 정책은 실제 호스팅 계층에서 추가 관찰해야 한다.

## 사람의 검수

파일 재인코딩/메타데이터 제거는 학생 얼굴·이름·저작권 검수를 대신하지 않는다. 게시글과 각 사진을 별도로 검수한다. 외부 SNS 활용은 promotion_consent가 있을 때만 가능하며 이번 작업에서는 어떤 외부 홍보도 전송하지 않았다.
