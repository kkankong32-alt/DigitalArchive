# GA4 2차 구현 및 검증 범위

측정 ID `G-DC7N6KQBG0` 유지. 다른 측정 ID·킹수학 태그·GTM은 추가하지 않았다. 문서마다 loader 한 번, config 한 번이다. 메인과 작품 정적 페이지는 각각 별도 페이지이므로 각 문서에서 초기화한다.

| 이벤트 | 의미 | 허용 정보 |
|---|---|---|
| content_view | 작품 상세를 새로 열거나 다른 작품으로 전환 | content_id, placement |
| program_open | 직접 체험/감상 링크 클릭 | content_id, placement |
| quiz_open | 입장 퀴즈 링크 클릭 | content_id, resource_id |
| worksheet_open | 웹 학습지 클릭 | content_id, resource_id |
| resource_open | 교사용 안내/파일 링크 클릭 | content_id, resource_id, resource_type |
| video_open | 작품 활용/추천/전체 목록 영상 클릭 | content_id(해당할 때), video_id, placement |
| social_open | 제작자 SNS 프로필로 이동 | platform, placement |
| search_use | 입력 종료 650ms 후 검색 사용 | result_count만, 검색 원문 없음 |
| filter_change | 컬렉션·교과·유형·영상 주제 선택 | filter_type, filter_value, result_count |

메인 클릭 리스너는 document에 한 번만 설치한다. 렌더링·모달 재열기 때 리스너를 늘리지 않는다. content_view는 같은 작품이 이미 열린 경우 중복 발생하지 않는다. 일부러 다시 연 별도 탐색은 별도 이벤트다. SNS용 링크 복사는 실제 SNS 방문이 아니므로 social_open을 전송하지 않는다.

`assets/analytics.js`는 이벤트 이름과 파라미터를 허용 목록으로 제한한다. 작품/자료/영상/필터 값은 공개 데이터에 등록된 값만 사용한다. 학생 이름·학교·학급·검색 원문·링크 전체 쿼리·클립보드 내용을 넣지 않는다. 클릭 기본 동작을 막거나 전송 완료를 기다리지 않는다.

## 페이지뷰와 유입 정보

기존 config를 확장해 send_page_view:false로 설정하고 문서 최초 페이지뷰 한 번을 명시적으로 전송한다. page_location/page_referrer에서 쿼리·fragment를 제외한다. 주소의 쿼리는 태그 로드 전에 제거하고, 알려진 외부 `utm_source=youtube/instagram/threads`만 campaign_source와 social 매체로 보존한다. 임의 utm_campaign/학교명/검색값은 전송하지 않는다. 내부 링크에는 UTM을 붙이지 않는다.

향상된 측정의 History page_view, 자동 외부 click/file_download 설정은 GA 관리자 측에서 별도 확인해야 한다. 이들은 커스텀 이벤트와 다른 이름이며 합산하면 의미가 중복될 수 있다. 배포 전 관리자에서 히스토리 변경 페이지뷰와 자동 수집 항목을 점검한다.

## 로컬 테스트

localhost/127.0.0.1에서는 ga-disable-ID를 켜고 커스텀 이벤트도 전송하지 않는다. 하단 ‘로컬 검수’ 영역에 동일한 허용 목록을 거친 진단 결과만 표시한다. 운영 호스트에서는 이 영역을 표시하지 않는다.

- 브라우저 UI에서 검색·필터·상세·실행·퀴즈·웹 학습지·자료·영상·Instagram 이동 이벤트를 확인했다.
- `node tests/core.test.cjs`에서 운영 모드 send 함수를 기록 함수로 대체해 호출 1회당 전송 1회, 불필요한 필드 제거, 로컬 전송 억제를 검사한다. 실제 외부 GA 전송을 테스트 서버로 보내지 않는다.
- GA4 관리자 DebugView/실시간 보고서 수신은 아직 확인하지 않았다. 푸시·배포를 하지 않았기 때문에 SNS 크롤러/운영 페이지에서의 이벤트까지 완료했다고 주장하지 않는다.
- 운영 검증: 승인 후 배포 → DebugView에서 각 행동 1회 → content_id 확인 → 향상된 측정과 중복 여부 확인 → 내부 트래픽/보유기간/동의 설정 점검.

## 기술 참고

- [Google tag 구성](https://developers.google.com/tag-platform/gtagjs/configure)
- [GA4 페이지뷰 제어](https://developers.google.com/analytics/devguides/collection/ga4/views)
- [Google tag 이벤트 라우팅](https://developers.google.com/tag-platform/gtagjs/routing)
- [Web Share API의 지원 범위와 보안 컨텍스트](https://developer.mozilla.org/en-US/docs/Web/API/Web_Share_API)
