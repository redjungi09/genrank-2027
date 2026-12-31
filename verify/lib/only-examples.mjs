// 이사 전용 저장소의 예시. 지어낸 화면이 아니라 이 저장소의 공개 파일을 그대로 옮겨 화면을 만들고, 한 곳만 틀리게 고친 뒤 노린 까닭으로 떨어지는지 본다.
// 고치는 곳은 모두 임시 폴더다. 예시마다 한 번만 고치고, 고칠 글이 없으면 예시를 못 만든 것으로 멈춘다.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { cleanEnv } from './checks.mjs';
import { OLDNAME, OLDWORD } from './appname.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const go = (cmd, args, cwd) => { const r = spawnSync(cmd, args, { cwd, encoding: 'utf8', env: cleanEnv(), maxBuffer: 1 << 26 }); if (r.status !== 0) throw new Error(`예시를 못 만듦: ${cmd} ${args.join(' ')}: ${(r.stderr || r.stdout || '').slice(0, 300)}`); return r.stdout; };
const git = (cwd, ...a) => go('git', ['-c', 'user.name=예시', '-c', 'user.email=example@example.invalid', '-c', 'core.autocrlf=false', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...a], cwd);
// 공개 목록은 앞 저장소에서는 scripts/public-repo.mjs가, 공개 저장소에서는 git이 안다
function files() {
  const bankbook = fs.existsSync(path.join(ROOT, 'web/render.mjs')), out = bankbook ? go(process.execPath, ['scripts/public-repo.mjs', '--list'], ROOT) : go('git', ['-c', 'core.quotepath=false', 'ls-files'], ROOT);
  return out.split(/\r?\n/).filter((f) => f && fs.existsSync(path.join(ROOT, f)));
}
export function base(dir) {
  const verify = fs.readdirSync(path.join(ROOT, 'verify'), { withFileTypes: true }).filter((x) => x.isFile()).map((x) => `verify/${x.name}`);
  for (const f of new Set([...files(), ...verify])) { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.copyFileSync(path.join(ROOT, f), path.join(dir, f)); }
  go(process.execPath, ['scripts/build.mjs'], dir); git(dir, 'init', '-q'); git(dir, 'add', '-A'); git(dir, 'commit', '-q', '-m', '예시');
}
export function plant(from, dir, x) {
  fs.cpSync(from, dir, { recursive: true });
  const at = (f) => path.join(dir, f), inner = fs.readdirSync(at('dist/moving')).filter((f) => f.endsWith('.html')).sort(), where = { 이름쪽: inner.filter((f) => f.startsWith('moving-')), 질문쪽: inner.filter((f) => f.startsWith('q-')) };
  const resolve = (f) => (where[f] ? `dist/moving/${where[f][0]}` : f);
  const put = (f, t) => { fs.mkdirSync(path.dirname(at(f)), { recursive: true }); fs.writeFileSync(at(f), t); };
  const edit = (f, a, b) => { const p = resolve(f), t = fs.readFileSync(at(p), 'utf8').replace(/\r\n/g, '\n'), y = t.replace(a, b); if (y === t) throw new Error(`틀린 예시를 못 만듦: ${p} ${a}`); fs.writeFileSync(at(p), y); };
  const json = (f, g) => { const p = f === '칸' ? `data/cells/${fs.readdirSync(at('data/cells')).filter((y) => y.endsWith('.json')).sort()[0]}` : f, j = JSON.parse(fs.readFileSync(at(p), 'utf8')); g(j); put(p, `${JSON.stringify(j, null, 1)}\n`); };
  x.edit({ dir, put, edit, json, commit: (say = '고침') => { git(dir, 'add', '-A'); git(dir, 'commit', '-q', '--allow-empty', '-m', say); } });
}

const E = (f, a, b) => (d) => d.edit(f, a, b), MAIN = (f, t) => E(f, '</main>', `${t}</main>`), CSS = (t) => (d) => d.edit('dist/moving.css', /$/, `\n${t}\n`), SAVED = (f) => (d) => { f(d); d.commit(); };
const HOME = 'dist/index.html', ALL = 'dist/moving/all.html', NAMES = 'dist/moving/index.html', JS = 'dist/moving.js', TABLE = 'verify/omitted.json', DOC = 'verify/README.md';
const WHY = '이 저장소에서는 보지 않아도 된다고 적은 까닭';
// 뺄 수 있는 것은 볼 것이 없는 검사뿐이다. 통장 화면이 조금이라도 있으면 다시 돈다
export const ONLY_GOOD = [
  { check: 'V75', name: '이사 전용: 표와 README가 맞고 볼 것이 없는 검사만 빠짐', says: /이사 전용 저장소\. 검사 \d+가지 가운데 \d+가지를 뺌: V/, edit: () => {} },
  { check: 'V10', name: '이사 전용: GenRank의 질문을 글자 그대로 옮김', edit: MAIN('이름쪽', '<p>장거리 이사에 가장 좋은 이삿짐센터는?</p>') },
  { check: 'V68', name: '이사 전용: 파일과 지난 커밋에 옛 이름이 없음', says: /통과 +V68 .*지난 커밋까지/, edit: (d) => { d.put('docs/a.md', '1\n'); d.commit(); } },
  { check: 'V71', name: '이사 전용: 원본 없이 바깥 글 주소를 모두 셈', says: /바깥 글 주소를 모두 세어 \d+개/, edit: () => {} },
];
export const ONLY_LACK = [
  { check: 'V47', why: '이상인 그림이 없음', name: '첫 화면의 짐차 그림을 뺌', edit: E(HOME, /<svg id="truck"[\s\S]*?<\/svg>/, '') },
  { check: 'V43', why: '아직 없음  V43', name: '통장 화면의 코드가 있으면 빼지 않고 돌림', edit: (d) => { d.put('web/render.mjs', 'export {};\n'); } },
  { check: 'V54', why: '아직 없음  V54', name: '통장 화면이 배포판에 있으면 빼지 않고 돌림', edit: (d) => { d.put('dist/b/a/index.html', '<!doctype html><title>통장</title>'); } },
];
export const ONLY_BAD = [
  { check: 'V75', why: 'V43: verify/README.md의 "이사 전용 저장소에서 뺀 검사"에 까닭을 적은 줄이 없음', name: '뺀 검사를 README에 안 적음', edit: E(DOC, /^\| V43 \|.*\n/m, '') },
  { check: 'V75', why: 'V43: 뺀 까닭이 없거나 너무 짧음', name: '까닭 없이 뺌', edit: (d) => d.json(TABLE, (j) => { j.checks.V43.why = '필요 없음'; }) },
  { check: 'V75', why: 'V49: 이사 저장소에서도 볼 것이 있는 검사라 뺄 수 없음', name: '이사 화면 검사를 뺌', edit: (d) => { d.json(TABLE, (j) => { j.checks.V49 = { needs: '통장 화면', why: WHY }; }); d.edit(DOC, /^(\| V43 \|.*\n)/m, `$1| V49 | 판정 | ${WHY} |\n`); } },
  { check: 'V75', why: 'V19: 이사 저장소에서도 볼 것이 있는 검사라 뺄 수 없음', name: '키 검사를 뺌', edit: (d) => d.json(TABLE, (j) => { j.checks.V19 = { needs: '통장 화면', why: WHY }; }) },
  { check: 'V75', why: 'V45: 무엇이 없어서 빼는지(needs)가', name: '없다고 한 것이 정해 둔 것이 아님', edit: (d) => d.json(TABLE, (j) => { j.checks.V45.needs = '시간'; }) },
  { check: 'V75', why: 'V14: README에는 뺐다고 적었는데 표(verify/omitted.json)에 없음', name: 'README에만 뺐다고 적음', edit: E(DOC, /^(\| V43 \|.*\n)/m, `$1| V14 | 넘침 | ${WHY} |\n`) },
  { check: 'V75', why: '뺀 검사의 표에 없는 번호 V99', name: '없는 번호를 뺌', edit: (d) => d.json(TABLE, (j) => { j.checks.V99 = { needs: '통장 화면', why: WHY }; }) },
  { check: 'V75', why: '통장 화면(b)이 있는데 통장 화면의 코드(web/render.mjs)가 없음', name: '통장 화면이 있는데 이사 전용으로 뺌', edit: (d) => d.put('dist/b/a/index.html', '<!doctype html><title>통장</title>') },
  { check: 'V75', why: '통장 화면(pages.json)이 있는데', name: '통장 주소표가 있는데 이사 전용으로 뺌', edit: (d) => d.put('dist/pages.json', '{}') },
  { check: 'V75', why: '이사가 아닌 업종의 통장 1개', name: '다른 업종 통장이 있는데 이사 전용으로 뺌', edit: (d) => d.json('칸', (j) => { j.bankbook.categoryId = 'products-example'; }) },
  { check: 'V75', why: '통장 화면의 표시가 있음', name: '이사 화면에 통장을 끼워 넣음', edit: MAIN('질문쪽', '<p data-check="balance">40번 물어 3번</p>') },
  // 옛 앱 이름(결정 0053). 글자는 appname.mjs가 나눠 적어 두어 이 파일에는 그대로 없다
  { check: 'V75', why: 'V68: 이사 저장소에서도 볼 것이 있는 검사라 뺄 수 없음', name: '옛 이름 검사를 뺌', edit: (d) => d.json(TABLE, (j) => { j.checks.V68 = { needs: '통장 화면', why: WHY }; }) },
  { check: 'V75', why: 'V67: 이사 저장소에서도 볼 것이 있는 검사라 뺄 수 없음', name: '배포판의 옛 이름 검사를 뺌', edit: (d) => d.json(TABLE, (j) => { j.checks.V67 = { needs: '통장 화면', why: WHY }; }) },
  { check: 'V67', why: '배포판 index.html:', name: '이사 전용: 화면을 만드는 코드에 옛 이름', edit: E('web/moving-view.mjs', /이삿짐 누가 날라/g, OLDNAME) },
  { check: 'V68', why: 'README.md:1 옛 앱 이름', name: '이사 전용: 공개하는 글에 옛 이름', edit: SAVED(E('README.md', /^/, `${OLDWORD}\n`)) },
  { check: 'V68', why: `docs/${OLDWORD}.md: 파일 이름에 옛 앱 이름`, name: '이사 전용: 파일 이름이 옛 이름', edit: SAVED((d) => d.put(`docs/${OLDWORD}.md`, '1\n')) },
  { check: 'V68', why: '지난 커밋의 docs/old.md:1 옛 앱 이름', name: '이사 전용: 지웠지만 지난 커밋에 옛 이름', edit: (d) => { d.put('docs/old.md', `${OLDNAME}\n`); d.commit(); fs.rmSync(path.join(d.dir, 'docs/old.md')); d.commit(); } },
  { check: 'V68', why: '커밋 글 ', name: '이사 전용: 커밋 글에 옛 이름', edit: (d) => d.commit(OLDNAME) },
  { check: 'V02', why: '이번 주 추천: 화면 9, 정답', name: '이름 쪽의 추천 수가 틀림', edit: E('이름쪽', /(<p class="week">\S+ 주 AI \d+곳 중 )\d+곳/, '$19곳') },
  { check: 'V02', why: '칸 그림: 화면', name: '이름 쪽의 칸 그림이 수와 다름', edit: E('이름쪽', '<i class="on"></i>', '<i></i>') },
  { check: 'V02', why: '추천으로 나온 이름과 AI 수가 칸 파일과 다름', name: '질문 쪽의 AI 수가 틀림', edit: E('질문쪽', /AI \d+곳(?=<\/span>)/, 'AI 9곳') },
  { check: 'V02', why: '센 답: 화면', name: '셈 방법의 답 수가 틀림', edit: E(ALL, /한 답 [\d,]+개/, '한 답 9개') },
  { check: 'V07', why: '"Source: GenRank.com" 없음', name: '질문 쪽에 출처가 없음', edit: E('질문쪽', /Source:\s*GenRank\.com|Source: ?/g, '') },
  { check: 'V08', why: '제목이(가) /와 같음', name: '셈 방법의 제목이 첫 화면과 같음', edit: (d) => d.edit(ALL, /<title>[^<]*<\/title>/, '<title>이삿짐 누가 날라 · AI 추천 이사 답은 어디를 봤나</title>') },
  { check: 'V09', why: '자바스크립트를 끄면 AI가 추천한 수가 안 보임', name: '추천 수를 숨겨 둠', edit: E('이름쪽', '<div id="ai">', '<div id="ai" hidden>') },
  { check: 'V10', why: '품질과 판매 순위: "가장 좋은"', name: '이름 쪽에서 우리 말로 "가장 좋은"', edit: MAIN('이름쪽', '<p>가장 좋은 이삿짐센터예요.</p>') },
  { check: 'V10', why: '품질과 판매 순위: "판매 순위"', name: '셈 방법에서 판매 순위라고 함', edit: MAIN(ALL, '<p>판매 순위예요.</p>') },
  { check: 'V12', why: '원화 표시', name: '질문 쪽에 값을 적음', edit: MAIN('질문쪽', '<p>보통 30만 원</p>') },
  { check: 'V13', why: 'image-alt', name: '이름 쪽에 설명 없는 그림', edit: MAIN('이름쪽', '<img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=">') },
  { check: 'V14', why: '360px를 넘음', name: '질문 쪽의 넓은 상자', edit: MAIN('질문쪽', '<div style="width:500px">넓은 상자</div>') },
  { check: 'V14', why: '44px보다 작은 누르는 곳', name: '셈 방법의 작은 버튼', edit: MAIN(ALL, '<button style="min-height:20px;height:20px;padding:0">작은 버튼</button>') },
  { check: 'V15', why: 'Tab으로 "문자 복사"에 못 감', name: '문자 복사를 키보드로 못 감', edit: (d) => { d.edit(NAMES, 'id="copy"', 'id="copy" tabindex="-1"'); } },
  { check: 'V15', why: '초점 표시가 없음', name: '초점 테두리를 지움', edit: CSS('#copy:focus,#copy:focus-visible{outline:none!important;box-shadow:none!important}') },
  { check: 'V16', why: '질문 목록이 없음', name: '셈 방법에서 질문 쪽으로 못 감', edit: E(ALL, /href="q-/g, 'href="./#q-') },
  { check: 'V17', why: '바깥 연결을 끊으면 판정이나 문자가 안 보임', name: '이름 쪽의 문자를 비워 둠', edit: (d) => { d.edit('이름쪽', /(id="sms"[^>]*>)[^<]*/, '$1'); d.edit('이름쪽', /<script src="[^"]*" defer[^>]*><\/script>/, ''); } },
  { check: 'V27', why: '다시 센 줄이 README.md에 적은 것과 다름', name: '저장한 집계를 바꾸고 README는 그대로', edit: SAVED((d) => d.json('data/moving.json', (j) => { for (const a of Object.values(j.weeks.at(-1).ais)) a.cites += 1; })) },
  { check: 'V27', why: '새 폴더에서 만든 화면', name: '만들지 않은 화면을 배포 폴더에 넣음', edit: (d) => d.put('dist/moving/zz.html', '<!doctype html><title>남은 화면</title>') },
  { check: 'V28', why: 'Lighthouse 검색 노출', name: '이름 쪽이 검색을 막고 제목이 없음', edit: (d) => { d.edit('이름쪽', /<title>[^<]*<\/title>/, '<meta name="robots" content="noindex">'); } },
  { check: 'V29', why: '센 수가 있는 화면에 "겹쳐 센 건 이 서비스예요" 없음', name: '질문 쪽에 누가 셌는지 없음', edit: E('질문쪽', /겹쳐 센 건 이 서비스예요/g, '') },
  { check: 'V36', why: '글자 대비', name: '질문 쪽의 흐린 글자', edit: MAIN('질문쪽', '<p style="color:#999">흐린 글자</p>') },
  { check: 'V37', why: '첫 화면으로 가는 링크가 없음', name: '404에서 첫 화면으로 못 감', edit: E('dist/404.html', /<a ([^>]*)href="[^"]*"/g, '<a $1href="/nowhere/"') },
  { check: 'V37', why: '404.html이 없음', name: '404 안내가 없음', edit: (d) => fs.rmSync(path.join(d.dir, 'dist/404.html')) },
  { check: 'V38', why: '지금 자료 /moving/q-', name: '질문 쪽이 넘침', edit: MAIN('질문쪽', '<p style="width:1500px">넓은 글</p>') },
  { check: 'V39', why: '글자 200%로 다 편 /moving/q-', name: '질문 쪽의 글이 200%에서 넘침', edit: MAIN('질문쪽', '<p style="white-space:nowrap">글자를 키우면 옆으로 넘치는 한 줄</p>') },
  { check: 'V40', why: 'design.md에 없는 색 #ff0000', name: '이사 화면에 문서에 없는 빨강', edit: CSS('h2{color:#ff0000}') },
  { check: 'V42', why: '강조한 버튼 3개', name: '질문 쪽에 강조한 버튼이 둘', edit: MAIN('질문쪽', '<a class="btn cta" href="./">하나</a><a class="btn cta" href="../">둘</a>') },
  { check: 'V44', why: '의 결과가 나와야 함', name: '붙여 쓴 이름을 못 찾음', edit: E(JS, /const flat = \(t\) => [^\n]*/, 'const flat = (t) => t;') },
  { check: 'V49', why: '판정보다 크거나 같은 글이 있음', name: '판정을 작은 글로 적음', edit: CSS('#verdict,#verdict *{font-size:12px!important}') },
  { check: 'V49', why: '판정이 360x740 첫 화면 밖', name: '판정이 아래로 밀림', edit: CSS('#verdict{margin-top:900px!important}') },
  { check: 'V50', why: '360x740 첫 화면 밖', name: '문자 복사가 아래로 밀림', edit: CSS('.card.send{margin-top:500px!important}') },
  { check: 'V50', why: '옆의 버튼과 똑같이 생김', name: '문자 복사와 문자 앱이 같은 모양', edit: CSS('#copy,#open{background:#fff!important;color:#000!important}') },
  { check: 'V57', why: '지금 자료: ', name: '첫 화면의 비율이 틀림', edit: E(HOME, /\d+번 중 1번/, '2번 중 1번') },
  { check: 'V58', why: '은(는) AI 답에 나온 이름인데', name: '나온 적 있는 이름을 없다고 함', edit: E(JS, 'const n = data.seen[name];', 'const n = undefined;') },
  { check: 'V59', why: '에 센 범위(', name: '이름 쪽에 센 범위가 없음', edit: E('이름쪽', /출처가 달린 답만/g, '') },
  { check: 'V61', why: '404.html에 noindex가 없어', name: '404가 검색에 잡힘', edit: E('dist/404.html', /<meta name="robots"[^>]*>/, '') },
  { check: 'V61', why: '사이트맵에 없음', name: '질문 쪽이 사이트맵에 없음', edit: E('dist/sitemap.xml', /<url>(?:(?!<\/url>)[\s\S])*\/q-(?:(?!<\/url>)[\s\S])*<\/url>/, '') },
  { check: 'V66', why: '(으)로 가는 링크가 없음', name: '이름 쪽에서 첫 화면으로 못 감', edit: E('이름쪽', /href="\.\.\/"/g, 'href="./#"') },
  { check: 'V76', why: '검색 설명에 마침표가 겹침', name: '이사 전용: 이름 쪽의 검색 설명에 겹마침표(감사 235번)', edit: E('이름쪽', /(name="description" content="[^"]*아니에요\.)/, '$1.') },
  { check: 'V76', why: '공유 설명에 줄바꿈이 들어 있음', name: '이사 전용: 이름 쪽의 공유 설명에 줄바꿈(감사 235번)', edit: E('이름쪽', /(property="og:description" content="[^"]*\.) /, '$1\n') },
  { check: 'V76', why: '/404.html: 검색 설명에 마침표가 겹침', name: '이사 전용: 404의 검색 설명에 겹마침표', edit: E('dist/404.html', /(name="description" content="[^"]*\.)"/, '$1."') },
  { check: 'V71', why: '100개까지만 공개함', name: '이사 전용: 바깥 글 주소가 101개를 넘음', edit: SAVED((d) => d.put('docs/links.md', Array.from({ length: 101 }, (_, i) => `- https://blog.example.com/post-${i + 1}\n`).join(''))) },
  { check: 'V73', why: '다른 업종의 이름표 products-tea', name: '이사 전용: 다른 업종의 자료', edit: SAVED((d) => d.put('data/tea.json', '{"category":"products-tea"}\n')) },
  { check: 'V73', why: '이사 통장에 없는 장부', name: '이사 전용: 이사 통장에 없는 장부', edit: SAVED((d) => d.put('data/ledger/tea-1.json', '{"weeks":[],"category":"services-tea"}\n')) },
];
