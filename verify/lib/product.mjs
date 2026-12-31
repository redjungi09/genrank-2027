// 제품 감사에서 나온 심각도 3 두 건과 화면 담당에게 맡긴 새 조건의 자동 검사. 기준과 표시 이름은 verify/README.md 9장.
import fs from 'node:fs';
import path from 'node:path';
import { parse } from 'node-html-parser';
import { Missing, ToolProblem, cleanEnv, copyProject, drop, everyPage, read, run, seenText, squash, walk, weekNode } from './checks.mjs';
import { DOTS, HOME, PHONE, SEARCH, each, fresh, lines, site, type, LIST, MORE } from './design.mjs';
import { openSite } from './browser.mjs';
import { LABEL } from './terms.mjs';
import { compute } from './oracle.mjs';
import { agree, agreeHolds, lead, past, md, recent, turned } from './past.mjs';

const nums = (t) => [...t.matchAll(/\d+/g)].map((m) => +m[0]), day = (t, w) => new RegExp(`(?<!\\d)${md(w)}(?!\\d)|(?<!\\d)${+w.slice(5, 7)}월 ${+w.slice(8)}일`).test(t);
const names = (c) => { const f = path.join(c.root, 'data/names.json'); return fs.existsSync(f) ? JSON.parse(read(f)).bankbooks ?? {} : null; };

// ---------- V43 장부 ----------
// 주마다 장부 자리에 합계 줄, 지난 판정 줄, 주별 새로 나옴·빠짐·나온 수 표가 있고 숫자가 정답 계산과 같은지 본다.
const CLOSED = ['이어짐', '되돌아감', '알 수 없음'];
function judged(t, i) { // i번째 주까지 AI마다 "확인 중"이 열리고 닫힌 일
  const out = [];
  for (const a of Object.keys(t.weeks[i].ais)) { let from = null; for (let j = 0; j <= i; j++) { const w = t.weeks[j], s = w.ais[a]?.state; if (w.opening) from = null; if (s === '확인 중') from = w.week; else if (from && CLOSED.includes(s)) { out.push([a, from, w.week, s]); from = null; } } if (from) out.push([a, from]); }
  return out;
}
export function v43(c) {
  const bad = [];
  for (const p of c.pages.pages) {
    const t = c.truth.get(p.slug), h = c.html(p.url); if (!t || !h) { bad.push(`${p.url}: 화면이나 칸 파일이 없음`); continue; }
    const shown = new Set(h.querySelectorAll('[data-check=week]').map((x) => x.getAttribute('data-week'))), name = Object.fromEntries((c.cells.find((x) => x.bankbook.slug === p.slug)?.ais ?? []).map((a) => [a.id, a.name]));
    t.weeks.forEach((w, i) => {
      if (!shown.has(w.week)) return; const n = weekNode(c, p, w.week), at = `${p.url} ${w.week}`, rows = n.querySelectorAll('li,tr,p,dt').map((x) => squash(x.text)), sum = rows.filter((x) => /^합계/.test(x));
      if (!sum.length) bad.push(`${at}: 장부에 합계 줄이 없음`);
      for (const x of sum) for (const m of x.matchAll(/(\d+\/\d+) 주 (\d+)번 중 (\d+)번/g)) { const g = t.weeks.find((y) => md(y.week) === m[1]); if (!g || g.asked !== +m[2] || g.balance !== +m[3]) bad.push(`${at}: 합계 줄의 ${m[0]}, 정답 ${g ? `${g.asked}번 중 ${g.balance}번` : '없는 주'}`); }
      const seg = t.weeks.slice(0, i + 1).filter((y) => y.segment === w.segment);
      for (const y of seg) if (y.total.line === 2 && !sum.some((x) => day(x, y.week))) bad.push(`${at}: 합계 줄에 ${md(y.week)} 주의 지난 판정이 없음`); else if (y.total.line === 4 && !sum.some((x) => day(x, y.week) && x.includes('되돌아'))) bad.push(`${at}: 합계 줄에 ${md(y.week)} 주에 되돌아간 기록이 없음`);
      for (const [a, from, to, s] of judged(t, i)) if (!rows.some((x) => x.includes(name[a] ?? a) && day(x, from) && x.includes('확인 중') && (!to || (day(x, to) && x.includes(s))))) bad.push(`${at}: ${name[a] ?? a}의 지난 판정(${md(from)} 주 확인 중${to ? ` → ${md(to)} 주 ${s}` : ''})이 장부에 없음`);
      const tab = n.querySelectorAll('table').find((x) => { const k = x.querySelectorAll('th').map((y) => squash(y.text)); return ['새로 나옴', '빠짐', '나온 수'].every((y) => k.includes(y)); });
      if (!tab) { bad.push(`${at}: 주별 새로 나옴, 빠짐, 나온 수 표가 없음`); return; }
      const got = tab.querySelectorAll('tr').map((r) => r.querySelectorAll('th,td').map((x) => squash(x.text))).filter((r) => /\d+\/\d+/.test(r[0] ?? ''));
      for (const y of t.weeks.slice(0, i + 1).filter((x) => shown.has(x.week))) {
        const r = got.find((x) => day(x[0], y.week)); if (!r) { bad.push(`${at}: 표에 ${md(y.week)} 주가 없음`); continue; }
        const v = r.slice(1).map((x) => nums(x)[0]), want = y.opening ? [y.balance] : [y.deposit, y.withdraw, y.balance], have = y.opening ? v.filter((x) => x !== undefined) : v;
        if (`${have}` !== `${want}`) bad.push(`${at}: 표의 ${md(y.week)} 주 ${have.join(', ') || '숫자 없음'}, 정답 ${want.join(', ')}`);
      }
    });
  }
  return bad;
}

// ---------- V44 다른 이름으로 찾기 ----------
// 1차 감사에서 "통장이 없다"고 나온 다섯 이름. 이름 파일이 바뀌거나 없어져도 이것은 늘 본다.
// 진짜 브랜드 이름이라 공개하는 verify/에 두지 않고, 공개하지 않는 docs/감사/의 표에서 읽는다(결정 0058).
// 이사가 아닌 진짜 통장이 있는데 표가 없으면 떨어진다. 그 통장이 없는 곳(공개 폴더, 지어낸 예시)에는 찾을 이름도 없다
const FOUND1 = path.join('docs', '감사', '찾는이름-1.json');
function found1(c) {
  const f = path.join(c.root, FOUND1); if (fs.existsSync(f)) { const t = JSON.parse(read(f)); if (Object.keys(t).length) return t; }
  if (c.cells.some((x) => x.example !== true && x.bankbook.categoryId !== 'services-logistics-moving')) return null;
  return {};
}
export const v44 = site(async (c, s) => {
  const found = found1(c); if (!found) return ['늘 찾아보는 이름의 표(docs/감사/찾는이름-1.json)가 없거나 비었음'];
  const N = names(c), bad = [], list = c.pages.pages.flatMap((p) => {
    const b = c.cells.find((x) => x.bankbook.slug === p.slug)?.bankbook, n = N?.[p.slug] ?? {}; if (!b || n.hide) return [];
    return [...new Set([b.brand, n.brand, n.display, ...(n.aliases ?? []), ...(n.maker ?? []), found[p.slug]].filter(Boolean))].map((term) => ({ url: p.url, term, brand: b.brand }));
  });
  const p = await s.page(LIST(c)); if (!await p.locator(SEARCH).count()) return [`${LIST(c) === HOME(c) ? '첫 화면' : '통장 목록'}에 찾기 칸이 없음`];
  const el = await p.locator(SEARCH).first().elementHandle(), look = ([e, l]) => {
    const text = () => document.body.innerText.split('\n').map((x) => x.trim()).filter(Boolean), put = (t) => { e.value = t; e.dispatchEvent(new InputEvent('input', { bubbles: true })); };
    put(''); const base = new Set(text());
    return l.map(({ url, term }) => { put(term); return { none: text().find((x) => !base.has(x) && /없|못|않/.test(x) && !x.includes(term)) ?? null, link: [...document.querySelectorAll('a[href]')].some((a) => a.checkVisibility() && new URL(a.href).pathname.endsWith(url)) }; });
  };
  const quick = await p.evaluate(look, [el, list]), before = (await type(p, ''), await lines(p));
  for (const [i, x] of list.entries()) {
    if (quick[i].link && !quick[i].none) continue;
    // 늦게 바뀌는 화면일 수 있으니 떨어진 것만 천천히 다시 넣어 본다
    await type(p, x.term); const none = fresh(await lines(p), before).find((y) => /없|못|않/.test(y) && !y.includes(x.term)), link = await p.$$eval('a[href]', (a, u) => a.some((y) => y.checkVisibility() && new URL(y.href).pathname.endsWith(u)), x.url);
    if (none) bad.push(`"${x.term}"을(를) 찾으면 ${x.brand} 통장이 있는데 "${none.slice(0, 30)}"`); else if (!link) bad.push(`"${x.term}"을(를) 찾아도 ${x.brand} 통장이 안 나옴`);
  }
  if (!N && !bad.length) throw new Missing('data/names.json 없음');
  c.note = `통장 ${new Set(list.map((x) => x.url)).size}개, 이름 ${list.length}가지`; return bad;
});

// ---------- V45 맨 위 비교와 지난 기록 ----------
// 맨 위 비교에 적힌 수(제목, 둘째 줄, 범위, 두 잔의 글, 그림의 칸)를 칸 파일에서 다시 센 값과 견준다. 구현(web/agree.mjs)은 부르지 않는다.
export function agreeSaid(h, A) {
  const s = h.querySelector('[data-check=agree]'); if (!s) return [];
  const t = squash(s.text), bad = [], pair = (l) => (l ? `${l[0]}건 중 ${l[1]}건` : '없음'), eq = (what, got, want) => { if (got !== want) bad.push(`맨 위 비교의 ${what}: 화면 ${got}, 데이터 ${want}`); }, two = (x, re) => { const m = squash(x ?? '').match(re); return m && [+m[1], +m[2]]; };
  if (!open(s)) bad.push('맨 위 비교가 접히거나 숨어 있음');
  eq('제목', pair(two(s.querySelector('h1')?.text, /AI 한 곳만 한 추천 (\d+)건, 일주일 뒤 (\d+)건이 빠졌습니다/)), pair(A.one));
  eq('4곳 이상', pair(two(t, /4곳 이상이 함께한 추천은 (\d+)건 중 (\d+)건/)), pair(A.four));
  eq('범위', t.match(/AI \d+곳 · \d+\/\d+ 주 → \d+\/\d+ 주 · 브랜드 \d+개, 질문 \d+개/)?.[0] ?? '없음', `AI ${A.ais}곳 · ${md(A.from)} 주 → ${md(A.to)} 주 · 브랜드 ${A.brands}개, 질문 ${A.questions}개`);
  for (const [k, g] of [['one', A.one], ['four', A.four]]) eq(`agree-${k}`, pair(two(s.querySelector(`[data-check=agree-${k}]`)?.text, /(\d+)건 중 (\d+)건/)), pair(g));
  const pics = s.querySelectorAll('svg[role=img]').map((x) => `${pair(two(x.getAttribute('aria-label'), /(\d+)칸 가운데 (\d+)칸/))}, 그린 칸 ${x.querySelectorAll('.c-stay,.c-gone').length}개 중 ${x.querySelectorAll('.c-gone').length}개`);
  eq('그림', pics.join(' / ') || '없음', [A.one, A.four].map((g) => `${pair(g)}, 그린 칸 ${g[0]}개 중 ${g[1]}개`).join(' / '));
  const how = squash(h.querySelector('[data-check=agree-how]')?.text ?? ''); if (!day(how, A.from) || !day(how, A.to)) bad.push('맨 위 비교의 세는 법(agree-how)이 없거나 두 주의 날짜가 없음');
  bad.push(...methodSaid(how, A.methods, '맨 위 비교의 세는 법'));
  const g = `${t} ${how}`.match(/확률|예상|예측|가능성/); if (g) bad.push(`맨 위 비교를 예측처럼 씀: "${g[0]}"`);
  return bad;
}
// 측정 방식의 앞자리가 바뀐 주(42번): 언제 다시 견주는지(next-compare)와, 마지막으로 견준 두 주의 결과(last-compare)를 "지난 결과"로 둔다.
// 옛 수가 데이터와 같은지와 함께, 이번 주 수처럼 읽히지 않는지(제목의 두 주, 수보다 앞에 있는 "이번 주 수가 아닙니다")를 본다. 다른 주에는 두면 안 된다.
export function lastSaid(h, T) {
  const s = h.querySelector('[data-check=last-compare]'), nx = h.querySelector('[data-check=next-compare]'), how = h.querySelector('[data-check=last-how]'), L = T?.last, bad = [], pair = (l) => (l ? `${l[0]}건 중 ${l[1]}건` : '없음'), two = (x, re) => { const m = squash(x ?? '').match(re); return m && [+m[1], +m[2]]; };
  if (!T) return [s, nx, how].some(Boolean) ? ['측정 방식의 앞자리가 바뀐 주가 아닌데 지난 결과나 다시 견주는 때(last-compare, last-how, next-compare)가 있음'] : [];
  const n = squash(nx?.text ?? ''), due = new Date(Date.parse(T.now) + 8 * 864e5).toISOString().slice(0, 10);
  if (!nx || !open(nx) || !day(n, T.now) || T.methods.some((m) => !n.includes(m))) bad.push(`측정 방식이 바뀐 주인데 어느 주부터 무엇이 바뀌었는지(next-compare: ${md(T.now)} 주, ${T.methods.join(', ')})가 없거나 다름`);
  else if (!nx.querySelectorAll('[data-due]').some((x) => day(squash(x.text), due))) bad.push(`다시 견줄 수 있는 가장 빠른 날(${md(due)})이 next-compare의 data-due에 없음`);
  if (!L) return s || how ? [...bad, '앞에 견줄 수 있던 두 주가 없는데 지난 결과(last-compare)가 있음'] : bad;
  if (!s) return [...bad, `측정 방식이 바뀐 주인데 마지막으로 견준 결과(last-compare, ${md(L.from)} 주 → ${md(L.to)} 주)가 없음`];
  const t = squash(s.text), eq = (what, got, want) => { if (got !== want) bad.push(`지난 결과의 ${what}: 화면 ${got}, 데이터 ${want}`); };
  if (!open(s)) bad.push('지난 결과가 접히거나 숨어 있음');
  eq('두 주(data-from, data-to)', `${s.getAttribute('data-from')} → ${s.getAttribute('data-to')}`, `${L.from} → ${L.to}`);
  const head = squash(s.querySelector('h2,h3')?.text ?? ''); if (!/지난 결과/.test(head) || !head.includes(`${md(L.from)} 주 → ${md(L.to)} 주`)) bad.push(`지난 결과의 제목이 "지난 결과"와 ${md(L.from)} 주 → ${md(L.to)} 주를 말하지 않음: "${head.slice(0, 40)}"`);
  const no = t.match(/이번 주(의)? (수|결과)가 아닙니다/), first = t.search(/\d+건/); if (!no || (first >= 0 && no.index > first)) bad.push('지난 결과의 수보다 앞에 "이번 주 수가 아닙니다"가 없음');
  const all = `${t} ${squash(how?.text ?? '')}`, g = all.match(/확률|예상|예측|가능성/), mix = no && all.replace(no[0], '').match(/이번 주[^.]{0,20}/); if (g) bad.push(`지난 결과를 예측처럼 씀: "${g[0]}"`);
  if (mix || day(all, T.now)) bad.push(`지난 결과를 이번 주 것처럼 말함: "${mix?.[0] ?? md(T.now)}"`);
  eq('범위', t.match(/AI \d+곳, 브랜드 \d+개, 질문 \d+개/)?.[0] ?? '없음', `AI ${L.ais}곳, 브랜드 ${L.brands}개, 질문 ${L.questions}개`);
  for (const [k, w, v] of [['one', '한 곳만', L.one], ['four', '4곳 이상', L.four]]) { const x = squash(s.querySelector(`[data-check=last-${k}]`)?.text ?? ''); eq(`last-${k}`, `${x.includes(w) ? w : '이름 다름'} ${pair(two(x, /(\d+)건 중 (\d+)건/))}`, `${w} ${pair(v)}`); }
  for (const m of new Set([...seenText(s).matchAll(PAIR)].filter((m) => ![`${L.one}`, `${L.four}`].includes(`${+m[1]},${+m[2]}`)).map((m) => m[0].slice(0, 40)))) bad.push(`지난 결과의 "${m}"은(는) 데이터에서 다시 센 값과 다름`);
  eq('그림', s.querySelectorAll('svg[role=img]').map((x) => `${pair(two(x.getAttribute('aria-label'), /(\d+)칸 가운데 (\d+)칸/))}, 그린 칸 ${x.querySelectorAll('.c-stay,.c-gone').length}개 중 ${x.querySelectorAll('.c-gone').length}개`).join(' / ') || '없음', [L.one, L.four].map((v) => `${pair(v)}, 그린 칸 ${v[0]}개 중 ${v[1]}개`).join(' / '));
  const w = squash(how?.text ?? ''); if (!day(w, L.from) || !day(w, L.to)) bad.push('지난 결과의 세는 법(last-how)이 없거나 두 주의 날짜가 없음'); bad.push(...methodSaid(w, L.methods, '지난 결과의 세는 법'));
  return bad;
}
// 견준 두 주의 측정 방식 번호가 다르면 "7.1 → 7.2"처럼 적고, 같으면 바뀌었다고 적지 않는다
const methodSaid = (t, l, where) => { const said = [...t.matchAll(/측정 방식[^.\d]{0,14}(\d+(?:\.\d+)*) → (\d+(?:\.\d+)*)/g)].map((m) => `${m[1]} → ${m[2]}`); return [...l.filter((x) => !said.includes(x)).map((x) => `${where}에 측정 방식이 바뀐 것(${x})이 없음`), ...said.filter((x) => !l.includes(x)).map((x) => `${where}에 측정 방식이 ${x}로 바뀌었다고 적었는데 데이터와 다름`)]; };
const PAIR = /(\d+)건[^.\d]{0,30}?(?:중|가운데)[^.]{0,40}?(\d+)건/g;
const open = (n) => { for (let x = n; x; x = x.parentNode) { if (x.getAttribute?.('hidden') !== undefined || (x.tagName === 'DETAILS' && x.getAttribute('open') === undefined)) return false; } return true; };
// list: [{ at, node }] 마지막 주에 새로 나온 추천이 있는 통장과 그 주의 화면.
export function pastSaid(list, P) {
  const bad = [], none = []; let n = 0;
  for (const { at, node: s } of list) {
    const [a, b] = ['past-new', 'past-kept'].map((k) => s?.querySelector(`[data-check=${k}]`)); if (!a && !b) { none.push(at); continue; } n++;
    const text = [a, b].filter(Boolean).map((x) => squash(x.parentNode.text)).join(' '), r = P.findLast((x) => day(text, x.from) && day(text, x.to));
    if (!r) bad.push(`${at}: 지난 기록에 어느 두 주를 센 것인지 날짜가 없거나 셀 수 없는 주임`);
    else if (!r.fresh[0] && !r.kept[0]) { bad.push(`${at}: ${md(r.from)} 주와 ${md(r.to)} 주는 측정 방식의 앞자리가 다른 주와 섞여 셀 수 없는데 지난 기록이 있음`); continue; }
    for (const [k, x, what] of [['fresh', a, '새 추천'], ['kept', b, '이어진 추천']]) {
      if (!x) { bad.push(`${at}: 지난 기록에 ${what}의 수가 없음`); continue; } if (!open(x)) bad.push(`${at}: ${what}의 지난 기록이 접히거나 숨어 있음`); if (!r) continue;
      const m = [...squash(x.text).matchAll(/(\d+)건/g)].map((y) => +y[1]); if (m[0] !== r[k][0] || m[1] !== r[k][1]) bad.push(`${at}: ${what} ${m[0] ?? '?'}건 중 ${m[1] ?? '?'}건, 데이터는 ${r[k][0]}건 중 ${r[k][1]}건`);
    }
    const g = text.match(/확률|예상|예측|가능성/); if (g) bad.push(`${at}: 지난 기록을 예측처럼 씀: "${g[0]}"`);
  }
  return { bad, none, n };
}
// 화면의 "N건 중 M건"이 다시 센 값 가운데 하나인지. A는 맨 위 비교가 있을 때만 준다. 지난 결과 구역은 빼고 본다. 그 안의 수는 lastSaid가 보고, 밖에 적으면 이번 주 수로 읽히므로 떨어진다
const noLast = (h) => { const x = parse(h.toString()); x.querySelectorAll('[data-check=last-compare]').forEach((n) => n.remove()); return x; };
const pairsSaid = (h, P, A) => { const ok = new Set([...P.filter((r) => r.fresh[0] || r.kept[0]).flatMap((r) => [`${r.fresh}`, `${r.kept}`]), ...(A ? [`${A.one}`, `${A.four}`] : [])]); return [...new Set([...seenText(noLast(h)).matchAll(PAIR)].filter((m) => !ok.has(`${+m[1]},${+m[2]}`)).map((m) => `"${m[0].slice(0, 40)}"은(는) 데이터에서 다시 센 값과 다름`))]; };
export function v45(c) {
  const P = past(c.cells), need = recent(c.cells, P), pages = c.pages.pages.filter((p) => c.truth.get(p.slug)?.weeks.at(-1).deposit > 0);
  const { bad, none, n } = pastSaid(pages.map((p) => ({ at: p.url, node: weekNode(c, p, c.truth.get(p.slug).weeks.at(-1).week) })), P);
  // 첫 화면과 통장 화면이 따로 적은 같은 수도 데이터와 견준다
  const N = names(c), A = agree(c.cells, (k) => N?.[k]?.hide), T = turned(c.cells, (k) => N?.[k]?.hide), top = c.html(LIST(c));
  if (top) bad.push(...[...agreeSaid(top, A), ...lastSaid(top, T)].map((m) => `${LIST(c)}: ${m}`));
  bad.push(...everyPage(c, c.allUrls, (h) => pairsSaid(h, P, top?.querySelector('[data-check=agree]') && A)));
  if (need && n && none.length) bad.push(...none.map((u) => `${u}: 새로 나온 추천이 있는데 지난 기록이 없음`));
  if (need && !n && pages.length && !bad.length) throw new Missing(`새로 나온 추천이 있는 통장 ${pages.length}개에 지난 기록(data-check="past-new", "past-kept")이 없음`);
  c.note = `${top?.querySelector('[data-check=agree]') ? `맨 위 한 곳만 ${A.one.join('/')}, 4곳 이상 ${A.four.join('/')}` : '맨 위 비교 없음'}${T ? `, 측정 방식이 바뀐 주(${T.last ? `지난 결과 ${md(T.last.from)}→${md(T.last.to)} 한 곳만 ${T.last.one.join('/')}, 4곳 이상 ${T.last.four.join('/')}` : '남길 지난 결과 없음'})` : ''}. 새로 나온 추천이 있는 통장 ${pages.length}개${need ? '' : ', 마지막 주까지 이어진 같은 방식의 세 주가 없어 지난 기록이 없어도 됨'}. ${P.filter((r) => r.fresh[0] || r.kept[0]).map((r) => `${md(r.from)}→${md(r.to)} 새 ${r.fresh.join('/')}, 이어진 ${r.kept.join('/')}`).at(-1) ?? '셀 주 없음'}`; return bad;
}

// ---------- V46 통장 맨 위의 누가, 언제, 무엇을 ----------
const WHO = { 누가: /담당자|담당하는|마케터|마케팅\s?팀|홍보\s?팀|브랜드\s?팀/, 언제: /월요일|아침|매주|주마다|회의/, '무엇을 정하는지': /보고|기다|정하|정할|정합/ };
export function v46(c) {
  const bad = [], none = [];
  for (const p of c.pages.pages) {
    const h = c.html(p.url), w = h?.querySelector('[data-check=week]'); if (!w) { bad.push(`${p.url}: 화면이나 주가 없음`); continue; }
    const top = h.querySelectorAll('h1,h2,p,li,div').filter((x) => x.range[1] <= w.range[0] && open(x) && !x.querySelector('p,li,div')).map((x) => squash(x.text));
    if (top.some((t) => Object.values(WHO).every((re) => re.test(t)))) continue;
    const near = top.find((t) => WHO.누가.test(t)); if (near) bad.push(`${p.url}: "${near.slice(0, 30)}"에 ${Object.entries(WHO).filter(([, re]) => !re.test(near)).map(([k]) => k).join(', ')}이(가) 없음`); else none.push(p.url);
  }
  if (none.length === c.pages.pages.length) throw new Missing(`통장 ${none.length}쪽의 첫 주 위에 누가, 언제, 무엇을 정하는지 적은 한 줄이 없음`);
  c.note = `${c.pages.pages.length}쪽`; return [...bad, ...none.map((u) => `${u}: 누가, 언제, 무엇을 정하는지 적은 줄이 없음`)];
}

// ---------- V47 첫 화면의 그림 ----------
export const SEEN = { width: 120, height: 60, part: 0.5 };
export const v47 = site(async (c, s) => {
  const p = await s.page(HOME(c), PHONE), l = await p.evaluate(() => [...document.querySelectorAll('svg,img,canvas,video')].filter((e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true })).map((e) => { const r = e.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), top: Math.round(r.top), in: Math.round(Math.max(0, Math.min(innerHeight, r.bottom) - Math.max(0, r.top))) }; }));
  const big = l.filter((x) => x.w >= SEEN.width && x.h >= SEEN.height); if (!big.length) throw new Missing(`첫 화면에 ${SEEN.width}x${SEEN.height}px 이상인 그림이 없음`);
  const best = big.sort((a, b) => b.in - a.in || a.top - b.top)[0]; c.note = `그림 ${best.w}x${best.h}px 가운데 높이 ${best.in}px가 보임`;
  return best.in >= SEEN.height && best.in / best.h >= SEEN.part ? [] : [`360x740 첫 화면 안에 그림이 안 보임. 그림은 위에서 ${best.top}px에 있고 ${best.h}px 가운데 ${best.in}px만 보임`];
});

// ---------- V48 지어낸 예시 ----------
const LINES = { 2: /앞 2주 평균 [\d.]+번에서 최근 2주 평균 [\d.]+번으로 (줄었|늘었)습니다/, 3: /^\d+주째 (줄어|늘어) 있습니다/, 4: /(줄었|늘었)던 합계가 이번 주에는 되돌아갔습니다/ };
export async function v48(c) {
  c.pages; const bad = [], at = {}, d = c.cfg.commands?.demo && c.cfg.demoDist ? copyProject(c) : null;
  try {
    const dirs = [['배포', c.dist]];
    if (d) { const out = path.join(d, c.cfg.demoDist), [cmd, ...a] = c.cmd('demo'); drop(out); const r = await run(cmd === 'node' ? process.execPath : cmd, a, { cwd: d, env: cleanEnv(), shell: process.platform === 'win32' && cmd !== 'node', timeout: 120000 }); if (r.spawn) throw new ToolProblem(`예시 실행 못 함: ${cmd}`); if (r.code) return [`예시 실행이 종료 코드 ${r.code}: ${r.stderr.slice(-200)}`]; dirs.push(['예시', out]); }
    const real = new Set(c.pages.pages.map((p) => path.resolve(c.file(p.url)))), brands = c.cells.map((x) => x.bankbook.brand);
    for (const [where, dir] of dirs) for (const f of walk(dir).filter((x) => x.endsWith('.html') && !real.has(path.resolve(x)))) {
      const h = parse(read(f)), w = h.querySelectorAll('[data-check=week]').sort((a, b) => a.getAttribute('data-week').localeCompare(b.getAttribute('data-week'))).at(-1); if (!w) continue;
      const t = squash(w.querySelector('[data-check=headline]')?.text ?? ''), n = Object.keys(LINES).find((k) => LINES[k].test(t)); if (!n) continue;
      const u = `${where} ${path.relative(dir, f).replaceAll('\\', '/')}`, title = squash(h.querySelector('h1')?.text ?? ''), b = brands.find((x) => title.includes(x));
      const top = h.querySelectorAll('*').some((x) => x.range[1] <= w.range[0] && open(x) && squash(x.text).includes(LABEL)) && seenText(h).includes(LABEL);
      (at[n] ??= []).push({ u, top, b });
    }
  } finally { if (d) drop(d); }
  const lack = Object.keys(LINES).filter((n) => !at[n]), said = Object.values(at).flat();
  if (!said.some((x) => x.top)) throw new Missing(`첫 줄 2, 3, 4번이 나온 모습을 보여 주는 "${LABEL}" 화면이 없음${said.length ? `. 표시 없이 ${said.map((x) => x.u).join(', ')}만 있음` : ''}`);
  for (const [n, l] of Object.entries(at)) { if (!l.some((x) => x.top)) bad.push(`첫 줄 ${n}번 예시(${l[0].u})의 위쪽에 "${LABEL}" 표시가 없음`); for (const x of l) if (x.top && x.b) bad.push(`${x.u}: 지어낸 예시에 실제 통장의 이름 "${x.b}"`); }
  bad.push(...lack.map((n) => `첫 줄 ${n}번이 나온 "${LABEL}" 화면이 없음`)); c.note = Object.entries(at).map(([n, l]) => `${n}번 ${l.find((x) => x.top)?.u}`).join(', '); return bad;
}

// ---------- V49 판정 문장이 첫 화면에 ----------
// 기획안 4장 1번: 브랜드를 고르면 맨 위에 합계 한 줄이 나온다. 판정 전에는 횟수가 먼저 나오지만(결정 0014) 판정 문장도 휴대폰에서 넘기지 않고 읽혀야 한다.
// 판정이 나온 주의 1번은 판정이다. 바로 밑의 횟수보다 작은 글자로 적으면 눈이 횟수로 먼저 간다(제품 감사 93번). 주를 넘겨야 보이는 주도 함께 본다.
// "○○ 한 곳은 …"처럼 덧붙는 말은 작아도 되고, 그런 AI가 둘 이상인 긴 판정은 본문 크기까지 줄여도 된다.
const SMALLER = () => [...document.querySelectorAll('[data-check=week]')].flatMap((w) => {
  const px = (n) => parseFloat(getComputedStyle(n).fontSize), runs = (e) => { const t = document.createTreeWalker(e, NodeFilter.SHOW_TEXT), out = []; while (t.nextNode()) { const s = t.currentNode.data.replace(/\s+/g, ' ').trim(); if (s) out.push([s, px(t.currentNode.parentElement)]); } return out; };
  const h = w.querySelector('[data-check=headline]'), b = w.querySelector('[data-check=balance]'); if (!h || !b || /^\s*측정이 모자라/.test(h.textContent)) return [];
  const many = (h.textContent.match(/한 곳(은|도) /g) ?? []).length > 1, floor = many ? px(document.body) : Math.max(...runs(b).map((x) => x[1]));
  const low = runs(h).filter(([, z]) => z < floor - 0.1).map(([s, z]) => [s.split(/(?<=\.)\s+/).filter((y) => !/한 곳/.test(y)).join(' '), z]).filter(([s]) => s); return [{ week: w.dataset.week, low: low[0] && `"${low[0][0].slice(0, 24)}" ${low[0][1]}px, ${many ? '본문' : '횟수'} ${floor}px` }];
});
export const v49 = site(async (c, s) => {
  const l = await each(c.pages.pages, async (x) => {
    const p = await s.page(x.url, PHONE), b = await p.evaluate(() => { const e = [...document.querySelectorAll('[data-check=headline]')].find((n) => n.checkVisibility({ opacityProperty: true, visibilityProperty: true })); return e ? Math.round(e.getBoundingClientRect().bottom) : null; }), z = await p.evaluate(SMALLER);
    await p.context().close(); return { u: x.url, b, z };
  }, 6), made = await each(madeUp(c), async ({ u }) => { const p = await s.page(u, PHONE), z = await p.evaluate(SMALLER); await p.context().close(); return { u, z }; });
  const seen = [...l, ...made].flatMap(({ u, z }) => z.map((x) => ({ u, ...x }))), tiny = seen.filter((x) => x.low);
  const none = l.filter((x) => x.b === null), low = l.filter((x) => x.b > PHONE.viewport.height).sort((a, b) => b.b - a.b);
  c.note = `${l.length}쪽. 가장 낮은 곳 ${Math.max(...l.map((x) => x.b ?? 0))}px. 판정이 나온 주 ${seen.length}개의 글자 크기(지어낸 예시 ${made.length}쪽 포함)`;
  return [...(tiny.length ? [`판정 문장이 바로 밑 횟수보다 작은 글자인 주 ${tiny.length}개. 예: ${tiny[0].u} ${tiny[0].week} 주 ${tiny[0].low}`] : []), ...none.map((x) => `${x.u}: 보이는 판정 문장이 없음`), ...(low.length ? [`360x740 첫 화면에 판정 문장이 다 안 보이는 통장 ${low.length}쪽/${l.length}쪽. 가장 낮은 곳 ${low[0].u} ${low[0].b}px`] : [])];
});

// ---------- V50 주요 행동 버튼 ----------
// design/flow.md: 통장의 주요 행동은 "이 주 통장 주소 보내기"다. 판정을 읽은 자리에서 보이고, 옆의 다른 버튼과 달라 보여야 한다.
const SEND = '보내기|공유';
export const v50 = site(async (c, s) => {
  const l = await each(c.pages.pages, async (x) => {
    const p = await s.page(x.url, PHONE), r = await p.evaluate((re) => {
      const all = [...document.querySelectorAll('button,a[href],[role=button]')].filter((e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true })), look = (e) => { const g = getComputedStyle(e); return [g.color, g.backgroundColor, g.borderTopColor, g.borderTopWidth].join(' '); };
      const send = all.filter((e) => new RegExp(re).test(e.innerText)), e = send.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)[0]; if (!e) return null;
      const twin = all.find((o) => !send.includes(o) && o.matches('button,[role=button]') && !o.disabled && o.getBoundingClientRect().top < innerHeight && look(o) === look(e));
      return { top: Math.round(e.getBoundingClientRect().top), bottom: Math.round(e.getBoundingClientRect().bottom), twin: twin ? twin.innerText.trim().slice(0, 20) : null };
    }, SEND);
    await p.context().close(); return { u: x.url, r };
  }, 6);
  const none = l.filter((x) => !x.r), has = l.filter((x) => x.r), low = has.filter((x) => x.r.bottom > PHONE.viewport.height).sort((a, b) => b.r.top - a.r.top), twin = has.filter((x) => x.r.twin);
  if (!has.length) throw new Missing(`통장 ${none.length}쪽에 "보내기"나 "공유"라고 적은 버튼이 없음`);
  const tops = has.map((x) => x.r.top).sort((a, b) => a - b); c.note = `${has.length}쪽. 위에서 ${tops[0]}~${tops.at(-1)}px, 가운데 ${tops[tops.length >> 1]}px`;
  return [...none.map((x) => `${x.u}: 보내기 버튼이 안 보임`), ...(low.length ? [`360x740 첫 화면에 보내기 버튼이 없는 통장 ${low.length}쪽/${l.length}쪽. 가장 낮은 곳 ${low[0].u} ${low[0].r.top}px, 가운데 ${tops[tops.length >> 1]}px`] : []), ...(twin.length ? [`보내기 버튼이 다른 버튼("${twin[0].r.twin}")과 색과 테두리가 같은 통장 ${twin.length}쪽. 예: ${twin[0].u}`] : [])];
});

// ---------- V51, V52 갱신이 늦을 때 ----------
// 마지막 주의 일요일에서 9일이 지나면 월요일 갱신을 한 번 거른 것이다. 시계를 돌려 제때(5일 뒤)와 늦은 때(9일, 15일 뒤 낮 12시)를 연다.
// 늦은 동안에는 언제 다시 볼지도 있어야 한다: 요일을 적은 갱신 안내이거나 아직 안 지난 날짜
const AGAIN = /[월화수목금토일]요일/, LATE = /아직[^.]{0,20}(올라오지|안 올라|나오지|받지 못)|갱신이 늦/, PROMISE = /예정|다시 (보|오|셉|확인)|다음 판정|갱신 때/;
const noon = (week, d) => new Date(Date.parse(`${week}T03:00:00Z`) + d * 864e5);
// 약속하는 문장마다 적힌 날짜. 해를 안 적으므로 시계에 가장 가까운 해로 본다
function promises(rows, now) {
  const today = Date.parse(new Date(+now + 9 * 36e5).toISOString().slice(0, 10));
  return rows.flatMap((r) => r.split(/(?<=[.!?다요])\s+(?=\S)/)).filter((t) => PROMISE.test(t)).flatMap((t) => {
    const at = [...t.matchAll(/(?<![\d/])(\d{1,2})\/(\d{1,2})(?!\d)(?! 주)|(\d{1,2})월 (\d{1,2})일(?! 주)/g)].map((m) => [-1, 0, 1].map((y) => Date.UTC(now.getUTCFullYear() + y, (m[1] ?? m[3]) - 1, +(m[2] ?? m[4]))).sort((a, b) => Math.abs(a - today) - Math.abs(b - today))[0]);
    return at.length ? [{ t, past: Math.max(...at) < today }] : [];
  });
}
async function atTime(s, url, now) {
  const p = await s.page(url, { ...PHONE, before: (x) => x.clock.install({ time: now }) }); await p.waitForTimeout(150); const l = await lines(p); await p.context().close();
  const say = promises(l, now); return { late: l.some((x) => LATE.test(x)), say, again: say.some((x) => !x.past) || l.some((x) => x.split(/(?<=[.!?])\s+/).some((y) => AGAIN.test(y) && /다시|갱신|올라/.test(y))) };
}
const DAYS = [5, 9, 15];
async function tardy(s, list) {
  const jobs = list.flatMap((x) => DAYS.map((d) => ({ ...x, d }))), got = await each(jobs, (x) => atTime(s, x.url, noon(x.week, x.d)), 6), out = { early: [], mute: [], silent: [], stale: [], lost: [] };
  jobs.forEach((x, i) => {
    const g = got[i], day = noon(x.week, x.d).toISOString().slice(0, 10), old = g.say.find((y) => y.past);
    if (x.d < 9) { if (g.late) out.early.push([x.url, day]); if (!g.say.some((y) => !y.past)) out.mute.push([x.url, day]); return; }
    if (!g.late) out.silent.push([x.url, day]); else if (!g.again) out.lost.push([x.url, day]); if (old) out.stale.push([x.url, day, old.t]);
  });
  const tell = (l, f) => (l.length ? [`${f(l[0])}${l.length > 1 ? ` (같은 것 모두 ${l.length}번)` : ''}`] : []);
  return [...tell(out.stale, ([u, d, t]) => `${u}: ${d}에 열면 이미 지난 날을 약속함: "${t.slice(0, 50)}"`), ...tell(out.silent, ([u, d]) => `${u}: ${d}에 열어도 새 주가 늦었다는 안내가 없음`), ...tell(out.lost, ([u, d]) => `${u}: ${d}에 열면 늦었다고만 하고 언제 다시 볼지 없음`), ...tell(out.early, ([u, d]) => `${u}: 아직 늦지 않은 ${d}에 늦었다고 함`), ...tell(out.mute, ([u, d]) => `${u}: 제때인 ${d}에 다음에 볼 날짜가 없음`)];
}
export const v51 = site(async (c, s) => {
  if (c.only) { const week = JSON.parse(read(path.join(c.root, 'data', 'moving.json'))).screen.week, list = c.inner.map((url) => ({ url, week })); c.note = `안쪽 화면 ${list.length}쪽을 ${week} 주에서 ${DAYS.join('일, ')}일 뒤로 열어 봄`; return tardy(s, list); }
  const list = c.pages.pages.filter((p) => c.truth.get(p.slug)).map((p) => ({ url: p.url, week: c.truth.get(p.slug).weeks.at(-1).week })), bad = await tardy(s, list);
  c.note = `통장 ${list.length}쪽을 마지막 주에서 ${DAYS.join('일, ')}일 뒤로 열어 봄`; return bad;
});
export const v52 = site(async (c, s) => {
  const week = [...c.truth.values()].map((t) => t.weeks.at(-1).week).sort().at(-1), bad = await tardy(s, [HOME(c), ...MORE(c)].map((url) => ({ url, week })));
  c.note = `첫 화면을 ${week}에서 ${DAYS.join('일, ')}일 뒤로 열어 봄`; return bad;
});

// ---------- V53 수가 같은 브랜드 ----------
// 첫 화면이 고른 브랜드와 달라진 수가 같은 곳이 같은 분류에 더 있는데 안 보이면, 몇 곳인지와 무엇으로 골랐는지 적어야 한다.
export const v53 = site(async (c, s) => {
  const N = names(c) ?? {}, all = c.pages.pages.flatMap((p) => { const b = c.cells.find((x) => x.bankbook.slug === p.slug)?.bankbook, w = c.truth.get(p.slug)?.weeks.at(-1); return !b || !w || w.opening || N[p.slug]?.hide ? [] : [{ url: p.url, brand: b.brand, cat: b.category, n: w.deposit + w.withdraw, w }]; });
  const p = await s.page(LIST(c), PHONE), picks = await p.evaluate(() => [...document.querySelectorAll('[data-check=pick]')].filter((e) => e.checkVisibility()).map((e) => ({ path: new URL(e.href).pathname, text: (e.closest('li') ?? e).innerText.replace(/\s+/g, ' ') }))), text = (await lines(p)).join(' ');
  if (!picks.length) throw new Missing('통장 목록에 보이는 data-check="pick"이 없음');
  const at = (x) => picks.find((y) => y.path.endsWith(x.url)), bad = []; let ties = 0;
  for (const x of all.filter(at)) {
    // 줄에 적은 수가 맞는지, "많이 바뀐 곳"으로 고른 곳이 정말 그 분류에서 가장 많이 바뀌었는지
    const [a, b] = [/새로 나옴 (\d+)/, /빠짐 (\d+)/].map((re) => at(x).text.match(re)?.[1]), most = Math.max(...all.filter((y) => y.cat === x.cat).map((y) => y.n));
    if (a !== undefined || b !== undefined) { if (+a !== x.w.deposit || +b !== x.w.withdraw) bad.push(`${x.brand}: 새로 나옴 ${a ?? '없음'}, 빠짐 ${b ?? '없음'}이라고 적었는데 데이터는 ${x.w.deposit}, ${x.w.withdraw}`); if (x.n < most) bad.push(`${x.brand}: ${x.n}번 바뀌었는데 ${x.cat}에는 ${most}번 바뀐 곳이 있음`); }
    const same = all.filter((y) => y.cat === x.cat && y.n === x.n); if (same.every(at)) continue; ties++;
    const t = at(x).text, said = t.match(/(\d+)번[^\d]{0,12}(\d+)곳/); if (!said) bad.push(`${x.brand}: 달라진 수가 ${x.n}번으로 같은 곳이 ${x.cat}에 ${same.length}곳인데 그렇다고 적지 않음`);
    else if (+said[1] !== x.n || +said[2] !== same.length) bad.push(`${x.brand}: "${said[0]}"이라고 적었는데 데이터는 ${x.n}번인 곳이 ${same.length}곳`);
  }
  if (ties && !/(같으면|같을 때|같은 수면)[^.]{0,30}(순|고르|고릅)/.test(text)) bad.push('수가 같을 때 무엇으로 골랐는지 적지 않음');
  c.note = `고른 ${picks.length}곳 가운데 같은 수가 더 있는 곳 ${ties}`; return bad;
});

// ---------- V57 맨 위 문장이 바뀌는 조건 ----------
// 결정 0016. 비교 문장은 조건이 맞을 때만, 아니면 가장 많이 바뀐 브랜드 문장, 견줄 주가 없으면 숫자 없는 문장.
// 지금 자료로는 한 갈래만 볼 수 있다. 그래서 복사본에 지어낸 두 주를 넣고 화면을 다시 만들어 나머지 갈래도 본다.
export function topLine(h, cells, N) {
  const hidden = (k) => N?.[k]?.hide, A = agree(cells, hidden), h1 = squash(h.querySelector('h1')?.text ?? ''), block = h.querySelector('[data-check=agree]'), bad = [];
  if (agreeHolds(A)) return block && /^AI 한 곳만 한 추천/.test(h1) ? agreeSaid(h, A) : [`한 곳만 ${A.one[0]}건 중 ${A.one[1]}건, 4곳 이상 ${A.four[0]}건 중 ${A.four[1]}건이라 비교 문장이 맨 위여야 하는데 "${h1.slice(0, 40)}"`];
  if (block || /한 곳만 한 추천 \d+건/.test(seenText(h))) bad.push(`한 곳만 ${A.one[0]}건 중 ${A.one[1]}건, 4곳 이상 ${A.four[0]}건 중 ${A.four[1]}건이라 비교 문장을 쓸 수 없는데 화면에 있음`);
  const can = cells.filter((x) => !hidden(x.bankbook.slug)).flatMap((x) => {
    const l = compute(x).weeks, w = l.at(-1), y = l.at(-2); if (w.week !== A.to || !y || w.opening || w.asked !== y.asked || w.unmeasured || y.unmeasured || w.newlyMeasured || w.droppedMeasured || !(w.deposit + w.withdraw)) return [];
    return [{ name: N?.[x.bankbook.slug]?.display ?? x.bankbook.brand, d: w.balance - y.balance, n: w.deposit + w.withdraw, gap: w.gapWeeks, method: x.weeks.at(-2).method === x.weeks.at(-1).method ? [] : [`${x.weeks.at(-2).method} → ${x.weeks.at(-1).method}`] }];
  }), most = can.filter((x) => x.n === Math.max(...can.map((y) => y.n)));
  if (!can.length) { if (/\d+(번|건)/.test(h1)) bad.push(`지난주와 견줄 곳이 없는데 맨 위에 "${h1.slice(0, 40)}"`); return bad; }
  const x = most.find((y) => h1.startsWith(y.name)), want = (y) => (y.d ? `${Math.abs(y.d)}번 ${y.d > 0 ? '늘었습니다' : '줄었습니다'}` : '횟수는 같은데');
  if (!x) bad.push(`가장 많이 바뀐 곳은 ${most.slice(0, 3).map((y) => y.name).join(', ')}인데 맨 위는 "${h1.slice(0, 40)}"`);
  else { if (!h1.includes(` ${want(x)}`)) bad.push(`맨 위 "${h1.slice(0, 40)}", 데이터는 ${want(x)}`); const g = x.gap === 1 ? '한 주 사이' : `${x.gap}주 사이`, had = h1.match(/(한 주|\d+주) 사이/)?.[0]; if (x.d && had !== g) bad.push(`${x.gap}주 차이인데 맨 위에 "${had ?? '몇 주 사이인지 없음'}"${had ? '라고 적음' : ''}`); bad.push(...methodSaid(seenText(h), x.method, '첫 화면')); }
  return bad;
}
// one, four: [앞 주에 그렇게 추천한 AI의 수, 다음 주에 빠질 비율이나 수]. 짝수 번째 질문은 한 곳만, 홀수 번째 질문은 여럿이 추천한다
const SWAPS = [
  ['한 곳만 한 추천이 꼭 절반 빠짐', (n) => ({ one: Math.ceil(n / 2), four: () => 0, minor: true }), true],
  ['절반에서 1건 모자람', (n) => ({ one: Math.ceil(n / 2) - 1, four: () => 0 }), false],
  ['4곳 이상이 더 많이 빠짐', (n) => ({ one: Math.ceil(n / 2), four: (m) => Math.floor((m * Math.ceil(n / 2)) / n) + 1 }), false],
  ['두 비율이 같음', (n) => ({ one: n, four: (m) => m }), false],
  ['4곳 이상이 함께한 추천이 없음', (n) => ({ one: n, four: () => 0, many: 3 }), false],
  ['한 곳만 한 추천이 없음', () => ({ one: 0, four: (m) => m, few: 2 }), false],
  ['뒤 주에 못 잰 칸이 있음', (n) => ({ one: n, four: () => 0, lost: 2 }), true],
  ['측정 방식의 앞자리가 바뀜', (n) => ({ one: n, four: () => 0, method: '99.0' }), false],
  ['측정 방식의 앞자리가 바뀌었고 그 앞 두 주는 견줄 수 있음', (n) => ({ one: n, four: () => 0, method: '99.0', older: true }), false],
  ['측정 방식의 앞자리가 바뀐 다음 주', (n) => ({ one: n, four: () => 0, before: '98.0' }), true],
  ['한 주가 빠짐', (n) => ({ one: n, four: () => 0, minor: true, skip: true }), false],
];
export async function v57(c) {
  const N = names(c), home = c.html(LIST(c)), bad = home ? topLine(home, c.cells, N).map((m) => `지금 자료: ${m}`) : ['통장 목록이 없음'], make = c.cfg.commands?.build ?? (fs.existsSync(path.join(c.root, 'scripts/build.mjs')) ? ['node', 'scripts/build.mjs'] : null);
  // 목록이 첫 화면이 아니면 줄 끝의 홀로 남은 가운뎃점은 첫 화면과 이름 화면에서도 본다. 이 두 화면은 아래의 지어낸 통장 자료로 바뀌지 않아 지금 화면에서 한 번 잰다
  if (MORE(c).length) { const t = await openSite(c.dist); try { for (const u of [HOME(c), ...MORE(c).filter((x) => x !== LIST(c))]) { const q = await t.page(u, PHONE); for (let w = 320; w <= 430; w += 10) { await q.setViewportSize({ ...PHONE.viewport, width: w }); const l = await q.evaluate(DOTS, 'main p,main h2,main summary'); if (l.length) { bad.push(`${u} ${w}px에서 줄 끝에 가운뎃점이 홀로 남음: "${l[0]}"`); break; } } await q.context().close(); } } finally { await t.close(); } }
  if (!make) { if (bad.length) return bad; throw new Missing('화면만 다시 만드는 명령(scripts/build.mjs) 없음. 문장이 바뀌는 조건을 볼 수 없음'); }
  // 최근 주 앞에 빠진 주가 있으면 이어진 두 주가 끝인 데까지만 남겨 시험 자료의 바탕으로 쓴다. 이어진 두 주가 아예 없으면 마지막 두 주를 한 주 차이로 옮겨 적는다
  const shift = (w, n) => new Date(Date.parse(w) + n * 7 * 864e5).toISOString().slice(0, 10), base = structuredClone(c.cells);
  const end = c.cells.filter((x) => !N?.[x.bankbook.slug]?.hide).flatMap((x) => x.weeks.filter((w, i) => i && shift(x.weeks[i - 1].week, 1) === w.week).map((w) => w.week)).sort().at(-1);
  if (end) for (const x of base) x.weeks = x.weeks.filter((w) => w.week <= end); else for (const x of base) { x.weeks = x.weeks.slice(-2); if (x.weeks[1]) x.weeks[0].week = shift(x.weeks[1].week, -1); }
  const now = agree(c.cells, (k) => N?.[k]?.hide), pair = agree(base), done = await each(SWAPS, async ([what, plan, compare]) => {
    const cells = structuredClone(base), all = cells.map((x) => [...[pair.from, pair.to].map((k) => x.weeks.find((w) => w.week === k)), x]).filter(([a, z]) => a && z), hid = (x) => N?.[x.bankbook.slug]?.hide, both = all.filter(([, , x]) => !hid(x)); if (!both.length) throw new Missing('이어진 두 주가 있는 통장이 없음');
    const count = (odd) => both.reduce((s, [a]) => s + Object.keys(Object.values(a.cells)[0]).filter((_, i) => i % 2 === odd).length, 0), n = count(0), p = plan(n), few = p.few ?? 1, many = p.many ?? 5, left = [p.one, p.four(count(1) * many)];
    for (const [a, z, x] of all) { const ais = Object.keys(a.cells); if (ais.length < 5) throw new Missing('AI가 5곳보다 적어 시험 자료를 만들 수 없음'); z.cells = structuredClone(a.cells); z.method = p.method ?? (p.minor ? `${lead(a)}.99` : a.method); Object.keys(a.cells[ais[0]]).forEach((q, i) => ais.forEach((ai, j) => { const on = +(j < (i % 2 ? many : few)); a.cells[ai][q] = on; z.cells[ai][q] = on && !hid(x) && left[i % 2] > 0 ? (left[i % 2]--, 0) : on; if (!j && i < (p.lost ?? 0)) z.cells[ai][q] = null; if (!i && j === ais.length - 1) z.cells[ai][q] = 1; }));
      // 그 앞 주에는 추천이 하나도 없었다. 그래서 가운데 주의 추천은 모두 '전주에는 없던' 것이다
      const pre = structuredClone(a); pre.week = shift(a.week, -1); pre.method = p.before ?? a.method; for (const l of Object.values(pre.cells)) for (const q of Object.keys(l)) l[q] = 0;
      // older: 그 앞 주에도 추천이 있어 앞 두 주를 견줄 수 있다. 짝수 번째 질문의 절반은 다른 AI가, 홀수 번째 질문은 마지막 AI까지 추천했다
      if (p.older) { pre.method = `${lead(a)}.98`; Object.keys(pre.cells[ais[0]]).forEach((q, i) => ais.forEach((ai, j) => { pre.cells[ai][q] = +(i % 2 ? j > 0 : j === (i % 4 ? 1 : 0)); })); } x.weeks = [...x.weeks.filter((w) => w.week < pre.week), pre, a, z]; if (p.skip) z.week = shift(z.week, 1); }
    const T = turned(cells, (k) => N?.[k]?.hide);
    if (agreeHolds(agree(cells, (k) => N?.[k]?.hide)) !== compare || Boolean(T) !== Boolean(p.method) || (p.older && !T.last) || recent(cells) === Boolean(p.method || p.before || p.skip)) throw new ToolProblem(`시험 자료 "${what}"이(가) 뜻대로 만들어지지 않음`);
    const d = copyProject(c); try {
      for (const x of cells) for (const [k, v] of [['cells', x], ['ledger', compute(x)]]) { const dir = path.join(d, c.cfg[k]), f = walk(dir).find((y) => path.basename(y) === `${x.bankbook.slug}.json`) ?? path.join(dir, `${x.bankbook.slug}.json`); fs.writeFileSync(f, JSON.stringify(v)); }
      const r = await run(process.execPath, make.slice(1), { cwd: d, env: cleanEnv(), timeout: 120000 }); if (r.code) return [`지어낸 자료(${what}): 화면 만들기 종료 코드 ${r.code}: ${r.stderr.slice(-200)}`];
      const page = (u) => { const f = path.join(d, path.relative(c.root, c.file(u))); return fs.existsSync(f) ? parse(read(f)) : null; }, P = past(cells), top = page(LIST(c)); if (!top) return [`지어낸 자료(${what}): 첫 화면이 없음`];
      // 통장 화면의 지난 기록도 같은 자료로 본다
      const list = c.pages.pages.flatMap((y) => { const x = cells.find((v) => v.bankbook.slug === y.slug), w = x && compute(x).weeks.at(-1); return w?.deposit > 0 ? [{ at: y.url, node: page(y.url)?.querySelector(`[data-check=week][data-week="${w.week}"]`) }] : []; }), said = pastSaid(list, P);
      const wrong = [...topLine(top, cells, N), ...lastSaid(top, T), ...pairsSaid(top, P, top.querySelector('[data-check=agree]') && agree(cells, (k) => N?.[k]?.hide)).map((m) => `첫 화면: ${m}`), ...said.bad, ...(recent(cells, P) ? said.none.map((u) => `${u}: 새로 나온 추천이 있는데 지난 기록이 없음`) : [])];
      const t = await openSite(path.join(d, c.cfg.dist)); try { const q = await t.page(LIST(c), PHONE); const lone = []; for (let w = 320; w <= 430; w += 10) { await q.setViewportSize({ ...PHONE.viewport, width: w }); lone.push(...(await q.evaluate(DOTS, 'main p')).map((l) => `첫 화면 ${w}px에서 줄 끝에 가운뎃점이 홀로 남음: "${l}"`)); } wrong.push(...lone.slice(0, 1)); } finally { await t.close(); }
      return [...wrong.slice(0, 3), ...(wrong.length > 3 ? [`같은 자료에서 틀린 것 모두 ${wrong.length}건`] : [])].map((m) => `지어낸 자료(${what}): ${m}`);
    } finally { drop(d); }
  });
  bad.push(...done.flat()); c.note = `지금 자료는 ${agreeHolds(now) ? '비교 문장' : '브랜드 문장이나 견줄 수 없다는 문장'}. 지어낸 자료 ${SWAPS.length}벌로 문장과 지난 기록이 바뀌는 것까지 봄`; return bad;
}

// ---------- V54 맨 위의 차례와 지난주 횟수 ----------
// 결정 0014: 판정하지 않는 주(첫 줄 1번)만 횟수, 지난주 횟수, 새로 나옴·빠짐이 판정 문장 위. 판정이 있는 주는 판정이 맨 위. "지어낸 예시" 화면도 같다.
const WAS = /^(\d+\/\d+) 주에는 (\d+)번 물어 (\d+)번$/, WAIT = /^측정이 모자라/;
const madeUp = (c) => { const real = new Set(c.pages.pages.map((p) => path.resolve(c.file(p.url)))); return walk(c.dist).filter((f) => f.endsWith('.html') && !real.has(path.resolve(f))).map((f) => ({ u: `/${path.relative(c.dist, f).replaceAll('\\', '/')}`, h: parse(read(f)) })).filter(({ h }) => h.querySelector('[data-check=week]') && seenText(h).includes(LABEL)); };
export function v54(c) {
  const bad = []; let weeks = 0, before = 0;
  const order = (n, wait, at) => {
    const [b, f, h] = ['balance', 'flow', 'headline'].map((k) => n.querySelector(`[data-check=${k}]`)), was = n.querySelectorAll('p,li,div').filter((x) => open(x) && WAS.test(squash(x.text)));
    if (!b || !f || !h) { bad.push(`${at}: 횟수, 새로 나옴·빠짐, 판정 문장 가운데 없는 것이 있음`); return was; }
    const top = [b, f, ...was]; weeks++;
    if (wait && top.some((x) => x.range[0] > h.range[0])) bad.push(`${at}: 판정 전인데 판정 문장이 횟수보다 위에 있음`);
    if (!wait && top.some((x) => x.range[0] < h.range[0])) bad.push(`${at}: 판정이 나왔는데 횟수가 판정 문장보다 위에 있음`);
    return was;
  };
  for (const p of c.pages.pages) for (const w of c.truth.get(p.slug)?.weeks ?? []) {
    const n = weekNode(c, p, w.week), at = `${p.url} ${w.week}`; if (!n) continue; // 화면에 내놓은 주만 본다. 빠진 주는 V02가 잡는다
    const was = order(n, w.total.line === 1, at), y = c.truth.get(p.slug).weeks.find((x) => x.week === w.comparedTo), want = y && `${md(y.week)} 주 ${y.asked}번 물어 ${y.balance}번`;
    if (y && w.total.line === 1 && !was.length) bad.push(`${at}: 판정 전인데 지난주 횟수가 없음`);
    for (const x of was) { const m = squash(x.text).match(WAS), have = `${m[1]} 주 ${m[2]}번 물어 ${m[3]}번`; before++; if (have !== want) bad.push(`${at}: 지난주 횟수 "${have}", 정답 ${want ? `"${want}"` : '견줄 주 없음'}`); }
  }
  const made = madeUp(c); for (const { u, h } of made) for (const n of h.querySelectorAll('[data-check=week]')) order(n, WAIT.test(squash(n.querySelector('[data-check=headline]')?.text ?? '')), `${u} ${n.getAttribute('data-week')}`);
  c.note = `주 ${weeks}개의 차례, 지난주 횟수 ${before}개. 지어낸 예시 ${made.length}쪽 포함`; return bad;
}

// ---------- V55 첫 화면의 새로 나옴·빠짐과 지난 기록 ----------
// design/brief.md의 우선순위 1, 2번. 새로 나옴·빠짐은 제때와 늦은 때 모두 한 쪽도 밀리면 안 된다. 지난 기록은 제때에 밀린 통장이 5% 이하.
// 5%는 감사관이 정했다. 이름이 두 줄이고 안내가 붙은 통장까지 맞추라고 하지 않으려는 것이고, 밀린 통장은 통과해도 이름을 적는다.
export const PUSHED = 0.05;
export const v55 = site(async (c, s) => {
  const list = c.pages.pages.filter((p) => c.truth.get(p.slug)).map((p) => ({ url: p.url, week: c.truth.get(p.slug).weeks.at(-1).week })), H = PHONE.viewport.height, bad = [], note = [];
  for (const [when, d] of [['제때', 5], ['늦은 때', 9]]) {
    const l = await each(list, async (x) => {
      const p = await s.page(x.url, { ...PHONE, before: (y) => y.clock.install({ time: noon(x.week, d) }) }); await p.waitForTimeout(150);
      const r = await p.evaluate(() => Object.fromEntries(['flow', 'past-new', 'past-kept'].map((k) => { const e = [...document.querySelectorAll(`[data-check=${k}]`)].find((n) => n.checkVisibility({ opacityProperty: true, visibilityProperty: true })); return [k, e ? Math.round(e.getBoundingClientRect().bottom) : null]; })));
      await p.context().close(); return { u: x.url, flow: r.flow, past: r['past-new'] === null && r['past-kept'] === null ? null : Math.max(r['past-new'] ?? 0, r['past-kept'] ?? 0) };
    }, 6);
    const none = l.filter((x) => x.flow === null), low = l.filter((x) => x.flow > H).sort((a, b) => b.flow - a.flow), has = l.filter((x) => x.past !== null), out = has.filter((x) => x.past > H).sort((a, b) => b.past - a.past);
    bad.push(...none.map((x) => `${x.u}: 보이는 새로 나옴·빠짐 줄이 없음`)); if (low.length) bad.push(`${when} 360x740 첫 화면에 새로 나옴·빠짐 줄이 다 안 보이는 통장 ${low.length}쪽/${l.length}쪽. 가장 낮은 곳 ${low[0].u} ${low[0].flow}px`);
    const said = `지난 기록이 밀린 통장 ${out.length}쪽/${has.length}쪽${out.length ? `, 가장 낮은 곳 ${out[0].u} ${out[0].past}px` : ''}`;
    if (d < 9 && out.length > has.length * PUSHED) bad.push(`${when} 360x740 첫 화면에서 ${said}. 상한은 ${PUSHED * 100}%`); else note.push(`${when} ${said}`);
  }
  c.note = note.join('. '); return bad;
});

// ---------- V56 지어낸 예시는 날짜를 약속하지 않음 ----------
// 지어낸 통장은 갱신되지 않는다. 제때와 늦은 때 모두 다시 볼 날짜가 보이면 떨어진다.
export const v56 = site(async (c, s) => {
  const list = madeUp(c); if (!list.length) throw new Missing(`"${LABEL}" 화면이 없음`);
  const jobs = list.flatMap(({ u, h }) => { const week = h.querySelectorAll('[data-check=week]').map((x) => x.getAttribute('data-week')).sort().at(-1); return [5, 15].map((d) => ({ u, now: noon(week, d) })); });
  const got = await each(jobs, (x) => atTime(s, x.u, x.now)), bad = jobs.flatMap((x, i) => got[i].say.map((y) => `${x.u}: 지어낸 예시가 날짜를 약속함: "${y.t.slice(0, 50)}"`));
  c.note = `${list.length}쪽을 5일, 15일 뒤로 열어 봄`; return [...new Set(bad)];
});
