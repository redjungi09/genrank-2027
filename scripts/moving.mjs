// 이사 안의 수. 받아 둔 이사 답(raw/)을 주마다 집계해 data/moving.json에 두고, 화면의 수는 그 집계에서 만든다.
//   node scripts/moving.mjs    API를 부르지 않음. raw/가 없는 복제본에서는 저장한 집계로 다시 셈
// data/moving.json에 저장하는 것은 수, 추천 이름, 순위 글 번호뿐이다. 답 글, 인용 제목, 인용 주소는 넣지 않는다(결정 0022, 0023).
// 화면에 근거로 보이는 '순위' 글의 제목과 주소만 data/moving-posts.json에 따로 둔다(결정 0045). 나머지 인용은 저장하지 않는다.
// 순위 글 번호는 주소를 저장소 밖 값(raw/moving-key)과 섞은 해시라 저장소만으로는 어느 글인지 알 수 없다(결정 0043).
// 이름의 뜻은 사람이 data/moving-firms.json에 적는다. 적히지 않은 것은 지어내지 않고 드러내거나 멈춘다.
// 화면의 말(문장, 조사)은 만들지 않는다. 셈은 design/concepts/C 화면과 같다(결정 0041).
import { createHash, createHmac, randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { aiOf } from './lib/collector.mjs';

const RAW_FILE = /^questions_[a-z0-9-]*moving[a-z0-9-]*_results_week=(\d{4}-\d\d-\d\d)\.json$/;
const WINDOW = 6;
// 화면에 늘어놓는 차례: 이어 주는 곳, 가맹, 직접 나른다고 적은 곳, 보관, 확인 못 함
const ORDER = { 중개: 0, 매칭: 0, 비교: 0, 가맹: 1, 운송: 2, '직접 계약': 2, 보관: 3, '?': 4 };

const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const sha = (s) => createHash('sha256').update(s).digest('hex');
const sorted = (o) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : 1)));
const sum = (list, f) => list.reduce((n, x) => n + f(x), 0);
const pct = (n, of) => (of ? Number(((n / of) * 100).toFixed(1)) : 0);

const host = (u) => { try { return new URL(u).hostname.toLowerCase(); } catch { return ''; } };
const plain = (u) => { try { return decodeURIComponent(u); } catch { return u; } };
const isRank = (c) => `${c.title ?? ''}${plain(c.url)}`.includes('순위');
// 같은 글은 한 번만 센다: utm, www·m, 끝 빗금을 빼고, 아정당 글은 끝의 글 번호로 본다
function postOf(u) {
  const x = new URL(u);
  for (const k of [...x.searchParams.keys()]) if (k.startsWith('utm_')) x.searchParams.delete(k);
  const a = `${x.hostname.toLowerCase().replace(/^(www|m)\./, '')}${plain(x.pathname).replace(/\/+$/, '')}${x.search}`;
  const m = /^ajd\.co\.kr\/.*-(\d+)$/.exec(a);
  return m ? `ajd.co.kr#${m[1]}` : a;
}

// 순위 글은 주를 넘겨 한 번만 세야 해서 번호가 필요하다. 주소만 해시하면 글 번호를 차례로 넣어 풀 수 있어
// 저장소에 올리지 않는 raw/moving-key의 임의의 값을 섞는다. 없으면 만든다. mark는 주마다 같은 값을 썼는지 보는 표시다.
function postKey(rawDir) {
  const file = path.join(rawDir, 'moving-key');
  if (!fs.existsSync(file)) fs.writeFileSync(file, `${randomBytes(32).toString('hex')}\n`, { flag: 'wx' });
  const key = fs.readFileSync(file, 'utf8').trim();
  if (!/^[0-9a-f]{64}$/.test(key)) throw new Error('raw/moving-key가 64자리 임의의 값이 아님. 백업에서 되돌리거나, 모든 주의 원본(raw/)이 있으면 지우고 다시 돌림');
  return { id: (post) => createHmac('sha256', key).update(post).digest('hex').slice(0, 16), mark: sha(`mark:${key}`).slice(0, 8) };
}

// 분류와 통장이 서로 맞는지 보고, 셈에 쓰는 것을 만든다
function rulesOf(firms, books) {
  const prefixes = firms.ties.flatMap((t) => t.prefixes), isCo = (n) => prefixes.some((p) => n.startsWith(p));
  const brands = books.map((b) => b.bankbook.brand);
  const missing = brands.filter((n) => !firms.names[n]), extra = Object.keys(firms.names).filter((n) => !brands.includes(n));
  if (missing.length || extra.length) throw new Error(`data/moving-firms.json의 names가 이사 통장과 다름. 분류가 없는 이름: ${missing.join(', ') || '없음'}. 통장이 없는 이름: ${extra.join(', ') || '없음'}`);
  for (const n of brands) {
    const { tag } = firms.names[n];
    if (!(tag in ORDER)) throw new Error(`모르는 분류 "${tag}": ${n}`);
    if (isCo(n) !== (ORDER[tag] === 0)) throw new Error(`${n}: 분류(${tag})와 ties의 앞 이름이 어긋남`);
    if (ORDER[tag] === 0 && firms.ties.filter((t) => t.prefixes.some((p) => n.startsWith(p))).length !== 1) throw new Error(`누리집을 셀 회사를 하나로 정할 수 없음: ${n}`);
  }
  for (const t of firms.ties) if (!firms.brokers.some((b) => b.name === t.broker)) throw new Error(`누리집이 없는 회사: ${t.broker}`);
  const approved = new Set(firms.spellings);
  for (const n of brands) if (isCo(n) && !approved.has(n)) throw new Error(`data/moving-firms.json의 spellings에 통장 이름이 없음: ${n}`);
  return {
    isCo,
    isLinkedName: (n) => approved.has(n) && isCo(n),
    brokerOf: (u) => firms.brokers.findIndex((b) => b.hosts.some((d) => host(u) === d || host(u).endsWith(`.${d}`))),
    linkedIds: new Set(books.filter((b) => ORDER[firms.names[b.bankbook.brand].tag] === 0).map((b) => b.bankbook.entityId)),
    // 셈에 영향을 주는 분류. 바뀌면 저장한 집계를 그대로 쓸 수 없다
    hash: sha(JSON.stringify([firms.brokers.map((b) => [b.name, b.hosts]), firms.ties, [...approved].sort()])).slice(0, 12),
  };
}

function tallyWeek(week, files, firms, rules, keyOf) {
  const ais = {}, names = {}, rankPosts = {};
  let mark;
  for (const file of files) {
    const d = readJson(file);
    if (d.week_start !== week || !Array.isArray(d.responses)) throw new Error(`${path.basename(file)}: ${week} 주의 답이 아니거나 모양이 다름`);
    for (const r of d.responses) {
      const ai = (ais[aiOf(r.model_id) ?? r.model_id] ??= { answers: 0, sourced: 0, cites: 0, withBroker: 0, brokerBy: {}, ties: {} });
      const cites = r.citations ?? [], recommended = r.entities.filter((e) => e.role === 'answer'), corps = cites.map((c) => rules.brokerOf(c.url));
      ai.answers++;
      if (cites.length) ai.sourced++;
      ai.cites += cites.length;
      if (corps.some((i) => i >= 0)) ai.withBroker++;
      corps.forEach((i, k) => {
        if (i < 0) return;
        const { name } = firms.brokers[i];
        ai.brokerBy[name] = (ai.brokerBy[name] ?? 0) + 1;
        if (!isRank(cites[k])) return;
        const key = keyOf(), id = key.id(postOf(cites[k].url));
        mark = key.mark;
        rankPosts[id] = (rankPosts[id] ?? 0) + 1;
      });
      // 그 회사를 추천한 답(출처가 있는 것) 가운데 출처에 그 회사 누리집이 있는 답
      if (cites.length) for (const t of firms.ties) {
        if (!recommended.some((e) => rules.isLinkedName(e.name) && t.prefixes.some((p) => e.name.startsWith(p)))) continue;
        const n = (ai.ties[t.broker] ??= [0, 0]);
        n[0]++;
        if (corps.includes(firms.brokers.findIndex((b) => b.name === t.broker))) n[1]++;
      }
      // [이 이름이 나온 칸 수, 그중 이어 주는 통장의 이름 번호와 다른 칸 수]
      for (const e of recommended) {
        const n = (names[e.name] ??= [0, 0]);
        n[0]++;
        if (!rules.linkedIds.has(e.id)) n[1]++;
      }
    }
  }
  return { week, files: files.length, rules: rules.hash, ...(mark ? { key: mark } : {}), ais, rankPosts: sorted(rankPosts), names: sorted(names) };
}

// 화면 수마다 이름이 나온 주. report가 알림에 주를 적는 데만 쓰고 파일에는 넣지 않는다
const namedWeeks = new WeakMap();

// 저장한 주별 집계와 통장에서 화면의 수를 만든다
export function screenOf(weeks, books, firms) {
  const rules = rulesOf(firms, books), now = weeks.at(-1), week = now.week, span = weeks.map((w) => w.week);
  const unknown = Object.keys(now.ais).filter((k) => !(k in firms.ais));
  if (unknown.length) throw new Error(`${week} 주에 이름을 정하지 않은 AI: ${unknown.join(', ')}. data/moving-firms.json의 ais에 더함`);

  const rows = weeks.flatMap((w) => Object.entries(w.ais).map(([key, x]) => ({ key, ...x })));
  const cites = sum(rows, (r) => r.cites);
  const companies = firms.brokers
    .map((b) => ({ name: b.name, cites: sum(rows, (r) => r.brokerBy[b.name] ?? 0), note: b.note, ...(b.alsoMoves ? { alsoMoves: true } : {}) }))
    .filter((c) => c.cites).sort((a, b) => b.cites - a.cites);
  const broker = sum(companies, (c) => c.cites), share = pct(broker, cites), oneIn = broker ? Math.round(cites / broker) : null;
  const own = companies.filter((c) => c.alsoMoves), ownCites = sum(own, (c) => c.cites);
  const posts = {};
  for (const w of weeks) for (const [id, n] of Object.entries(w.rankPosts)) posts[id] = (posts[id] ?? 0) + n;

  const byAi = Object.entries(firms.ais).map(([id, ai]) => { const m = rows.filter((r) => r.key === id); return { ai, hit: sum(m, (r) => r.withBroker), of: sum(m, (r) => r.sourced) }; })
    .sort((a, b) => (b.of ? b.hit / b.of : 0) - (a.of ? a.hit / a.of : 0));
  const gone = rows.filter((r) => !(r.key in firms.ais));

  const cellsAt = (book) => {
    const w = book.weeks.find((x) => x.week === week);
    if (!w) throw new Error(`통장에 ${week} 주가 없음: ${book.bankbook.brand}`);
    const all = Object.values(w.cells);
    return { n: all.filter((q) => Object.values(q).includes(1)).length, of: all.length };
  };
  const dotAis = books[0].ais, dotWeeks = books[0].weeks.map((w) => w.week).filter((w) => span.includes(w));
  const dotsOf = (book) => {
    const w = book.weeks.filter((x) => span.includes(x.week));
    if (w.map((x) => x.week).join() !== dotWeeks.join() || book.ais.map((a) => a.id).join() !== dotAis.map((a) => a.id).join()) throw new Error(`통장마다 주나 AI 목록이 다름: ${book.bankbook.brand}`);
    // AI마다 주별 [1 추천, 0 안 함, 2 잰 답 없음]
    return dotAis.map((ai) => w.map((x) => { const v = Object.values(x.cells[ai.id] ?? {}); return v.length ? (v.includes(1) ? 1 : 0) : 2; }));
  };
  const tieOf = (name) => {
    const t = firms.ties.find((t) => t.prefixes.some((p) => name.startsWith(p)));
    const of = (list, i) => sum(list, (r) => r.ties[t.broker]?.[i] ?? 0);
    return { prefixes: t.prefixes, rec: of(rows, 0), tied: of(rows, 1), old: of(gone, 0) };
  };
  const names = books.map((book) => {
    const name = book.bankbook.brand, { tag, note, url } = firms.names[name], link = ORDER[tag] === 0;
    return { name, short: name.replace(' 이사 서비스', '').replace(' (OH24)', ''), tag, note, url, link, ais: cellsAt(book), dots: dotsOf(book), tie: link ? tieOf(name) : null };
  }).sort((a, b) => ORDER[a.tag] - ORDER[b.tag] || b.ais.n - a.ais.n);

  const said = Object.entries(now.names), co = said.filter(([n]) => rules.isLinkedName(n));
  const example = co.filter(([, v]) => v[1]).sort(([a, x], [b, y]) => y[1] - x[1] || a.localeCompare(b))[0]?.[0] ?? null;
  const linked = names.filter((x) => x.link);
  const known = new Set([...firms.seen, ...firms.spellings, ...books.map((b) => b.bankbook.brand)]);
  // 확인할 이름은 새 주만이 아니라 센 주 모두에서 찾는다. 못 보고 지나간 주의 새 표기가 합계에 묻히지 않게
  const seenIn = new Map();
  for (const w of weeks) for (const n of Object.keys(w.names)) seenIn.set(n, [...(seenIn.get(n) ?? []), w.week]);
  const all = [...seenIn.keys()].sort();
  const screen = {
    week,
    weeks: span,
    answers: sum(rows, (r) => r.answers),
    sourcedAnswers: sum(rows, (r) => r.sourced),
    cites,
    broker: { cites: broker, share, oneIn, oneInFits: oneIn !== null && Math.abs(100 / oneIn - share) <= 2.5, companies },
    withoutOwnMover: { names: own.map((c) => c.name), cites: broker - ownCites, share: pct(broker - ownCites, cites) },
    rankPosts: { posts: Object.keys(posts).length, cites: sum(Object.values(posts), (n) => n), top: Math.max(0, ...Object.values(posts)) },
    byAi,
    goneAis: { count: new Set(gone.map((r) => r.key)).size, cites: sum(gone, (r) => r.cites), brokerCites: sum(gone, (r) => sum(Object.values(r.brokerBy), (n) => n)) },
    dotAis: dotAis.map((a) => a.name.replace(' AI', '')),
    dotWeeks,
    names,
    linked: {
      names: linked.length, companies: new Set(linked.map((x) => x.url)).size, allCompanies: new Set(names.map((x) => x.url)).size,
      kinds: Object.fromEntries(['가맹', '운송', '직접 계약', '보관', '?'].map((t) => [t, names.filter((x) => x.tag === t).length])),
    },
    thisWeek: { slots: sum(said, ([, v]) => v[0]), coSlots: sum(co, ([, v]) => v[0]), distinct: said.length, extraSlots: sum(co, ([, v]) => v[1]), example },
    // 앞 이름은 같지만 사람이 확인하지 않아 이어 주는 곳으로 세지 않은 이름
    unapproved: all.filter((n) => rules.isCo(n) && !rules.isLinkedName(n)),
    // 처음 보는 이름. 분류하지 않았고 이어 주는 곳으로 세지 않는다
    newNames: all.filter((n) => !rules.isCo(n) && !known.has(n)),
  };
  namedWeeks.set(screen, seenIn);
  return screen;
}

export function loadMoving(root) {
  const dir = path.join(root, 'data', 'cells');
  const books = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort().map((f) => readJson(path.join(dir, f))).filter((b) => b.bankbook.slug.startsWith('moving-'));
  // 이사 통장도 data/의 이사 파일도 없으면 이사 안을 쓰지 않는 저장소(다른 업종으로 포크)다.
  // 파일은 있는데 통장이 없으면 통장이 빠진 것이므로 건너뛰지 않는다.
  if (!books.length) {
    const kept = ['moving.json', 'moving-firms.json'].filter((f) => fs.existsSync(path.join(root, 'data', f)));
    if (!kept.length) return null;
    throw new Error(`data/cells에 이사 통장이 없음(data/${kept.join(', data/')}은 있음). 이사 안을 쓰지 않는 저장소면 data/moving.json과 data/moving-firms.json을 지움`);
  }
  const firms = path.join(root, 'data', 'moving-firms.json');
  if (!fs.existsSync(firms)) throw new Error('data/moving-firms.json이 없음. 이사 통장의 이름이 어떤 회사인지와 회사 누리집 주소를 사람이 적은 파일이라 없으면 셀 수 없음. 저장소의 것을 되돌림(git checkout -- data/moving-firms.json)');
  return { books, firms: readJson(firms) };
}

// 화면에 근거로 보이는 '순위' 글. 셈(tallyWeek)과 같은 기준으로 같은 글을 묶고, 가장 많이 적힌 제목과 주소를 고른다
export function postsOf(files, firms, rules) {
  const posts = new Map(), top = (m) => [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0];
  const add = (m, k) => m.set(k, (m.get(k) ?? 0) + 1);
  for (const file of files) for (const r of readJson(file).responses) for (const c of r.citations ?? []) {
    const i = rules.brokerOf(c.url);
    if (i < 0 || !isRank(c)) continue;
    const id = postOf(c.url), p = posts.get(id) ?? posts.set(id, { broker: firms.brokers[i].name, cites: 0, titles: new Map(), urls: new Map() }).get(id);
    const u = new URL(c.url);
    for (const k of [...u.searchParams.keys()]) if (k.startsWith('utm_')) u.searchParams.delete(k);
    p.cites++;
    add(p.urls, u.href);
    // 사이트 이름이나 도메인만 적힌 제목은 어느 글인지 알 수 없어 쓰지 않는다
    const title = String(c.title ?? '').replace(/\s+/g, ' ').trim();
    if (title.includes(' ')) add(p.titles, title);
  }
  return [...posts.values()].map((p) => {
    const url = top(p.urls);
    const tail = plain(new URL(url).pathname).replace(/\/+$/, '').split('/').pop().replace(/[_|-]+/g, ' ').replace(/\s+/g, ' ').replace(/( \d{4,})+$/, '').trim();
    // AI 답에 그대로 옮겨진 긴 제목이 있어 40자를 넘기지 않게 줄인다(V22)
    const t = top(p.titles) ?? tail;
    return { broker: p.broker, title: t.length > 36 ? `${t.slice(0, 35).trimEnd()}…` : t, url, cites: p.cites };
  }).sort((a, b) => b.cites - a.cites || a.url.localeCompare(b.url));
}

export function buildMoving({ root, rawDir = path.join(root, 'raw') }) {
  const loaded = loadMoving(root);
  if (!loaded) return null;
  const { books, firms } = loaded;
  const rules = rulesOf(firms, books), latest = books.map((b) => b.weeks.at(-1).week).sort().at(-1);
  const file = path.join(root, 'data', 'moving.json');
  const stored = new Map((fs.existsSync(file) ? readJson(file).weeks : []).map((w) => [w.week, w]));
  const raw = new Map();
  for (const f of fs.existsSync(rawDir) ? fs.readdirSync(rawDir).sort() : []) {
    const week = RAW_FILE.exec(f)?.[1];
    if (week) raw.set(week, [...(raw.get(week) ?? []), path.join(rawDir, f)]);
  }
  // 통장에 적힌 마지막 주까지만 센다. 그 뒤의 원본은 받다가 멈춘 것일 수 있다
  const span = [...new Set([...stored.keys(), ...raw.keys()])].filter((w) => w <= latest).sort().slice(-WINDOW);
  if (span.at(-1) !== latest) throw new Error(`${latest} 주의 이사 답을 센 것이 없음. 그 주의 원본(raw/)이 있는 곳에서 돌림`);
  // 통장 칸에 있는 그 주의 질문 수. 원본이 이보다 적으면 빠진 것이다
  const asked = (week) => new Set(books.flatMap((b) => Object.values(b.weeks.find((w) => w.week === week)?.cells ?? {}).flatMap(Object.keys))).size;
  let key;
  const keyOf = () => (key ??= postKey(rawDir));
  const weeks = span.map((week) => {
    const files = raw.get(week), old = stored.get(week);
    if (files) {
      if (old && files.length < old.files) throw new Error(`${week} 주의 원본이 ${files.length}개. 저장한 집계는 ${old.files}개로 셈. 원본이 빠졌는지 볼 것`);
      if (files.length < asked(week)) throw new Error(`${week} 주의 원본이 ${files.length}개인데 통장 칸의 질문은 ${asked(week)}개. 원본이 빠졌는지 볼 것`);
      return tallyWeek(week, files, firms, rules, keyOf);
    }
    if (old.rules !== rules.hash) throw new Error(`data/moving-firms.json의 셈 분류가 바뀌었는데 ${week} 주의 원본(raw/)이 없어 다시 셀 수 없음`);
    return old;
  });
  const marks = new Set(weeks.filter((w) => Object.keys(w.rankPosts).length).map((w) => w.key));
  if (marks.size > 1 || marks.has(undefined)) throw new Error('주마다 순위 글 번호에 섞은 값이 다름. 저장한 주를 셀 때의 raw/moving-key를 되돌리거나, 모든 주의 원본(raw/)이 있는 곳에서 돌림');
  const out = {
    schema: 'moving/1',
    note: 'node scripts/moving.mjs가 만듦. 손으로 고치지 않음. weeks는 주별 집계, screen은 화면의 수',
    weeks,
    screen: screenOf(weeks, books, firms),
  };
  // 내용이 같으면 다시 쓰지 않는다. 줄 끝만 CRLF인 복제본이 바뀐 것으로 보이지 않게
  const text = JSON.stringify(out, null, 1) + '\n';
  if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n') !== text) {
    fs.writeFileSync(`${file}.tmp`, text);
    fs.renameSync(`${file}.tmp`, file);
  }
  // 모든 주의 원본이 있는 곳에서만 글 목록을 다시 만든다. 없으면 앞의 파일을 둔다(화면은 수가 맞을 때만 보인다)
  if (span.every((w) => raw.has(w))) {
    const list = JSON.stringify({ schema: 'moving-posts/1', note: 'node scripts/moving.mjs가 만듦', week: latest, posts: postsOf(span.flatMap((w) => raw.get(w)), firms, rules) }, null, 1) + '\n';
    const at = path.join(root, 'data', 'moving-posts.json');
    if (!fs.existsSync(at) || fs.readFileSync(at, 'utf8').replace(/\r\n/g, '\n') !== list) fs.writeFileSync(at, list);
  }
  return out.screen;
}

export function report(s) {
  if (!s) return '이사 안의 수는 건너뜀: data/cells에 이사 통장이 없고 data/moving.json과 data/moving-firms.json도 없음';
  const md = (w) => `${+w.slice(5, 7)}/${+w.slice(8, 10)}`;
  const lines = [`이사 안의 수 ${md(s.week)} 주(${s.weeks.length}주): 출처 ${s.cites.toLocaleString('en-US')}번, 중개 회사 홈페이지 ${s.broker.cites}번(${s.broker.share}%), ${s.withoutOwnMover.names.join('·')}을 빼면 ${s.withoutOwnMover.cites}번(${s.withoutOwnMover.share}%), 회사 ${s.broker.companies.length}곳, 지금은 없는 AI ${s.goneAis.count}곳`];
  const at = (n) => { const w = namedWeeks.get(s)?.get(n); return w ? `${n}(${w.map(md).join('·')} 주)` : n; };
  if (s.unapproved.length) lines.push(`주의: 앞 이름은 같지만 확인하지 않아 이어 주는 곳으로 세지 않은 이름: ${s.unapproved.map(at).join(', ')}`);
  if (s.newNames.length) lines.push(`처음 보는 이름 ${s.newNames.length}개(분류하지 않음, 이어 주는 곳으로 세지 않음): ${s.newNames.map(at).join(', ')}`);
  return lines.join('\n');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (process.argv.length > 2) throw new Error('인자를 받지 않음');
    const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
    console.log(report(buildMoving({ root, rawDir: path.resolve(root, process.env.GENRANK_RAW_DIR || 'raw') })));
  } catch (e) {
    console.error(`이사 안의 수를 만들지 못함: ${e.message}\ndata/moving.json은 그대로 둠`);
    process.exitCode = 1;
  }
}
