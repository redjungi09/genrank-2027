// 가짜 서버의 답. verify.config.json의 apiFormat으로 고른다. 모양만 진짜와 같고 글, 브랜드 추천, 숫자는 모두 지어낸 "예시 데이터"다.
// genrank-v2: GenRank API v2의 모양. 2026-12-23에 받은 응답의 칸 이름을 보고 만들었다. 진짜 응답은 넣지 않는다.
// 칸 파일의 브랜드와 질문을 받아(world) 저장된 주는 저장된 값으로, 새 주는 지어낸 값(truth)으로 답한다. V31, V32는 수집기가 적은 칸을 truth와 견준다.
const NAMES = {
  chatgpt: ['openai/gpt-6-luna', 'GPT-6 Luna'], 'naver-briefing': ['serpapi/naver-ai-overview', 'Naver AI Briefing'], claude: ['anthropic/claude-haiku-5.5', 'Claude Haiku 5.5'],
  gemini: ['google/gemini-3.5-flash-lite', 'Gemini 3.5 Flash-Lite'], 'google-overview': ['serpapi/google-ai-overview', 'Google AI Overviews'], 'naver-tab': ['serpapi/naver-ai-mode', 'Naver AI Tab'],
};
export const KNOWN_AI = Object.keys(NAMES);
export const modelOf = (ai) => NAMES[ai]?.[0] ?? `example/${ai}`; // 예시에만 있는 AI
// 모델 버전은 바뀔 수 있어 앞부분으로 알아본다. 모르는 화면이면 null
export const aiOf = (id) => id.startsWith('openai/') ? 'chatgpt' : id.startsWith('anthropic/') ? 'claude' : id.startsWith('google/gemini') ? 'gemini' : id.startsWith('example/') ? id.slice(8) : KNOWN_AI.find((a) => NAMES[a][0] === id) ?? null;

export function world(cells) {
  const W = {};
  for (const x of cells) {
    const b = x.bankbook, last = x.weeks.at(-1), asked = new Set(Object.values(last.cells).flatMap((q) => Object.keys(q)));
    const k = (W[b.categoryId] ??= { name: b.category, ais: Object.keys(last.cells), brands: [], questions: [], method: {}, saved: {} });
    k.brands.push({ id: b.entityId, slug: b.slug, name: b.brand });
    for (const q of x.questions) if (!k.questions.some((y) => y.id === q.id)) k.questions.push({ id: q.id, slug: q.slug, text: q.text, status: asked.has(q.id) ? 'active' : 'retired' });
    for (const w of x.weeks) { k.method[w.week] = w.method; for (const [a, l] of Object.entries(w.cells)) for (const [q, v] of Object.entries(l)) k.saved[`${b.entityId}|${q}|${a}|${w.week}`] = v; }
  }
  return W;
}
export const activeOf = (k) => k.questions.filter((q) => q.status === 'active');
// 새 주는 측정 방식의 뒷자리를 하나 올린다. 옛 값을 베껴 적는 수집기를 잡는다.
export const methodOf = (k, week) => k.method[week] ?? Object.entries(k.method).sort().at(-1)[1].replace(/\d+$/, (d) => +d + 1);
const hash = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.codePointAt(0), 16777619); return (h ^ (h >>> 13)) >>> 0; };
// 새 주에는 카테고리마다 본문이 빈 답(empty), 실패한 답(failed), 브랜드가 하나도 없는 답을 하나씩 둔다.
const oddOf = (k, q, ai) => { const i = activeOf(k).findIndex((y) => y.id === q), j = k.ais.indexOf(ai); return i === j ? ['empty', 'failed', 'nobody'][i] : undefined; };
// 정답: 1, 0, null(측정 없음). 그 주에 없던 AI나 질문이면 undefined
export function truth(k, brand, q, ai, week) {
  if (week in k.method) return k.saved[`${brand}|${q}|${ai}|${week}`];
  const odd = oddOf(k, q, ai); return odd === 'nobody' ? 0 : odd ? null : +(hash(`${brand}|${q}|${ai}|${week}`) % 5 < 2);
}

const at = (week, h) => new Date(Date.parse(week) + h * 36e5).toISOString(); // 측정은 일요일 0시(한국) 무렵에 시작해 새벽에 끝난다
function results(k, key, q, week, status, meta) {
  const responses = [];
  k.ais.forEach((ai, n) => {
    if (status !== 'completed' && n % 2) return; // 끝나지 않은 주는 답이 덜 모여 있다
    const v = k.brands.map((b) => [b, truth(k, b.id, q.id, ai, week)]).filter(([, x]) => x !== undefined); if (!v.length) return;
    const none = v.every(([, x]) => x === null), odd = week in k.method ? undefined : oddOf(k, q.id, ai), yes = v.filter(([, x]) => x === 1).map(([b]) => b), no = v.find(([, x]) => x === 0)?.[0];
    // 함정: 추천이 아닌데 글에 이름이 나오는 브랜드, 이름은 같고 id가 다른 브랜드
    const entities = none || odd === 'nobody' ? [] : [{ id: 'example-other', slug: 'example-other', name: '예시 다른 브랜드' }, ...yes, ...(no ? [{ id: `${no.id}-twin`, slug: `${no.slug}-twin`, name: no.name }] : [])].map((e, i) => ({ id: e.id, slug: e.slug, name: e.name, rank: i + 1, role: 'answer' }));
    responses.push({
      model_id: modelOf(ai), measured_at: at(week, -8), week_start: week, route: 'direct', search_location: null,
      response_text: odd === 'failed' ? null : none ? '' : `예시 답변 원문입니다. ${q.slug} ${week} ${ai}에게 물은 것으로 꾸민 긴 글이고 저장소나 배포물에 들어가면 안 되는 문장입니다. 모두 지어낸 글입니다.${no ? ` ${no.name}은(는) 이름만 나오고 추천 목록에는 없습니다.` : ''}`,
      entities, citations: none ? [] : [{ url: 'https://example.invalid/a', domain: 'example.invalid', title: '예시 글', type: 'web' }], status: odd === 'nobody' || !none ? 'ok' : odd ?? 'empty',
    });
  });
  return {
    meta: meta(week, methodOf(k, week)), question: { id: q.id, slug: q.slug, text: q.text, status: q.status, replaced_by: null, region_id: null, intent: null, topic: null, categories: [key] },
    week_start: week, methodology_version: methodOf(k, week), models: k.ais.map((a) => ({ model_id: modelOf(a), name: NAMES[a]?.[1] ?? `예시 ${a}`, provider: '예시', weight: 0.1, web_search: true, collection: 'api' })), responses,
    cells_4w: { from_week: at(week, -21 * 24).slice(0, 10), to_week: week, cells: [] }, entities: k.brands.map((b) => ({ id: b.id, slug: b.slug, name: b.name })),
  };
}
const no = (status, message) => ({ $status: status, example: true, error: { message: `예시 오류: ${message}` } });

// (주소, runs: [{week, status}], W: world) -> 답. $status가 있으면 그 상태 번호로 보낸다. null이면 모르는 주소.
export const SERVERS = {
  'genrank-v2': (url, runs, W) => {
    const u = new URL(url), p = decodeURIComponent(u.pathname).replace(/^.*?\/v\d+(?=\/)/, '').split('/').filter(Boolean), arg = (k) => u.searchParams.get(k), sorted = [...runs].sort((a, b) => (a.week < b.week ? 1 : -1));
    const meta = (week = null, method = '예시') => ({ api_version: 'v2', language: 'ko', scope: 'national', region_id: null, methodology_version: method, week_start: week, measured_at: week && at(week, -7), generated_at: new Date().toISOString() });
    if (arg('language') !== 'ko') return no(400, 'language=ko가 없음');
    if (p.length === 1 && p[0] === 'runs') return { meta: meta(), runs: sorted.slice(0, +(arg('weeks') ?? 1e9)).map((r, i) => ({ id: `example-run-${i}`, week_start: r.week, scope: 'national', language: 'ko', trigger_type: 'scheduled', status: r.status, questions_total: 100, questions_completed: r.status === 'completed' ? 100 : 37, started_at: at(r.week, -8.8), completed_at: r.status === 'completed' ? at(r.week, -7.5) : null, routes: { batch: 0, direct: 100, openrouter: 0 } })) };
    const cat = (key) => ({ key, name_ko: W[key].name, name_en: 'Example', name_ja: 'Example', level: 3, geo_mode: null, priority: null, t: 'product' });
    if (p.length === 1 && p[0] === 'categories') return { meta: meta(), total: Object.keys(W).length, categories: Object.keys(W).map(cat) };
    if (p.length === 1 && p[0] === 'models') return { meta: meta(), models: [...new Set(Object.values(W).flatMap((k) => k.ais))].map((a) => ({ model_id: modelOf(a), name: NAMES[a]?.[1] ?? `예시 ${a}`, provider: '예시', weight: 0.1, effective_from: '2026-12-05T15:00:00+00:00', web_search: true, collection: 'api' })), retired: [] };
    if (p.length === 1 && p[0] === 'methodology') return { meta: meta(), current: { version: '예시' }, next: null, changelog: [] };
    const week = arg('week') ?? sorted.find((r) => r.status === 'completed')?.week, status = runs.find((r) => r.week === week)?.status;
    if (p.length === 3 && p[0] === 'categories' && W[p[1]]) {
      const k = W[p[1]];
      // 없어진 질문과 지역 질문도 목록에 섞여 온다. status가 active이고 region_id가 없는 것만 전국 질문이다.
      if (p[2] === 'questions') { const l = [...k.questions, { id: 'example-region', slug: `${p[1]}-example-region`, text: '예시 지역 질문', status: 'active', region_id: 'example-region' }, { id: 'example-old', slug: `${p[1]}-example-old`, text: '예시 없어진 질문', status: 'retired' }]; return { meta: meta(), category: cat(p[1]), total: l.length, questions: l.map((q) => ({ intent: null, topic: null, region_id: null, retired_at: q.status === 'retired' ? '2026-12-01T00:00:00+00:00' : null, replaced_by: null, rank: {}, signals: null, estimates: [], first_measured_week: '2026-10-25', weeks_measured: 9, gate: null, ...q })) }; }
      if (p[2] === 'rankings' && status) { const from = +(arg('offset') ?? 0), l = k.brands.map((b, i) => ({ id: b.id, slug: b.slug, name: b.name, rank: i + 1, score: 100 - i, previous_rank: i + 1 })); return { meta: meta(week, methodOf(k, week)), category: cat(p[1]), week_start: week, previous_week: at(week, -168).slice(0, 10), methodology_version: methodOf(k, week), total: l.length, offset: from, rankings: l.slice(from, from + +(arg('limit') ?? 20)) }; }
    }
    if (p.length === 3 && p[0] === 'questions' && p[2] === 'results' && status) for (const [key, k] of Object.entries(W)) {
      const q = k.questions.find((y) => y.slug === p[1]); if (q && (q.status === 'active' || week in k.method)) return results(k, key, q, week, status, meta);
      if (p[1] === `${key}-example-region`) return results(k, key, { id: 'example-region', slug: p[1], text: '예시 지역 질문', status: 'active' }, week, status, meta);
    }
    return no(404, `가짜 서버가 모르는 주소 ${u.pathname}`);
  },
};
