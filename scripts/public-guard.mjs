// 공개용 올리기 길목의 검사(결정 0049). 공개 저장소는 새 기록이고, 옛 기록은 한 번도 올라가면 안 된다.
//   공개 폴더의 pre-push 훅과 publish.mjs --push: (가) 옛 커밋이 조상에 없음 (나) grading/, 옛 폴더에서 뺀 파일, 공개하지 않는 파일(HELD)이 없음 (다) 원격이 옛 저장소가 아님
//   옛 폴더의 pre-push 훅: 옛 기록이 이미 있는 원격으로만 올림(빈 저장소, 공개 저장소로는 막음)
//   node scripts/public-guard.mjs install-old      옛 폴더에 훅을 넣음(한 번)
// 옛 저장소를 모르거나 원격을 읽지 못하면 막는다. git push --no-verify는 훅을 건너뛰므로 쓰지 않는다.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SELF = fileURLToPath(import.meta.url), MARK = '# genrank-public-guard', ZERO = /^0+$/;

// 훅과 publish.mjs가 넘긴 GIT_DIR 따위가 있으면 -C로 말한 저장소 대신 그것을 본다. 빼고 부른다
export function run(dir, args, opts = {}) {
  const env = { ...process.env };
  for (const k of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_OBJECT_DIRECTORY', 'GIT_ALTERNATE_OBJECT_DIRECTORIES', 'GIT_COMMON_DIR', 'GIT_NAMESPACE', 'GIT_QUARANTINE_PATH']) delete env[k];
  return execFileSync('git', ['-C', dir, '-c', 'core.quotepath=off', ...args], { env, encoding: 'utf8', maxBuffer: 2 ** 28, stdio: ['pipe', 'pipe', 'pipe'], ...opts });
}
export const config = (dir, key) => { try { return run(dir, ['config', '--get', key]).trim(); } catch { return ''; } };
const lines = (s) => s.split('\n').filter(Boolean);
// 그 저장소에 커밋(또는 태그)으로 있는 것만 고른다
const commitsIn = (dir, shas) => (shas.length ? lines(run(dir, ['cat-file', '--batch-check'], { input: shas.join('\n') + '\n' })).map((l) => l.split(' ')).filter(([, type]) => type === 'commit' || type === 'tag').map(([sha]) => sha) : []);
const remoteShas = (repo, url) => [...new Set(lines(run(repo, ['ls-remote', url])).map((l) => l.split('\t')[0]))];
export const rootsOf = (dir, rev = 'HEAD') => lines(run(dir, ['rev-list', '--max-parents=0', rev]));

function oldRepoOf(repo) {
  const old = config(repo, 'genrank.oldRepo'), root = config(repo, 'genrank.oldRoot');
  try {
    if (old && root && fs.existsSync(old) && rootsOf(old).includes(root)) return old;
  } catch { /* git 저장소가 아님 */ }
  return null;
}
const UNKNOWN = '옛 저장소 경로를 모름(git 설정 genrank.oldRepo, genrank.oldRoot). 공개용 올리기는 scripts/public-repo.mjs로 만든 공개 폴더에서만 함';

// 공개 폴더로 옮기지 않는 것(결정 0053). 파일은 옛 폴더에 그대로 둔다. /로 끝나면 그 폴더 전부
const HELD = [
  'docs/genrank-공고-원문-확인-2026-12-29.md', // 공고와 약관을 그대로 옮긴 글(감사 215번)
  // 지난 기록(옛 이름과 옛 브랜드 화면 이야기가 든 것)
  'docs/감사/', 'docs/종이시험/', 'docs/결정기록.md', 'docs/기획안.md', 'design/review.md',
  // 옛 브랜드 통장 화면(/brands/, /b/)의 코드, 예시, 그림, 메모와 그 화면의 시험
  'web/render.mjs', 'web/home-view.mjs', 'web/ledger-view.mjs', 'web/todo-view.mjs', 'web/past.mjs', 'web/agree.mjs', 'web/made-up.mjs',
  'web/demo.mjs', 'web/make-example.mjs', 'web/example/', 'web/share/', 'web/share.png', 'web/shots/', 'web/design/', 'scripts/site.test.mjs',
  // 이사가 아닌 업종의 자료와 그 자료만 읽는 스크립트, 그리고 이사 화면·수집기·공개 시험에 필요 없는 근거 문서와 시안(결정 0058)
  /^data\/(cells|ledger)\/(?!moving-)/, // 통장 자료는 이사(moving-)만 남긴다
  'data/g1/', 'data/links.json', 'data/names.json', 'data/page-review.json', 'data/page-types.json', 'data/todo.json', 'docs/데이터/',
  'scripts/g1.mjs', 'scripts/g1-collect.mjs', 'scripts/g1-fetch.mjs', 'scripts/g1-sets.mjs',
  'scripts/todo-build.mjs', 'scripts/todo-check.mjs', 'scripts/todo-evidence.mjs', 'scripts/todo-pages.mjs',
  // design/concepts/C의 화면 두 장은 scripts/moving.test.mjs가 수를 맞춰 보므로 남긴다
  'design/concepts/A/', 'design/concepts/C/README.md', 'design/concepts/check.mjs', 'design/concepts/make.mjs', 'design/concepts/감사처리.md',
  'docs/홍보/이사-C.png', // 화면에 쓰지 않은 옛 시안 그림(옛 화면과 옛 낱말)
  // 지난 일정(감사 233번). 빈칸이 남은 소개 글 초안은 아래 STALE에서 뺀다
  'docs/홍보/일정.md',
  'design/지침.md', // 화면 작업에 받아 쓴 지침 원문. 직접 쓴 글인지 확인하지 못함(감사 232번)
];
// 새로 만들 소개 글과 그림의 자리. 옛 판(git blob)일 때만 빼고, 새로 만들면 공개 목록에 들어온다
const STALE = {
  'docs/홍보/첫화면.png': ['6c53b11dde912decf13ffcb183f5275b39ac9966', 'e0d444132a288d067e1d80b61942e299c292ec7b'],
  'docs/홍보/소개글.md': ['b8e42ad8ec4543b8aa10b03f814a7a14acdeeb17', 'e948103e96bfc786aa934f01da80ae0a15fbd54a'],
};
const held = (file, blob) => HELD.some((h) => (h instanceof RegExp ? h.test(file) : h.endsWith('/') ? file.startsWith(h) : file === h)) || Boolean(STALE[file]?.includes(blob));
// ls-tree 한 줄: "mode type blob\t경로"
const entries = (dir, rev) => run(dir, ['ls-tree', '-r', '-z', rev]).split('\0').filter(Boolean)
  .map((line) => ({ line, file: line.slice(line.indexOf('\t') + 1), blob: line.slice(0, line.indexOf('\t')).split(' ')[2] }));
export const publicFiles = (old, rev = 'HEAD') => entries(old, rev).filter((e) => !held(e.file, e.blob)).map((e) => e.file);
// 공개 폴더가 담을 tree. 승인한 커밋의 tree에서 위의 것을 뺀 것이다. 임시 색인만 써서 옛 폴더의 파일과 색인은 그대로다
export function publicTree(old, rev = 'HEAD') {
  const index = path.join(os.tmpdir(), `genrank-public-${process.pid}.index`);
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
  const git = (args, input) => run(old, args, { env: { ...env, GIT_INDEX_FILE: index }, input });
  try {
    fs.rmSync(index, { force: true });
    git(['update-index', '-z', '--index-info'], entries(old, rev).filter((e) => !held(e.file, e.blob)).map((e) => `${e.line}\0`).join(''));
    return git(['write-tree']).trim();
  } finally { fs.rmSync(index, { force: true }); }
}

// 옛 폴더에서 한 번이라도 커밋했지만 지금은 없는 경로. 이름을 파일에 적지 않으려고 그때그때 센다
export function droppedPaths(old) {
  const paths = (args) => run(old, args).split(/[\0\n]/).filter(Boolean);
  const now = new Set(paths(['ls-tree', '-r', '-z', '--name-only', 'HEAD']));
  return new Set(paths(['log', '--exclude=refs/heads/gh-pages', '--exclude=refs/remotes/*/gh-pages', '--all', 'HEAD', '--no-renames', '-m', '--format=', '--name-only', '-z']).filter((p) => !now.has(p)));
}

// (다)
export function checkRemote(repo, url) {
  const old = oldRepoOf(repo);
  if (!old) return [UNKNOWN];
  if (/-private/i.test(url)) return ['(다) 원격 주소가 -private(비공개 사본)임'];
  try {
    return commitsIn(old, remoteShas(repo, url)).length ? ['(다) 원격에 옛 저장소의 커밋이 있음'] : [];
  } catch (e) { return [`(다) 원격을 읽지 못함: ${String(e.stderr ?? e.message).trim().slice(0, 200)}`]; }
}

// (가), (나). tips는 올리려는 커밋
export function checkCommits(repo, tips, url) {
  const old = oldRepoOf(repo);
  if (!old) return [UNKNOWN];
  const bad = [];
  try {
    for (const t of tips) run(repo, ['rev-parse', '--verify', '-q', `${t}^{commit}`]);
    if (!tips.length) return [];
    const all = lines(run(repo, ['rev-list', ...tips]));
    const fromOld = commitsIn(old, all);
    if (fromOld.length) bad.push(`(가) 올리려는 커밋의 조상에 옛 저장소 커밋 ${fromOld.length}개가 있음`);
    // 이미 원격에 있는 커밋은 다시 보지 않는다. 공개한 뒤 지운 파일이 앞 커밋에 남아 있는 것은 당연하다
    const there = commitsIn(repo, remoteShas(repo, url));
    const dropped = droppedPaths(old), found = new Set();
    for (const c of lines(run(repo, ['rev-list', ...tips, ...(there.length ? ['--not', ...there] : [])]))) {
      for (const p of run(repo, ['ls-tree', '-r', '-z', '--name-only', c]).split('\0').filter(Boolean)) if (/^grading\//i.test(p) || dropped.has(p) || held(p)) found.add(p);
    }
    if (found.size) bad.push(`(나) grading/ 또는 옛 폴더에서 뺀(공개하지 않는) 파일 ${found.size}개가 있음: ${[...found].slice(0, 3).join(', ')}`);
  } catch (e) { bad.push(`(가)(나) 커밋을 읽지 못함: ${String(e.stderr ?? e.message).trim().slice(0, 200)}`); }
  return bad;
}

// 옛 폴더: 원격의 커밋 가운데 옛 기록의 첫 커밋에서 이어진 것이 있어야 한다.
// 공개 저장소를 받아 온 적이 있어 그 커밋이 여기에도 있어도, 첫 커밋이 달라 막힌다
export function checkOldPush(repo, url) {
  const root = config(repo, 'genrank.oldRoot');
  if (!root) return [UNKNOWN];
  try {
    if (commitsIn(repo, remoteShas(repo, url)).some((sha) => rootsOf(repo, sha).includes(root))) return [];
  } catch (e) { return [`원격을 읽지 못함: ${String(e.stderr ?? e.message).trim().slice(0, 200)}`]; }
  return ['이 원격에는 옛 기록이 없음(빈 저장소나 공개 저장소). 옛 폴더에서는 올리지 않음. 공개용은 공개 폴더에서 올림(deploy/README.md)'];
}

export function installHook(repo, mode, script = path.join(repo, 'scripts', 'public-guard.mjs')) {
  const file = path.resolve(repo, run(repo, ['rev-parse', '--git-path', 'hooks/pre-push']).trim());
  if (fs.existsSync(file) && !fs.readFileSync(file, 'utf8').includes(MARK)) throw new Error(`이미 다른 pre-push 훅이 있음: ${file}`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  // 훅이 어느 폴더에서 돌아도 되게 절대 경로를 적는다. 스크립트가 없으면 node가 실패해 막힌다
  fs.writeFileSync(file, `#!/bin/sh\n${MARK}\nexec node "${path.resolve(script).replace(/\\/g, '/')}" ${mode} "$@"\n`, { mode: 0o755 });
  return file;
}

if (process.argv[1] && path.resolve(process.argv[1]) === SELF) {
  const [mode, , url] = process.argv.slice(2), repo = process.cwd();
  let bad;
  if (mode === 'install-old') {
    const top = path.resolve(path.dirname(SELF), '..');
    if (config(top, 'genrank.oldRepo')) bad = ['여기는 공개 폴더임. install-old는 옛 폴더에서만'];
    else {
      const roots = rootsOf(top);
      run(top, ['config', 'genrank.oldRoot', config(top, 'genrank.oldRoot') || roots.at(-1)]);
      console.log(`옛 폴더 pre-push 훅을 넣음: ${installHook(top, 'hook-old')}`);
      bad = [];
    }
  } else if ((mode === 'hook-old' || mode === 'hook-public') && url) {
    const tips = lines(fs.readFileSync(0, 'utf8')).map((l) => l.split(' ')[1]).filter((s) => s && !ZERO.test(s));
    bad = mode === 'hook-old' ? checkOldPush(repo, url) : checkRemote(repo, url);
    if (mode === 'hook-public' && !bad.length) bad = checkCommits(repo, tips, url);
  } else bad = ['쓰는 법: node scripts/public-guard.mjs install-old'];
  if (bad.length) { console.error(`올리기 막음\n- ${bad.join('\n- ')}`); process.exitCode = 1; }
}
