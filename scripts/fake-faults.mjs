// 시험 전용. verify/lib/clock.mjs 뒤에 끼워 가짜 서버에 장애를 더한다. 진짜 네트워크로 나가지 않는다.
// TEST_FAULT: 500 | 500once | timeout | blank | after<N>(N번 뒤부터 500) | nine | raw(받아 둔 진짜 원본 재생, TEST_RAW_DIR)
import fs from 'node:fs';
import path from 'node:path';

const fault = process.env.TEST_FAULT;
if (fault) {
  const fake = globalThis.fetch; // clock.mjs의 가짜 서버
  let n = 0;
  const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  globalThis.fetch = async (u, o) => {
    n++;
    if (fault === 'raw') {
      // 저장소의 원본을 그대로 답한다. 받아 둔 질문별 답은 수집기가 파일에서 읽으므로 여기 오면 안 된다.
      fs.appendFileSync(process.env.VERIFY_LOG, JSON.stringify({ t: Date.now(), n, url: String(u) }) + '\n');
      const p = new URL(u).pathname.split('/').slice(3).join('/');
      const name = p === 'runs' ? 'runs_weeks=6.json' : /^categories\/[^/]+\/questions$/.test(p) ? `${p.replaceAll('/', '_')}.json` : null;
      return name ? json(JSON.parse(fs.readFileSync(path.join(process.env.TEST_RAW_DIR, name), 'utf8'))) : json({ error: 'no' }, 404);
    }
    const res = await fake(u, o); // 호출 기록은 여기서 남는다
    if (fault === '500' || (fault === '500once' && n === 1) || n > Number(/^after(\d+)$/.exec(fault)?.[1] ?? Infinity)) return json({ error: 'boom' }, 500);
    if (fault === 'timeout' && o?.signal) throw new DOMException('timed out', 'TimeoutError');
    if (fault === 'blank' && String(u).includes('/results')) {
      const body = await res.json();
      for (const r of body.responses) r.response_text = '';
      return json(body);
    }
    if (fault === 'nine' && /\/categories\/[^/]+\/questions/.test(String(u))) {
      const body = await res.json();
      body.questions.push({ id: 'ninth', slug: 'example-ninth', text: '예시 아홉 번째 질문', status: 'active', region_id: null });
      return json(body);
    }
    return res;
  };
}
