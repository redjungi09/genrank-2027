// 이용 조건 검사(docs/규칙.md). V29~V33. 검사 목록은 checks.mjs의 CHECKS에 있다.
import fs from 'node:fs';
import path from 'node:path';
import { parse } from 'node-html-parser';
import { Missing, copyProject, drop, everyPage, lastLine, makeContext, monday, nextWeek, offline, plus, read, sample, savedWeeks, seedRaw, seenText, shapeOf, squash, unseen, walk, words } from './checks.mjs';
import { openSite } from './browser.mjs';
import { activeOf, methodOf, truth, world } from './server.mjs';

// 배포 폴더에 내놓아도 되는 양. 까닭은 README 5장에 있다. 숫자를 올리려면 먼저 GenRank.com의 서면 허가를 확인한다.
export const LIMIT = { categories: 5, books: 100, perCategory: 20, weeks: 12, valuesPerFile: 2000 };
const KOR = '이 서비스가 계산한', MINE = '겹쳐 센 건 이 서비스예요'; // 통장 화면의 말과 이사 화면의 말(감사 214번)

// ---------- V29 판정은 이 서비스의 계산 ----------
// GenRank의 판정, 발견, 보증처럼 읽히는 말. "GenRank.com이 판정한 것이 아닙니다"와 "GenRank.com의 자료로 이 서비스가 계산한"은 괜찮다.
const CLAIM = {
  'GenRank의 판정처럼 읽힘': /GenRank(?:\.com)?\s*(?:이|가|의|은|는|에서|에서는|에 따르면,?)\s*(?:(?!이 서비스|우리|GenRank|[.!?]).){0,15}?(?:판정|발견|발표|분석|결론|계산|밝혔|밝힌)(?!(?:(?![.!?]).){0,15}(?:아니|아닙|않))/i,
  'GenRank의 보증처럼 읽힘': /GenRank(?:\.com)?\s*(?:(?:이|가|에서)\s*(?:추천|보증|인증|인정|선정|뽑)|(?:선정|인증|보증|공식 (?:서비스|파트너|제휴)))(?!(?:(?![.!?]).){0,15}(?:아니|아닙|않))/i,
};
// "GenRank.com의 이 브랜드 원문 ↗"만 든 문단은 거기서 끝난다. 다음 문단의 "판정"과 한 문장으로 붙여 읽지 않는다. 다른 줄바꿈은 그대로 붙여 읽는다.
const endLinks = (h) => parse(h.toString().replace(/(원문 ↗)(<\/a>\s*<\/p>)/g, '$1. $2'));
export async function v29(c) {
  const lines = [...new Set([...c.truth.values()].flatMap((t) => t.weeks.flatMap((w) => w.total.parts)))], books = new Set(c.pages.pages.map((x) => x.url)), mine = new Set(c.inner.length > 2 ? [c.pages.home ?? '/', c.pages.names, ...c.inner] : []);
  const judged = (u, t) => books.has(u) || lines.some((l) => t.includes(l));
  const bad = [...everyPage(c, c.allUrls, (h, u) => { const t = seenText(h); return [...(judged(u, t) && !t.includes(KOR) ? [`판정이 있는 화면에 "${KOR}" 없음`] : []), ...(mine.has(u) && !t.includes(MINE) ? [`센 수가 있는 화면에 "${MINE}" 없음`] : [])]; }), ...words(CLAIM, endLinks)(c)];
  if (bad.length) return bad;
  // 글이 있어도 스타일로 가리면 안 보인다. 첫 페이지와 통장 3개를 실제로 열어 본다.
  const s = await openSite(c.dist);
  try {
    for (const u of sample(c)) for (const width of [360, 1280]) {
      const p = await s.page(u, { viewport: { width, height: 800 } }), want = ['출처: GenRank.com', 'Source: GenRank.com', ...(judged(u, seenText(c.html(u))) ? [KOR] : []), ...(mine.has(u) ? [MINE] : [])];
      const lost = await p.evaluate((l) => l.filter((w) => {
        const has = (e) => e.textContent.replace(/\s+/g, ' ').includes(w), all = [...document.body.querySelectorAll('*')].filter((e) => !['SCRIPT', 'STYLE'].includes(e.tagName) && has(e) && ![...e.children].some(has));
        return !all.some((e) => { const b = e.getBoundingClientRect(); return e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && b.width >= 8 && b.height >= 8 && b.right > 0 && b.bottom + scrollY > 0; });
      }), want);
      for (const w of lost) bad.push(`${u}: 폭 ${width}px에서 "${w}"이(가) 눈에 안 보임`);
      await p.context().close();
    }
  } finally { await s.close(); }
  return bad;
}

// ---------- V30, V31 completed인 주만 ----------
function runsOf(c) {
  const k = c.cfg.runs; if (!k) throw new Missing('verify.config.json에 runs 없음');
  const f = path.join(c.root, k); if (!fs.existsSync(f)) throw new Missing(`${k} 없음`);
  return JSON.parse(read(f));
}
const weekKeys = (t) => [...t.matchAll(/["']?\bweek["']?\s*:\s*["'](\d{4}-\d\d-\d\d)["']/g)].map((m) => m[1]);
// "지어낸 예시"라고 눈에 보이게 적었고 제목에 실제 통장의 이름이 없는 화면. 실제 측정이 아니므로 V30의 주와 V33의 목록에서 뺀다.
export const LABEL = '지어낸 예시';
export const madeUp = (c, h) => { const t = squash(h.querySelector('h1')?.text ?? ''); return seenText(h).includes(LABEL) && !!t && !c.cells.some((x) => t.includes(x.bankbook.brand)); };
export function v30(c) {
  const j = runsOf(c), bad = [], S = new Map(), at = Date.parse(j.checkedAt);
  if (j.schema !== 'runs/1') bad.push('runs 파일의 schema가 runs/1이 아님');
  if (!at) bad.push('runs 파일에 checkedAt(확인한 시각) 없음');
  for (const r of j.runs ?? []) {
    if (S.has(r.week)) bad.push(`runs 파일에 ${r.week} 주가 두 번 있음`);
    S.set(r.week, r.status);
    if (r.status === 'completed' && Date.parse(`${r.week}T00:00:00+09:00`) > at) bad.push(`runs 파일: ${r.week} 주는 확인한 시각에 시작도 안 했는데 completed`);
  }
  const look = (where, weeks) => { for (const w of new Set(weeks)) if (S.get(w) !== 'completed') bad.push(`${where}: ${w} 주는 ${S.has(w) ? `상태가 "${S.get(w)}"` : 'runs 파일에 없음'}. completed인 주만 됨`); };
  for (const x of c.cells) look(`칸 파일 ${x.bankbook.slug}`, x.weeks.map((w) => w.week));
  for (const [s, x] of c.ledgers) look(`장부 ${s}`, x.weeks.map((w) => w.week));
  for (const f of walk(c.dist)) {
    const n = path.relative(c.dist, f).replaceAll('\\', '/');
    if (/\.html?$/i.test(f)) { const h = parse(read(f)); if (madeUp(c, h)) continue; look(`화면 ${n}`, [...h.querySelectorAll('[data-week]').map((x) => x.getAttribute('data-week')), ...h.querySelectorAll('script').flatMap((x) => weekKeys(x.text))]); }
    else if (/\.(json|m?js)$/i.test(f)) look(`화면 ${n}`, weekKeys(read(f)));
  }
  c.note = `주 ${S.size}개 가운데 completed ${[...S.values()].filter((x) => x === 'completed').length}개`;
  return bad;
}
// 수집기가 적은 새 주의 칸을 가짜 서버의 정답과 견준다. x: 수집 뒤의 폴더
export function stored(c, x, week) {
  const W = world(c.cells), bad = []; let n = 0;
  for (const { bankbook: b } of c.cells) {
    const w = x.cells.find((y) => y.bankbook.slug === b.slug)?.weeks.find((y) => y.week === week), k = W[b.categoryId], at = `${b.slug} ${week}`;
    if (!w) { bad.push(`${at}: 이 통장에 새 주가 없음`); continue; }
    if (w.method !== methodOf(k, week)) bad.push(`${at}: 측정 방식 "${w.method}", 서버는 "${methodOf(k, week)}"`);
    for (const a of new Set([...k.ais, ...Object.keys(w.cells)])) for (const q of new Set([...activeOf(k).map((y) => y.id), ...Object.keys(w.cells[a] ?? {})])) {
      n++; const v = w.cells[a]?.[q], t = k.ais.includes(a) && activeOf(k).some((y) => y.id === q) ? truth(k, b.entityId, q, a, week) : undefined, say = (z) => (z === undefined ? '없음' : z);
      if (v !== t) bad.push(`${at} ${a} ${q}: 저장한 값 ${say(v)}, 서버는 ${say(t)}`);
    }
  }
  return { bad, n };
}
export async function v31(c) {
  c.cmd('collect'); c.cmd('update'); runsOf(c); shapeOf(c); const old = savedWeeks(c), last = old.at(-1);
  // 새 주 셋: 하나만 completed. 마지막 주는 아직 도는 중이다.
  const [good, failed, running] = [7, 14, 21].map((n) => plus(last, n)), now = `${plus(last, 22)}T08:00:00+09:00`, d = copyProject(c), bad = []; let lack;
  // 장부나 화면이 아직 없어도 수집기의 잘못은 먼저 알린다.
  const seen30 = (y, when) => { try { return { bad: v30(y).map((m) => `${when} ${m}`) }; } catch (e) { if (e instanceof Missing) return { bad: [], lack: e.message }; throw e; } };
  const runs = [...old.map((week) => ({ week, status: 'completed' })), { week: good, status: 'completed' }, { week: failed, status: 'failed' }, { week: running, status: 'running' }];
  try {
    seedRaw(c, d); let r; for (const k of ['collect', 'update']) r = await offline(c, k, now, 'ok', d, { runs });
    const x = makeContext(d), up = r, saved = new Set(x.cells.flatMap((y) => y.weeks.map((w) => w.week)));
    for (const r of runs.slice(-2)) if (saved.has(r.week)) bad.push(`수집기가 ${r.status}인 ${r.week} 주를 저장함`);
    if (!saved.has(good)) bad.push(`수집기가 completed인 새 ${good} 주를 저장하지 않음`);
    else { const r = stored(c, x, good); bad.push(...r.bad); c.note = `새 주의 칸 ${r.n}개가 서버와 같음`; }
    for (const r of runsOf(x).runs ?? []) { const t = runs.find((y) => y.week === r.week)?.status; if (r.status !== t) bad.push(`runs 파일이 서버와 다름: ${r.week} 주를 "${r.status}"로 적음. 서버는 "${t}"`); }
    // 갱신이 실패하면 옛 화면이 남아 아래의 화면 확인이 늘 맞는다. 끝까지 돌았고 새 주가 화면에 나왔는지부터 본다.
    if (up.code) bad.push(`갱신이 종료 코드 ${up.code}로 끝나 새 주의 화면을 못 봄: ${lastLine(up.stderr)}`);
    else if (saved.has(good)) { const l = (() => { try { return unseen(x, good); } catch (e) { if (e instanceof Missing) return []; throw e; } })(); if (l.length) bad.push(`갱신이 0으로 끝났는데 새 ${good} 주가 화면에 없음: ${l[0]} (통장 ${l.length}쪽)`); else c.note += ', 갱신한 화면에 새 주가 있음'; }
    const first = seen30(x, '수집 뒤'); bad.push(...first.bad); lack = first.lack;
    // 하루 뒤 돌던 주가 끝난다. 어제 받아 둔 /runs를 다시 쓰는 수집기는 새 주를 영영 못 본다.
    if (!bad.length) {
      await offline(c, 'collect', `${plus(last, 23)}T08:00:00+09:00`, 'ok', d, { runs: runs.map((r) => (r.week === running ? { ...r, status: 'completed' } : r)) });
      const y = makeContext(d); if (y.cells.some((z) => z.weeks.some((w) => w.week === running))) bad.push(...stored(c, y, running).bad, ...seen30(y, '하루 뒤').bad); else bad.push(`하루 뒤 completed로 바뀐 ${running} 주를 저장하지 않음. 지난번에 받아 둔 /runs를 다시 쓰는지 볼 것`);
    }
  } finally { drop(d); }
  if (lack && !bad.length) throw new Missing(`수집기가 저장한 칸은 서버와 같음. 장부와 화면은 못 봄: ${lack}`);
  return bad;
}

// ---------- V32 429 ----------
// calls: 몇 번째 호출을 거절할지. 'all'이면 끝까지 거절한다.
const REFUSE = [{ calls: [1], retry: 37 }, { calls: [3, 4], retry: 130 }, { calls: [7], retry: 40 }, { calls: 'all', retry: 61 }];
export async function v32(c) {
  c.cmd('collect'); const bad = [], week = nextWeek(c); let seen = 0, unseen = false;
  for (const k of c.cfg.commands.update ? ['collect', 'update'] : ['collect']) for (const L of REFUSE) {
    const d = copyProject(c), all = L.calls === 'all', name = `${k}, ${all ? '모든' : L.calls.join('·') + '번째'} 호출 거절`;
    try {
      const r = await offline(c, k, monday(week), 'ok', d, { limit: L }), t = r.calls.map((x) => x.t);
      if (!r.refused.length) { if (k === 'collect') { if (L.calls[0] === 1 || all) bad.push(`${name}: 월요일에 한 번도 부르지 않음(종료 코드 ${r.code})`); else unseen = true; } continue; }
      seen += r.refused.length;
      const soon = r.refused.map((x) => [x, r.calls.find((y) => y.n > x.n && y.t >= x.t && y.t < x.t + L.retry * 1000)]).find(([, y]) => y);
      if (soon) bad.push(`${name}: 429를 받고 ${Math.round((soon[1].t - soon[0].t) / 1000)}초 뒤에 다시 부름. Retry-After는 ${L.retry}초`);
      const peak = Math.max(...t.map((x) => t.filter((y) => y > x - 60000 && y <= x).length)); if (peak > 15) bad.push(`${name}: 거절된 것까지 1분에 ${peak}회. 상한은 15회`);
      if (all && t.length > 300) bad.push(`${name}: 멈추지 않고 ${t.length}회 부름. 하루 상한은 300회`);
      // 다시 받지 못했으면 오류로 멈춰야 한다. 다른 주소로 넘어가거나 0으로 끝나면 빠진 줄 모른다.
      if (k === 'collect') for (const x of r.refused) if (!r.calls.some((y) => y.n > x.n && y.url === x.url && !r.refused.some((z) => z.n === y.n))) {
        const next = r.calls.some((y) => y.n > x.n && y.url !== x.url); if (next || !r.code) { bad.push(`${name}: 거절된 주소를 다시 받지 않고 ${next ? '다른 주소로 넘어감' : '종료 코드 0으로 끝남'}: ${x.url}`); break; }
      }
      // 멈추면 새 주를 아예 적지 않고, 0으로 끝나면 빠짐없이 적어야 한다. 받다 만 주를 저장하면 추천이 준 것처럼 보인다.
      if (c.cfg.apiFormat && !bad.length) {
        const x = makeContext(d), has = x.cells.some((y) => y.weeks.some((w) => w.week === week)), m = has || (k === 'collect' && !r.code) ? stored(c, x, week).bad : [];
        if (m.length) bad.push(`${name}: 종료 코드 ${r.code}인데 새 주를 받다 만 채로 둠. ${m.length}곳. ${m[0]}`);
      }
    } finally { drop(d); }
  }
  if (!bad.length) shapeOf(c);
  if (!bad.length && unseen) bad.push('수집기가 일곱 번째 호출까지 가지 않아 도중의 429를 볼 수 없음');
  c.note = `거절 ${seen}번`; return bad;
}

// ---------- V33 지수를 통째로 다시 내놓지 않음 ----------
// 데이터로 보이는 글의 값 개수. 이름표("asked":)는 세지 않는다. 값이 50개 넘게 이어진 곳만 세므로 보통 코드는 걸리지 않는다.
export function dataValues(t) {
  let sum = 0, run = 0; const end = () => { if (run > 50) sum += run; run = 0; };
  for (const m of t.matchAll(/("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|-?[\w$.]+)(\s*:)?|[\s,:[\]{}]+|[^]/g)) if (m[1]) { if (!m[2]) run++; } else if (!/^[\s,:[\]{}]+$/.test(m[0])) end();
  end(); return sum;
}
export function v33(c) {
  const bad = [], over = (what, n, max) => { if (n > max) bad.push(`${what} ${n}개. 상한은 ${max}개`); };
  const listed = new Set(c.pages.pages.map((p) => p.slug)), files = new Set(c.allUrls.map((u) => path.resolve(c.file(u)))), weeks = new Set(); let total = 0;
  const count = (where, books) => { const by = {}; for (const x of books) by[x.bankbook.category] = (by[x.bankbook.category] ?? 0) + 1; over(`${where} 통장`, books.length, LIMIT.books); over(`${where} 카테고리`, Object.keys(by).length, LIMIT.categories); for (const [k, n] of Object.entries(by)) over(`${where} "${k}" 카테고리의 통장`, n, LIMIT.perCategory); };
  over('화면 통장', c.pages.pages.length, LIMIT.books); count('화면', c.cells.filter((x) => listed.has(x.bankbook.slug)));
  count('칸 파일', c.cells); // 칸 파일도 공개 저장소에 올라간다
  for (const f of walk(c.dist)) {
    const n = path.relative(c.dist, f).replaceAll('\\', '/'); let v = 0;
    if (/\.(csv|tsv|ndjson|jsonl|zip|gz|tgz|tar|7z|parquet|arrow|db|sqlite3?|duckdb|xlsx?|sql)$/i.test(f)) { bad.push(`${n}: 내려받는 데이터 파일은 둘 수 없음`); continue; }
    if (/\.html?$/i.test(f)) {
      const h = parse(read(f)), made = !files.has(path.resolve(f)) && madeUp(c, h); if (!made) h.querySelectorAll('[data-week]').forEach((x) => weeks.add(x.getAttribute('data-week')));
      if (!made && !files.has(path.resolve(f)) && (h.querySelector('[data-check=week],[data-check=balance],[data-check=glass]') || /\d+번 물어 \d+번/.test(squash(h.text)))) bad.push(`${n}: pages.json에 없는 화면에 측정값이 있음`);
      v = h.querySelectorAll('script').reduce((a, x) => a + dataValues(x.text), 0);
    } else if (/\.(json|m?js|txt|xml|webmanifest|ya?ml|map)$/i.test(f)) { const t = read(f); v = dataValues(t); weekKeys(t).forEach((w) => weeks.add(w)); }
    total += v; over(`${n}: 한 파일의 값`, v, LIMIT.valuesPerFile);
  }
  const n = c.only ? c.cells.length : c.pages.pages.length; // 이사 전용 저장소에서는 이름 쪽이 있는 이사 통장
  over('화면에 내놓은 주', weeks.size, LIMIT.weeks);
  over(`배포 폴더 전체의 값(통장 ${n}개 x ${LIMIT.valuesPerFile})`, total, n * LIMIT.valuesPerFile);
  c.note = `통장 ${n}개, 주 ${weeks.size}개, 데이터 값 ${total}개`;
  return bad;
}
