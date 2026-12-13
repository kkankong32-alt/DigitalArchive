# 공개 통계와 운영자 분석 정의

원칙: 측정하지 않은 값은 0이 아니라 **연결 후 집계 가능**. 실제 수신 확인 전 GA4 클릭 수를 공개하지 않는다. 가상 커뮤니티는 실제 이용 사례나 성장 실적으로 계산하지 않는다.

## 공개 지표

| 지표 | 정의·출처 | 기간 / 갱신 | 현재 값·한계 |
|---|---|---|---|
| 공개 작품 | content.json의 public/published 고유 ID | 현재 스냅샷, 미리보기 빌드 시각 | 23. 사용 횟수 아님 |
| 영상 콘텐츠 | assets/vod.js 카테고리별 videos 항목 합 | 현재 보존 목록, 빌드 시각 | 193. 조회수 아님. 이후 중복 영상 ID를 넣으면 고유 영상 수와 구분 필요 |
| 교사용 자료 링크 | resources.type=teacher-page | 현재 스냅샷, 빌드 시각 | 4. 안내 페이지 링크이며 실제 다운로드 파일 수 아님 |
| 다운로드 파일 | resources.type=download, 검증된 파일 | 현재 스냅샷 | 0. 확인한 데이터의 실제 0이며 미연결 수치가 아님 |
| 승인 후기 | DB에서 review + published + public + 동의 | 현재 공개 상태 전체, RPC refreshed_at | 미연결. 예시 후기 제외 |
| 승인 사진 | 공개 부모 + processed/metadata_stripped/privacy clear/approved | 현재 공개 상태 전체, RPC refreshed_at | 미연결. 원본·대기·반려 제외 |
| 월간 업데이트 | 운영자가 검증한 공개 변경 이력 | 달력 월, Asia/Seoul | 이력 소스 미연결. 파일 수정일/커밋 횟수로 추정 금지 |
| 월간 실행 클릭 | GA4 program_open 이벤트 합 | 달력 월, Asia/Seoul, 서버 집계 시각 | 수신 미검증이므로 공개 보류. 학습 완료나 고유 사용자 수 아님 |

각 통계 카드에 지표명·정의·출처·기간·갱신 시각·한계를 표시한다. 카탈로그 수치는 `scripts/build_phase3_preview.py`로 계산한다. DB 미연결 시 빈 응답을 실제 0으로 변환하지 않는다. 서버 연결 후 API 오류·일부 집계 실패·지연은 ‘집계 지연’과 마지막 정상 갱신 시각으로 표시한다.

## 기존 GA4 보존

`G-DC7N6KQBG0`과 2차 `assets/analytics.js`를 변경하지 않았다. 프로토타입에는 GA 태그가 없다. 이미 구현된 content_view / program_open / quiz_open / worksheet_open / resource_open / video_open / social_open / search_use / filter_change를 재사용한다.

교사용 자료 접근은 resource_open이며 파일 다운로드 완료로 해석하지 않는다. 프로그램 실행 버튼 클릭 뒤 실제 학습을 마쳤는지 알 수 없다. 자동 click/file_download 이벤트와 커스텀 이벤트를 합산하지 않는다. 향상된 측정과 history page_view 중복 여부 및 운영 DebugView 실제 수신을 확인한 다음 공개 지표를 연결한다. 이전 상세 명세는 ANALYTICS_PHASE2.md.

## 운영자 대시보드

아카이브: 작품별 상세 조회, 실행 클릭, 자료 접근, 영상 이동, 검색·필터 사용, 모바일/PC 비율을 제공할 자리와 정의를 만들었다. 전부 아직 ‘연결 후 집계 가능’이다. API 연결 후에는 조회 이벤트 수 / 활성 사용자 수 / 세션 수를 별도 라벨로 두고 기간·기기 분류·필터 조건을 명시한다. 검색 원문·학생 정보는 수집하지 않는다.

커뮤니티: 신규 후기(기간 내 created_at), 검수 대기(현재 pending), 카테고리 분포, 작품별 승인 후기, 질문 상태, 개선 반영, 아이디어 투표를 분리한다. 현재 화면의 이 수치들은 **가상 예시 분포**이며 운영 실적이 아니다. 공개 대시보드에 작성자별 활동·IP·반응 UID·관리자 메모를 내보내지 않는다.

SNS: YouTube / Instagram / Threads 분석은 사이트 내 클릭과 별도다. 팔로워·영상 조회수는 각 플랫폼 정의와 보고 기간을 가져와야 한다. Metricool/vidIQ는 추후 Codex MCP 읽기 전용 분석으로 운영하고, 토큰이나 로그인 정보를 웹사이트에 넣지 않는다. 현재 연결하거나 데이터를 가져오지 않았다.

## 향후 집계 계약

서버 전용 GA4 Data API 인증 → 관리자 권한 확인 → 허용된 지표/차원과 기간만 요청 → 집계 캐시 → 관리자 화면. 공개 월간 클릭은 관리자 검증된 집계만 별도 JSON projection으로 제공한다. 클라이언트가 arbitrary property ID나 쿼리를 보내게 하지 않는다. 비밀키는 정적 파일과 분리한다. API 호출 및 캐시 갱신은 이번에 구현·활성화하지 않았다.

계약 예시: `{metric, value:null|number, definition, source, period:{start,end,timezone}, refreshed_at:null|ISO, status:'unconnected'|'verified'|'delayed', limitations:[]}`. 운영 값이 없는 항목의 value는 null. 가상 데이터는 별도 data_mode='sample'로만 취급한다.
