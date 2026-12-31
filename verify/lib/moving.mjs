// 이사 첫 화면과 이름 화면(결정 0037, 0041). V65는 수를, V66은 길과 측정 주와 검색 정보를 본다. 제품의 scripts/moving.mjs와 web/moving-view.mjs는 부르지 않는다.
import fs from 'node:fs';
import path from 'node:path';
import { parse } from 'node-html-parser';
import { Missing, everyPage, read, squash, walk } from './checks.mjs';
import { HOME, LIST, NAMES, NOWHERE, each, site } from './design.mjs';
import { md } from './past.mjs';

const json = (c, f) => { const p = path.join(c.root, f); return fs.existsSync(p) ? JSON.parse(read(p)) : null; };
const sum = (l) => l.reduce((a, b) => a + b, 0), num = (n) => n.toLocaleString('ko-KR'), one = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : 0), pct = (n) => `${n.toFixed(1)}%`;
const bare = (t) => t.replace(/[\s\u00A0]+/g, '');
// 이사 화면이 없는 판(포크, 예시)은 볼 것이 없다. 제품 코드에는 있는데 화면이나 자료만 없으면 떨어뜨린다
function moving(c) {
  const m = json(c, 'data/moving.json'), pages = NAMES(c) && (c.only || LIST(c) !== HOME(c)), code = fs.existsSync(path.join(c.root, 'web/moving-view.mjs'));
  if (!m && !pages && !code) return null;
  if (!m) throw new Missing('data/moving.json 없음'); if (!pages) throw new Missing('pages.json에 이사 화면(names)과 옮긴 목록(list)이 없음');
  return { m, s: m.screen ?? {}, firms: json(c, 'data/moving-firms.json') ?? {} };
}

// ---------- V65 수 ----------
// 저장한 주별 집계에서 화면의 수를 다시 센다
export function recount({ m, firms }) {
  const W = m.weeks, live = firms.ais ?? {}, rows = W.flatMap((w) => Object.entries(w.ais).map(([id, a]) => ({ id, ...a }))), by = new Map(), posts = new Map(), last = W.at(-1);
  for (const r of rows) for (const [k, n] of Object.entries(r.brokerBy)) by.set(k, (by.get(k) ?? 0) + n); for (const w of W) for (const [k, n] of Object.entries(w.rankPosts)) posts.set(k, (posts.get(k) ?? 0) + n);
  const cites = sum(rows.map((r) => r.cites)), broker = sum([...by.values()]), gone = rows.filter((r) => !live[r.id]), own = (firms.brokers ?? []).filter((b) => b.alsoMoves).map((b) => b.name), left = broker - sum(own.map((k) => by.get(k) ?? 0));
  const tie = (k) => { const l = rows.flatMap((r) => (r.ties[k] ? [[r, ...r.ties[k]]] : [])); return { rec: sum(l.map((x) => x[1])), tied: sum(l.map((x) => x[2])), old: sum(l.filter(([r]) => !live[r.id]).map((x) => x[1])) }; };
  return { weeks: W.map((w) => w.week), week: last.week, cites, broker, share: one(broker, cites), by, own, left, leftShare: one(left, cites), posts: posts.size, rank: sum([...posts.values()]), top: Math.max(0, ...posts.values()), byAi: Object.entries(live).map(([id, name]) => { const l = rows.filter((r) => r.id === id); return [name, sum(l.map((r) => r.withBroker)), sum(l.map((r) => r.sourced))]; }).filter((x) => x[2]), gone: new Set(gone.map((r) => r.id)).size, distinct: Object.keys(last.names).length, tie };
}
// 원본이 있는 곳에서는 저장한 집계도 원본과 견준다
function fromRaw(c, T, firms) {
  const dir = path.join(c.root, (() => { try { return c.cfg.raw ?? 'raw'; } catch { return 'raw'; } })()), hosts = (firms.brokers ?? []).flatMap((b) => b.hosts.map((h) => [h, b.name]));
  const fl = walk(dir).filter((f) => { const x = path.basename(f).match(/^questions_.*moving.*_results_week=(\d{4}-\d\d-\d\d)\.json$/); return x && T.weeks.includes(x[1]); }); if (!fl.length) return null;
  let cites = 0; const by = new Map();
  for (const f of fl) for (const r of JSON.parse(read(f)).responses ?? []) for (const x of r.citations ?? []) { cites++; let h = ''; try { h = new URL(x.url).hostname.toLowerCase(); } catch {} const k = hosts.find(([y]) => h === y || h.endsWith(`.${y}`))?.[1]; if (k) by.set(k, (by.get(k) ?? 0) + 1); }
  return { cites, by };
}
const TOKEN = /\d[\d,]*(?:\.\d+)?(?:번|개|곳|%)|\d+\/\d+/g;
// 화면 글에 있어야 할 말(want)이 다 있고, 근거를 모르는 수가 없어야 한다
function told(where, text, want, dates) {
  const t = bare(text), bad = want.filter((w) => ![w].flat().some((x) => t.includes(bare(x)))).map((w) => `${where}: 다시 세면 "${[w].flat()[0]}"인데 화면에 없음`), known = new Set([...want.flat().flatMap((w) => bare(w).match(TOKEN) ?? []), ...dates, '1번']);
  const odd = [...new Set(t.match(TOKEN) ?? [])].filter((x) => !known.has(x)); if (odd.length) bad.push(`${where}: 자료에 없는 수 ${odd.slice(0, 4).join(', ')}`);
  return bad;
}
const day = (w, n) => md(new Date(Date.parse(w) + n * 864e5).toISOString().slice(0, 10));
export const v65 = async (c) => {
  c.pages; const M = moving(c); if (!M) { c.note = '이사 화면이 없는 판'; return []; }
  const { s, firms } = M, T = recount(M), bad = [], eq = (what, got, want) => { if (JSON.stringify(got) !== JSON.stringify(want)) bad.push(`data/moving.json의 ${what}: ${JSON.stringify(got)}, 주별 집계에서 다시 세면 ${JSON.stringify(want)}`); };
  const companies = [...T.by].filter(([, n]) => n).sort((a, b) => b[1] - a[1]);
  eq('screen.weeks', s.weeks, T.weeks); eq('screen.week', s.week, T.week); eq('screen.cites', s.cites, T.cites); eq('broker', [s.broker?.cites, s.broker?.share], [T.broker, T.share]); eq('broker.companies', Object.fromEntries((s.broker?.companies ?? []).map((x) => [x.name, x.cites]).sort()), Object.fromEntries([...companies].sort()));
  eq('rankPosts', [s.rankPosts?.posts, s.rankPosts?.cites, s.rankPosts?.top], [T.posts, T.rank, T.top]); eq('byAi', Object.fromEntries((s.byAi ?? []).map((x) => [x.ai, [x.hit, x.of]]).sort()), Object.fromEntries(T.byAi.map(([k, ...v]) => [k, v]).sort())); eq('goneAis.count', s.goneAis?.count ?? 0, T.gone); eq('withoutOwnMover', T.own.length ? [s.withoutOwnMover?.cites, s.withoutOwnMover?.share] : null, T.own.length ? [T.left, T.leftShare] : null); eq('thisWeek.distinct', s.thisWeek?.distinct, T.distinct);
  for (const n of s.names ?? []) if (n.tie) { const k = (firms.ties ?? []).find((x) => JSON.stringify(x.prefixes) === JSON.stringify(n.tie.prefixes))?.broker, w = T.tie(k); eq(`names "${n.name}"의 tie`, [n.tie.rec, n.tie.tied, n.tie.old], [w.rec, w.tied, w.old]); }
  // 이름마다의 추천 칸은 통장 칸 파일에서 다시 센다
  const id = Object.fromEntries(Object.entries(firms.ais ?? {}).map(([k, v]) => [v, k]));
  for (const n of s.names ?? []) { const b = c.cells.find((x) => x.bankbook.brand === n.name && (!n.slug || n.slug === x.bankbook.slug)); if (!b) { bad.push(`이름 화면의 "${n.name}"에 맞는 통장 칸 파일이 없음`); continue; } eq(`names "${n.name}"의 dots`, n.dots, s.dotAis.map((a) => s.dotWeeks.map((w) => { const v = Object.values(b.weeks.find((x) => x.week === w)?.cells?.[id[a]] ?? {}); return v.some((x) => x === 1) ? 1 : v.some((x) => x === 0) ? 0 : 2; }))); }
  const R = fromRaw(c, T, firms); if (R && (R.cites !== T.cites || companies.some(([k, n]) => R.by.get(k) !== n) || R.by.size !== companies.length)) bad.push(`저장한 집계가 원본과 다름: 출처 ${T.cites}, 원본에서 세면 ${R.cites}`);

  // 첫 화면
  const h = c.html(HOME(c)), main = h?.querySelector('main'); if (!main) return [...bad, '첫 화면에 main이 없음']; const x = parse(main.toString().replace(/<\/(li|p|div|h\d|button)>/g, '¶$&')); /* 붙어 있는 칸의 수가 한 수로 이어지지 않게 */ x.querySelectorAll('script').forEach((e) => e.remove());
  const dates = [md(T.weeks[0]), md(T.week), day(T.week, 8)], want = T.broker ? [`출처가 ${num(T.cites)}번`, `${num(T.broker)}번(${pct(T.share)})`, `${companies.length}곳만`, ...companies.map(([k, n]) => [`${k} ${num(n)}번`, `${num(n)}번${k}`]), ...T.byAi.map(([k, a, b]) => `${k}${a}/${b}`), ...(T.rank ? [`글 ${num(T.posts)}개가 ${num(T.rank)}번`] : []), ...(T.own.length ? [`빼면 ${num(T.left)}번(${pct(T.leftShare)})`] : []), ...(T.gone ? [`지금은 없는 AI ${T.gone}곳`] : [])] : [];
  const ratio = bare(x.text).match(/출처(\d+)번중1번/), known = [...dates, ...(ratio ? [`${ratio[1]}번`] : [])]; bad.push(...told('첫 화면', x.text, want, known));
  if (ratio && Math.abs(T.share - 100 / ratio[1]) > 100 / ratio[1] / 10) bad.push(`첫 화면: "출처 ${ratio[1]}번 중 1번"이라는데 다시 세면 ${pct(T.share)}`);
  const desc = h.querySelector('meta[name=description]')?.getAttribute('content') ?? ''; bad.push(...told('첫 화면의 검색 설명', desc, [`${num(T.cites)}번`], [...known, ...want.flat().flatMap((w) => bare(w).match(TOKEN) ?? []), `${companies.length}곳`]));
  const boxes = (sel) => sum(x.querySelectorAll(sel).map((e) => (e.getAttribute('d')?.match(/M/g) ?? []).length)), drawn = [boxes('#boxes .other'), boxes('#boxes .co'), boxes('#boxes .rank')]; if (x.querySelector('#boxes')) { if (JSON.stringify(drawn) !== JSON.stringify([T.cites - T.broker, T.broker, T.rank])) bad.push(`첫 화면 그림의 상자: 다른 곳 ${drawn[0]}, 중개 ${drawn[1]}, 순위 ${drawn[2]}개. 다시 세면 ${T.cites - T.broker}, ${T.broker}, ${T.rank}`); bad.push(...told('첫 화면 그림의 설명', x.querySelector('#boxes').closest('svg')?.getAttribute('aria-label') ?? '', [`${num(T.cites)}번`, `${num(T.broker)}개`], [])); }
  else bad.push('첫 화면에 상자 그림(#boxes)이 없음');
  bad.push(...await tapped(c, { s, T, companies }));
  c.note = `출처 ${num(T.cites)}번, 중개 ${num(T.broker)}번, 이름 ${s.names?.length ?? 0}개를 눌러 봄. 문자 ${c.letters}번을 줄까지 견줌. ${R ? '원본과도 견줌' : '원본이 없어 저장한 집계까지만 봄'}`; return bad;
};
// 업체에 보낼 문자: 화면에 보이는 글, 문자 앱에 넣는 글, 복사되는 글이 줄바꿈과 빈칸까지 한 글자도 다르지 않아야 한다.
// 보이는 글은 innerText라 CSS가 줄을 합치면 합쳐진 대로 나온다. 줄바꿈을 뭉개고 견주면 줄이 어긋난 것을 모른다
const CLIP = { before: (x) => x.addInitScript(() => { window.copiedText = null; const f = (t) => { window.copiedText = String(t); return Promise.resolve(); }; if (navigator.clipboard) navigator.clipboard.writeText = f; else Object.defineProperty(navigator, 'clipboard', { value: { writeText: f } }); }) };
const off = (seen, got) => { const a = seen.split('\n'), b = got.split('\n'), i = a.findIndex((l, k) => l !== b[k]), k = i < 0 ? a.length : i; return `보이는 글 ${a.length}줄, 그 글 ${b.length}줄. ${k + 1}째 줄 "${(a[k] ?? '').slice(0, 24)}" / "${(b[k] ?? '').slice(0, 24)}"`; };
async function letter(q) {
  const g = await q.evaluate(() => { const e = document.querySelector('#sms'), href = document.querySelector('#open')?.getAttribute('href') ?? ''; let app = null; try { app = decodeURIComponent(href.match(/^sms:[^?]*\?(?:[^#]*&)?body=([^&#]*)/)?.[1] ?? ''); } catch { /* 깨진 주소 */ } window.copiedText = null; return { seen: e?.checkVisibility() ? e.innerText : '', app }; }), e = [];
  if (!g.seen.trim()) return ['보낼 문자(#sms)가 안 보임'];
  if (!g.app) e.push('문자 앱 링크(#open)에 넣는 글이 없음'); else if (g.app !== g.seen) e.push(`문자 앱에 넣는 글이 보이는 글과 다름(${off(g.seen, g.app)})`);
  const b = q.locator('#copy:visible'); if (!await b.count()) return [...e, '문자를 복사하는 버튼(#copy)이 안 보임'];
  await b.click(); const c = await q.evaluate(() => window.copiedText); if (c === null) e.push('복사 버튼을 눌러도 복사되는 글이 없음'); else if (c !== g.seen) e.push(`복사되는 글이 보이는 글과 다름(${off(g.seen, c)})`);
  return e;
}
// 눌러야 나오는 수. 회사마다, 이름마다 모두 누른다
const tapped = async (c, { s, T, companies }) => site(async (_, w) => {
  const bad = [], p = await w.page(HOME(c)), text = (sel) => p.$eval(sel, (e) => e.innerText).then(squash).catch(() => '');
  for (const b of await p.locator('button[aria-controls]').all()) { await b.click(); const chips = await p.locator('[data-k]:visible').all(); for (const chip of chips) { const label = squash(await chip.innerText()); await chip.click(); const said = bare(await text('#say')), hit = companies.find(([k]) => bare(label).endsWith(bare(k))); if (hit && !said.includes(bare(`${hit[0]} 홈페이지 ${num(hit[1])}번`))) bad.push(`첫 화면에서 "${label}"을(를) 누르면 "${said.slice(0, 30)}". 다시 세면 ${num(hit[1])}번`); } }
  const at = { sel: '[data-n]', of: async (q) => q.evaluate(() => { const t = (x) => { const e = document.querySelector(x); return e && e.checkVisibility() ? e.innerText.replace(/\s+/g, ' ').trim() : ''; }; return { verdict: t('#verdict'), pick: t('#pick'), tie: t('#tie'), sms: t('#sms'), dots: [...document.querySelectorAll('#book li')].map((l) => [l.firstElementChild?.innerText.trim(), [...l.querySelectorAll('i')].map((i) => (i.classList.contains('on') ? 1 : i.classList.contains('na') ? 2 : 0)), l.querySelector('[aria-label]')?.getAttribute('aria-label') ?? '']) }; }) };
  const q = await w.page(NAMES(c), CLIP), list = await q.locator(at.sel).all(), names = await Promise.all(list.map((b) => b.getAttribute('data-n'))); if (JSON.stringify([...names].sort()) !== JSON.stringify((s.names ?? []).map((n) => n.name).sort())) bad.push(`이름 화면의 이름 ${names.length}개가 자료의 ${s.names?.length}개와 다름`);
  for (const [i, b] of list.entries()) {
    const n = s.names.find((y) => y.name === names[i]); if (!n) continue; await b.click(); const g = await at.of(q), e = [], col = (k) => n.dots.map((d) => d.at(k)), now = col(-1), say = (f, t) => { if (!bare(g[f]).includes(bare(t))) e.push(`"${t}"이(가) 없음`); };
    say('verdict', n.short); say('pick', `${md(T.week)} 주 AI ${now.filter((y) => y !== 2).length}곳 중 ${now.filter((y) => y === 1).length}곳`); if (s.dotWeeks.length > 1) { const y = col(-2); say('pick', `${md(s.dotWeeks.at(-2))} 주는 ${y.filter((z) => z !== 2).length}곳 중 ${y.filter((z) => z === 1).length}곳`); }
    if (n.tie?.rec) { say('tie', n.tie.tied ? `${num(n.tie.rec)}개 중 ${num(n.tie.tied)}개` : `${num(n.tie.rec)}개 가운데`); if (n.tie.old) say('tie', `없는 AI의 답 ${num(n.tie.old)}개`); if (!n.tie.tied && !/없음|없습니다/.test(g.tie)) e.push('0개인데 없다고 적지 않음'); } else if (!n.tie && g.tie) e.push('이어 주지 않는 이름에 홈페이지 줄이 보임');
    say('sms', `${n.short} 견적`); e.push(...await letter(q));
    n.dots.forEach((d, k) => { const y = g.dots[k]; if (!y || y[0] !== s.dotAis[k] || JSON.stringify(y[1]) !== JSON.stringify(d) || !y[2].includes(`${d.filter((z) => z === 1).length}주 추천`)) e.push(`${s.dotAis[k]} 칸이 자료와 다름`); });
    if (e.length) bad.push(`이름 화면에서 "${n.name}"을(를) 누르면 ${e.slice(0, 2).join(', ')}`);
  }
  // 이름마다의 쪽은 누르기 전에 적혀 있는 문자를, 목록에 없는 이름은 넣었을 때 만들어지는 문자를 본다
  const own = walk(path.join(c.dist, NAMES(c))).filter((f) => f.endsWith('.html') && path.basename(f) !== 'index.html' && /id="sms"/.test(read(f))).map((f) => `/${path.relative(c.dist, f).replaceAll('\\', '/')}`);
  bad.push(...(await each([...own, `${NAMES(c)}?q=${encodeURIComponent(NOWHERE)}`], async (u) => { const y = await w.page(u, CLIP), l = await letter(y); await y.context().close(); return l.map((m) => `${decodeURIComponent(u)}: ${m}`); })).flat());
  c.letters = names.length + own.length + 1;
  const more = bare(await q.locator('main').evaluate((e) => e.textContent)), k = s.linked ?? {}; for (const t of [`이름 ${s.names?.length}개 중 ${k.names}개`, `추천 ${num(s.thisWeek?.slots ?? -1)}번 중 ${num(s.thisWeek?.coSlots ?? -1)}번`, `주 이름은 ${num(T.distinct)}개`]) if (!more.includes(bare(t))) bad.push(`이름 화면: 다시 세면 "${t}"인데 화면에 없음`);
  return bad;
})(c);

// ---------- V66 길, 측정 주, 검색 정보 ----------
// 스크립트 없이 읽는 HTML에서 본다. 갱신이 늦을 때의 알림은 V52가, 출처 문구는 V07이 세 화면 모두에서 본다
export function v66(c) {
  const M = moving(c); if (!M) { c.note = '이사 화면이 없는 판'; return []; }
  const home = HOME(c), list = LIST(c), names = NAMES(c), seen = {}, week = { [list]: c.cells.map((x) => x.weeks.at(-1).week).sort().at(-1), ...Object.fromEntries([home, names, ...c.inner].map((u) => [u, M.s.week])) }, end = c.cells.map((x) => x.weeks.at(-1).week).sort().at(-1), views = [...new Set([home, list, names, ...c.inner])], to = (h, u) => new Set(h.querySelectorAll('a[href]').filter((a) => !/display:\s*none/.test(a.getAttribute('style') ?? '') && !a.hasAttribute('hidden') && squash(a.text)).map((a) => new URL(a.getAttribute('href'), `http://x${u}`)).filter((y) => y.host === 'x').map((y) => y.pathname));
  const need = { ...Object.fromEntries(c.inner.map((u) => [u, [home]])), [list]: [], [names]: [home], [home]: [names, ...(list === home ? [] : [list])] }; // 목록에서 첫 화면으로 돌아가는 길은 아직 없다(감사 189번)
  c.note = `${[...new Set([home, list, names])].join(', ')}${c.inner.length ? `, 안쪽 ${c.inner.length}쪽` : ''}`;
  // 이사 자료가 통장보다 옛 주면 첫 화면만 지난주에 머문다. 갱신이 한쪽만 된 것이다
  const late = M.s.week < end ? [`이사 화면은 ${M.s.week} 주인데 통장은 ${end} 주까지 있음`] : [];
  return late.concat(everyPage(c, views, (h, u) => {
    const bad = [], get = (n) => h.querySelector(`meta[name="${n}"],meta[property="${n}"]`)?.getAttribute('content') ?? '', go = to(h, u), src = h.querySelectorAll('p,li,footer,small').map((e) => squash(e.text)).filter((t) => /출처: ?GenRank\.com/.test(t));
    for (const y of need[u]) if (!go.has(y)) bad.push(`${y}(으)로 가는 링크가 없음`);
    if (!squash(h.querySelector('main')?.text ?? '').includes(md(week[u])) && !h.text.includes(week[u])) bad.push(`가장 새 측정 주 ${md(week[u])}이(가) 없음`); else if ((u !== list || list === home) && !src.some((t) => t.includes(md(week[u])))) bad.push(`출처 옆에 측정 주 ${md(week[u])}이(가) 없음`);
    for (const [k, v] of [['제목', h.querySelector('title')?.text ?? ''], ['설명', get('description')], ['공유 제목', get('og:title')], ['공유 설명', get('og:description')]]) { if (!v.trim()) bad.push(`${k}이(가) 비어 있음`); else if (seen[k + v]) bad.push(`${k}이(가) ${seen[k + v]}와 같음`); seen[k + v] = u; }
    const canon = h.querySelector('link[rel=canonical]')?.getAttribute('href') ?? '', own = (x) => { try { return new URL(x).pathname.endsWith(u); } catch { return false; } }; if (!own(canon)) bad.push(`정식 주소(canonical)가 이 화면의 것이 아님: "${canon}"`); if (!own(get('og:url'))) bad.push('공유 주소(og:url)가 이 화면의 것이 아님');
    const pic = get('og:image'); if (!pic) bad.push('공유 그림이 없음'); else { const f = walk(c.dist).map((y) => `/${path.relative(c.dist, y).replaceAll('\\', '/')}`).find((y) => new URL(pic).pathname.endsWith(y)); if (!f) bad.push(`공유 그림 파일이 배포 폴더에 없음: ${pic}`); }
    if (h.querySelectorAll('h1').length !== 1) bad.push(`큰 제목(h1)이 ${h.querySelectorAll('h1').length}개`);
    return bad;
  }));
}
