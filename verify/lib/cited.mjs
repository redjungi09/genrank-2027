// V70 남의 글 본문, V71 인용 주소 수(결정 0054). 공개 폴더에 나갈 파일과 배포 꾸러미를 본다. 공개 폴더에서는 지난 커밋의 파일도 본다.
// 본문을 옮겼는지는 원문이 있어야 안다. 원문은 저장소에 두지 않고, 인용한 글마다 되돌릴 수 없는 지문(해시)만 verify/cited-prints.json에 둔다.
// 지문은 node verify/cited-pages.mjs가 만든다. 글자와 숫자만 남겨 30자씩 해시하고, 이어진 20개마다 가장 작은 것을 고른다.
// 그래서 49자 넘게 이어 옮기면 반드시 걸리고, 30자 미만은 걸리지 않는다
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Missing, drop, read, walk } from './checks.mjs';
import { makeDeploy, publicFiles } from './bundle.mjs';

export const PRINTS = path.join('verify', 'cited-prints.json'), LIMIT = 100, K = 30, W = 20;
const hash = (s) => crypto.createHash('sha1').update(s).digest('hex').slice(0, 12);
export const letters = (t) => t.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
const grams = (s) => Array.from({ length: Math.max(0, s.length - K + 1) }, (_, i) => hash(s.slice(i, i + K)));
export function prints(text) {
  const g = grams(letters(text)), out = new Set(); if (g.length && g.length < W) out.add([...g].sort()[0]);
  for (let i = 0; i + W <= g.length; i++) out.add(g.slice(i, i + W).reduce((a, b) => (b < a ? b : a)));
  return [...out];
}

// 같은 글의 주소는 하나로 센다: www·m, 끝 빗금, 광고 꼬리표를 뺀다. 첫 화면 주소는 글이 아니라 세지 않는다.
// AI가 인용한 GenRank.com 주소도 수에는 넣는다(결정 0054의 86개가 그것까지 센 수라, 빼면 한도가 느슨해짐). 열거나 본문을 견주지는 않는다
export const isGenrank = (a) => /^(?:[\w-]+\.)*genrank\.com(?=[/?]|$)/.test(a);
export function addressOf(u) {
  let x; try { x = new URL(u); } catch { return null; }
  if (!/^https?:$/.test(x.protocol)) return null;
  for (const k of [...x.searchParams.keys()]) if (/^(utm_|srsltid|fbclid|gclid)/i.test(k)) x.searchParams.delete(k);
  let p = x.pathname; try { p = decodeURIComponent(p); } catch { /* 그대로 */ }
  p = p.replace(/\/+$/, ''); const q = x.searchParams.toString(); if (!p && !q) return null;
  return `${x.hostname.toLowerCase().replace(/^(www|m)\./, '').replace(/^m\.blog\./, 'blog.')}${p.normalize('NFC')}${q ? `?${q}` : ''}`;
}
export const keyOf = (a) => crypto.createHash('sha1').update(a).digest('hex').slice(0, 16);
const isText = (b) => !b.subarray(0, 8000).includes(0);
const plainAmp = (t) => t.replaceAll('&amp;', '&');
export function addressesIn(t) {
  const out = new Map();
  for (const m of plainAmp(t).matchAll(/https?:\/\/[^\s"'`<>\\]+/g)) for (const u of [m[0], m[0].replace(/[)\].,;:|*]+[^)\]]*$/, ''), m[0].replace(/[).,;:|\]*]+$/, '')]) { const a = addressOf(u); if (a && !out.has(a)) out.set(a, u); }
  return out;
}

// 저장한 답(raw/)이 인용한 주소와 제목. 없으면 null
export function citedIn(root, dir = 'raw') {
  const at = path.join(root, dir); if (!fs.existsSync(at)) return null;
  const urls = new Set(), titles = new Set(); let answers = 0;
  const go = (o) => { if (Array.isArray(o)) o.forEach(go); else if (o && typeof o === 'object') { if (Array.isArray(o.citations)) { answers++; for (const x of o.citations) { const a = x?.url && addressOf(x.url); if (a) urls.add(a); if (x?.title) titles.add(x.title); } } for (const v of Object.values(o)) if (v && typeof v === 'object') go(v); } };
  for (const f of walk(at)) if (f.endsWith('.json')) go(JSON.parse(read(f)));
  return answers ? { urls, titles } : null;
}

// 볼 파일: [이름, 내용]. 검사 폴더의 지문 파일과 도구 목록은 글이 아니라 뺀다
const SKIP = new Set(['verify/cited-prints.json', 'verify/package-lock.json']);
export async function parts(c) {
  const p = await publicFiles(c); if (p.fail) return { bad: [p.fail], files: [] };
  const body = p.load(p.list.map((f) => p.head.get(f))), files = p.list.filter((f) => !SKIP.has(f)).map((f) => [f, body.get(p.head.get(f))]); let past = 0;
  if (p.isPublic) {
    const now = new Set(p.head.values()), l = (await p.git('rev-list', '--all', '--objects')).split('\n').map((x) => [x.slice(0, 40), x.slice(41)]).filter(([h, f]) => f && !now.has(h) && !SKIP.has(f)), old = p.load(l.map(([h]) => h));
    for (const [h, f] of l) if (old.has(h)) { files.push([`지난 커밋의 ${f}`, old.get(h)]); past++; }
  }
  const bad = [...p.bad]; let shown = 0;
  if (fs.existsSync(path.join(c.root, 'data', 'moving.json'))) {
    const d = await makeDeploy(c); try { if (d.fail) bad.push(d.fail); else for (const f of walk(d.dir)) { files.push([`배포판 ${path.relative(d.dir, f).replaceAll('\\', '/')}`, fs.readFileSync(f)]); shown++; } } finally { drop(d.made); }
  }
  return { bad, files: files.filter(([, b]) => b && isText(b)).map(([f, b]) => [f, b.toString('utf8')]), from: `${p.from} ${p.list.length}개${past ? `, 지난 커밋의 파일 ${past}개` : ''}, 배포판 ${shown}개` };
}

// ---------- V70 ----------
const BODY = /^(body|contents?|excerpt|snippet|quotes?|passage|paragraphs?|markdown|full_?text|article|response_text|본문|발췌|인용문|원문)$/i;
const noUrl = (s) => s.replace(/<?https?:\/\/[^\s)>\]]+>?/g, '');
// 자료(JSON)에서 글 하나를 적은 묶음: 주소나 도메인이 있는 것. 그 안의 글은 제목이나 짧은 이유뿐이어야 한다
const SHORT = 80;
function records(o, at, bad) {
  if (Array.isArray(o)) { o.forEach((v) => records(v, at, bad)); return; } if (!o || typeof o !== 'object') return;
  const post = typeof o.domain === 'string' || Object.values(o).some((v) => typeof v === 'string' && /^https?:\/\//.test(v) && !isGenrank(addressOf(v) ?? 'genrank.com'));
  for (const [k, v] of Object.entries(o)) {
    if (BODY.test(k) && JSON.stringify(v).length > 2 && !/^(true|false|\d+)$/.test(JSON.stringify(v))) bad.push(`${at}: 본문을 담는 칸 "${k}"`);
    else if (post && typeof v === 'string' && letters(noUrl(v)).length > SHORT) bad.push(`${at}: 글 주소가 있는 묶음의 "${k}"가 ${letters(noUrl(v)).length}자. 제목이나 짧은 말(${SHORT}자까지)이 아님: "${v.slice(0, 40)}…"`);
    if (v && typeof v === 'object') records(v, at, bad);
  }
}
const LONGQUOTE = 80, MARKS = [/「([^「」]+)」/g, /『([^『』]+)』/g, /“([^“”]+)”/g, /<(?:q|blockquote)\b[^>]*>([\s\S]*?)<\/(?:q|blockquote)>/g];
export async function v70(c) {
  const p = await parts(c), bad = [...p.bad], file = path.join(c.root, PRINTS), saved = fs.existsSync(file) ? JSON.parse(read(file)) : null;
  if (!p.files.length) return bad.length ? bad : ['볼 파일이 없음'];
  if (!saved?.pages || !Object.values(saved.pages).some((x) => x.prints)) throw new Missing(`${PRINTS.replaceAll('\\', '/')} 없음. 원문의 지문이 없어 본문을 옮겼는지 볼 수 없음. node verify/cited-pages.mjs로 만듦`);
  const where = new Map();
  for (const x of Object.values(saved.pages)) for (const h of (Buffer.from(x.prints ?? '', 'base64').toString('hex').match(/.{12}/g) ?? [])) where.set(h, x);
  const cited = citedIn(c.root), titles = [...(cited?.titles ?? [])], used = new Set(), waiting = new Set();
  // 제목은 공개해도 되는 것이다. 자료에 적힌 제목과 링크의 글
  for (const [f, t] of p.files) { for (const m of t.matchAll(/"title"\s*:\s*"((?:[^"\\]|\\.)*)"/g)) titles.push(m[1]); if (/\.html$/.test(f)) for (const m of t.matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/g)) if (m[1].length < 200) titles.push(m[1].replace(/<[^>]+>/g, '')); }
  const known = [...new Set(titles.map(letters))].filter((x) => x.length >= K).join('\n');
  for (const [f, t] of p.files) {
    if (f.endsWith('.json')) { try { records(JSON.parse(t), f, bad); } catch { bad.push(`${f}: 읽을 수 없는 JSON`); } }
    if (!/\.(m?js|css|py|sql|toml|sh)$/.test(f)) for (const re of MARKS) for (const m of t.matchAll(re)) { const s = m[1].replace(/<[^>]+>/g, ''), n = letters(noUrl(s)).length; if (n > LONGQUOTE) bad.push(`${f}: 따옴표 안에 ${n}자를 그대로 옮김: "${s.trim().slice(0, 40)}…"`); }
    const s = letters(noUrl(/\.(html|svg|xml)$/.test(f) ? t.replace(/<[^>]+>/g, ' ') : t)), hits = new Map(); let last = -K;
    grams(s).forEach((h, i) => { const x = where.get(h); if (!x || i < last + K) return; const w = s.slice(i, i + K); if (known.includes(w)) return; last = i; if (!hits.has(x.domain)) hits.set(x.domain, []); hits.get(x.domain).push(w); });
    for (const [d, l] of hits) bad.push(`${f}: ${d} 글의 본문과 ${K}자 넘게 같은 곳 ${l.length}군데: "${l[0]}…"`);
    if (cited) for (const a of addressesIn(t).keys()) if (cited.urls.has(a) && !isGenrank(a)) { used.add(a); if (!saved.pages[keyOf(a)]?.prints) waiting.add(a); }
  }
  if (waiting.size) c.human.push(`인용한 글 ${waiting.size}개는 원문을 읽지 못했거나 새로 들어와 지문이 없음. 본문을 옮기지 않았는지 사람이 봄(${[...waiting].slice(0, 2).map((a) => a.slice(0, 50)).join(', ')}${waiting.size > 2 ? ' …' : ''}). 새 주소는 node verify/cited-pages.mjs`);
  c.note = `${p.from}. 원문의 지문 ${Object.values(saved.pages).filter((x) => x.prints).length}개와 견줌${cited ? `, 지금 인용한 글 ${used.size}개 가운데 지문 없음 ${waiting.size}` : ''}`; return bad;
}

// ---------- V71 ----------
export async function countCited(c) {
  const p = await parts(c), cited = citedIn(c.root); if (!cited) return { ...p, cited };
  const at = new Map(); for (const [f, t] of p.files) for (const [a, u] of addressesIn(t)) if (cited.urls.has(a)) { if (!at.has(a)) at.set(a, { url: u, files: new Set() }); at.get(a).files.add(f); }
  return { ...p, cited, at };
}
export async function v71(c) {
  const p = await countCited(c); if (p.bad.length) return p.bad;
  if (!p.cited && c.only) {
    // 어느 주소를 AI가 인용했는지는 원본에만 있다. 그래서 저장소의 바깥 글 주소를 모두 센다. 인용한 글은 그 안에 있으므로 이 수가 한도 안이면 인용한 글도 한도 안이다
    const all = new Map(); for (const [f, t] of p.files) if (!f.startsWith('verify/')) for (const a of addressesIn(t).keys()) if (!/(^|\.)(invalid|example\.org)(?=[/?]|$)|^redjungi09\.github\.io|^sitemaps\.org/.test(a.split(/[/?]/)[0])) all.set(a, f);
    c.note = `바깥 글 주소를 모두 세어 ${all.size}개(인용한 글은 이 가운데 일부). ${LIMIT}개까지. ${p.from}`; return all.size <= LIMIT ? [] : [`바깥 글 주소가 ${all.size}개. ${LIMIT}개까지만 공개함(결정 0054)`];
  }
  if (!p.cited) throw new Missing('원본 응답(raw/)이 이 컴퓨터에 없어 어느 주소가 AI가 인용한 글인지 알 수 없음');
  const n = p.at.size, live = [...p.at.values()].filter((x) => [...x.files].some((f) => f.startsWith('배포판 '))).length;
  const own = [...p.at.keys()].filter(isGenrank).length;
  c.note = `인용한 글 주소 ${n}개(남의 글 ${n - own}, GenRank.com ${own}. 배포판에 ${live}개), 받은 주소 ${p.cited.urls.size}개의 ${(100 * n / p.cited.urls.size).toFixed(1)}%. ${LIMIT}개까지. ${p.from}`;
  if (n <= LIMIT) return [];
  const by = new Map(); for (const x of p.at.values()) for (const f of x.files) by.set(f, (by.get(f) ?? 0) + 1);
  return [`인용한 글 주소가 ${n}개. ${LIMIT}개까지만 공개함(결정 0054)`, ...[...by].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([f, k]) => `${f}: ${k}개`)];
}

// ---------- V74 첫 화면과 영상에 옛 낱말 "누리집"이 없음(결정 0058) ----------
// 배포판의 모든 파일, 영상대본, 가장 새 제출 묶음의 영상 만드는 스크립트(자막이 들어 있음)를 본다. 영상 파일의 글자는 못 읽어 사람 몫으로 적는다
const GONE = '누리집', SCRIPT = 'docs/홍보/영상대본.md';
const newest = (root) => { const base = path.join(root, 'submission'), d = fs.existsSync(base) ? fs.readdirSync(base).filter((x) => /^최종검토-\d+$/.test(x)).sort((a, b) => +b.split('-')[1] - +a.split('-')[1])[0] : null; return d ? path.join(base, d) : null; };
export async function v74(c) {
  const p = await parts(c), bad = [...p.bad], last = newest(c.root), film = p.files.filter(([f]) => f === SCRIPT), deploy = p.files.filter(([f]) => f.startsWith('배포판 '));
  if (!film.length && fs.existsSync(path.join(c.root, SCRIPT))) film.push([SCRIPT, read(path.join(c.root, SCRIPT))]);
  for (const f of ['record.mjs', '화면순서.md']) if (last && fs.existsSync(path.join(last, f))) film.push([path.relative(c.root, path.join(last, f)).replaceAll('\\', '/'), read(path.join(last, f))]);
  if (!deploy.length && !film.length && !bad.length) {
    if (fs.existsSync(path.join(c.root, 'web', 'moving-view.mjs'))) throw new Missing('배포판도 영상대본도 없음');
    c.note = '이사 화면이 없는 판'; return [];
  }
  for (const [f, t] of [...deploy, ...film]) t.split('\n').forEach((l, i) => { const k = l.replace(/<\/?[a-z][^>]*>/gi, '').indexOf(GONE), at = k < 0 ? l.indexOf(GONE) : k, s = k < 0 ? l : l.replace(/<\/?[a-z][^>]*>/gi, ''); if (at >= 0) bad.push(`${f}:${i + 1} "${GONE}"이 남음: "${s.slice(Math.max(0, at - 16), at + 10).trim()}". "홈페이지"로 적음`); });
  if (last && fs.readdirSync(last).some((f) => /\.(mp4|webm|mov)$/i.test(f))) c.human.push(`시연 영상의 자막과 화면에 "${GONE}"이 없음 (V74는 영상 속 글자를 못 읽음. 자막을 고친 뒤에 다시 찍었는지 봄)`);
  c.note = `배포판 ${deploy.length}개, 영상 자막 ${film.length}개(${film.map(([f]) => path.basename(f)).join(', ') || '없음'})`; return bad;
}

// ---------- V72 낱말을 바꾼 뒤 남은 조사 ----------
// 닫는 괄호 뒤의 조사는 괄호 앞 낱말에 붙으므로 보지 않는다.
// "누리집"을 "홈페이지"로 바꾸면 "홈페이지이었습니다", "홈페이지이 출처"가 남는다(2026-12-30). 이 서비스가 서로 바꿔 쓰는 낱말만 본다
const OPEN = '홈페이지|회사|업체|출처|견적서', SHUT = '누리집|이름|화면', MARK = '[*`_」』”’"\']*', END = '(?![가-힣])';
const JOSA = [new RegExp(`(?:${OPEN})${MARK}(?:이었|이에요|이예요|(?:은|이|을|과|으로|이랑|이나)${END})`, 'g'), new RegExp(`(?:${SHUT})${MARK}(?:였|예요|(?:는|가|를|와|로|랑)${END})`, 'g')];
export async function v72(c) {
  const p = await parts(c), bad = [...p.bad], base = path.join(c.root, 'submission');
  // 제출 묶음은 커밋하지 않지만 제출글과 소개글은 그대로 붙여 넣는 글이다. 번호가 가장 큰 묶음만 본다
  const last = fs.existsSync(base) ? fs.readdirSync(base).filter((x) => /^최종검토-\d+$/.test(x)).sort((a, b) => +b.split('-')[1] - +a.split('-')[1])[0] : null;
  const mine = last ? ['제출글.md', '소개글.md'].map((f) => path.join(base, last, f)).filter((f) => fs.existsSync(f)).map((f) => [path.relative(c.root, f).replaceAll('\\', '/'), read(f)]) : [];
  const files = [...p.files, ...mine].filter(([f]) => /\.(md|txt|html|m?js|json|svg)$/.test(f) && !f.startsWith('verify/') && !f.startsWith('지난 커밋의 '));
  if (!files.length && !bad.length) throw new Missing('볼 공개 글이 없음');
  for (const [f, t] of files) t.split('\n').forEach((l, i) => { const s = l.replace(/<\/?[a-z][^>]*>/gi, ''); for (const re of JOSA) for (const m of s.matchAll(re)) bad.push(`${f}:${i + 1} 조사가 낱말과 안 맞음: "${s.slice(Math.max(0, m.index - 12), m.index + m[0].length + 6).trim()}"`); });
  c.note = `파일 ${files.length}개${mine.length ? `, 그중 제출 묶음 ${last} ${mine.length}개` : ''}`; return bad;
}
