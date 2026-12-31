// data/를 읽어 dist를 만든다. 장부(data/ledger)가 아직 없으면 web/example의 예시 데이터로 만들고 "예시"라고 적는다.
// dist는 통째로 새로 만든 뒤 바꿔 끼운다. 만들다 실패하면 앞서 만든 dist가 남는다.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { shell } from './shell.mjs';
import { homeBody as movingBody, homeMeta, namesBody, namesMeta, nameInfo, checkScreen, APP, LIST, NAMES, SHARE_ALT } from './moving-view.mjs';
import { allBody, checkPosts, missingBody, movingIndex, qPage, questionBody } from './moving-pages.mjs';
import { md } from './util.mjs';
import { SHOW_CITED } from './switch.mjs';

const WEB = path.dirname(fileURLToPath(import.meta.url));
export const EXAMPLE = path.join(WEB, 'example');
const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const jsonFiles = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort() : []);

// 통장 화면(/brands/, /b/)의 코드. 공개 폴더에는 없다(결정 0053). 없으면 늘 이사 화면만 만든다
const BRAND = fs.existsSync(path.join(WEB, 'render.mjs'))
  ? Object.assign({}, ...await Promise.all(['render', 'past', 'agree', 'made-up'].map((m) => import(`./${m}.mjs`))))
  : null;

// 첫 화면 맨 위에 올릴 수 있는 통장의 두 주: 같은 횟수로 물었고, 빠지거나 새로 잰 칸이 없어 남음+빠짐=지난주, 남음+새로 나옴=이번 주가 맞는 것
function comparable(weeks) {
  const [prev, now] = [weeks.at(-2), weeks.at(-1)];
  if (!prev || now.opening || now.comparedTo !== prev.week) return null;
  if (prev.asked !== now.asked || [prev.unmeasured, now.unmeasured, now.newlyMeasured, now.droppedMeasured].some(Boolean)) return null;
  if (!(now.deposit + now.withdraw) || prev.balance - now.withdraw !== now.balance - now.deposit) return null;
  return { from: prev.week, to: now.week, asked: now.asked, before: prev.balance, now: now.balance, deposit: now.deposit, withdraw: now.withdraw, method: BRAND.methodChange(now.marks) };
}

// movingOnly: 배포판. 이사 화면만 내고 다른 업종의 통장 쪽, 목록, 예시 쪽은 뺀다(결정 0045). 코드는 남긴다
export function buildSite({ root, data, out = path.join(root, 'dist'), cited = SHOW_CITED, movingOnly: asked = false }) {
  const movingOnly = asked || !BRAND;
  const real = path.join(root, 'data');
  const has = (dir) => jsonFiles(path.join(real, dir)).length > 0;
  // 칸 파일은 있는데 장부가 없으면 예시 화면으로 바꿔 끼우지 않고 멈춘다. 앞서 만든 화면이 남는다
  if (!data && has('cells') && !has('ledger')) throw new Error('data/cells는 있는데 장부(data/ledger)가 없음. node scripts/calc.mjs를 먼저 돌려야 함');
  const from = data ?? (has('ledger') ? real : EXAMPLE);
  const example = from === EXAMPLE;
  const siteUrl = readJson(path.join(root, 'deploy', 'site.json')).url;
  if (!/^https:\/\/\S+\/$/.test(siteUrl)) throw new Error('deploy/site.json의 url은 https://로 시작하고 /로 끝나야 함');

  const next = `${out}.next`, old = `${out}.old`;
  for (const d of [next, old]) fs.rmSync(d, { recursive: true, force: true });
  fs.mkdirSync(next, { recursive: true });
  const write = (name, body) => {
    fs.mkdirSync(path.dirname(path.join(next, name)), { recursive: true });
    fs.writeFileSync(path.join(next, name), body);
  };

  // 이름표(data/names.json): 보여 줄 이름, 찾을 때 대 볼 다른 이름, 브랜드가 아닌 통장, 같은 서비스로 보이는 통장
  const optional = (name) => (fs.existsSync(path.join(from, name)) ? readJson(path.join(from, name)) : {});
  const names = optional('names.json').bankbooks ?? {};
  const named = (bankbook) => {
    const tag = names[bankbook.slug] ?? {};
    const other = tag.sameAs && names[tag.sameAs.slug] && fs.existsSync(path.join(from, 'cells', `${tag.sameAs.slug}.json`)) ? names[tag.sameAs.slug] : null;
    return {
      ...bankbook,
      name: tag.display ?? bankbook.brand,
      terms: [...new Set([bankbook.brand, tag.display, ...(tag.aliases ?? []), ...(tag.maker ?? [])].filter(Boolean))],
      hide: tag.hide ?? null,
      sameAs: other ? { slug: tag.sameAs.slug, name: other.display ?? other.brand, note: tag.sameAs.note } : null,
    };
  };

  const links = optional('links.json');
  // 이름이 없던 질문과 확인할 글(scripts/todo-build.mjs). 통장 화면마다 그 통장 것만 건넨다
  const todo = optional('todo.json');
  // 이사 안의 수(scripts/moving.mjs)가 있으면 첫 화면은 이사 화면이고 통장 목록은 LIST로 옮긴다. 없으면(포크) 목록이 첫 화면이다
  const moving = !example && fs.existsSync(path.join(from, 'moving.json')) ? readJson(path.join(from, 'moving.json')) : null;
  if (moving) checkScreen(moving);
  if (movingOnly && !moving) throw new Error('이사 화면의 자료(data/moving.json)가 없어 배포판을 만들 수 없음');
  const list = moving ? LIST : '', commonAlt = moving ? SHARE_ALT : undefined;
  const books = [], ais = new Set(), entries = [];
  let lastWeek = '';
  const cells = jsonFiles(path.join(from, 'cells')).map((f) => readJson(path.join(from, 'cells', f)));
  const past = movingOnly ? null : BRAND.pastRecord(cells, new Set(Object.keys(names).filter((slug) => names[slug].hide)));
  // 남은 비율의 범위는 같은 주를 센 근거표(g1)가 있을 때만 적는다
  const g1 = optional('g1/결과.json');
  const range = past && g1.weeks?.at(-1) === past.to ? g1.primary?.ciByQuestion : null;
  for (const book of cells) {
    const ledger = readJson(path.join(from, 'ledger', `${book.bankbook.slug}.json`));
    if (ledger.schema !== 'ledger/1' || !ledger.weeks.length) throw new Error(`${book.bankbook.slug}: 장부를 읽을 수 없음`);
    const known = new Set(book.weeks.map((w) => w.week));
    const gone = ledger.weeks.find((w) => !known.has(w.week));
    if (gone) throw new Error(`${book.bankbook.slug}: 장부의 ${gone.week} 주가 칸 파일에 없음`);
    book.bankbook = named(book.bankbook);
    // 통장 이름이 적힌 공유 그림(node web/make-share.mjs). 없으면 공통 그림
    const own = path.join(WEB, 'share', `${book.bankbook.slug}.png`);
    // 첫 화면 목록에서 뺀 통장은 공유에도 이름을 적지 않은 공통 그림을 쓴다(감사 72번)
    const image = !example && !book.bankbook.hide && fs.existsSync(own) ? `share/${book.bankbook.slug}.png` : 'share.png';
    if (image !== 'share.png' && !movingOnly) write(image, fs.readFileSync(own));
    const mine = todo.weeks ? { weeks: todo.weeks, entry: todo.bankbooks[book.bankbook.slug] ?? null } : null;
    if (!movingOnly) write(`b/${book.bankbook.slug}/index.html`, BRAND.bankbookPage({ book, ledger, siteUrl, example, links, image, past, todo: mine, cited, list, commonAlt }));
    const latest = ledger.weeks.at(-1);
    entries.push({ book, latest, weeks: ledger.weeks });
    books.push({ ...book.bankbook, judged: latest.total.line !== 1, change: latest.opening ? null : { deposit: latest.deposit, withdraw: latest.withdraw }, remethod: latest.opening && latest.segment > 1, method: movingOnly ? null : BRAND.methodChange(latest.marks), hero: movingOnly ? null : comparable(ledger.weeks) });
    for (const a of book.ais) ais.add(a.id);
    if (ledger.weeks.at(-1).week > lastWeek) lastWeek = ledger.weeks.at(-1).week;
  }
  if (!books.length) throw new Error(`${from}에 통장이 없음`);
  books.ais = ais.size;

  for (const m of movingOnly ? [] : BRAND.madeUpBooks(lastWeek)) write(`example/${m.line}/index.html`, BRAND.bankbookPage({ book: m.book, ledger: m.ledger, siteUrl, example, made: m, list }));

  // 옮긴 목록의 공유 그림은 원래 그림이고, share.png(사이트 공통 그림)는 첫 화면의 것이 된다
  if (!movingOnly) write(`${list}index.html`, BRAND.homePage({ books, lastWeek, siteUrl, example, past, range, agree: BRAND.agreeDrop(entries, lastWeek), last: BRAND.lastCompare(entries, lastWeek), path: list, image: moving ? 'share-list.png' : undefined }));
  const extra = [];
  if (moving) {
    const latest = ` data-latest="${moving.screen.week}"`, page = { siteUrl, example, css: 'moving.css', js: 'moving.js' };
    write('index.html', shell({ ...page, ...homeMeta(moving), url: siteUrl, base: '', body: movingBody(moving, { movingOnly }), bodyAttr: `${latest} class="start"`, imageAlt: SHARE_ALT }));
    const s = moving.screen, index = movingIndex(s, cells), posts = checkPosts(s, optional('moving-posts.json'));
    const inner = (name, meta, body, cls) => {
      write(`${NAMES}${name}`, shell({ ...page, ...meta, url: siteUrl + NAMES + name.replace(/^index\.html$/, ''), base: '../', body, bodyAttr: `${cls ? ` class="${cls}"` : ''}${latest}`, imageAlt: SHARE_ALT }));
      if (name !== 'index.html') extra.push(NAMES + name);
    };
    inner('index.html', namesMeta(moving), namesBody(moving, index), 'names');
    for (const n of s.names.filter((x) => index.slugs[x.name])) {
      const info = nameInfo(s, n);
      // 화면의 두 줄을 검색 설명에서는 한 줄로 잇는다. 마침표가 겹치지 않게 떼고 붙인다(감사 235번)
      const week = info.week.split('\n').map((line) => line.replace(/\.$/, '')).join('. ');
      inner(`${index.slugs[n.name]}.html`, { title: `${n.name}: ${info.verdict} · ${APP}`, desc: `${n.name}: ${week}. 회사 안내를 줄인 말과 ${s.dotWeeks.length}주 추천 칸을 보고, 업체에 보낼 문자를 복사해요.` }, namesBody(moving, { ...index, name: n.name }), 'names');
    }
    for (const q of index.questions) {
      q.links = Object.fromEntries(Object.entries(index.slugs).map(([k, v]) => [k, `${v}.html`]));
      inner(qPage(q.slug), { title: `${q.text} · ${APP}`, desc: `${md(s.week)} 주 AI 답에서 "${q.text}"에 추천으로 나온 이사 이름과, 그곳이 직접 나르는 곳인지.` }, questionBody(s, q), 'page');
    }
    inner('all.html', { title: `이사 답의 질문과 셈 방법 · ${APP}`, desc: `AI에게 물은 이사 질문, 중개 회사 홈페이지의 ‘순위’ 글, 세는 방법. ${md(s.week)} 주까지.` }, allBody(s, index, posts), 'page');
    for (const f of ['moving.css', 'moving.js']) fs.copyFileSync(path.join(WEB, f), path.join(next, f));
    if (!movingOnly) write('share-list.png', fs.readFileSync(path.join(WEB, 'share.png')));
  }
  const base = new URL(siteUrl).pathname;
  write('404.html', movingOnly
    ? shell({ title: `화면을 찾지 못했어요 · ${APP}`, desc: `이 주소에는 ${APP} 화면이 없어요.`, url: `${siteUrl}404.html`, siteUrl, base, example, noindex: true, body: missingBody(base), css: 'moving.css', js: 'moving.js', bodyAttr: ' class="page"' })
    : BRAND.missingPage({ books, siteUrl, example, list }));
  write('share.png', fs.readFileSync(path.join(WEB, moving ? 'moving.png' : 'share.png')));
  if (!movingOnly) write('pages.json', `${JSON.stringify({ schema: 'pages/1', home: '/', ...(moving ? { list: `/${LIST}`, names: `/${NAMES}` } : {}), pages: books.map((b) => ({ url: `/b/${b.slug}/`, slug: b.slug })) })}\n`);
  write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${['', ...(moving ? [NAMES, ...extra, ...(movingOnly ? [] : [LIST])] : []), ...(movingOnly ? [] : books.filter((b) => !b.hide).map((b) => `b/${b.slug}/`))].map((u) => `<url><loc>${siteUrl}${u}</loc></url>`).join('\n')}\n</urlset>\n`);
  write('.nojekyll', '');
  // style.css와 app.js는 통장 화면만 쓴다. 이사 화면만 내는 배포판에는 넣지 않는다(감사 236번)
  if (!movingOnly) for (const f of ['style.css', 'app.js']) fs.copyFileSync(path.join(WEB, f), path.join(next, f));

  if (fs.existsSync(out)) fs.renameSync(out, old);
  fs.renameSync(next, out);
  fs.rmSync(old, { recursive: true, force: true });
  return out;
}
