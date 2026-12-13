# 1차 콘텐츠·자료 관리 구조

> 1차 완료 시점의 기록이다. 현재 2차 데이터 관리 방식은 `CONTENT_SCHEMA.md`를 따른다.

기준: `1dd6c693d64f312263da6237bb25b980ef9360ea`의 23개 작품 / 193개 VOD.
기존 ID, 제목, 설명, 교과, 실행 주소, 원본 이미지, 수상 표기, NEW 상태를 유지했다.
프레임워크나 빌드 단계 없이 `index.html`의 `TOOLS`, `VIDEOS`를 사용한다.

## 작품 데이터

| 필드 | 의미 / 관리 원칙 |
|---|---|
| `id` | 기존 ID 유지. 직접 공유 주소의 키이므로 변경하지 않음 |
| `gameUrl` | 기존 실행 주소 그대로. 퀴즈나 SNS를 경유하도록 변경하지 않음 |
| `img` | 기존 원본 경로. WebP 미지원 시 fallback 및 원본 관리용 |
| `cover.variants` | 표시 전용 WebP `{src, width, height}`. 화면 크기에 따라 선택 |
| `subject` | 기존 교과·단원 문구 보존 |
| `curriculum` | 기존 문구에서 확인한 `grade`, `semester`, `unitNumber`, `unitName`. 알 수 없는 단원 번호는 `null` |
| `aliases` | 각 잡아라/12지신, 막대그래프 참교육, 지역 지도 별칭 등 검색용 이름 |
| `resources[]` | 아래의 웹 활동·교사용 안내·파일 자료 구분 |
| `videos[]` | 확인된 `{id, title, url}`. 기존 VOD 제목과 주소 사용, 원래 대표 영상은 첫 항목 유지 |

`worksheetUrl`과 `quizLabel`, `indischoolUrl`, `videoUrl`은 위 배열로 이관했다.
17개 사전 활동 URL, 인디스쿨 4개 원래 URL을 모두 보존한다. 의미 없는 `#`와 빈 문자열은 실제 자료 항목으로 만들지 않는다.

## 교사용 자료 연결 규칙

| `type` | 화면 의미 | 필수 정보 |
|---|---|---|
| `quiz` | 웹 퀴즈 / 입장퀴즈 | `id`, `title`, `url`, `requiresLogin` |
| `web-worksheet` | 온라인에서 하는 사전 웹 학습지 | 위와 동일. 파일 다운로드로 표시하지 않음 |
| `teacher-page` | 인디스쿨 등 자료를 안내하는 외부 게시물 | 위와 동일. 로그인 여부 명시 |
| `download` | 실제 PPT/PPTX/PDF/활동지 파일 열기 | 위 필드 + `format`, `version`, `sizeLabel`, `verifiedAt`, `licenseNote`, `source` |

`download`는 실제 파일을 열어 내용·권리·개인정보·공개 범위까지 확인한 뒤에만 등록한다.
이번에는 검증된 파일 주소가 없어 `download` 항목을 추가하지 않았다. URL 없는 가짜 항목도 없다.
파일 자료가 없으면 안내 문구만 표시하며 비활성 다운로드 버튼은 만들지 않는다.
외부 파일은 새 탭으로 열며 브라우저의 강제 다운로드 동작을 보장하지 않는다.
PPT/PDF 사용설명서가 존재한다는 영상 설명과, 실제로 내려받을 수 있는 파일 URL은 구분한다.

향후 등록 순서: 실제 파일 확보 → 학생 정보/작성자 메타데이터 점검 → 저작권·배포 조건 확인 → 공개용 사본 저장 → 주소와 버전 확인 → resources에 등록.
원본, 수업 속 학생 이름·사진, 연구 데이터, 비공개 공모전 자료는 임의로 업로드하지 않는다.

## 이번 영상 연결

기존 8개 대표 연결을 유지하고 하단 VOD에서 아래 11개 작품에 15개 링크를 추가했다.
영상 제목·공개 설명과 2026-12-12 유튜브 메타데이터를 근거로 매칭했다. 193개 VOD 목록 자체는 수정하지 않았다.

| 작품 ID | 추가된 영상 ID |
|---|---|
| math-patterncraft | grWkF6fewhM, F-0E-QStXbM |
| math-angle | outZHPRVB04, SkcNBJ_t-Mw |
| math-space | UU_xEetD4dA |
| math-shape | 2CH-LoUAw2o |
| math-bargraph | P6ZXg-JxxRA |
| sci-supermicro | 2k82NjMnRNE |
| sci-magnet | AYwoiXEYFcg |
| sci-water | 2t0yLGbS33s |
| sci-earthquake | Hw5jVgIqDVY |
| sci-earthmotion | qtxjuvSLiF4, H6vuY2-s0wo |
| etc-demonhunter | GjhuhPM8NvE, 7xMYpMbGyQc |

미연결: sci-body, math-fractioncraft, soc-busan, soc-gyeongnam.
제목이 비슷한 다른 작품의 영상으로 채우지 않았다. 단원·영상 추가 확인 후 보강한다.

## 공유 기능과 2차 작업 경계

- `#work=기존ID`로 작품 상세를 바로 연다. 링크 복사는 현재 호스트를 사용하므로 로컬 검수 중에는 localhost 주소를 복사한다.
- 복사 주소에서 기존 검색 쿼리를 제거해 UTM·임의 토큰이 함께 전달되지 않게 했다.
- URL 진입, 새로고침, 뒤로/앞으로, Escape/닫기/바깥 클릭이 모달 상태와 연동된다.
- Clipboard API가 차단되면 선택 가능한 읽기 전용 주소를 제공한다.
- 이 기능은 **작품별 SNS 썸네일 생성 기능이 아니다**. 정적 공유용 메타 페이지는 2차 검토 대상으로 남겼다.
- 직접 공유는 새 코드가 배포된 이후 운영 URL에서 작동한다. 이번에는 푸시/배포하지 않는다.

## 이미지 관리

`python scripts/optimize_images.py` (Pillow 필요)로 640/1280px 이하의 카드 WebP와 히어로 파생본을 만든다.
원본의 비율을 유지하고 확대·크롭·그림/글자 재생성을 하지 않는다.
`assets/covers/manifest.json`에 원본 SHA-256, 원본/파생 용량·해상도를 기록한다.
원본 23개는 57,015,547바이트. 카드 작은 파생본 합계 2,060,748바이트, 큰 파생본 합계 5,633,626바이트.
이는 전체 표지 집합의 합계이며 실제 첫 방문 전송량·로딩 시간과 같지 않다.

## 개인정보·권리 범위

새로운 학생 사진·학생 작품·사적 문서·다운로드 자료를 추가하지 않았다.
현재 표지의 그림·기존 제작자 표시를 보존했고 파생본에 원본 EXIF는 전달하지 않는다.
기존 수상 표기는 그대로 유지했으며 증빙을 새로 검증했다는 의미는 아니다.
193개 외부 영상 전체와 연결 게임의 모든 화면에 대한 개인정보·저작권 전수 검수는 미완료다.
신규 영상 연결은 기존 공개 VOD를 재연결한 것이며 재생·재배포 권한을 새로 부여하지 않는다.
