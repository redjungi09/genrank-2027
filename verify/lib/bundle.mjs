// V67 배포 꾸러미, V68 공개 꾸러미(결정 0053): 옛 앱 이름이 파일 내용과 파일 이름에 0번. 배포 꾸러미에는 옛 브랜드 화면(/b/, /brands/)과 그 링크도 없다.
// 그림 속 글자는 못 읽는다. 감사관이 열어 보고 옛 이름이 그려져 있던 그림만 지문(git blob)으로 막고, 나머지는 사람 몫으로 적는다.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { Missing, ToolProblem, cleanEnv, copyProject, drop, read, run, tmp, walk } from './checks.mjs';
import { OLDWORD, countOld } from './appname.mjs';

// 2026-12-29에 열어 봄: web/moving.png(공유 그림), docs/홍보/첫화면.png의 지금 판과 앞 판
export const DRAWN = new Set(['06f45de56db44a38b202e8aef8bf93a3ad779f6e', '6c53b11dde912decf13ffcb183f5275b39ac9966', 'e0d444132a288d067e1d80b61942e299c292ec7b']);
const IMAGE = /\.(png|jpe?g|webp|gif|avif|ico|pdf|mp4|webm|mov)$/i;
const blobId = (b) => crypto.createHash('sha1').update(`blob ${b.length}\0`).update(b).digest('hex');
const u16 = Buffer.from(OLDWORD, 'utf16le'), RAWS = [Buffer.from(OLDWORD), u16, Buffer.from(u16).swap16()];

// 파일 하나에서 옛 이름이 있는 곳. 글 파일은 줄 번호를, 글이 아닌 파일은 파일만 적는다
export function oldIn(name, buf, id = blobId(buf)) {
  const out = countOld(name) ? [`${name}: 파일 이름에 옛 앱 이름`] : [];
  if (DRAWN.has(id)) out.push(`${name}: 옛 앱 이름이 그려진 그림(감사관이 열어 본 것). 새 이름으로 다시 만들어야 함`);
  if (buf.subarray(0, 8000).includes(0)) { if (RAWS.some((r) => buf.includes(r))) out.push(`${name}: 글이 아닌 파일 안에 옛 앱 이름`); return out; }
  const text = buf.toString('utf8'), l = text.split('\n').map((s, i) => [i + 1, countOld(s)]).filter(([, n]) => n);
  for (const [i, n] of l) out.push(`${name}:${i} 옛 앱 이름${n > 1 ? ` ${n}번` : ''}`);
  if (!l.length && countOld(text)) out.push(`${name}: 줄을 넘겨 적은 옛 앱 이름`);
  return out;
}

// ---------- V67 배포 꾸러미 ----------
// scripts/publish.mjs와 같은 것을 만든다: 이사 자료가 있으면 buildSite의 movingOnly, 없으면 배포 폴더 그대로. 저장소의 dist는 건드리지 않는다
const MAKE = 'const [lib, root, out] = process.argv.slice(1); const { buildSite } = await import(lib); await buildSite({ root, out, movingOnly: true });';
const OLDPAGE = /^(b|brands)(\/|$)/;
function linksIn(f, t, site) {
  const base = new URL(site).pathname, hit = new Set(), bad = (u) => { if (u.origin !== new URL(site).origin) return false; let p = u.pathname; try { p = decodeURIComponent(p); } catch {} return OLDPAGE.test(p.slice(1)) || (p.startsWith(base) && OLDPAGE.test(p.slice(base.length))); };
  if (/\.html?$/i.test(f)) for (const m of t.matchAll(/\s([a-z][\w:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/gi)) {
    const v = (m[2] ?? m[3] ?? m[4]).replaceAll('&amp;', '&').trim(); if (!/^(href|src|action|formaction|poster)$/i.test(m[1]) && !/^(https?:|\.{0,2}\/)/.test(v)) continue;
    try { if (bad(new URL(v, new URL(f, site)))) hit.add(v); } catch { /* 주소가 아님 */ }
  }
  // 스크립트, 자료, 사이트맵에 글로 적힌 주소
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), re = new RegExp(`(?:["'\`](?:${esc(site)}|${esc(base)}|(?:\\.{0,2}/)+)?|>\\s*${esc(site)})(?:b|brands)/[^"'\`<\\s]*`, 'g');
  for (const m of t.matchAll(re)) hit.add(m[0].replace(/^["'`>\s]+/, ''));
  return [...hit];
}
// 올리는 것과 같은 배포 꾸러미를 임시 폴더에 만든다. V67과 V70, V71이 함께 쓴다. 쓴 뒤 made를 지운다
export async function makeDeploy(c) {
  const lib = path.join(c.root, 'scripts', 'lib', 'site.mjs'); if (!fs.existsSync(lib)) throw new Missing('이사 전용판을 만드는 scripts/lib/site.mjs 없음');
  const made = tmp('deploy'), dir = path.join(made, 'site'), r = await run(process.execPath, ['--input-type=module', '-e', MAKE, pathToFileURL(lib).href, c.root, dir], { cwd: c.root, env: cleanEnv() });
  return { made, dir, fail: r.code ? `이사 전용판을 만들지 못함(종료 코드 ${r.code}): ${r.stderr.trim().split('\n').find((l) => /Error/.test(l))?.slice(0, 200) ?? ''}` : null };
}
export async function v67(c) {
  const at = (...p) => path.join(c.root, ...p), bad = [], has = fs.existsSync(at('data', 'moving.json')); let dir, made = null;
  if (!has && fs.existsSync(at('web', 'moving-view.mjs'))) return ['data/moving.json이 없어 이사 전용판이 아니라 통장까지 모두 나감'];
  const pub = at('scripts', 'publish.mjs');
  if (has && fs.existsSync(pub) && !/movingOnly:\s*true/.test(read(pub))) bad.push('scripts/publish.mjs가 이사 전용판(movingOnly: true)을 만들지 않음. 이 검사가 보는 것과 올리는 것이 다름');
  try {
    if (has) {
      const d = await makeDeploy(c); ({ made, dir } = d); if (d.fail) return [...bad, d.fail];
    } else dir = c.dist;
    const cfg = at('deploy', 'site.json'), site = fs.existsSync(cfg) ? JSON.parse(read(cfg)).url : 'https://example.invalid/';
    const files = walk(dir).map((f) => path.relative(dir, f).replaceAll('\\', '/')).sort(); let images = 0;
    if (!files.includes('index.html')) bad.push('배포 꾸러미에 index.html이 없음');
    for (const f of files) {
      const b = fs.readFileSync(path.join(dir, f)); images += IMAGE.test(f); bad.push(...oldIn(f, b).map((m) => `배포판 ${m}`));
      if (!has) continue;
      if (OLDPAGE.test(f)) { bad.push(`배포판 ${f}: 옛 브랜드 화면이 있음`); continue; }
      if (!b.subarray(0, 8000).includes(0)) for (const u of linksIn(f, b.toString('utf8'), site)) bad.push(`배포판 ${f}: 옛 브랜드 화면으로 가는 링크 "${u.slice(0, 80)}"`);
    }
    if (images) c.human.push(`배포판의 그림 ${images}개에 옛 앱 이름이 그려져 있지 않음 (V67은 그림 속 글자를 못 읽음)`);
    c.note = `파일 ${files.length}개${has ? '' : '. 이사 화면이 없는 판이라 브랜드 화면은 안 봄'}`; return bad;
  } finally { if (made) drop(made); }
}

// ---------- V69 검사하는 화면이 지금 것인가 ----------
// 다른 검사는 모두 만들어 둔 dist를 본다. 화면 코드나 자료를 고치고 다시 만들지 않으면 옛 화면을 보고 0이 나온다(2026-12-30 f76aa40에서 실제로 그랬음).
// 복사본에서 다시 만들어 파일마다 견준다. 저장소의 dist는 건드리지 않는다
export async function v69(c) {
  const now = c.dist, make = c.cfg.commands?.build ?? ['node', 'scripts/build.mjs'];
  if (make[0] !== 'node' || !fs.existsSync(path.join(c.root, make[1]))) throw new Missing('화면만 다시 만드는 명령(scripts/build.mjs) 없음. 배포 폴더가 지금 코드로 만든 것인지 볼 수 없음');
  const d = copyProject(c); try {
    const r = await run(process.execPath, make.slice(1), { cwd: d, env: cleanEnv() }); if (r.code) return [`화면을 다시 만들지 못함(종료 코드 ${r.code}): ${r.stderr.trim().split('\n').find((l) => /Error/.test(l))?.slice(0, 200) ?? ''}`];
    const list = (x) => new Map(walk(x).map((f) => [path.relative(x, f).replaceAll('\\', '/'), f])), a = list(now), b = list(path.join(d, c.cfg.dist)), old = [...b].filter(([f, p]) => a.has(f) && !fs.readFileSync(a.get(f)).equals(fs.readFileSync(p))).map(([f]) => f), none = [...b.keys()].filter((f) => !a.has(f)), extra = [...a.keys()].filter((f) => !b.has(f)), say = (l) => `${l.length}개: ${l.slice(0, 3).join(', ')}${l.length > 3 ? ' …' : ''}`;
    c.note = `파일 ${b.size}개`; const bad = [...(old.length ? [`다시 만든 것과 내용이 다른 파일 ${say(old)}`] : []), ...(none.length ? [`다시 만들면 생기는데 없는 파일 ${say(none)}`] : []), ...(extra.length ? [`다시 만들면 없어지는 파일 ${say(extra)}`] : [])];
    return bad.length ? [`${c.cfg.dist}가 지금 코드와 자료로 만든 화면이 아님. ${make.join(' ')}를 돌리고 검사를 처음부터 다시 돌려야 함`, ...bad] : bad;
  } finally { drop(d); }
}

// ---------- V68 공개 꾸러미 ----------
// 파일 목록은 scripts/public-repo.mjs --list(한 줄에 경로 하나, HEAD 기준)가 말한 것. 그 옵션이 없거나 여기가 공개 폴더면 HEAD의 파일 전부.
// 공개 폴더와 남이 받은 이사 전용 저장소는 기록째 공개되므로 지난 커밋의 파일과 커밋 글도 본다. 옛 폴더의 기록은 공개하지 않으므로(결정 0049) 보지 않는다
const LISTER = 'scripts/public-repo.mjs', SPEAKERS = [LISTER, 'scripts/publish.mjs']; // 공개 저장소의 커밋 글을 적는 곳. 목록에 없어도 본다
export async function publicFiles(c) {
  const git = async (...a) => { const r = await c.git(...a); if (r.code) throw new ToolProblem(`git ${a[0]}: ${r.stderr.trim().slice(0, 160)}`); return r.stdout; }, bad = [];
  if ((await c.git('rev-parse', '--verify', '-q', 'HEAD')).code) throw new Missing('커밋이 없음');
  const head = new Map((await git('ls-tree', '-r', '-z', 'HEAD')).split('\0').filter(Boolean).map((l) => [l.slice(l.indexOf('\t') + 1), l.split(/\s/)]).filter(([, x]) => x[1] === 'blob').map(([p, x]) => [p, x[2]]));
  const load = (ids) => {
    const l = [...new Set(ids)], m = new Map(); if (!l.length) return m;
    const r = spawnSync('git', ['-C', c.root, 'cat-file', '--batch'], { input: l.join('\n') + '\n', maxBuffer: 2 ** 30, windowsHide: true }); if (r.status !== 0) throw new ToolProblem(`커밋한 파일을 읽지 못함: ${String(r.stderr ?? r.error).slice(0, 160)}`);
    for (let i = 0, o = r.stdout; i < o.length;) { const j = o.indexOf(10, i), [h, kind, size] = o.toString('latin1', i, j).split(' '); if (kind === 'blob') m.set(h, o.subarray(j + 1, j + 1 + +size)); i = j + 2 + +size; }
    return m;
  };
  const isPublic = (await c.git('config', '--get', 'genrank.oldRepo')).stdout.trim(), tool = head.has(LISTER) ? load([head.get(LISTER)]).get(head.get(LISTER)).toString('utf8') : '';
  let list = [...head.keys()], from = isPublic ? '공개 폴더의 파일 전부' : '공개 목록(--list)이 아직 없어 HEAD 전부';
  if (!isPublic && tool.includes('--list')) {
    const r = await run(process.execPath, [LISTER, '--list'], { cwd: c.root, env: cleanEnv() }), said = r.stdout.split(/\r?\n/).filter(Boolean);
    if (r.code) return { fail: `node ${LISTER} --list가 종료 코드 ${r.code}로 끝나 공개 목록을 모름: ${r.stderr.trim().split('\n')[0].slice(0, 160)}` };
    const lost = said.filter((f) => !head.has(f)); if (lost.length) bad.push(`공개 목록에 HEAD에 없는 줄 ${lost.length}개: ${lost.slice(0, 3).join(', ')}`);
    if (!said.includes('README.md')) bad.push('공개 목록에 README.md가 없음. 목록이 비었거나 잘못됨');
    list = [...new Set(said)].filter((f) => head.has(f)); from = `공개 목록(--list), HEAD ${head.size}개 가운데`;
  }
  return { git, load, head, list, from, isPublic, bad };
}
export async function v68(c) {
  const got = await publicFiles(c); if (got.fail) return [got.fail];
  const { git, load, head, list, from, isPublic, bad } = got;
  const extra = SPEAKERS.filter((f) => head.has(f) && !list.includes(f)), body = load([...list, ...extra].map((f) => head.get(f)));
  for (const f of list) bad.push(...oldIn(f, body.get(head.get(f)), head.get(f)));
  for (const f of extra) bad.push(...oldIn(f, body.get(head.get(f)), head.get(f)).map((m) => `${m} (공개 목록에는 없지만 공개 저장소의 커밋 글을 적는 곳)`));
  let commits = 0, history = ''; if (isPublic || c.only) {
    const now = new Set(head.values()), past = (await git('rev-list', '--all', '--objects')).split('\n').map((l) => [l.slice(0, 40), l.slice(41)]).filter(([h, p]) => p && !now.has(h)), old = load(past.map(([h]) => h));
    for (const [h, p] of past) if (old.has(h)) bad.push(...oldIn(p, old.get(h), h).map((m) => `지난 커밋의 ${m}`));
    for (const x of (await git('log', '--all', '--format=%h%x00%B%x01')).split('\x01')) { const [h, t] = x.trim().split('\0'); if (h) commits++; if (t && countOld(t)) bad.push(`커밋 글 ${h}에 옛 앱 이름`); }
    history = `. 지난 커밋까지 ${commits}개${(await git('rev-parse', '--is-shallow-repository')).trim() === 'true' ? '(얕은 복제라 앞의 커밋은 못 봄)' : ''}`;
  }
  const images = list.filter((f) => IMAGE.test(f)).length; if (images) c.human.push(`공개 꾸러미의 그림·PDF·영상 ${images}개에 옛 앱 이름이 없음 (V68은 그 안의 글자를 못 읽음)`);
  c.note = `${from} ${list.length}개${history}`; return bad;
}
