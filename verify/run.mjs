// 검사 실행기. 종료 코드: 0 모두 통과, 1 떨어진 검사 있음, 2 아직 없는 결과물 있음, 3 도구 문제.
import fs from 'node:fs';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CHECKS, NEEDS, ONLY_TITLES, Missing, ToolProblem, makeContext, run } from './lib/checks.mjs';
import { omitted } from './lib/only.mjs';
import { HUMAN } from './lib/design.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url)), args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(k); return i < 0 ? null : args[i + 1]; };

const ROOT = path.join(HERE, '..');
function build(root) {
  const cfg = JSON.parse(fs.readFileSync(path.join(root, 'verify.config.json'), 'utf8'));
  if (fs.existsSync(path.join(root, cfg.dist)) || !fs.existsSync(path.join(root, 'scripts/build.mjs'))) return;
  const r = spawnSync(process.execPath, ['scripts/build.mjs'], { cwd: root, encoding: 'utf8' });
  console.log(r.status === 0 ? `만든 화면(${cfg.dist}/)이 없어 node scripts/build.mjs로 만듦\n` : `화면을 만들지 못함: ${(r.stderr || r.stdout).trim().slice(0, 400)}\n`);
}
async function verify(root, only, full) {
  // 막 복제한 폴더에는 만든 화면이 없다. 없을 때만 저장소의 스크립트로 만든다. 있는 화면은 덮어쓰지 않고, 옛것이면 V69가 떨어진다
  if (root === ROOT) build(root);
  const c = makeContext(path.resolve(root)), n = { 통과: 0, 떨어짐: 0, '아직 없음': 0, '도구 문제': 0, 뺌: 0 };
  const list = CHECKS.filter(([id]) => !only || only.includes(id));
  if (!list.length || (only && only.some((x) => !CHECKS.some(([id]) => id === x)))) { console.error('그런 검사 번호가 없음'); return 3; }
  // 이사 전용 저장소에서 볼 것이 없는 검사만 빠진다. 통과로 세지 않고 까닭을 적는다. 빼기는 V75가 지킨다
  const out = await omitted(c);
  for (const [id, name, f] of list) {
    const title = (c.only && ONLY_TITLES[id]) || name;
    if (out.has(id)) { n.뺌++; console.log(`뺌      ${id.padEnd(3)} ${name}\n         ${out.get(id).why}`); continue; }
    let s, d = []; c.note = '';
    try { d = await f(c); s = d.length ? '떨어짐' : '통과'; }
    catch (e) { s = e instanceof Missing ? '아직 없음' : e instanceof ToolProblem ? '도구 문제' : '떨어짐'; d = [e instanceof Missing || e instanceof ToolProblem ? e.message : `검사 중 오류: ${String(e.stack).slice(0, 1200)}`]; }
    if (s === '아직 없음') d.push(`필요한 것: ${NEEDS[id]}`);
    n[s]++;
    console.log(`${s.padEnd(6)} ${id.padEnd(3)} ${title}${s === '통과' && c.note ? ` (${c.note})` : ''}`);
    const show = full ? d : d.slice(0, 5); for (const m of show) console.log(`         ${m}`); if (d.length > show.length) console.log(`         … 모두 ${d.length}건. 다 보려면 --full`);
  }
  // 사람이 볼 것은 7단계 검사를 돌린 때만 적는다. 통과로 세지 않고, 종료 코드도 바꾸지 않는다.
  const human = [...(!only || only.includes('V35') ? HUMAN : []), ...c.human]; for (const m of human) console.log(`사람 확인 필요, 미확인  ${m}`);
  const code = n.떨어짐 ? 1 : n['도구 문제'] ? 3 : n['아직 없음'] || !n.통과 ? 2 : 0;
  console.log(`\n통과 ${n.통과}, 떨어짐 ${n.떨어짐}, 아직 없음 ${n['아직 없음']}, 도구 문제 ${n['도구 문제']}. 종료 코드 ${code}`);
  if (n.뺌) console.log(`뺀 검사 ${n.뺌}. 이 저장소에 볼 것이 없는 검사이고 통과가 아님. 까닭은 위와 verify/README.md에 있음`);
  if (human.length) console.log(`사람 확인 필요 ${human.length}, 모두 미확인. 종료 코드가 0이어도 이 ${human.length}가지는 통과가 아님`);
  if (n['아직 없음']) console.log('형식과 놓을 자리는 verify/README.md에 있음. 아직 없음은 통과가 아님');
  return code;
}

// 검사의 검사: 맞는 예시는 0, 틀린 예시는 그 검사에서 노린 까닭(why)으로 1이어야 한다. 예시마다 새 프로세스로 돌려 진짜 종료 코드를 본다.
async function examples(only) {
  const E = await import('./lib/example.mjs'), O = await import('./lib/only-examples.mjs'), mark = (l) => l.map((x) => ({ ...x, moving: true })), pick = (l) => l.filter((x) => !only || only.includes(x.check));
  const { SKIPPED } = E, BAD = [...E.BAD, ...mark(O.ONLY_BAD)], GOOD = [...E.GOOD, ...mark(O.ONLY_GOOD)], LACK = [...E.LACK, ...mark(O.ONLY_LACK)];
  // 이사 전용 저장소의 예시는 이 저장소의 공개 파일을 옮긴 폴더(moving)를 한 번 만들어 두고 베낀다
  const build = async (d, x) => (x?.moving ? O.plant(path.join(T, 'moving'), d, x) : E.build(d, x));
  const T = fs.mkdtempSync(path.join(os.tmpdir(), 'genrank-verify-ex-')), self = fileURLToPath(import.meta.url); let wrong = 0;
  const one = async (dir, ids, env) => run(process.execPath, [self, '--full', '--target', dir, ...(ids ? ['--only', ids] : [])], { timeout: 320000, env: { ...process.env, ...env } });
  try {
    const good = path.join(T, 'good'); fs.mkdirSync(good); await build(good); if ([...pick(BAD), ...pick(GOOD), ...pick(LACK)].some((x) => x.moving)) { fs.mkdirSync(path.join(T, 'moving')); O.base(path.join(T, 'moving')); }
    const ids = CHECKS.map(([id]) => id).filter((x) => !only || only.includes(x)), slow = ['V13', 'V14', 'V15', 'V16', 'V17', 'V18', 'V27', 'V28', 'V29', 'V31', 'V32', 'V35', 'V36', 'V37', 'V38', 'V39', 'V40', 'V42', 'V44', 'V47', 'V49', 'V50', 'V51', 'V52', 'V53', 'V55', 'V56', 'FZ'];
    // 맞는 예시는 느린 검사와 빠른 검사를 나눠 함께 돌린다. 맞는 예시와 틀린 예시의 일을 한 줄에 세워 네 개씩 처리한다.
    const jobs = [ids.filter((x) => !slow.includes(x)), ...ids.filter((x) => slow.includes(x)).map((x) => [x])].filter((g) => g.length).map((g) => async () => { const r = await one(good, g.join(',')); return [r.code === 0, `맞는 예시 ${g.length > 3 ? `${g.length}가지` : g.join(',')} → 종료 코드 ${r.code}`, r.stdout]; });
    GOOD.filter((g) => !only || only.includes(g.check)).forEach((g, k) => jobs.push(async () => { const d = path.join(T, `good${k}`); fs.mkdirSync(d); await build(d, g); const r = await one(d, g.check, g.env), said = !g.says || g.says.test(r.stdout); return [r.code === 0 && said, `맞는 예시 ${g.check} ${g.name} → 종료 코드 ${r.code}${said ? '' : '. 나와야 할 글이 없음'}`, r.stdout]; }));
    LACK.filter((l) => !only || only.includes(l.check)).forEach((l, k) => jobs.push(async () => { const d = path.join(T, `lack${k}`); fs.mkdirSync(d); await build(d, l); const r = await one(d, l.check), hit = r.stdout.includes(l.why); return [r.code === 2 && hit, `아직 없는 예시 ${l.check} ${l.name} → 종료 코드 ${r.code}${hit ? '' : `. 노린 글 "${l.why}"이(가) 안 나옴`}`, r.stdout]; }));
    BAD.filter((b) => !only || only.includes(b.check)).forEach((b, k) => jobs.push(async () => {
      const d = path.join(T, `bad${k}`); fs.mkdirSync(d); await build(d, b); const r = await one(d, b.check), why = r.stdout.split('\n').find((l) => /^\s/.test(l) && l.includes(b.why)); // 검사 제목에 같은 말이 있어도 까닭으로 치지 않는다
      return [r.code === 1 && !!why && !/검사 중 오류/.test(r.stdout), `틀린 예시 ${b.check} ${b.name} → 종료 코드 ${r.code}. ${why ? why.trim().slice(0, 150) : `노린 까닭 "${b.why}"이(가) 안 나옴`}`, r.stdout];
    }));
    const out = Array(jobs.length), t0 = Date.now(); let next = 0;
    await Promise.all(Array.from({ length: Math.min(4, os.availableParallelism()) }, async () => { while (next < jobs.length) { const k = next++; out[k] = await jobs[k](); } }));
    for (const [ok, line, full] of out) { console.log(`${ok ? '맞음' : '틀림'}  ${line}`); if (!ok) { wrong++; console.log(full.slice(0, 1500)); } }
    const lone = ids.filter((id) => !BAD.some((b) => b.check === id)); if (lone.length) { wrong++; console.log(`틀림  틀린 예시가 없는 검사: ${lone}`); }
    for (const m of SKIPPED) if (!only || only.some((x) => m.split('의')[0].includes(x))) console.log(`건너뜀  ${m}`);
    console.log(`\n예시 ${out.length}가지 가운데 틀림 ${wrong}. ${Math.round((Date.now() - t0) / 1000)}초. 이 실행은 예시만 본다. 진짜 결과물의 통과가 아니다. 종료 코드 ${wrong ? 1 : 0}`);
  } finally { fs.rmSync(T, { recursive: true, force: true, maxRetries: 5 }); }
  return wrong ? 1 : 0;
}

async function rules() {
  const names = ['cases', 'edges', 'readme', 'firstline', 'table', 'shapes1', 'shapes2', 'equation'];
  const parts = await Promise.all(names.map((p) => run(process.execPath, [path.join(HERE, 'lib', 'oracle-test.mjs'), p], { timeout: 110000 })));
  parts.forEach((r) => console.log(r.stdout.trim())); const bad = names.filter((_, i) => parts[i].code);
  console.log(bad.length ? `틀린 묶음: ${bad.join(', ')}. 위의 "틀림" 줄을 볼 것. 종료 코드 1` : `${parts.some((r) => /^뺌 /m.test(r.stdout)) ? '이 저장소에 없는 기획안과 견주는 부분은 뺌. 통과가 아님. ' : ''}종료 코드 0`); return bad.length ? 1 : 0;
}
// 맞는 예시 한 벌을 빈 폴더에 적는다. 제작 봇이 파일 모양을 보고 ./verify.sh --target 폴더로 돌려 볼 수 있다.
async function save(dir) {
  if (!dir || dir.startsWith('--') || (fs.existsSync(dir) && fs.readdirSync(dir).length)) { console.error('새 폴더나 빈 폴더를 적어야 함'); return 3; }
  await (await import('./lib/example.mjs')).build(path.resolve(dir), null); console.log(`맞는 예시를 ${path.resolve(dir)}에 적음. 모두 예시 데이터임`); return 0;
}
const only = opt('--only')?.split(',') ?? null;
process.exitCode = args.includes('--list') ? (CHECKS.forEach(([a, b]) => console.log(a, b)), 0) : args.includes('--rules') ? await rules() : args.includes('--examples') ? await examples(only) : args.includes('--save-example') ? await save(opt('--save-example')) : await verify(opt('--target') ?? ROOT, only, args.includes('--full'));
