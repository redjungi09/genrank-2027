// 정답 계산 자체를 시험한다. 부분마다 따로 돌릴 수 있다: node oracle-test.mjs cases|edges|readme|firstline|table|shapes1|shapes2|equation|after4
import fs from 'node:fs';
import { compute } from './oracle.mjs';
import { CASES, against, book, QN, AI } from './cases.mjs';
import { FZ_BOOKS, NEAR, catches, differ, mulberry } from './random.mjs';
import { fileURLToPath } from 'node:url';
import { PLAN, README, TRIES, attempt, compare, noPlan, spoken } from './firstline.mjs';
import { makeContext } from './checks.mjs';
const part = process.argv[2];
let bad = 0;
const ok = (c, m) => { console.log(`${c ? '맞음' : '틀림'}  ${m}`); if (!c) bad++; };

if (!part || part === 'cases') for (const c of CASES) {
  const e = against(c, compute(c.input));
  ok(!e.length, `${c.id} ${c.name}${e.length ? ': ' + e.join('; ') : ''}`);
  const w = against(c, compute(c.input, c.wrong));
  ok(w.length > 0, `${c.id} 틀린 규칙 ${JSON.stringify(c.wrong)} → ${w[0] ?? '못 잡음'}`);
}
if (!part || part === 'edges') {
  // 숫자 하나만 옆으로 바꾼 틀린 규칙을 FZ의 통장들이 하나도 놓치지 않는지
  const B = FZ_BOOKS();
  for (const o of NEAR) { const n = B.filter((b) => catches(b, o)).length; ok(n > 0, `틀린 규칙 ${JSON.stringify(o)} → FZ 통장 ${B.length}개 가운데 ${n}개가 잡음`); }
}
if (!part || part === 'readme') {
  // README의 예시가 실제 형식과 어긋나지 않는지. 칸 예시를 계산하면 장부 예시가 나와야 한다.
  const md = fs.readFileSync(new URL('../README.md', import.meta.url), 'utf8'), J = [...md.matchAll(/```json\r?\n([\s\S]*?)```/g)].map((m) => JSON.parse(m[1]));
  const c = J.find((x) => x.schema === 'cells/1'), l = J.find((x) => x.schema === 'ledger/1');
  ok(c && l && JSON.stringify(compute(c)) === JSON.stringify(l), `README의 칸 예시를 계산하면 장부 예시와 같음${c && l ? ` ${differ(l, compute(c)).slice(0, 3)}` : ': 예시가 없음'}`);
}
if (!part || part === 'firstline') {
  // 기획안 3장의 첫 줄 표, README의 표, 정답 계산이 내는 문장이 같은지(결정 0010)
  const read = (u) => (fs.existsSync(u) ? fs.readFileSync(u, 'utf8') : ''), only = makeContext(fileURLToPath(new URL('../..', import.meta.url))).only, none = noPlan(only, fs.existsSync(PLAN)), p = none ? null : read(PLAN), r = read(README), o = spoken(), seen = {}, e = compare(p, r, o, seen);
  // 기획안을 안 봐도 되는 곳은 기획안이 없는 이사 전용 저장소뿐이다. 통장 화면이 있으면 기획안이 없을 때 떨어진다
  ok(noPlan(true, false) && !noPlan(false, false) && !noPlan(true, true) && !noPlan(false, true) && compare('', r, o).some((m) => m.startsWith('기획안: 첫 줄 표를 찾지 못함')), '기획안과 견주기를 빼는 것은 이사 전용이고 기획안이 없을 때뿐');
  for (const m of e) ok(false, `첫 줄 표: ${m}`);
  if (e.length) console.log('참고  첫 줄 표가 어긋나 있어 일부러 틀린 예시는 돌리지 않음');
  else {
    for (const n of [1, 2, 3, 4, 5, 6]) ok(true, `첫 줄 ${n}번: ${none ? '' : '기획안, '}README, 정답 계산이 같음(정답 계산 ${Object.entries(seen).filter(([k]) => k[0] === String(n) && k !== '2뒤').map(([k, v]) => `${{ up: '늘어 ', down: '줄어 ' }[k.slice(1)] ?? ''}${v}주`).join(', ')})`);
    const tries = none ? TRIES.filter((x) => !x.plan) : TRIES;
    if (none) console.log(`뺌    첫 줄 표를 기획안 3장과 견주기와 기획안을 틀리게 고친 예시 ${TRIES.length - tries.length}가지. 기획안(docs/기획안.md)은 공개하지 않은 앞 저장소에만 있음(verify/README.md 1-1장)`);
    for (const x of tries) { const [good, m] = attempt(x, p, r, o); ok(good, `첫 줄 표 ${x.why ? '틀린' : '맞는'} 예시 "${x.name}" → ${m.split('. 기획안 전체')[0]}`); }
  }
}
const binom = (n, p) => { const r = []; let c = 1; for (let k = 0; k <= n; k++) { r.push(c * p ** k * (1 - p) ** (n - k)); c = (c * (n - k)) / (k + 1); } return r; };
if (!part || part === 'table') {
  // 기획안의 상태표 숫자 20개. 9^5가지를 모두 넣어 더한다.
  const rows = [[.1, .6, 82, 84, 10, 6], [.3, .7, 66, 69, 15, 16], [.2, .5, 49, 48, 29, 23], [.3, .3, 17, 6, 65, 29], [.5, .5, 21, 8, 63, 28]];
  const acc = rows.map(() => ({ open: 0, 이어짐: 0, 되돌아감: 0, '알 수 없음': 0 }));
  const B = rows.map(([p, q]) => [binom(8, p), binom(8, q)]);
  const base = book('t', [0, 0, 0, 0, 0].map(() => [0, 0, 0, 0, 0, 0]));
  base.weeks.forEach((w) => { w.cells = { claude: w.cells.claude }; });
  const C = Array.from({ length: 9 }, (_, k) => Object.fromEntries(QN.map((q, j) => [q, j < k ? 1 : 0])));
  const v = [0, 0, 0, 0, 0];
  for (let n = 0; n < 59049; n++) {
    let m = n; for (let i = 0; i < 5; i++) { v[i] = m % 9; m = (m / 9) | 0; }
    if (Math.abs(v[2] - v[1]) < 3) continue;
    base.weeks.forEach((w, i) => { w.cells.claude = C[v[i]]; });
    const s = compute(base).weeks.map((w) => w.ais.claude.state);
    const end = s[3] === '더 지켜봄' ? s[4] : s[3];
    B.forEach(([a, b], r) => { const p = a[v[0]] * a[v[1]] * b[v[2]] * b[v[3]] * b[v[4]]; acc[r].open += p; acc[r][end] += p; });
  }
  rows.forEach(([p, q, ...want], r) => {
    const a = acc[r], got = [a.open, a.이어짐 / a.open, a.되돌아감 / a.open, a['알 수 없음'] / a.open].map((x) => x * 100);
    ok(got.every((g, i) => Math.abs(g - want[i]) <= 1), `${p * 100}→${q * 100}%: ${got.map((g) => g.toFixed(1)).join(' / ')}, 기획안 ${want.join(' / ')}`);
  });
}
if (!part || part.startsWith('shapes')) {
  // 감사 5차의 일곱 가지 모양 비율과 견준다. 씨앗을 고정한 모의 실험.
  let s = 20261223; const rnd = () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const N = 5000;
  const run = (means, hit, given = () => true) => {
    let a = 0, b = 0;
    const tpl = book('s', means.map(() => [0, 0, 0, 0, 0, 0]));
    for (let k = 0; k < N; k++) {
      tpl.weeks.forEach((w, i) => { const p = means[i] / 48; for (const x of AI) for (const q of QN) w.cells[x][q] = rnd() < p ? 1 : 0; });
      const T = compute(tpl).weeks.map((w) => w.total);
      if (given(T)) { b++; if (hit(T)) a++; }
    }
    return [(100 * a) / b, b];
  };
  const L = (i, l, d) => (T) => T[i].line === l && (!d || T[i].dir === d);
  // 감사 5차의 7번은 늘고 나서 3주째까지 한 번이라도 적힌 비율이다.
  const up3 = (T) => [5, 6, 7].some((i) => L(i, 2, 'up')(T));
  const want = [
    ['줄면 잡음 22→13', [22, 22, 13, 13], L(3, 2, 'down'), undefined, 64],
    ['줄면 잡음 24→14', [24, 24, 14, 14], L(3, 2, 'down'), undefined, 75],
    ['M1 안 바뀜 30%', [14.4, 14.4, 14.4, 14.4], L(3, 2), undefined, 1.2],
    ['M2 다음 주에도 줄어 있음', [22, 22, 13, 13, 13], L(4, 3), L(3, 2, 'down'), 91],
    ['M3 돌아온 주 22→13→22', [22, 22, 13, 13, 22], L(4, 4), L(3, 2, 'down'), 87],
    ['M4 돌아온 다음 주 반대 보고', [22, 22, 13, 13, 22, 22], L(5, 2, 'up'), (T) => T[3].line === 2 && T[4].line === 4, 0.3],
    // 감사 4차와 5차의 숫자는 가운데 값이 3주 이어진 모양이다. 2주로 두면 80%가 나와 다르다.
    ['M5 30,18,6 두 번째를 2주째에', [30, 30, 18, 18, 18, 6, 6], L(6, 2, 'down'), L(3, 2, 'down'), 72],
    ['M5 30,20,10', [30, 30, 20, 20, 20, 10, 10], L(6, 2, 'down'), L(3, 2, 'down'), 57],
    ['M5 28,20,12', [28, 28, 20, 20, 20, 12, 12], L(6, 2, 'down'), L(3, 2, 'down'), 31],
    ['M6 돌아온 뒤 다시 줄어듦 24→14', [24, 24, 14, 14, 24, 24, 14, 14], L(7, 2, 'down'), (T) => T[3].line === 2 && T[4].line === 4, 80],
    ['M7 22→13→32', [22, 22, 13, 13, 13, 32, 32, 32], up3, L(3, 2, 'down'), 74],
    ['M7 22→13→35', [22, 22, 13, 13, 13, 35, 35, 35], up3, L(3, 2, 'down'), 95],
  ];
  const half = { shapes1: [0, 6], shapes2: [6, 99] }[part] ?? [0, 99]; // 둘로 나눠 함께 돌리기
  for (const [n, m, h, g, w] of want.slice(...half)) {
    const [r, b] = run(m, h, g), se = 100 * Math.sqrt(Math.max(w, 1) * (100 - Math.max(w, 1)) / 1e4 / b);
    ok(Math.abs(r - w) <= 3 * se + 1.5, `${n}: ${r.toFixed(1)}%, 감사 5차와 기획안 ${w}%(허용 ±${(3 * se + 1.5).toFixed(1)})`);
  }
  // 답이 빠지는 비율에 따라 첫 줄이 1번이 되는 통장(정확한 계산)
  const less40 = (p) => { const b = binom(48, (1 - p) ** 4); return 100 * b.slice(0, 40).reduce((x, y) => x + y, 0); };
  const one = (p) => 100 * binom(48, 1 - p).slice(0, 40).reduce((x, y) => x + y, 0);
  for (const p of [.02, .03, .035, .04, .05]) console.log(`참고  답이 ${(p * 100).toFixed(1)}% 빠짐: 네 주 모두 측정된 칸이 40 미만 ${less40(p).toFixed(1)}%, 최근 한 주만 보면 40 미만 ${one(p).toFixed(2)}%`);
}
if (part === 'after4') {
  // 4번 줄이 나온 다음 주에 어떤 줄이 나오는지. --rules에는 넣지 않는다. 씨앗을 바꾸려면 뒤에 숫자를 붙인다: after4 7
  const seed = Number(process.argv[3] ?? 20261223), N = 8000;
  for (const m of [[22, 22, 13, 13, 22, 22], [24, 24, 14, 14, 24, 24], [13, 13, 22, 22, 13, 13]]) {
    const rnd = mulberry(seed), b = book('s', m.map(() => [0, 0, 0, 0, 0, 0])), n = [0, 0, 0, 0, 0, 0, 0]; let all = 0;
    for (let k = 0; k < N; k++) {
      b.weeks.forEach((w, i) => { for (const a of AI) for (const q of QN) w.cells[a][q] = rnd() < m[i] / 48 ? 1 : 0; });
      const T = compute(b).weeks.map((w) => w.total); if (T[3].line === 2 && T[4].line === 4) { all++; n[T[5].line]++; }
    }
    console.log(`참고  ${m[0]}→${m[2]}→${m[4]}번, 씨앗 ${seed}: 4번 줄이 나온 ${all}번(${N}번 가운데)의 다음 주는 ${n.map((x, l) => [l, x]).filter(([, x]) => x).map(([l, x]) => `${l}번 줄 ${((100 * x) / all).toFixed(1)}%`).join(', ')}`);
  }
}
if (!part || part === 'equation') {
  // 칸 1~3개, 두 주의 모든 상태(9+81+729=819가지). 옛 식과 새 식.
  let all = 0, old = 0, now = 0;
  for (const n of [1, 2, 3]) for (let k = 0; k < 9 ** n; k++) {
    const cells = [{}, {}]; let m = k;
    for (let j = 0; j < n; j++) { const d = m % 9; m = (m / 9) | 0; cells[0][QN[j]] = [0, 1, null][d % 3]; cells[1][QN[j]] = [0, 1, null][(d / 3) | 0]; }
    const b = book('e', [[0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0]]); b.weeks.forEach((w, i) => { w.cells = { claude: cells[i] }; });
    const [p, w] = compute(b).weeks; all++;
    if (p.balance + w.deposit - w.withdraw !== w.balance) old++;
    if (p.balance + w.deposit - w.withdraw + w.newlyMeasured - w.droppedMeasured !== w.balance) now++;
  }
  ok(all === 819 && old === 376 && now === 0, `검산식 ${all}가지: 옛 식 ${old}, 새 식 ${now}가지 어긋남(기획안 376, 0)`);
}
console.log(bad ? `틀림 ${bad}건` : '모두 맞음'); process.exit(bad ? 1 : 0);
