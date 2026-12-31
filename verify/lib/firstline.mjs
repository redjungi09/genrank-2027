// 첫 줄 여섯 문장을 기획안 3장의 표, README 4장의 표, 정답 계산이 내는 문장에서 견준다(결정 0010).
// 어디까지 같아야 하는지는 verify/검사준비.md 10장에 있다.
import { compute } from './oracle.mjs';
import { CASES, book } from './cases.mjs';
import { FZ_BOOKS } from './random.mjs';

export const PLAN = new URL('../../docs/기획안.md', import.meta.url), README = new URL('../README.md', import.meta.url);
const HEAD = { 기획안: '| 순서 | 경우 | 첫 줄 |', README: '| `line` | 문장 |' };
const WANT = { 1: 1, 2: 2, 3: 1, 4: 1, 5: 1, 6: 1 }; // 줄마다 있어야 하는 문장 수. 2번은 뒤에 붙는 문장까지 둘

// 예시라서 달라도 되는 것만 지운다: "평균 22번"의 숫자, "3주째"의 숫자, AI 이름, 방향.
// "앞 2주", "최근 2주"의 2는 규칙이라 지우지 않는다. 한 문장에 줄어와 늘어가 섞이면 방향도 지우지 않아 어긋난다.
const NAMES = book('x', []).ais.map((a) => a.name).join('|');
export function norm(s) {
  const t = s.replace(/\s+/g, ' ').trim().replace(/평균 \d+(\.\d+)?번/g, '평균 N번').replace(/^\d+주째/, 'N주째').replace(new RegExp(`(${NAMES}) 한 곳은`, 'g'), '○○ 한 곳은');
  return /줄[었어]/.test(t) ? t : t.replace(/늘(?=[었어])/g, '줄');
}
// 다른 낱말만 뽑아 보여 준다.
function gap(a, b) {
  const x = a.split(' '), y = b.split(' '); let i = 0, j = 0;
  while (i < x.length && i < y.length && x[i] === y[i]) i++;
  while (j < x.length - i && j < y.length - i && x.at(-1 - j) === y.at(-1 - j)) j++;
  return [x, y].map((l) => `"${l.slice(i, l.length - j).join(' ') || '(없음)'}"`);
}

// 표를 읽어 { 줄 번호: [문장, ...] }로 돌려준다. 표가 없거나 여섯 줄이 아니면 까닭을 bad에 적는다.
export function table(who, text, bad) {
  let l = text.split(/\r?\n/).map((x) => x.trim());
  if (who === '기획안') { const s = l.findIndex((x) => x.startsWith('## 3. ')), e = l.findIndex((x, i) => i > s && x.startsWith('## ')); l = s < 0 ? [] : l.slice(s, e < 0 ? undefined : e); }
  const at = l.flatMap((x, i) => (x === HEAD[who] ? [i] : []));
  if (at.length !== 1) { bad.push(`${who}: 첫 줄 표를 찾지 못함. "${HEAD[who]}"로 시작하는 표가 ${at.length}개, 1개여야 함`); return null; }
  const rows = []; for (let i = at[0] + 2; l[i]?.startsWith('|'); i++) rows.push(l[i].split('|').slice(1, -1).map((x) => x.trim()));
  const no = rows.map((r) => r[0]).join(',');
  if (no !== '1,2,3,4,5,6') { bad.push(`${who}: 첫 줄 표가 1~6번 여섯 줄이 아님. 읽은 번호 ${no || '없음'}`); return null; }
  const out = {};
  for (const r of rows) {
    const c = r.at(-1), s = who === '기획안' ? [...c.matchAll(/"([^"]+)"/g)].map((m) => m[1]) : c.replaceAll(' / ', ' ').split(/\s*\([^)]*\)\s*/).filter(Boolean);
    if (s.length !== WANT[r[0]]) { bad.push(`${who} ${r[0]}번 줄: 문장이 ${s.length}개, ${WANT[r[0]]}개여야 함`); continue; }
    out[r[0]] = s;
  }
  return out;
}

// 정답 계산이 손으로 적은 모양과 무작위 통장에서 내는 합계를 모두 모은다.
export const spoken = () => [...CASES.map((c) => c.input), ...FZ_BOOKS()].flatMap((b) => compute(b).weeks.map((w) => w.total));
// 표에 있는 부분만 고른다. 3번과 4번 뒤에 붙는 AI 문장, 5번에 AI가 여럿이거나 "돌아와"인 문장은 표에 없다.
const basic = (t) => (t.line === 2 ? t.parts : t.line !== 5 ? [t.parts[0]] : t.parts.length === 3 && !t.parts[1].includes('돌아와') ? [t.parts.join(' ')] : null);

// 어긋난 곳을 글로 돌려준다. 빈 배열이면 같음. seen에는 줄마다 견준 주의 수를 적는다.
// planText가 null이면 기획안이 없는 이사 전용 저장소다(noPlan). 그때는 README의 표를 바탕으로 정답 계산과 견준다
export const noPlan = (only, exists) => only && !exists;
export function compare(planText, readmeText, totals, seen = {}) {
  const bad = [], R = table('README', readmeText, bad), P = planText === null ? R : table('기획안', planText, bad), base = planText === null ? 'README' : '기획안', said = new Set();
  const same = (n, who, i, b) => {
    const a = P?.[n]?.[i], x = a && norm(a), y = norm(b); if (!a || x === y) return;
    const [p, q] = gap(x, y), m = `${n}번 줄이 다름. ${base} ${p} ↔ ${who} ${q}. ${base} 전체 "${a}", ${who} 전체 "${b}"`, k = `${n}${who}${i}${y}`;
    if (!said.has(k)) { said.add(k); bad.push(m); }
  };
  for (const n of Object.keys(WANT)) R?.[n]?.forEach((s, i) => same(n, 'README', i, s));
  for (const t of totals) {
    const l = basic(t); if (!l) continue;
    const s = l.join(' '), dir = /늘[었어]/.test(s) ? 'up' : /줄[었어]/.test(s) ? 'down' : '', k = `${t.line}${dir}`; seen[k] = (seen[k] ?? 0) + 1; if (l.length > 1) seen['2뒤'] = (seen['2뒤'] ?? 0) + 1;
    l.forEach((x, i) => same(t.line, '정답 계산', i, x));
    // 예시로 보고 지운 숫자와 방향이 정답 계산 안에서는 제 값과 맞는지
    const nums = [...s.matchAll(/평균 ([\d.]+)번|^(\d+)주째/g)].map((m) => +(m[1] ?? m[2])), want = t.line === 2 ? [t.prevAvg, t.recentAvg] : t.line === 3 ? [t.n] : [];
    if (`${nums}` !== `${want}` || ([2, 3, 4].includes(t.line) && dir !== t.dir)) bad.push(`${t.line}번 줄: 정답 계산의 문장과 값이 다름. "${s}", 방향 ${t.dir}, 숫자 ${want}`);
  }
  for (const k of ['1', '2down', '2up', '2뒤', '3down', '3up', '4down', '4up', '5down', '5up', '6']) if (!seen[k]) bad.push(`정답 계산에서 ${k} 문장이 한 번도 안 나와 견주지 못함`);
  return bad;
}

// ---------- 검사의 검사 ----------
// 진짜 파일은 그대로 두고 메모리에서만 바꾼다. why: 꼭 나와야 하는 글. 빈 글이면 같다고 나와야 한다.
// Windows에서 받은 사본은 줄 끝이 CRLF다. 줄 끝은 떼고 바꾼 뒤 그대로 되돌린다.
const row = (who, n, f) => (t) => { const nl = t.includes('\r\n') ? '\r\n' : '\n', l = t.split(/\r?\n/), h = l.findIndex((x) => x.trim() === HEAD[who]), i = l.findIndex((x, k) => k > h && x.startsWith(`| ${n} |`)); const v = f(l[i]); if (v === null) l.splice(i, 1); else l[i] = v; return l.join(nl); };
const word = (l) => l.replace(/ [가-힣]+("? \|)$/, ' 바꾼말$1');
const all = (...f) => (t) => f.reduce((x, g) => g(x), t);
export const TRIES = [
  { name: '기획안 4번 줄만 바뀜', why: '4번 줄이 다름. 기획안 "바꾼말" ↔ 정답 계산', plan: row('기획안', 4, word) },
  { name: '기획안 6번 줄만 바뀜', why: '6번 줄이 다름. 기획안 "바꾼말" ↔ 정답 계산', plan: row('기획안', 6, word) },
  { name: 'README 4번 줄만 바뀜', why: '↔ README "바꾼말"', alone: 'README "바꾼말" ↔ 정답 계산', readme: row('README', 4, word) },
  { name: '정답 계산의 줄어든 경우만 바뀜', why: '↔ 정답 계산 "바꾼말"', oracle: (s) => s.replace(/^(줄었던 .*) \S+$/, '$1 바꾼말') },
  { name: '정답 계산의 늘어난 경우만 바뀜', why: '↔ 정답 계산 "바꾼말"', oracle: (s) => s.replace(/^(늘었던 .*) \S+$/, '$1 바꾼말') },
  { name: '기획안에 표가 없음', why: '기획안: 첫 줄 표를 찾지 못함', plan: (t) => t.replace(HEAD.기획안, '') },
  { name: 'README에 표가 없음', why: 'README: 첫 줄 표를 찾지 못함', readme: (t) => t.replace(HEAD.README, '') },
  { name: '기획안 표가 다섯 줄', why: '기획안: 첫 줄 표가 1~6번 여섯 줄이 아님. 읽은 번호 1,2,3,4,6', plan: row('기획안', 5, () => null) },
  { name: '기획안 2번 줄의 뒤 문장이 없어짐', why: '기획안 2번 줄: 문장이 1개, 2개여야 함', plan: row('기획안', 2, (l) => l.replace(/ "AI 한 곳씩은[^"]*"/, '')) },
  { name: '규칙의 숫자는 예시로 보지 않음(앞 2주 → 앞 3주)', why: '2번 줄이 다름. 기획안 "3주" ↔ 정답 계산 "2주"', plan: row('기획안', 2, (l) => l.replace('앞 2주', '앞 3주')) },
  { name: '한 문장에 줄어와 늘어가 섞임', why: '4번 줄이 다름', plan: row('기획안', 4, (l) => l.replace('줄었던', '늘었던')) },
  { name: '정답 계산의 숫자가 제 값과 다름', why: '3번 줄: 정답 계산의 문장과 값이 다름', oracle: (s) => s.replace(/^\d+주째/, '99주째') },
  { name: '예시 숫자, AI 이름, 방향, 줄바꿈 방식만 다름', why: '', plan: all(row('기획안', 2, (l) => l.replace('22번', '30.5번').replace('13번', '18번')), row('기획안', 3, (l) => l.replace('"3주째', '"12주째')), row('기획안', 4, (l) => l.replaceAll('줄었', '늘었')), row('기획안', 5, (l) => l.replace('Claude', 'Gemini')), (t) => (t.includes('\r\n') ? t.replaceAll('\r\n', '\n') : t.replaceAll('\n', '\r\n'))) },
];
// 저장소를 어떤 줄바꿈으로 받았든 LF와 CRLF 둘 다에서 돌린다.
export function attempt(x, planText, readmeText, totals) {
  const as = (t, nl) => t && t.replace(/\r?\n/g, nl), [a, b] = ['\n', '\r\n'].map((nl) => once(x, as(planText, nl), as(readmeText, nl), totals));
  return !a[0] ? [false, `LF에서 ${a[1]}`] : !b[0] ? [false, `CRLF에서 ${b[1]}`] : a;
}
function once(x, planText, readmeText, totals) {
  const p = x.plan ? x.plan(planText) : planText, r = x.readme ? x.readme(readmeText) : readmeText, o = x.oracle ? totals.map((t) => ({ ...t, parts: t.parts.map(x.oracle) })) : totals;
  if (p === planText && r === readmeText && JSON.stringify(o) === JSON.stringify(totals)) return [false, '틀린 예시를 못 만듦'];
  const bad = compare(p, r, o), why = p === null ? x.alone ?? x.why : x.why, hit = bad.find((m) => m.includes(why));
  return why ? [!!hit, hit ?? `노린 까닭 "${why}"이(가) 안 나옴: ${bad[0] ?? '같다고 나옴'}`] : [!bad.length, bad[0] ?? '같음'];
}
