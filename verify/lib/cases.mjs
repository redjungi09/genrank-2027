// 손으로 정답을 적은 시험 모양. 정답(expect)은 기획안 문장을 읽고 손으로 적었고 oracle.mjs로 만들지 않았다.
// 모든 데이터는 "예시 데이터"다. 실제 브랜드나 실제 응답이 아니다.
export const AI = ['claude', 'chatgpt', 'gemini', 'perplexity', 'grok', 'copilot'];
const NAMES = { claude: 'Claude', chatgpt: 'ChatGPT', gemini: 'Gemini', perplexity: 'Perplexity', grok: 'Grok', copilot: 'Copilot' };
export const QN = ['q1', 'q2', 'q3', 'q4', 'q5', 'q6', 'q7', 'q8'];
const FIRST = Date.parse('2026-12-06');
const date = (i) => new Date(FIRST + i * 6048e5).toISOString().slice(0, 10);

// 한 AI의 한 주: 숫자 k = 앞의 질문 k개가 추천함. null = 통째로 측정 없음. 문자열 "1.0..." = 질문마다 적음(.은 측정 없음)
const cell = (x) => Object.fromEntries(QN.map((q, j) => [q, x === null ? null : typeof x === 'string' ? (x[j] === '.' ? null : +x[j]) : j < x ? 1 : 0]));

export function book(slug, weeks, { method = [], skip = [] } = {}) {
  let k = 0;
  return {
    schema: 'cells/1', example: true, note: '예시 데이터',
    bankbook: { slug, brand: `예시 브랜드 ${slug}`, category: '예시 여행 가방', categoryId: 'example-bag' },
    source: { name: 'GenRank.com', url: 'https://genrank.com/' },
    ais: AI.map((id) => ({ id, name: NAMES[id] })),
    questions: QN.map((id) => ({ id, text: `예시 질문 ${id.slice(1)}`, url: 'https://genrank.com/' })),
    weeks: weeks.map((w, i) => {
      while (skip.includes(k)) k++;
      return { week: date(k++), method: method[i] ?? '1.0', cells: Object.fromEntries(AI.map((a, j) => [a, cell(w[j])])) };
    }),
  };
}

// 합계만 정해 주면 AI 6곳에 고르게 나눈다. AI마다 한 주에 3번 이상 바뀌지 않게 골랐다.
const S = {
  13: [2, 2, 2, 2, 3, 2], 14: [3, 3, 2, 2, 2, 2], 18: [3, 3, 3, 3, 3, 3], 19: [3, 3, 3, 3, 3, 4], 20: [3, 3, 3, 3, 4, 4],
  21: [3, 3, 3, 4, 4, 4], 22: [4, 4, 4, 4, 3, 3], 23: [4, 4, 4, 4, 4, 3], 24: [4, 4, 4, 4, 4, 4], 27: [5, 5, 5, 4, 4, 4],
  28: [5, 5, 5, 5, 4, 4], 30: [5, 5, 5, 5, 5, 5], 35: [6, 6, 6, 6, 6, 5], 6: [1, 1, 1, 1, 1, 1],
};
const t = (...l) => l.map((n) => S[n]);
const LOW = [4, 4, 4, 4, null, null];       // 32칸만 측정된 주
const LOW13 = [2, 2, 2, 2, null, null];

// lines: 주마다 첫 줄 표의 번호. dir, n: 있는 주만 [주 번호(1부터), 값]. wrong: 이 모양이 잡아야 하는 틀린 규칙.
export const TOTAL_CASES = [
  { id: 'M1', name: '안 바뀜', weeks: t(24, 23, 21, 20, 21, 22), lines: [1, 1, 1, 6, 6, 6], wrong: { totalTh: 5 } },
  { id: 'M2', name: '줄어 그대로 있음', weeks: t(22, 22, 13, 13, 13, 13), lines: [1, 1, 1, 2, 3, 3], dir: [[4, 'down'], [5, 'down']], n: [[5, 3], [6, 4]], avg: [[4, 22, 13]], wrong: { memory: false } },
  { id: 'M3', name: '줄었다 돌아온 주', weeks: t(22, 22, 13, 13, 22), lines: [1, 1, 1, 2, 4], dir: [[5, 'down']], wrong: { memory: false } },
  { id: 'M4', name: '돌아온 다음 2~4주', weeks: t(22, 22, 13, 13, 22, 22, 22, 22, 22), lines: [1, 1, 1, 2, 4, 6, 6, 6, 6], wrong: { guardWeeks: 0 } },
  { id: 'M4b', name: '늘었다 돌아온 다음 2~4주', weeks: t(13, 13, 22, 22, 13, 13, 13, 13), lines: [1, 1, 1, 2, 4, 6, 6, 6], dir: [[4, 'up'], [5, 'up']], wrong: { guardWeeks: 0 } },
  { id: 'M5', name: '두 번 줄어듦', weeks: t(30, 30, 18, 18, 6, 6), lines: [1, 1, 1, 2, 3, 2], dir: [[6, 'down']], n: [[5, 3]], avg: [[4, 30, 18], [6, 18, 6]], wrong: { replaceSame: false } },
  { id: 'M6', name: '돌아온 뒤 다시 줄어듦', weeks: t(24, 24, 14, 14, 24, 24, 14, 14), lines: [1, 1, 1, 2, 4, 6, 6, 2], dir: [[8, 'down']], avg: [[8, 24, 14]], wrong: { guardWeeks: 3, guardBlocksAll: true } },
  { id: 'M7', name: '돌아오면서 평소보다 더 늚', weeks: t(22, 22, 13, 13, 35, 35), lines: [1, 1, 1, 2, 4, 2], dir: [[6, 'up']], avg: [[6, 13, 35]], wrong: { guardBlocksAll: true } },
  { id: 'M7b', name: '돌아오면서 조금 더 늚(8번을 못 넘음)', weeks: t(22, 22, 13, 13, 24, 24), lines: [1, 1, 1, 2, 4, 6], wrong: { pass: 2 } },
  // 40칸 미만인 주가 되돌아감 뒤 2주 사이에 낌
  { id: 'H2', name: '되돌아온 다음 주가 40칸 미만', weeks: [...t(22, 22, 13, 13, 22), LOW, ...t(22, 22, 22, 22)], lines: [1, 1, 1, 2, 4, 1, 1, 1, 1, 6], wrong: { minCells: 30, guardWeeks: 0 } },
  { id: 'H2b', name: '그 뒤 진짜로 늚. 측정 주 2주는 40칸 미만인 주도 셈', weeks: [...t(22, 22, 13, 13, 22), LOW, ...t(19, 19, 27, 27)], lines: [1, 1, 1, 2, 4, 1, 1, 1, 1, 2], dir: [[10, 'up']], avg: [[10, 19, 27]], wrong: { guardJudgedOnly: true } },
  { id: 'H2c', name: '줄어 있는 동안 40칸 미만인 주가 낌. 기억은 남고 n도 이어 셈', weeks: [...t(22, 22, 13, 13), LOW13, ...t(13, 13, 13, 13)], lines: [1, 1, 1, 2, 1, 1, 1, 1, 3], n: [[9, 7]], wrong: { lowClears: true } },
  // AI 한 곳이 통째로 빠진 주
  { id: 'H3', name: '추천이 적은 AI가 빠진 주. 같은 칸만 다시 세면 줄어 있음', weeks: [[7, 7, 6, 1, 1, 0], [7, 7, 6, 1, 1, 0], [4, 4, 4, 1, 0, 0], [4, 4, 4, 1, 0, 0], [5, 5, 4, 1, 0, null]], lines: [1, 1, 1, 2, 3], n: [[5, 3]], wrong: { recount: false } },
  { id: 'H3b', name: '추천이 많은 AI가 빠진 주. 8번 규칙도 같은 칸으로 다시 셈', weeks: [[7, 2, 1, 1, 1, 1], [7, 2, 1, 1, 1, 1], [8, 4, 3, 3, 2, 2], [8, 4, 3, 3, 2, 2], [7, 2, 1, 1, 1, 1], [null, 2, 1, 1, 1, 1]], lines: [1, 1, 1, 2, 4, 6], dir: [[4, 'up'], [5, 'up']], wrong: { recount8: false } },
];

// Claude 한 곳만 움직이고 나머지는 그대로. states: 주마다 Claude의 상태.
const only = (...l) => l.map((x) => [x, 4, 4, 4, 4, 4]);
export const AI_CASES = [
  { id: 'A1', name: '이어짐', weeks: only(6, 6, 1, 1), states: [null, '판정 보류', '확인 중', '이어짐'], lines: [1, 1, 1, 5], wrong: { contTh: { 8: 11, 7: 11, 6: 11 } } },
  { id: 'A2', name: '되돌아감', weeks: only(6, 6, 2, 6), states: [null, '판정 보류', '확인 중', '되돌아감'], wrong: { openDiff: 5 } },
  { id: 'A3', name: '더 지켜봄 뒤 알 수 없음', weeks: only(4, 4, 1, 2, 2), states: [null, '판정 보류', '확인 중', '더 지켜봄', '알 수 없음'], wrong: { contTh: { 8: 4, 7: 4, 6: 4 } } },
  // 판정 보류가 낌
  { id: 'H1a', name: 'AI가 한 주 통째로 빠짐. 최근 2주에 그 주가 들어가 두 주 이어 보류로 닫힘', weeks: only(6, 6, 2, null, 2), states: [null, '판정 보류', '확인 중', '판정 보류', '알 수 없음'], wrong: { hold: 'forever' } },
  { id: 'H1b', name: '한 주 보류 뒤 판정됨', weeks: only(8, 8, '..000000', '00.00000', 0), states: [null, '판정 보류', '확인 중', '판정 보류', '이어짐'], wrong: { hold: 'close' } },
  // q1~q4를 추천하던 AI. 3주째 q7, q8이 빠지고 q1만 추천. 4주째 q6이 빠져 5개만 겹침. 5주째는 q6만 빠진 네 주로 7개가 겹침
  { id: 'H1c', name: '보류한 주는 첫 번째 주로 세지 않음', weeks: only(4, 4, '100000..', '11000.00', 2, 2), states: [null, '판정 보류', '확인 중', '판정 보류', '더 지켜봄', '알 수 없음'], wrong: { hold: 'counts' } },
  { id: 'H1d', name: '질문 6개만 겹쳐도 판정함', weeks: only('111111..', '111111..', '000000..', '000000..'), states: [null, '판정 보류', '확인 중', '이어짐'], wrong: { minQ: 7 } },
  { id: 'H1e', name: '질문 5개만 겹치면 판정하지 않음', weeks: only('11111...', '11111...', '00000...', '00000...'), states: [null, '판정 보류', '판정 보류', '판정 보류'], wrong: { minQ: 5 } },
];
export const CASES = [...TOTAL_CASES, ...AI_CASES].map((c) => ({ ...c, input: book(c.id.toLowerCase(), c.weeks) }));

// 계산 결과(ledger)가 손으로 적은 정답과 다른 곳을 글로 돌려준다.
export function against(c, led) {
  const bad = [], W = led?.weeks ?? [];
  if (W.length !== c.weeks.length) return [`주의 수가 ${W.length}, 정답은 ${c.weeks.length}`];
  c.lines?.forEach((l, i) => { if (W[i].total?.line !== l) bad.push(`${i + 1}주째 첫 줄 ${W[i].total?.line}번, 정답은 ${l}번`); });
  c.states?.forEach((s, i) => { const g = W[i].ais?.claude?.state ?? null; if (g !== s) bad.push(`${i + 1}주째 Claude "${g}", 정답은 "${s}"`); });
  for (const [k, v] of c.dir ?? []) if (W[k - 1].total?.dir !== v) bad.push(`${k}주째 방향 ${W[k - 1].total?.dir}, 정답은 ${v}`);
  for (const [k, v] of c.n ?? []) if (W[k - 1].total?.n !== v) bad.push(`${k}주째 n ${W[k - 1].total?.n}, 정답은 ${v}`);
  for (const [k, p, r] of c.avg ?? []) if (W[k - 1].total?.prevAvg !== p || W[k - 1].total?.recentAvg !== r) bad.push(`${k}주째 평균 ${W[k - 1].total?.prevAvg}→${W[k - 1].total?.recentAvg}, 정답은 ${p}→${r}`);
  return bad;
}
