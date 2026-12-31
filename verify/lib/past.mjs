// 지난 기록: 이어진 세 주(a, b, c)마다 b에 전주에는 없던 추천과 이어진 추천이 c에도 남은 수를 칸 파일에서 센다.
// 세 주에 모두 측정된 칸만 센다. G1(docs/데이터/G1.md)과 같은 세는 법이다.
// 측정 방식의 앞자리가 다른 주가 섞인 통장은 세지 않는다. 세 주가 이어지지 않아도 세지 않는다.
export const lead = (w) => String(w.method).split('.')[0];
export function past(cells) {
  const weeks = [...new Set(cells.flatMap((x) => x.weeks.map((w) => w.week)))].sort(), out = [];
  for (let i = 2; i < weeks.length; i++) {
    const t = weeks.slice(i - 2, i + 1); if (Date.parse(t[2]) - Date.parse(t[0]) !== 14 * 864e5) continue;
    const r = { from: t[1], to: t[2], fresh: [0, 0], kept: [0, 0] };
    for (const x of cells) {
      const l = t.map((k) => x.weeks.find((w) => w.week === k)); if (l.some((w) => !w || lead(w) !== lead(l[0]))) continue; const [a, b, c] = l.map((w) => w.cells);
      for (const ai of Object.keys(b)) for (const q of Object.keys(b[ai])) {
        const p = a[ai]?.[q], z = c[ai]?.[q]; if (b[ai][q] !== 1 || (p !== 0 && p !== 1) || (z !== 0 && z !== 1)) continue;
        const k = p ? r.kept : r.fresh; k[0]++; k[1] += z;
      }
    }
    out.push(r);
  }
  return out;
}
// 마지막 주까지의 세 주에 셀 것이 있으면 지난 기록이 있어야 한다. 한 주가 빠졌거나 방식의 앞자리가 바뀐 뒤 세 주가 안 됐으면 없는 것이 맞다
export const recent = (cells, P = past(cells)) => { const to = cells.flatMap((x) => x.weeks.map((w) => w.week)).sort().at(-1); return P.some((r) => r.to === to && r.fresh[0] > 0); };
export const md = (w) => `${+w.slice(5, 7)}/${+w.slice(8)}`;

// 맨 위 비교: 앞 주에 AI 몇 곳이 함께 추천했는지로 나눠 일주일 뒤 빠진 수를 칸 파일에서 센다. web/agree.mjs를 부르지 않고 docs/데이터/첫화면-사실.md의 말만 보고 썼다.
// 1건 = AI 한 곳이 질문 하나에서 브랜드 하나를 추천한 것. 숨긴 통장, 두 주가 다 있지 않은 통장, 측정 방식의 앞자리가 바뀐 통장은 뺀다. 두 주 모두 측정된 칸만 센다.
export function agree(cells, hidden = () => false) {
  const to = cells.flatMap((x) => x.weeks.map((w) => w.week)).sort().at(-1), from = new Date(Date.parse(to) - 7 * 864e5).toISOString().slice(0, 10);
  const r = { from, to, one: [0, 0], four: [0, 0], brands: 0, methods: [] }, ais = new Set(), questions = new Set();
  for (const x of cells) {
    const [a, z] = [from, to].map((k) => x.weeks.find((w) => w.week === k)); if (hidden(x.bankbook.slug) || !a || !z || lead(a) !== lead(z)) continue;
    if (a.method !== z.method && !r.methods.includes(`${a.method} → ${z.method}`)) r.methods.push(`${a.method} → ${z.method}`);
    r.brands++; const yes = {};
    for (const [ai, l] of Object.entries(a.cells)) if (z.cells[ai]) for (const q of Object.keys(l)) if (q in z.cells[ai]) { ais.add(ai); questions.add(`${x.bankbook.category} ${q}`); }
    for (const [ai, l] of Object.entries(a.cells)) for (const [q, v] of Object.entries(l)) if (v === 1) (yes[q] ??= []).push(ai);
    for (const [q, who] of Object.entries(yes)) { const k = who.length === 1 ? r.one : who.length > 3 ? r.four : null; if (k) for (const ai of who) { const v = z.cells[ai]?.[q]; if (v === 0 || v === 1) { k[0]++; if (v === 0) k[1]++; } } }
  }
  return { ...r, ais: ais.size, questions: questions.size };
}
// 측정 방식의 앞자리가 바뀐 주(보이는 통장이 모두 앞 주와 앞자리가 다름)이면 { now, methods, last }, 아니면 null.
// last는 그 주보다 앞에서 견줄 수 있던 가장 가까운 두 주의 결과다. 두 무리 가운데 빈 것이 있거나 견줄 두 주가 없었으면 null. 맨 위 문장의 조건(agreeHolds)은 보지 않는다.
export function turned(cells, hidden = () => false) {
  const weeks = [...new Set(cells.flatMap((x) => x.weeks.map((w) => w.week)))].sort(), now = weeks.at(-1), l = cells.filter((x) => !hidden(x.bankbook.slug) && x.weeks.at(-1).week === now && x.weeks.length > 1).map((x) => x.weeks.slice(-2));
  if (!l.length || l.some(([a, z]) => lead(a) === lead(z))) return null;
  let last = null; for (const k of weeks.slice(1, -1).reverse()) { const r = agree(cells.map((x) => ({ ...x, weeks: x.weeks.filter((w) => w.week <= k) })), hidden); if (r.brands) { last = r.one[0] && r.four[0] ? r : null; break; } }
  return { now, methods: [...new Set(l.map(([a, z]) => `${a.method} → ${z.method}`))], last };
}
// 결정 0016: 한 곳만 한 추천이 절반 이상 빠지고, 빠진 비율이 4곳 이상이 함께한 것보다 높을 때만 그 비교를 맨 위에 둔다
export const agreeHolds = ({ one: [n, gone], four: [m, lost] }) => n > 0 && m > 0 && gone / n >= 0.5 && gone * m > lost * n;
// 그 주에 AI 한 곳만 추천한 질문의 수
export const alone = (cells) => { const n = {}; for (const l of Object.values(cells)) for (const [q, v] of Object.entries(l)) if (v === 1) n[q] = (n[q] ?? 0) + 1; return Object.values(n).filter((k) => k === 1).length; };
