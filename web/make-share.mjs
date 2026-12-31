// 공유 그림을 만들어 web/share.png(첫 화면)와 web/share/<통장>.png에 둔다: node web/make-share.mjs
// 브라우저로 그리므로 verify/node_modules가 있어야 한다. 그림에는 바뀌지 않는 이름만 넣고 숫자는 넣지 않는다.
// 빌드(web/site.mjs)는 만들어 둔 그림을 복사만 한다. 통장이 늘거나 이름표가 바뀌면 다시 돌린다.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { esc, LIMIT } from './util.mjs';
import { APP, LIMIT as MOVING_LIMIT } from './moving-view.mjs';

const WEB = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.join(WEB, '..');
const { chromium } = createRequire(path.join(ROOT, 'verify', 'package.json'))('playwright');
const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));

// 잔은 표식 하나만 그린다. 여러 잔의 높이를 그리면 그 브랜드의 숫자처럼 읽힌다
const glass = `<svg viewBox="0 0 44 60" width="150" height="205"><path fill="#1a4fd6" d="M7 30L9.8 55.6H34.2L37 30Z"/><path fill="none" stroke="#111111" stroke-width="2.4" d="M3 3L9 55Q9.3 57 11 57H33Q34.7 57 35 55L41 3"/><path stroke="#111111" stroke-width="2.4" d="M7 30H37"/></svg>`;
const card = (title, sub, first = 'AI의 추천 답에 몇 번 나왔는지 매주 셉니다', cls = '') => `<!doctype html><meta charset="utf-8"><style>
body{margin:0;width:1200px;height:630px;background:#fff;color:#111111;font-family:"Malgun Gothic","Apple SD Gothic Neo",sans-serif;word-break:keep-all}
div{box-sizing:border-box;height:630px;border:14px solid #111111;padding:56px 72px;display:flex;flex-direction:column;justify-content:space-between}
h1{margin:0;font-size:92px;line-height:1.25}
p{margin:0;font-size:44px;border-top:3px solid #111111;padding-top:22px}
p.limit{font-size:40px}
span{display:flex;gap:40px;justify-content:space-between;align-items:center}
svg{flex:none}
</style><div><span><h1>${title}</h1>${glass}</span><p>${first}</p><p${cls ? ` class="${cls}"` : ''}>${sub}</p></div>`;

// 이사의 공유 그림: 첫 화면의 색과 짐차. 짐칸의 파란 부분은 자리만이고 수는 적지 않는다
const truck = `<svg viewBox="0 0 328 150" width="460" height="210"><rect fill="#e5e8eb" x="1" y="9" width="255" height="112" rx="18"/><path fill="#1a4fd6" d="M5 26a13 13 0 0 1 13-13h52v104H18a13 13 0 0 1-13-13Z"/><rect fill="#191f28" x="0" y="118" width="286" height="10" rx="5"/><path fill="#4e5968" d="M261 52q0-14 14-14h18q10 0 16 9l15 26q4 7 4 15v32q0 8-8 8h-59Z"/><path fill="#ffffff" d="M272 52q0-5 5-5h13q4 0 6 4l11 21q2 6-4 6h-27q-4 0-4-4Z"/><circle fill="#ffffff" cx="318" cy="102" r="4"/>${[46, 89, 289].map((x) => `<circle fill="#191f28" stroke="#ffffff" stroke-width="3" cx="${x}" cy="128" r="15"/><circle fill="#ffffff" cx="${x}" cy="128" r="5"/>`).join('')}</svg>`;
const movingCard = `<!doctype html><meta charset="utf-8"><style>
body{margin:0;width:1200px;height:630px;background:#f2f4f6;color:#191f28;font-family:"Noto Sans KR","Malgun Gothic","Apple SD Gothic Neo",sans-serif;word-break:keep-all}
div{box-sizing:border-box;height:630px;padding:64px 80px;display:flex;flex-direction:column;justify-content:space-between}
h1{margin:0;font-size:92px;line-height:1.25;letter-spacing:-.03em}
h2{margin:16px 0 0;font-size:44px;line-height:1.4;color:#1a4fd6}
span{display:flex;gap:48px;justify-content:space-between;align-items:flex-end}
p{margin:0;font-size:32px;line-height:1.5;color:#4e5968}
svg{flex:none}
</style><div><h1>${APP}</h1><span><h2>견적 받은 이사 업체,<br>직접 나르는 곳일까요?</h2>${truck}</span><p>${MOVING_LIMIT}<br>출처: GenRank.com</p></div>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
// 이름이 긴 통장은 아래 문장이 잘리지 않을 때까지 제목 글자를 줄인다
const shot = async (html, file) => {
  await page.setContent(html);
  const left = await page.evaluate(() => {
    // 마지막 문장이 아래 테두리에서 40px 위에 있어야 한다
    const h1 = document.querySelector('h1'), over = () => Math.ceil(document.querySelector('div > p:last-child').getBoundingClientRect().bottom) - (630 - 14 - 40);
    for (let px = 92; over() > 0 && px > 40; px -= 4) h1.style.fontSize = `${px - 4}px`;
    return over();
  });
  if (left > 0) throw new Error(`공유 그림이 ${left}px 넘칩니다: ${file}`);
  await page.screenshot({ path: file });
};

// 이사 안의 첫 화면이 있을 때의 공통 그림(web/site.mjs). --moving이면 이 한 장만 다시 만든다
await shot(movingCard, path.join(WEB, 'moving.png'));
// 공개 폴더에는 통장 화면이 없어 통장 그림도 만들지 않는다(결정 0053)
if (process.argv.includes('--moving') || !fs.existsSync(path.join(WEB, 'render.mjs'))) { await browser.close(); console.log('이사 화면의 공유 그림을 만들었습니다'); process.exit(0); }
const names = readJson(path.join(ROOT, 'data', 'names.json')).bankbooks;
await shot(card('AI 추천 통장', '브랜드 마케팅 담당자가 보고할지 기다릴지 정하는 화면'), path.join(WEB, 'share.png'));
fs.rmSync(path.join(WEB, 'share'), { recursive: true, force: true });
fs.mkdirSync(path.join(WEB, 'share'));
let n = 0;
for (const [slug, tag] of Object.entries(names)) {
  await shot(card(`${esc(tag.display ?? tag.brand)}<br>AI 추천 통장`, LIMIT, `${esc(tag.category)}<br>AI의 추천 답에 몇 번 나왔는지 매주 셉니다`, 'limit'), path.join(WEB, 'share', `${slug}.png`));
  n++;
}
await browser.close();
console.log(`공유 그림 ${n + 1}장을 만들었습니다`);
