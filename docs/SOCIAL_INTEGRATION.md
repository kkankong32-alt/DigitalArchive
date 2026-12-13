# 공식 SNS 자동 연동 상태 — 2026-12-13 최종 검수

실제 연결과 구현 준비를 구분한다. 수동 게시물이나 프로필 링크를 자동 연동 완료로 계산하지 않는다. 승인된 5차 디자인, 193개 VOD와 두 재생목록, 기존 owner Google 로그인은 보존했다. Google 로그인을 AAL2로 표시하지 않는다.

| 서비스 | 실제 상태 |
|---|---|
| YouTube | 공식 Atom 최근 12개 자동 조회·DB 캐시 작동. 마지막 실수집 2026-12-13 17:36:58 KST 확인 |
| Instagram | 프로페셔널 본인 계정 확인됨. 개발자 앱·OAuth 승인은 아직 미완료 |
| Threads | 본인 계정 확인됨. 개발자 앱·OAuth 승인은 아직 미완료 |
| Meta 등록 | 약관·휴대폰 인증 완료. 이메일 코드 제출 후 새 기기 보호 제한으로 진행 차단 |
| 서버 준비 | 공식 OAuth 시작/복귀, 일회용 상태, owner 세션, 최소 읽기 권한, Vault 저장, 갱신·캐시·공개 상태 만료 구현 및 자동 테스트 |
| 실제 Meta 검수 | 실제 토큰 발급·갱신, 실제 글 수집·삽입, 해제/재승인 검수는 계정 등록 후 필요 |
| 예약 | Meta 30분 작업은 아직 비활성. 미연결 서비스는 503/not_connected로 차단 |

현재 제한은 잘못된 인증번호나 사이트 코드 오류가 아니라 Meta의 계정 보호 메시지다. 평소 사용하는 기기에서 등록을 완료하거나 Meta 제한 해제를 기다려야 한다. 우회·새 계정 반복 생성·신용카드 등록을 진행하지 않는다. 필요한 최소 사용자 작업은 현재 개발자 등록의 이메일 확인과 이후 OAuth 읽기 권한 승인이다.

[개발자 등록 공식 문서](https://developers.facebook.com/documentation/development/register/)는 Facebook 로그인·본인 확인을 요구한다. [Instagram Login](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login)은 프로페셔널 계정용이며 Facebook **Page** 연결은 필수가 아니다. 앱 생성용 인증과 Instagram 게시물 읽기 인증은 다르다.

구현된 안전장치:

- Instagram `instagram_business_basic`, Threads `threads_basic`만 요청. 게시·댓글·메시지·분석 권한 없음. `/me`의 계정명은 본인 `throin_hoon`과 일치해야 한다.
- OAuth 상태는 32바이트 무작위값, DB에는 SHA-256 해시만 저장. 10분 만료·일회용·owner/현재 로그인 세션 연결. 시작·소비·저장 때 모두 서버 권한을 검사한다.
- 토큰·앱 비밀키는 서버/Vault에만 보관. code/token을 응답·로그·보고서에 넣지 않는다. Meta 앱 자격과 Instagram/Threads 제품 자격을 구분한다.
- 장기 토큰은 7일 경과 또는 만료 임박 시 갱신하되 24시간 미만/만료 토큰은 갱신하지 않는다. 갱신 결과를 먼저 저장한 뒤 글을 수집한다. [Instagram 토큰](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login/business-login), [Threads 토큰](https://developers.facebook.com/documentation/threads/get-started/long-lived-tokens)
- 공식 Graph 호스트만 호출, redirect 거부, 500KB/12초 제한, 최대 3페이지·최근 12건. upstream next URL을 따라가지 않는다.
- 공개 화면은 [Instagram](https://developers.facebook.com/documentation/instagram-platform/oembed)·[Threads](https://developers.facebook.com/documentation/threads/tools-and-resources/embed-a-threads-post)의 공식 삽입으로 표시한다. Threads 본인 API 내용을 다른 사람에게 그대로 재게시하지 않는다. 사진 파일은 복제하지 않는다. 공개 삽입 권한과 실제 렌더링은 앱 등록 후 확인해야 한다.
- 정상 수집은 목록을 교체하여 삭제 항목을 제거한다. oEmbed에서 공개가 확인되지 않으면 제외하고, 인증/권한 오류를 성공한 빈 목록으로 오인하지 않는다.
- 장애 시 마지막 정상 캐시는 서버 내부에 보존하되, Meta 공개 화면에서는 재검증 전까지 숨긴다. 30분 수집·35분 만료이며 즉시 푸시가 아니다. 페이지는 표시 중 5분/복귀 시 갱신하고 만료 항목을 제거한다. 위젯 실패 시 오래된 사진·본문을 대체 표시하지 않는다.
- 플랫폼별 실제 수집 시각과 연결/지연/재연결 상태를 구분한다. YouTube는 1시간 캐시·5분 실패 재시도·최대 7일 마지막 정상 데이터 표시를 유지한다.

공개 배포와 실제 연결 절차는 [RELEASE_RUNBOOK.md](RELEASE_RUNBOOK.md)를 따른다. 현재 Free 검수 프로젝트만 변경했으며 GitHub 커밋·푸시·Pages 배포·결제는 하지 않았다. 로컬 SQL·모의 API 테스트 통과는 실제 Meta 권한 승인 완료를 의미하지 않는다.
