// 주간 갱신: 수집 -> 장부 계산 -> 할 일 자료(data/todo.json) 만들기 -> 원본과 맞춰 보기 -> 이사 안의 수(data/moving.json) -> 화면 만들기.
//   node scripts/update.mjs               수집부터 화면까지(API 키 필요)
//   node scripts/update.mjs --no-collect  수집만 빼고 다시 만든다(API를 부르지 않음). 판정 자료나 이름표를 고친 뒤에 쓴다.
// 할 일 자료 두 단계는 통장 화면(web/render.mjs)이 있는 곳에서만 돈다. 없는 곳에는 그 자료를 읽는 화면도 없다(결정 0058).
// 어느 단계든 실패하면 dist를 건드리지 않고 0이 아닌 코드로 끝난다(지난주 화면이 남는다).
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { calcAll } from './calc.mjs';
import { collect } from './lib/collector.mjs';
import { buildSite } from './lib/site.mjs';
import { buildMoving, report } from './moving.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

// todo-build.mjs와 todo-check.mjs는 부르면 바로 도는 스크립트라 따로 띄운다.
// 둘 다 API를 쓰지 않으므로 키를 넘기지 않는다. 지난 결과를 다시 만들 때 쓰는 TODO_LAST_WEEK도 넘기지 않는다.
function step(script) {
  const { GENRANK_API_KEY, TODO_LAST_WEEK, ...env } = process.env;
  const r = spawnSync(process.execPath, [path.join(root, 'scripts', script)], { cwd: root, env, stdio: 'inherit' });
  if (r.status !== 0) throw new Error(`${script} 실패(종료 코드 ${r.status ?? r.signal}). 위의 오류를 볼 것`);
}

// 맞춰 보기에 떨어진 data/todo.json이 남으면, 다음에 화면만 다시 만들 때(build.mjs) 그 수가 올라간다. 실패하면 앞의 파일로 되돌린다.
function todoStep() {
  const file = path.join(root, 'data', 'todo.json');
  const before = fs.existsSync(file) ? fs.readFileSync(file) : null;
  try {
    step('todo-build.mjs');
    step('todo-check.mjs');
  } catch (e) {
    if (before) fs.writeFileSync(file, before);
    else fs.rmSync(file, { force: true });
    throw e;
  }
}

try {
  const args = process.argv.slice(2);
  if (args.some((a) => a !== '--no-collect')) throw new Error('모르는 인자. --no-collect만 됨');
  const rawDir = path.resolve(root, process.env.GENRANK_RAW_DIR || 'raw');
  if (!args.length) await collect({ root, key: process.env.GENRANK_API_KEY, rawDir });
  const { lastWeek } = calcAll({ root });
  if (fs.existsSync(path.join(root, 'web', 'render.mjs'))) todoStep();
  console.error(report(buildMoving({ root, rawDir })));
  buildSite({ root });
  console.error(`갱신 끝: 마지막 측정 주 ${lastWeek}, dist를 다시 만듦`);
} catch (e) {
  console.error(`갱신 실패: ${e.message}\ndist는 그대로 둠`);
  process.exitCode = 1;
}
