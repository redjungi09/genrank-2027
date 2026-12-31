// 배포 폴더를 이 컴퓨터에서만 열고, 바깥으로 나가는 요청은 모두 막고 적는다.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';

const TYPE = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', mjs: 'text/javascript; charset=utf-8', css: 'text/css', json: 'application/json', svg: 'image/svg+xml', png: 'image/png', webp: 'image/webp', woff2: 'font/woff2', txt: 'text/plain; charset=utf-8', xml: 'application/xml' };
const AXE = createRequire(import.meta.url).resolve('axe-core/axe.min.js');

// 운영체제가 빈 포트를 고를 때 Chrome과 Node가 막는 포트가 나오면 ERR_UNSAFE_PORT나 fetch failed로 떨어진다. 그때는 다시 고른다.
const UNSAFE = new Set([1719, 1720, 1723, 2049, 3659, 4045, 4190, 5060, 5061, 6000, 6566, 6665, 6666, 6667, 6668, 6669, 6679, 6697, 10080]);
// font: 브라우저 설정의 기본 글자 크기(px). 안 적으면 브라우저 그대로 16px
export async function openSite(dist, { font } = {}) {
  // 배포 주소에 앞길(/genrank-2027/)이 있으면 그 길로 부른 파일도 열어 준다. 없는 주소에는 배포처럼 404.html을 보여 준다.
  const front = (() => { try { return new URL(fs.readFileSync(path.join(dist, 'index.html'), 'utf8').match(/<link rel="canonical" href="([^"]+)"/)[1]).pathname; } catch { return '/'; } })();
  const strip = (p) => (front !== '/' && p.startsWith(front) ? p.slice(front.length - 1) : p), lost = path.join(dist, '404.html');
  const server = http.createServer((q, r) => {
    let f = path.join(dist, decodeURIComponent(strip(new URL(q.url, 'http://x').pathname)));
    if (!path.resolve(f).startsWith(path.resolve(dist))) { r.writeHead(403).end(); return; }
    if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
    if (!fs.existsSync(f)) { if (/text\/html/.test(q.headers.accept ?? '') && fs.existsSync(lost)) r.writeHead(404, { 'content-type': TYPE.html }).end(fs.readFileSync(lost)); else r.writeHead(404).end('없음'); return; }
    r.writeHead(200, { 'content-type': TYPE[path.extname(f).slice(1)] ?? 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
  });
  for (;;) {
    await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
    if (!UNSAFE.has(server.address().port)) break;
    await new Promise((ok) => server.close(ok));
  }
  const base = `http://127.0.0.1:${server.address().port}`, outside = [];
  let browser;
  return {
    base, outside, strip,
    async page(u, { before, ...opt } = {}) {
      browser ??= chromium.launch(font ? { args: [`--blink-settings=defaultFontSize=${font}`] } : {}); // 여러 화면을 함께 열어도 브라우저는 하나만 띄운다
      const ctx = await (await browser).newContext({ locale: 'ko-KR', ...opt });
      await ctx.route((x) => !x.href.startsWith(base) && /^https?:/.test(x.protocol), (r) => { outside.push(r.request().url()); return r.abort(); });
      await before?.(ctx);
      const p = await ctx.newPage(); await p.goto(new URL(u, base).href, { waitUntil: 'load' }); return p;
    },
    async axe(p) { await p.addScriptTag({ path: AXE }); return p.evaluate(async () => (await axe.run(document, { resultTypes: ['violations'] })).violations.filter((v) => ['serious', 'critical'].includes(v.impact)).map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.map((n) => ({ target: String(n.target) })) }))); },
    async lighthouse(u) {
      const [{ default: lh }, { launch }] = await Promise.all([import('lighthouse'), import('chrome-launcher')]);
      // Lighthouse는 Node의 fetch로 Chrome에 붙는다. Chrome이 막힌 포트를 받았으면 끄고 다시 띄운다. 점수를 재기 전이라 결과를 골라 받는 것이 아니다.
      // GENRANK_VERIFY_FIRST_PORT는 이것을 시험하는 예시만 쓴다. 처음 한 번만 그 포트를 부탁한다
      let chrome, again = 0;
      for (;;) {
        chrome = await launch({ port: again ? 0 : Number(process.env.GENRANK_VERIFY_FIRST_PORT ?? 0), chromePath: chromium.executablePath(), chromeFlags: ['--headless=new', '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1'], logLevel: 'silent' });
        if (!UNSAFE.has(chrome.port)) break;
        try { await chrome.kill(); } catch {}
        again++;
      }
      try { const r = await lh(base + u, { port: chrome.port, onlyCategories: ['accessibility', 'seo'], logLevel: 'silent' }); return { again, ...Object.fromEntries(Object.entries(r.lhr.categories).map(([k, v]) => [k, Math.round(v.score * 100)])) }; }
      finally { try { await chrome.kill(); } catch {} }
    },
    async close() { await (await browser)?.close(); server.closeAllConnections(); server.close(); },
  };
}
