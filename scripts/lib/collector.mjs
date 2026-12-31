// 수집: /runs -> completed인 새 주만 -> 카테고리마다 질문 목록 -> 질문별 답 -> data/cells.
// 한 주는 5개 카테고리를 모두 받은 뒤 한 번에 저장한다. 실패하면 그 주는 적지 않고 던진다(지난주가 남는다).
import fs from 'node:fs';
import path from 'node:path';
import { isSunday, kstIso, makeClient } from './api.mjs';

const AI_OF = [
  ['chatgpt', /^openai\//], ['naver-briefing', /^serpapi\/naver-ai-overview$/], ['claude', /^anthropic\//],
  ['gemini', /^google\/gemini/], ['google-overview', /^serpapi\/google-ai-overview$/], ['naver-tab', /^serpapi\/naver-ai-mode$/],
];
export const aiOf = (modelId) => AI_OF.find(([, re]) => re.test(modelId))?.[0];
const MAX_QUESTIONS = 8; // 기획안: 한 AI의 질문은 한 주에 8개까지

const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const tryJson = (f) => { try { return readJson(f); } catch { return null; } };
function writeWhole(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(`${file}.tmp`, text);
  fs.renameSync(`${file}.tmp`, file);
}
// g1-fetch.mjs와 같은 이름 규칙. 받아 둔 질문별 답은 다시 부르지 않는다.
const rawName = (p) => p.replace(/^\//, '').replace(/[?&]language=ko/, '').replace(/[^A-Za-z0-9가-힣._=-]+/g, '_') + '.json';

const isResult = (j, q, week) => j?.meta?.api_version === 'v2' && j.question?.id === q.id && j.week_start === week && Array.isArray(j.responses) && Array.isArray(j.models) && typeof j.methodology_version === 'string';

// /runs의 답을 runs/1 파일에 덮어쓴다. 전에 적은 주는 남긴다. firstWeek보다 앞선 주는 쓰지 않는다.
function saveRuns(file, answer, firstWeek) {
  if (!Array.isArray(answer.json.runs) || !answer.json.runs.length) throw new Error('/runs 답에 주가 없음');
  const fresh = new Map();
  for (const r of answer.json.runs) {
    if (r.week_start < firstWeek || (r.scope && r.scope !== 'national')) continue;
    if (fresh.get(r.week_start) !== 'completed') fresh.set(r.week_start, r.status);
  }
  const all = new Map((tryJson(file)?.runs ?? []).map((r) => [r.week, r.status]));
  for (const [week, status] of fresh) {
    if (answer.stale && all.get(week) === 'completed') continue; // 옛 캐시 답으로는 끝난 주를 되돌리지 않는다
    all.set(week, status);
  }
  const runs = [...all].sort(([a], [b]) => (a < b ? -1 : 1)).map(([week, status]) => ({ week, status }));
  writeWhole(file, JSON.stringify({ schema: 'runs/1', checkedAt: kstIso(), runs }, null, 1) + '\n');
  return runs;
}

function pickQuestions(list, key, books, log) {
  const active = list.questions.filter((q) => q.status === 'active' && !q.region_id);
  if (!active.length) throw new Error(`${key}: 쓸 질문이 없음`);
  if (active.length <= MAX_QUESTIONS) return active;
  const before = new Set(books.flatMap((b) => Object.values(b.weeks.at(-1).cells).flatMap((c) => Object.keys(c))));
  const kept = active.filter((q) => before.has(q.id));
  if (kept.length !== MAX_QUESTIONS) throw new Error(`${key}: 전국 질문이 ${active.length}개이고 지난주 질문 가운데 ${kept.length}개만 남음. 셀 8개를 사람이 정해야 함`);
  log(`주의: ${key}의 전국 질문이 ${active.length}개. 지난주의 8개만 셈`);
  return kept;
}

// 한 카테고리, 한 주의 칸. 답이 하나도 없으면 던진다.
function cellsOf(book, questions, results, week) {
  const brand = book.bankbook.entityId;
  const panel = new Set(results.flatMap((r) => r.models.map((m) => aiOf(m.model_id))));
  const cells = {};
  for (const { id: ai } of book.ais) {
    const answered = results.some((r) => r.responses.some((x) => aiOf(x.model_id) === ai));
    if (!answered && !panel.has(ai)) continue; // 그 주에 없던 AI
    cells[ai] = {};
    questions.forEach((q, i) => {
      const r = results[i];
      if (!r.responses.length && q.first_measured_week > week) return; // 그 주에 없던 질문
      const ok = r.responses.filter((x) => aiOf(x.model_id) === ai && x.status !== 'failed' && x.response_text?.trim());
      cells[ai][q.id] = ok.length ? +ok.some((x) => x.entities.some((e) => e.id === brand)) : null;
    });
  }
  return cells;
}

export async function collect({ root, key, rawDir, log = console.error }) {
  if (isSunday()) { log('일요일(KST)에는 부르지 않음'); return { added: [] }; }
  if (!key) throw new Error('환경 변수 GENRANK_API_KEY가 없음');
  const cellDir = path.join(root, 'data', 'cells');
  const files = fs.readdirSync(cellDir).filter((f) => f.endsWith('.json')).sort().map((f) => path.join(cellDir, f));
  const books = files.map(readJson);
  if (!books.length) throw new Error('data/cells에 통장이 없음');
  const keys = [...new Set(books.map((b) => b.bankbook.categoryId))].sort();
  const firstWeek = books.map((b) => b.weeks[0].week).sort()[0];
  const client = makeClient({ key, rawDir, log });
  const save = (name, json) => writeWhole(path.join(rawDir, name), JSON.stringify(json));

  const answer = await client.get('/runs?language=ko&weeks=6');
  save('runs_latest.json', answer.json);
  const runs = saveRuns(path.join(root, 'data', 'runs.json'), answer, firstWeek);
  const wanted = runs.filter((r) => r.status === 'completed' && books.some((b) => !b.weeks.some((w) => w.week === r.week))).map((r) => r.week);

  const lists = new Map(), added = [];
  for (const week of wanted) {
    const got = new Map(), fetched = [];
    for (const cat of keys) {
      if (!lists.has(cat)) {
        const { json, stale } = await client.get(`/categories/${cat}/questions?language=ko`);
        if (stale || !Array.isArray(json.questions)) throw new Error(`${cat}: 질문 목록이 옛 답이거나 모양이 다름`);
        save(`categories_${cat}_questions_week=${week}.json`, json);
        lists.set(cat, json);
      }
      const questions = pickQuestions(lists.get(cat), cat, books.filter((b) => b.bankbook.categoryId === cat), log);
      const results = [];
      for (const q of questions) {
        const p = `/questions/${q.slug}/results?language=ko&week=${week}`, file = path.join(rawDir, rawName(p));
        let json = tryJson(file);
        if (!isResult(json, q, week)) {
          const res = await client.get(p);
          json = res.json;
          if (res.stale || !isResult(json, q, week)) throw new Error(`${q.slug} ${week}: 옛 답이거나 모양이 다름. 저장하지 않음`);
          save(rawName(p), json);
          fetched.push(file);
        }
        results.push(json);
      }
      const methods = new Set(results.map((r) => r.methodology_version));
      if (methods.size !== 1) throw new Error(`${cat} ${week}: 측정 방식이 섞여 옴 ${[...methods].join(', ')}`);
      got.set(cat, { questions, results, method: [...methods][0] });
    }

    const next = books.map((book) => {
      const { questions, results, method } = got.get(book.bankbook.categoryId);
      const cells = cellsOf(book, questions, results, week);
      if (!Object.values(cells).some((c) => Object.values(c).some((v) => v !== null))) {
        // 통째로 빈 주는 받아 둔 답을 치워 다음에 다시 받는다. .json이 아니어서 검사와 계산이 읽지 않는다.
        for (const f of fetched) if (fs.existsSync(f)) fs.renameSync(f, `${f}.rejected`);
        throw new Error(`${book.bankbook.category} ${week}: 측정된 칸이 하나도 없음. 저장하지 않음`);
      }
      const known = new Set(book.questions.map((q) => q.id));
      const newQuestions = questions.filter((q) => !known.has(q.id)).map((q) => ({ id: q.id, text: q.text, slug: q.slug, url: book.source.url }));
      const weeks = [...book.weeks.filter((w) => w.week !== week), { week, method, cells }].sort((a, b) => (a.week < b.week ? -1 : 1));
      return { ...book, questions: [...book.questions, ...newQuestions], weeks };
    });
    // 모두 임시 파일로 적은 뒤에 이름을 바꾼다. 도중에 죽어도 다음 실행이 빠진 통장을 보고 다시 적는다.
    files.forEach((f, i) => fs.writeFileSync(`${f}.tmp`, JSON.stringify(next[i]) + '\n'));
    files.forEach((f, i) => { fs.renameSync(`${f}.tmp`, f); books[i] = next[i]; });
    added.push(week);
  }
  const u = client.usage();
  log(`수집 끝: 새 주 ${added.length ? added.join(', ') : '없음'}. 오늘 ${u.today}/${u.perDay}회, 서버가 말한 남은 횟수 하루 ${u.serverDayLeft ?? '?'} 월 ${u.serverMonthLeft ?? '?'}`);
  return { added };
}
