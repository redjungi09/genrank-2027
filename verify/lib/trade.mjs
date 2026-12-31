// V73 공개하는 파일에 이사가 아닌 업종의 자료가 없음(결정 0058). 공개 목록, 배포 꾸러미, 공개 폴더의 지난 커밋을 본다.
// 무엇이 다른 업종인지는 저장소의 HEAD에 있는 통장 자료(data/cells, data/names.json)에서 읽는다. 공개 폴더에서는 앞 저장소(genrank.oldRepo)의 것을 읽는다.
// 이름을 여기에 적어 두면 이 파일이 자료가 되므로 적지 않는다. 읽을 곳이 없는 남의 복제본에서는 통과가 아니라 "아직 없음"이다.
//
// 자료로 보는 것
//   1) 어느 파일이든: 다른 업종의 통장 이름표(slug), 질문과 브랜드의 이름표(GenRank의 id, slug), 브랜드와 제품 이름
//   2) 코드가 아닌 자료 파일(json, csv, sql, html 따위): 업종 이름과 업종 이름표
//   3) 문서와 코드: 업종 이름이나 이름표가 센 수와 한 줄에 있는 것(집계한 결과)
// 자료로 보지 않는 것과 까닭
//   - 코드나 문서에 업종 이름, 업종 이름표만 있는 것: 무엇을 받을지 고르는 설정이거나 설명이고, 받은 답도 센 수도 아니다
//   - 지어낸 시험 자료: 진짜 통장, 질문, 브랜드의 이름이 아니므로 1)에 걸리지 않는다. 업종 말 앞에 "예시"가 붙은 것도 뺀다
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { Missing, ToolProblem, read } from './checks.mjs';
import { parts } from './cited.mjs';

export const OURS = 'services-logistics-moving', NEEDED = path.join('verify', 'needed-data.json');
const CODE = /\.(m?js|css|py|sh|toml)$/, PROSE = /\.(md|txt)$/;
const COUNT = /\d[\d,.]*\s*(?:번|개|곳|건|주|회|칸|%)|\d+\s*[,/]\s*\d+/;
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), any = (l) => [...l].sort((a, b) => b.length - a.length).map(esc).join('|');

// 저장소 HEAD의 파일 여러 개를 한 번에 읽는다
function headFiles(dir, want) {
  const git = (a, input) => spawnSync('git', ['-c', 'core.quotepath=off', '-C', dir, ...a], { input, maxBuffer: 2 ** 30, windowsHide: true });
  const ls = git(['ls-tree', '-r', '-z', 'HEAD']); if (ls.status !== 0) return null;
  const l = ls.stdout.toString('utf8').split('\0').filter(Boolean).map((x) => [x.slice(x.indexOf('\t') + 1), x.split(/\s/)[2]]).filter(([f]) => want(f)); if (!l.length) return new Map();
  const r = git(['cat-file', '--batch'], l.map(([, h]) => h).join('\n') + '\n'); if (r.status !== 0) throw new ToolProblem('통장 자료를 읽지 못함');
  const out = new Map(); let i = 0; for (const [f] of l) { const j = r.stdout.indexOf(10, i), n = +r.stdout.toString('latin1', i, j).split(' ')[2]; out.set(f, r.stdout.toString('utf8', j + 1, j + 1 + n)); i = j + 2 + n; }
  return out;
}
export function others(files) {
  const mine = { id: new Set(), name: new Set() }, not = { id: new Set(), name: new Set(), trade: new Set(), word: new Set() }, books = new Map();
  for (const [f, t] of files) if (f.startsWith('data/cells/')) { const b = JSON.parse(t); books.set(b.bankbook.slug, b); }
  const known = files.has('data/names.json') ? JSON.parse(files.get('data/names.json')).bankbooks ?? {} : {};
  for (const [slug, b] of books) {
    if (b.example === true) continue; // 지어낸 예시 통장. 진짜 자료가 아니다
    const k = b.bankbook, ok = k.categoryId === OURS, to = ok ? mine : not, n = known[slug] ?? {};
    for (const x of [slug, k.entityId, ...b.questions.flatMap((q) => [q.id, q.slug])]) if (typeof x === 'string' && x.length >= 8) to.id.add(x);
    for (const x of [k.brand, n.display, ...(n.aliases ?? [])]) if (x) to.name.add(x.replace(/\s*\([^)]*\)\s*$/, '').trim());
    if (!ok) { if (k.categoryId) not.trade.add(k.categoryId); for (const w of k.category.split(/\s*(?:및|,|·|\/)\s*|\s+/)) if (w.length >= 2 && w !== '예시') not.word.add(w); }
  }
  for (const k of ['id', 'name']) for (const x of mine[k]) not[k].delete(x);
  const real = [...books.values()].filter((b) => b.example !== true);
  return { ...not, books: real.filter((b) => b.bankbook.categoryId !== OURS).length, madeUp: books.size > 0 && !real.length };
}
export function finder(o) {
  const long = (x) => (/[가-힣]/.test(x) ? x.length >= 3 : x.length >= 4), names = [...o.name].filter(Boolean), short = names.filter((x) => !long(x));
  const re = (l, a, b) => (l.length ? new RegExp(`${a}(?:${any(l)})${b}`, 'g') : null);
  const id = re([...o.id], '(?<![\\w-])', '(?![\\w-])'), trade = re([...o.trade], '(?<![\\w-])', '(?![\\w-])'), name = re(names.filter(long), '(?<![가-힣A-Za-z0-9])', '(?![A-Za-z0-9])'), quoted = re(short, '"', '"');
  // "여행가방"은 "여행 가방"으로도 적는다. 지어낸 예시의 업종은 뺀다
  const word = o.word.size ? new RegExp(`(?<!예시 )(?:${[...o.word].sort((a, b) => b.length - a.length).map((w) => [...w].map(esc).join('\\s?')).join('|')})`, 'g') : null;
  const all = (r, t) => (r ? [...new Set(t.match(r) ?? [])] : []);
  return (f, t) => {
    const hit = [], add = (kind, l) => { if (l.length) hit.push(`${kind} ${l.length}가지(${l.slice(0, 3).join(', ')}${l.length > 3 ? ' …' : ''})`); };
    add('통장·질문·브랜드의 이름표', all(id, `${f}\n${t}`)); add('브랜드 이름', all(name, t)); if (f.endsWith('.json')) add('짧은 브랜드 이름', all(quoted, t));
    if (CODE.test(f) || PROSE.test(f)) { const l = t.split('\n').map((s, i) => [i + 1, s]).filter(([, s]) => COUNT.test(s) && (all(word, s).length || all(trade, s).length)); if (l.length) hit.push(`업종과 센 수가 함께 있는 줄 ${l.length}개(${l.slice(0, 3).map(([i]) => `${i}줄`).join(', ')}${l.length > 3 ? ' …' : ''})`); }
    else add('업종', [...all(trade, t), ...all(word, t)]);
    return hit;
  };
}
// 이사 전용 저장소에는 다른 업종의 이름을 적은 자료가 없다. 이름 대신 업종 번호로 본다: 통장과 장부가 모두 이사의 것이고, 자료와 화면에 GenRank의 다른 업종 이름표(products-…, services-…)가 없음
async function alone(c) {
  const p = await parts(c), bad = [...p.bad], ours = new Set(c.cells.map((x) => x.bankbook.slug)); let n = 0;
  for (const x of c.cells) if (x.bankbook.categoryId !== OURS) bad.push(`${x.bankbook.slug}: 이사가 아닌 업종(${x.bankbook.categoryId})의 통장`);
  for (const k of c.ledgers.keys()) if (!ours.has(k)) bad.push(`장부 ${k}: 이사 통장에 없는 장부`);
  for (const [f, t] of p.files) { if (CODE.test(f) || PROSE.test(f)) continue; n++; const l = [...new Set(t.match(/(?<![\w-])(?:products|services)-[a-z]+(?:-[a-z]+)*/g) ?? [])].filter((x) => x !== OURS); if (l.length) bad.push(`${f}: 다른 업종의 이름표 ${l.slice(0, 3).join(', ')}`); }
  c.note = `통장 ${ours.size}개가 모두 이사. 자료와 화면 파일 ${n}개에 다른 업종 이름표 0. 다른 업종의 브랜드 이름은 앞 저장소에서만 견줌`; return bad;
}
const groupOf = (f) => { const m = f.match(/^(배포판 |지난 커밋의 )?(.*)$/), p = m[2].split('/'); return (m[1] ?? '') + (p.length === 1 ? '맨 위 파일' : p[0] === 'data' && p.length === 2 ? 'data/ 낱개 파일' : `${p.slice(0, p.length > 2 ? 2 : 1).join('/')}/`); };
export async function v73(c) {
  const from = (await c.git('config', '--get', 'genrank.oldRepo')).stdout.trim(), src = headFiles(from || c.root, (f) => /^data\/cells\/[^/]+\.json$/.test(f) || f === 'data/names.json');
  if (from && !src?.size) return ['genrank.oldRepo가 가리키는 앞 저장소에서 통장 자료를 읽지 못해 다른 업종의 이름을 모름'];
  const o = others(src ?? new Map()); if (o.madeUp && !from) { c.note = '지어낸 예시 통장만 있는 저장소라 새어 나갈 자료가 없음'; return []; }
  if (!o.books) { if (from) return ['앞 저장소에 다른 업종 통장이 하나도 없어 무엇을 막을지 모름']; if (c.only) return alone(c); throw new Missing('다른 업종의 이름을 적은 통장 자료가 이 저장소에 없음. 공개하지 않은 앞 저장소에서만 볼 수 있음'); }
  const p = await parts(c), bad = [...p.bad], look = finder(o), hits = new Map();
  for (const [f, t] of p.files) { const h = look(f.replace(/^(배포판|지난 커밋의) /, ''), t); if (h.length) hits.set(f, h); }
  const file = path.join(c.root, NEEDED), table = fs.existsSync(file) ? JSON.parse(read(file)).files ?? {} : {}; let let_ = 0;
  for (const [f, why] of Object.entries(table)) {
    if (typeof why !== 'string' || why.trim().length < 20) bad.push(`예외 표의 ${f}: 까닭이 없거나 너무 짧음(20자부터)`);
    else if (!hits.has(f)) bad.push(`예외 표의 ${f}: 공개하지 않거나 다른 업종 자료가 없는 파일. 표에서 지움`);
    else { hits.delete(f); hits.delete(`지난 커밋의 ${f}`); let_++; }
  }
  c.note = `다른 업종 통장 ${o.books}개의 이름과 견줌. ${p.from}. 예외 ${let_}개`;
  if (!hits.size) return bad;
  const by = new Map(); for (const f of hits.keys()) by.set(groupOf(f), [...(by.get(groupOf(f)) ?? []), f]);
  bad.push(`이사가 아닌 업종의 자료가 든 파일 ${hits.size}개. ${[...by].map(([g, l]) => `${g} ${l.length}`).join(', ')}`);
  for (const [g, l] of by) if (l.length > 30) bad.push(`${g} ${l.length}개: ${l[0]} 따위. ${hits.get(l[0]).join('; ')}`); else for (const f of l) bad.push(`${f}: ${hits.get(f).join('; ')}`);
  return bad;
}
