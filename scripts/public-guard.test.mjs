// 공개용 올리기 길목의 시험(결정 0049). 임시 폴더와 bare 저장소만 쓴다. 인터넷과 GitHub를 쓰지 않는다.
//   node --test scripts/public-guard.test.mjs
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REAL = path.dirname(fileURLToPath(import.meta.url));
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'genrank-guard-'));
after(() => fs.rmSync(T, { recursive: true, force: true, maxRetries: 5 }));

// 이 컴퓨터의 git 설정과 떼어 놓는다. autocrlf=true는 실제 PC의 설정이라 일부러 둔다
fs.writeFileSync(path.join(T, 'gitconfig'), '[core]\n\tautocrlf = true\n[init]\n\tdefaultBranch = master\n');
const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
Object.assign(env, { GIT_CONFIG_GLOBAL: path.join(T, 'gitconfig'), GIT_CONFIG_NOSYSTEM: '1' });

const git = (dir, ...a) => execFileSync('git', ['-C', dir, ...a], { env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const tryGit = (dir, ...a) => spawnSync('git', ['-C', dir, ...a], { env, encoding: 'utf8' });
const node = (dir, ...a) => spawnSync(process.execPath, a, { cwd: dir, env, encoding: 'utf8' });
const write = (dir, f, text) => { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), text); };
const commit = (dir, msg) => { git(dir, 'add', '-A'); git(dir, 'commit', '-q', '-m', msg); return git(dir, 'rev-parse', 'HEAD'); };
let seq = 0;
const bare = (name = 'r') => { const d = path.join(T, `${name}${++seq}.git`); git(T, 'init', '-q', '--bare', d); return d; };
const pushed = (r, ref = 'refs/heads/master') => tryGit(r, 'rev-parse', '-q', '--verify', ref).status === 0;

// 옛 폴더: 지운 파일이 기록에 남은 저장소. 진짜 스크립트를 복사해 넣고, 화면 시험과 검사는 늘 통과하는 것으로 바꿔 둔다
function oldFolder() {
  const d = path.join(T, `old${++seq}`);
  fs.mkdirSync(d);
  git(d, 'init', '-q');
  git(d, 'config', 'user.name', 'tester');
  git(d, 'config', 'user.email', '1+tester@users.noreply.github.com');
  for (const f of ['public-guard.mjs', 'public-repo.mjs', 'publish.mjs']) {
    if (fs.existsSync(path.join(REAL, f))) { fs.mkdirSync(path.join(d, 'scripts'), { recursive: true }); fs.copyFileSync(path.join(REAL, f), path.join(d, 'scripts', f)); }
  }
  write(d, 'scripts/lib/site.mjs', 'export const buildSite = () => { throw new Error("쓰지 않음"); };\n');
  write(d, 'scripts/site.test.mjs', '');
  write(d, 'verify/run.mjs', '');
  write(d, '.gitignore', 'raw/\ndist/\n');
  write(d, 'keep.txt', '남는 글\n둘째 줄\n');
  write(d, 'design/dropped.txt', '버린 시안\n');
  write(d, 'docs/결정기록.md', '공개하지 않는 기록\n');
  write(d, 'web/render.mjs', '// 통장 화면\n');
  write(d, 'docs/홍보/소개글.md', '새로 쓴 소개 글\n');
  commit(d, '첫 커밋');
  fs.rmSync(path.join(d, 'design'), { recursive: true });
  commit(d, '시안을 뺌');
  return d;
}
const make = (old, pub, at = git(old, 'rev-parse', 'HEAD')) => node(old, 'scripts/public-repo.mjs', pub, at);
function publicFolder(old) {
  const d = path.join(T, `pub${++seq}`);
  const r = make(old, d);
  assert.equal(r.status, 0, r.stderr);
  return d;
}

test('공개 폴더: 커밋 1개, 파일은 옛 HEAD의 공개 목록과 같고 옛 저장소와 이어지지 않음', () => {
  const old = oldFolder(), pub = publicFolder(old);
  assert.equal(git(pub, 'rev-list', '--count', 'HEAD'), '1');
  // 옛 폴더에만 두는 것(결정 0053)을 뺀 나머지만, 내용까지 같게 옮긴다. 새로 쓴 소개 글은 들어온다
  const tree = (dir) => git(dir, '-c', 'core.quotepath=off', 'ls-tree', '-r', 'HEAD').split('\n');
  const kept = tree(old).filter((l) => !/\t(docs\/결정기록\.md|web\/render\.mjs|scripts\/site\.test\.mjs)$/.test(l));
  assert.equal(kept.length, tree(old).length - 3);
  assert.deepEqual(tree(pub), kept);
  const list = node(old, 'scripts/public-repo.mjs', '--list');
  assert.equal(list.status, 0, list.stderr);
  assert.deepEqual(list.stdout.split('\n').filter(Boolean), kept.map((l) => l.split('\t')[1]));
  assert.equal(git(pub, 'status', '--porcelain'), '');
  assert.equal(git(pub, 'remote'), '');
  assert.ok(!fs.existsSync(path.join(pub, '.git', 'objects', 'info', 'alternates')));
  assert.notEqual(tryGit(pub, 'cat-file', '-e', git(old, 'rev-parse', 'HEAD')).status, 0);
  assert.match(git(pub, 'log', '--format=%ae %ce'), /^\S+@users\.noreply\.github\.com \S+@users\.noreply\.github\.com$/);
});

test('공개 폴더: 승인한 커밋이 옛 HEAD가 아니면 만들지 않음', () => {
  const old = oldFolder(), d = path.join(T, `pub${++seq}`);
  const r = make(old, d, git(old, 'rev-parse', 'HEAD~1'));
  assert.equal(r.status, 1);
  assert.ok(!fs.existsSync(path.join(d, '.git')));
});

test('맞는 예: 빈 원격에 올라가고, 옛 폴더에서 고치고 지운 것은 보통 커밋 1개로 올라감', () => {
  const old = oldFolder(), pub = publicFolder(old), r = bare();
  git(pub, 'remote', 'add', 'origin', r);
  assert.equal(tryGit(pub, 'push', 'origin', 'master').status, 0);
  fs.rmSync(path.join(old, 'keep.txt'));
  write(old, 'new.txt', '새 글\n');
  commit(old, '고침');
  assert.equal(make(old, pub).status, 0);
  assert.equal(git(pub, 'rev-list', '--count', 'HEAD'), '2');
  assert.ok(!fs.existsSync(path.join(pub, 'keep.txt')));
  const p = tryGit(pub, 'push', 'origin', 'master');
  assert.equal(p.status, 0, p.stderr);
  assert.equal(git(r, 'rev-parse', 'master'), git(pub, 'rev-parse', 'HEAD'));
});

test('(가) 틀린 예: 조상에 옛 커밋이 있으면 git push가 막힘', () => {
  const old = oldFolder(), pub = publicFolder(old), r = bare();
  git(pub, 'remote', 'add', 'origin', r);
  git(pub, 'fetch', '-q', old, 'master');
  const c = git(pub, 'commit-tree', 'HEAD^{tree}', '-p', 'HEAD', '-p', 'FETCH_HEAD', '-m', '이음');
  const p = tryGit(pub, 'push', 'origin', `${c}:refs/heads/master`);
  assert.notEqual(p.status, 0);
  assert.match(p.stderr, /\(가\)/);
  assert.ok(!pushed(r));
});

for (const [name, file] of [['grading/ 파일', 'grading/score.txt'], ['옛 기록에만 있는 경로', 'design/dropped.txt'], ['공개 목록에서 뺀 파일', 'docs/결정기록.md']]) {
  test(`(나) 틀린 예: ${name}이 있으면 git push가 막힘`, () => {
    const old = oldFolder(), pub = publicFolder(old), r = bare();
    git(pub, 'remote', 'add', 'origin', r);
    write(pub, file, 'x\n');
    commit(pub, '섞임');
    const p = tryGit(pub, 'push', 'origin', 'master');
    assert.notEqual(p.status, 0);
    assert.match(p.stderr, /\(나\)/);
    assert.ok(!pushed(r));
  });
}

test('publish.mjs: 공개 폴더의 파일이 옛 폴더의 공개 목록과 다르면 멈춤', () => {
  const old = oldFolder(), pub = publicFolder(old);
  write(pub, 'keep.txt', '공개 폴더에서만 고침\n');
  commit(pub, '고침');
  const r = node(pub, 'scripts/publish.mjs');
  assert.equal(r.status, 1);
  assert.match(r.stderr, /공개 목록과 다름/);
});

test('(다) 틀린 예: 원격 주소가 -private이면 빈 저장소여도 막힘', () => {
  const old = oldFolder(), pub = publicFolder(old), r = bare('genrank-2027-private');
  git(pub, 'remote', 'add', 'origin', r);
  const p = tryGit(pub, 'push', 'origin', 'master');
  assert.notEqual(p.status, 0);
  assert.match(p.stderr, /\(다\)/);
  assert.ok(!pushed(r));
});

test('(다) 틀린 예: 원격에 옛 커밋이 있으면 막힘(강제 push도)', () => {
  const old = oldFolder(), pub = publicFolder(old), r = bare();
  git(old, 'push', '-q', r, 'master');
  git(pub, 'remote', 'add', 'origin', r);
  const p = tryGit(pub, 'push', '--force', 'origin', 'master');
  assert.notEqual(p.status, 0);
  assert.match(p.stderr, /\(다\)/);
  assert.equal(git(r, 'rev-parse', 'master'), git(old, 'rev-parse', 'HEAD'));
});

test('틀린 예: 옛 저장소 경로를 모르면 막힘', () => {
  for (const spoil of [(p) => git(p, 'config', '--unset', 'genrank.oldRepo'), (p) => git(p, 'config', 'genrank.oldRepo', path.join(T, '없음'))]) {
    const old = oldFolder(), pub = publicFolder(old), r = bare();
    git(pub, 'remote', 'add', 'origin', r);
    spoil(pub);
    const p = tryGit(pub, 'push', 'origin', 'master');
    assert.notEqual(p.status, 0);
    assert.match(p.stderr, /옛 저장소/);
    assert.ok(!pushed(r));
  }
});

test('옛 폴더 훅: 옛 기록이 있는 원격에는 올라가고, 빈 저장소와 공개 저장소에는 막힘', () => {
  const old = oldFolder(), priv = bare('genrank-2027-private'), empty = bare(), pubRemote = bare();
  git(old, 'push', '-q', priv, 'master');
  const i = node(old, 'scripts/public-guard.mjs', 'install-old');
  assert.equal(i.status, 0, i.stderr);
  write(old, 'more.txt', 'x\n');
  commit(old, '더함');
  const ok = tryGit(old, 'push', priv, 'master');
  assert.equal(ok.status, 0, ok.stderr);

  const e = tryGit(old, 'push', empty, 'master');
  assert.notEqual(e.status, 0);
  assert.match(e.stderr, /옛 기록/);
  assert.ok(!pushed(empty));

  const pub = publicFolder(old);
  git(pub, 'push', '-q', pubRemote, 'master');
  const first = git(pubRemote, 'rev-parse', 'master');
  // 공개 저장소를 받아 온 뒤(공개 커밋이 옛 폴더에도 있음)에도 막혀야 한다
  git(old, 'fetch', '-q', pubRemote, 'master');
  const p = tryGit(old, 'push', '--force', pubRemote, 'master');
  assert.notEqual(p.status, 0);
  assert.match(p.stderr, /옛 기록/);
  assert.equal(git(pubRemote, 'rev-parse', 'master'), first);
});

test('publish.mjs --push: 옛 폴더에서는 멈추고, 공개 폴더에서는 gh-pages가 올라감', () => {
  const old = oldFolder(), oldRemote = bare(), r = bare(), priv = bare('genrank-2027-private');
  git(old, 'remote', 'add', 'origin', oldRemote);
  write(old, 'dist/index.html', '<title>x</title>\n');
  write(old, 'dist/pages.json', '{}\n');
  const no = node(old, 'scripts/publish.mjs', '--push');
  assert.equal(no.status, 1);
  assert.match(no.stderr, /옛 저장소/);
  assert.ok(!pushed(oldRemote, 'refs/heads/gh-pages'));

  const pub = publicFolder(old);
  write(pub, 'dist/index.html', '<title>x</title>\n');
  write(pub, 'dist/pages.json', '{}\n');
  git(pub, 'remote', 'add', 'origin', priv);
  const bad = node(pub, 'scripts/publish.mjs', '--push');
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /\(다\)/);
  assert.ok(!pushed(priv, 'refs/heads/gh-pages'));

  git(pub, 'remote', 'set-url', 'origin', r);
  const ok = node(pub, 'scripts/publish.mjs', '--push');
  assert.equal(ok.status, 0, ok.stderr);
  assert.ok(pushed(r, 'refs/heads/gh-pages'));

  // gh-pages로 나가는 파일도 (나)를 거친다
  write(pub, 'dist/design/dropped.txt', 'x\n');
  const n = node(pub, 'scripts/publish.mjs', '--push');
  assert.equal(n.status, 1);
  assert.match(n.stderr, /\(나\)/);
});
