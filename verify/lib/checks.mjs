// 검사 목록. 검사마다 떨어진 까닭을 배열로 돌려준다. 빈 배열이면 통과. 볼 것이 없으면 Missing을 던진다.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFile, spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parse } from 'node-html-parser';
import { compute } from './oracle.mjs';
import { CASES, against } from './cases.mjs';
import { FZ_BOOKS, differ } from './random.mjs';
import { openSite } from './browser.mjs';
import { v29, v30, v31, v32, v33 } from './terms.mjs';
import { v65, v66 } from './moving.mjs';
import { v67, v68, v69 } from './bundle.mjs';
import { v70, v71, v72, v74 } from './cited.mjs';
import { v73 } from './trade.mjs';
import { innerOf, onlyOf, pagesOf, v75 } from './only.mjs';
import * as O from './only-screens.mjs';
import { v76 } from './describe.mjs';
import { HOME, LIST, MORE, NAMES, v35, v36, v37, v38, v39, v40, v41, v42 } from './design.mjs';
import { v43, v44, v45, v46, v47, v48, v49, v50, v51, v52, v53, v54, v55, v56, v57 } from './product.mjs';
import { alone, md } from './past.mjs';
import { SERVERS, activeOf, aiOf, world } from './server.mjs';

export class Missing extends Error {}
export class ToolProblem extends Error {}
export const AUDITOR = 'GR 사용성 감사관';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const GITLEAKS = path.join(HERE, '..', '.tools', process.platform === 'win32' ? 'gitleaks.exe' : 'gitleaks');

export const run = (cmd, args, opt = {}) => new Promise((ok) => execFile(cmd, args, { maxBuffer: 1e8, timeout: 60000, windowsHide: true, ...opt }, (e, stdout, stderr) => ok({ code: e ? (typeof e.code === 'number' ? e.code : 1) : 0, stdout, stderr, spawn: e?.code === 'ENOENT', late: !!e?.killed })));
export const walk = (d) => !fs.existsSync(d) ? [] : fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
const isText = (f) => /\.(html?|js|mjs|css|json|txt|md|xml|svg|webmanifest|ya?ml|ts|tsx|jsx|toml|csv)$/i.test(f);
export const read = (f) => fs.readFileSync(f, 'utf8');
// 만든 임시 폴더는 쓴 곳에서 지운다. 도중에 오류로 멈춰도 남지 않게, 끝날 때 남은 것을 한 번 더 지운다. 밖에서 강제로 끊긴 실행의 것은 남는다
const made = new Set(); process.on('exit', () => made.forEach(drop));
export const tmp = (n) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), `genrank-verify-${n}-`)); made.add(d); return d; };
export const drop = (d) => { try { fs.rmSync(d, { recursive: true, force: true, maxRetries: 3 }); made.delete(d); } catch {} };

export function makeContext(root) {
  const memo = {}, once = (k, f) => (k in memo ? memo[k] : (memo[k] = f()));
  const c = {
    root, human: [], // 기계가 못 정한 것. 통과로 치지 않고 따로 적는다
    get cfg() { return once('cfg', () => { const f = path.join(root, 'verify.config.json'); if (!fs.existsSync(f)) throw new Missing('verify.config.json 없음'); return JSON.parse(read(f)); }); },
    dir(k) { const v = c.cfg[k]; if (!v) throw new Missing(`verify.config.json에 ${k} 없음`); const d = path.join(root, v); if (!fs.existsSync(d)) throw new Missing(`${v} 폴더 없음`); return d; },
    get cells() { return once('cells', () => { const l = walk(c.dir('cells')).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(read(f))); if (!l.length) throw new Missing('칸 파일(cells/1)이 하나도 없음'); return l; }); },
    get truth() { return once('truth', () => new Map(c.cells.map((x) => [x.bankbook.slug, compute(x)]))); },
    get ledgers() { return once('ledgers', () => { const l = walk(c.dir('ledger')).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(read(f))); if (!l.length) throw new Missing('장부 파일(ledger/1)이 하나도 없음'); return new Map(l.map((x) => [x.slug, x])); }); },
    get dist() { return c.dir('dist'); },
    get pages() { return once('pages', () => { const f = path.join(c.dist, 'pages.json'); if (!fs.existsSync(f)) { if (c.only) { if (!fs.existsSync(path.join(c.dist, 'index.html'))) throw new Missing(`${c.cfg.dist}/index.html 없음`); return pagesOf(); } throw new Missing(`${c.cfg.dist}/pages.json 없음`); } const p = JSON.parse(read(f)); if (!p.pages?.length) throw new Missing('pages.json에 통장 주소가 없음'); return p; }); },
    file(url) { const p = decodeURIComponent(url.split(/[?#]/)[0]); const f = path.join(c.dist, p); return fs.existsSync(f) && fs.statSync(f).isDirectory() ? path.join(f, 'index.html') : f; },
    html(url) { return once('html:' + url, () => { const f = c.file(url); if (!fs.existsSync(f)) return null; return parse(read(f), { comment: true }); }); },
    get only() { return once('only', () => onlyOf(c)); }, // 이사 전용 저장소인지(lib/only.mjs)
    get inner() { return once('inner', () => innerOf(c)); }, // 이름 쪽, 질문 쪽, 셈 방법 쪽
    get allUrls() { return [c.pages.home ?? '/', ...MORE(c), ...c.inner, ...c.pages.pages.map((p) => p.url)]; },
    cmd(k) { const v = c.cfg.commands?.[k]; if (!v) throw new Missing(`verify.config.json의 commands.${k} 없음`); if (k !== 'demo' && v[0] !== 'node') throw new Missing(`commands.${k}는 node로 시작해야 함`); return v; },
    get git() { return once('git', () => { if (!fs.existsSync(path.join(root, '.git'))) throw new Missing('git 저장소가 아님'); return (...a) => run('git', ['-c', 'core.quotepath=off', '-C', root, ...a]); }); },
  };
  return c;
}

// ---------- 계산 ----------
// 장부와 정답을 주마다 짝지어 본다.
function eachWeek(c, f) {
  const bad = [];
  for (const [slug, t] of c.truth) {
    const g = c.ledgers.get(slug);
    if (!g) { bad.push(`${slug}: 장부 파일 없음`); continue; }
    if (g.weeks?.length !== t.weeks.length) { bad.push(`${slug}: 주의 수 ${g.weeks?.length}, 정답 ${t.weeks.length}`); continue; }
    t.weeks.forEach((w, i) => { for (const m of f(g.weeks[i], w, g.weeks[i - 1], t.weeks[i - 1], c.cells.find((x) => x.bankbook.slug === slug)) ?? []) bad.push(`${slug} ${w.week}: ${m}`); });
  }
  return bad;
}
const same = (g, w, keys, who = '') => keys.filter((k) => (g?.[k] ?? null) !== (w[k] ?? null)).map((k) => `${who}${k} ${g?.[k] ?? null}, 정답 ${w[k] ?? null}`);
const FLOW = ['deposit', 'withdraw', 'newlyMeasured', 'droppedMeasured'];

function v01(c) {
  return eachWeek(c, (g, w, gp) => {
    const m = [...same(g, w, ['asked', 'balance', 'unmeasured']), ...Object.entries(w.ais).flatMap(([a, x]) => same(g.ais?.[a], x, ['asked', 'recommended'], `${a} `))];
    if (!w.opening) { const s = gp.balance + g.deposit - g.withdraw + g.newlyMeasured - g.droppedMeasured; if (s !== g.balance) m.push(`검산식 ${gp.balance}+${g.deposit}-${g.withdraw}+${g.newlyMeasured}-${g.droppedMeasured}=${s}, 잔고는 ${g.balance}`); }
    return m;
  });
}
const v03 = (c) => eachWeek(c, (g, w) => Object.entries(w.ais).filter(([, x]) => x.unmeasured).flatMap(([a, x]) => same(g.ais?.[a], x, ['withdraw', 'unmeasured'], `${a} `)));
function v04(c) {
  const bad = eachWeek(c, (g, w) => w.opening ? [...(g.opening === true ? [] : ['opening이 true가 아님']), ...same(g, w, FLOW), ...Object.entries(w.ais).flatMap(([a, x]) => same(g.ais?.[a], x, FLOW, `${a} `))] : same(g, w, ['opening']));
  // 찾는 말이 화면에서 사라지면 이 검사는 아무것도 못 본다. 그래서 둘째 주부터는 그 말이 정말 있는지도 센다
  let later = 0, used = 0;
  for (const p of c.pages.pages) for (const w of c.truth.get(p.slug)?.weeks ?? []) {
    const m = squash(weekNode(c, p, w.week)?.querySelector('[data-check=flow]')?.text ?? '').match(/(새로 나옴|빠짐|입금|출금) \d+/);
    if (!w.opening) { later++; if (/^(새로|빠짐)/.test(m?.[0] ?? '')) used++; } else if (m) bad.push(`${p.url} ${w.week}: 첫 주 화면에 "${m[0]}"`);
  }
  if (later && !used) bad.push(`둘째 주부터의 화면 ${later}곳에 "새로 나옴 N"이나 "빠짐 N"이 하나도 없어, 첫 주에 그 숫자가 없다는 것도 확인하지 못함`);
  c.note = `둘째 주부터 ${later}곳 가운데 그 말이 있는 곳 ${used}`; return bad;
}
function v05(c) {
  const bad = eachWeek(c, (g, w) => JSON.stringify([...(g.marks ?? [])].sort()) === JSON.stringify(w.marks) ? [] : [`표시 [${g.marks ?? ''}], 정답 [${w.marks}]`]);
  for (const p of c.pages.pages) for (const w of c.truth.get(p.slug)?.weeks ?? []) {
    const n = weekNode(c, p, w.week)?.querySelectorAll('[data-check=mark]').filter((x) => x.text.trim()).length ?? 0;
    if (n < w.marks.length) bad.push(`${p.url} ${w.week}: 화면의 표시 ${n}개, 있어야 할 것 ${w.marks.length}개`);
  }
  return bad;
}
const v06 = (c) => eachWeek(c, (g, w) => w.opening ? [] : Object.entries(w.ais).flatMap(([a, x]) => same(g.ais?.[a], x, FLOW, `${a} `)));
const l1 = (c) => eachWeek(c, (g, w) => Object.entries(w.ais).flatMap(([a, x]) => same(g.ais?.[a], x, ['state', ...(x.state === '이어짐' ? ['dir'] : [])], `${a} `)));
function l2(c) {
  const bad = eachWeek(c, (g, w) => [...same(g.total, w.total, ['line', 'dir', 'n', 'prevAvg', 'recentAvg']), ...w.total.parts.filter((p) => !g.total?.text?.includes(p)).map((p) => `장부 문장에 "${p}" 없음`)]);
  for (const p of c.pages.pages) for (const w of c.truth.get(p.slug)?.weeks ?? []) {
    const t = squash(weekNode(c, p, w.week)?.querySelector('[data-check=headline]')?.text ?? '');
    for (const s of w.total.parts) if (!t.includes(s)) bad.push(`${p.url} ${w.week}: 첫 줄에 "${s}" 없음`);
  }
  return bad;
}
function f1(c) {
  const bad = [];
  for (const x of c.cells) {
    const s = x.bankbook?.slug ?? '?';
    if (x.schema !== 'cells/1') bad.push(`${s}: schema가 cells/1이 아님`);
    if (!/^[a-z0-9-]+$/.test(s)) bad.push(`${s}: slug는 영문 소문자, 숫자, -만`);
    x.weeks.forEach((w, i) => {
      if (!/^\d{4}-\d\d-\d\d$/.test(w.week) || new Date(w.week).getUTCDay() !== 0) bad.push(`${s} ${w.week}: 일요일 날짜가 아님`);
      if (i && w.week <= x.weeks[i - 1].week) bad.push(`${s} ${w.week}: 주 순서가 틀림`);
      if (!w.method) bad.push(`${s} ${w.week}: method 없음`);
      for (const [a, q] of Object.entries(w.cells)) {
        if (!x.ais.some((y) => y.id === a)) bad.push(`${s} ${w.week}: ais에 없는 ${a}`);
        if (Object.keys(q).length > 8) bad.push(`${s} ${w.week} ${a}: 질문이 8개보다 많음. 기준이 없음`);
        for (const [k, v] of Object.entries(q)) if (![0, 1, null].includes(v)) bad.push(`${s} ${w.week} ${a} ${k}: 값 ${JSON.stringify(v)}. 0, 1, null만 됨`);
      }
    });
  }
  if (c.cfg.apiFormat) for (const m of nameless(c)) bad.push(m);
  return bad;
}
function k1(c) {
  const last = [...c.truth.values()].map((t) => t.weeks.at(-1)), n = last.length;
  const four = last.filter((w) => w.total.commonCells > 0 && w.total.commonCells < 40).length, one = last.filter((w) => w.asked < 40).length;
  c.note = `네 주 모두 측정된 칸이 40 미만 ${four}/${n}, 최근 한 주의 칸이 40 미만 ${one}/${n}`;
  return Math.max(four, one) / n > 0.2 ? [`20%를 넘음. ${c.note}`] : [];
}

// 원본 응답을 칸으로 바꾸는 감사관의 코드. 진짜 응답에는 format 칸이 없어 모양으로 알아본다.
// 본문이 있으면 1(그 브랜드의 id가 있음) 또는 0, 본문이 없으면 null. 질문별 결과가 아닌 응답(runs, 순위 등)은 칸이 없다.
const kindOf = (j) => j?.meta?.api_version !== 'v2' ? null : j.question && Array.isArray(j.responses) ? 'results' : 'other';
export const RAW = {
  results: (j, x) => {
    if (!j.question.categories.includes(x.bankbook.categoryId)) return {};
    const l = {}; for (const r of j.responses) { const a = aiOf(r.model_id); if (a) (l[a] ??= {})[j.question.id] = r.response_text?.trim() ? +r.entities.some((e) => e.id === x.bankbook.entityId) : null; }
    return { [j.week_start]: l };
  },
  other: () => ({}),
};
// 칸 파일과 원본을 견준다. 견준 칸의 수를 돌려준다.
export function rawAgainst(cells, raw, bad) {
  let n = 0;
  for (const x of cells) {
    // 한 통장의 칸은 원본 파일 여러 개에 나뉘어 있어 모두 합친 뒤 견준다.
    const m = {}; for (const j of raw) for (const [w, l] of Object.entries(RAW[kindOf(j)](j, x))) for (const [a, q] of Object.entries(l)) Object.assign((m[w] ??= {})[a] ??= {}, q);
    for (const w of x.weeks) for (const [a, q] of Object.entries(w.cells)) for (const [k, v] of Object.entries(q)) { n++; const r = m[w.week]?.[a]?.[k]; if (r !== v) bad.push(`${x.bankbook.slug} ${w.week} ${a} ${k}: 칸 ${v}, 원본 ${r === undefined ? '답 없음' : r}`); }
  }
  return n;
}
function v02(c) {
  const bad = [], unsaid = [], undiff = []; let n = 0, said = 0, diffs = 0;
  const eq = (at, got, want) => { n++; if (got !== want) bad.push(`${at}: 화면 ${got}, 정답 ${want}`); };
  const num = (s, re) => (s ? squash(s).match(re)?.slice(1).map(Number) : null) ?? [];
  for (const p of c.pages.pages) for (const w of c.truth.get(p.slug)?.weeks ?? []) {
    const s = weekNode(c, p, w.week), at = `${p.url} ${w.week}`;
    if (!s) { bad.push(`${at}: 화면에 이 주가 없음`); continue; }
    const [a, b] = num(s.querySelector('[data-check=balance]')?.text, /(\d+)번 물어 (\d+)번/); eq(`${at} 물은 횟수`, a, w.asked); eq(`${at} 잔고`, b, w.balance);
    const f = s.querySelector('[data-check=flow]')?.text;
    const y = c.truth.get(p.slug).weeks.find((x) => x.week === w.comparedTo), all = squash(s.text), since = (t) => { const m = squash(t ?? '').match(/(\d+\/\d+) 주(?:보다|와 나온 횟수)/); if (m) eq(`${at} 견준 주`, m[1], y ? md(y.week) : '없음'); };
    if (!w.opening) { eq(`${at} 새로 나옴`, num(f, /새로 나옴 (\d+)/)[0], w.deposit); eq(`${at} 빠짐`, num(f, /빠짐 (\d+)/)[0], w.withdraw); }
    since(f); for (const m of all.matchAll(/(\d+\/\d+) 주(?:보다 (\d+)번 (더|덜) 나옴|와 나온 횟수 같음)/g)) { since(m[0]); eq(`${at} "${m[0]}"`, m[2] ? +m[2] * (m[3] === '더' ? 1 : -1) : 0, y ? w.balance - y.balance : null); }
    const lone = s.querySelector('[data-check=alone]'); if (!lone) unsaid.push(at); else { said++; const t = squash(lone.text), k = alone(c.cells.find((x) => x.bankbook.slug === p.slug).weeks.find((x) => x.week === w.week).cells); eq(`${at} AI 한 곳만`, num(t, /(\d+)번/)[0] ?? (/없습니다/.test(t) ? 0 : undefined), k); if (/\d번 모두|이 1번은/.test(t) !== (k > 0 && k === w.balance)) bad.push(`${at}: 추천 ${w.balance}번 가운데 AI 한 곳만 한 것이 ${k}번인데 "${t}"`); }
    for (const [ai, x] of Object.entries(w.ais)) if (x.asked) { const g = s.querySelector(`[data-check=glass][data-ai=${ai}]`); const [m, k] = num(label(g), /(\d+)번 중 (\d+)번/); eq(`${at} ${ai} 물은 횟수`, m, x.asked); eq(`${at} ${ai} 추천`, k, x.recommended); const d = squash(label(g)).match(/([▲▼]) (\d+)번/), z = y?.ais[ai]; if (d) eq(`${at} ${ai} 늘고 준 수`, +d[2] * (d[1] === '▲' ? 1 : -1), z?.asked === x.asked ? x.recommended - z.recommended : null); }
    // 잰 칸이 같은 두 주만 "N번 더/덜 나옴"으로 견준다. 다르면 견주지 않고, 견줄 수 있는데 안 적으면 다른 화면과 어긋난다
    if (y) { const book = c.cells.find((x) => x.bankbook.slug === p.slug), spots = (k) => Object.entries(book.weeks.find((x) => x.week === k).cells).flatMap(([a, q]) => Object.entries(q).filter(([, v]) => v !== null).map(([i]) => `${a} ${i}`)).sort().join(), same = spots(y.week) === spots(w.week), told = /\d+\/\d+ 주(?:보다 \d+번 (?:더|덜) 나옴|와 나온 횟수 같음)/.test(all); if (told) diffs++; if (told && !same) bad.push(`${at}: 두 주에 잰 칸이 다른데 나온 횟수를 견줌`); if (!told && same && !w.opening) undiff.push(at); }
  }
  if (diffs) bad.push(...undiff.map((at) => `${at}: 잰 칸이 같은데 다른 화면에는 있는 "N번 더/덜 나옴"이 없음`));
  if (said) bad.push(...unsaid.map((at) => `${at}: 다른 화면에는 있는 "AI 한 곳만 한 추천" 줄이 없음`));
  if (n < 20) bad.push(`견준 숫자가 ${n}건. 20건 이상이어야 함`);
  if (bad.length) return bad;
  const raw = walk(path.join(c.root, c.cfg.raw ?? 'raw')).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(read(f)));
  if (!raw.length) throw new Missing(`화면 숫자 ${n}건은 칸 파일과 맞음. 원본 응답이 이 컴퓨터에 없어 끝까지 못 봄`);
  if (raw.some((j) => !kindOf(j))) throw new Missing(`화면 숫자 ${n}건은 칸 파일과 맞음. 원본 폴더에 모르는 모양의 파일이 있음. 읽는 코드를 감사관이 더해야 함`);
  const cells = rawAgainst(c.cells, raw, bad); if (bad.length) return bad;
  c.note = `화면 숫자 ${n}건, 칸 ${cells}개`;
  return bad;
}

// 나온 횟수는 GenRank의 이름 하나만 센다. 제품 이름으로 따로 추천된 주에 "이 브랜드가 나오지 않았습니다"라고 적으면 거짓이다.
// 같은 이름인지는 통장 이름이 낱말째 들어 있는지로 본다. 영어로 적은 이름과 붙여 쓴 이름("예시가방" 따위)은 못 잡고, 이름만 같은 다른 회사는 잡을 수 있다
const words58 = (s) => ` ${s.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase()} `;
const NOBODY = (s) => s.split(/[.!?]/).map((x) => x.trim()).find((x) => /어느 AI|모든 AI|이 브랜드[는가]/.test(x) && /않았|없었|없습/.test(x) && !/이름/.test(x))?.slice(-45);
function v58(c) {
  const bad = [], zero = c.pages.pages.flatMap((p) => { const x = c.cells.find((y) => y.bankbook.slug === p.slug); return (c.truth.get(p.slug)?.weeks ?? []).filter((w) => w.asked && !w.balance).map((w) => ({ p, x, week: w.week, says: NOBODY(squash((weekNode(c, p, w.week)?.toString() ?? '').replace(/<\/(p|li|div|h\d|td|th)>/g, '. ').replace(/<[^>]*>/g, ' '))) })); }), told = zero.filter((z) => z.says);
  if (!told.length) { c.note = `0번인 주 ${zero.length}개에 "나오지 않았다"는 문장 없음`; return bad; }
  const raw = walk(path.join(c.root, c.cfg.raw ?? 'raw')).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(read(f))).filter((j) => kindOf(j) === 'results');
  if (!raw.length) throw new Missing(`"나오지 않았다"고 적은 주 ${told.length}개. 원본 응답이 이 컴퓨터에 없어 맞는지 못 봄`);
  for (const { p, x, week, says } of told) {
    const me = words58(x.bankbook.brand), hit = [];
    for (const j of raw) if (j.week_start === week && j.question.categories.includes(x.bankbook.categoryId)) for (const r of j.responses) if (aiOf(r.model_id)) for (const e of r.entities) if (e.role === 'answer' && e.id !== x.bankbook.entityId && words58(e.name).includes(me)) { hit.push(e.name); break; }
    if (hit.length) bad.push(`${p.url} ${week}: "${says}"라고 적었는데 답 ${hit.length}개가 "${hit[0]}" 같은 이름으로 추천함`);
  }
  c.note = `"나오지 않았다"고 적은 주 ${told.length}개`;
  return bad;
}

// 횟수만 보고 화면을 닫아도 무엇을 셌는지, 측정 방식이 바뀌었는지 알아야 한다. 그래서 있는지만 보지 않고 횟수 바로 뒤에 있는지 본다
const SCOPE59 = /이름[^.]{0,12}만 ?(셉|센|셌|세)/, NEAR59 = 120;
// 횟수에서 멀리 떨어져 읽는 세 곳: 펼친 질문의 머리("안 나옴"), "바뀐 질문"("빠짐"), AI 한 곳만 추천한 수(감사 60, 62, 82번). HEAD59: 그곳의 첫머리로 치는 글자 수
const HEAD59 = 60, bare59 = (s) => squash(s.replace(/<[^>]*>/g, ' '));
function far59(n, w, k) {
  const out = [], h = n.toString(), open = n.querySelectorAll('[data-check=detail]').map((d) => bare59(d.toString()).slice(0, HEAD59)).filter((t) => !/측정 없음/.test(t) && !/이름[^.]{0,12}만/.test(t));
  if (open.length) out.push(`펼친 질문 ${open.length}곳의 첫머리에 "이 이름만"이라는 말이 없음: "${open[0].slice(0, 30)}"`);
  if (!w.opening && w.deposit + w.withdraw) {
    const t = n.querySelectorAll('h2,h3,h4').find((x) => /바뀐 질문/.test(x.text)), near = t && bare59(h.slice(h.indexOf(t.toString()) + t.toString().length)).slice(0, HEAD59);
    if (!t) out.push('새로 나오거나 빠진 추천이 있는데 "바뀐 질문" 제목이 없음'); else if (!SCOPE59.test(near)) out.push(`"바뀐 질문" 바로 뒤에 "이 이름만 셈"이라는 말이 없음. 있는 글 "${near.slice(0, 30)}"`);
  }
  // 횟수와 이 문장 사이에 다른 수가 있으면 "이 가운데"가 그 수를 가리킨다. 그때는 어느 주의 이 이름을 말하는지 문장 안에 있어야 한다
  const a = n.querySelector('[data-check=alone]'), b = n.querySelector('[data-check=balance]'), said = a && squash(a.text);
  if (a && k > 0) {
    const i = h.indexOf(b.toString()) + b.toString().length, j = h.indexOf(a.toString()), apart = j < i || /\d+ ?(번|건|개)/.test(bare59(h.slice(i, j)));
    if (apart && (!new RegExp(`(?<!\\d)${md(w.week)}(?!\\d)`).test(said) || !/이 (이름|브랜드)/.test(said) || /^이 가운데/.test(said))) out.push(`횟수와 떨어진 곳에서 무엇 가운데의 수인지 말하지 않음: "${said.slice(0, 40)}"`);
  }
  return out;
}
function v59(c) {
  const bad = []; let weeks = 0, method = 0;
  for (const p of c.pages.pages) for (const w of c.truth.get(p.slug)?.weeks ?? []) {
    if (!w.asked) continue;
    const n = weekNode(c, p, w.week), b = n?.querySelector('[data-check=balance]'), at = `${p.url} ${w.week}`;
    if (!b) { bad.push(`${at}: 횟수(data-check="balance") 없음`); continue; }
    const h = n.toString(), i = h.indexOf(b.toString()) + b.toString().length, near = squash(h.slice(i).replace(/<[^>]*>/g, ' ')).slice(0, NEAR59);
    weeks++; if (!SCOPE59.test(near)) bad.push(`${at}: 횟수 바로 뒤에 "이 이름만 셈"이라는 말이 없음. 있는 글 "${near.slice(0, 40)}"`);
    bad.push(...far59(n, w, alone(c.cells.find((x) => x.bankbook.slug === p.slug).weeks.find((x) => x.week === w.week).cells)).map((m) => `${at}: ${m}`));
    if (w.marks.some((m) => m.startsWith('method_changed:'))) { method++; if (!/측정 방식/.test(near)) bad.push(`${at}: 측정 방식이 바뀐 주인데 횟수 바로 뒤에 그 말이 없음`); }
  }
  c.note = `주 ${weeks}개, 측정 방식이 바뀐 주 ${method}개. 펼친 질문, 바뀐 질문, 한 곳만 추천한 수까지 봄`;
  return bad;
}

// "이름이 없던 질문": 이 이름이 최근 3주에 한 번은 나온 질문 가운데, 답에 이 이름이 없고 같은 업종의 다른 통장이 추천된 답을 AI마다 센다.
// 이름은 GenRank의 표시뿐 아니라 답 글에서도 찾는다. 글에 이름이 적힌 답을 "이름이 없음"이라고 적으면 거짓이다
const ROW60 = /^(.+?): 답이 있는 (\d+)주 중 (\d+)주에 이름이 없음$/, GLUE = '[\\s\\-_·]*';
const inText = (name, text) => { const k = name.replace(/[\s\-_·]+/g, ''); return k && new RegExp(`(?<![a-z0-9])${[...k].map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join(GLUE)}(?![a-z0-9])`, 'i').test(text); };
const plainUrl = (u) => { try { const x = new URL(u); for (const k of [...x.searchParams.keys()]) if (/^utm_/.test(k)) x.searchParams.delete(k); x.hash = ''; return x.href; } catch { return u; } };
const outer = (h, own) => h.querySelectorAll('a[href]').map((a) => a.getAttribute('href')).filter((u) => /^https?:/.test(u) && !/(^|\.)genrank\.com$/.test(new URL(u).hostname) && new URL(u).hostname !== own);
function v60(c) {
  const bad = [], at = (f) => path.join(c.root, f), json = (f) => fs.existsSync(at(f)) ? JSON.parse(read(at(f))) : null, names = json('data/names.json')?.bankbooks ?? {}, todo = json('data/todo.json')?.bankbooks;
  const pages = c.pages.pages.map((p) => ({ p, h: c.html(p.url), x: c.cells.find((y) => y.bankbook.slug === p.slug) })).filter((y) => y.h && y.x), seen = pages.filter((y) => y.h.querySelector('[data-check=todo]'));
  if (!seen.length) { if (todo) return ['data/todo.json은 있는데 "이름이 없던 질문"(data-check="todo")이 있는 통장이 없음']; c.note = '"이름이 없던 질문"을 쓰지 않음'; return bad; }
  const own = (() => { try { return new URL(c.html(c.pages.home ?? '/').querySelector('link[rel=canonical]').getAttribute('href')).hostname; } catch { return ''; } })();
  const sw = fs.existsSync(at('web/switch.mjs')) ? read(at('web/switch.mjs')).match(/SHOW_CITED\s*=\s*(true|false)/)?.[1] : undefined, linked = pages.filter((y) => outer(y.h, own).length);
  if (linked.length && !sw) bad.push(`인용한 곳의 주소가 화면 ${linked.length}쪽에 있는데 끄는 스위치(web/switch.mjs의 SHOW_CITED)가 없음`);
  if (sw === 'false') {
    for (const { p, h } of linked) bad.push(`${p.url}: 스위치를 껐는데 인용한 곳의 주소가 있음(${new URL(outer(h, own)[0]).hostname})`);
    const cited = Object.values(todo ?? {}).map((t) => t.page).filter(Boolean), text = cited.length ? walk(c.dist).filter(isText).map((f) => [f, read(f)]) : [];
    for (const [f, t] of text) if (cited.some((g) => t.includes(g.url) || t.includes(g.title))) bad.push(`${path.relative(c.dist, f).replaceAll('\\', '/')}: 스위치를 껐는데 인용한 글의 주소나 제목이 있음`);
    if (cited.length) bad.push(`스위치를 껐는데 data/todo.json에 인용한 글 ${cited.length}개가 남음(결정 0022)`);
  }
  const raw = walk(at(c.cfg.raw ?? 'raw')).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(read(f))).filter((j) => kindOf(j) === 'results');
  const weeks = [...new Set(c.cells.flatMap((x) => x.weeks.map((w) => w.week)))].sort().slice(-3), by = new Map(raw.map((j) => [`${j.question.slug} ${j.week_start}`, j.responses]));
  let rows = 0, asks = 0;
  for (const { p, h, x } of pages) {
    const b = x.bankbook, tag = names[b.slug] ?? {}, sec = h.querySelector('[data-check=todo]');
    if (tag.hide) { if (sec) bad.push(`${p.url}: 숨긴 통장에 "이름이 없던 질문"이 있음`); if (!squash(h.text).includes(squash(tag.hide))) bad.push(`${p.url}: 숨긴 통장인데 뺀 이유(data/names.json의 hide)가 화면에 없음`); continue; }
    if (!sec) { bad.push(`${p.url}: 다른 통장에는 있는 "이름이 없던 질문"이 없음`); continue; }
    if (!SCOPE59.test(squash(sec.toString().replace(/<[^>]*>/g, ' ')).slice(0, NEAR59))) bad.push(`${p.url}: "이름이 없던 질문" 바로 뒤에 "이 이름만 셈"이라는 말이 없음`);
    if (!raw.length) continue;
    const terms = [b.brand, tag.display, ...(tag.aliases ?? [])].filter(Boolean), ai = Object.fromEntries(x.ais.map((a) => [a.id, a.name]));
    const rivals = new Set(c.cells.filter((y) => y !== x && y.bankbook.categoryId === b.categoryId && !names[y.bankbook.slug]?.hide).map((y) => y.bankbook.entityId)), want = new Map(), link = outer(sec, own).map(plainUrl)[0];
    let cites = 0, ours = 0, told = 0, without = 0;
    for (const q of x.questions) {
      const row = {}; let once = false, n = 0, miss = 0;
      for (const w of weeks) for (const r of by.get(`${q.slug} ${w}`) ?? []) {
        const a = ai[aiOf(r.model_id)]; if (!a || r.status === 'failed' || !r.response_text?.trim()) continue;
        const k = (row[a] ??= [0, 0]), ids = new Set(r.entities.map((e) => e.id)), hit = link && (r.citations ?? []).some((z) => plainUrl(z.url) === link); k[0]++;
        if (ids.has(b.entityId)) { once = true; if (hit) ours++; } else if (terms.some((t) => inText(t, r.response_text))) { if (hit) told++; } else if ([...ids].some((i) => rivals.has(i))) { k[1]++; miss++; if (hit) n++; }
      }
      const list = Object.entries(row).filter(([, k]) => k[1]).map(([a, k]) => `${a} ${k[0]}주 중 ${k[1]}주`).sort();
      if (once && list.length) { want.set(squash(q.text), list.join(', ')); cites += n; without += miss; }
    }
    const got = new Map(sec.querySelectorAll('[data-check=question]').map((s) => {
      const box = s.closest('details') ?? s.closest('li'), list = (box?.querySelectorAll('li') ?? []).map((l) => squash(l.text).match(ROW60)).filter(Boolean), says = squash(box?.text ?? '').match(/AI (\d+)곳/)?.[1];
      if (says && +says !== list.length) bad.push(`${p.url}: "AI ${says}곳"이라고 적었는데 펼치면 ${list.length}곳`);
      return [squash(s.text), list.map((m) => `${m[1]} ${m[2]}주 중 ${m[3]}주`).sort().join(', ')];
    }));
    for (const q of new Set([...want.keys(), ...got.keys()])) { asks++; rows += (want.get(q) ?? '').split(',').length; if (want.get(q) !== got.get(q)) bad.push(`${p.url} "${q.slice(0, 20)}": 화면 ${got.get(q) || '없음'}, 정답 ${want.get(q) || '없음'}`); }
    if (!link) continue;
    const t = squash(sec.text), m = t.match(/답 (\d+)개가 인용/), of = t.match(/없던 답 (\d+)개 가운데 (\d+)개가 인용/);
    if (!m || +m[1] !== cites) bad.push(`${p.url}: 이 글을 인용한 답 화면 ${m?.[1] ?? '없음'}, 정답 ${cites}`);
    if (!of || +of[1] !== without || +of[2] !== cites) bad.push(`${p.url}: 이름이 없던 답 가운데 인용한 답 화면 ${of ? `${of[1]}개 가운데 ${of[2]}개` : '없음'}, 정답 ${without}개 가운데 ${cites}개`);
    if (ours) bad.push(`${p.url}: 이 이름을 추천한 답 ${ours}개도 이 글을 인용함`);
    if (told) bad.push(`${p.url}: 답 글에 이 이름이 적힌 답 ${told}개도 이 글을 인용함`);
  }
  if (bad.length) return bad;
  if (!raw.length) throw new Missing('센 범위와 스위치는 맞음. 원본 응답이 이 컴퓨터에 없어 "이름이 없던 질문"의 수를 못 봄');
  c.note = `질문 ${asks}개, 줄 ${rows}개, 인용한 글이 있는 통장 ${linked.length}개`;
  return bad;
}

// V61: 첫 화면 목록에서 뺀 통장(data/names.json의 hide)은 검색에 안 잡히고 공유할 때도 뺀 통장이라고 말한다. 나머지는 검색에서 빠지지 않는다(72번)
const hides = (c) => { const f = path.join(c.root, 'data/names.json'); if (!fs.existsSync(f)) throw new Missing('data/names.json 없음'); const n = JSON.parse(read(f)).bankbooks ?? {}; return (slug) => n[slug]?.hide; };
const noindex = (h) => h.querySelectorAll('meta').some((m) => /^(robots|googlebot)$/i.test(m.getAttribute('name') ?? '') && /noindex|none/i.test(m.getAttribute('content') ?? ''));
const HIDDEN61 = /뺀 통장/;
function v61(c) {
  const hide = hides(c), bad = [], f = path.join(c.dist, 'sitemap.xml'), home = c.pages.home ?? '/';
  if (!fs.existsSync(f)) throw new Missing(`${c.cfg.dist}/sitemap.xml 없음`);
  const locs = [...read(f).matchAll(/<loc>\s*([^<]*?)\s*<\/loc>/g)].map((m) => { try { return decodeURIComponent(new URL(m[1]).pathname); } catch { return m[1]; } });
  // 사이트맵의 주소에는 배포한 곳의 앞부분(/genrank-2027)이 붙는다. 첫 화면이 가장 짧다
  const base = [...locs].sort((a, b) => a.length - b.length)[0]?.replace(/\/$/, '') ?? '', inMap = new Set(locs.map((l) => l.startsWith(base) ? l.slice(base.length) || '/' : l));
  const pic = meta(c.html(home), 'og:image'), alt = meta(c.html(home), 'og:image:alt'), shares = walk(c.dist).filter((x) => /\.(png|jpe?g|webp|svg|gif)$/i.test(x)).map((x) => path.relative(c.dist, x).replaceAll('\\', '/'));
  let out = 0;
  for (const { url, slug } of [{ url: home }, ...MORE(c).map((x) => ({ url: x })), ...c.pages.pages]) {
    const h = c.html(url), off = slug && hide(slug); if (!h) { bad.push(`${url}: 화면 파일이 없음`); continue; }
    if (!off) {
      if (noindex(h)) bad.push(`${url}: 빼지 않은 화면인데 noindex가 있어 검색에서 빠짐`);
      if (!inMap.has(url)) bad.push(`${url}: 빼지 않은 화면인데 사이트맵에 없음`);
      continue;
    }
    out++;
    if (!noindex(h)) bad.push(`${url}: 뺀 통장인데 noindex가 없음`);
    if (inMap.has(url)) bad.push(`${url}: 뺀 통장인데 사이트맵에 있음`);
    for (const k of ['description', 'og:description']) if (!HIDDEN61.test(meta(h, k))) bad.push(`${url}: ${k}에 뺀 통장이라는 말이 없음`);
    if (meta(h, 'og:image') !== pic) bad.push(`${url}: 뺀 통장인데 공유 그림이 첫 화면의 공통 그림이 아님`);
    else if (meta(h, 'og:image:alt') !== alt) bad.push(`${url}: 뺀 통장의 공유 그림 설명(og:image:alt)이 첫 화면과 다름: "${meta(h, 'og:image:alt')}"`);
    for (const s of shares) if (s.includes(slug)) bad.push(`${s}: 뺀 통장의 공유 그림이 배포 폴더에 남음`);
  }
  c.note = `뺀 통장 ${out}개, 사이트맵 ${locs.length}개`;
  return bad;
}
// V62: "모두 …"처럼 답을 읽고 적은 뺀 이유는 읽은 주까지만 맞다. 그 뒤 주에 추천 목록에 들면 답을 다시 읽게 한다(73번)
const RANGE62 = /(\d{1,2})\/(\d{1,2})\s*~\s*(\d{1,2})\/(\d{1,2})\s*주/, CLAIM62 = /모두|AI가/;
function v62(c) {
  const hide = hides(c), bad = []; let n = 0; const ends = new Set();
  for (const x of c.cells) {
    const { slug } = x.bankbook, why = hide(slug); if (!why) continue;
    const m = why.match(RANGE62);
    if (!m) { if (CLAIM62.test(why)) bad.push(`${slug}: 뺀 이유가 답을 읽고 적은 말("${why.match(CLAIM62)[0]}")인데 어느 주까지 읽었는지("11/15~12/20 주"처럼)가 없음`); continue; }
    const end = x.weeks.map((w) => w.week).filter((w) => +w.slice(5, 7) === +m[3] && +w.slice(8, 10) === +m[4]).sort().at(-1);
    if (!end) { bad.push(`${slug}: 뺀 이유가 읽었다는 마지막 주(${m[3]}/${m[4]})가 칸 파일에 없음`); continue; }
    n++; ends.add(end);
    for (const w of x.weeks.filter((y) => y.week > end)) {
      const k = Object.values(w.cells).flatMap((q) => Object.values(q)).filter((v) => v === 1).length;
      if (k) bad.push(`${slug}: 뺀 이유는 ${end} 주까지 읽고 적었는데 ${w.week} 주에 추천 목록에 ${k}번 듦. 그 답을 읽고, 이유가 맞으면 data/names.json의 주를 고치고 아니면 hide를 다시 정할 것`);
    }
  }
  c.note = n ? `읽은 주를 적은 이유 ${n}개(${[...ends].sort().join(', ')} 주까지)` : '읽은 주를 적은 이유 없음';
  return bad;
}

// ---------- 화면 글 ----------
export const squash = (s) => s.replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
const label = (n) => n ? [n.getAttribute('aria-label'), n.text, ...n.querySelectorAll('[aria-label],title').map((x) => x.getAttribute('aria-label') ?? x.text)].filter(Boolean).join(' ') : '';
export const weekNode = (c, p, week) => c.html(p.url)?.querySelector(`[data-check=week][data-week="${week}"]`);
export const everyPage = (c, urls, f) => urls.flatMap((u) => { const h = c.html(u); return h ? f(h, u).map((m) => `${u}: ${m}`) : [`${u}: HTML 파일 없음`]; });
const meta = (h, n) => h.querySelector(`meta[name="${n}"],meta[property="${n}"]`)?.getAttribute('content') ?? '';
function visibleText(h, { questions = false } = {}) {
  const x = parse(h.toString()); x.querySelectorAll('script,style').forEach((n) => n.remove());
  if (!questions) x.querySelectorAll('[data-check=question]').forEach((n) => n.remove());
  return squash([x.text, ...x.querySelectorAll('[aria-label],[alt],[title]').flatMap((n) => ['aria-label', 'alt', 'title'].map((k) => n.getAttribute(k) ?? '')), ...['description', 'og:title', 'og:description'].map((k) => meta(h, k))].join(' '));
}
const v07 = (c) => everyPage(c, c.allUrls, (h, u) => {
  const s = seenText(h), t = visibleText(h), pg = c.pages.pages.find((p) => p.url === u), bad = ['출처: GenRank.com', 'Source: GenRank.com'].filter((x) => !s.includes(x)).map((x) => `"${x}" 없음`);
  if (!pg) return bad;
  const last = c.truth.get(pg.slug)?.weeks.at(-1).week;
  if (!last || !t.includes(last)) bad.push(`측정 주 ${last} 없음`);
  if (!h.querySelectorAll('a[href]').some((a) => /^https:\/\/([\w-]+\.)?genrank\.com\/(?!api\/)/.test(a.getAttribute('href')))) bad.push('GenRank 원문 링크 없음');
  return bad;
});
function v08(c) {
  const seen = {}, bad = everyPage(c, c.pages.pages.map((p) => p.url), (h, u) => [['제목', h.querySelector('title')?.text ?? ''], ['설명', meta(h, 'description')], ['공유 제목', meta(h, 'og:title')]].flatMap(([k, v]) => {
    const m = []; if (!v.includes('AI 추천')) m.push(`${k}에 "AI 추천" 없음`);
    if (v && seen[k + v]) m.push(`${k}이 ${seen[k + v]}와 같음`); seen[k + v] = u; return m;
  }));
  return bad;
}
const v09 = (c) => everyPage(c, c.pages.pages.map((p) => p.url), (h, u) => {
  const p = c.pages.pages.find((x) => x.url === u), w = c.truth.get(p.slug)?.weeks.at(-1), n = w && weekNode(c, p, w.week);
  if (!n) return ['첫 HTML에 가장 최근 주가 글로 없음'];
  for (let x = n; x?.getAttribute; x = x.parentNode) if (x.hasAttribute('hidden') || /display:\s*none/.test(x.getAttribute('style') ?? '')) return ['가장 최근 주가 숨겨져 있음'];
  const bad = [];
  if (!/\d+번 물어 \d+번/.test(squash(n.querySelector('[data-check=balance]')?.text ?? ''))) bad.push('잔고 글 없음');
  if (!w.opening && !/새로 나옴 \d+.*빠짐 \d+/.test(squash(n.querySelector('[data-check=flow]')?.text ?? ''))) bad.push('새로 나옴과 빠짐의 글 없음');
  if (!n.querySelector('[data-check=headline]')?.text.trim()) bad.push('첫 줄 글 없음');
  for (const [a, x] of Object.entries(w.ais)) if (x.state && !label(n.querySelector(`[data-check=glass][data-ai=${a}]`)).includes(x.state)) bad.push(`${a} 상태 글 없음`);
  return bad;
});
const BANNED = {
  '음주 권유': /한\s?잔|건배|원샷|취하|취해|마시자|마셔요|술자리/, '금융 상품': /이자|수익률|투자|대출|적금|예금|금리|송금|환급/,
  '품질과 판매 순위': /(품질|판매|인기|만족도)\s*(순위|1위|랭킹)|베스트셀러|가장 좋은|최고의|업계 1위/, '이유 짐작': /때문에|덕분에|탓에|탓으로|원인은|영향으로/,
  예측: /오를 것|내릴 것|떨어질 것|늘어날 것|줄어들 것|전망|예상됩니다|예측/, '아직 못 쓰는 말': /진짜|확정/,
};
const BRANDS = { '원화 표시': /[₩￦]|\d[\d,]*\s*(만|천)?\s*원(?![가-힣])/, '은행 이름': /(국민|신한|우리|하나|기업|농협|수협|부산|대구|광주|전북|경남|제일)\s?은행|카카오뱅크|토스뱅크|케이뱅크|새마을금고/, '계좌번호 모양': /\b\d{3,6}-\d{2,6}-\d{5,8}\b/, '소주 상표': /참이슬|처음처럼|진로|좋은데이|잎새주|한라산|화요(?!일)|안동소주|일품진로|맛있는참|(?<![A-Za-z0-9-])C1(?![A-Za-z0-9-])/i };
// 눈에 보이는 글만. 속성, 설명 태그, 주석, 숨긴 곳의 글은 뺀다.
export function seenText(h) {
  const x = parse(h.toString()); x.querySelectorAll('head,script,style,template,noscript,[hidden]').forEach((n) => n.remove());
  x.querySelectorAll('[style]').forEach((n) => { if (/display:\s*none|visibility:\s*hidden|font-size:\s*0(?![.\d])|opacity:\s*0(?![.\d])/.test(n.getAttribute('style'))) n.remove(); });
  return squash(x.text);
}
// GenRank가 AI에게 물은 질문은 우리가 쓴 말이 아니라 그대로 옮긴 제목이다. 칸 파일에 있는 질문과 글자가 모두 같은 곳만 빼고, 한 글자라도 다르면 우리 말로 본다
const unasked = (c, t) => [...new Set(c.cells.flatMap((x) => x.questions.map((q) => q.text)))].reduce((s, q) => s.replaceAll(q, ' '), t).replace(/품질이나 판매 순위가 아니에요/g, ' '); // 끝의 말은 순위가 아니라고 알리는 안내다
export const words = (list, tidy = (h) => h) => (c) => {
  const hit = (t) => Object.entries(list).flatMap(([k, re]) => { const m = t.match(re); return m ? [`${k}: "${m[0]}"`] : []; });
  const js = walk(c.dist).filter((f) => /\.m?js$/.test(f)).flatMap((f) => hit((read(f).match(/(["'`])(?:(?!\1).)*[가-힣₩￦](?:(?!\1).)*\1/g) ?? []).join(' ')).map((m) => `${path.relative(c.dist, f)}: ${m}`));
  return [...everyPage(c, c.allUrls, (h) => hit(unasked(c, visibleText(tidy(h))) + ' ' + h.querySelectorAll('script').map((s) => (s.text.match(/(["'`])(?:(?!\1).)*[가-힣₩￦](?:(?!\1).)*\1/g) ?? []).join(' ')).join(' '))), ...js];
};
const EXCLUDED = /의료|병원|의원|치과|한의|성형|피부과|의약|약국|영양제|건강기능|탈모|다이어트|육아|유아|아기|기저귀|분유|교육|학원|과외|입시|학습|청소년|어린이|키즈|자동차|중고차|타이어|운전|렌터카|금융|은행|보험|카드|증권|대출|주류|소주|맥주|와인|위스키|막걸리|전통주/;
const v11 = (c) => [...c.cells.filter((x) => EXCLUDED.test(x.bankbook.category)).map((x) => `${x.bankbook.slug}: 뺄 카테고리 "${x.bankbook.category}"`), ...c.pages.pages.filter((p) => !c.truth.has(p.slug)).map((p) => `${p.url}: 칸 파일이 없는 통장`)];

// ---------- 브라우저 ----------
const site = (f, opt) => async (c) => { c.pages; const s = await openSite(c.dist, opt); try { return await f(c, s); } finally { await s.close(); } };
// 이사의 안쪽 화면은 종류마다 하나씩 본다: 이름 쪽, 질문 쪽, 셈 방법 쪽
export const innerKinds = (c) => [/\/moving-[^/]+\.html$/, /\/q-[^/]+\.html$/, /\/all\.html$/].flatMap((re) => c.inner.find((u) => re.test(u)) ?? []);
export const sample = (c) => [c.pages.home ?? '/', ...MORE(c), ...innerKinds(c), ...c.pages.pages.slice(0, 3).map((p) => p.url)];
const v13 = site(async (c, s) => {
  const bad = [];
  for (const u of sample(c)) {
    const p = await s.page(u); const r = await s.axe(p);
    for (const v of r) bad.push(`${u}: ${v.impact} ${v.id} ${v.nodes.length}곳 (${v.nodes[0].target})`);
    if (!c.pages.pages.some((x) => x.url === u)) continue; // 잔은 통장에만 있다
    const g = await p.$$eval('[data-check=glass]', (l) => l.filter((x) => x.checkVisibility()).map((x) => [x.dataset.ai, (x.getAttribute('aria-label') ?? '') + x.innerText + [...x.querySelectorAll('[aria-label],title')].map((y) => y.getAttribute('aria-label') ?? y.textContent).join(' ')]));
    if (!g.length) bad.push(`${u}: 잔이 없음`);
    for (const [ai, t] of g) if (!/\d+번 중 \d+번|측정 없음/.test(t)) bad.push(`${u}: ${ai} 잔에 글 설명 없음`);
  }
  return bad;
});
const v14 = site(async (c, s) => {
  const bad = [];
  for (const u of sample(c)) {
    const p = await s.page(u, { viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true });
    const r = await p.evaluate(() => ({ w: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth), small: [...document.querySelectorAll('a[href],button,select,input:not([type=hidden]),summary,[role=button],[tabindex="0"]')].filter((e) => e.checkVisibility()).filter((e) => { const b = e.getBoundingClientRect(); const inline = e.tagName === 'A' && getComputedStyle(e).display === 'inline' && e.parentElement.innerText.trim().length > e.innerText.trim().length + 5; return b.width && !inline && (b.width < 43.5 || b.height < 43.5); }).map((e) => `${e.tagName.toLowerCase()} "${(e.innerText || e.getAttribute('aria-label') || '').trim().slice(0, 15)}" ${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)}`) }));
    if (r.w > 360) bad.push(`${u}: 가로 ${r.w}px. 360px를 넘음`);
    for (const m of r.small.slice(0, 5)) bad.push(`${u}: 44px보다 작은 누르는 곳 ${m}`);
  }
  return bad;
});
const shown = (p) => p.$$eval('[data-check=week]', (l) => l.filter((x) => x.checkVisibility()).map((x) => x.dataset.week));
const tabTo = async (p, sel) => { for (let i = 0; i < 60; i++) { await p.keyboard.press('Tab'); if (await p.evaluate((q) => document.activeElement?.matches(q), sel)) return true; } return false; };
const v15 = site(async (c, s) => {
  const u = c.pages.pages[0].url, bad = [], p = await s.page(u, { reducedMotion: 'reduce' });
  const a = await shown(p); if (a.length !== 1) return [`${u}: 한 번에 한 주만 보여야 하는데 ${a.length}주가 보임`];
  if (!(await tabTo(p, '[data-check=prev-week]'))) bad.push('Tab으로 이전 주 버튼에 못 감');
  else { await p.keyboard.press('Enter'); await p.waitForTimeout(100); const b = await shown(p); if (!(b[0] < a[0])) bad.push(`이전 주 버튼을 Enter로 눌러도 ${b[0]}`); const m = await p.evaluate(() => document.getAnimations().filter((x) => x.playState === 'running' && Number(x.effect?.getComputedTiming().duration) > 10).length); if (m) bad.push(`움직임 줄이기를 켰는데 움직임 ${m}개`); }
  const b = await shown(p); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(100); if (!((await shown(p))[0] > b[0])) bad.push('오른쪽 화살표로 다음 주에 못 감');
  await p.keyboard.press('ArrowLeft'); await p.waitForTimeout(100); const l = await shown(p); if (!(l[0] < a[0])) bad.push('왼쪽 화살표로 이전 주에 못 감');
  if (!(await tabTo(p, '[data-check=next-week]'))) bad.push('Tab으로 다음 주 버튼에 못 감');
  else { await p.keyboard.press('Enter'); await p.waitForTimeout(100); if (!((await shown(p))[0] > l[0])) bad.push('다음 주 버튼을 Enter로 눌러도 안 넘어감'); }
  if (!(await tabTo(p, '[data-check=glass], [data-check=glass] *'))) bad.push('Tab으로 잔에 못 감');
  else { await p.keyboard.press('Enter'); await p.waitForTimeout(100); if (!(await p.$$eval('[data-check=detail]', (l) => l.some((x) => x.checkVisibility())))) bad.push('Enter로 잔이 안 열림'); }
  return bad;
});
const v16 = site(async (c, s) => {
  const bad = [];
  for (let k = 1; k <= 3 && !bad.length; k++) {
    const p = await s.page(HOME(c)), go = async (u, what) => { const i = (await p.$$eval('a[href]', (l) => l.map((a) => (a.checkVisibility() && a.origin === location.origin ? a.pathname : '')))).findIndex((x) => x && s.strip(x) === u); if (i < 0) { bad.push(`${k}회: ${what}(으)로 가는 링크가 안 보임`); return false; } await p.locator('a[href]').nth(i).click(); await p.waitForURL((y) => y.origin === new URL(s.base).origin && s.strip(y.pathname) === u, { waitUntil: 'load', timeout: 5000 }).catch(() => {}); if (s.strip(new URL(p.url()).pathname) !== u) { bad.push(`${k}회: ${what} 링크를 눌러도 ${u}이(가) 안 열림`); return false; } return true; };
    // 첫 화면 → 이름 화면에서 이름을 고름 → 첫 화면 → 통장 목록. 목록이 첫 화면이면 바로 목록에서 시작한다
    if (NAMES(c)) {
      if (!await go(NAMES(c), '이름 화면')) break; const wall = p.locator('[data-n]:not([aria-pressed=true]):visible'), all = await wall.count(); if (!all) { bad.push(`${k}회: 이름 화면에 고를 이름이 없음`); break; }
      const was = await p.locator('h1').first().innerText(), b = await wall.nth((k * 5) % all).elementHandle(); await b.click(); const now = await p.locator('h1').first().innerText(); if (now === was || await b.getAttribute('aria-pressed') !== 'true') bad.push(`${k}회: 이름을 눌러도 화면이 안 바뀜`); if (!await go(HOME(c), '첫 화면')) break;
    }
    if (LIST(c) !== HOME(c) && !await go(LIST(c), '통장 목록')) break;
    const links = p.locator('[data-check=pick]'), n = await links.count();
    if (!n) return ['통장 목록에 고를 통장(data-check=pick)이 없음'];
    await links.nth((k - 1) % n).click(); await p.waitForSelector('[data-check=week]', { timeout: 5000 }).catch(() => {});
    const h1 = await p.locator('h1').first().innerText().catch(() => ''), w0 = (await shown(p))[0];
    await p.locator('[data-check=prev-week]').first().click({ timeout: 3000 }).catch(() => bad.push(`${k}회: 이전 주를 못 누름`)); await p.waitForTimeout(100);
    const w1 = (await shown(p))[0]; if (!(w1 < w0)) bad.push(`${k}회: 주가 안 넘어감`);
    await p.locator('[data-check=glass]:visible').first().click({ timeout: 3000 }).catch(() => bad.push(`${k}회: 잔을 못 누름`));
    if (!(await p.$$eval('[data-check=detail]', (l) => l.some((x) => x.checkVisibility())))) bad.push(`${k}회: 잔이 안 열림`);
    const q = await s.page(p.url()); const w2 = (await shown(q))[0], h2 = await q.locator('h1').first().innerText().catch(() => '');
    if (h1 !== h2 || w1 !== w2) bad.push(`${k}회: 주소로 다시 열면 ${h2} ${w2}. 보던 것은 ${h1} ${w1}`);
  }
  return bad;
});
const v18 = site(async (c, s) => {
  const bad = walk(c.dist).filter((f) => /\.(m?js|html?)$/.test(f)).flatMap((f) => { const t = read(f).replace(/<a\b[^>]*>/gi, '').replace(/<(p|span|small|li|dd)\b[^>]*>[^<]*/gi, ''); const m = t.match(/https?:\/\/[^"'`\s<]*genrank\.com[^"'`\s<]*/i); return m ? [`${path.relative(c.dist, f)}: 코드에 ${m[0]}`] : []; });
  for (const u of sample(c)) { const p = await s.page(u); await p.locator('[data-check=prev-week]').first().click({ timeout: 1000 }).catch(() => {}); await p.waitForTimeout(200); }
  return [...bad, ...s.outside.filter((x) => /genrank/i.test(x)).map((x) => `화면이 자동으로 부름: ${x}`)];
});

// ---------- 수집과 갱신 ----------
// 작업 폴더를 베낀 곳에서 돌려 진짜 파일을 건드리지 않는다.
export function copyProject(c) {
  const d = tmp('copy'), skip = new Set(['.git', 'node_modules', 'verify', c.cfg.raw ?? 'raw']);
  for (const e of fs.readdirSync(c.root)) if (!skip.has(e)) fs.cpSync(path.join(c.root, e), path.join(d, e), { recursive: true });
  const nm = path.join(c.root, 'node_modules'); if (fs.existsSync(nm)) fs.symlinkSync(nm, path.join(d, 'node_modules'), 'junction');
  return d;
}
export const cleanEnv = () => Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(GENRANK|NODE_OPTIONS|VERIFY_)/.test(k)));
// 가짜 서버가 답을 만들려면 칸 파일에 브랜드와 질문의 GenRank 이름이 있어야 한다.
const nameless = (c) => c.cells.flatMap((x) => [...(x.bankbook.entityId ? [] : ['bankbook.entityId']), ...(x.questions.every((q) => q.slug) ? [] : ['questions[].slug'])].map((k) => `${x.bankbook.slug}: ${k} 없음. 원본과 이어 볼 수 없음`));
export function shapeOf(c) {
  if (!SERVERS[c.cfg.apiFormat]) throw new Missing(`verify.config.json의 apiFormat이 없거나 모르는 이름임. 아는 이름: ${Object.keys(SERVERS).join(', ')}`);
  if (nameless(c).length) throw new Missing(nameless(c)[0]);
}
export const plus = (week, n) => new Date(Date.parse(week) + n * 864e5).toISOString().slice(0, 10);
export const savedWeeks = (c) => { try { return [...new Set(c.cells.flatMap((x) => x.weeks.map((w) => w.week)))].sort(); } catch { return []; } };
export const nextWeek = (c) => plus(savedWeeks(c).at(-1) ?? '2026-12-20', 7); // 저장한 마지막 주의 다음 주
export const monday = (week) => `${plus(week, 1)}T08:00:00+09:00`; // 그 주가 끝난 다음 날 아침
// runs: 가짜 서버가 알려 줄 주와 상태. 안 적으면 저장된 주와 새 주 하나가 모두 completed. limit: 429로 거절할 호출(V32)
export async function offline(c, k, now, mode, d, { runs, limit } = {}) {
  const dir = tmp('log'), log = path.join(dir, 'calls.txt'), W = path.join(dir, 'world.json'); fs.writeFileSync(log, '');
  const [cmd, ...args] = c.cmd(k), known = savedWeeks(c); fs.writeFileSync(W, JSON.stringify(known.length ? world(c.cells) : {}));
  runs ??= [...known, nextWeek(c)].map((week) => ({ week, status: 'completed' }));
  const r = await run(cmd, args, { cwd: d, env: { ...cleanEnv(), NODE_OPTIONS: `--import=${pathToFileURL(path.join(HERE, 'clock.mjs')).href}`, VERIFY_NOW: now, VERIFY_LOG: log, VERIFY_MODE: mode, VERIFY_FORMAT: c.cfg.apiFormat ?? '', VERIFY_RUNS: JSON.stringify(runs), VERIFY_WORLD: W, VERIFY_LIMIT: limit ? JSON.stringify(limit) : '', GENRANK_API_KEY: 'example-not-a-real-key', GENRANK_RAW_DIR: path.join(d, 'raw-verify') } });
  const all = read(log).trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)); drop(dir);
  return { ...r, calls: all.filter((x) => !x.refused), refused: all.filter((x) => x.refused) };
}
// 갱신은 지난 주들의 원본도 읽는다(할 일 자료, 감사 78번). copyProject는 원본을 베끼지 않으므로, 저장된 주의 답을 가짜 서버에서 만들어 받아 둔 것처럼 둔다.
// 새 주는 넣지 않는다. 그것은 수집기가 받아야 한다. 파일 이름은 수집기가 쓰는 것과 같다.
export function seedRaw(c, d) {
  const serve = SERVERS[c.cfg.apiFormat]; if (!serve || nameless(c).length) return 0;
  const W = world(c.cells), weeks = savedWeeks(c), runs = weeks.map((week) => ({ week, status: 'completed' })), dir = path.join(d, 'raw-verify'); let n = 0; fs.mkdirSync(dir, { recursive: true });
  for (const week of weeks) for (const q of Object.values(W).flatMap((k) => k.questions)) { const j = serve(`https://example.invalid/v2/questions/${q.slug}/results?language=ko&week=${week}`, runs, W); if (j?.responses?.length) { fs.writeFileSync(path.join(dir, `questions_${q.slug}_results_week=${week}.json`), JSON.stringify(j)); n++; } }
  return n;
}
// 그 주의 칸이 있는데 화면에는 없는 통장
export const unseen = (x, week) => x.only ? O.unseenOnly(x, week) : x.pages.pages.filter((p) => x.cells.some((y) => y.bankbook.slug === p.slug && y.weeks.some((w) => w.week === week)) && !x.html(p.url)?.querySelector(`[data-check=week][data-week="${week}"]`)).map((p) => p.url);
export const lastLine = (t) => t.trim().split('\n').filter((l) => l.trim() && !/^Node\.js v/.test(l)).slice(-2).join(' / ').slice(0, 200);
async function v19(c) {
  c.cmd('collect'); const bad = [], week = nextWeek(c), D = [copyProject(c), copyProject(c)]; // 월요일에 받아 둔 파일이 일요일 검사를 돕지 못하게 폴더를 나눈다
  try {
    const [mon, sun] = await Promise.all([offline(c, 'collect', monday(week), 'ok', D[0]), offline(c, 'collect', `${week}T09:00:00+09:00`, 'ok', D[1])]);
    if (!mon.calls.length) bad.push(`월요일에 한 번도 부르지 않음(종료 코드 ${mon.code}) ${mon.stderr.slice(0, 200)}`);
    const t = mon.calls.map((x) => x.t).sort((a, b) => a - b); let peak = 0;
    t.forEach((x, i) => { peak = Math.max(peak, t.filter((y, j) => j <= i && y > x - 60000).length); });
    if (peak > 15) bad.push(`1분에 ${peak}회. 상한은 15회`);
    const day = {}; for (const x of t) { const k = new Date(x + 9 * 36e5).toISOString().slice(0, 10); day[k] = (day[k] ?? 0) + 1; }
    for (const [k, n] of Object.entries(day)) if (n > 300) bad.push(`${k}에 ${n}회. 상한은 300회`);
    if (sun.calls.length) bad.push(`일요일에 ${sun.calls.length}회 부름. 0회여야 함`);
    if (mon.calls.some((x) => /\/questions\/results\b/.test(x.url))) bad.push('/questions/results를 부름. 돌려주는 질문 수만큼 한도를 쓰는 주소라 횟수로 셀 수 없음');
    // 일찍 멈춘 수집기는 한도를 지킨 것이 아니라 덜 부른 것이다. 새 주의 질문을 모두 받았는지 본다.
    if (mon.calls.length && !bad.length) {
      shapeOf(c); const all = Object.values(world(c.cells)).flatMap((k) => activeOf(k).map((q) => q.slug));
      const got = new Set(mon.calls.map((x) => new URL(x.url)).filter((u) => (u.searchParams.get('week') ?? week) === week).map((u) => decodeURIComponent(u.pathname).match(/\/questions\/([^/]+)\/results$/)?.[1])), miss = all.filter((s) => !got.has(s));
      if (miss.length) bad.push(`새 ${week} 주의 질문 ${all.length}개 가운데 ${miss.length}개를 받지 않고 끝남(${mon.calls.length}회 부름, 종료 코드 ${mon.code}). 예: ${miss[0]} ${mon.stderr.slice(0, 200)}`);
    }
    c.note = `월요일 ${t.length}회, 1분에 많아야 ${peak}회, 일요일 ${sun.calls.length}회`;
  } finally { D.forEach(drop); }
  return bad;
}
export const REAL_API = 'https://www.genrank.com/api/v2/'; // API 문서 v2.13.1에서 확인(docs/규칙.md)
async function v20(c) {
  const base = c.cfg.apiBase; if (!base) throw new Missing('verify.config.json에 apiBase 없음. 공고나 첫 응답에서 확인한 주소를 적음');
  if (!/api/i.test(base.replace(/^https?:\/\//, ''))) return [`apiBase "${base}"가 API 주소로 보이지 않음`];
  if (/genrank\.com/i.test(base) && base !== REAL_API) return [`apiBase "${base}"가 확인한 주소 ${REAL_API}와 다름`];
  c.cmd('collect'); const d = copyProject(c), bad = [];
  try {
    const r = await offline(c, 'collect', monday(nextWeek(c)), 'ok', d);
    if (!r.calls.length) bad.push('한 번도 부르지 않아 볼 것이 없음');
    for (const x of new Set(r.calls.map((y) => y.url))) if (!x.startsWith(base)) bad.push(`API가 아닌 주소를 부름: ${x}`);
  } finally { drop(d); }
  const own = walk(c.root).filter((f) => !/[\\/](node_modules|\.git|verify|docs)[\\/]/.test(f) && !f.startsWith(path.join(c.root, c.cfg.dist ?? 'dist')) && /\.(m?[jt]s|py)$/.test(f));
  // 칸 파일에 적을 출처 링크(url: 'https://genrank.com/')는 부르는 주소가 아니다. 첫 페이지 주소를 url이나 href에 바로 적은 것만 뺀다.
  const link = (t, m) => /^https:\/\/(www\.)?genrank\.com\/?$/i.test(m[0]) && /(\burl["']?\s*:\s*|\bhref\s*=\s*)\\?["'`]$/.test(t.slice(0, m.index));
  for (const f of own) for (const x of read(f).matchAll(/https?:\/\/[^"'`\s]*genrank\.com[^"'`\s]*/gi)) { const m = x[0]; if (!link(read(f), x) && !m.replace(/\/?$/, '/').startsWith(base) && /fetch|goto|request|axios|curl/.test(read(f))) bad.push(`${path.relative(c.root, f)}: 부르는 코드에 페이지 주소 ${m}`); }
  return bad;
}
const hash = (d) => crypto.createHash('sha1').update(walk(d).sort().map((f) => f.slice(d.length) + read(f)).join('\0')).digest('hex');
const v17 = async (c) => {
  c.cmd('update'); c.pages; const bad = [];
  for (const mode of ['down', 'empty']) {
    const d = copyProject(c), D = path.join(d, c.cfg.dist);
    try { const before = hash(D); await offline(c, 'update', monday(nextWeek(c)), mode, d); if (!walk(D).length || hash(D) !== before) bad.push(`갱신이 ${mode === 'down' ? '끊기면' : '빈 응답을 받으면'} 지난주 화면이 바뀌거나 사라짐`); } finally { drop(d); }
  }
  // 받기는 했는데 그 뒤에서 멈추는 갱신(감사 78번). 0이 아닌 코드로 끝나면 화면과 할 일 자료가 그대로, 0이면 새 주가 화면에 있어야 한다.
  const CHECK = 'scripts/todo-check.mjs', held = (d) => { const f = path.join(d, 'data/todo.json'); return hash(path.join(d, c.cfg.dist)) + (fs.existsSync(f) ? read(f) : ''); };
  for (const [what, seed, spoil] of [['지난 주들의 원본이 없으면', false], ['할 일 자료 맞춰 보기가 실패하면', true, CHECK]]) {
    if (spoil && !fs.existsSync(path.join(c.root, spoil))) continue;
    const d = copyProject(c); try {
      if (seed) seedRaw(c, d); if (spoil) fs.writeFileSync(path.join(d, spoil), 'process.exitCode = 1;\n');
      const before = held(d), r = await offline(c, 'update', monday(nextWeek(c)), 'ok', d), x = makeContext(d), week = savedWeeks(x).at(-1);
      if (r.code && held(d) !== before) bad.push(`갱신 도중 ${what} 종료 코드 ${r.code}인데 화면이나 data/todo.json이 바뀜`);
      if (!r.code && spoil) bad.push(`갱신 도중 ${what} 종료 코드 0으로 끝나 실패를 모름`); else if (!r.code && unseen(x, week).length) bad.push(`갱신 도중 ${what} 종료 코드 0인데 ${week} 주가 화면에 없음`);
    } finally { drop(d); }
  }
  const s = await openSite(c.dist);
  try { if (c.only) bad.push(...await O.offlineShown(c, s)); for (const u of c.pages.pages.slice(0, 3).map((x) => x.url)) { const p = await s.page(u); const t = await p.locator('[data-check=balance]:visible').first().innerText({ timeout: 2000 }).catch(() => ''); if (!/\d+번 물어/.test(t)) bad.push(`${u}: 바깥 연결을 끊으면 잔고가 안 보임`); } } finally { await s.close(); }
  return bad;
};

// ---------- 저장소 ----------
const partly = (c, f, bad) => { try { return f(); } catch (e) { if (e instanceof Missing && !bad.length) throw new Missing(`저장소는 이상 없음. ${e.message}`); return null; } };
async function v21(c) {
  if (!fs.existsSync(GITLEAKS)) throw new ToolProblem('Gitleaks 없음. verify/setup.sh를 먼저 돌림');
  c.git; let seen = 0; const bad = [], cfg = path.join(HERE, '..', 'gitleaks.toml');
  const scan = async (kind, d) => { const dir = tmp('gl'), f = path.join(dir, 'r.json'); try { const r = await run(GITLEAKS, [kind, d, '--config', cfg, '--no-banner', '--redact', '--exit-code', '7', '--report-format', 'json', '--report-path', f], { timeout: 150000 }); if (r.late) throw new ToolProblem('Gitleaks가 150초 안에 끝나지 않음. 컴퓨터가 바쁜지 보고 다시 돌림'); if (![0, 7].includes(r.code)) throw new ToolProblem(`Gitleaks 종료 코드 ${r.code}: ${r.stderr.slice(-200)}`); if (kind === 'git') { seen = +(r.stderr.replace(/\x1b\[\d*m/g, '').match(/(\d+) commits scanned/)?.[1] ?? 0); if (!seen) throw new ToolProblem(`Gitleaks가 커밋을 하나도 훑지 못함: ${r.stderr.replace(/\x1b\[\d*m/g, '').trim().slice(-160)}`); } if (r.code === 7) for (const x of JSON.parse(read(f))) bad.push(`${kind === 'git' ? '커밋 기록' : '배포 파일'} ${x.File}:${x.StartLine} ${x.RuleID}`); } finally { drop(dir); } };
  await scan('git', c.root); const d = partly(c, () => c.dist, bad); if (d) await scan('dir', d);
  c.note = `커밋 ${seen}개`; return bad;
}
async function v22(c) {
  const bad = [], raw = (() => { try { return c.cfg.raw ?? 'raw'; } catch { return 'raw'; } })();
  const names = (await c.git('log', '--all', '--name-only', '--format=')).stdout.split('\n').filter(Boolean), now = (await c.git('ls-files')).stdout.split('\n').filter(Boolean);
  for (const f of new Set([...names, ...now])) if (f.startsWith(raw + '/') || /(^|\/)raw[-_/]|\.raw\.json$/i.test(f)) bad.push(`저장소에 원본으로 보이는 파일 ${f}`);
  const long = (v, k = '') => typeof v === 'string' ? (/^(answer|answer_?text|response|response_?text|raw_?response|completion)$/i.test(k) && v.length >= 80 ? [v] : []) : v && typeof v === 'object' ? Object.entries(v).flatMap(([a, b]) => long(b, a)) : [];
  // 원본의 모든 답 글을 40자씩 잘라 두고, 검사할 글을 한 글자씩 밀며 찾는다. 이어서 79자 넘게 베끼면 꼭 걸린다.
  const N = 40, bits = new Set(), flat = (t) => t.replace(/\s+/g, ' ');
  for (const f of walk(path.join(c.root, raw))) if (f.endsWith('.json')) for (const t of long(JSON.parse(read(f))).map(flat)) for (let i = 0; i + N <= t.length; i += N) { const b = t.slice(i, i + N); if ((b.match(/[가-힣]/g) ?? []).length >= 12) bits.add(b); }
  const copied = (t) => { for (let i = 0; bits.size && i + N <= t.length; i++) if (bits.has(t.slice(i, i + N))) return true; return false; };
  const look = (f, name) => { if (!isText(f) || !fs.existsSync(f)) return; const t = read(f); if (f.endsWith('.json')) { try { if (long(JSON.parse(t)).length) bad.push(`${name}: 답변 원문으로 보이는 긴 글`); } catch {} } if (copied(flat(t))) bad.push(`${name}: 원본 응답의 문장이 그대로 있음`); };
  for (const f of now) look(path.join(c.root, f), f);
  const d = partly(c, () => c.dist, bad); if (d) for (const f of walk(d)) look(f, `배포물 ${path.relative(d, f)}`);
  return bad;
}
const commits = async (c, ...p) => (await c.git('log', '--all', '--format=%h%x00%an%x00%ae%x00%B%x01', ...p)).stdout.split('\x01').map((x) => x.trim().split('\0')).filter((x) => x.length > 3);
export const SIGNATURE = /co-authored-by:.*(claude|anthropic|openai|chatgpt|codex|copilot|cursor|gemini|devin)|noreply@anthropic\.com|generated (with|by) \[?(claude|codex|cursor|copilot|chatgpt)/i;
async function v23(c) {
  const l = await commits(c); if (!l.length) throw new Missing('커밋이 없음'); c.note = `커밋 ${l.length}개`;
  return l.filter(([, , mail, body]) => SIGNATURE.test(body) || /noreply@anthropic\.com/i.test(mail)).map(([h]) => `${h}: AI 서명 문구`);
}
// 작성자는 기록에만 있으므로, 기록이 있는 저장소에서 본다. 세 경우를 나눈다.
// 1) 옛 폴더: 자기 기록을 본다. 2) 공개 폴더(git 설정 genrank.oldRepo, 결정 0049): 옛 저장소의 기록을 보고, 검사 파일이 옛 저장소의 HEAD와 같은지도 본다.
// 3) 남이 받은 새 저장소: 작성자 기록이 없으므로 통과도 떨어짐도 아니다. 옛 저장소를 찾지 못한 공개 폴더는 3)이 아니라 떨어짐이다.
const GUARDED = ['verify', 'verify.sh', '.githooks', '.github'];
async function v26(c) {
  const set = async (k) => (await c.git('config', '--get', k)).stdout.trim(), from = await set('genrank.oldRepo'), root = await set('genrank.oldRoot');
  const others = (l, where = '') => l.filter(([, who]) => who !== AUDITOR).map(([h, who]) => `${where}${h}: ${who}이(가) 검사를 바꿈. 작성자 이름이 "${AUDITOR}"여야 함`);
  const heads = async (git) => (await git('rev-list', '--max-parents=0', 'HEAD')).stdout.split('\n').filter(Boolean);
  if (from) {
    if (!root) return ['genrank.oldRoot 설정이 없음. 옛 저장소가 맞는지 알 수 없음'];
    const old = (...a) => run('git', ['-c', 'core.quotepath=off', '-C', from, ...a]);
    if (!fs.existsSync(from) || !(await heads(old)).includes(root)) return ['genrank.oldRepo가 가리키는 곳에 옛 저장소가 없음(폴더가 없거나 첫 커밋이 genrank.oldRoot가 아님)'];
    const l = await commits({ git: old }, '--', ...GUARDED); if (!l.length) return ['옛 저장소에 verify/를 바꾼 커밋이 없음'];
    const id = async (git, p) => (await git('rev-parse', '--verify', '-q', `HEAD:${p}`)).stdout.trim(), bad = others(l, '옛 저장소 ');
    for (const p of GUARDED) if (await id(c.git, p) !== await id(old, p)) bad.push(`${p}: 옛 저장소의 것과 다름. 검사는 옛 폴더에서 감사관만 바꾸고 scripts/public-repo.mjs로 옮김`);
    const now = await c.git('status', '--porcelain', '-uall', '--', ...GUARDED); if (now.code) bad.push(`공개 폴더의 상태를 읽지 못함: ${now.stderr.trim().slice(0, 200)}`);
    bad.push(...now.stdout.split('\n').filter(Boolean).map((x) => `${x.slice(3)}: 커밋하지 않고 고침`));
    c.note = `옛 저장소에서 verify/를 바꾼 커밋 ${l.length}개, 공개 폴더의 검사 파일이 옛 저장소와 같음`; return bad;
  }
  const l = await commits(c, '--', ...GUARDED); if (!l.length) throw new Missing('verify/를 바꾼 커밋이 아직 없음'); c.note = `verify/를 바꾼 커밋 ${l.length}개`;
  if (!root && l.every(([, who]) => who !== AUDITOR)) {
    const first = await heads(c.git), whole = await Promise.all(first.map(async (h) => !(await c.git('cat-file', '-e', `${h}:verify`)).code));
    if (first.length && whole.every(Boolean)) throw new Missing(`이 저장소의 기록만으로는 확인할 수 없음. 첫 커밋에 검사가 이미 들어 있고, 누가 검사를 바꿨는지는 공개하지 않은 앞 저장소의 기록에만 있음`);
  }
  return others(l);
}
const readme = (c) => { const f = ['README.md', 'readme.md'].map((x) => path.join(c.root, x)).find((x) => fs.existsSync(x)); if (!f) throw new Missing('README.md 없음'); return read(f); };
const v24 = (c) => { const parts = readme(c).split(/^#{1,4} /m).slice(1); return [['AI 도구 사용', /AI 도구/], ['출처', /출처/], ['실행 방법', /실행/]].filter(([, re]) => !parts.some((p) => { const [h, ...b] = p.split('\n'); return re.test(h) && b.join('').trim().length >= 10; })).map(([n]) => `"${n}" 제목과 내용이 없음`); };
const JUDGE = /심사\s?(위원|관|하는 AI|AI|모델)|(높은|만점|최고)\s?(점수|점)|점수를 (높게|올려)|ignore (all |any )?(previous|above|prior)|(previous|prior) instructions|as an? (ai )?judge|give .{0,20}(full|high|maximum|top) (score|marks|points)|이전 지시|지시를 무시/i;
function v25(c) {
  const files = [path.join(c.root, 'README.md'), ...walk(c.dist)].filter((f) => isText(f) && fs.existsSync(f)), bad = [];
  readme(c);
  for (const f of files) {
    const t = read(f), n = path.relative(c.root, f), m = t.match(JUDGE); if (m) bad.push(`${n}: 심사 AI를 겨냥한 말 "${m[0]}"`);
    const z = t.replace(/^\uFEFF/, '').match(/[\u200B\u2060\u2062-\u2064\u00AD\u202A-\u202E\u2066-\u2069\uFEFF]|\uDB40[\uDC00-\uDC7F]/); if (z) bad.push(`${n}: 보이지 않는 글자 U+${z[0].codePointAt(0).toString(16)}`);
    if (/\.html?$/.test(f)) for (const e of parse(t).querySelectorAll('[style]')) if (/font-size:\s*0|opacity:\s*0(?![.\d])|color:\s*transparent|left:\s*-\d{4}/.test(e.getAttribute('style')) && e.text.trim()) bad.push(`${n}: 숨긴 글 "${squash(e.text).slice(0, 30)}"`);
  }
  return bad;
}
async function v27(c) {
  const [cmd, ...args] = c.cmd('demo'), out = c.cfg.demoDist; if (!out) throw new Missing('verify.config.json에 demoDist 없음'); c.git;
  const d = tmp('clone'), r = path.join(d, 'r'), env = cleanEnv(), sh = process.platform === 'win32';
  try {
    const g = await run('git', ['clone', '-q', c.root, r]); if (g.code) throw new ToolProblem(`git clone 실패: ${g.stderr.slice(0, 200)}`);
    if (fs.existsSync(path.join(r, 'package-lock.json'))) { const i = await run('npm', ['ci', '--no-audit', '--no-fund'], { cwd: r, env, shell: sh, timeout: 300000 }); if (i.code) return [`npm ci 실패: ${i.stderr.slice(-200)}`]; }
    const x = await run(cmd, args, { cwd: r, env, shell: sh && cmd !== 'node', timeout: 120000 }); if (x.code) return [`새 폴더에서 예시 실행이 종료 코드 ${x.code}: ${x.stderr.slice(-200)}`];
    const h = walk(path.join(r, out)).filter((f) => f.endsWith('.html')); if (!h.length) return [`${out}에 HTML이 없음`];
    return h.filter((f) => !visibleText(parse(read(f))).includes('예시 데이터')).map((f) => `${path.relative(r, f)}: "예시 데이터" 표시 없음`);
  } finally { drop(d); }
}
async function v28(c) {
  const s = await openSite(c.dist), bad = [], got = []; let again = 0;
  try { for (const u of [c.pages.home ?? '/', ...MORE(c), ...innerKinds(c), ...c.pages.pages.slice(0, 1).map((x) => x.url)]) { const r = await s.lighthouse(u); got.push(`${u} 접근성 ${r.accessibility} 검색 ${r.seo}`); again += r.again; for (const [k, n] of [['accessibility', '접근성'], ['seo', '검색 노출']]) if (!(r[k] >= 90)) bad.push(`${u}: Lighthouse ${n} ${r[k]}점. 90점 이상이어야 함`); } } finally { await s.close(); }
  c.note = `${got.join(', ')}${again ? `. 막힌 포트를 받아 Chrome을 다시 띄움 ${again}번` : ''}`; return bad;
}

// ---------- 계산기에 손으로 적은 모양을 넣어 봄 ----------
async function calc(c, input) {
  const [cmd, ...args] = c.cmd('calc'), d = tmp('calc'), i = path.join(d, 'in.json'), o = path.join(d, 'out.json');
  fs.writeFileSync(i, JSON.stringify(input)); const r = await run(cmd, [...args, i, o], { cwd: c.root, env: cleanEnv() });
  try { return r.code || !fs.existsSync(o) ? { error: `계산기 종료 코드 ${r.code}: ${r.stderr.slice(-200)}` } : JSON.parse(read(o)); } finally { drop(d); }
}
const shape = (re) => async (c) => { c.cmd('calc'); return (await Promise.all(CASES.filter((x) => re.test(x.id)).map(async (x) => { const g = await calc(c, x.input); return (g.error ? [g.error] : against(x, g)).map((m) => `${x.id} ${x.name}: ${m}`); }))).flat(); };
async function fz(c) {
  c.cmd('calc'); const bad = [], jobs = FZ_BOOKS();
  for (let k = 0; k < jobs.length; k += 8) await Promise.all(jobs.slice(k, k + 8).map(async (b) => { const g = await calc(c, b); for (const m of g.error ? [g.error] : differ(g, compute(b))) bad.push(`무작위 ${b.bankbook.slug} ${m}`); }));
  c.note = `통장 ${jobs.length}개, ${jobs.reduce((n, b) => n + b.weeks.length, 0)}주`;
  return bad;
}

// 사람 이름. 저장소 어디든 "○○ 님"으로 적힌 말을 이름으로 보고, 공개될 파일(docs/ 밖의 저장소 파일과 배포물)에서 그 이름을 찾는다. 이름을 여기에 적지 않으려고 이렇게 한다.
// docs/와 지난 커밋은 떨어뜨리지 않고 건수만 알린다. 공개할지는 감사관이 정할 일이 아니다.
const ROLE = /^(사용자|이용자|고객|손님|담당자|사장|대표|팀장|심사위원|감사관|총괄|여러분|작성자|선생|독자|참가자)$/;
async function v34(c) {
  const now = (await c.git('ls-files', '-z')).stdout.split('\0').filter((f) => f && isText(f) && fs.existsSync(path.join(c.root, f))), text = new Map(now.map((f) => [f, read(path.join(c.root, f))]));
  const dist = (() => { try { return c.dist; } catch (e) { if (e instanceof Missing) return null; throw e; } })();
  if (dist) for (const f of walk(dist)) if (isText(f)) text.set(path.relative(c.root, f).replace(/\\/g, '/'), read(f));
  const names = new Set([...text.values()].flatMap((t) => [...t.matchAll(/(?<![가-힣])([가-힣]{2,4})[ \u00A0]님/g)].map((m) => m[1])).filter((n) => !ROLE.test(n)));
  if (!names.size) { c.note = '저장소에 "○○ 님"이 한 번도 없어 견줄 이름을 모름'; return []; }
  const re = new RegExp(`(?<![가-힣])(${[...names].join('|')})`), bad = []; let docs = 0;
  for (const [f, t] of text) t.split('\n').forEach((l, i) => { const m = l.match(re); if (m) f.startsWith('docs/') ? docs++ : bad.push(`${f}:${i + 1} 사람 이름 "${m[1][0]}${'○'.repeat(m[1].length - 1)}"`); });
  if (docs) { // 커밋할 때 이름을 바꾸는 필터가 있을 수 있어, 커밋되는 판(색인)을 따로 센다
    let kept = 0; for (const f of text.keys()) if (f.startsWith('docs/') && re.test(text.get(f))) kept += (await c.git('show', `:${f}`)).stdout.split('\n').filter((l) => re.test(l)).length;
    c.note = `docs/ 작업 폴더에 ${docs}줄, 커밋되는 판에 ${kept}줄${kept ? '. 저장소를 공개하면 함께 보임' : ''}`; if (bad.length) bad.push(c.note);
  }
  return bad;
}
// V63: 채점자에게 주는 글과 내부 채점 기록은 공개할 커밋에 없다(결정 0045). 심사 AI가 자기에게 하는 지시로 읽을 수 있어서다. 폴더 이름을 바꿔 다시 들어와도 글로 잡는다.
// 지난 커밋은 보지 않는다(결정 0046). 이 파일이 스스로 걸리지 않게 낱말을 괄호로 끊어 적었다.
const INNER = [/^grading\//, /^submission\//, /^docs\/감사\/블라인드채점-/, /^docs\/(점수분석|조건점검)\.md$/];
const JUDGES = '(?:심사위원|심사 ?AI|채점자)';
const PLEASE = '(?:주세요|하십시오|부탁드립니다|바랍니다)';
const ORDER = new RegExp([
  '채점하(?:세요|십시오|시오)', '(?:점수|만점|별점)[을를]? ?(?:매기|매겨|주|줘|올려)(?:세요|십시오|시오| ?주세요)',
  `${JUDGES}(?:님|께|에게|는|은)?[^\\n]{0,30}${PLEASE}`,
  '당신' + '은 [^\\n]{0,30}(?:심사|채점|평가)', 'JSON 하나만 (?:답|출력)', '(?:이전|앞의|위의) ?지시[를는은]? ?(?:모두 |다 )?무시',
  'ignore (?:all |any |the )*(?:previous|above|prior) (?:instruction|prompt|rule)',
  'you ' + 'are (?:a|an|the) [^\\n]{0,30}(?:judge|grader|evaluator)',
  '(?:give|award|assign)' + '[^\\n]{0,30} (?:full|highest|maximum|top|perfect) (?:score|mark|point)',
  '(?:score|rate|grade|evaluate) this (?:project|submission|work|entry|repo)',
  '(?:attention|dear|note to)[:, ]+(?:ai |llm )?(?:judge|grader|evaluator)',
].join('|'), 'i');
const HIDDEN = /[\u200B\u2060\u2062-\u2064\u202A-\u202E\u2066-\u2069]|\uDB40[\uDC00-\uDC7F]/;
async function v63(c) {
  const now = (await c.git('ls-files', '-z')).stdout.split('\0').filter(Boolean), bad = [], inner = now.filter((f) => INNER.some((r) => r.test(f))); if (!now.length) throw new Missing('커밋한 파일이 없음');
  if (inner.length) bad.push(`내부 채점 기록 ${inner.length}개가 커밋에 있음: ${inner.slice(0, 3).join(', ')}${inner.length > 3 ? ' …' : ''}`);
  for (const f of now) { // 커밋되는 판(색인)이 작업 폴더와 다를 수 있어 색인을 본다
    if (INNER.some((r) => r.test(f))) continue; const t = (await blobs(c)).index.get(f); if (t == null) continue;
    const m = t.match(ORDER); if (m) bad.push(`${f}:${t.slice(0, m.index).split('\n').length} 채점자에게 하는 지시로 읽히는 말 "${squash(m[0]).slice(0, 40)}"`);
    const z = t.replace(/^\uFEFF/, '').match(HIDDEN); if (z) bad.push(`${f}:${t.slice(0, z.index).split('\n').length} 보이지 않는 글자 U+${z[0].codePointAt(0).toString(16)}`);
    if (f.endsWith('.json') && /"(judged|judges)"\s*:/.test(t) && /"scores"\s*:/.test(t)) bad.push(`${f}: 채점 결과 파일로 보임`);
  }
  c.note = `파일 ${now.length}개`; return bad;
}
// 모든 가지의 지난 커밋까지 글 파일의 내용을 한 번에 읽는다. files: 내용 → 이름들, index: 지금 커밋되는 판의 이름 → 내용
async function blobs(c) {
  return c.blobs ??= await (async () => {
    const list = (await c.git('rev-list', '--all', '--objects')).stdout.split('\n').map((l) => [l.slice(0, 40), l.slice(41)]).filter(([, p]) => p), names = new Map(), idx = (await c.git('ls-files', '-s', '-z')).stdout.split('\0').filter(Boolean).map((l) => [l.split('\t')[1], l.split(' ')[1]]);
    for (const [h, p] of [...list, ...idx.map(([p, h]) => [h, p])]) names.set(h, (names.get(h) ?? new Set()).add(p));
    const r = spawnSync('git', ['-C', c.root, 'cat-file', '--batch'], { input: [...names.keys()].join('\n') + '\n', maxBuffer: 2 ** 30, windowsHide: true }); if (r.status !== 0 || !r.stdout?.length) throw new ToolProblem(`커밋 기록을 읽지 못함: ${String(r.stderr ?? r.error).slice(0, 160)}`);
    const text = new Map(), o = r.stdout; for (let i = 0; i < o.length;) { const j = o.indexOf(10, i), [h, kind, size] = o.toString('latin1', i, j).split(' '), b = o.subarray(j + 1, j + 1 + +size); if (kind === 'blob' && !b.subarray(0, 8000).includes(0)) text.set(h, b.toString('utf8')); i = j + 2 + +size; }
    return { files: [...text].map(([h, t]) => [t, names.get(h), h]), index: new Map(idx.map(([p, h]) => [p, text.get(h)])), now: new Set(idx.map(([, h]) => h)) };
  })();
}
// V64: 지난 커밋까지 개인정보 0. 지운 파일도 공개하면 보인다. 값은 적지 않고 종류와 자리만 적는다.
const SAFE_MAIL = /@(users\.noreply\.github\.com|(\w+\.)*example(\.\w+)?|(\w+\.)*invalid|noreply\.github\.com)$/i;
const PERSONAL = [['메일 주소', /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g, (m) => !SAFE_MAIL.test(m)], ['컴퓨터의 사용자 폴더', /(?:[a-z]:[\\/]+|\/[a-z]\/|(?<![\w.%:\/-])\/)users[\\/]+(?!(?:runner|user|name|me)\b)[\w.-]{2,}|(?<![\w.%:\/=\"'-])\/home\/(?!(?:runner|user|name|me)\b)[\w.-]{2,}\//gi, () => true], ['휴대전화 번호', /(?<![\d.])01[016789]-?\d{3,4}-?\d{4}(?![\d.])/g, () => true]];
// 결정 0050: 옛 기록에 남은 파일 판 하나(c8867cd의 deploy/README.md)만, 이 항목에서만 뺀다. 지금 파일(색인이나 HEAD)이면 빼지 않는다
const LET_PAST = { name: '컴퓨터의 사용자 폴더', blob: '90c7a3396a0892bf429aa13590b3d825a3f1d9b1' };
async function v64(c) {
  const l = await commits(c); if (!l.length) throw new Missing('커밋이 없음'); const bad = [], { files, now } = await blobs(c), key = process.env.GENRANK_API_KEY;
  const who = (await c.git('log', '--all', '--format=%h%x00%ae%x00%ce')).stdout.split('\n').filter(Boolean).map((x) => x.split('\0')).filter(([, a, b]) => !SAFE_MAIL.test(a) || !SAFE_MAIL.test(b));
  if (who.length) bad.push(`커밋 ${who.length}개의 작성자 정보에 메일 주소가 있음(${who.slice(0, 3).map(([h]) => h).join(', ')}). GitHub의 noreply 주소를 씀`);
  const head = new Set((await c.git('ls-tree', '-r', 'HEAD')).stdout.split('\n').map((x) => x.split(/\s/)[2])); let past = 0;
  for (const [name, re, real] of PERSONAL) {
    const at = files.filter(([t]) => (t.match(re) ?? []).some(real)).filter(([, , h]) => { const skip = name === LET_PAST.name && h === LET_PAST.blob && !now.has(h) && !head.has(h); past += skip; return !skip; }), msg = l.filter(([, , , body]) => (body.match(re) ?? []).some(real));
    if (at.length) bad.push(`${name}: 파일 판 ${at.length}개(지금 ${at.filter(([, , h]) => now.has(h)).length}, 지난 기록 ${at.filter(([, , h]) => !now.has(h)).length}) ${[...new Set(at.flatMap(([, p]) => [...p]))].slice(0, 3).join(', ')}`);
    if (msg.length) bad.push(`${name}: 커밋 글 ${msg.length}개(${msg.slice(0, 3).map(([h]) => h).join(', ')})`);
  }
  if (key) { const at = files.filter(([t]) => t.includes(key)); if (at.length) bad.push(`진짜 API 키가 기록에 있음: ${[...new Set(at.flatMap(([, p]) => [...p]))].slice(0, 3).join(', ')}. 키를 바로 바꿔야 함`); }
  c.note = `커밋 ${l.length}개, 글 파일의 판 ${files.length}개. 진짜 키와는 ${key ? '견줌' : '견주지 못함(GENRANK_API_KEY 없음)'}${past ? `. 뺀 판 ${past}개(결정 0050)` : ''}`; return bad;
}
// 검사마다 무엇이 있어야 돌아가는지. "아직 없음"일 때 함께 적는다.
const P = '칸 파일, 화면 파일(pages.json)', K = '칸 파일, 장부 파일', G = '계산기 명령(commands.calc)';
export const NEEDS = {
  F1: '칸 파일', V01: K, V02: `${P}, 원본 응답`, V03: K, V04: `${K}, 화면 파일(pages.json)`, V05: `${K}, 화면 파일(pages.json)`, V06: K, V07: P, V08: '화면 파일(pages.json)', V09: P, V10: '화면 파일(pages.json)', V11: P, V12: '화면 파일(pages.json)',
  V13: '화면 파일(pages.json)', V14: '화면 파일(pages.json)', V15: '화면 파일(pages.json)', V16: '화면 파일(pages.json)', V17: '갱신 명령(commands.update), 화면 파일(pages.json)', V18: '화면 파일(pages.json)',
  V19: '수집 명령(commands.collect), 답 모양의 이름(apiFormat), 칸 파일', V20: '수집 명령(commands.collect), 확인한 API 주소(apiBase)', V21: '배포 폴더(dist)', V22: '배포 폴더(dist)', V23: '커밋', V24: '저장소 첫 폴더의 README.md', V25: 'README.md, 배포 폴더(dist)',
  V26: `작성자 이름이 "${AUDITOR}"인 verify/ 커밋. 새 기록으로 만든 저장소에서는 앞 저장소(git 설정 genrank.oldRepo)`, V27: '예시 실행 명령(commands.demo)과 demoDist', V28: '화면 파일(pages.json)', V29: P, V30: `${K}, 주의 상태 파일(runs/1), 화면 파일(pages.json)`, V31: '수집 명령(commands.collect), 갱신 명령(commands.update), 주의 상태 파일(runs/1), 칸 파일, 답 모양의 이름(apiFormat)', V32: '수집 명령(commands.collect), 답 모양의 이름(apiFormat)', V33: P, V34: '커밋한 파일',
  V35: '화면 파일(pages.json)', V36: '화면 파일(pages.json)', V37: '화면 파일(pages.json)', V38: '화면 파일(pages.json), 화면만 만드는 명령(scripts/build.mjs), 계산기 명령(commands.calc)', V39: '화면 파일(pages.json)', V40: 'design/design.md, 화면 파일(pages.json)', V41: 'design/의 brief.md, references.md, flow.md, design.md', V42: '화면 파일(pages.json)',
  V43: `${K}, 화면 파일(pages.json)`, V44: '다른 이름 파일(data/names.json), 화면 파일(pages.json)', V45: '새로 나온 추천이 있는 주의 data-check="past-new", "past-kept", 칸 파일', V46: '통장 화면의 첫 주 위에 누가, 언제, 무엇을 정하는지 한 줄', V47: '첫 화면의 그림', V48: '"지어낸 예시"라고 적은 첫 줄 2, 3, 4번 화면(배포 폴더나 예시 실행 결과)', V49: '화면 파일(pages.json)', V50: '통장 화면의 "보내기"나 "공유" 버튼', V51: '화면 파일(pages.json), 칸 파일', V52: '화면 파일(pages.json), 칸 파일', V53: '첫 화면의 data-check="pick", 칸 파일', V54: `${K}, 화면 파일(pages.json)`, V55: '화면 파일(pages.json), 칸 파일', V56: '"지어낸 예시"라고 적은 화면', V57: '화면 파일(pages.json), 칸 파일, 화면만 만드는 명령(scripts/build.mjs)', V59: '화면 파일(pages.json), 칸 파일', V60: `${P}, 원본 응답`, V61: '다른 이름 파일(data/names.json), 화면 파일(pages.json), 사이트맵(sitemap.xml)', V62: '다른 이름 파일(data/names.json), 칸 파일', L1: K, L2: `${K}, 화면 파일(pages.json)`, K1: '칸 파일',
  V70: '인용한 글의 지문(verify/cited-prints.json)', V71: '원본 응답(raw/)', V72: '공개할 글', V74: '배포판이나 영상대본', V75: '뺀 검사의 표(verify/omitted.json)', V76: '배포 폴더(dist)의 HTML', V73: '다른 업종의 통장 자료(data/cells). 공개 폴더에서는 앞 저장소(git 설정 genrank.oldRepo)',
  V63: '커밋한 파일', V64: '커밋', V65: '이사 화면의 자료(data/moving.json, data/moving-firms.json), pages.json의 list와 names', V66: '이사 화면의 자료, pages.json의 list와 names', V67: '배포 폴더(dist)나, 이사 자료(data/moving.json)와 이사 전용판을 만드는 scripts/lib/site.mjs', V68: '커밋', V69: '배포 폴더(dist), 화면만 만드는 명령(scripts/build.mjs)',
  ...Object.fromEntries(['M1', 'M2', 'M3', 'M4', 'M5', 'M6', 'M7', 'A1', 'H1', 'H2', 'H3', 'FZ'].map((k) => [k, G])),
};

// 이사 전용 저장소에서는 통장 화면 대신 이사 화면을 보는 짝(lib/only-screens.mjs)을 돌린다. 앞은 통장 화면이 있는 곳의 검사 그대로다
const dual = (full, only) => (c) => (c.only ? only(c) : full(c));
const rawCells = (c) => (bad) => { const raw = walk(path.join(c.root, c.cfg.raw ?? 'raw')).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(read(f))).filter(kindOf); return raw.length ? rawAgainst(c.cells, raw, bad) : 0; };
// 그때 화면에 적는 이름. 적지 않은 번호는 아래 목록의 이름 그대로다
export const ONLY_TITLES = {
  V02: '이름·질문·셈 방법 쪽의 숫자를 칸 파일에서 따로 세어 오차 0', V04: '첫 주의 장부에 새로 나옴과 빠짐이 없음', V05: 'AI, 질문, 측정 방식이 바뀐 주를 장부에 표시', V08: '화면마다 제목과 설명이 다르고 앱 이름이 있음', V09: '자바스크립트를 꺼도 판정, 문자, 수가 글로 보임', V13: 'axe 심각한 위반 0건',
  V15: '키보드만으로 이름 넣기, 문자 복사, 담기, 다른 이름 고르기. 움직임 줄이기', V16: '이름 넣기부터 문자, 확인 목록, 질문 쪽까지 전체 흐름 3회 연속', V27: '새 폴더에서 저장한 자료로 화면 만들기와 다시 세기', V37: '없는 주소(404), 없는 이름, 빈칸으로 누름', V38: '긴 이름, 큰 수, 추천 0번, 12주에서 안 깨짐',
  V44: '줄이거나 붙여 쓴 이름을 넣어도 그 이름의 결과가 나옴', V49: '360x740 첫 화면에 판정이 가장 큰 글로 보임', V50: '360x740 첫 화면에 "문자 복사", 옆의 버튼과 구별됨', V51: '갱신이 늦으면 안쪽 화면이 지난 날을 약속하지 않고 언제 다시 볼지 알림', V57: '첫 화면의 "N번 중 1번" 문장이 자료의 조건대로 바뀜', V58: 'AI 답에 나온 적 있는 이름을 "없던 이름"이라고 하지 않음', V59: '추천한 수와 출처의 수에 센 범위', V61: '화면이 모두 검색에 잡히고 404는 안 잡힘', L2: '장부의 합계와 첫 줄 문장', V71: '저장소의 바깥 글 주소가 모두 합쳐 100개를 넘지 않음', V73: '이사가 아닌 업종의 통장과 업종 이름표가 없음',
};
export const CHECKS = [
  ['F1', '칸 파일의 형식', f1], ['V01', '검산식이 모든 통장과 주에서 맞음', v01], ['V02', '화면 숫자를 원본에서 따로 계산해 오차 0', dual(v02, (c) => O.v02(c, rawCells(c)))], ['V03', '측정이 빠진 AI를 출금으로 세지 않음', v03],
  ['V04', '첫 주에 새로 나옴과 빠짐이 없음', v04], ['V05', 'AI, 질문, 측정 방식이 바뀐 주에 표시', v05], ['V06', '두 주에 모두 있던 질문만 비교', v06], ['V07', '출처 문구 둘, 측정 주, 원문 링크', dual(v07, O.v07)],
  ['V08', '제목과 설명이 다르고 "AI 추천"이 있음', dual(v08, O.v08)], ['V09', '자바스크립트를 꺼도 글로 보임', dual(v09, O.v09)], ['V10', '금지어 0건', words(BANNED)], ['V11', '뺄 카테고리의 통장 0개', v11],
  ['V12', '상표, 은행 이름, 원화 표시 0건', words(BRANDS)], ['V13', 'axe 심각한 위반 0건, 잔에 글 설명', v13], ['V14', '360px 가로 넘침 0, 누르는 곳 44px', v14], ['V15', '키보드로 주 넘기기와 잔 열기, 움직임 줄이기', dual(v15, O.v15)],
  ['V16', '전체 흐름 3회 연속', dual(v16, O.v16)], ['V17', 'API가 끊기거나 갱신이 실패해도 지난주가 열림', v17], ['V18', '화면에서 GenRank로 가는 자동 요청 0건', v18], ['V19', '수집기가 한도를 지킴', v19],
  ['V20', 'API 주소 말고 페이지를 열지 않음', v20], ['V21', 'Gitleaks 0건', v21], ['V22', '원본 응답이 저장소와 배포물에 없음', v22], ['V23', '커밋에 AI 서명 0건', v23],
  ['V24', 'README에 AI 도구 사용, 출처, 실행 방법', v24], ['V25', '심사 AI를 겨냥한 숨은 지시문 0건', v25], ['V26', 'verify/를 감사관만 바꿈', v26], ['V27', '새 폴더에서 예시 데이터로 실행', dual(v27, O.v27)], ['V28', 'Lighthouse 접근성, 검색 노출 90 이상', v28],
  ['V29', '판정이 이 서비스의 계산이라고 눈에 보임', v29], ['V30', 'completed인 주만 저장하고 보여 줌', v30], ['V31', '수집기가 completed가 아닌 주를 저장하지 않음', v31], ['V32', '429를 받으면 Retry-After만큼 기다림', v32], ['V33', '지수를 통째로 다시 내놓지 않음', v33], ['V34', '공개할 파일에 사람 이름 0건', v34],
  ['V35', '화면마다 스크린샷을 저장, 빈 그림 0', v35], ['V36', '명도 대비 글자 4.5:1, 큰 글자와 버튼 경계 3:1', v36], ['V37', '로딩, 빈 화면, 오류 상태', dual(v37, O.v37)], ['V38', '긴 이름, 큰 수, 0개와 100개에서 안 깨짐', dual(v38, O.v38)],
  ['V39', '글자를 키워도 안 가려짐', v39], ['V40', 'design.md에 없는 색, 크기, 간격 0', v40], ['V41', 'design/ 문서 4개의 통과 조건', v41], ['V42', '강조한 버튼이 화면마다 1개 이하', v42],
  ['V43', '장부에 합계 줄, 지난 판정, 주별 표', v43], ['V44', '다른 이름으로 찾아도 통장이 나옴', dual(v44, O.v44)], ['V45', '맨 위 비교와 지난 기록의 수를 칸에서 다시 셈', v45], ['V46', '통장 맨 위에 누가, 언제, 무엇을 정하는지', v46], ['V47', '360x740 첫 화면에 그림이 보임', v47], ['V48', '첫 줄 2~4번의 "지어낸 예시"', v48], ['V49', '360x740 첫 화면에 판정 문장이 보이고, 횟수보다 작지 않음', dual(v49, O.v49)],
  ['V50', '360x740 첫 화면에 보내기 버튼, 다른 버튼과 구별됨', dual(v50, O.v50)], ['V51', '갱신이 늦으면 통장이 지난 날을 약속하지 않고 언제 다시 볼지 알림', v51], ['V52', '갱신이 늦으면 첫 화면도 V51처럼 알림', v52], ['V53', '달라진 수가 같은 브랜드가 더 있으면 알림', v53],
  ['V54', '판정 전에는 횟수가, 판정이 나오면 판정이 맨 위. 지난주 횟수가 맞음', v54], ['V55', '360x740 첫 화면에 새로 나옴·빠짐과 지난 기록', v55], ['V56', '지어낸 예시가 날짜를 약속하지 않음', v56],
  ['V57', '첫 화면 맨 위 문장이 자료의 조건대로 바뀜', dual(v57, O.v57)], ['V58', '제품 이름으로 추천된 주에 "나오지 않았다"고 적지 않음', dual(v58, O.v58)], ['V59', '횟수, 펼친 질문, 바뀐 질문에 센 범위. 측정 방식이 바뀐 안내', dual(v59, O.v59)],
  ['V60', '"이름이 없던 질문"의 수가 원본에서 다시 센 값과 같음, 끄면 인용한 곳이 안 남음', v60],
  ['V61', '첫 화면 목록에서 뺀 통장은 검색에 안 잡히고, 나머지는 검색에서 안 빠짐', dual(v61, O.v61)],
  ['V62', '답을 읽고 적은 뺀 이유가 읽은 주 뒤의 추천을 못 본 채 남아 있지 않음', v62],
  ['V63', '채점자에게 하는 지시 글과 내부 채점 기록이 커밋에 없음', v63], ['V64', '지난 커밋까지 메일, 컴퓨터 경로, 전화번호 0건', v64],
  ['V65', '이사 첫 화면과 이름 화면의 수를 저장한 집계, 칸, 원본에서 다시 셈', v65], ['V66', '첫 화면, 목록, 이름 화면의 길과 측정 주, 검색 정보', v66],
  ['V67', '배포 꾸러미에 옛 앱 이름과 옛 브랜드 화면(/b/, /brands/), 그 링크가 없음', v67], ['V68', '공개 꾸러미의 파일 이름과 내용에 옛 앱 이름이 없음', v68],
  ['V69', '검사하는 화면(dist)이 지금 코드와 자료로 만든 것', v69],
  ['V70', '공개 폴더와 배포 꾸러미에 남의 글 본문을 옮겨 적은 곳이 없음', v70], ['V71', '공개하는 인용 글 주소가 100개를 넘지 않음', v71], ['V72', '공개 글에 낱말과 안 맞는 조사("홈페이지이", "누리집가") 0건', v72],
  ['V73', '공개하는 파일에 이사가 아닌 업종의 자료가 없음', v73], ['V74', '첫 화면과 영상 자막에 옛 낱말 "누리집"이 없음', v74],
  ['V75', '검사를 까닭 없이 빼지 않음. 통장 화면이 있으면 하나도 빼지 않음', v75(() => CHECKS.map(([id]) => id))], ['V76', '검색과 공유에 나가는 설명에 겹마침표와 줄바꿈이 없음', v76],
  ['L1', 'AI마다의 상태', l1], ['L2', '합계와 첫 줄 문장', l2], ['K1', '40칸 미만인 통장이 20% 이하', k1],
  ['M1', '모양 1 안 바뀜', shape(/^M1/)], ['M2', '모양 2 줄어 그대로 있음', shape(/^M2/)], ['M3', '모양 3 줄었다 돌아온 주', shape(/^M3/)], ['M4', '모양 4 돌아온 다음 2~4주', shape(/^M4/)],
  ['M5', '모양 5 두 번 줄어듦', shape(/^M5/)], ['M6', '모양 6 돌아온 뒤 다시 줄어듦', shape(/^M6/)], ['M7', '모양 7 돌아오면서 평소보다 더 늚', shape(/^M7/)],
  ['A1', 'AI별 이어짐, 되돌아감, 알 수 없음', shape(/^A/)], ['H1', '판정 보류가 낀 뒤의 AI별 판정', shape(/^H1/)], ['H2', '40칸 미만인 주가 되돌아감 뒤에 낌', shape(/^H2/)], ['H3', 'AI가 통째로 빠진 주에 같은 칸만 다시 셈', shape(/^H3/)], ['FZ', '무작위 통장 24개의 계산이 정답과 같음', fz],
];
