// node --test scripts/collect.test.mjs   수집과 주간 갱신 시험. 키와 인터넷 없이 돌아간다. 저장소는 임시 폴더에 베껴 쓴다.
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SERVERS, world } from '../verify/lib/server.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
// 통장 화면이 있는 작업 폴더인지. 없는 곳(공개 폴더)은 이사 통장만 있고 할 일 자료 단계가 없다(결정 0053, 0058).
const FULL = fs.existsSync(path.join(ROOT, 'web/render.mjs'));
const QUESTIONS = FULL ? 40 : 8; // 업종 다섯 또는 이사 하나, 업종마다 질문 8개
const url = (...p) => pathToFileURL(path.join(ROOT, ...p)).href;
const books = (d) => fs.readdirSync(path.join(d, 'data/cells')).sort().map((f) => JSON.parse(fs.readFileSync(path.join(d, 'data/cells', f), 'utf8')));
const cellText = (d) => fs.readdirSync(path.join(d, 'data/cells')).sort().map((f) => fs.readFileSync(path.join(d, 'data/cells', f), 'utf8')).join('');
// 통장 화면은 dist/b/<통장>/ 아래에 있으므로 하위 폴더의 파일까지 모두 견준다.
const distText = (d) => fs.readdirSync(path.join(d, 'dist'), { recursive: true }).sort()
  .filter((f) => fs.statSync(path.join(d, 'dist', f)).isFile()).map((f) => f + fs.readFileSync(path.join(d, 'dist', f), 'base64')).join('');
const WEEKS = [...new Set(books(ROOT).flatMap((b) => b.weeks.map((w) => w.week)))].sort();
const plus = (week, n) => new Date(Date.parse(week) + n * 864e5).toISOString().slice(0, 10);
const NEW = plus(WEEKS.at(-1), 7);
const MONDAY = `${plus(NEW, 1)}T08:00:00+09:00`;

// 시험마다 만든 사본은 통과하든 실패하든 그 시험이 끝나면 지운다. 남기면 실행할 때마다 쌓여 디스크가 찬다(감사 91번).
const made = [];
const forked = new Set(); // 지어낸 업종 통장을 넣은 사본. 가짜 서버가 그 사본의 업종으로 답한다
afterEach(() => { while (made.length) fs.rmSync(made.pop(), { recursive: true, force: true, maxRetries: 5 }); });

function copy() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'genrank-test-'));
  made.push(d); // 베끼다 실패해도 지워지게 먼저 적는다
  // web/은 화면 만들기, docs의 파일 하나는 할 일 자료 만들기(글에 이름이 보이는지 읽어 둔 결과)가 읽는다.
  for (const e of ['scripts', 'data', 'deploy', 'web', ...(FULL ? ['docs/데이터/할일근거-글.json'] : []), 'verify.config.json']) fs.cpSync(path.join(ROOT, e), path.join(d, e), { recursive: true });
  return d;
}

// 갱신은 마지막 3주의 원본으로 할 일 자료를 만든다. 새 주는 수집기가 받고, 지난 두 주는 여기서 가짜 서버의 답으로 만들어 둔다.
// 칸 파일과 같은 값이고 글은 모두 지어낸 것이라, raw/가 없는 곳에서도 똑같이 돈다.
function seedRaw(d) {
  const W = world(books(ROOT)), runs = WEEKS.map((week) => ({ week, status: 'completed' })), files = [];
  fs.mkdirSync(path.join(d, 'raw-test'), { recursive: true });
  for (const week of WEEKS.slice(-2)) for (const q of Object.values(W).flatMap((k) => k.questions)) {
    const body = SERVERS['genrank-v2'](`https://example.invalid/v2/questions/${q.slug}/results?language=ko&week=${week}`, runs, W);
    if (!body?.responses?.length) continue;
    const file = path.join(d, 'raw-test', `questions_${q.slug}_results_week=${week}.json`);
    fs.writeFileSync(file, JSON.stringify(body));
    files.push(file);
  }
  return files;
}
const todoText = (d) => fs.readFileSync(path.join(d, 'data/todo.json'), 'utf8');

function run(d, script, { now = MONDAY, mode = 'ok', fault = '', runs, key = 'example-not-a-real-key', env = {} } = {}) {
  const log = path.join(d, 'calls.txt'), worldFile = path.join(d, 'world.json');
  fs.writeFileSync(log, '');
  fs.writeFileSync(worldFile, JSON.stringify(world(books(forked.has(d) ? d : ROOT))));
  runs ??= [...WEEKS, NEW].map((week) => ({ week, status: 'completed' }));
  const e = {
    ...process.env, NODE_OPTIONS: `--import=${url('verify/lib/clock.mjs')} --import=${url('scripts/fake-faults.mjs')}`,
    VERIFY_NOW: now, VERIFY_LOG: log, VERIFY_MODE: mode, VERIFY_FORMAT: 'genrank-v2', VERIFY_RUNS: JSON.stringify(runs), VERIFY_WORLD: worldFile, VERIFY_LIMIT: '',
    TEST_FAULT: fault, GENRANK_API_KEY: key, GENRANK_RAW_DIR: path.join(d, 'raw-test'), ...env,
  };
  return new Promise((done) => execFile(process.execPath, [`scripts/${script}.mjs`], { cwd: d, env: e }, (error, stdout, stderr) => {
    const calls = fs.readFileSync(log, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
    done({ code: error ? error.code : 0, stderr, calls });
  }));
}
const resultCalls = (r) => r.calls.filter((c) => c.url.includes('/results'));

test('새 주 저장, 다시 돌리면 /runs 1회뿐이고 중복 0건', async () => {
  const d = copy();
  const first = await run(d, 'collect');
  assert.equal(first.code, 0, first.stderr);
  assert.equal(resultCalls(first).length, QUESTIONS);
  for (const b of books(d)) assert.deepEqual(b.weeks.map((w) => w.week), [...WEEKS, NEW]);
  const before = cellText(d), again = await run(d, 'collect');
  assert.equal(again.calls.length, 1);
  assert.equal(cellText(d), before);
});

test('일요일(KST)에는 0회, 0으로 끝남', async () => {
  const r = await run(copy(), 'collect', { now: `${NEW}T09:00:00+09:00` });
  assert.deepEqual([r.code, r.calls.length], [0, 0], r.stderr);
});

test('키가 없으면 부르지 않고 실패', async () => {
  const r = await run(copy(), 'collect', { key: '' });
  assert.deepEqual([r.code, r.calls.length], [1, 0]);
});

test('오늘 300회를 다 썼으면 부르지 않음', async () => {
  const d = copy();
  fs.mkdirSync(path.join(d, 'raw-test'));
  const at = Date.parse(MONDAY) - 3600e3;
  fs.writeFileSync(path.join(d, 'raw-test/calls.jsonl'), Array.from({ length: 300 }, (_, i) => JSON.stringify({ at: at + i, path: '/x', status: 200 })).join('\n') + '\n');
  const r = await run(d, 'collect');
  assert.deepEqual([r.code, r.calls.length], [1, 0], r.stderr);
});

for (const [fault, calls] of [['500', 3], ['timeout', 3]]) {
  test(`${fault}: 세 번만 부르고 지난주와 화면을 남김`, async () => {
    const d = copy();
    assert.equal((await run(d, 'build')).code, 0);
    const cells = cellText(d), dist = distText(d), r = await run(d, 'update', { fault });
    assert.deepEqual([r.code, r.calls.length], [1, calls], r.stderr);
    assert.equal(cellText(d), cells);
    assert.equal(distText(d), dist);
  });
}

test('500 한 번은 같은 주소를 다시 불러 넘어감', async () => {
  const r = await run(copy(), 'collect', { fault: '500once' });
  assert.equal(r.code, 0, r.stderr);
  assert.equal(r.calls[0].url, r.calls[1].url);
});

for (const mode of ['down', 'empty']) {
  test(`연결 ${mode}: dist가 그대로`, async () => {
    const d = copy();
    await run(d, 'build');
    const dist = distText(d), r = await run(d, 'update', { mode });
    assert.equal(r.code, 1);
    assert.equal(distText(d), dist);
  });
}

// 배포하는 것은 이사 화면만 담은 판이다(결정 0045). scripts/publish.mjs처럼 사본의 코드와 자료로 만들어 첫 화면을 읽는다.
async function deployHome(d, name) {
  const { buildSite } = await import(pathToFileURL(path.join(d, 'scripts/lib/site.mjs')).href);
  return fs.readFileSync(path.join(buildSite({ root: d, out: path.join(d, name), movingOnly: true }), 'index.html'), 'utf8');
}
const screenOf = (d) => JSON.parse(fs.readFileSync(path.join(d, 'data/moving.json'), 'utf8')).screen;
const md = (day) => `${Number(day.slice(5, 7))}/${Number(day.slice(8, 10))}`;
const figure = (n) => n.toLocaleString('ko-KR');
// 첫 화면에 그 집계의 측정 주와 수가 그대로 있는지
function shows(home, s) {
  for (const text of [
    `${md(s.weeks[0])}~${md(s.week)} 주`, // 잰 기간
    `${md(plus(s.week, 8))}(월) 갱신 예정`,
    `data-total="${s.cites}"`, // 짐차 한 대 = 출처 전부
    `<b>${figure(s.cites)}번</b>`,
    `${figure(s.broker.cites)}번<small>(${s.broker.share.toFixed(1)}%)</small>`,
    `"counts":${JSON.stringify(s.broker.companies.map((c) => c.cites))}`,
  ]) assert.ok(home.includes(text), `배포판 첫 화면에 없음: ${text}`);
}

test('갱신이 성공하면 화면의 측정 주가 바뀜', async () => {
  const d = copy();
  seedRaw(d);
  const old = screenOf(d), oldHome = await deployHome(d, 'deploy-before');
  shows(oldHome, old);
  const r = await run(d, 'update');
  assert.equal(r.code, 0, r.stderr);
  // 첫 화면이 통장 목록에서 이사 화면으로 바뀌면서 '마지막 측정 주' 글은 목록(brands/)으로 갔다. 공개 폴더에는 목록이 없다(결정 0053)
  if (FULL) assert.match(fs.readFileSync(path.join(d, 'dist/brands/index.html'), 'utf8'), new RegExp(`<p>마지막 측정 주 ${NEW}\\. `)); // 사람이 보는 글
  assert.match(fs.readFileSync(path.join(d, 'dist/index.html'), 'utf8'), new RegExp(`data-latest="${NEW}"`));
  if (FULL) assert.deepEqual(JSON.parse(todoText(d)).weeks, [...WEEKS.slice(-2), NEW]);
  else assert.equal(fs.existsSync(path.join(d, 'data/todo.json')), false);
  const now = screenOf(d), home = await deployHome(d, 'deploy-after');
  assert.equal(now.week, NEW); // 이사 안의 수도 새 주
  for (const [what, f] of [['출처 수', (s) => s.cites], ['중개 출처 수', (s) => s.broker.cites]]) assert.notEqual(f(now), f(old), `${what}가 그대로`);
  assert.match(home, new RegExp(`data-latest="${NEW}"`));
  shows(home, now);
  assert.ok(!home.includes(`~${md(old.week)} 주`), '지난 측정 주가 남음');
});

// 다른 업종으로 포크한 저장소: 이사 통장과 이사 파일이 없다
function dropMoving(d, files = ['moving.json', 'moving-firms.json']) {
  // 이사 통장만 있는 공개 폴더에서는 포크한 사람의 업종을 지어내 둔다. 없으면 통장이 하나도 남지 않는다
  if (!FULL) {
    books(d).forEach((x, i) => fs.writeFileSync(path.join(d, 'data/cells', `example-${i}.json`), JSON.stringify({ ...x, bankbook: { ...x.bankbook, slug: `example-${i}`, category: '예시 업종', categoryId: 'example-category' } }) + '\n'));
    forked.add(d);
  }
  for (const f of fs.readdirSync(path.join(d, 'data/cells')).filter((f) => f.startsWith('moving-'))) fs.rmSync(path.join(d, 'data/cells', f));
  for (const f of files) fs.rmSync(path.join(d, 'data', f));
}

test('이사 안을 쓰지 않는 저장소의 갱신은 그 단계를 건너뛰고 알림', async () => {
  const d = copy();
  seedRaw(d);
  dropMoving(d);
  const r = await run(d, 'update');
  assert.match(r.stderr, /이사 안의 수는 건너뜀/);
  assert.equal(fs.existsSync(path.join(d, 'data/moving.json')), false);
  // 공개 폴더의 화면 코드는 이사 화면뿐이라(결정 0053) 이사 자료 없이는 화면을 만들 수 없다. 까닭을 말하고 멈춰야 한다
  if (!FULL) {
    assert.equal(r.code, 1);
    assert.match(r.stderr, /배포판을 만들 수 없음/);
    return;
  }
  assert.equal(r.code, 0, r.stderr);
  assert.match(fs.readFileSync(path.join(d, 'dist/index.html'), 'utf8'), new RegExp(`data-latest="${NEW}"`));
});

test('이사 파일이 남았는데 이사 통장이 사라지면 갱신이 멈추고 화면을 남김', async () => {
  for (const gone of [[], ['moving.json'], ['moving-firms.json']]) {
    const d = copy();
    seedRaw(d);
    assert.equal((await run(d, 'build')).code, 0);
    const dist = distText(d);
    dropMoving(d, gone);
    const r = await run(d, 'update');
    assert.equal(r.code, 1, r.stderr);
    assert.match(r.stderr, /갱신 실패: data\/cells에 이사 통장이 없음/);
    assert.equal(distText(d), dist);
  }
});

// 할 일 자료 단계의 시험 둘. 그 단계가 있는 작업 폴더에서만 등록한다
if (FULL) test('지난주 원본이 빠지면 할 일 자료에서 멈추고 화면과 data/todo.json을 남김', async () => {
  const d = copy();
  fs.rmSync(seedRaw(d).at(-1));
  assert.equal((await run(d, 'build')).code, 0);
  const dist = distText(d), todo = todoText(d), r = await run(d, 'update');
  assert.equal(r.code, 1, r.stderr);
  assert.match(r.stderr, /칸과 원본이 다른 답/);
  assert.equal(distText(d), dist);
  assert.equal(todoText(d), todo);
});

if (FULL) test('맞춰 보기가 실패하면 화면과 data/todo.json을 남김', async () => {
  const d = copy();
  seedRaw(d);
  assert.equal((await run(d, 'build')).code, 0);
  fs.writeFileSync(path.join(d, 'scripts/todo-check.mjs'), 'process.exitCode = 1;\n'); // 사본에서만 늘 실패하게 바꿈
  const dist = distText(d), todo = todoText(d), r = await run(d, 'update');
  assert.equal(r.code, 1, r.stderr);
  assert.match(r.stderr, /todo-check\.mjs 실패/);
  assert.equal(distText(d), dist);
  assert.equal(todoText(d), todo);
});

test('도중에 끊기면 새 주를 적지 않고, 다음 실행은 받은 것을 다시 부르지 않음', async () => {
  const d = copy(), cells = cellText(d);
  // /runs 1회와 질문 목록을 지나 답을 몇 개 받은 뒤에 끊는다
  const first = await run(d, 'collect', { fault: FULL ? 'after10' : 'after5' });
  assert.equal(first.code, 1);
  assert.equal(cellText(d), cells);
  const saved = fs.readdirSync(path.join(d, 'raw-test')).filter((f) => f.startsWith('questions_')).length;
  const second = await run(d, 'collect');
  assert.equal(second.code, 0, second.stderr);
  assert.ok(saved > 0);
  assert.equal(resultCalls(second).length, QUESTIONS - saved);
});

test('통째로 빈 주는 저장하지 않고 다음에 다시 받음', async () => {
  const d = copy(), cells = cellText(d);
  const r = await run(d, 'collect', { fault: 'blank' });
  assert.equal(r.code, 1, r.stderr);
  assert.equal(cellText(d), cells);
  const again = await run(d, 'collect');
  assert.equal(again.code, 0, again.stderr);
  assert.equal(resultCalls(again).length, QUESTIONS);
});

test('전국 질문이 9개면 지난주의 8개만 셈', async () => {
  const d = copy(), r = await run(d, 'collect', { fault: 'nine' });
  assert.equal(r.code, 0, r.stderr);
  assert.ok(!r.calls.some((c) => c.url.includes('example-ninth')));
});

const RAW = path.join(ROOT, 'raw');
test('진짜 원본 재생: 마지막 주를 지우고 다시 만들면 파일이 똑같음', { skip: !fs.existsSync(path.join(RAW, 'runs_weeks=6.json')) && 'raw/ 없음' }, async () => {
  const d = copy(), want = cellText(d), last = WEEKS.at(-1);
  for (const f of fs.readdirSync(path.join(d, 'data/cells'))) {
    const file = path.join(d, 'data/cells', f), b = JSON.parse(fs.readFileSync(file, 'utf8'));
    fs.writeFileSync(file, JSON.stringify({ ...b, weeks: b.weeks.filter((w) => w.week !== last) }) + '\n');
  }
  fs.mkdirSync(path.join(d, 'raw-test'));
  for (const f of fs.readdirSync(RAW).filter((f) => f.startsWith('questions_') && f.endsWith(`week=${last}.json`))) fs.copyFileSync(path.join(RAW, f), path.join(d, 'raw-test', f));
  const r = await run(d, 'collect', { fault: 'raw', env: { TEST_RAW_DIR: RAW } });
  assert.equal(r.code, 0, r.stderr);
  assert.equal(r.calls.length, FULL ? 6 : 2); // /runs 1 + 업종마다 질문 목록 1
  assert.equal(cellText(d), want);
});
