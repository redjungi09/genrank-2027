// 수집기를 돌릴 때 앞에 끼우는 가짜 시계와 가짜 서버. 진짜 네트워크로 나가지 않는다.
// node --import 이파일 수집기.mjs   환경 변수: VERIFY_NOW(시작 시각), VERIFY_LOG(기록 파일), VERIFY_MODE(ok|empty|down),
// VERIFY_FORMAT(server.mjs의 답 모양), VERIFY_RUNS(주와 상태), VERIFY_WORLD(브랜드와 질문을 적은 파일), VERIFY_LIMIT({calls:[몇 번째]|'all', retry:초}. 그 호출을 429로 거절)
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import tp from 'node:timers/promises';
import { syncBuiltinESMExports } from 'node:module';
import { SERVERS } from './server.mjs';

const { VERIFY_NOW, VERIFY_LOG, VERIFY_MODE = 'ok' } = process.env;
if (VERIFY_NOW && VERIFY_LOG) {
  let now = Date.parse(VERIFY_NOW), seq = 0, pumping = false;
  const RealDate = Date, tick = setImmediate, queue = [];
  globalThis.Date = class extends RealDate { constructor(...a) { a.length ? super(...a) : super(now); } static now() { return now; } };
  const pump = (idle = 0) => {
    // 할 일이 다 끝난 뒤에만 다음 예약 시각으로 시계를 넘긴다.
    if (idle < 5) return tick(() => pump(idle + 1));
    const j = queue.sort((a, b) => a.at - b.at || a.id - b.id).shift();
    if (!j) { pumping = false; return; }
    now = Math.max(now, j.at); j.fn(...j.args);
    if (j.every) queue.push({ ...j, at: now + j.every });
    pump();
  };
  const later = (fn, ms = 0, ...args) => { const id = ++seq; queue.push({ id, at: now + Math.max(0, +ms || 0), fn, args }); if (!pumping) { pumping = true; pump(); } return { id, ref() { return this; }, unref() { return this; }, hasRef: () => true, [Symbol.toPrimitive]: () => id }; };
  const clear = (t) => { const k = queue.findIndex((j) => j.id === (t?.id ?? t)); if (k >= 0) queue.splice(k, 1); };
  globalThis.setTimeout = later; globalThis.clearTimeout = clear; globalThis.clearInterval = clear;
  globalThis.setInterval = (fn, ms, ...args) => { const t = later(fn, ms, ...args); queue.find((j) => j.id === t.id).every = Math.max(1, +ms || 1); return t; };
  tp.setTimeout = (ms, v) => new Promise((r) => later(r, ms, v));
  syncBuiltinESMExports();
  const limit = process.env.VERIFY_LIMIT ? JSON.parse(process.env.VERIFY_LIMIT) : null, runs = JSON.parse(process.env.VERIFY_RUNS || '[]'), serve = SERVERS[process.env.VERIFY_FORMAT], W = process.env.VERIFY_WORLD ? JSON.parse(fs.readFileSync(process.env.VERIFY_WORLD, 'utf8')) : {}; let n = 0;
  const log = (url, more) => fs.appendFileSync(VERIFY_LOG, JSON.stringify({ t: now, n, url: String(url), ...more }) + '\n');
  globalThis.fetch = async (u, o) => {
    n++; const k = n, url = String(u?.url ?? u); log(url);
    if (limit) {
      if (k > 400) process.exit(9); // 멈추지 않는 수집기를 여기서 끊는다
      // 답이 0.2초 뒤에 온다. 함께 보낸 호출과 429를 보고 다시 한 호출을 가를 수 있다.
      await new Promise((r) => later(r, 200));
      if (limit.calls === 'all' || limit.calls.includes(k)) { log(url, { n: k, refused: true }); return new Response('{"example":true,"error":"too many requests"}', { status: 429, headers: { 'content-type': 'application/json', 'retry-after': String(limit.retry) } }); }
    }
    if (VERIFY_MODE === 'down') throw new TypeError('fetch failed (검사용 끊김)');
    const send = (body, status = 200) => new Response(body, { status, headers: { 'content-type': 'application/json', 'x-ratelimit-limit': '30', 'x-quota-limit': '1000', 'x-quota-remaining': String(1000 - k), 'x-quota-month-limit': '10000', 'x-quota-month-remaining': String(10000 - k) } });
    if (VERIFY_MODE === 'empty') return send('');
    if (!serve) return send('{"example":true,"items":[]}');
    if (new Headers(o?.headers ?? u?.headers).get('authorization') !== `Bearer ${process.env.GENRANK_API_KEY}`) return send('{"example":true,"error":{"message":"예시 오류: 키가 없음"}}', 401);
    const { $status, ...made } = serve(url, runs, W); return send(JSON.stringify(made), $status);
  };
  // fetch 말고 다른 길로 나가면 기록하고 막는다.
  for (const m of [http, https]) m.request = m.get = (u) => { n++; log(typeof u === 'string' ? u : u?.href ?? `https://${u?.host ?? u?.hostname}${u?.path ?? ''}`); throw new Error('검사 중에는 fetch만 쓸 수 있습니다'); };
  syncBuiltinESMExports();
}
