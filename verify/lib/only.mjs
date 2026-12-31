// 이사 전용 저장소(공개 저장소, 결정 0053·0058): 통장 화면 없이 이사 화면만 있는 곳. 여기서는 화면 검사가 이사 화면 모두와 404를 보고, 볼 것이 없는 검사만 뺀다.
// 전용인지는 사람이 고르지 않고 파일로 정한다. 통장 화면의 코드(web/render.mjs)나 만든 화면(/b/, /brands/, pages.json)이나 다른 업종 통장이 하나라도 있으면 전용이 아니고, 하나도 빼지 않는다.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'node-html-parser';
import { AUDITOR, read, squash, walk } from './checks.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url)), VERIFY = path.join(HERE, '..');
export const OURS = 'services-logistics-moving', TABLE = 'omitted.json';
const at = (c, ...p) => path.join(c.root, ...p), has = (c, ...p) => fs.existsSync(at(c, ...p));
const cellsOf = (c) => { try { return c.cells; } catch { return []; } };
const distOf = (c) => { try { return path.join(c.root, c.cfg.dist); } catch { return at(c, 'dist'); } };
export const bankbooks = (c) => ['b', 'brands', 'pages.json'].filter((f) => fs.existsSync(path.join(distOf(c), f)));
const codeOnly = (c) => has(c, 'web/moving-view.mjs') && !has(c, 'web/render.mjs') && has(c, 'data/moving.json');
export const strangers = (c) => cellsOf(c).filter((x) => x.bankbook?.categoryId !== OURS).map((x) => x.bankbook?.slug ?? '?');
export const onlyOf = (c) => codeOnly(c) && cellsOf(c).length > 0 && !strangers(c).length && !bankbooks(c).length;

// 이사 전용 저장소에는 pages.json이 없다. 있는 화면에서 주소를 읽는다
export const innerOf = (c) => walk(path.join(distOf(c), 'moving')).map((f) => path.relative(distOf(c), f).replaceAll('\\', '/')).filter((f) => f.endsWith('.html') && !f.endsWith('/index.html')).sort().map((f) => `/${f}`);
export const pagesOf = () => ({ schema: 'pages/only', home: '/', list: '/', names: '/moving/', pages: [] });

// 뺀 검사의 표. needs: 그 검사가 보는 것. 그것이 정말 없는 곳에서만 빠진다
const NEEDS = {
  '통장 화면': (c) => c.only,
  '앞 저장소의 기록': async (c) => { const set = async (k) => (await c.git('config', '--get', k)).stdout.trim(); if (!c.only || await set('genrank.oldRepo') || await set('genrank.oldRoot')) return false; const who = (await c.git('log', '--all', '--format=%an', '--', 'verify', 'verify.sh')).stdout.split('\n'); return !who.includes(AUDITOR); },
};
// 이사 화면, 계산기, 키, 서명, 옛 이름, 남의 글, 다른 업종 자료를 보는 검사. 표에 적어도 빠지지 않고 V75가 떨어진다
const KEEP = /^(F1|V0[1-9]|V1\d|V2[0-5]|V2[7-9]|V3\d|V4[0-24]|V47|V49|V5[0-2]|V5[7-9]|V61|V6[3-9]|V7\d|L\d|K1|M\d|A1|H\d|FZ)$/;
const tableOf = (c) => { const f = [at(c, 'verify', TABLE), path.join(VERIFY, TABLE)].find((x) => fs.existsSync(x)); return f ? JSON.parse(read(f)).checks ?? {} : {}; };
export async function omitted(c) {
  const out = new Map(); if (!c.only) return out;
  for (const [id, x] of Object.entries(tableOf(c))) if (!KEEP.test(id) && x?.why?.trim().length >= 15 && await NEEDS[x.needs]?.(c)) out.set(id, x);
  return out;
}

// ---------- V75 빼기를 지키는 검사 ----------
export const HEAD = '이사 전용 저장소에서 뺀 검사';
const rowsOf = (t) => { const part = t.split(/^#{2,4} /m).find((x) => x.split('\n')[0].includes(HEAD)); return part ? new Map([...part.matchAll(/^\|\s*([A-Z]+\d*)\s*\|\s*([^|]*?)\s*\|\s*([^|]*?)\s*\|/gm)].map((m) => [m[1], m[3]])) : null; };
export const v75 = (ids) => async (c) => {
  const bad = [], table = tableOf(c), f = [at(c, 'verify', 'README.md'), path.join(VERIFY, 'README.md')].find((x) => fs.existsSync(x)), rows = f ? rowsOf(read(f)) : null, all = new Set(ids());
  for (const [id, x] of Object.entries(table)) {
    if (!all.has(id)) bad.push(`뺀 검사의 표에 없는 번호 ${id}`);
    if (KEEP.test(id)) bad.push(`${id}: 이사 저장소에서도 볼 것이 있는 검사라 뺄 수 없음`);
    if (!NEEDS[x?.needs]) bad.push(`${id}: 무엇이 없어서 빼는지(needs)가 ${Object.keys(NEEDS).join(', ')} 가운데 하나가 아님`);
    if (!(x?.why?.trim().length >= 15)) bad.push(`${id}: 뺀 까닭이 없거나 너무 짧음(15자부터)`);
    if (!rows?.get(id)) bad.push(`${id}: verify/README.md의 "${HEAD}"에 까닭을 적은 줄이 없음`);
  }
  for (const id of rows?.keys() ?? []) if (/\d/.test(id) && !table[id]) bad.push(`${id}: README에는 뺐다고 적었는데 표(verify/${TABLE})에 없음`);
  if (codeOnly(c)) {
    // 이사 전용처럼 보이는데 통장 화면이나 다른 업종 자료가 있으면, 빼지 않고 모두 돌리며 여기서도 알린다
    const left = bankbooks(c), odd = strangers(c);
    if (left.length) bad.push(`통장 화면(${left.join(', ')})이 있는데 통장 화면의 코드(web/render.mjs)가 없음. 이사 전용으로 보고 뺄 수 없음`);
    if (odd.length) bad.push(`이사가 아닌 업종의 통장 ${odd.length}개(${odd[0]})가 있는데 통장 화면의 코드가 없음. 이사 전용으로 보고 뺄 수 없음`);
  }
  if (c.only) for (const p of walk(c.dist).filter((x) => x.endsWith('.html'))) { const h = parse(read(p)); if (h.querySelector('[data-check=week],[data-check=balance],[data-check=glass]')) bad.push(`${path.relative(c.dist, p).replaceAll('\\', '/')}: 통장 화면의 표시가 있음. 통장 검사를 뺀 채로는 볼 수 없음`); }
  const out = await omitted(c); c.note = c.only ? `이사 전용 저장소. 검사 ${all.size}가지 가운데 ${out.size}가지를 뺌: ${[...out.keys()].join(', ')}` : `빼지 않음. 검사 ${all.size}가지를 모두 돌림`;
  return bad.map(squash);
};
