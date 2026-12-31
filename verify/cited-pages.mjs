// 공개할 파일에 주소가 적힌 인용 글을 한 번씩 열어 지문만 저장한다(V70). 본문은 메모리에서만 쓰고 버린다.
//   node verify/cited-pages.mjs          지문이 없는 글만      --all  모두 다시
// genrank.com은 열지 않는다. raw/가 있는 이 컴퓨터에서만 돌아간다. 감사관이 돌린다(verify/를 바꾸므로)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeContext } from './lib/checks.mjs';
import { PRINTS, addressOf, countCited, isGenrank, keyOf, letters, prints } from './lib/cited.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), file = path.join(root, PRINTS), all = process.argv.includes('--all');
const p = await countCited(makeContext(root)); if (!p.cited) { console.error('raw/가 없어 인용한 글을 모름'); process.exit(3); }
const old = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')).pages : {}, pages = {}, queue = [], today = new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10);
for (const [a, x] of p.at) { if (isGenrank(a)) continue; const k = keyOf(a); if (!all && old[k]?.prints) pages[k] = old[k]; else queue.push([k, a, x.url]); }
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36';
async function open(url) {
  const u = new URL(url); if (!addressOf(url) || /genrank/i.test(u.hostname)) throw new Error('열지 않는 주소'); if (u.hostname === 'blog.naver.com') u.hostname = 'm.blog.naver.com';
  const r = await fetch(u, { headers: { 'user-agent': UA, 'accept-language': 'ko-KR,ko;q=0.9' }, signal: AbortSignal.timeout(20000) }); if (/genrank/i.test(new URL(r.url).hostname)) throw new Error('열지 않는 주소');
  if (!r.ok) throw new Error(`HTTP ${r.status}`); const b = Buffer.from(await r.arrayBuffer()), cs = `${r.headers.get('content-type')} ${b.subarray(0, 4000).toString('latin1').match(/charset=["']?([\w-]+)/i)?.[1] ?? ''}`;
  return new TextDecoder(/euc-kr|cp949|ks_c/i.test(cs) ? 'euc-kr' : 'utf-8').decode(b).replace(/<(script|style|noscript|svg|title|head)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&[a-z]+;/g, ' ');
}
const total = queue.length; await Promise.all(Array.from({ length: 8 }, async () => {
  for (let q; (q = queue.shift());) {
    const [k, a, url] = q, domain = a.split(/[/?]/)[0];
    try { const t = await open(url), n = letters(t).length; if (n < 300) throw new Error(`글이 ${n}자뿐(화면을 스크립트로 그리는 곳)`); pages[k] = { domain, checked: today, letters: n, prints: Buffer.from(prints(t).join(''), 'hex').toString('base64') }; }
    catch (e) { pages[k] = { domain, checked: today, fail: String(e.cause?.code ?? e.message).slice(0, 80) }; }
  }
}));
fs.writeFileSync(file, `{"note":"인용한 글의 지문. 본문이 아니고 되돌릴 수 없음. node verify/cited-pages.mjs가 만듦","pages":{\n${Object.entries(pages).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => `"${k}":${JSON.stringify(v)}`).join(',\n')}\n}}\n`);
const lost = Object.values(pages).filter((x) => !x.prints); console.log(`주소 ${p.at.size}개, 이번에 연 글 ${total}개, 지문 없음 ${lost.length}개`); for (const x of lost) console.log(`  ${x.domain}: ${x.fail}`);
