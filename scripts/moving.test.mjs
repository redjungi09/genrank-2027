// 이사 안의 수(scripts/moving.mjs). API를 부르지 않는다.
//   node --test scripts/moving.test.mjs
// 저장소 밖 raw/가 없는 사본에서 도는 것이 기본이고, raw/가 있는 곳에서는 저장한 집계가 원본에서 나오는지도 본다.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash, createHmac } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (d, f) => fs.readFileSync(path.join(d, f), 'utf8');
const json = (d, f) => JSON.parse(read(d, f));
const put = (d, f, v) => { fs.mkdirSync(path.dirname(path.join(d, f)), { recursive: true }); fs.writeFileSync(path.join(d, f), JSON.stringify(v)); };
const made = [];
after(() => { for (const d of made) fs.rmSync(d, { recursive: true, force: true }); });

// 새로 복제한 폴더처럼 scripts/와 data/만 둔다. raw/는 없다
function clone() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'genrank-moving-'));
  made.push(d);
  for (const e of ['scripts', 'data']) fs.cpSync(path.join(ROOT, e), path.join(d, e), { recursive: true });
  return d;
}
function run(d, raw) {
  const env = { ...process.env, GENRANK_RAW_DIR: raw ?? '' };
  delete env.GENRANK_API_KEY;
  return spawnSync(process.execPath, ['scripts/moving.mjs'], { cwd: d, env, encoding: 'utf8' });
}
const saved = json(ROOT, 'data/moving.json'), screen = saved.screen;
const md = (w) => `${+w.slice(5, 7)}/${+w.slice(8, 10)}`;
const num = (n) => n.toLocaleString('en-US');

test('raw/가 없는 사본에서 명령 하나로 저장한 것과 똑같은 파일이 나옴', () => {
  const d = clone();
  fs.writeFileSync(path.join(d, 'data/moving.json'), JSON.stringify({ ...saved, screen: null })); // 화면 수를 지우고 다시 셈
  const r = run(d);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(read(d, 'data/moving.json'), read(ROOT, 'data/moving.json').replace(/\r\n/g, '\n'));
  // 다시 돌려도 같음. 줄 끝이 CRLF로 받아진 파일은 건드리지 않음
  const crlf = read(d, 'data/moving.json').replace(/\n/g, '\r\n');
  fs.writeFileSync(path.join(d, 'data/moving.json'), crlf);
  assert.equal(run(d).status, 0);
  assert.equal(read(d, 'data/moving.json'), crlf);
});

// 토너먼트에 낸 화면(design/concepts/C)은 따로 짠 스크립트가 만든 것이다. 같은 주면 수가 모두 같아야 한다
const C = path.join(ROOT, 'design/concepts/C');
const home = fs.existsSync(path.join(C, 'home.html')) ? read(C, 'home.html') : '';
const same = home.includes(`~${md(screen.week)} 주 답에 출처가`);
test('C 화면의 수와 같음', { skip: !same && `C 화면이 ${md(screen.week)} 주 것이 아님` }, () => {
  const next = read(C, 'next.html'), s = screen, b = s.broker;
  const has = (html, text) => assert.ok(html.includes(text), `화면에 없음: ${text}`);
  has(home, `${md(s.weeks[0])}~${md(s.week)} 주 답에 출처가 ${num(s.cites)}번. 그중 <b>${b.cites}번(${b.share}%)</b>`);
  has(home, `‘이어 주는 회사’ ${b.companies.length}곳의 누리집`);
  has(home, `출처 ${b.oneIn}번 중 1번은`);
  has(home, `${s.withoutOwnMover.cites}번(${s.withoutOwnMover.share}%)`);
  has(home, `‘순위’ 글 <b>${s.rankPosts.posts}개</b>가 <b>${s.rankPosts.cites}번</b>`);
  has(home, `지금은 없는 AI ${s.goneAis.count}곳 포함`);
  assert.deepEqual([...home.matchAll(/data-k="\d+" aria-pressed="false"><b>(\d+)번<\/b>([^<]+)</g)].map((m) => [m[2], +m[1]]), b.companies.map((c) => [c.name, c.cites]));
  assert.deepEqual([...home.matchAll(/<li><span>([^<]+)<\/span><b>(\d+)\/(\d+)<\/b><\/li>/g)].map((m) => [m[1], +m[2], +m[3]]), s.byAi.map((a) => [a.ai, a.hit, a.of]));

  const [, info, ais] = /const info=(\{.*\}),ai=(\[[^\]]*\]),\$=/.exec(next);
  const names = JSON.parse(info);
  assert.deepEqual(JSON.parse(ais), s.dotAis);
  assert.deepEqual(Object.keys(names), s.names.map((x) => x.name)); // 늘어놓는 차례까지
  for (const x of s.names) {
    const want = names[x.name];
    assert.deepEqual([want.n, want.of, want.url, want.note, want.short, want.dots], [x.ais.n, x.ais.of, x.url, x.note, x.short, x.dots], x.name);
    if (!x.tie) { assert.equal(want.tie, '', x.name); continue; }
    has(want.tie, x.tie.tied ? `답 <b>${x.tie.rec}개 중 ${x.tie.tied}개</b>` : `답 ${x.tie.rec}개 가운데`);
    assert.equal(+(/지금은 없는 AI의 답 (\d+)개/.exec(want.tie)?.[1] ?? 0), x.tie.old, x.name);
  }
  const k = s.linked.kinds, t = s.thisWeek;
  has(next, `추천 ${t.slots}번 중 <b>${t.coSlots}번</b>`);
  has(next, `이어 주는 곳 ${s.linked.names}(회사 ${s.linked.companies}곳) · 가맹 ${k['가맹']} · 운송 ${k['운송']} · 직접 계약 ${k['직접 계약']} · 보관 ${k['보관']} · 확인 못 함 ${k['?']}`);
  has(next, `회사 ${s.linked.allCompanies}곳, ${md(s.week)} 주 이름은 ${t.distinct}개.`);
  assert.equal(next.includes('이름 앞부분으로 묶은'), t.extraSlots > 0);
});

const RAW = path.join(ROOT, 'raw');
test('진짜 원본에서 다시 세면 저장한 집계와 같음', { skip: !fs.existsSync(path.join(RAW, 'moving-key')) && 'raw/moving-key 없음' }, () => {
  const d = clone(), r = run(d, RAW);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(read(d, 'data/moving.json'), read(ROOT, 'data/moving.json').replace(/\r\n/g, '\n'));
});

// ---------- 새 주(지어낸 답) ----------
const NEXT = new Date(Date.parse(screen.week) + 7 * 864e5).toISOString().slice(0, 10);
function newWeek({ model = 'openai/gpt-6-luna', names = [], count = saved.weeks.at(-1).files } = {}) {
  const d = clone();
  for (const f of fs.readdirSync(path.join(d, 'data/cells')).filter((f) => f.startsWith('moving-'))) {
    const b = json(d, `data/cells/${f}`);
    put(d, `data/cells/${f}`, { ...b, weeks: [...b.weeks, { ...b.weeks.at(-1), week: NEXT }] });
  }
  for (let i = 0; i < count; i++) put(d, `raw-test/questions_moving-made-up-${i}_results_week=${NEXT}.json`, {
    week_start: NEXT,
    responses: [{ model_id: model, entities: names.map((name, k) => ({ id: `made-up-${k}`, name, role: 'answer' })), citations: [{ url: 'https://zimssa.com/x', title: '지어낸 글' }] }],
  });
  return { d, raw: path.join(d, 'raw-test') };
}
const keeps = (d, raw, message) => {
  const before = read(d, 'data/moving.json'), r = run(d, raw);
  assert.equal(r.status, 1, r.stdout);
  assert.match(r.stderr, message);
  assert.equal(read(d, 'data/moving.json'), before);
};

test('새 주가 오면 6주 창이 한 주 밀림', () => {
  const { d, raw } = newWeek({ names: ['짐싸'] }), r = run(d, raw);
  assert.equal(r.status, 0, r.stderr);
  const s = json(d, 'data/moving.json').screen;
  assert.deepEqual(s.weeks, [...screen.weeks.slice(1), NEXT]);
  assert.equal(s.week, NEXT);
  assert.deepEqual([s.thisWeek.slots, s.thisWeek.coSlots, s.thisWeek.extraSlots], [8, 8, 8]); // 지어낸 이름 번호는 통장과 달라 앞 이름으로 묶임
});

test('분류에 없는 새 이름은 이어 주는 곳으로 세지 않고 드러남', () => {
  const { d, raw } = newWeek({ names: ['지어낸새이사', '미소지어낸이사', '짐싸'] }), r = run(d, raw);
  assert.equal(r.status, 0, r.stderr);
  const s = json(d, 'data/moving.json').screen;
  assert.deepEqual(s.newNames, ['지어낸새이사']);
  assert.deepEqual(s.unapproved, ['미소지어낸이사']); // 앞 이름이 '미소'여도 사람이 확인하기 전에는 안 셈
  assert.deepEqual([s.thisWeek.slots, s.thisWeek.coSlots], [24, 8]);
  // 누리집 한 줄: 창에서 빠진 첫 주만큼 줄고, 새 주의 확인 안 한 '미소' 이름은 안 더해짐
  const rec = (s) => s.names.find((x) => x.name === '미소.kr').tie.rec, dropped = Object.values(saved.weeks[0].ais).reduce((n, a) => n + (a.ties['미소']?.[0] ?? 0), 0);
  assert.equal(rec(s), rec(screen) - dropped);
  assert.match(r.stdout, /처음 보는 이름 1개.*지어낸새이사/);
  assert.match(r.stdout, /확인하지 않아.*미소지어낸이사/);
});

test('이름을 정하지 않은 AI가 오면 멈추고 파일을 남김', () => {
  const { d, raw } = newWeek({ model: 'example/new-ai' });
  keeps(d, raw, /이름을 정하지 않은 AI: example\/new-ai/);
});

test('새 주의 원본이 없으면 멈춤', () => {
  const { d } = newWeek();
  keeps(d, path.join(d, 'none'), new RegExp(`${NEXT} 주의 이사 답을 센 것이 없음`));
});

test('원본이 저장 때보다 적으면 멈춤', () => {
  const d = clone(), w = saved.weeks.at(-1).week;
  put(d, `raw-test/questions_moving-made-up_results_week=${w}.json`, { week_start: w, responses: [] });
  keeps(d, path.join(d, 'raw-test'), /원본이 1개/);
});

test('통장 이름의 분류가 빠지면 그 이름을 말하고 멈춤', () => {
  const d = clone(), firms = json(d, 'data/moving-firms.json');
  delete firms.names['숨고'];
  put(d, 'data/moving-firms.json', firms);
  keeps(d, undefined, /분류가 없는 이름: 숨고/);
});

test('원본 없이 셈 분류만 바꾸면 멈춤', () => {
  const d = clone(), firms = json(d, 'data/moving-firms.json');
  firms.brokers.find((b) => b.name === '숨고').hosts.push('example.invalid');
  put(d, 'data/moving-firms.json', firms);
  keeps(d, undefined, /다시 셀 수 없음/);
});

// ---------- 감사 183~188번 ----------
const hex = (s) => createHash('sha256').update(s).digest('hex').slice(0, 16);
const idsOf = (weeks) => [...new Set(weeks.flatMap((w) => Object.keys(w.rankPosts)))];
// 지어낸 순위 글 하나(아정당 글 번호 123)를 단 새 주
function rankWeek() {
  const made = newWeek({ names: ['짐싸'] });
  for (const f of fs.readdirSync(made.raw)) {
    const body = JSON.parse(read(made.raw, f));
    body.responses[0].citations = [{ url: 'https://www.ajd.co.kr/made-up-123', title: '지어낸 순위' }];
    put(made.raw, f, body);
  }
  return made;
}

test('순위 글 번호는 저장소에 있는 것만으로 풀 수 없음', () => {
  const ids = new Set(idsOf(saved.weeks));
  assert.ok(ids.size);
  const found = [];
  for (let i = 0; i < 1_000_000; i++) if (ids.has(hex(`ajd.co.kr#${i}`))) found.push(i); // 감사가 푼 방법
  assert.deepEqual(found, []);

  const run1 = () => {
    const { d, raw } = rankWeek();
    fs.rmSync(path.join(d, 'data/moving.json')); // 원본이 있는 주만 셈
    const r = run(d, raw);
    assert.equal(r.status, 0, r.stderr);
    const key = read(raw, 'moving-key').trim(), text = read(d, 'data/moving.json');
    assert.match(key, /^[0-9a-f]{64}$/);
    assert.ok(!text.includes(key));
    return { id: idsOf(JSON.parse(text).weeks), key, again: () => { assert.equal(run(d, raw).status, 0); assert.equal(read(d, 'data/moving.json'), text); } };
  };
  const a = run1(), b = run1();
  assert.deepEqual(a.id, [createHmac('sha256', a.key).update('ajd.co.kr#123').digest('hex').slice(0, 16)]);
  assert.notDeepEqual(a.id, b.id); // 값이 다르면 번호도 다름
  a.again(); // 같은 값이면 다시 돌려도 같음
});

test('저장한 주와 다른 값으로 순위 글을 세게 되면 멈춤', () => {
  const { d, raw } = rankWeek(); // raw에 moving-key가 없어 새로 만들어짐. 앞 주의 원본은 없음
  keeps(d, raw, /섞은 값이 다름/);
});

test('지난 주의 새 이름도 합계 옆에 나온 주와 함께 드러남', () => {
  const d = clone(), stored = json(d, 'data/moving.json'), week = screen.weeks.at(-2);
  Object.assign(stored.weeks.at(-2).names, { 지어낸새이사: [1, 1], 미소지어낸이사: [1, 1] });
  put(d, 'data/moving.json', stored);
  const r = run(d);
  assert.equal(r.status, 0, r.stderr);
  const s = json(d, 'data/moving.json').screen;
  assert.ok(s.newNames.includes('지어낸새이사'));
  assert.ok(s.unapproved.includes('미소지어낸이사'));
  assert.ok(r.stdout.includes(`지어낸새이사(${md(week)} 주)`), r.stdout);
  assert.ok(r.stdout.includes(`미소지어낸이사(${md(week)} 주)`), r.stdout);
});

test('처음 세는 주의 원본이 통장 칸의 질문보다 적으면 멈춤', () => {
  const count = saved.weeks.at(-1).files - 1, { d, raw } = newWeek({ count });
  keeps(d, raw, new RegExp(`원본이 ${count}개인데 통장 칸의 질문은 ${count + 1}개`));
});

test('README의 검사 차례는 화면을 만든 뒤 검사', () => {
  const line = read(ROOT, 'README.md').split('\n').find((l) => l.startsWith('검사:'));
  assert.match(line, /verify\/setup\.sh.*node scripts\/build\.mjs.*\.\/verify\.sh/);
});

test('분류 파일이 없으면 어느 파일이 왜 필요한지 말함', () => {
  const d = clone();
  fs.rmSync(path.join(d, 'data/moving-firms.json'));
  keeps(d, undefined, /data\/moving-firms\.json이 없음.*회사 누리집 주소.*셀 수 없음/);
});

test('장부 내용이 같으면 다시 쓰지 않아 CRLF로 받은 복제본이 그대로임', () => {
  const d = clone(), dir = path.join(d, 'data/ledger'), files = fs.readdirSync(dir);
  for (const f of files) fs.writeFileSync(path.join(dir, f), read(dir, f).replace(/\r?\n/g, '\r\n'));
  const before = files.map((f) => read(dir, f));
  fs.writeFileSync(path.join(dir, files[0]), '{}\r\n'); // 내용이 다른 것은 다시 씀
  const r = spawnSync(process.execPath, ['scripts/calc.mjs'], { cwd: d, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(read(dir, files[0]), before[0].replace(/\r\n/g, '\n'));
  assert.deepEqual(files.slice(1).map((f) => read(dir, f)), before.slice(1));
});

test('저장한 파일에 답 글, 인용 제목, 인용 주소가 없음', () => {
  const text = JSON.stringify(saved.weeks);
  assert.doesNotMatch(text, /https?:|response_text|"title"|순위/);
  assert.ok(Object.values(saved.weeks).every((w) => Object.keys(w.names).every((n) => n.length < 60)));
});
