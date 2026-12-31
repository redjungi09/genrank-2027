// FZ 검사에 쓰는 무작위 통장과, 그 통장들이 잡아야 하는 "숫자 하나만 옆으로 바꾼" 틀린 규칙들.
// 무작위로만 고르면 기준에 딱 걸리는 값(예: 두 주 합 차이가 정확히 16)이 안 나와 17로 바꿔도 못 잡았다.
// 그래서 틀린 규칙마다 답이 달라지는 통장의 씨앗을 찾아 SEEDS에 적었다. --rules의 edges가 하나도 빠지지 않는지 본다.
import { compute } from './oracle.mjs';
import { book, AI, QN } from './cases.mjs';

export const mulberry = (s) => () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// 씨앗 하나가 12주짜리 통장 하나. 씨앗마다 빠지는 비율, 빠진 주, 방식이 바뀐 주가 다르다.
export function randomBook(seed) {
  const rnd = mulberry(seed * 7919), miss = [0, 0.01, 0.03, 0.05][seed % 4], gone = [0, 0.01, 0.04][seed % 3];
  const all = seed % 2 === 0; // 짝수 씨앗은 AI 6곳이 함께 움직여 합계가 자주 바뀐다
  const draw = () => { const c = 0.1 + rnd() * 0.8; return AI.map(() => (all ? c : 0.1 + rnd() * 0.8)); };
  let p = draw();
  const weeks = Array.from({ length: 12 }, () => { if (rnd() < 0.3) p = draw(); return p.map((q) => (rnd() < gone ? null : QN.map(() => (rnd() < miss ? '.' : rnd() < q ? 1 : 0)).join(''))); });
  return book(`fz${seed}`, weeks, { skip: seed % 5 ? [] : [6], method: seed % 7 ? [] : weeks.map((_, i) => (i < 5 ? '1.0' : i < 7 ? '1.1' : '2.0')) });
}

const FLOW = ['asked', 'balance', 'unmeasured', 'deposit', 'withdraw', 'newlyMeasured', 'droppedMeasured'], TOTAL = ['line', 'dir', 'n', 'prevAvg', 'recentAvg'];
// 장부 두 개가 다른 곳. FZ 검사와 edges가 같은 눈으로 본다.
export function differ(got, want) {
  const bad = [], cmp = (at, g, w, keys) => { for (const k of keys) if ((g?.[k] ?? null) !== (w[k] ?? null)) bad.push(`${at}${k} ${g?.[k] ?? null}, 정답 ${w[k] ?? null}`); };
  if (got?.weeks?.length !== want.weeks.length) return [`주의 수 ${got?.weeks?.length}, 정답 ${want.weeks.length}`];
  want.weeks.forEach((w, i) => { const g = got.weeks[i], at = `${w.week}: `; cmp(at, g, w, FLOW); cmp(at + '합계 ', g.total, w.total, TOTAL); for (const p of w.total.parts) if (!g.total?.text?.includes(p)) bad.push(`${at}문장에 "${p}" 없음`); for (const [a, x] of Object.entries(w.ais)) cmp(`${at}${a} `, g.ais?.[a], x, ['asked', 'recommended', 'state', ...(x.state === '이어짐' ? ['dir'] : [])]); });
  return bad;
}

const th = (o) => ({ contTh: { 8: 7, 7: 7, 6: 6, ...o } });
export const NEAR = [
  { openDiff: 2 }, { openDiff: 4 }, { minQ: 5 }, { minQ: 7 }, th({ 8: 6 }), th({ 8: 8 }), th({ 7: 6 }), th({ 7: 8 }), th({ 6: 5 }), th({ 6: 7 }),
  { totalTh: 15 }, { totalTh: 17 }, { pass: 7 }, { pass: 9 }, { minCells: 39 }, { minCells: 41 }, { round: 'round' }, { round: 'floor' },
  { guardWeeks: 0 }, { guardWeeks: 1 }, { guardWeeks: 3 }, { guardBlocksAll: true }, { guardJudgedOnly: true }, { memory: false }, { replaceSame: false },
  { recount: false }, { recount8: false }, { lowClears: true }, { calendarN: false }, { hold: 'close' }, { hold: 'forever' }, { hold: 'counts' },
];
export const catches = (b, over) => differ(compute(b, over), compute(b)).length > 0;
// 앞의 17개는 고르지 않은 것, 뒤의 7개는 NEAR를 모두 잡으려고 찾은 것.
export const SEEDS = [...Array.from({ length: 17 }, (_, i) => i + 1), 60, 79, 123, 649, 1084, 1494, 1843];
export const FZ_BOOKS = () => SEEDS.map(randomBook);
