# 이삿짐 누가 날라

추천받은 이사 업체가 직접 나르는 곳인지 확인합니다. GenRank API로 받은 AI의 이사 답과 출처를 세어 보여 줍니다.

<img src="docs/홍보/첫화면.png" alt="견적 받은 업체 이름 「다이사」를 넣으면 「나르는 업체를 이어 준다고 적은 곳」과 업체에 보낼 문자가 나옵니다" width="270">

12/30에 찍은 12/27 주 화면입니다(움직이는 그림). 견적 받은 업체 이름을 넣으면 이어 주는 곳인지와 업체에 보낼 문자(실제로 나를 업체, 허가번호, 배상책임보험)가 나오고, 확인한 것은 그 기기의 목록에 남습니다.

체험 주소: <https://redjungi09.github.io/genrank-2027/> (내 컴퓨터에서 보려면 아래 [실행](#실행))

작업 기록은 비공개 저장소에 있고, 이 저장소는 제출용으로 새로 시작했습니다.

AI가 추천했다는 기록일 뿐 품질이나 판매를 매긴 것이 아닙니다.

## 지금 되는 것과 아직인 것

| | 상태 |
|---|---|
| 첫 화면(이사 답의 출처, 업체 이름 넣기), 이름·확인 목록 화면, 질문과 셈 방법 (`/`, `/moving/`) | 실행됩니다 |
| 배포 | 위 체험 주소(GitHub Pages)에 이사 화면을 올립니다 |
| 주간 갱신 | 사람이 매주 실행합니다 |

### 첫 화면의 수를 다시 세기

첫 화면의 수는 저장해 둔 GenRank API 원본 응답(`raw/`)에서 셌습니다. 원본은 저장소에 올리지 않습니다. 대신 원본을 주마다 집계한 값을 `data/moving.json`에 두어, 저장소만 받아도 키 없이 다시 셀 수 있습니다.

```
node scripts/moving.mjs
```

12/27 주까지의 6주는 이렇게 나옵니다.

```
이사 안의 수 12/27 주(6주): 출처 1,785번, 중개 회사 홈페이지 474번(26.6%), 영구크린을 빼면 396번(22.2%), 회사 9곳, 지금은 없는 AI 2곳
```

AI별 수, 이름별 수, "순위" 글 수 같은 나머지는 `data/moving.json`의 `screen`에 있습니다. 이것은 저장한 집계를 다시 더하는 것이며, AI의 답 원문부터 다시 세는 것은 아닙니다. 다음은 `raw/`가 있어야 합니다.

- 집계가 원본과 맞는지 확인하기
- 셈 기준(`data/moving-firms.json`의 회사 홈페이지 주소, 회사와 이름의 묶음, 확인한 이름 표기)을 바꿔 다시 세기. `raw/` 없이 바꾸면 멈춥니다
- 답 글, 인용한 글의 제목과 주소 보기. 집계에는 넣지 않았습니다

수는 `scripts/moving.mjs`가 셉니다. 같은 주라면 `scripts/moving.test.mjs`가 따로 만든 화면 시안(`design/concepts/C`)의 수와 맞춰 봅니다.

## 실행

Node 22.2 이상이 필요합니다. 설치할 패키지는 없습니다.

키 없이, 저장해 둔 `data/`로 배포 화면 만들기:

```
node scripts/build.mjs
```

`data/`에 칸은 있는데 장부(`data/ledger`)가 없으면 멈춥니다.
`dist/`는 웹 서버에 올려서 봅니다(주소가 폴더로 끝나 파일로 바로 열면 링크가 이어지지 않습니다).

검사: Node 24와 Git이 있어야 합니다. 처음 한 번 `./verify/setup.sh`(인터넷 필요), 그다음 `node scripts/build.mjs`와 `./verify.sh --full`. `.sh` 둘은 bash 명령이라 Windows에서는 Git Bash에서 돌립니다. 검사 목록은 `verify/README.md`. 받은 저장소에서는 떨어지는 검사 없이 종료 코드 0입니다. 볼 것이 없는 검사는 '뺌'으로 나오고 까닭은 `verify/README.md` 1-1장에 있습니다.
수집, 갱신, 배포판, 올리기 검사의 시험은 키 없이 다음으로 돌립니다.

```
node --test scripts/collect.test.mjs scripts/moving.test.mjs scripts/deploy.test.mjs scripts/public-guard.test.mjs
```

## 다른 주제로 바꿔 쓰기

수집기는 `data/cells/*.json`에 있는 통장의 `categoryId`를 보고 어느 업종을 받을지 정합니다. 이 저장소의 화면 코드는 이사 화면뿐이라, 다른 업종은 수집과 계산까지 가져다 쓰고 화면은 새로 만들어야 합니다.

1. `data/cells`의 파일을 본떠 내 업종의 통장 파일을 만듭니다(`bankbook`의 `brand`, `categoryId`, `entityId`, `questions`, 첫 `weeks`). 이 첫 파일을 만들어 주는 스크립트는 없습니다.
2. 화면에 보여 줄 이름을 바꾸려면 `data/names.json`, 링크를 달려면 `data/links.json`을 만듭니다(둘 다 없어도 되고 이 저장소에는 없습니다).
3. 내 GenRank API 키를 환경 변수 `GENRANK_API_KEY`에 넣고 `node scripts/collect.mjs`, 그다음 `node scripts/calc.mjs`를 실행합니다.

이 차례는 코드를 읽고 적은 것이며 다른 업종으로 처음부터 끝까지 해 본 적은 없습니다.

따로 가져다 쓸 수 있는 부품:

| 부품 | 파일 |
|---|---|
| 분·하루 한도, 429, 일요일을 한곳에서 막는 API 클라이언트 | `scripts/lib/api.mjs` |
| 한 주를 다 받았을 때만 저장하는 수집기 | `scripts/lib/collector.mjs` |
| 칸(0, 1)에서 "새로 나옴·빠짐"을 계산하는 계산기 | `scripts/calc.mjs` |
| 실패하면 앞의 화면을 남기는 정적 화면 빌드 | `web/site.mjs` |

라이선스: [코드만 MIT](LICENSE). GenRank.com 자료와 인용한 글의 주소·제목은 제외합니다. `data/`, 시안(`design/`), 화면과 그림에 들어 있는 그 자료도 MIT가 아닙니다.

## 출처

출처: GenRank.com · Source: [GenRank.com](https://genrank.com/)

판정과 횟수는 GenRank.com의 자료로 이 서비스가 계산한 것입니다. GenRank.com이 판정한 것이 아닙니다.

GenRank API(`https://www.genrank.com/api/v2/`)에서 쓰는 경로:

| 경로 | 쓰는 곳 |
|---|---|
| `/runs?language=ko&weeks=6` | 끝난 측정 주 확인 |
| `/categories/{카테고리}/questions?language=ko` | 질문 목록 |
| `/categories/{카테고리}/rankings?language=ko&week={주}&limit=20` | 통장 고르기(12/6 주 순위 상위 20곳). 주간 갱신에서는 부르지 않음. 앞 저장소의 스크립트가 씀. 이 저장소에는 없음 |
| `/questions/{질문}/results?language=ko&week={주}` | 질문별 AI의 답과 추천 |

화면은 API를 부르지 않습니다. 저장해 둔 값으로 만든 정적 파일이라 API가 끊겨도 지난주 화면이 열립니다.

## 주간 갱신

`scripts/update.mjs`가 다음을 차례로 합니다.

1. 수집(`scripts/lib/collector.mjs`): 새 주의 답을 받아 `raw/`와 `data/cells`에 저장
2. 장부 계산(`scripts/calc.mjs`)
3. 이사 안의 수 만들기(`scripts/moving.mjs`): `data/moving.json`을 만듦
4. 화면 만들기(`web/site.mjs`)

하나라도 실패하면 `dist/`를 그대로 둡니다.
`node scripts/update.mjs --no-collect`는 수집 없이 다시 만들며 API를 부르지 않습니다. `raw/`가 없어도 저장한 주별 집계로 돕니다.
지금은 사람이 매주 실행합니다. 실행 차례와 실패했을 때 할 일은 `deploy/README.md`에 있습니다.

| 폴더 | 내용 |
|---|---|
| `web/` | 화면 코드와 공유 그림 |
| `scripts/` | 수집, 계산, 갱신, 올리기 |
| `data/` | 이사 통장의 칸(질문별 0, 1)과 장부, 측정 주 목록, 이사 안의 주별 집계와 화면의 수(`moving.json`), 순위 글 집계(`moving-posts.json`), 이사 회사 분류(`moving-firms.json`). 원본 응답은 저장소에 없습니다 |

## AI 도구 사용

> 공모전 공고(2026-12-29 확인)는 쓴 도구와 AI가 한 범위를 적게 하며 정해진 표기 문구는 없습니다.

- 쓴 도구: Claude Code와 Claude 모델(Anthropic), OpenMausBot(역할을 나눈 AI 봇 여러 개를 함께 돌리는 앱), Node.js, Playwright(검사와 영상 촬영), FFmpeg(영상 변환).
- AI가 한 일: 작업 나누기와 감사, 기획 문서, 수집기·계산기·화면 코드, 화면 시안과 채점, 검사 코드, 회사 분류(중개·운송 등)와 글 판정, README·소개 글·제출 설명의 초안, 시연 영상 제작.
- 참가자가 한 일: 방향 결정(첫 화면과 이름 고르기 포함)과 제출 전 최종 검토.

서비스의 판정 문장과 횟수는 실행할 때 AI가 쓰지 않고 정해 둔 규칙을 코드가 계산합니다.
