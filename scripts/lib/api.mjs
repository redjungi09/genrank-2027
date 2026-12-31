// GenRank API 호출 한 곳. 모든 호출은 여기를 지나며 한도, 429, 일요일을 여기서 막는다.
// 기록: <원본 폴더>/calls.jsonl (g1-fetch.mjs와 같은 파일, 같은 칸). 하루·1분 횟수는 이 기록으로 센다. 키는 적지 않는다.
import fs from 'node:fs';
import path from 'node:path';

export const BASE = 'https://www.genrank.com/api/v2/';
export const LIMIT = { perMinute: 15, perDay: 300, gapMs: 4100, attempts: 4, maxWaitMs: 900_000 };

const KST = 9 * 36e5;
export const kstIso = (ms = Date.now()) => new Date(ms + KST).toISOString().slice(0, 19) + '+09:00';
export const kstDay = (ms) => kstIso(ms).slice(0, 10);
export const isSunday = (ms = Date.now()) => new Date(ms + KST).getUTCDay() === 0;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const parse = (line) => { try { return [JSON.parse(line)]; } catch { return []; } };

export class StopCalls extends Error {}

export function makeClient({ key, rawDir, log = console.error }) {
  const file = path.join(rawDir, 'calls.jsonl');
  const calls = fs.existsSync(file) ? fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).flatMap(parse) : [];
  let perMinute = LIMIT.perMinute, perDay = LIMIT.perDay, serverDayLeft = null, serverMonthLeft = null, serverDay = null;

  const record = (entry) => {
    calls.push(entry);
    fs.mkdirSync(rawDir, { recursive: true });
    fs.appendFileSync(file, JSON.stringify(entry) + '\n');
  };

  // 부를 수 있을 때까지 기다린다. 기다려도 안 되면 멈춘다.
  async function slot() {
    for (;;) {
      const now = Date.now();
      if (isSunday(now)) throw new StopCalls('일요일(KST)에는 부르지 않음');
      if (serverDay === kstDay(now) && serverDayLeft <= 0) throw new StopCalls('서버가 알려 준 하루 남은 횟수가 0');
      if (serverMonthLeft !== null && serverMonthLeft <= 0) throw new StopCalls('서버가 알려 준 이번 달 남은 횟수가 0');
      if (calls.filter((c) => kstDay(c.at) === kstDay(now)).length >= perDay) throw new StopCalls(`하루 ${perDay}회를 다 씀`);
      const last = calls.at(-1), recent = calls.filter((c) => c.at > now - 60_000);
      let wait = 0;
      if (last) wait = Math.max(wait, last.at + LIMIT.gapMs - now);
      if (recent.length >= perMinute) wait = Math.max(wait, recent[recent.length - perMinute].at + 60_100 - now);
      const retryAt = Math.max(0, ...calls.slice(-LIMIT.attempts).map((c) => c.retryAt ?? 0));
      if (retryAt - now > LIMIT.maxWaitMs) throw new StopCalls(`429 뒤 대기 중. ${kstIso(retryAt)} 뒤에 다시 돌림`);
      wait = Math.max(wait, retryAt - now);
      if (wait <= 0) return;
      await sleep(wait);
    }
  }

  function headers(res, now) {
    const h = (n) => res.headers.get(n) ?? undefined;
    const seen = { perMinute: h('x-ratelimit-limit'), dayLimit: h('x-quota-limit'), dayLeft: h('x-quota-remaining'), monthLimit: h('x-quota-month-limit'), monthLeft: h('x-quota-month-remaining'), stale: res.headers.has('x-genrank-stale') || undefined };
    // 서버 한도가 더 작으면 그쪽을 따른다. 크면 우리 상한을 지킨다.
    if (+seen.perMinute > 0) perMinute = Math.min(perMinute, +seen.perMinute);
    if (+seen.dayLimit > 0) perDay = Math.min(perDay, +seen.dayLimit);
    if (seen.dayLeft !== undefined) { serverDayLeft = +seen.dayLeft; serverDay = kstDay(now); }
    if (seen.monthLeft !== undefined) serverMonthLeft = +seen.monthLeft;
    return seen;
  }

  const retryAfterMs = (res) => {
    const v = res.headers.get('retry-after');
    if (!v) return 60_000;
    const ms = /^\d+$/.test(v) ? +v * 1000 : Date.parse(v) - Date.now();
    return ms > 0 ? ms : 60_000;
  };

  // p: "/runs?..." 꼴. 성공하면 { json, stale }. 실패하면 던진다.
  async function get(p) {
    let broken = 0, refused = 0;
    for (;;) {
      await slot();
      const at = Date.now();
      let res, text;
      try {
        res = await fetch(BASE + p.slice(1), { headers: { authorization: `Bearer ${key}` }, redirect: 'error', signal: AbortSignal.timeout(30_000) });
        text = await res.text();
      } catch (e) {
        record({ at, path: p, status: 0, error: e.name });
        if (++broken > 2) throw new Error(`연결 실패(${e.name}: ${e.message}) ${p}`);
        log(`연결 실패(${e.name}), 다시 시도 ${broken}/2`);
        await sleep(broken * 5000);
        continue;
      }
      const seen = headers(res, at);
      if (res.status === 429 || (res.status === 503 && res.headers.has('retry-after'))) {
        const wait = retryAfterMs(res);
        record({ at, path: p, status: res.status, ...seen, retryAt: Date.now() + wait + 500 });
        if (++refused >= LIMIT.attempts) throw new StopCalls(`${res.status}를 ${refused}번 연속 받음. 멈춤 ${p}`);
        if (wait > LIMIT.maxWaitMs) throw new StopCalls(`${res.status}, ${Math.round(wait / 1000)}초 뒤에야 가능. 멈춤 ${p}`);
        log(`${res.status}: ${Math.round(wait / 1000)}초 기다린 뒤 같은 주소를 다시 부름`);
        continue; // slot()이 retryAt까지 기다린다
      }
      record({ at, path: p, status: res.status, ...seen });
      if (res.status >= 500) {
        if (++broken > 2) throw new Error(`서버 오류 ${res.status} ${p}`);
        await sleep(broken * 5000);
        continue;
      }
      if (res.status === 401 || res.status === 403) throw new StopCalls(`키가 거부됨(${res.status}). 환경 변수 GENRANK_API_KEY를 확인`);
      if (res.status !== 200) throw new Error(`응답 ${res.status} ${p}`);
      let json;
      try { json = JSON.parse(text); } catch { throw new Error(`JSON이 아닌 답(${text.length}글자) ${p}`); }
      if (json?.meta?.api_version !== 'v2') throw new Error(`모르는 답 모양 ${p}`);
      return { json, stale: seen.stale === true };
    }
  }

  return {
    get,
    usage: () => ({ today: calls.filter((c) => kstDay(c.at) === kstDay(Date.now())).length, perDay, serverDayLeft, serverMonthLeft }),
  };
}
