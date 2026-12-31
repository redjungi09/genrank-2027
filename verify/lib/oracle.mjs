// 정답 계산. 기획안 v5.2의 3장 문장만 보고 옮겼다. 제작 봇의 계산 코드를 가져다 쓰지 않는다.
// 문장에 없어 감사관이 고른 해석은 [해석]으로 적고 verify/검사준비.md 5장에 모았다.

// 검사의 검사에서 규칙을 일부러 틀리게 바꿀 때만 두 번째 인자로 덮어쓴다.
export const RULES = {
  openDiff: 3, minQ: 6, contTh: { 8: 7, 7: 7, 6: 6 },
  totalTh: 16, pass: 8, minCells: 40,
  memory: true,            // 넘은 합계를 기억
  replaceSame: true,       // 같은 방향 8번 규칙으로 새 변화
  guardWeeks: 2,           // 되돌아감 뒤 반대 방향 규칙을 쓰는 측정 주
  guardBlocksAll: false,   // 틀린 예: 되돌아온 뒤 새 변화를 모두 막음
  guardJudgedOnly: false,  // 틀린 예: 판정한 주만 2주로 셈
  recount: true,           // 되돌아감을 같은 칸으로 다시 세어 견줌
  recount8: true,          // 8번 규칙도 같은 칸으로 다시 셈
  lowClears: false,        // 틀린 예: 40칸 미만인 주에 기억을 지움
  hold: 'wait',            // 틀린 예: 'close' | 'forever' | 'counts'
  round: 'ceil',           // 틀린 예: 40~47칸에서 기준을 올리지 않고 'round' | 'floor'
  calendarN: true,         // 틀린 예: n주째에서 빠진 주를 세지 않음
};

const V = (w, a, q) => { const v = w.cells?.[a]?.[q]; return v === 0 || v === 1 ? v : null; };
const major = (m) => String(m).split('.')[0];
const weeksBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 6048e5);
const sum = (l) => l.reduce((x, y) => x + y, 0);
const union = (...l) => [...new Set(l.flat())];
const AIS = (w) => Object.keys(w.cells);
const QS = (w) => union(...AIS(w).map((a) => Object.keys(w.cells[a])));
const fmt = (n) => String(Number(n.toFixed(1)));

export function compute(input, over = {}) {
  const R = { ...RULES, ...over };
  const names = Object.fromEntries(input.ais.map((a) => [a.id, a.name]));
  const out = [];
  let seg = [], segNo = 0;
  let aiState, tot;
  input.weeks.forEach((w, k) => {
    const last = input.weeks[k - 1];
    const cut = !last || major(last.method) !== major(w.method);
    if (cut) { seg = []; segNo++; aiState = {}; tot = { mem: null, guard: null }; }
    seg.push(w);
    const i = seg.length - 1, prev = seg[i - 1];
    const row = {
      week: w.week, segment: segNo, opening: i === 0,
      comparedTo: prev ? prev.week : null, gapWeeks: prev ? weeksBetween(prev.week, w.week) : null,
      marks: marks(last, w, cut), ais: {},
    };
    const flows = {};
    for (const a of union(AIS(w), prev ? AIS(prev) : [])) flows[a] = flow(prev, w, a);
    for (const a of AIS(w)) row.ais[a] = { ...flows[a], ...judgeAI(R, seg, i, a, aiState) };
    const add = (f) => sum(Object.values(flows).map((x) => x[f] ?? 0));
    row.asked = add('asked'); row.balance = add('recommended'); row.unmeasured = add('unmeasured');
    for (const f of ['deposit', 'withdraw', 'newlyMeasured', 'droppedMeasured']) row[f] = i === 0 ? null : add(f);
    const recent3 = out.slice(-2).filter((r) => r.segment === segNo).concat(row);
    row.total = judgeTotal(R, seg, i, tot, row, recent3, names);
    out.push(row);
  });
  return { schema: 'ledger/1', slug: input.bankbook.slug, weeks: out };
}

function marks(last, w, cut) {
  if (!last) return [];
  const m = [];
  const cmp = (x, y, kind) => {
    for (const v of y) if (!x.includes(v)) m.push(`${kind}_added:${v}`);
    for (const v of x) if (!y.includes(v)) m.push(`${kind}_removed:${v}`);
  };
  cmp(AIS(last), AIS(w), 'ai'); cmp(QS(last), QS(w), 'question');
  if (last.method !== w.method) m.push(`method_changed:${last.method}>${w.method}`);
  if (!cut && weeksBetween(last.week, w.week) > 1) m.push(`gap:${weeksBetween(last.week, w.week)}`);
  return m.sort();
}

function flow(prev, w, a) {
  const f = { asked: 0, recommended: 0, unmeasured: 0, deposit: 0, withdraw: 0, newlyMeasured: 0, droppedMeasured: 0 };
  const now = Object.keys(w.cells[a] ?? {}), before = Object.keys(prev?.cells[a] ?? {});
  for (const q of now) { const v = V(w, a, q); if (v === null) f.unmeasured++; else { f.asked++; f.recommended += v; } }
  if (!prev) { f.deposit = f.withdraw = f.newlyMeasured = f.droppedMeasured = null; return f; }
  for (const q of union(now, before)) {
    const x = V(prev, a, q), y = V(w, a, q);
    if (x === 0 && y === 1) f.deposit++;
    if (x === 1 && y === 0) f.withdraw++;
    if (x === null && y === 1) f.newlyMeasured++;
    if (x === 1 && y === null) f.droppedMeasured++;
  }
  return f;
}

function judgeAI(R, seg, i, a, all) {
  if (i === 0) return { state: null, dir: null };
  const st = (all[a] ??= { open: null });
  const common = (idx) => union(...idx.map((k) => Object.keys(seg[k].cells[a] ?? {}))).filter((q) => idx.every((k) => V(seg[k], a, q) !== null));
  const cnt = (k, Q) => sum(Q.map((q) => V(seg[k], a, q)));
  const o = st.open;
  if (!o) {
    // [해석 1] 두 번째 측정 주는 앞 2주가 없으니 표의 1번(판정 보류)으로 본다.
    const Q = i < 2 ? [] : common([i - 2, i - 1, i]);
    if (Q.length < R.minQ) return { state: '판정 보류', dir: null };
    const d = cnt(i, Q) - cnt(i - 1, Q);
    const dir = d > 0 ? 'up' : d < 0 ? 'down' : null;
    if (Math.abs(d) >= R.openDiff) { st.open = { t: i, holds: 0, judged: 0, dir }; return { state: '확인 중', dir }; }
    return { state: d ? '작은 변화' : '그대로', dir };
  }
  const t = o.t, Q = common([t - 2, t - 1, i - 1, i]);
  if (Q.length < R.minQ) {
    o.holds++;
    if (R.hold === 'counts') o.judged++;
    if (R.hold === 'close' || (R.hold !== 'forever' && o.holds >= 2)) { st.open = null; return { state: '알 수 없음', dir: o.dir }; }
    return { state: '판정 보류', dir: o.dir };
  }
  // [해석 2] 보류한 주는 표 4번과 5번의 "첫 번째 주", "두 번째 주"로 세지 않는다.
  o.holds = 0; o.judged++;
  // [해석 3] 바뀐 주(t)가 비교할 네 주에 없을 때, 되돌아감은 t에도 측정된 질문으로만 견준다.
  const D = Q.filter((q) => V(seg[t], a, q) !== null);
  const v = cnt(i, D), b = cnt(t - 1, D), c = cnt(t, D);
  if (Math.abs(v - b) < Math.abs(v - c)) { st.open = null; return { state: '되돌아감', dir: o.dir }; }
  const pre = [cnt(t - 2, Q), cnt(t - 1, Q)], rec = [cnt(i - 1, Q), cnt(i, Q)];
  const apart = Math.min(...rec) > Math.max(...pre) || Math.max(...rec) < Math.min(...pre);
  const d = sum(rec) - sum(pre);
  if (apart && Math.abs(d) >= R.contTh[Math.min(8, Q.length)]) { st.open = null; return { state: '이어짐', dir: d > 0 ? 'up' : 'down' }; }
  if (o.judged < 2) return { state: '더 지켜봄', dir: o.dir };
  st.open = null; return { state: '알 수 없음', dir: o.dir };
}

function judgeTotal(R, seg, i, S, row, recent3, names) {
  const cells = (k) => AIS(seg[k]).flatMap((a) => Object.keys(seg[k].cells[a]).filter((q) => V(seg[k], a, q) !== null).map((q) => `${a}|${q}`));
  const T = (k, C) => sum(C.map((c) => { const [a, q] = c.split('|'); return V(seg[k], a, q); }));
  const avg = (ks, C) => sum(ks.map((k) => T(k, C))) / ks.length;
  const scale = (n, m) => (R.round === 'ceil' ? Math.ceil((n * m) / 48 - 1e-9) : Math[R.round]((n * m) / 48));
  const and = (x, y) => { const s = new Set(y); return x.filter((c) => s.has(c)); };
  const cont = Object.entries(row.ais).filter(([, x]) => x.state === '이어짐').map(([a, x]) => ({ ai: names[a] ?? a, dir: x.dir }));
  const J = { down: '줄어', up: '늘어' }, P = { down: '줄었', up: '늘었' };
  const say = (line, dir, parts, more = {}) => ({ line, dir, n: null, prevAvg: null, recentAvg: null, commonCells: C.length, parts, text: parts.join(' '), ...more });
  const named = () => cont.map((c) => `이번 주에 ${c.ai} 한 곳은 ${J[c.dir]} 이어집니다`);

  const C = i < 3 ? [] : [i - 2, i - 1, i].reduce((x, k) => and(x, cells(k)), cells(i - 3));
  if (S.guard && !R.guardJudgedOnly) S.guard.left--;
  const guardOn = S.guard && S.guard.left >= 0;
  if (i < 3 || C.length < R.minCells) {
    if (R.lowClears) { S.mem = null; S.guard = null; }
    return say(1, null, ['측정이 모자라 합계는 아직 판정하지 않습니다. 기다리세요']);
  }
  if (S.guard && R.guardJudgedOnly) S.guard.left--;
  const guard = (R.guardJudgedOnly ? S.guard && S.guard.left >= 0 : guardOn) ? S.guard : null;

  const x = [T(i - 3, C), T(i - 2, C)], y = [T(i - 1, C), T(i, C)];
  const d = sum(y) - sum(x);
  const apart = Math.max(...y) < Math.min(...x) || Math.min(...y) > Math.max(...x);
  const cross = apart && Math.abs(d) >= scale(R.totalTh, C.length) ? (d > 0 ? 'up' : 'down') : null;
  // 8번 규칙. [해석 4] 지금 네 주와 기억한 네 주에 모두 측정된 칸으로 두 평균을 함께 다시 센다.
  const passes = (m, ks) => {
    const D = R.recount8 ? and(C, m.C) : C;
    const now = avg([i - 1, i], D), then = avg(ks, R.recount8 ? D : m.C);
    return (cross === 'up' ? 1 : -1) * (now - then) >= scale(R.pass, D.length);
  };
  let fresh = false;
  const m = S.mem;
  if (cross && m) fresh = cross === m.dir ? R.replaceSame && passes(m, [m.i - 1, m.i]) : passes(m, [m.i - 3, m.i - 2]);
  else if (cross && guard) fresh = R.guardBlocksAll ? false : cross === guard.mem.dir || passes(guard.mem, [guard.mem.i - 3, guard.mem.i - 2]);
  else if (cross) fresh = true;

  if (fresh) {
    S.mem = R.memory ? { dir: cross, i, C, first: seg[i - 1].week } : null; S.guard = null;
    const [p, q] = [sum(x) / 2, sum(y) / 2];
    const parts = [`앞 2주 평균 ${fmt(p)}번에서 최근 2주 평균 ${fmt(q)}번으로 ${P[cross]}습니다. 오늘 보고할 만합니다.`];
    const same = recent3.some((r) => Object.values(r.ais).some((s) => s.state === '이어짐' && s.dir === cross));
    if (!same) parts.push('AI 한 곳씩은 아직 뚜렷하지 않습니다');
    return say(2, cross, parts, { n: 2, prevAvg: p, recentAvg: q });
  }
  if (m) {
    // [해석 5] 이번 주와 기억한 네 주에 모두 측정된 칸으로 양쪽을 함께 센다.
    const D = and(cells(i), m.C), pre = [m.i - 3, m.i - 2], rec = [m.i - 1, m.i];
    const v = R.recount ? T(i, D) : (T(i, cells(i)) * m.C.length) / cells(i).length;
    const base = R.recount ? D : m.C;
    if (Math.abs(v - avg(pre, base)) < Math.abs(v - avg(rec, base))) {
      S.mem = null; S.guard = { mem: m, left: R.guardWeeks };
      return say(4, m.dir, [`${P[m.dir]}던 합계가 이번 주에는 되돌아갔습니다. ${P[m.dir]}다고 보고했다면 다음 주에도 그런지 확인한 뒤 알리세요`, ...named()]);
    }
    // [해석 6] n은 달력의 주로 센다.
    const n = R.calendarN ? weeksBetween(m.first, seg[i].week) + 1 : i - m.i + 2;
    return say(3, m.dir, [`${n}주째 ${J[m.dir]} 있습니다. 더 ${P[m.dir]}는지는 아직 뚜렷하지 않습니다. 이미 보고했다면 다시 하지 않아도 됩니다`, ...named()], { n });
  }
  if (cont.length) {
    // [해석 7] 이어짐이 여러 곳이면 문장을 AI마다 하나씩 쓴다.
    const each = cont.map((c) => guard && c.dir !== guard.mem.dir ? `${c.ai} 한 곳도 돌아와 이어집니다.` : `${c.ai} 한 곳은 ${J[c.dir]} 이어집니다.`);
    return say(5, null, ['합계는 아직 뚜렷하지 않습니다.', ...each, '보고는 기다리고 이 AI를 지켜보세요']);
  }
  return say(6, null, ['이번 주에 새로 뚜렷해진 변화는 없습니다. 다음 측정 주에 다시 보세요']);
}
