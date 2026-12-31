// 이사 전용 저장소에서 통장 화면 대신 이사 화면을 보는 검사. 번호와 뜻은 통장 화면의 검사와 짝이다. 제품의 코드(web/, scripts/)는 부르지 않고 만든 화면만 본다.
// 이름 20쪽, 질문 8쪽, 셈 방법, 첫 화면, 이름 넣는 화면, 404를 모두 본다. 수의 정답은 칸 파일(data/cells)과 주별 집계(data/moving.json의 weeks)에서 따로 센다.
import fs from 'node:fs';
import path from 'node:path';
import { parse } from 'node-html-parser';
import { ToolProblem, cleanEnv, copyProject, drop, everyPage, plus, read, run, seenText, squash, tmp, walk } from './checks.mjs';
import { CALLS, HOME, LAYOUT, LONG, LONGQ, NAMES, NOWHERE, PHONE, SCALES, each, group, lines, openAll, site } from './design.mjs';
import { openSite } from './browser.mjs';
import { recount } from './moving.mjs';
import { md } from './past.mjs';

const APP = '이삿짐 누가 날라', num = (n) => n.toLocaleString('ko-KR'), bare = (t) => t.replace(/[\s\u00A0]+/g, '');
const json = (root, f) => JSON.parse(read(path.join(root, f)));
const meta = (h, n) => h.querySelector(`meta[name="${n}"],meta[property="${n}"]`)?.getAttribute('content') ?? '';
const noindex = (h) => /noindex|none/i.test(meta(h, 'robots'));
export const every = (c) => [HOME(c), NAMES(c), ...c.inner];
const kinds = (c) => ({ names: c.inner.filter((u) => c.html(u)?.querySelector('#result[data-n]')), questions: c.inner.filter((u) => /\/q-/.test(u)), all: c.inner.filter((u) => /\/all\.html$/.test(u)) });
const nameOf = (c, u) => c.html(u).querySelector('#result').getAttribute('data-n');
const last = (c) => c.cells.map((x) => x.weeks.at(-1).week).sort().at(-1);
// 칸 파일에서: 그 이름을 그 주에 추천한 AI 수와 잰 AI 수
const count = (b, w) => { const l = Object.values(b.weeks.find((x) => x.week === w)?.cells ?? {}).map((q) => Object.values(q)).filter((v) => v.length); return { of: l.filter((v) => v.some((x) => x !== null)).length, n: l.filter((v) => v.includes(1)).length }; };
const short = (c) => { const k = kinds(c), bad = []; if (k.names.length !== c.cells.length) bad.push(`이름 쪽 ${k.names.length}개. 통장은 ${c.cells.length}개`); const q = new Set(c.cells.flatMap((x) => x.questions.map((y) => y.id))).size; if (k.questions.length !== q) bad.push(`질문 쪽 ${k.questions.length}개. 질문은 ${q}개`); if (k.all.length !== 1) bad.push('질문과 셈 방법 쪽(all.html)이 없음'); return bad; };

// ---------- V02 이름 쪽, 질문 쪽, 셈 방법의 수 ----------
export function v02(c, rawToo) {
  const bad = short(c), k = kinds(c), M = json(c.root, 'data/moving.json'), T = recount({ m: M, firms: json(c.root, 'data/moving-firms.json') }), w = last(c); let n = 0;
  const eq = (at, got, want) => { n++; if (String(got) !== String(want)) bad.push(`${at}: 화면 ${got ?? '없음'}, 정답 ${want}`); };
  const ids = Object.fromEntries(c.cells[0].ais.map((a) => [a.name.replace(' AI', ''), a.id])), weeks = T.weeks.filter((x) => c.cells[0].weeks.some((y) => y.week === x)), before = weeks.at(-2);
  for (const u of k.names) {
    const h = c.html(u), b = c.cells.find((x) => x.bankbook.brand === nameOf(c, u)); if (!b) { bad.push(`${u}: "${nameOf(c, u)}"의 통장이 없음`); continue; }
    const t = squash(h.querySelector('#ai .week')?.text ?? ''), m = t.match(/^(\d+\/\d+) 주 AI (\d+)곳 중 (\d+)곳이 추천했어요 \((\d+\/\d+) 주는 (\d+)곳 중 (\d+)곳\)/), a = count(b, w), z = count(b, before);
    ['이번 주', '이번 주 AI', '이번 주 추천', '지난주', '지난주 AI', '지난주 추천'].forEach((x, i) => eq(`${u} ${x}`, m?.[i + 1], [md(w), a.of, a.n, md(before), z.of, z.n][i]));
    eq(`${u} 칸 그림`, `${h.querySelectorAll('#ai .dots i').length}/${h.querySelectorAll('#ai .dots i.on').length}`, `${a.of}/${a.n}`);
    const rows = h.querySelectorAll('#book li'); eq(`${u} AI별 줄`, rows.length, c.cells[0].ais.length);
    for (const r of rows) { const id = ids[squash(r.querySelector('span')?.text ?? '')], want = weeks.map((x) => { const v = Object.values(b.weeks.find((y) => y.week === x)?.cells?.[id] ?? {}); return v.length ? (v.includes(1) ? 'on' : '') : 'na'; }).join(), got = r.querySelectorAll('i').map((i) => i.getAttribute('class') ?? '').join(); eq(`${u} ${squash(r.querySelector('span')?.text ?? '')} 칸`, got, want); }
  }
  for (const u of k.questions) {
    const h = c.html(u), q = c.cells.flatMap((x) => x.questions).find((x) => u.endsWith(`/q-${x.slug}.html`)); if (!q) { bad.push(`${u}: 맞는 질문이 없음`); continue; }
    eq(`${u} 질문`, squash(h.querySelector('h1')?.text ?? ''), squash(q.text));
    const want = c.cells.map((b) => [b.bankbook.brand, Object.values(b.weeks.find((x) => x.week === w)?.cells ?? {}).filter((v) => v[q.id] === 1).length]).filter(([, v]) => v).map(([a, v]) => `${a} ${v}`).sort();
    const got = h.querySelectorAll('.list li').map((l) => `${squash(l.querySelector('a')?.text ?? '')} ${squash(l.querySelector('span')?.text ?? '').match(/AI (\d+)곳$/)?.[1]}`).sort(); n += want.length; if (got.join() !== want.join()) bad.push(`${u}: 추천으로 나온 이름과 AI 수가 칸 파일과 다름. 화면 ${got.length}개, 정답 ${want.length}개. 예: ${got.find((x) => !want.includes(x)) ?? want.find((x) => !got.includes(x))}`);
  }
  for (const u of k.all) {
    const t = squash(c.html(u).text), answers = M.weeks.flatMap((x) => Object.values(x.ais)).reduce((a, x) => a + x.answers, 0); eq(`${u} 센 답`, t.match(/한 답 ([\d,]+)개/)?.[1], num(answers)); eq(`${u} 센 출처`, t.match(/모두 ([\d,]+)번/)?.[1], num(T.cites)); eq(`${u} 순위 글`, t.match(/‘순위’ 글 ([\d,]+)개, 출처로 ([\d,]+)번/)?.slice(1).join('/'), `${num(T.posts)}/${num(T.rank)}`);
    const posts = c.html(u).querySelectorAll('.posts li span').map((x) => +(squash(x.text).match(/출처로 ([\d,]+)번/)?.[1].replace(/,/g, '') ?? NaN)); eq(`${u} 순위 글 목록`, `${posts.length}/${posts.reduce((a, b) => a + b, 0)}`, `${T.posts}/${T.rank}`);
  }
  if (n < 20) bad.push(`견준 숫자가 ${n}건. 20건 이상이어야 함`);
  if (bad.length) return bad;
  const cells = rawToo(bad); if (bad.length) return bad; c.note = `이름 ${k.names.length}쪽, 질문 ${k.questions.length}쪽, 셈 방법의 숫자 ${n}건. ${cells ? `원본과 견준 칸 ${cells}개` : '원본 응답이 이 저장소에 없어 저장한 칸과 주별 집계까지 견줌'}`; return bad;
}
// ---------- V07, V08, V09, V61 ----------
export const v07 = (c) => everyPage(c, every(c), (h) => { const s = seenText(h), w = last(c), src = h.querySelectorAll('footer p').map((p) => squash(p.text)).find((t) => /출처: ?GenRank\.com/.test(t)) ?? ''; return [...['출처: GenRank.com', 'Source: GenRank.com'].filter((x) => !s.includes(x)).map((x) => `"${x}" 없음`), ...(src.includes(`${md(w)} 주`) ? [] : [`출처 옆에 측정 주 ${md(w)} 주가 없음`]), ...(h.querySelectorAll('a[href]').some((a) => /^https:\/\/([\w-]+\.)?genrank\.com\/(?!api\/)/.test(a.getAttribute('href'))) ? [] : ['GenRank 원문 링크 없음'])]; });
export function v08(c) { const seen = {}; return everyPage(c, every(c), (h, u) => [['제목', h.querySelector('title')?.text ?? ''], ['설명', meta(h, 'description')], ['공유 제목', meta(h, 'og:title')], ['공유 설명', meta(h, 'og:description')]].flatMap(([k, v]) => { const m = []; if (!v.trim()) m.push(`${k}이(가) 비어 있음`); else if (/제목/.test(k) && !v.includes(APP)) m.push(`${k}에 앱 이름 "${APP}"이(가) 없음`); if (v && seen[k + v]) m.push(`${k}이(가) ${seen[k + v]}와 같음`); seen[k + v] = u; return m; })); }
export const v09 = site(async (c, s) => {
  const k = kinds(c), bad = short(c);
  bad.push(...(await each(every(c), async (u) => {
    const p = await s.page(u, { ...PHONE, javaScriptEnabled: false }), t = (await lines(p)).join(' '), out = [], see = async (sel) => { const e = p.locator(sel).first(); return await e.count() && await e.isVisible() ? squash(await e.innerText()) : ''; };
    if (!t.includes(md(last(c)))) out.push('가장 최근 주가 글로 안 보임');
    if (k.names.includes(u)) { if (!(await see('#verdict')).includes('곳')) out.push('판정이 안 보임'); if (!/1\) .*2\) .*3\) /.test(await see('#sms'))) out.push('보낼 문자가 안 보임'); if (!/AI \d+곳 중 \d+곳/.test(await see('#ai'))) out.push('AI가 추천한 수가 안 보임'); }
    else if (k.questions.includes(u)) { if (!await p.locator('.list li:visible').count() && !await see('.none')) out.push('추천으로 나온 이름이 안 보임'); }
    else if (u === HOME(c)) { const T = recount({ m: json(c.root, 'data/moving.json'), firms: json(c.root, 'data/moving-firms.json') }); if (!t.includes(`${num(T.cites)}번`) || !t.includes(`${num(T.broker)}번`)) out.push('센 출처의 수가 안 보임'); if (!await p.locator('main a[href]:visible').count()) out.push('이름을 고르러 가는 링크가 안 보임'); }
    else if (u === NAMES(c)) { const miss = c.cells.filter((b) => !t.includes(b.bankbook.brand)); if (miss.length) out.push(`이름 ${miss.length}개가 글로 안 보임(${miss[0].bankbook.brand})`); }
    await p.context().close(); return out.map((m) => `${u}: 자바스크립트를 끄면 ${m}`);
  }, 6)).flat()); c.note = `${every(c).length}쪽을 자바스크립트 없이 엶`; return bad;
});
export function v61(c) {
  const bad = [], f = path.join(c.dist, 'sitemap.xml'); if (!fs.existsSync(f)) return ['sitemap.xml 없음']; const locs = [...read(f).matchAll(/<loc>\s*([^<]*?)\s*<\/loc>/g)].map((m) => decodeURIComponent(new URL(m[1]).pathname)), base = [...locs].sort((a, b) => a.length - b.length)[0]?.replace(/\/$/, '') ?? '', map = new Set(locs.map((l) => l.slice(base.length) || '/'));
  for (const u of every(c)) { const h = c.html(u); if (noindex(h)) bad.push(`${u}: noindex가 있어 검색에서 빠짐`); if (!map.has(u)) bad.push(`${u}: 사이트맵에 없음`); }
  for (const u of map) if (!every(c).includes(u)) bad.push(`사이트맵의 ${u}: 그런 화면이 없음`);
  const lost = c.html('/404.html'); if (!lost) bad.push('404.html 없음'); else if (!noindex(lost)) bad.push('404.html에 noindex가 없어 없는 주소의 안내가 검색에 잡힘'); c.note = `화면 ${every(c).length}개, 사이트맵 ${locs.length}개, 404는 검색에서 빠짐`; return bad;
}

// ---------- V15 키보드, V16 전체 흐름 ----------
const on = (p, sel) => p.evaluate((q) => document.activeElement?.matches(q) ?? false, sel);
const tabTo = async (p, sel, n = 80) => { for (let i = 0; i < n; i++) { await p.keyboard.press('Tab'); if (await on(p, sel)) return true; } return false; };
const COPY = { before: (x) => x.addInitScript(() => { window.copiedText = null; const f = (t) => { window.copiedText = String(t); return Promise.resolve(); }; Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: f } }); }) };
const said = (p) => p.evaluate(() => ({ name: document.querySelector('#verdict span')?.textContent.trim() ?? '', word: document.querySelector('#verdict')?.lastChild?.textContent.trim() ?? '', sms: document.querySelector('#sms')?.innerText ?? '' }));
const pathOf = (s, p) => s.strip(new URL(p.url()).pathname);
export const v15 = site(async (c, s) => {
  const bad = [], p = await s.page(HOME(c), { ...COPY, reducedMotion: 'reduce' }), pick = c.cells[0].bankbook.brand;
  if (!await tabTo(p, 'input[type=search]')) return ['Tab으로 이름 넣는 칸에 못 감'];
  await p.keyboard.type(pick); await p.keyboard.press('Enter'); await p.waitForURL((u) => s.strip(u.pathname).startsWith(NAMES(c)), { timeout: 5000 }).catch(() => {}); if (!pathOf(s, p).startsWith(NAMES(c))) return ['이름을 넣고 Enter를 눌러도 결과 화면으로 안 감'];
  const r = await said(p); if (!r.name || !r.word.includes('곳')) bad.push('키보드로 넣은 이름의 판정이 안 나옴');
  const m = await p.evaluate(() => document.getAnimations().filter((x) => x.playState === 'running' && Number(x.effect?.getComputedTiming().duration) > 10).length); if (m) bad.push(`움직임 줄이기를 켰는데 움직임 ${m}개`);
  if (!await tabTo(p, '#copy')) bad.push('Tab으로 "문자 복사"에 못 감'); else { await p.keyboard.press('Enter'); await p.waitForTimeout(100); if (await p.evaluate(() => window.copiedText) !== r.sms) bad.push('Enter로 문자가 복사되지 않음'); }
  if (!await tabTo(p, '#keep')) bad.push('Tab으로 "목록에 담기"에 못 감'); else { await p.keyboard.press('Enter'); await p.waitForTimeout(100); if (!await p.locator('#mine:visible').count()) bad.push('Enter로 확인 목록에 안 담김'); }
  if (!await tabTo(p, '#how summary')) bad.push('Tab으로 "어떻게 센 수인지 보기"에 못 감'); else { await p.keyboard.press('Enter'); if (!await p.evaluate(() => document.querySelector('#how').open)) bad.push('Enter로 센 방법이 안 펴짐'); }
  if (!await tabTo(p, '#others summary')) bad.push('Tab으로 이름 목록에 못 감'); else {
    if (!await p.evaluate(() => document.querySelector('#others').open)) await p.keyboard.press('Enter');
    if (!await tabTo(p, '.wall button:not([aria-pressed=true])')) bad.push('Tab으로 목록의 이름에 못 감'); else { const want = await p.evaluate(() => document.activeElement.dataset.n); await p.keyboard.press('Enter'); await p.waitForTimeout(100); const y = await said(p); if (y.name === r.name || !want.startsWith(y.name)) bad.push(`목록에서 "${want}"을(를) Enter로 골라도 결과가 "${y.name}"`); }
  }
  // 초점이 눈에 보이는지: 글을 넣는 칸과 주요 버튼에 테두리나 그림자가 생겨야 한다
  for (const sel of ['#q', '#copy']) { await p.locator(sel).first().focus(); await p.keyboard.press('Shift+Tab'); await p.keyboard.press('Tab'); const seen = await p.evaluate((q) => { const e = document.querySelector(q); if (document.activeElement !== e) return null; const s = getComputedStyle(e); return (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0) || s.boxShadow !== 'none'; }, sel); if (seen === false) bad.push(`${sel}: 키보드로 갔을 때 초점 표시가 없음`); }
  c.note = '이름 넣기, 문자 복사, 목록에 담기, 센 방법 펴기, 다른 이름 고르기를 키보드만으로 함'; return bad;
});
export const v16 = site(async (c, s) => {
  const bad = [], brand = c.cells.map((x) => x.bankbook.brand), tries = [brand[0], brand[Math.floor(brand.length / 2)], NOWHERE];
  for (const [i, typed] of tries.entries()) {
    const k = i + 1, p = await s.page(HOME(c), { ...PHONE, ...COPY }), miss = (m) => { bad.push(`${k}회(${typed}): ${m}`); };
    const go = async (what, act, ok) => { await act(); await p.waitForURL((u) => ok(s.strip(u.pathname)), { waitUntil: 'load', timeout: 5000 }).catch(() => {}); if (ok(pathOf(s, p))) return true; miss(`${what} 안 열림`); return false; };
    await p.locator('input[type=search]:visible').first().fill(typed); if (!await go('결과 화면이', () => p.locator('form button:visible').first().click(), (u) => u.startsWith(NAMES(c)))) break;
    const r = await said(p); if (!r.name || !r.word) miss('판정이 안 나옴'); if (typed === NOWHERE ? r.name !== typed : !typed.startsWith(r.name)) miss(`판정의 이름이 "${r.name}"`);
    await p.locator('#copy').click(); if (await p.evaluate(() => window.copiedText) !== r.sms || !r.sms.includes(r.name)) miss('복사한 문자가 화면의 문자와 다름');
    await p.locator('#keep').click(); const box = p.locator('#kept input[type=checkbox]'); if (await box.count() !== 3) { miss('확인 목록에 물을 것 세 가지가 없음'); break; } await box.first().check();
    await p.reload(); const y = await said(p); if (y.name !== r.name || y.word !== r.word) miss(`새로 열면 "${y.name} ${y.word}". 보던 것은 "${r.name} ${r.word}"`); if (!await p.locator('#kept input[type=checkbox]').first().isChecked().catch(() => false)) miss('새로 열면 확인한 표시가 사라짐');
    if (!await go('첫 화면이', () => p.locator('.brand a').click(), (u) => u === HOME(c))) break;
    if (!await go('질문과 셈 방법이', () => p.locator('a[href$="all.html"]:visible').first().click(), (u) => u.endsWith('/all.html'))) break;
    const list = p.locator('.list a[href^="q-"]:visible'), n = await list.count(); if (!n) { miss('질문 목록이 없음'); break; } if (!await go('질문 쪽이', () => list.nth(i % n).click(), (u) => /\/q-/.test(u))) break;
    const one = p.locator('.list a:visible'); if (await one.count()) { const t = squash(await one.first().innerText()); if (!await go('이름 쪽이', () => one.first().click(), (u) => c.inner.includes(u))) break; const z = await said(p); if (!t.startsWith(z.name)) miss(`질문 쪽에서 "${t}"을(를) 눌렀는데 "${z.name}"이(가) 열림`); }
    await p.context().close();
  }
  c.note = '이름 넣기 → 판정 → 문자 복사 → 목록에 담기 → 새로 열기 → 첫 화면 → 질문 목록 → 질문 → 이름. 아는 이름 둘과 없는 이름'; return bad;
});
// ---------- V17의 끝: 바깥 연결이 없어도 저장한 결과가 보임 ----------
export const offlineShown = async (c, s) => (await each(kinds(c).names.slice(0, 3), async (u) => { const p = await s.page(u), r = await said(p); await p.context().close(); return r.word.includes('곳') && r.sms ? [] : [`${u}: 바깥 연결을 끊으면 판정이나 문자가 안 보임`]; })).flat();
export const unseenOnly = (x, week) => every(x).filter((u) => x.html(u)?.querySelector('body')?.getAttribute('data-latest') !== week);

// ---------- V27 새 폴더에서 저장한 자료로 실행 ----------
export async function v27(c) {
  const d = tmp('clone'), r = path.join(d, 'r'), text = read(path.join(c.root, 'README.md')).replace(/\r/g, ''), env = { ...cleanEnv(), NODE_OPTIONS: `--import=data:text/javascript,${encodeURIComponent('globalThis.fetch=()=>{throw new Error("바깥 요청을 함")}')}` }, flat = (f) => (/\.(png|ico)$/.test(f) ? fs.readFileSync(f).toString('base64') : read(f).replace(/\r/g, ''));
  try {
    const g = await run('git', ['clone', '-q', c.root, r]); if (g.code) throw new ToolProblem(`git clone 실패: ${g.stderr.slice(0, 200)}`);
    for (const f of ['node scripts/build.mjs', 'node scripts/moving.mjs']) if (!text.includes(f)) return [`README.md에 실행 명령 "${f}"이(가) 없음`];
    const b = await run('node', ['scripts/build.mjs'], { cwd: r, env, timeout: 120000 }); if (b.code) return [`새 폴더에서 화면 만들기가 종료 코드 ${b.code}: ${b.stderr.slice(-200)}`];
    const out = path.join(r, c.cfg.dist), made = walk(out).map((f) => path.relative(out, f).replaceAll('\\', '/')).sort(), here = walk(c.dist).map((f) => path.relative(c.dist, f).replaceAll('\\', '/')).sort(); if (!made.includes('index.html')) return ['새 폴더에서 만든 화면에 index.html이 없음'];
    if (made.join() !== here.join()) return [`새 폴더에서 만든 화면 ${made.length}개가 여기의 ${here.length}개와 다름`]; const odd = made.filter((f) => flat(path.join(out, f)) !== flat(path.join(c.dist, f))); if (odd.length) return [`새 폴더에서 만든 화면이 여기 것과 다름: ${odd.slice(0, 3).join(', ')}`];
    const m = await run('node', ['scripts/moving.mjs'], { cwd: r, env, timeout: 60000 }); if (m.code) return [`새 폴더에서 수를 다시 세면 종료 코드 ${m.code}: ${m.stderr.slice(-200)}`]; const line = m.stdout.split(/\r?\n/)[0]; if (!text.includes(line)) return [`다시 센 줄이 README.md에 적은 것과 다름: "${line.slice(0, 90)}"`];
    const dirty = (await run('git', ['-C', r, 'status', '--porcelain'])).stdout.trim(); if (dirty) return [`실행한 뒤 저장한 파일이 바뀜: ${dirty.split('\n')[0]}`];
    c.note = `새로 복제한 폴더에서 키와 인터넷 없이 화면 ${made.length}개를 만들고, README에 적은 수를 다시 셈`; return [];
  } finally { drop(d); }
}

// ---------- V37 오류, 빈 화면, 로딩 ----------
export const v37 = site(async (c, s) => {
  const bad = []; if (!fs.existsSync(path.join(c.dist, '404.html'))) return ['오류 상태: 404.html이 없음. 없는 주소를 열면 안내가 없음'];
  for (const u of ['/no-such-page', '/moving/no-such-page.html', '/a/b/c/']) for (const js of [true, false]) {
    const p = await s.page(u, { ...PHONE, javaScriptEnabled: js }), l = await lines(p), at = `없는 주소 ${u}${js ? '' : '(스크립트 끔)'}`; if (!l.some((x) => /없|못|않/.test(x))) bad.push(`${at}: 무엇이 없는지 적은 글이 없음`);
    const a = p.locator('main a:visible,body a:visible'), n = await a.count(); let home = false; for (let i = 0; i < n && !home; i++) home = s.strip(new URL(await a.nth(i).evaluate((e) => e.href)).pathname) === HOME(c); if (!home) bad.push(`${at}: 첫 화면으로 가는 링크가 없음`);
    if (js) { const plain = await p.evaluate(() => ({ css: [...document.styleSheets].some((x) => { try { return x.cssRules.length > 5; } catch { return false; } }) })); if (!plain.css) bad.push(`${at}: 모양(CSS)을 못 받아 화면이 깨짐`); }
    await p.context().close();
  }
  const p = await s.page(NAMES(c), PHONE), q = p.locator('#q'); await q.fill(NOWHERE); await q.press('Enter'); const t = squash(await p.locator('main').innerText()); if (!/없던 이름/.test(t) || !/나쁜 곳은 아니/.test(t)) bad.push('빈 화면: 없는 이름을 넣어도 AI 답에 없던 이름이라는 안내가 없음'); if (!/1\) .*2\) .*3\) /.test(squash(await p.locator('#sms').innerText()))) bad.push('빈 화면: 없는 이름에는 보낼 문자가 없음'); await p.context().close();
  const h = await s.page(HOME(c), PHONE); await h.locator('form button:visible').first().click(); await h.waitForTimeout(200); if (pathOf(s, h) !== HOME(c) || !(await lines(h)).some((x) => /이름부터/.test(x))) bad.push('빈 화면: 이름 없이 눌러도 이름을 넣으라는 안내가 없음'); await h.context().close();
  const code = walk(c.dist).filter((f) => /\.m?js$/.test(f)).map(read).concat(every(c).map((u) => c.html(u).querySelectorAll('script').map((x) => x.text).join('\n'))); if (code.some((x) => CALLS.test(x))) bad.push('로딩 상태: 화면이 뜬 뒤에 불러오는 코드가 생겼는데 그동안의 안내를 보는 검사가 없음');
  c.note = '없는 주소 3가지(배포판의 404), 없는 이름, 빈칸으로 누름. 불러오는 코드가 없어 로딩 상태가 생기지 않음'; return bad;
});

// ---------- 자료를 바꿔 다시 만들기 ----------
async function remake(c, change, f) {
  const d = copyProject(c), env = { ...cleanEnv(), GENRANK_RAW_DIR: path.join(d, 'raw-none') }, J = (p, x) => fs.writeFileSync(path.join(d, p), `${JSON.stringify(x, null, 1)}\n`); try {
    const cells = walk(path.join(d, c.cfg.cells)).filter((x) => x.endsWith('.json')).map((x) => [path.relative(d, x), JSON.parse(read(x))]), m = json(d, 'data/moving.json'), firms = json(d, 'data/moving-firms.json'); change({ cells: cells.map(([, x]) => x), m, firms });
    for (const [p, x] of cells) J(p, x); J('data/moving.json', m); J('data/moving-firms.json', firms);
    for (const a of ['calc', 'moving', 'build']) { const r = await run('node', [`scripts/${a}.mjs`], { cwd: d, env, timeout: 120000 }); if (r.code) throw new Error(`scripts/${a}.mjs 종료 코드 ${r.code}: ${r.stderr.slice(-300)}`); }
    return await f(path.join(d, c.cfg.dist), json(d, 'data/moving.json'), firms);
  } finally { drop(d); }
}
// ---------- V38 긴 이름, 큰 수, 추천 0번, 12주 ----------
const look = async (p, w) => { const r = await p.evaluate(LAYOUT, w); return r.n ? r.out : [['0', '보이는 글자가 없음']]; };
const TWOW = [[360, PHONE], [1280, { viewport: { width: 1280, height: 800 } }]];
const unfold = async (p) => { const b = p.locator('button[aria-controls]:visible'); for (let i = 0; i < await b.count(); i++) await b.nth(i).click(); await openAll(p); };
const spread = async (s, list) => (await each(list.flatMap(([what, u, act]) => TWOW.flatMap(([w, o]) => [false, true].map((full) => [what, u, act, w, o, full]))), async ([what, u, act, w, o, full]) => { const p = await s.page(u, o); await act?.(p); if (full) await unfold(p); const l = await look(p, w); await p.context().close(); return l.map(([k, v]) => [k + what, `${what}${full ? ', 펼침' : ''} ${w}px: ${v}`]); }, 4)).flat();
export async function v38(c) {
  const enter = (t) => async (p) => { await p.locator('#q').fill(t); await p.locator('#q').press('Enter'); }, WIDEST = '가'.repeat(40);
  const s = await openSite(c.dist); let bad; try { bad = await spread(s, [...every(c).map((u) => [`지금 자료 ${u}`, u]), ['지금 자료 404', '/no-such-page'], ['40자 이름을 넣음', NAMES(c), enter(WIDEST)], ['띄어쓰기 없는 영문 40자를 넣음', NAMES(c), enter('Internationalsuperlongnameincorporated00')], ['비슷한 이름이 여럿', NAMES(c), enter('이사')]]); } finally { await s.close(); }
  const weeks = 12; let zero = '', long = '';
  bad.push(...await remake(c, ({ cells, m, firms }) => {
    const plain = cells.filter((x) => !firms.spellings.includes(x.bankbook.brand)), [a, b] = plain; long = a.bankbook.slug; zero = b.bankbook.slug;
    firms.names[LONG] = { ...firms.names[a.bankbook.brand], note: `${firms.names[a.bankbook.brand].note}. ${LONGQ}` }; delete firms.names[a.bankbook.brand]; a.bankbook.brand = LONG;
    for (const x of cells) x.questions[0].text = LONGQ; for (const w of b.weeks) for (const q of Object.values(w.cells)) for (const k of Object.keys(q)) q[k] = 0;
    for (const x of cells) while (x.weeks.length < weeks) x.weeks.push({ ...structuredClone(x.weeks.at(-1)), week: plus(x.weeks.at(-1).week, 7) }); const end = cells[0].weeks.at(-1).week; while (m.weeks.at(-1).week < end) m.weeks.push({ ...structuredClone(m.weeks.at(-1)), week: plus(m.weeks.at(-1).week, 7) });
    for (const w of m.weeks) { for (const x of Object.values(w.ais)) { x.cites *= 9; for (const k in x.brokerBy) x.brokerBy[k] *= 9; for (const k in x.ties) x.ties[k] = x.ties[k].map((v) => v * 99); } }
  }, async (dist, m) => {
    const t = await openSite(dist); try {
      const inner = walk(path.join(dist, 'moving')).map((f) => `/moving/${path.basename(f)}`), q = inner.find((u) => /\/q-/.test(u) && parse(read(path.join(dist, u))).querySelector('h1')?.text.includes(LONGQ.slice(0, 12))), miss = [long, zero].filter((x) => !inner.includes(`/moving/${x}.html`)); if (miss.length || !q) return [['x', '극단값으로 만든 이름 쪽이나 질문 쪽이 없음']];
      const out = await spread(t, [['큰 수 첫 화면', '/'], ['긴 이름이 든 목록', '/moving/'], ['긴 이름', `/moving/${long}.html`], ['추천 0번', `/moving/${zero}.html`], ['긴 질문', q], ['긴 이름이 든 셈 방법', '/moving/all.html']]);
      const p = await t.page(`/moving/${zero}.html`); if (!/중 0곳이 추천/.test(squash(await p.locator('#ai').innerText()))) out.push(['z', '추천 0번: 0곳이 추천했다는 글이 없음']); if (m.screen.cites < 9999) out.push(['c', `큰 수를 넣지 못함(출처 ${m.screen.cites}번)`]); return out;
    } finally { await t.close(); }
  }));
  c.note = `이사 화면 ${every(c).length}개와 404를 360px, 1280px에서 접은 채와 편 채로. 지어낸 자료: 이름 ${LONG.length}자, 질문 ${LONGQ.length}자, 출처 만 번 넘게, 추천 0번, ${weeks}주. 넣는 이름 40자`; return group(bad);
}

// ---------- V44 넣은 이름으로 찾기, V58 나온 적 있는 이름을 없다고 하지 않음 ----------
const asked = async (p, t) => { await p.locator('#q').fill(t); await p.locator('#q').press('Enter'); return p.evaluate(() => ({ name: document.querySelector('#verdict span')?.textContent.trim(), word: document.querySelector('#verdict')?.lastChild?.textContent.trim(), ai: document.querySelector('#ai')?.innerText.replace(/\s+/g, ' ').trim() ?? '', said: document.querySelector('#said')?.innerText ?? '', near: [...document.querySelectorAll('#near button')].filter((b) => b.checkVisibility()).map((b) => b.textContent.trim()) })); };
export const v44 = site(async (c, s) => {
  const bad = [], p = await s.page(NAMES(c), PHONE), S = json(c.root, 'data/moving.json').screen.names, spell = json(c.root, 'data/moving-firms.json').spellings; let n = 0;
  for (const x of S) for (const t of new Set([x.name, x.short, x.name.replace(/\s+/g, ''), ` ${x.name}  `, x.name.toLowerCase()])) { n++; const r = await asked(p, t); if (r.name !== x.short || r.word === '확인하지 않은 곳') bad.push(`"${t.trim()}"을(를) 넣으면 "${r.name} ${r.word}". ${x.short}의 결과가 나와야 함`); }
  for (const t of spell) { n++; const r = await asked(p, t); if (r.word === '확인하지 않은 곳' && !r.near.length && !/앞 이름이 ‘[^’]+’이지만/.test(r.said)) bad.push(`확인해 둔 표기 "${t}"을(를) 넣어도 비슷한 이름이나 앞 이름이 같은 회사를 안 알려 줌`); }
  c.note = `이름 ${S.length}개를 ${n}가지로 넣어 봄(줄인 이름, 붙여 쓴 이름, 확인해 둔 표기)`; return bad;
});
// 화면은 괄호 안의 말과 띄어쓰기를 눈감고 같은 이름으로 본다. 그때 적힌 이름의 수여야 한다
const plain = (t) => (t ?? '').toLowerCase().replace(/\(.*?\)/g, '').replace(/[^0-9a-z가-힣]/g, '');
export const v58 = site(async (c, s) => {
  const bad = [], p = await s.page(NAMES(c), PHONE), W = json(c.root, 'data/moving.json').weeks, ever = new Set(W.flatMap((w) => Object.keys(w.names))), now = W.at(-1).names, own = new Set(c.cells.map((x) => x.bankbook.brand)); let n = 0;
  for (const t of ever) { if (t.length > 40) continue; n++; const r = await asked(p, t); if (/없던 이름|이름은 AI 답에 없/.test(r.ai)) bad.push(`"${t}"은(는) AI 답에 나온 이름인데 "${r.ai.slice(0, 30)}"`); else if (!own.has(t) && r.word === '확인하지 않은 곳') { const k = +(r.ai.match(/AI 답 (\d+)개가 추천/)?.[1] ?? 0), same = [t, r.name].filter((x) => plain(x) === plain(t)); if (!same.some((x) => (now[x]?.[0] ?? 0) === k)) bad.push(`"${t}": 화면 ${k}개, 저장한 집계 ${now[t]?.[0] ?? 0}개`); } }
  if (!/없던 이름/.test((await asked(p, NOWHERE)).ai)) bad.push('AI 답에 없던 이름인데 없다고 적지 않음'); c.note = `AI 답에 나온 이름 ${n}개를 모두 넣어 봄`; return bad;
});
// ---------- V49 판정, V50 문자 복사, V59 센 범위 ----------
export const v49 = site(async (c, s) => (await each(kinds(c).names, async (u) => { const p = await s.page(u, PHONE), r = await p.evaluate(() => { const e = document.querySelector('#verdict'), b = e.getBoundingClientRect(), size = (x) => parseFloat(getComputedStyle(x).fontSize), more = [...document.querySelectorAll('main *')].filter((x) => !e.contains(x) && x.checkVisibility() && [...x.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && size(x) >= size(e)); return { top: b.top, bottom: b.bottom, h: innerHeight, more: more.length ? more[0].innerText.slice(0, 16) : '' }; }); await p.context().close(); return [...(r.bottom <= r.h && r.top >= 0 ? [] : [`${u}: 판정이 360x740 첫 화면 밖(${Math.round(r.bottom)}px)`]), ...(r.more ? [`${u}: 판정보다 크거나 같은 글이 있음("${r.more}")`] : [])]; }, 6)).flat());
export const v50 = site(async (c, s) => (await each(kinds(c).names, async (u) => { const p = await s.page(u, PHONE), r = await p.evaluate(() => { const f = (q) => { const e = document.querySelector(q); if (!e?.checkVisibility()) return null; const b = e.getBoundingClientRect(), g = getComputedStyle(e); return { t: e.innerText.trim(), bottom: b.bottom, w: b.width, look: `${g.backgroundColor} ${g.color}` }; }; return { a: f('#copy'), o: [f('#open'), f('#keep')], h: innerHeight }; }); await p.context().close(); if (!r.a) return [`${u}: "문자 복사" 버튼이 없음`]; return [...(r.a.bottom <= r.h ? [] : [`${u}: "${r.a.t}"의 아래 끝이 ${Math.round(r.a.bottom)}px. 360x740 첫 화면 밖`]), ...(r.o.some((x) => x?.look === r.a.look) ? [`${u}: "${r.a.t}"이(가) 옆의 버튼과 똑같이 생김`] : [])]; }, 6)).flat());
export function v59(c) {
  const bad = [], M = json(c.root, 'data/moving.json').screen, span = `${md(M.weeks[0])}~${md(M.week)} 주`; let n = 0;
  for (const u of kinds(c).names) { const h = c.html(u), name = nameOf(c, u), x = M.names.find((y) => y.name === name), t = squash(h.querySelector('#tie')?.text ?? ''), s = squash(h.querySelector('#site')?.text ?? ''); n++; if (!squash(h.querySelector('#ai .week')?.text ?? '').startsWith(`${md(M.week)} 주`)) bad.push(`${u}: 추천한 AI 수에 어느 주인지가 없음`); if (x?.tie?.rec) { if (!t.includes(span) || !/출처가 달린 답만/.test(t)) bad.push(`${u}: "${t.slice(0, 24)}"에 센 범위(${span}, 출처가 달린 답만)가 없음`); if (!/시작하는 이름/.test(t)) bad.push(`${u}: 어떤 이름들을 함께 셌는지가 없음`); } if (s && !s.includes(span)) bad.push(`${u}: 홈페이지가 나온 번 수에 센 주가 없음`); }
  const h = squash(c.html(HOME(c)).querySelector('main').text); if (!h.includes(`${span} 답에서`)) bad.push('첫 화면: 센 주가 수의 머리에 없음'); if (M.broker.cites && !bare(h).includes(`나온${M.broker.companies.length}곳만`)) bad.push('첫 화면: 몇 곳의 홈페이지만 셌는지가 없음'); c.note = `이름 ${n}쪽과 첫 화면`; return bad;
}
// ---------- V57 첫 화면 문장이 자료의 조건대로 바뀜 ----------
export async function v57(c) {
  const says = (h) => squash(h.querySelector('h2.found')?.text ?? ''), judge = (what, t, T) => { const n = t.match(/(\d+)번 중 1번/)?.[1], q = t.match(/([\d.]+)%/)?.[1]; if (!T.broker) return /없었어요/.test(t) && !/\d/.test(t) ? [] : [`${what}: 중개 회사가 0번인데 "${t}"`]; if (n) return Math.abs(T.share - 100 / +n) <= 2.5 ? [] : [`${what}: ${T.share}%인데 "${t}"`]; if (q) return +q === T.share ? [] : [`${what}: ${T.share}%인데 "${t}"`]; return [`${what}: 문장에 비율이 없음 "${t}"`]; };
  const firms = json(c.root, 'data/moving-firms.json'), bad = judge('지금 자료', says(c.html(HOME(c))), recount({ m: json(c.root, 'data/moving.json'), firms })), name = firms.brokers[0].name, got = [];
  const set = (part) => ({ m }) => { for (const w of m.weeks) { if (!part) w.rankPosts = {}; for (const x of Object.values(w.ais)) { const k = Math.round(x.cites * part); x.brokerBy = k ? { [name]: k } : {}; x.withBroker = k ? Math.min(x.sourced, k) : 0; for (const t in x.ties) x.ties[t][1] = 0; } } };
  for (const [what, part, want] of [['중개 0번', 0, /없었어요/], ['절반', 0.5, /2번 중 1번/], ['36%', 0.36, /3[5-7](\.\d)?%/], ['열에 아홉', 0.9, /[89]\d(\.\d)?%/]]) await remake(c, set(part), async (dist, m, f) => { const t = says(parse(read(path.join(dist, 'index.html')))); got.push(t); bad.push(...judge(what, t, recount({ m, firms: f }))); if (!want.test(t)) bad.push(`${what}: "${t}"`); });
  c.note = `지금 자료와 지어낸 자료 ${got.length}벌(0번, 절반, 36%, 90%)`; return bad;
}
// ---------- V39: 모든 쪽을 다 편 채로 200% ----------
export const bigAll = async (c, s, grow, look2) => (await each([...every(c), '/no-such-page'], async (u) => { const p = await s.page(u, PHONE), out = []; await unfold(p); await grow(p, SCALES.at(-1)); for (const w of [360, 390]) { await p.setViewportSize({ ...PHONE.viewport, width: w }); for (const [k, v] of await look2(p, w)) out.push([`${k}all`, `글자 ${SCALES.at(-1)}%로 다 편 ${u} ${w}px: ${v}`]); } await p.context().close(); return out; }, 6)).flat();
