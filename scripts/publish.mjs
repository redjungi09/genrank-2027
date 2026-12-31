// 화면을 gh-pages 브랜치의 커밋으로 만든다. 절차: deploy/README.md
// 검사는 dist(통장까지 모두)로 하고, 이사 화면이 있으면 올리는 것은 다른 업종 통장을 뺀 배포판이다(결정 0045).
//   node scripts/publish.mjs                  검사하고 커밋만 만들어 본다. 아무것도 올리지 않는다.
//   node scripts/publish.mjs --push           올린다. 참가자 승인 뒤에만, scripts/public-repo.mjs로 만든 공개 폴더에서만(결정 0049).
//   --allow-missing                           "아직 없음"(종료 코드 2)이 있어도 진행. 떨어짐은 어떤 경우에도 막는다.
// 공개 폴더에는 통장 화면 코드가 없다(결정 0053). 그때 화면 시험과 전체 검사는 파일이 같은지 본 뒤 옛 폴더에서 돌린다. 옛 폴더의 dist가 있어야 한다.
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSite } from './lib/site.mjs';
import { checkCommits, checkRemote, config, publicTree, run } from './public-guard.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), dist = path.join(root, 'dist');
const args = process.argv.slice(2), push = args.includes('--push');
const stop = (m) => { console.error(m); process.exit(1); };
if (args.some((a) => !['--push', '--allow-missing'].includes(a))) stop('모르는 인자. --push, --allow-missing만 됨');
// 공개용 올리기의 검사는 오래 걸리는 시험보다 먼저 본다. 원격을 모르거나 옛 저장소면 여기서 멈춘다
let urls = [];
if (push) {
  try { urls = execFileSync('git', ['remote', 'get-url', '--push', '--all', 'origin'], { cwd: root, encoding: 'utf8' }).split('\n').filter(Boolean); } catch { stop('원격 origin이 없음'); }
  const bad = urls.flatMap((url) => checkRemote(root, url));
  if (bad.length) stop(`올리기 막음\n- ${bad.join('\n- ')}`);
}
// 통장 화면까지 보는 시험과 검사를 돌릴 곳. 공개 폴더면 옛 폴더다. 검사한 것과 올리는 것이 같아야 하므로 둘 다 커밋한 그대로여야 한다
const old = config(root, 'genrank.oldRepo');
const gate = old && !fs.existsSync(path.join(root, 'web', 'render.mjs')) ? old : root;
if (gate !== root) {
  if (publicTree(gate) !== run(root, ['rev-parse', 'HEAD^{tree}']).trim()) stop('공개 폴더의 파일이 옛 폴더 HEAD의 공개 목록과 다름. scripts/public-repo.mjs를 다시 돌림');
  for (const d of [root, gate]) if (run(d, ['status', '--porcelain', '--untracked-files=no']).trim()) stop(`커밋하지 않은 것이 있음: ${d}`);
}
// 이사 자료가 없으면 이 폴더의 dist를 그대로 올리므로 그것도 있어야 한다
const moving = fs.existsSync(path.join(root, 'data', 'moving.json'));
for (const d of new Set([gate, moving ? gate : root])) for (const f of ['index.html', 'pages.json']) if (!fs.existsSync(path.join(d, 'dist', f))) stop(`${d === root ? '' : '옛 폴더의 '}dist/${f} 없음. 먼저 node scripts/build.mjs`);

// 검색 노출과 안정성 시험(scripts/site.test.mjs). 올릴 폴더(dist) 그대로를 본다
const site = spawnSync(process.execPath, ['--test', 'scripts/site.test.mjs'], { cwd: gate, stdio: 'inherit', env: { ...process.env, SITE_DIST: 'dist' } });
if (site.status !== 0) stop(`화면 시험 종료 코드 ${site.status}. 올리지 않음`);
const check = spawnSync(process.execPath, ['verify/run.mjs'], { cwd: gate, stdio: 'inherit' });
if (check.status !== 0 && !(check.status === 2 && args.includes('--allow-missing'))) stop(`검사 종료 코드 ${check.status}. 올리지 않음`);

// 배포판은 이 폴더의 파일로, 저장소 밖에 만든다
let from = dist, made = null;
if (moving) {
  made = fs.mkdtempSync(path.join(os.tmpdir(), 'genrank-deploy-'));
  from = buildSite({ root, out: path.join(made, 'site'), movingOnly: true });
  const links = spawnSync(process.execPath, ['--test', 'scripts/deploy.test.mjs'], { cwd: root, stdio: 'inherit', env: { ...process.env, DEPLOY_DIST: from } });
  if (links.status !== 0) stop(`배포판 시험 종료 코드 ${links.status}. 올리지 않음`);
}

const index = path.join(os.tmpdir(), `genrank-publish-${process.pid}`);
const git = (a, env = {}) => execFileSync('git', a, { cwd: from, encoding: 'utf8', env: { ...process.env, GIT_DIR: path.join(root, '.git'), GIT_WORK_TREE: from, GIT_INDEX_FILE: index, ...env } }).trim();
const maybe = (a) => { try { return git(a); } catch { return ''; } };
try {
  if (push && git(['ls-remote', '--heads', 'origin', 'gh-pages'])) git(['fetch', 'origin', '+gh-pages:refs/remotes/origin/gh-pages']);
  const parent = maybe(['rev-parse', '--verify', '-q', 'refs/remotes/origin/gh-pages']);
  git(['-c', 'core.autocrlf=false', 'add', '-A', '-f', '.']);
  const tree = git(['write-tree']);
  if (parent && git(['rev-parse', `${parent}^{tree}`]) === tree) console.log('바뀐 것 없음');
  else {
    const commit = git(['commit-tree', tree, ...(parent ? ['-p', parent] : []), '-m', `deploy: 화면 ${new Date().toISOString().slice(0, 10)}`]);
    console.log(`커밋 ${commit.slice(0, 7)}, 파일:\n${git(['ls-tree', '-r', '--name-only', commit])}`);
    if (push) {
      const bad = urls.flatMap((url) => checkCommits(root, [commit], url));
      if (bad.length) { console.error(`올리기 막음\n- ${bad.join('\n- ')}`); process.exitCode = 1; }
      // pre-push 훅이 저장소에서 돌게, 배포판 폴더가 아닌 여기서 올린다
      else { execFileSync('git', ['push', 'origin', `${commit}:refs/heads/gh-pages`], { cwd: root, stdio: 'inherit' }); console.log('gh-pages에 올림'); }
    }
    else console.log('올리지 않음(--push 없음)');
  }
} finally { fs.rmSync(index, { force: true }); if (made) fs.rmSync(made, { recursive: true, force: true }); }
