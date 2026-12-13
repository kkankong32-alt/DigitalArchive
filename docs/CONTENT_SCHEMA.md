# 확장형 공개 콘텐츠 관리

## 편집과 생성

1. `data/content.json`에 공개 확정된 작품을 추가하거나 수정한다.
2. 브랜드·공개 기본 주소·컬렉션 표기·대표작·추천 영상·SNS는 `data/site.json`에서 관리한다.
3. `python scripts/build_catalog.py` 실행. 브라우저 데이터, 정적 공유 페이지, OG 이미지, sitemap을 갱신한다. 기존 WebP는 재사용한다.
4. `python scripts/check_regression.py`, `node tests/core.test.cjs`로 확인한다. 기준 작품 수 23을 바꾸는 후속 작업에서는 보존 검사에 신규 작품 허용 조건을 별도로 갱신한다.
5. 로컬 서버에서 확인한다. 생성 명령은 커밋·푸시·배포를 수행하지 않는다.

원본 데이터는 `content.json` 한 곳이다. `assets/catalog.js`와 `works/`를 직접 편집하면 다음 생성 때 덮어써지므로 수정하지 않는다. 현재 193개 수동 VOD는 `assets/vod.js`에 보존된다. 새로운 영상 데이터를 넣을 때는 별도 검증 후 수정한다.

## 필드와 의미

| 범주 | 필드 | 규칙 |
|---|---|---|
| 식별 | id, title, description | ID는 기존 공유 주소의 키. 영문 소문자·숫자·하이픈만, 중복 금지 |
| 표시 | subtitle, aliases, thumbnail, collection, kind, tags | thumbnail.original과 variants로 원본·WebP를 분리. 교과 외 유형도 자유롭게 사용 |
| 분류 | subjects[], grades[], semester, units[], curriculum, curriculumLabel, audience[] | 복수 교과/학년 허용. 비교과 창작은 배열 비움·null 허용. 기존 단원 문구는 curriculumLabel에 보존 |
| 활용 | learningGoals[], recommendedTime, devices[], players, usageGuide[], expectedOutcome, features[], intent | 근거가 없는 값은 비움. 사용자 확인 기기·인원만 이관. 교육적 효과나 권장 시간을 추정하지 않음 |
| 실행 | gameUrl, actionLabel | 기존 실행 주소와 버튼명 보존. gameUrl은 이전 호환 필드명이며 일반 도구/창작물의 체험·감상 주소도 담을 수 있음 |
| 자료 | resources[] | id/title/type/url/format/fileSize/version/loginRequired/license/source/verifiedAt. 상세 규칙 아래 참조 |
| 영상 | videos[] | videoId/title/type/purpose/url. type=youtube, 공개 확인된 영상만. 원래 URL 보존 |
| 제작 | awards[], creator, contributors[], ownership | 작성자 역할 불명확하면 null. 공동 작업 contributors는 `{name, role}`. 상격은 source와 verification=verified일 때만 표시 |
| 날짜 | createdAt, updatedAt, verifiedAt | 확인된 날짜만 ISO YYYY-MM-DD. 작업자가 자료를 이관한 날을 작품 제작일로 쓰지 않음 |
| 공개 | visibility, status | public/published만 목록·추천·검색에 포함 |
| 보존 | provenance | phase1Category, phase1New, deviceSource 등 이전 데이터·확인 근거. 화면의 신규/인기 판단에 쓰지 않음 |

필수 기본 정보: id/title/description/thumbnail/collection/kind/gameUrl/actionLabel/visibility/status. 나머지 빈 배열·null은 생성기가 기본값으로 채운다. 교과 필드가 없다고 교육과정을 만들어 넣지 않는다. 구조 명세는 `data/content.schema.json` 참조.

새 컬렉션 키가 site.json에 없더라도 키 이름으로 표시된다. 독자에게 자연스러운 한글 제목·설명을 위해 site.json에 표기를 함께 추가하는 것을 권장한다. 교과와 유형 필터는 공개 데이터에서 자동 계산하므로 국어·영어·음악·AI 영상·그림책 등을 코드에 추가하지 않아도 된다. 현재 확인된 작품이 없는 컬렉션은 메뉴에 빈 탭으로 표시하지 않는다.

## 자료 유형

- quiz: 웹 퀴즈. 다운로드가 아니다.
- web-worksheet: 온라인 웹 학습지. 다운로드가 아니다.
- teacher-page: 인디스쿨 등 자료 안내 게시물. `loginRequired`와 출처를 표시한다.
- download: 검증된 파일 주소. format/fileSize/version/license/source/verifiedAt을 모두 확보해야 생성 검사를 통과한다. format은 PPT/PPTX/PDF 등, 제목으로 지도안·활동지·평가·프롬프트 등 용도를 설명한다.

실제 없는 파일을 download로 등록하지 않는다. 파일 미확보 상태에서는 자료 없음 안내만 표시한다. 학생 개인정보·파일 작성자 메타데이터·저작권·공개 허가를 확인한 공개용 사본만 연결한다.

## 공개 상태의 중요한 한계

`visibility`는 접근 통제 기능이 아니다. 공개 저장소/Pages에 올린 JSON이나 원본은 UI에서 숨겨도 누구나 접근할 수 있다. 따라서 비공개·unlisted·draft·archived 작품 원문은 이 공개 저장소에 넣지 않는다. 배포용 빌더는 그런 항목이 들어 있으면 중단한다. 내부 별도 대장에서 공개 승인된 public/published 레코드만 옮긴다.

숨김 항목 제외는 메모리상의 가상 테스트로 검증한다. 실제 비공개 콘텐츠는 테스트에 사용하지 않는다. 추후 공개 작품을 비공개로 전환할 때는 정적 페이지·이미지·Git 이력·검색 캐시의 노출까지 별도로 처리해야 한다.

## 기존 데이터 보존과 변경

- 23개 ID·제목·설명·단원·실행 주소·자료·영상 URL을 보존했다.
- 분류는 수학 12, 과학 8, 사회 2, 창의적 체험활동 1로 데이터화했다. 기존 사회·창의융합 묶음은 provenance에 보존한다.
- NEW 원래 값은 provenance.phase1New에 남긴다. 확인된 createdAt이 없으므로 새 화면은 NEW를 표시하지 않는다.
- 지구 시점의 수상은 사용자 제공 공식 공고로 검증하고 공식 명칭으로 표시했다. 기존 문구는 awards.legacyLabel에 남긴다.
- 몸속 시점의 수상 문구는 데이터에 남아 있으나 공식 증빙 미확인으로 공개 배지를 보류한다.
- 링크를 클릭한다고 프로그램 완료·학습 성과·다운로드 완료로 판정하지 않는다.

## 브랜드·권리 원칙

쓰로인훈쌤 디지털 아카이브 아래 딸깍 바이브교실을 기존 컬렉션으로 유지한다. 대표작 4편은 탐구·창작의 다양성을 기준으로 수동 선정했으며 인기 순위가 아니다. 개인 이름이 있는 플랫폼이라고 모든 공동 작품을 개인 단독 소유로 표시하지 않는다. 확인된 개별 창작자·기여자 정보가 들어올 때만 표시한다.
