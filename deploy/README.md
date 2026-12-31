# 배포와 주간 갱신 절차

공개용 올리기는 참가자가 최종 검토에서 좋다고 한 뒤에만 한다. 아직 안 보이는 단계(저장소 만들기, 올리기)는 팀이, 공개 전환, Pages 켜기, 영상, 제출은 참가자가 한다(결정 0049).

## 구조

- 공개는 지난 기록 없이 새 저장소로 한다(결정 0049). 폴더가 둘이다.
  - 옛 폴더(`genrank-2027`): 모든 작업과 주간 갱신. 원격은 첫 배포 때 비공개 사본 `genrank-2027-private`로 바꾼다.
  - 공개 폴더(`genrank-2027-public`): `scripts/public-repo.mjs`가 만든다. 받기만 하고 고치지 않는다. 원격은 새 저장소 `genrank-2027`.
- 방문자가 보는 것은 `dist/`의 정적 파일뿐이다. API가 꺼져도 화면은 열린다.
- 수집은 내 컴퓨터에서 한다. 키와 원본(`raw/`)은 이 컴퓨터에만 있다.
- `raw/moving-key`는 순위 글 번호에 섞는 임의의 값이다(결정 0043). 저장소, 문서, 대화에 넣지 않고 `raw/`와 함께 백업한다. 잃으면, 원본이 없는 주가 하나라도 있을 때 `moving.mjs`가 멈춘다.
- 올리는 곳: GitHub Pages, `gh-pages` 브랜치(무료, 새 가입 없음). 주소는 `deploy/site.json`.
- `data/moving.json`이 있으면 올리는 것은 이사 화면만 담은 배포판이다(결정 0045). 검사는 옛 폴더의 `dist/` 전체로 한다.
- 공개 폴더에는 이사 서비스만 옮긴다(결정 0053, 0058). 아래에서 "옛 폴더에만"이라고 적은 것은 공개 폴더에 없다. 빼는 것은 `scripts/public-guard.mjs`의 `HELD`에 있고, 옮기는 목록은 `node scripts/public-repo.mjs --list`로 본다.

| 명령 | 하는 일 | API 호출 |
|---|---|---|
| `node scripts/collect.mjs` | 끝난(`completed`) 새 주를 `data/cells`, `data/runs.json`에 적음 | 있음 |
| `node scripts/calc.mjs` | `data/cells`에서 장부 `data/ledger`를 만듦 | 없음 |
| `node scripts/todo-build.mjs` | `raw/`와 `data/`에서 `data/todo.json`(이름이 없던 질문, 확인할 글)을 만듦. 옛 폴더에만 있음 | 없음 |
| `node scripts/todo-check.mjs` | `data/todo.json`의 수를 `raw/`에서 따로 다시 셈. 다르면 종료 코드 1. 옛 폴더에만 있음 | 없음 |
| `node scripts/moving.mjs` | 이사 안의 수 `data/moving.json`을 만듦. `raw/`가 없는 복제본에서는 저장한 주별 집계로 다시 셈 | 없음 |
| `node scripts/build.mjs` | `data/`에서 `dist/`를 만듦. 장부와 `todo.json`은 새로 만들지 않음 | 없음 |
| `node scripts/update.mjs` | 수집 → 장부 계산 → 할 일 자료 만들기 → 맞춰 보기(이 두 단계는 옛 폴더에만) → 이사 안의 수 → 화면 만들기 | 있음 |
| `node scripts/update.mjs --no-collect` | 위에서 수집만 뺌. 판정 파일이나 이름표를 고친 뒤에 씀 | 없음 |
| `node scripts/publish.mjs` | 화면 시험과 전체 검사 뒤 올릴 커밋을 만들어 보여 줌. `--push`가 있어야 올리고, `--push`는 공개 폴더에서만 됨. 공개 폴더에서는 파일이 옛 폴더 HEAD의 공개 목록과 같은지 본 뒤 시험과 검사를 옛 폴더에서 돌림(옛 폴더의 `dist/`가 있어야 하고 두 폴더 모두 커밋하지 않은 것이 없어야 함) | 없음 |
| `node scripts/public-repo.mjs <공개 폴더> <승인한 커밋>` | 옛 폴더에서 돌림. 승인한 HEAD의 파일 가운데 공개 목록만으로 공개 폴더에 커밋 1개를 만듦(두 번째부터는 1개를 더함). 올리지 않음 | 없음 |
| `node scripts/public-guard.mjs install-old` | 옛 폴더에 올리기 검사(pre-push 훅)를 넣음. 이 PC의 옛 폴더에는 2026-12-29에 넣음 | 없음 |
| `node --test scripts/public-guard.test.mjs` | 올리기 검사 시험(인터넷 불필요) | 없음 |
| `node --test scripts/collect.test.mjs` | 장애 시험(키와 인터넷 불필요) | 없음 |
| `node --test scripts/moving.test.mjs` | 이사 안의 수 시험(`raw/` 없이도 됨) | 없음 |
| `bash /d/pc-lock/heavy.sh genrank-site -- node --test scripts/site.test.mjs` | 검색 노출(제목, 설명, og, 사이트맵, 색인 제외, 링크)과 안정성(만들기 실패, 360px, 자바스크립트 끔, 동작 파일 늦음, 없는 주소) 시험. 종료 코드 75는 다른 큰 검사가 도는 중. 옛 폴더에만 있음 | 없음 |

## 키 넣기

키는 환경 변수 `GENRANK_API_KEY`로만 읽는다. 파일, 명령 기록, 대화에 적지 않는다.

```powershell
$env:GENRANK_API_KEY = [Net.NetworkCredential]::new('', (Read-Host '키' -AsSecureString)).Password
```

```bash
read -rs GENRANK_API_KEY && export GENRANK_API_KEY   # Git Bash
```

## 매주 월요일 (일요일에는 부르지 않는다)

1. 키를 넣고 `node scripts/update.mjs`. 40개 질문 기준 약 46회, 3~4분. 어느 단계든 실패하면 거기서 멈추고 종료 코드 1로 끝나며, `dist/`는 지난주 화면 그대로다.
2. "수집 끝: 새 주 …" 줄과 `git diff --stat data/`를 본다. 새 주가 "없음"이면 아직 측정 중이다. 몇 시간 뒤에 다시 돌린다.
3. "확인할 글에 넣지 않은 새 후보 글"이나 "판정이 없어 확인할 글을 비워 둔 통장"의 수가 0이 아니면, `docs/데이터/할일자료.md`(옛 폴더에만 있음)의 3~7번대로 글을 읽어 판정한 뒤 `node scripts/update.mjs --no-collect`. 건너뛰어도 화면은 만들어지고, 그 통장의 확인할 글만 비거나 다음 순번 글이 된다.
   "이사 안의 수" 아래의 "확인하지 않아 … 세지 않은 이름"은 그 회사의 다른 표기인지 보고, 맞으면 `data/moving-firms.json`의 `spellings`에, 아니면 `seen`에 적고 `node scripts/moving.mjs`를 다시 돌린다. "처음 보는 이름"은 이어 주는 회사가 새로 보일 때만 분류를 더한다. 분류를 안 고쳐도 지어내서 세지 않는다.
4. `./verify.sh` (Git Bash). V62(목록에서 뺀 통장의 이유)가 떨어지면 새 주의 답을 읽고 `data/names.json`(옛 폴더에만 있음)의 이유에 적힌 읽은 주를 고치거나 `hide`를 다시 정한 뒤, `node scripts/update.mjs --no-collect`를 돌리고 다시 검사한다.
5. `node scripts/publish.mjs`로 올라갈 파일을 본다.
6. `data/`를 커밋한다. 올리려면 아래 "올린 뒤에 고친 것"을 따른다. 여기까지 모두 옛 폴더에서 한다.
7. `raw/` 폴더를 통째로(`raw/moving-key` 포함) 이 컴퓨터 밖의 개인 저장 장치에 복사한다. 공개 저장소나 공유 링크에는 두지 않는다.

G1 6번에 쓰는 12/27 주는 2026-12-28에 받아 반영했다(커밋 578040f).

## 첫 배포 (참가자가 좋다고 한 뒤)

차례: 팀 감사 통과 → 참가자 최종 검토에서 좋다 → 팀이 1~4 → 참가자가 휴대폰에서 공개 전환, Pages, 영상, 제출, 링크 9개(`submission/최종검토-2/배포순서.md`, 옛 폴더에만 있음).

**V26과 공개 폴더:** 첫 커밋 작성자가 참가자라, V26은 git 설정 `genrank.oldRepo`가 가리키는 옛 저장소의 기록에서 작성자를 보고 검사 파일이 옛 저장소와 같은지 본다. 3번의 `publish.mjs --push` 바로 앞에 옛 폴더에서 `./verify.sh --only V26 --target "<공개 폴더>"`(Git Bash)도 돌려 종료 코드 0을 본다. 공개 폴더의 검사를 고쳐 속이는 것은 이쪽에서만 잡힌다.

PowerShell, 한 줄씩. PC 화면에서 한다. SSH 접속에서는 Windows에 저장한 GitHub 로그인을 쓰지 못할 수 있다([Git Credential Manager 문서](https://github.com/git-ecosystem/git-credential-manager/blob/main/docs/credstores.md). 이 PC에서는 시험 안 함). 한 줄이라도 실패하면 다음 줄로 가지 않는다.

1. 지금 저장소 이름을 바꾸고 옛 폴더의 원격 주소를 바꾼다. **3번보다 먼저 한다.** 새 저장소가 같은 이름을 쓰면 옛 주소가 공개 저장소를 가리킨다.

   ```powershell
   cd "<옛 폴더>"                   # 이 PC에서 작업하는 genrank-2027 폴더. 그대로 치면 실패함
   gh repo rename genrank-2027-private --repo redjungi09/genrank-2027 --yes
   git remote set-url origin https://github.com/redjungi09/genrank-2027-private.git
   git remote get-url origin        # 끝이 genrank-2027-private.git 이어야 함
   git push origin master           # 비공개 사본을 최신으로
   ```

2. 새 비공개 저장소를 만든다. README, 라이선스를 넣지 않은 빈 저장소여야 한다.

   ```powershell
   gh repo create redjungi09/genrank-2027 --private
   ```

3. 공개 폴더를 만들고 새 저장소에 올린다. `<승인한 커밋>`은 감사 통과와 참가자 승인을 받은 커밋이고 옛 폴더의 HEAD여야 한다. `<공개 폴더>`는 옛 폴더 밖의 `genrank-2027-public` 폴더다. 이미 만들어 감사받은 폴더가 있으면 그대로 올린다(다시 만들면 커밋 주소가 달라진다).

   ```powershell
   node scripts/public-repo.mjs "<공개 폴더>" <승인한 커밋>
   node verify/run.mjs --only V26,V67,V68 --target "<공개 폴더>"   # 옛 폴더의 검사로 공개 폴더를 봄. 실패하면 멈춤
   node scripts/build.mjs            # 올리기 전 시험과 검사가 보는 dist. 옛 폴더에서
   cd "<공개 폴더>"
   git remote add origin https://github.com/redjungi09/genrank-2027.git
   git push origin master
   node scripts/publish.mjs --push   # 끝 줄이 `gh-pages에 올림`
   ```

4. 확인: `gh repo view redjungi09/genrank-2027 --json visibility,defaultBranchRef`가 `PRIVATE`, `master`이고 `git rev-list --count HEAD`가 1. 참가자에게 알린다.

참가자의 공개 전환부터 **되돌릴 수 없다.** 다시 비공개로 해도 남이 가져간 복사본은 남는다. 무료 요금제라(2026-12-29 확인, 비공개 저장소의 가지 보호 조회가 403 "Upgrade to GitHub Pro") 비공개에서는 Pages가 켜지지 않는다. 그래서 공개 전환 → Pages 켜기 순서다([GitHub 문서](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site), 2026-12-29 확인). 공개 뒤에는 `deploy/site.json`의 주소를 키 없는 브라우저로 열고, 자바스크립트를 끈 채 제목, 본문, `share.png`를 확인한다.

## 올린 뒤에 고친 것

바뀐 점 5줄 → MAY bot → 참가자 좋다 → 팀이 올림. 답이 없으면 올리지 않는다. 공모전 페이지에 다시 내기는 참가자가 한다.

옛 폴더에서 고치고 커밋해 `git push origin master`(비공개 사본) 한 뒤:

```powershell
node scripts/public-repo.mjs "<공개 폴더>" <승인한 커밋> -m "고친 내용 한 줄"
node verify/run.mjs --only V26,V67,V68 --target "<공개 폴더>"
node scripts/build.mjs
cd "<공개 폴더>"
git push origin master
node scripts/publish.mjs --push
```

승인한 커밋이 옛 폴더의 HEAD가 아니면 멈춘다. 그 뒤에 바뀐 것까지 보고 다시 승인받는다.

## 올리기 검사

맨손 `git push`(pre-push 훅)와 `publish.mjs --push` 둘 다 본다. 막히면 `올리기 막음`과 까닭이 나온다. `git push --no-verify`와 훅 지우기는 검사를 건너뛰므로 하지 않는다.

| 어디서 | 막는 것 |
|---|---|
| 공개 폴더 | (가) 조상에 옛 저장소 커밋 (나) `grading/`, 옛 기록에만 있고 지금은 없는 파일, 공개 목록에서 뺀 파일 (다) 원격 주소가 `-private`이거나 원격에 옛 커밋이 있음. 옛 폴더를 못 찾아도 막음 |
| 옛 폴더 | 옛 기록이 없는 원격(빈 저장소, 공개 저장소)으로 올리기 |

옛 저장소를 새로 clone한 폴더에는 훅이 없다. 작업은 이 PC의 옛 폴더에서만 한다.

## 검색에 알리기

배포한 날 함께 요청한다. **참가자 계정이 드는 일**(구글 계정, 네이버 계정)이다. 낼 사이트맵은 `https://redjungi09.github.io/genrank-2027/sitemap.xml`이다. 사이트가 하위 폴더라 `robots.txt`를 도메인 맨 위에 둘 수 없으므로 직접 낸다.

1. 구글 [Search Console](https://search.google.com/search-console): "URL 접두어"로 `https://redjungi09.github.io/genrank-2027/`를 더하고(끝의 `/`까지), 소유 확인은 HTML 태그나 HTML 파일을 고른 뒤 Sitemaps에 `sitemap.xml`을 낸다.
2. 네이버 [서치어드바이저](https://searchadvisor.naver.com/): 사이트를 등록하고 소유를 확인한 뒤 "요청 → 사이트맵 제출"에 낸다. 저장소 하위 경로 주소를 사이트로 받는지는 확인 못 했다. `https://redjungi09.github.io`만 받으면 그 주소의 저장소를 따로 만들어야 하므로 그때 정한다.
3. 소유 확인 값(태그나 파일)은 화면 만들기에 넣고 다시 올려야 한다. 지금 만들기에는 넣는 자리가 없어 값을 받으면 더한다. 두 누리집의 화면은 직접 열어 확인하지 못했다.

한도: 사이트 1GB, 월 전송 100GB(권고 한도) ([Pages 한도](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits)).

## 문제가 생기면

어떤 실패든 `dist/`와 올라간 화면은 바뀌지 않는다. 먼저 `갱신 실패:` 줄(수집만 돌렸으면 `수집 실패:` 줄)을 본다.

| 오류 줄 | 뜻 | 할 일 |
|---|---|---|
| `data/cells는 있는데 장부(data/ledger)가 없음` | 계산을 안 했거나 장부를 지움 | `node scripts/calc.mjs` 뒤 다시 만듦 |
| `환경 변수 GENRANK_API_KEY가 없음` | 키를 안 넣음 | 위의 "키 넣기" |
| `키가 거부됨(401)` | 키가 틀리거나 정지됨 | 다시 돌리지 말고 키를 확인 |
| `429 …`, `하루 300회를 다 씀`, `남은 횟수가 0` | 한도 | 알려 준 시각 뒤, 또는 다음 날 다시 돌림. 받은 것은 다시 부르지 않음 |
| `일요일(KST)에는 부르지 않음` | 일요일 | 월요일에 돌림 |
| `연결 실패`, `서버 오류 5xx` | API 장애 | 몇 시간 뒤 다시. 급하면 지난주 화면을 그대로 둠 |
| `측정된 칸이 하나도 없음` | 빈 답이 옴 | 나중에 다시. 치운 답은 `raw/*.rejected` |
| `셀 8개를 사람이 정해야 함` | 질문이 8개를 넘었고 지난주 질문이 빠짐 | 어느 8개를 셀지 정함. 그때까지 지난주 유지 |
| `모르는 답 모양`, `옛 답이거나 모양이 다름` | API가 바뀌었거나 옛 캐시 | API 문서를 확인 |
| `todo-build.mjs 실패`, 위에 `칸과 원본이 다른 답 N개`나 `ENOENT … raw` | 옛 폴더에만: `raw/`의 답이 빠졌거나 칸 파일과 다름 | 원본이 있는 컴퓨터에서 마지막 3주의 답 파일을 확인 |
| `todo-build.mjs 실패`, 위에 `SyntaxError` | 옛 폴더에만: 손으로 고친 JSON(`data/page-review.json` 등)이 깨짐 | 고친 뒤 `node scripts/update.mjs --no-collect` |
| `todo-check.mjs 실패` | 옛 폴더에만: `data/todo.json`이 원본이나 손 판정과 다름 | 위의 `다름` 목록을 보고 고친 뒤 `--no-collect` |
| `이름을 정하지 않은 AI` | GenRank에 새 AI가 들어옴 | `data/moving-firms.json`의 `ais`에 화면에 쓸 이름을 더한 뒤 `--no-collect` |
| `원본이 N개. 저장한 집계는 …`, `… 통장 칸의 질문은 N개`, `이사 답을 센 것이 없음`, `다시 셀 수 없음` | 이사 답의 `raw/`가 빠졌거나, 원본 없는 곳에서 분류를 고침 | 원본이 있는 컴퓨터에서 `node scripts/moving.mjs` |
| `names가 이사 통장과 다름`, `분류(…)와 ties의 앞 이름이 어긋남` | `data/moving-firms.json`을 잘못 고침 | 말한 이름을 고침 |
| `raw/moving-key가 64자리 임의의 값이 아님`, `주마다 순위 글 번호에 섞은 값이 다름` | 섞는 값이 깨졌거나 바뀜 | 백업의 `raw/moving-key`를 되돌림. 백업이 없고 모든 주의 원본(`raw/`)이 있으면 그 파일을 지우고 `node scripts/moving.mjs` |
| `data/cells에 이사 통장이 없음`, `data/moving-firms.json이 없음` | 이사 통장이나 손으로 적은 파일이 빠짐 | 말한 파일을 `git checkout -- <파일>`로 되돌림 |
| `올리기 막음` | 올리기 검사에 걸림. 올라간 것은 없음 | 위 "올리기 검사"를 보고 까닭을 고침. 옛 폴더에서 새 저장소로 올리려 했다면 공개 폴더에서 올림 |
| `승인한 커밋(…)이 지금 HEAD(…)와 다름` | 승인 뒤에 옛 폴더에 커밋이 더해짐 | 바뀐 것을 보고 다시 승인받음 |
| `dist/… 없음` (올리기) | 화면을 안 만듦 | `node scripts/build.mjs` 뒤 다시 |
| `화면 시험 …`, `검사 …`, `배포판 시험 종료 코드 N. 올리지 않음` | 위에 적힌 항목이 떨어짐 | 올라간 것은 없음. 떨어진 항목을 고친 뒤 다시. 다른 큰 검사가 도는 중이면 끝난 뒤 다시 |

갱신이 중간에 실패하면 `data/`에는 새 주가 이미 적혀 있고 옛 폴더의 `data/todo.json`은 옛것일 수 있다. 이때 `build.mjs`만 돌리지 말고 `update.mjs`를 다시 돌린다. 받아 둔 답은 다시 부르지 않는다.

호출 기록은 `raw/calls.jsonl`(시각, 주소, 상태, 남은 횟수)이다. 키는 적히지 않는다.

## 되돌리기

급히 화면을 내릴 때는 Settings → Pages에서 "Your site is live at" 옆 메뉴의 Unpublish site를 누른다([GitHub 문서](https://docs.github.com/en/pages/getting-started-with-github-pages/unpublishing-a-github-pages-site)).

올린 화면을 이전 것으로 바꾼다. **공개 폴더에서** 한다. 강제 push를 쓰지 않는다.

```bash
git fetch origin gh-pages
git log --oneline origin/gh-pages            # 돌아갈 커밋 <old>를 고름
git push origin $(git commit-tree <old>^{tree} -p origin/gh-pages -m "deploy: 되돌림"):refs/heads/gh-pages
```

## 손으로 봐야 하는 것

- 브랜드가 GenRank에서 합쳐지면 `entityId`가 바뀔 수 있다. 어느 통장의 추천이 갑자기 0이 되면 `/brands`와 견준다.
- 없어진 질문은 새 주에서 빠진다. 바뀐 질문(`replaced_by`)은 새 질문으로 들어온다.
- `node scripts/g1.mjs build`(옛 폴더에만 있음)는 12/6~12/20을 `raw/`에서 다시 만들고, 수집기가 더한 그 뒤의 주는 남긴다. G1 판정용이라 주간 갱신에는 필요 없다.
- 주간 실행은 아직 자동이 아니다. 컴퓨터를 켜고 직접 돌린다.

## 확인 못 함 (실제 호출이나 실제 배포로만 알 수 있음)

- 401, 404, 429, `failed` 상태 답의 진짜 본문.
- 이사 안의 수 단계가 진짜 새 주를 받아 도는 것. 저장한 12/27 주까지의 답과 지어낸 새 주로만 확인했다(2026-12-29).
- 12/23에 월 남은 횟수가 9,900에서 멈췄던 까닭. 그 뒤로는 다시 줄었다(12/25 9,899, 12/28 9,852). `raw/calls.jsonl`의 `monthLeft`로 본다.
- GitHub Pages에 실제로 올린 화면. GitHub 설정 화면도 직접 열어 보지 않고 문서로만 확인했다.
- 저장소 이름 바꾸기, 새 저장소 만들기, 새 저장소로 올리기. 명령은 도움말로만 확인했고, 검사와 올리기는 이 PC의 임시 저장소로만 시험했다(2026-12-29).
- SSH 접속에서 `git push`가 되는지.
