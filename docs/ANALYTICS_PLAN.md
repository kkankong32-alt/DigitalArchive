# GA4 1차 측정 설계 — 아직 이벤트 수집을 추가하지 않음

> 1차 완료 시점의 설계 기록이다. 2차에서 구현한 현재 동작은 `ANALYTICS_PHASE2.md`를 따른다.

기존 `G-DC7N6KQBG0`의 loader/config를 그대로 보존한다. 새 측정 ID, 킹수학 태그, GTM, 사용자 정의 이벤트 전송 코드를 추가하지 않았다.
이번 요청의 ‘측정 설계’ 범위에 맞춰 안정적인 DOM 식별자만 준비했다.

| 이벤트 | 클릭 대상 | 사용할 안전한 정보 |
|---|---|---|
| program_open | `[data-action="program_open"]` | content_id, placement=detail |
| quiz_open | `[data-action="quiz_open"]` | content_id, resource_id |
| worksheet_open | `[data-action="worksheet_open"]` | content_id, resource_id |
| resource_open | `[data-action="resource_open"]` | content_id, resource_id, resource_type |
| video_open | `[data-action="video_open"]` | content_id, video_id |

설계 근거: [Google 외부 클릭 측정](https://support.google.com/analytics/answer/13566436).
다수 작품과 아카이브가 같은 github.io 도메인에 있으므로 향상된 측정의 외부 클릭만으로 모든 실행을 측정할 수 없다.

후속 구현 때 필요한 조건:

1. 이벤트 위임 한 곳에서 클릭 한 번당 한 번 전송. 모달 재열기마다 리스너를 추가하지 않음.
2. 클릭의 기본 동작을 막거나 전송 완료를 기다리지 않음. GA 차단·실패 시에도 실행·자료 열기가 작동해야 함.
3. 이름·학교·학급·검색 원문·학생 결과·클립보드·링크 전체 query/fragment는 수집하지 않음. 정해진 ID와 type만 허용.
4. 클릭은 프로그램 이용 완료/자료 다운로드 완료/학습 효과가 아님. 보고서 지표명도 구분.
5. 자동 click/file_download와 중복 합산하지 않음. 위 사용자 정의 이벤트를 별도 지표로 정의.
6. localhost 검수와 개발 트래픽은 GA 관리자에서 내부/개발 트래픽으로 분리하는 방안을 확인. 현재 기존 태그를 유지했으므로 로컬 페이지뷰가 전송될 가능성이 있음.
7. 관리자 권한이 필요한 설정은 별도로 확인. DebugView/실시간 수신과 맞춤 측정기준 등록 후 배포 판단.

아직 미검증: GA 실제 수신, 관리자 향상된 측정 설정, 내부 트래픽 필터, 보유 기간 및 동의 설정.
YouTube API·동기화·스케줄·계정 권한 변경은 이번 작업에 포함되지 않는다.
