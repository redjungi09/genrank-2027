// 이사의 이름·질문·근거 주소(결정 0045). 이름 화면은 web/moving-view.mjs의 namesBody를 그대로 쓰고,
// 여기서는 그 주소에 들어갈 자료와 질문 쪽, 근거 쪽, 배포판의 없는 주소 쪽을 만든다.
import { esc, md } from './util.mjs';
import { APP, CATALOG, LATE, LIMIT, due, genrankQ, num, sourceLine, span, verdictOf } from './moving-view.mjs';

const CATEGORY = 'services-logistics-moving';
const qPage = (slug) => `q-${slug}.html`;
export { qPage };

// 이름마다의 주소(통장 slug)와, 질문마다 새 주에 그 이름을 추천한 AI 수
export function movingIndex(s, cells) {
  const slugs = {}, questions = new Map();
  for (const n of s.names) {
    const book = cells.find((c) => c.bankbook.brand === n.name && c.bankbook.categoryId === CATEGORY) ?? cells.find((c) => c.bankbook.brand === n.name);
    if (!book) continue;
    slugs[n.name] = book.bankbook.slug;
    const week = book.weeks.find((w) => w.week === s.week);
    for (const q of book.questions ?? []) {
      if (!/^[a-z0-9-]+$/.test(q.slug ?? '')) continue;
      const at = questions.get(q.id) ?? questions.set(q.id, { id: q.id, slug: q.slug, text: q.text, names: {} }).get(q.id);
      const hit = Object.values(week?.cells ?? {}).filter((x) => x[q.id] === 1).length;
      if (hit) at.names[n.name] = hit;
    }
  }
  return { slugs, questions: [...questions.values()].sort((a, b) => a.slug.localeCompare(b.slug)) };
}

// 근거로 보이는 '순위' 글. 화면의 수와 맞을 때만 보인다
export function checkPosts(s, file) {
  const posts = file?.posts;
  if (file?.week !== s.week || !Array.isArray(posts) || posts.length !== s.rankPosts.posts) return null;
  if (!posts.every((p) => p.title && p.broker && Number.isInteger(p.cites) && /^https?:\/\//.test(p.url))) return null;
  return posts.reduce((n, p) => n + p.cites, 0) === s.rankPosts.cites ? posts : null;
}

const footer = (s, when = span(s)) => `<footer>
${sourceLine(when, due(s))}
${LATE}
<p>${LIMIT} 겹쳐 센 건 이 서비스예요. 저장해 둔 답을 보여 드려요.</p>
</footer>`;
const brand = `<p class="brand"><a href="../">${APP}</a></p>`;
const check = '<a class="btn" data-check="primary" href="../">견적 받은 업체 이름 확인하기</a>';

export function questionBody(s, q) {
  const rows = s.names.filter((n) => q.names[n.name]).sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  return `${brand}
<h1 class="qh">${esc(q.text)}</h1>
<p class="lead">${md(s.week)} 주 AI 답에서 이 질문에 추천으로 나온 이름이에요. 가나다순이고 순위가 아니에요.</p>
${rows.length ? `<ul class="list">${rows.map((n) => `<li><a href="${esc(q.links[n.name])}">${esc(n.name)}</a><span>${esc(verdictOf(s, n))}\u00a0· AI ${num(q.names[n.name])}곳</span></li>`).join('')}</ul>`
    : '<p class="none">이번 주에는 여기서 모아 둔 이름이 추천되지 않았어요.</p>'}
<div class="go">${check}
<a href="${genrankQ(q.slug)}" rel="noreferrer">GenRank에서 이 질문 보기</a>
<a href="all.html">다른 질문과 셈 방법</a></div>
${footer(s, `${md(s.week)} 주`)}`;
}

export function allBody(s, { slugs, questions }, posts) {
  const companies = s.broker.companies.map((c) => c.name);
  const list = posts
    ? `<ol class="list posts">${posts.map((p) => `<li><a href="${esc(p.url)}" rel="nofollow noreferrer">${esc(p.title)}</a><span>${esc(p.broker)}\u00a0· 출처로 ${num(p.cites)}번</span></li>`).join('')}</ol>`
    : '<p class="none">이번 주의 글 목록을 만들지 못했어요. 수는 위와 같아요.</p>';
  const names = s.names.filter((n) => slugs[n.name]);
  return `${brand}
<h1 class="task">무엇을 묻고<br>어떻게 셌나</h1>
${questions.length ? `<h2 class="head" id="q">AI에게 물은 이사 질문</h2>
<ul class="list">${questions.map((q) => `<li><a href="${qPage(q.slug)}">${esc(q.text)}</a></li>`).join('')}</ul>` : ''}
<div class="go">${check}
<a href="${CATALOG}" rel="noreferrer">GenRank 이사 업종 보기</a></div>
<h2 class="head" id="how">셈 방법</h2>
<ul class="how">
<li>${span(s)}에 AI가 이사 질문에 한 답 ${num(s.answers)}개를 세요. 지금은 없는 AI의 답도 들어가요.</li>
<li>출처는 그 답에 달린 링크 하나가 한 번이에요. 모두 ${num(s.cites)}번이에요.</li>
<li>중개 회사 홈페이지는 ${companies.map(esc).join(', ')}의 홈페이지만 세요.</li>
<li>같은 글은 주소의 광고 꼬리표, www와 m, 끝 빗금을 빼고 하나로 세요.</li>
<li>출처에 달렸다고 그 글대로 답했다는 뜻은 아니에요. AI가 추천한 건 품질이나 판매 순위가 아니에요.</li>
</ul>
${s.rankPosts.posts ? `<details id="rank"><summary><h2>중개 회사 홈페이지의 ‘순위’ 글 ${num(s.rankPosts.posts)}개, 출처로 ${num(s.rankPosts.cites)}번</h2></summary>
<p class="small">제목이나 주소에 ‘순위’가 있는 글이에요. 내용과 순위를 매긴 기준은 확인하지 않았어요.</p>
${list}</details>` : ''}
<details id="names"><summary><h2>이름 ${num(names.length)}개, 하나씩 보기</h2></summary>
<ul class="list">${names.map((n) => `<li><a href="${esc(slugs[n.name])}.html">${esc(n.name)}</a><span>${esc(verdictOf(s, n))}</span></li>`).join('')}</ul></details>
${footer(s)}`;
}

// 배포판의 없는 주소. 통장 목록이 없으므로 첫 화면과 이름 확인으로만 보낸다
export function missingBody(base) {
  return `<p class="brand"><a href="${base}">${APP}</a></p>
<h1 class="task">이 주소에는<br>화면이 없어요</h1>
<p class="lead">주소가 바뀌었거나 잘못 적혔어요. 첫 화면에서 견적 받은 업체 이름을 넣으면 확인할 수 있어요.</p>
<div class="go"><a class="btn" data-check="primary" href="${base}">첫 화면으로 가기</a></div>`;
}
