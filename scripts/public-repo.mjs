// 공개 폴더를 만들거나 갱신한다(결정 0049). 옛 폴더에서 돌린다.
//   node scripts/public-repo.mjs <공개 폴더> <승인한 커밋> [-m "커밋 글"]
//   node scripts/public-repo.mjs --list      공개할 HEAD 경로만 한 줄에 하나씩 적고 끝남. 아무것도 만들지 않음
// 옛 저장소를 clone하지 않는다. 승인한 커밋(옛 HEAD)의 파일 가운데 공개 목록(scripts/public-guard.mjs)만 옮겨 커밋 1개를 만들고, 다음부터는 보통 커밋 1개씩 쌓는다.
// 여기서는 아무것도 올리지 않고 원격도 넣지 않는다.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config, droppedPaths, installHook, publicFiles, publicTree, rootsOf, run } from './public-guard.mjs';

const old = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const stop = (m) => { console.error(m); process.exit(1); };
const args = process.argv.slice(2), at = args.indexOf('-m');
if (args.length === 1 && args[0] === '--list') {
  process.stdout.write(publicFiles(old).map((f) => `${f}\n`).join(''));
  process.exit(0);
}
const message = at < 0 ? null : args.splice(at, 2)[1];
const [target, approved] = args;
if (args.length !== 2 || (at >= 0 && !message)) stop('쓰는 법: node scripts/public-repo.mjs <공개 폴더> <승인한 커밋> [-m "커밋 글"]');
if (config(old, 'genrank.oldRepo')) stop('여기는 공개 폴더임. 옛 폴더에서 돌림');

const one = (dir, a) => run(dir, a).trim();
let head, want;
try { head = one(old, ['rev-parse', 'HEAD']); want = one(old, ['rev-parse', '--verify', '-q', `${approved}^{commit}`]); }
catch { stop(`그런 커밋이 없음: ${approved}`); }
if (head !== want) stop(`승인한 커밋(${want.slice(0, 7)})이 지금 HEAD(${head.slice(0, 7)})와 다름. 바뀐 것을 다시 보고 승인받음`);
const tree = publicTree(old, head), files = publicFiles(old, head);
const inner = files.filter((f) => /^grading\//i.test(f) || droppedPaths(old).has(f));
if (inner.length) stop(`올리면 안 되는 파일이 HEAD에 있음: ${inner.slice(0, 3).join(', ')}`);
const name = config(old, 'user.name'), email = config(old, 'user.email');
if (!/@users\.noreply\.github\.com$/.test(email)) stop('git user.email이 GitHub 숨김 주소(@users.noreply.github.com)가 아님');

const pub = path.resolve(target), inside = path.relative(old, pub);
if (!inside || (!inside.startsWith('..') && !path.isAbsolute(inside))) stop('공개 폴더는 옛 폴더 밖에 둠');
const fresh = !fs.existsSync(pub) || !fs.readdirSync(pub).length;
if (fresh) {
  fs.mkdirSync(pub, { recursive: true });
  run(pub, ['init', '-q']);
  run(pub, ['symbolic-ref', 'HEAD', 'refs/heads/master']);
  for (const [k, v] of [['user.name', name], ['user.email', email], ['core.autocrlf', 'false'], ['genrank.oldRepo', path.resolve(old).replace(/\\/g, '/')], ['genrank.oldRoot', rootsOf(old).at(-1)]]) run(pub, ['config', k, v]);
} else {
  if (!fs.existsSync(path.join(pub, '.git')) || path.resolve(config(pub, 'genrank.oldRepo') || '.') !== path.resolve(old)) stop('빈 폴더도 이 옛 폴더로 만든 공개 폴더도 아님');
  if (run(pub, ['status', '--porcelain']).trim()) stop('공개 폴더에 손댄 것이 있음. 작업은 옛 폴더에서만 함');
}

let parent = null;
try { parent = one(pub, ['rev-parse', '--verify', '-q', 'HEAD^{commit}']); } catch { /* 첫 커밋 */ }
if (parent && one(pub, ['rev-parse', `${parent}^{tree}`]) === tree) console.log('바뀐 것 없음');
else {
  // 파일 내용(tree와 blob)만 옮긴다. 옛 커밋은 가져오지 않는다
  const list = run(old, ['rev-list', '--objects', tree]).split('\n').map((l) => l.slice(0, 40)).filter(Boolean).join('\n') + '\n';
  const pack = run(old, ['pack-objects', '--stdout', '-q'], { input: Buffer.from(list), encoding: 'buffer' });
  run(pub, ['unpack-objects', '-q'], { input: pack });
  const date = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  const commit = one(pub, ['commit-tree', tree, ...(parent ? ['-p', parent] : []), '-m', message ?? (parent ? `고침 ${date}` : 'GenRank 개발 트랙 작품: 이삿짐 누가 날라')]);
  run(pub, ['reset', '-q', '--hard', commit]);
  console.log(`공개 폴더 커밋 ${commit.slice(0, 7)} (파일 ${files.length}개, ${parent ? '앞 커밋에 1개를 더함' : '첫 커밋'})`);
}
if (one(pub, ['rev-parse', 'HEAD^{tree}']) !== tree || run(pub, ['status', '--porcelain']).trim()) stop('공개 폴더의 파일이 승인한 커밋의 공개 목록과 다름');

// 검사에 쓰는 것. 커밋되지 않는(.gitignore) 것만 이 컴퓨터 안에서 복사한다. 내려받지 않는다
for (const d of ['raw', 'verify/node_modules', 'verify/.tools']) {
  if (!fs.existsSync(path.join(old, d))) continue;
  try { run(pub, ['check-ignore', '-q', `${d}/x`]); } catch { stop(`${d}가 .gitignore에 없어 복사하지 않음`); }
  fs.rmSync(path.join(pub, d), { recursive: true, force: true });
  fs.cpSync(path.join(old, d), path.join(pub, d), { recursive: true });
}
installHook(pub, 'hook-public');
console.log(`공개 폴더: ${pub}\n승인한 옛 커밋 ${head.slice(0, 7)}의 공개 목록과 파일이 같음. 아직 올리지 않았고 원격은 ${run(pub, ['remote']).trim() ? '있음' : '없음'}`);
