# 사주툰 달빛상담소 (프로토타입)

솔 도령과 윤슬 아씨가 세로 웹툰 형식으로 풀어주는 사주팔자 × MBTI 운세 사이트입니다.

## 실행
- `index.html`을 브라우저로 열면 됩니다 (빌드·서버 불필요, 계산은 모두 브라우저 안에서 처리).
- 예시 보기: `index.html?demo`
- 특정 컷으로 바로 이동: `index.html?demo&panel=40`

## 구성
| 파일 | 역할 |
| --- | --- |
| `js/saju-engine.js` | k-skill `saju-fortune` v0.2.0 패키지를 브라우저용으로 번들 (MIT) |
| `js/vendor/lunar.js` | 음력/윤달 → 양력 변환 (lunar-javascript 1.7.7, MIT) |
| `js/content.js` | 일간 10종, 오행, 십성, MBTI 풀이 텍스트 |
| `js/characters.js` | 오리지널 캐릭터 SVG (표정 6종) |
| `js/app.js` | 입력 폼 → 에피소드(컷) 생성 → 렌더링 |
| `css/style.css` | 웹툰 컷·말풍선·효과음 스타일 |

## 일러스트 (Google Flow · Nano Banana 2.1)
Google Flow 프로젝트 "사주툰 달빛상담소"에서 생성한 AI 이미지입니다. 오른쪽 아래의 AI 생성 표시는 그대로 두었습니다.
- `img/sol_*.webp`, `img/yun_*.webp`: 캐릭터 2명 × 표정 6종(normal·happy·surprised·serious·wink·sad). 흰 배경을 지워 투명 처리했습니다.
- `img/duo.webp`: 첫 화면의 두 캐릭터 그림
- `img/ep/*.webp`: 프롤로그·1~11화·에필로그 배경 13장. 첫 화면 배경에는 prologue를 씁니다.
- `img/dm/*.webp`: 일간 10종 상징 그림(gap·eul·byeong·jeong·mu·gi·gyeong·sin·im·gye)
- 9화 배경은 양(羊) 그림이라 양띠 해(2027 정미년)에만 나오고, 다른 해에는 기본 배경을 씁니다.

## DB (Supabase)
- 프로젝트: `saju-toon` (ref `lplhsejhnlctcsiussbe`, 서울 리전). 접속 정보는 `js/db.js`. 공개(publishable) 키만 씁니다.
- 테이블은 3개입니다.
  - `readings`: 공유 링크용 입력값. 직접 접근은 막혀 있고, `create_reading`·`get_reading` RPC로만 쓰고 읽습니다.
  - `reading_stats`: 익명 통계(일주·MBTI만). `record_reading` RPC가 기록하고, 같은 일주/MBTI 인원 수를 돌려줍니다.
  - `reviews`: 후기. 누구나 읽고 쓸 수 있고, 길이·별점 제약이 걸려 있습니다.
- 공유 링크: `index.html?r=<uuid>`. 링크로 받은 데이터는 형식을 검증한 뒤에만 화면에 씁니다.
- 예시(`?demo`)와 공유 링크 열람은 통계에 기록하지 않습니다.
- file://로 열면 공유 링크도 로컬 경로가 됩니다. 다른 사람과 공유하려면 사이트를 호스팅해야 합니다.

## 에피소드
프롤로그 → 1화 사주 원국 → 2화 일간 성격·신강/신약 → 3화 오행·용신·개운법 → 4화 사주 × MBTI(사주 추정 MBTI, 싱크로율)
→ 5~8화 연애·재물·직업·건강운 → 9화 신년운(월별 흐름) → 10화 대운 → 11화 궁합(선택) → 에필로그

## 한계
- 엔진은 절기 경계일을 고정값으로 쓰는 로컬 근사 계산이고, 대운 시작 나이와 방향도 단순화되어 있습니다. 실서비스에는 정밀 만세력이 필요합니다.
- 사주 추정 MBTI, MBTI 궁합 점수, 월운 등급은 재미를 위한 자체 매핑입니다.
