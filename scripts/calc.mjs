// 계산기: 칸 파일(cells/1)에서 장부(ledger/1)를 만든다. 규칙은 docs/기획안.md 3장, 정해지지 않은 곳은 verify/검사준비.md 5장.
//   node scripts/calc.mjs                  data/cells 전부 -> data/ledger (data/runs.json에서 completed인 주만)
//   node scripts/calc.mjs <칸파일> <장부>    한 파일만
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const MIN_QUESTIONS = 6; // AI별 판정에 필요한, 비교할 주에 모두 측정된 질문 수
const OPEN_DIFF = 3; // 지난주보다 이만큼 달라지면 "확인 중"
const CONT = { 6: 6, 7: 7, 8: 7 }; // "이어짐"의 두 주 합 차이
const MIN_CELLS = 40; // 합계를 판정하는 최소 칸
const totalNeed = (cells) => Math.min(16, Math.ceil(cells / 3)); // 48칸이면 16
const newNeed = (cells) => Math.min(8, Math.ceil(cells / 6)); // 48칸이면 8
const GUARD = 2; // 되돌아감 뒤 반대 방향에 8번 규칙을 더 거는 측정 주 수

const WAIT = '측정이 모자라 합계는 아직 판정하지 않습니다. 기다리세요';
const QUIET = '이번 주에 새로 뚜렷해진 변화는 없습니다. 다음 측정 주에 다시 보세요';
const WORD = { down: { now: '줄어', past: '줄었', adj: '줄었던' }, up: { now: '늘어', past: '늘었', adj: '늘었던' } };

const sum = (list) => list.reduce((a, b) => a + b, 0);
const weeksBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / (7 * 86400000));
const major = (method) => String(method).split('.')[0];

// 주 하나에서 측정된 칸만: "AI\t질문" -> 0 | 1
const measuredOf = (week) => new Map(Object.entries(week.cells).flatMap(([ai, qs]) =>
  Object.entries(qs).filter(([, v]) => v === 0 || v === 1).map(([q, v]) => [`${ai}\t${q}`, v])));
const allKeys = (week) => Object.entries(week.cells).flatMap(([ai, qs]) => Object.keys(qs).map((q) => `${ai}\t${q}`));
const common = (maps) => [...maps[0].keys()].filter((k) => maps.every((m) => m.has(k)));
const count = (map, keys) => sum(keys.map((k) => map.get(k)));

function flow(prev, cur, keys) {
  const out = { deposit: 0, withdraw: 0, newlyMeasured: 0, droppedMeasured: 0 };
  for (const k of keys) {
    const a = prev.get(k), b = cur.get(k);
    if (a === undefined) out.newlyMeasured += b ?? 0;
    else if (b === undefined) out.droppedMeasured += a;
    else if (a === 0 && b === 1) out.deposit++;
    else if (a === 1 && b === 0) out.withdraw++;
  }
  return out;
}
const NO_FLOW = { deposit: null, withdraw: null, newlyMeasured: null, droppedMeasured: null };

// AI 한 곳의 이번 주 상태. seg = 같은 통장 줄의 측정된 칸(주마다), k = 이번 주, track.open = 열린 변화
function aiState(seg, k, ai, track) {
  const of = (i, q) => seg[i].get(`${ai}\t${q}`);
  const both = (indices) => [...seg[k].keys()].filter((key) => key.startsWith(`${ai}\t`)).map((key) => key.slice(ai.length + 1))
    .filter((q) => indices.every((i) => of(i, q) !== undefined));
  const at = (i, qs) => sum(qs.map((q) => of(i, q)));
  const open = track.open;

  if (!open) {
    if (k < 2) return { state: '판정 보류', dir: null };
    const qs = both([k - 2, k - 1]);
    if (qs.length < MIN_QUESTIONS) return { state: '판정 보류', dir: null };
    const diff = at(k, qs) - at(k - 1, qs);
    if (Math.abs(diff) >= OPEN_DIFF) {
      track.open = { c: k, judged: 0, held: 0 };
      return { state: '확인 중', dir: null };
    }
    return { state: diff ? '작은 변화' : '그대로', dir: null };
  }

  const before = [open.c - 2, open.c - 1], recent = [k - 1, k];
  const qs = both([...before, k - 1]);
  const close = (state, dir = null) => { track.open = null; return { state, dir }; };
  if (qs.length < MIN_QUESTIONS) return ++open.held >= 2 ? close('알 수 없음') : { state: '판정 보류', dir: null };
  open.held = 0;

  const withChange = qs.filter((q) => of(open.c, q) !== undefined);
  const now = at(k, withChange);
  if (Math.abs(now - at(open.c - 1, withChange)) < Math.abs(now - at(open.c, withChange))) return close('되돌아감');

  const old = before.map((i) => at(i, qs)), fresh = recent.map((i) => at(i, qs));
  const up = Math.min(...fresh) > Math.max(...old), down = Math.max(...fresh) < Math.min(...old);
  if ((up || down) && Math.abs(sum(fresh) - sum(old)) >= CONT[Math.min(qs.length, 8)]) return close('이어짐', up ? 'up' : 'down');

  return ++open.judged === 1 ? { state: '더 지켜봄', dir: null } : close('알 수 없음');
}

const blank = (line, commonCells, parts) => ({ line, dir: null, n: null, prevAvg: null, recentAvg: null, commonCells, parts, text: parts.join(' ') });

// 브랜드 합계와 첫 줄. memo.kept = 기억한 합계, memo.guard = 되돌아감 뒤의 2주, memo.cont = 최근 AI별 이어짐
function totalOf(seg, dates, k, ais, memo) {
  const guard = memo.guard && memo.guard.left > 0 ? memo.guard : null;
  if (memo.guard) memo.guard.left--;
  const continued = ais.filter((a) => a.state === '이어짐');
  memo.cont.push(continued.map((a) => a.dir));
  if (k < 3) return blank(1, 0, [WAIT]);
  const four = [k - 3, k - 2, k - 1, k];
  const cells = common(four.map((i) => seg[i]));
  if (cells.length < MIN_CELLS) return blank(1, cells.length, [WAIT]);

  const sums = four.map((i) => count(seg[i], cells));
  const prev = sums.slice(0, 2), recent = sums.slice(2);
  const down = Math.max(...recent) < Math.min(...prev), up = Math.min(...recent) > Math.max(...prev);
  const crossed = (down || up) && Math.abs(sum(recent) - sum(prev)) >= totalNeed(cells.length) ? (up ? 'up' : 'down') : null;

  // 기억한 네 주와 이번 네 주에 모두 측정된 칸으로 양쪽을 다시 센다
  const recount = (kept) => {
    const keys = common([...four, ...kept.four].map((i) => seg[i]));
    const avg = (a, b) => (count(seg[a], keys) + count(seg[b], keys)) / 2;
    return { need: newNeed(keys.length), now: avg(k - 1, k), keptPrev: avg(kept.four[0], kept.four[1]), keptRecent: avg(kept.four[2], kept.four[3]) };
  };
  // 반대 방향은 기억한 "앞 2주 평균"을 8번 이상 지나쳐야 새 변화다
  const passesPrev = (kept) => { const r = recount(kept); return (crossed === 'up' ? r.now - r.keptPrev : r.keptPrev - r.now) >= r.need; };

  const tail = () => continued.map((a) => `이번 주에 ${a.name} 한 곳은 ${WORD[a.dir].now} 이어집니다`);
  const report = () => {
    memo.kept = { dir: crossed, four };
    memo.guard = null;
    const [p, r] = [sum(prev) / 2, sum(recent) / 2];
    const parts = [`앞 2주 평균 ${p}번에서 최근 2주 평균 ${r}번으로 ${WORD[crossed].past}습니다. 오늘 보고할 만합니다.`];
    if (!memo.cont.slice(-3).flat().includes(crossed)) parts.push('AI 한 곳씩은 아직 뚜렷하지 않습니다');
    return { line: 2, dir: crossed, n: 2, prevAvg: p, recentAvg: r, commonCells: cells.length, parts, text: parts.join(' ') };
  };

  const kept = memo.kept;
  if (kept) {
    if (crossed === kept.dir) {
      const r = recount(kept);
      if ((crossed === 'up' ? r.now - r.keptRecent : r.keptRecent - r.now) >= r.need) return report();
    } else if (crossed && passesPrev(kept)) return report();

    const keys = [...seg[k].keys()].filter((key) => kept.four.every((i) => seg[i].has(key)));
    const now = count(seg[k], keys);
    const [p, r] = [[0, 1], [2, 3]].map((pair) => sum(pair.map((j) => count(seg[kept.four[j]], keys))) / 2);
    const word = WORD[kept.dir];
    if (Math.abs(now - p) < Math.abs(now - r)) {
      memo.kept = null;
      memo.guard = { left: GUARD, dir: kept.dir, four: kept.four };
      const parts = [`${word.adj} 합계가 이번 주에는 되돌아갔습니다. ${word.past}다고 보고했다면 다음 주에도 그런지 확인한 뒤 알리세요`, ...tail()];
      return { ...blank(4, cells.length, parts), dir: kept.dir };
    }
    const n = weeksBetween(dates[kept.four[2]], dates[k]) + 1;
    const parts = [`${n}주째 ${word.now} 있습니다. 더 ${word.past}는지는 아직 뚜렷하지 않습니다. 이미 보고했다면 다시 하지 않아도 됩니다`, ...tail()];
    return { ...blank(3, cells.length, parts), dir: kept.dir, n };
  }

  if (crossed && (!guard || crossed === guard.dir || passesPrev(guard))) return report();
  if (!continued.length) return blank(6, cells.length, [QUIET]);
  return blank(5, cells.length, [
    '합계는 아직 뚜렷하지 않습니다.',
    ...continued.map((a) => (guard && a.dir !== guard.dir ? `${a.name} 한 곳도 돌아와 이어집니다.` : `${a.name} 한 곳은 ${WORD[a.dir].now} 이어집니다.`)),
    '보고는 기다리고 이 AI를 지켜보세요',
  ]);
}

function marksOf(prevWeek, week, restarted) {
  if (!prevWeek) return [];
  const marks = [];
  const diff = (kind, a, b) => {
    for (const x of b) if (!a.has(x)) marks.push(`${kind}_added:${x}`);
    for (const x of a) if (!b.has(x)) marks.push(`${kind}_removed:${x}`);
  };
  diff('ai', new Set(Object.keys(prevWeek.cells)), new Set(Object.keys(week.cells)));
  diff('question', new Set(Object.values(prevWeek.cells).flatMap(Object.keys)), new Set(Object.values(week.cells).flatMap(Object.keys)));
  if (prevWeek.method !== week.method) marks.push(`method_changed:${prevWeek.method}>${week.method}`);
  const gap = weeksBetween(prevWeek.week, week.week);
  if (gap > 1 && !restarted) marks.push(`gap:${gap}`);
  return marks;
}

export function ledgerOf(book) {
  const names = new Map(book.ais.map((a) => [a.id, a.name]));
  let segment = 0, seg, dates, tracks, memo, seen;
  const weeks = book.weeks.map((week, index) => {
    const prevWeek = book.weeks[index - 1];
    const opening = !prevWeek || major(prevWeek.method) !== major(week.method);
    if (opening) {
      segment++;
      [seg, dates, tracks, memo, seen] = [[], [], new Map(), { kept: null, guard: null, cont: [] }, new Set()];
    }
    seg.push(measuredOf(week));
    dates.push(week.week);
    for (const ai of Object.keys(week.cells)) seen.add(ai);
    const k = seg.length - 1, cur = seg[k], prev = seg[k - 1];
    const keys = [...new Set([...(opening ? [] : allKeys(prevWeek)), ...allKeys(week)])];

    const present = new Set(allKeys(week)); // null도 키는 있다. 아예 없던 AI나 질문은 "측정 없음"으로 세지 않는다
    const numbers = (part) => ({
      asked: part.filter((key) => cur.has(key)).length,
      unmeasured: part.filter((key) => present.has(key) && !cur.has(key)).length,
      ...(opening ? NO_FLOW : flow(prev, cur, part)),
    });

    const ais = {}, states = [];
    for (const { id } of book.ais) {
      if (!seen.has(id)) continue;
      const part = keys.filter((key) => key.startsWith(`${id}\t`));
      if (!tracks.has(id)) tracks.set(id, { open: null });
      const judged = opening ? { state: null, dir: null } : aiState(seg, k, id, tracks.get(id));
      const n = numbers(part);
      ais[id] = { asked: n.asked, recommended: count(cur, part.filter((key) => cur.has(key))), ...n, ...judged };
      states.push({ name: names.get(id), ...judged });
    }

    const all = numbers(keys);
    return {
      week: week.week,
      segment,
      opening,
      comparedTo: opening ? null : prevWeek.week,
      gapWeeks: opening ? null : weeksBetween(prevWeek.week, week.week),
      marks: marksOf(prevWeek, week, opening),
      ais,
      balance: count(cur, [...cur.keys()]),
      ...all,
      total: totalOf(seg, dates, k, states, memo),
    };
  });
  return { schema: 'ledger/1', slug: book.bankbook.slug, weeks };
}

const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
function writeWhole(file, value) {
  // 내용이 같으면 다시 쓰지 않는다. 줄 끝만 CRLF인 복제본의 장부가 바뀐 것으로 보이지 않게
  const text = JSON.stringify(value) + '\n';
  if (fs.existsSync(file) && fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n') === text) return;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(`${file}.tmp`, text);
  fs.renameSync(`${file}.tmp`, file);
}

// data/cells 전부를 다시 계산해 data/ledger에 적는다. 모두 계산한 뒤에 적는다.
export function calcAll({ root }) {
  const cellDir = path.join(root, 'data', 'cells'), ledgerDir = path.join(root, 'data', 'ledger');
  const runsFile = path.join(root, 'data', 'runs.json');
  const done = fs.existsSync(runsFile) ? new Set(readJson(runsFile).runs.filter((r) => r.status === 'completed').map((r) => r.week)) : null;
  const ledgers = fs.readdirSync(cellDir).filter((f) => f.endsWith('.json')).sort().map((f) => {
    const book = readJson(path.join(cellDir, f));
    return ledgerOf(done ? { ...book, weeks: book.weeks.filter((w) => done.has(w.week)) } : book);
  });
  if (!ledgers.length) throw new Error('data/cells에 통장이 없음');
  for (const l of ledgers) writeWhole(path.join(ledgerDir, `${l.slug}.json`), l);
  const names = new Set(ledgers.map((l) => `${l.slug}.json`));
  for (const f of fs.readdirSync(ledgerDir)) if (f.endsWith('.json') && !names.has(f)) fs.rmSync(path.join(ledgerDir, f));
  return { books: ledgers.length, lastWeek: ledgers.map((l) => l.weeks.at(-1)?.week ?? '').sort().at(-1) };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [input, output, ...rest] = process.argv.slice(2);
  if (rest.length || (input && !output)) {
    console.error('쓰는 법: node scripts/calc.mjs [<칸파일> <장부파일>]');
    process.exitCode = 1;
  } else if (input) writeWhole(path.resolve(output), ledgerOf(readJson(input)));
  else {
    const r = calcAll({ root: path.join(path.dirname(fileURLToPath(import.meta.url)), '..') });
    console.log(`장부 ${r.books}개, 마지막 측정 주 ${r.lastWeek}`);
  }
}
