// 이사 안 C(design/concepts/C)의 첫 화면과 "그 이름은 나르는 곳인가" 화면. 서비스 이름은 "이삿짐 누가 날라"(결정 0053).
// 수와 이름은 data/moving.json의 screen 칸(결정 0041)에서만 읽는다. 문장, 조사, 비율 표기는 여기서 만든다.
import { esc, md, addDays } from './util.mjs';

export const NAMES = 'moving/', LIST = 'brands/';
export const APP = '이삿짐 누가 날라';
export const SHARE_ALT = `${APP} · AI 추천 이사 답은 어디를 봤나`;
// 통장 화면과 함께 쓰는 한계 문장(util.mjs의 LIMIT)을 이 화면의 말투(해요체)로. 뜻은 같다
export const LIMIT = 'AI 추천 기록일 뿐, 잘 팔리거나 좋다는 뜻은 아니에요.';
// 회사 설명(data/moving.json)은 합니다체라 끝말만 이 화면의 말투로 바꾼다
const soft = (t) => t.replaceAll('적었습니다', '적었어요');
// 첫 화면 목록의 회사 이름과 이름 목록의 이름이 다른 곳. 누리집 주소까지 같아야 같은 회사로 본다
const SITE = { '미소': ['미소.kr', 'miso.kr'], '로젠': ['로젠 이사', '1544-0024.co.kr'] };
const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
// 회사 이름 → 이름 목록의 이름. 누리집을 확인한 첫 화면의 회사만이고, 일부만 같은 이름은 여기 넣지 않는다
function sameName(s) {
  return Object.fromEntries(s.broker.companies.flatMap((c) => {
    const [name, at] = SITE[c.name] ?? [c.name];
    return s.names.some((n) => n.name === name && (!at || host(n.url) === at)) ? [[c.name, name]] : [];
  }));
}
const NOTICE = 'https://www.consumer.go.kr/user/ftc/consumer/cnsmrBBS/740/selectInfoCDMGCSLCDetail.do?infoId=A1081326&cntntsId=00000347';
export const CATALOG = 'https://www.genrank.com/ko-kr/c/services-logistics-moving';
// 업종·질문 주소는 AI 답의 인용에서 본 모양대로 만든다(결정 0045)
export const genrankQ = (slug) => `https://www.genrank.com/ko-kr/q/${slug}`;

export const num = (n) => n.toLocaleString('ko-KR');
const pct = (n) => `${n.toFixed(1)}%`;
// 받침에 맞는 조사. 한글이 아닌 끝 글자(영문, 숫자)는 받침이 없는 것으로 본다
function josa(word, withFinal, without) {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  const final = code >= 0 && code <= 11171 ? code % 28 : 0;
  return `${word}${final && !(withFinal === '으로' && final === 8) ? withFinal : without}`;
}

// 화면을 만들 수 없는 값이면 멈춘다. 앞서 만든 dist가 남는다
export function checkScreen(moving) {
  const s = moving?.screen;
  const int = (n) => Number.isInteger(n) && n >= 0;
  const bad = (what) => { throw new Error(`data/moving.json의 ${what}을(를) 읽을 수 없음. node scripts/moving.mjs로 다시 만들어야 함`); };
  if (moving?.schema !== 'moving/1' || !s) bad('모양');
  if (!/^\d{4}-\d\d-\d\d$/.test(s.week) || !s.weeks?.length) bad('screen.week');
  const b = s.broker;
  if (![s.sourcedAnswers, s.cites, b?.cites, b?.share, s.rankPosts?.posts, s.rankPosts?.cites].every((n) => Number.isFinite(n) && n >= 0)) bad('screen의 수');
  if (!int(s.cites) || !int(b.cites) || b.cites > s.cites || !int(s.rankPosts.cites) || s.rankPosts.cites > b.cites) bad('screen의 출처 수');
  if (!Array.isArray(b.companies) || b.companies.reduce((a, c) => a + c.cites, 0) !== b.cites) bad('broker.companies의 합');
  if (!Array.isArray(s.byAi) || !s.byAi.every((x) => int(x.hit) && int(x.of))) bad('screen.byAi');
  if (!Array.isArray(s.names) || !s.names.length || !s.names.every((n) => n.name && n.tag && Array.isArray(n.dots) && n.dots.length === s.dotAis?.length)) bad('screen.names');
  if (![s.linked?.names, s.linked?.companies, s.linked?.allCompanies, s.thisWeek?.slots, s.thisWeek?.coSlots, s.thisWeek?.distinct].every(int)) bad('screen.linked, screen.thisWeek');
  return s;
}

export const span = (s) => `${md(s.weeks[0])}~${md(s.week)} 주`;
// 다음 갱신은 다음 주 답이 올라오는 월요일. 늦으면 web/moving.js가 약속을 감추고 안내를 편다
export const due = (s) => `<span data-due>, ${md(addDays(s.week, 8))}(월) 갱신 예정</span>`;
export const LATE = '<p class="late" data-late hidden>갱신이 늦어요. 매주 월요일에 올라와요. 지금 보이는 건 저장해 둔 지난 답이에요.</p>';
// 가운뎃점은 앞말에 붙인다. 뒤에 붙이면 360px에서 줄이 점으로 시작한다(감사 199번)
export const sourceLine = (when, extra = '') => `<p>출처: <a href="https://genrank.com/">GenRank.com</a>, Source:\u00a0GenRank.com<br>${when}${extra}</p>`;

// 짐칸 전체가 답에 달린 출처 전부다. 출처 한 번은 너비 w/total인 칸 하나(그림 파일에서는 M 하나)
const CARGO = { x: 5, y: 13, w: 246, h: 104 };
function cells(from, count, total) {
  const u = CARGO.w / total, w = +(u + 0.25).toFixed(3); // 이웃 칸과 조금 겹쳐야 틈이 실선으로 비치지 않는다
  let d = '';
  for (let k = from; k < from + count; k++) d += `M${+(CARGO.x + u * k).toFixed(3)} ${CARGO.y}h${w}v${CARGO.h}h-${w}z`;
  return d;
}

function truck(s) {
  const b = s.broker, total = s.cites;
  let at = 0;
  const runs = b.companies.map((c, i) => { const path = `<path class="box co" data-c="${i}" d="${cells(at, c.cites, total)}"/>`; at += c.cites; return path; }).join('');
  // 순위 글은 회사별로 나눈 수가 없어, 파란 칸 앞쪽에 한 덩어리로 겹쳐 둔다. '순위' 줄을 고를 때만 색이 달라진다
  const rank = s.rankPosts.cites ? `<path class="box rank" id="rank" d="${cells(0, s.rankPosts.cites, total)}"/>` : '';
  // 파란 몫은 한 면으로 칠한다. 회사별 칸만 겹치면 가장자리로 점선이 비친다
  const face = b.cites ? `<rect class="face" x="${CARGO.x}" y="${CARGO.y}" width="${+(CARGO.w * b.cites / total + 0.25).toFixed(3)}" height="${CARGO.h}"/>` : '';
  // 칸 안의 글은 그림의 일부라 그림과 함께 커진다. 누르라는 말은 바로 밑의 단추가 한다
  const part = total ? CARGO.w * b.cites / total : 0, mid = +(CARGO.x + part / 2).toFixed(1);
  const inside = part >= 60 ? `<g class="tag"><text class="n" x="${mid}" y="72" font-size="20">중개</text></g>` : '';
  const outside = total && part < CARGO.w * 3 / 4 ? `<text class="o" x="${CARGO.x + CARGO.w * 5 / 8}" y="71" font-size="16">그 밖의 출처</text>` : '';
  return `<svg id="truck" viewBox="0 0 328 150" data-x="${CARGO.x}" data-w="${CARGO.w}" data-total="${total}" role="img" aria-label="출처 ${num(total)}번을 짐칸 하나로 그린 짐차. 그중 ${num(b.cites)}개 몫이 파란 칸, 중개 회사 홈페이지">
<clipPath id="cargo"><rect x="${CARGO.x}" y="${CARGO.y}" width="${CARGO.w}" height="${CARGO.h}" rx="16"/></clipPath>
<g class="load"><rect class="bed" x="1" y="9" width="254" height="112" rx="20"/>
<g clip-path="url(#cargo)"><g id="boxes"><path class="box other" data-c="-1" d="${cells(b.cites, total - b.cites, total)}"/>${face}${runs}${rank}</g></g>
<path id="mark" d=""/>
${inside}${outside}
<rect class="ink" x="0" y="118" width="300" height="10" rx="5"/>
<path class="cab" d="M260 52a14 14 0 0 1 14-14h16a20 20 0 0 1 17 10l17 30a22 22 0 0 1 3 11v29a10 10 0 0 1-10 10h-57z"/>
<path class="win" d="M272 52a4 4 0 0 1 4-4h13a10 10 0 0 1 9 5l11 20a5 5 0 0 1-4 7h-29a4 4 0 0 1-4-4z"/>
<circle class="win" cx="318" cy="102" r="4"/></g>
<circle class="wheel" cx="46" cy="133" r="15"/><circle class="wheel" cx="94" cy="133" r="15"/><circle class="wheel" cx="288" cy="133" r="15"/>
<circle class="hub" cx="46" cy="133" r="5"/><circle class="hub" cx="94" cy="133" r="5"/><circle class="hub" cx="288" cy="133" r="5"/>
</svg>`;
}

const json = (x) => JSON.stringify(x).replace(/</g, '\\u003c');

export function homeParts(s) {
  const b = s.broker, rank = s.rankPosts, n = b.companies.length;
  const head = !s.cites ? 'AI가 이사 답에 단 출처가<br>아직 없어요'
    : !b.cites ? 'AI가 이사 답에 단 출처에<br>중개 회사 홈페이지는 없었어요'
      : b.oneInFits ? `AI가 이사 답에 단 출처<br><em>${b.oneIn}번 중 1번</em>은 중개 회사 홈페이지예요`
        : `AI가 이사 답에 단 출처의<br><em>${pct(b.share)}</em>가 중개 회사 홈페이지예요`;
  const own = s.withoutOwnMover;
  const chips = b.companies.map((c, i) => `<button type="button" data-k="${i}" aria-pressed="false"><b>${num(c.cites)}번</b>${esc(c.name)}</button>`).join('');
  // '순위' 글은 회사가 아니라 파란 몫 안의 일부라 회사 목록 밖에 따로 둔다(목록의 합이 파란 칸의 수와 같아야 한다)
  const rankPick = rank.cites ? `<button type="button" class="rankpick" data-k="rank" aria-pressed="false">이 가운데 ‘순위’ 글 ${num(rank.cites)}번만 칠해 보기</button>` : '';
  const info = {
    other: [`이 ${n}곳이 아닌 곳의 출처예요.`, '파란 칸을 눌러 보세요.'],
    rank: [`중개 회사 홈페이지의 ‘순위’ 글 ${num(rank.posts)}개가 ${num(rank.cites)}번.`, `${rank.top ? `가장 많은 글은 ${num(rank.top)}번. ` : ''}내용은 확인하지 않았어요.`],
  };
  b.companies.forEach((c, i) => {
    info[i] = [`${c.name} 홈페이지 ${num(c.cites)}번.`, `${soft(c.note)}${c.alsoMoves && own?.names?.length === 1 ? ` 이 ${num(c.cites)}번을 빼면 ${num(own.cites)}번(${pct(own.share)}).` : ''}`];
  });
  return { head, chips, rankPick, info, counts: b.companies.map((c) => c.cites) };
}

// 결론의 근거. 왼쪽에 무엇인지, 오른쪽에 수
function evidence(s) {
  const b = s.broker, rank = s.rankPosts, own = s.withoutOwnMover, n = b.companies.length;
  const row = (what, value) => `<li><span>${what}</span>${value}</li>`;
  return [
    row('AI가 단 출처가', `<b>${num(s.cites)}번</b>`),
    b.cites ? row(`중개 회사 홈페이지<small>AI가 추천한 중개 회사 중<br>홈페이지가 출처에 나온 ${n}곳만</small>`, `<b class="hot">${num(b.cites)}번<small>(${pct(b.share)})</small></b>`) : '',
    own?.names?.length && b.cites ? row(`자체 이사도 한다는 ${esc(josa(own.names.join('·'), '을', '를'))} 빼면`, `<b>${num(own.cites)}번<small>(${pct(own.share)})</small></b>`) : '',
    rank.cites ? row(`중개 회사 홈페이지의 ‘순위’ 글 ${num(rank.posts)}개가`, `<b>${num(rank.cites)}번</b>`) : '',
  ].join('');
}

export function homeBody(moving, { movingOnly = false } = {}) {
  const s = checkScreen(moving), b = s.broker, p = homeParts(s), gone = s.goneAis?.count;
  const brand = `<p class="brand">${APP}</p>`;
  // 이 서비스가 하는 일. 넣은 이름은 둘째 화면(moving/?q=)이 받아 판정과 문자를 보인다
  const ask = (h) => `<${h} class="task">견적 받은 이사 업체,<br>직접 나르는 곳일까요?</${h}>
<p class="lead">이름만 넣으면 알아본 내용이랑<br>보낼 문자까지 바로 나와요.</p>
<form class="card js-only" id="ask" action="${NAMES}" role="search" novalidate>
<label for="company">어디서 견적 받았어요?</label>
<input class="field" id="company" name="q" type="search" autocomplete="off" maxlength="40" enterkeyhint="search" placeholder="견적서에 적힌 이름">
<p class="need" id="need" role="alert" hidden>업체 이름부터 알려 주세요.</p>
<button class="btn cta" data-check="primary">나르는 곳인지 확인하기</button>
<a class="alt" href="${NAMES}">견적 전이면 추천 이름에서 고르기 ›</a>
</form>
<p class="nojs"><a class="btn cta" href="${NAMES}">추천 이름에서 확인하기</a></p>`;
  // 회사별 수와 숫자 근거는 누름 하나로 함께 편다. 스크립트가 없으면 근거는 펴 둔다
  const proof = s.cites ? `<h3>${span(s)} 답에서</h3><ul class="rows">${evidence(s)}</ul>${b.cites ? `<h3>중개 홈페이지를 출처로 단 답</h3><ul class="ais">${s.byAi.map((x) => `<li><span>${esc(x.ai)}</span><b>${num(x.hit)}/${num(x.of)}</b></li>`).join('')}</ul>` : ''}`
    : '<p class="limit">센 답에 출처가 없었어요. 다음 갱신에서 다시 셀게요.</p>';
  // 세는 방법의 말은 근거와 함께 접어 둔다(2026-12-30 블라인드 채점 지적 3)
  const counting = gone ? `<p class="small">지금은 없는 AI ${num(gone)}곳의 답도 셌어요.</p>` : '';
  const picture = `<div class="card truckcard">
<div class="truckfig">${truck(s)}</div>
${b.cites ? `<button type="button" class="peek js-only" aria-expanded="false" aria-controls="corps">중개 회사 ${b.companies.length}곳이 어디인지 보기</button>
<p class="say" id="say" aria-live="polite"></p>
<div class="panel" id="corps"><div class="js-only"><div class="chips" role="group" aria-label="중개 회사 홈페이지별 출처 수">${p.chips}</div>${p.rankPick}</div>
<p class="nojs">중개 회사별: ${b.companies.map((c) => `${esc(c.name)} ${num(c.cites)}번`).join(' ·\u00a0')}</p>${proof}${counting}</div>` : `<p class="say" id="say" aria-live="polite"></p>${proof}${counting}`}
</div>
${b.cites ? '<p class="limit">출처에 있다고 그대로 답한 건 아니에요. 중개가 나쁘다는 뜻도 아니에요.</p>' : ''}`;
  return `${brand}
${ask('h1')}
<h2 class="found">${p.head}</h2>
${picture}
<footer>
${sourceLine(span(s), due(s)).replace('Source:\u00a0', 'Source: ')}
${LATE}
<p>겹쳐 센 건 이 서비스예요. ${LIMIT}</p>
<p class="links"><a href="${esc(NOTICE)}" rel="noreferrer">소비자원 이사 안내</a><a href="${CATALOG}" rel="noreferrer">GenRank 목록</a><a href="${NAMES}all.html">질문·셈 방법</a>${movingOnly ? '' : `<a href="${LIST}">다른 업종 브랜드의 통장</a>`}</p>
</footer>
<script type="application/json" id="data">${json({ info: p.info, counts: p.counts })}</script>`;
}

// ---------- 둘째 화면 ----------

// 판정 말은 첫 화면의 물음 "직접 나르는 곳일까요?"에 답한다. 회사가 적은 말에 없는 것은 "확인 못 한"으로 둔다
const LINKS = '나르는 업체를 이어 준다고 적은 곳', UNSURE = '나르는지 확인 못 한 곳';
const FRANCHISE = '가맹점이 나른다고 적은 곳';
const TAGS = {
  '중개': ['중개', LINKS], '매칭': ['매칭', LINKS], '비교': ['비교', '견적비교라고 적은 곳'],
  '가맹': ['가맹', '본사가 나르는지 확인 못 한 곳'], '운송': ['운송', '짐을 나른다고 적은 곳'], '직접 계약': ['직접 계약', UNSURE],
  '보관': ['보관', UNSURE], '?': ['확인 못 함', UNSURE],
};
export const tagOf = (tag) => TAGS[tag] ?? TAGS['?'];
// 판정 말은 여기 한 곳에서만 정한다. 이름 화면, 질문 쪽, 셈 방법이 모두 이 값을 쓴다(감사 204번)
export function verdictOf(s, n) {
  if (s.broker.companies.some((c) => c.alsoMoves && n.name.startsWith(c.name))) return '이어 주고 직접도 나른다고 적은 곳';
  // 가맹이라도 가맹점이 이사를 한다고 적은 곳은 그렇게 옮긴다(감사 212번)
  if (n.tag === '가맹' && /가맹점이 수행/.test(n.note)) return FRANCHISE;
  // 안내에 운송이나 이사 말 없이 '통신판매중개자'만 있으면 그 말까지만 옮긴다(감사 206번)
  if (/^통신판매중개자/.test(n.note) && !/운송|이사/.test(n.note)) return '중개한다고 적은 곳';
  return tagOf(n.tag)[1];
}
// 회사 안내는 원문이 아니라 우리가 줄인 말이다. 그 안에 섞인 우리 설명과 우리가 못 본 것은 떼어 따로 적는다(감사 203번)
const APART = {
  '중개 플랫폼, 자체 이사도 한다고 적음': ['중개 플랫폼, 자체 이사도 함'],
  '통신판매중개자(회사 전체 고지)': ['통신판매중개자', '우리 설명: 이사만이 아니라 회사 전체의 안내예요.'],
  '제목이 "포장이사 견적비교"': ['"포장이사 견적비교"', '우리 설명: 홈페이지 제목에 있는 말이에요.'],
  '회사와 고객의 이사 계약(협력사도 모집)': ['회사와 고객의 이사 계약', '우리가 함께 본 것: 협력사도 모집해요.'],
  '보관 창고 운영(운송은 확인 못 함)': ['보관 창고 운영', '우리가 확인 못 한 것: 운송'],
  '"전국 직영·제휴", 계약 당사자는 안 보임': ['"전국 직영·제휴"', '우리가 확인 못 한 것: 계약 당사자'],
};
export function noteParts(note) {
  const [said, ours = ''] = APART[note] ?? [note];
  return { said, ours };
}
// 저장해 둔 안내가 해외 이사를 말하면 판정 바로 밑에 그 말을 그대로 옮긴다. 국내 이사를 하는지는 자료에 없어 말하지 않는다
export function abroadOf(note) {
  const word = note.match(/해외\s?(?:포장)?이사/)?.[0];
  return word ? `회사 안내에 ‘${word}’라고 적혀 있어요.` : '';
}
// 추천한 AI 수가 좋은 업체라는 보증으로 읽혀서, 그 줄 바로 밑에 붙인다
const NOTGOOD = '좋은 곳이라는 뜻은 아니에요.';
// 첫 질문(결정 0054)과 판정 밑의 할 일 한 줄(결정 0058)은 판정 말에 맞춘 한 표에서 나온다.
// 이어 주는 곳, 나른다고 적었거나 본사를 모르는 가맹인 곳, 가맹점이 나르는 곳, 모르는 곳
const ASK = {
  who: { question: '이 견적이면 실제로 어느 업체가 오나요?', todo: '어느 업체가 오는지' },
  self: { question: '직접 오시나요, 다른 곳에 맡기시나요?', todo: '직접 오는지 맡기는지' },
  branch: { question: '이 견적이면 실제로 어느 가맹점이 오나요?', todo: '어느 가맹점이 오는지' },
  carry: { question: '이삿짐을 직접 나르시나요?', todo: '직접 나르는지' },
};
const ASK_BY = {
  [LINKS]: 'who', '중개한다고 적은 곳': 'who', '견적비교라고 적은 곳': 'who',
  '이어 주고 직접도 나른다고 적은 곳': 'self', '본사가 나르는지 확인 못 한 곳': 'self', '짐을 나른다고 적은 곳': 'self',
  [FRANCHISE]: 'branch',
};
const askOf = (verdict) => ASK[ASK_BY[verdict] ?? 'carry'];
const todoOf = (verdict) => `계약 전에 ${askOf(verdict).todo} 물어보세요.`;
// 물을 것은 항목마다 한 줄. 화면, 복사, 문자 앱이 같은 글을 쓴다
const smsOf = (short, verdict) => `${short} 견적 전에 확인 부탁드립니다.\n${askOf(verdict).question}\n아래 세 가지를 글로 보내 주세요.\n1) 실제로 짐을 나를 업체 이름\n2) 그 업체의 이사 허가번호\n3) 이사화물배상책임보험 가입 증명`;

function tieOf(s, n) {
  const t = n.tie;
  if (!t) return null;
  // 이름이 그 말로 시작하면 함께 센 수라, 문장의 주어를 그렇게 적는다
  const who = josa(t.prefixes.map((x) => `‘${x}’`).join('·').slice(0, -1), '으로', '로').replace(/(으로|로)$/, '’$1');
  const answers = `${esc(who)} 시작하는 이름을 추천한 답`;
  const old = t.old ? `<br>지금은 없는 AI의 답 ${num(t.old)}개 포함` : '';
  const head = !t.rec ? `${answers}: <b>없음</b>`
    : !t.tied ? `${answers} ${num(t.rec)}개 가운데 출처에 이 회사 홈페이지가 있는 답: <b>하나도 없음</b>`
      : `${answers} <b>${num(t.rec)}개 중 ${num(t.tied)}개</b>는 출처에 이 회사 홈페이지가 있어요`;
  return `${head}<span>${span(s)}, 출처가 달린 답만${old}</span>`;
}

function counted(dots, at) {
  // 1 추천, 0 안 함, 2 잰 답 없음
  const cells = dots.map((d) => d[d.length + at]);
  return { n: cells.filter((x) => x === 1).length, of: cells.filter((x) => x !== 2).length };
}

export function nameInfo(s, n) {
  const now = counted(n.dots, -1), before = s.dotWeeks.length > 1 ? counted(n.dots, -2) : null, verdict = verdictOf(s, n);
  return {
    name: n.name, short: n.short, tag: n.tag,
    verdict, now,
    ...noteParts(n.note), url: n.url, abroad: abroadOf(n.note),
    week: `${md(s.week)} 주 AI ${num(n.ais.of)}곳 중 ${num(n.ais.n)}곳이 추천했어요${before ? ` (${md(s.dotWeeks.at(-2))} 주는 ${num(before.of)}곳 중 ${num(before.n)}곳)` : ''}\n${NOTGOOD}`,
    tie: tieOf(s, n),
    dots: n.dots,
    sms: smsOf(n.short, verdict),
    todo: todoOf(verdict),
  };
}

// 결과의 두 칸. 회사가 낸 말(출처)은 문자 위에, AI 추천 수는 문자 아래에 따로 둔다. 어느 판정이든 같은 틀이다(결정 0054).
// AI 추천 수를 아래에 두어 "문자 복사"가 360x740 첫 화면에 남는다
const companyHtml = (x) => `<p>${esc(x.said)}</p>${x.ours ? `<p class="ours">${esc(x.ours)}</p>` : ''}${x.url ? `<a href="${esc(x.url)}" rel="noreferrer">회사 안내 보기</a>` : ''}`;
// 칸 그림은 바로 아래 글의 "AI n곳 중 m곳"을 그린 것이라 읽어 주지 않는다
const aiHtml = (x) => `<span class="dots six" aria-hidden="true">${Array.from({ length: x.now.of }, (_, i) => `<i${i < x.now.n ? ' class="on"' : ''}></i>`).join('')}</span><p class="week">${esc(x.week).replace(/\([^)]*\)/, '<span>$&</span>')}</p>`;
// AI에게 물은 것. 이사 질문의 수와 그중 하나를 그대로 옮긴다
function askedLine(questions) {
  // 포장이사 질문 가운데 가장 짧은 것. 없으면 전체에서 가장 짧은 것
  const short = (list) => [...list].sort((a, b) => a.text.length - b.text.length)[0];
  const one = short(questions.filter((q) => q.text.includes('포장이사'))) ?? short(questions);
  return one ? `<p class="small">AI에게 <q data-check="question">${esc(one.text)}</q> 같은 이사 질문 ${num(questions.length)}개를 물었어요. 한&nbsp;번이라도 추천하면 1곳으로 세요.</p>` : '';
}

const smsHref = (text) => `sms:?&body=${encodeURIComponent(text)}`;
const dotsHtml = (s, dots) => dots.map((d, i) => `<li><span>${esc(s.dotAis[i])}</span><span class="dots" role="img" aria-label="${d.length}주 가운데 ${d.filter((x) => x === 1).length}주 추천">${d.map((x) => `<i class="${x === 1 ? 'on' : x === 2 ? 'na' : ''}"></i>`).join('')}</span></li>`).join('');

// seen: 통장은 없지만 AI 답에 나온 이름 → [새 주에 추천한 답 수]. slugs: 이름 → 그 이름의 주소
// name이 없으면 이름 목록(moving/), 있으면 그 이름의 쪽. 목록에서 누르거나 ?q=로 들어오면 web/moving.js가 같은 자리에 판정을 편다
export function namesBody(moving, { name, slugs = {}, questions = [] } = {}) {
  const s = checkScreen(moving);
  const same = sameName(s), sites = new Map(s.broker.companies.flatMap((c) => (same[c.name] ? [[same[c.name], c.cites]] : [])));
  const siteOf = (n) => (sites.has(n) ? `${span(s)} AI 이사 답의 출처에 이 회사 홈페이지가 <b>${num(sites.get(n))}번</b> 나왔어요.` : '');
  const list = s.names.map((n) => ({ raw: n, info: { ...nameInfo(s, n), site: siteOf(n.name) } }));
  const pick = list.find((x) => x.raw.name === name)?.info;
  const known = new Set(s.names.map((n) => n.name)), seen = {};
  for (const w of moving.weeks ?? []) for (const [k, v] of Object.entries(w.names ?? {})) if (!known.has(k)) seen[k] = w.week === s.week ? v[0] : (seen[k] ?? 0);
  // 가나다순. 순서가 순위처럼 읽히지 않게 한다
  const rows = [...list].sort((a, b) => a.raw.name.localeCompare(b.raw.name, 'ko'))
    .map(({ raw: n, info }) => `<li><button type="button" data-n="${esc(n.name)}"${n.link ? ' class="on"' : ''} aria-pressed="${n.name === name}"><b>${esc(n.name)}</b><span>${info.verdict}</span></button></li>`).join('\n');
  const plain = s.names.map((n) => { const x = noteParts(n.note); return `<li>${esc(tagOf(n.tag)[0])} <b>${esc(n.name)}</b>: ${esc(x.said)}${x.ours ? `<br>${esc(x.ours)}` : ''}</li>`; }).join('');
  const kinds = [`이어 준다고 적은 곳 ${num(s.linked.names)}(회사 ${num(s.linked.companies)}곳)`, ...Object.entries(s.linked.kinds).filter(([, v]) => v).map(([k, v]) => `${esc(tagOf(k)[0])} ${num(v)}`)].join(', ');
  const data = Object.fromEntries(list.map(({ info }) => [info.name, { short: info.short, verdict: info.verdict, abroad: info.abroad, company: companyHtml(info), ai: aiHtml(info), site: info.site, tie: info.tie, dots: info.dots, sms: info.sms, todo: info.todo, slug: slugs[info.name], q: questions.flatMap((q, i) => (q.names[info.name] ? [i] : [])) }]));
  // 질문 글은 AI에게 실제로 물은 말이라 data-check로 표시하고, 스크립트 자료에는 싣지 않는다
  const qitems = questions.map((q) => `<li data-check="question"><a href="q-${q.slug}.html">${esc(q.text)}</a></li>`);
  const askedList = (pick && data[pick.name].q.map((i) => qitems[i]).join('')) || '<li>이번 주에는 없어요.</li>';
  const many = `${md(s.week)} 주 AI 답의 추천 이름 ${s.names.length}개`;
  const find = `<form class="find js-only" action="./" role="search" id="find"><input class="field" id="q" name="q" type="search" autocomplete="off" required maxlength="40" aria-label="견적 받은 업체 이름" placeholder="견적 받은 업체 이름"><button class="btn line">확인</button></form>`;
  const title = pick ? `<h1 id="verdict" class="name" aria-live="polite"><span>${esc(pick.short)}</span>${pick.verdict}</h1>`
    : '<h1 id="verdict" class="task" aria-live="polite">어느 업체의<br>견적을 받았나요?</h1>';
  return `<p class="brand"><a href="../">${APP}</a></p>
${pick ? `${find}\n${title}\n<p class="abroad" id="abroad"${pick.abroad ? '' : ' hidden'}>${esc(pick.abroad)}</p>\n<p class="todo" id="todo">${pick.todo}</p>` : `${title}\n${find}`}
<div class="card" id="near" hidden></div>
<div id="result"${pick ? ` data-n="${esc(pick.name)}"` : ' hidden'}>
<section class="part" id="company"><h2>회사 안내를 줄인 말</h2><div id="said">${pick ? companyHtml(pick) : ''}</div></section>
<div class="card send">
<h2>업체에 보낼 문자</h2>
<p class="sms" id="sms" aria-live="polite">${esc(pick?.sms ?? '')}</p>
<button class="btn cta js-only" type="button" id="copy" data-check="primary" data-label="문자 복사">문자 복사</button>
<div class="row"><a class="btn line" id="open" href="${esc(smsHref(pick?.sms ?? ''))}">문자 앱</a><button class="btn line js-only" type="button" id="keep">목록에 담기</button></div>
</div>
<section class="part" id="pick"><h2>AI가 추천한 수</h2><div id="ai">${pick ? aiHtml(pick) : ''}</div>
<p class="tie" id="tie"${pick?.tie ? '' : ' hidden'} aria-live="polite">${pick?.tie ?? ''}</p>
<details id="how"><summary>어떻게 센 수인지 보기</summary>
<p class="site" id="site"${pick?.site ? '' : ' hidden'}>${pick?.site ?? ''}</p>
${askedLine(questions)}${qitems.length ? `\n<div class="js-only" id="asked"${pick ? '' : ' hidden'}><h3>이번 주 이 이름을 추천한 질문</h3><ul id="askedlist">${askedList}</ul><ul id="qtext" hidden>${qitems.join('')}</ul></div>` : ''}
<p class="small">저장해 둔 답을 보여 드려요.</p>
<p class="links"><a href="all.html">질문·셈 방법</a></p>
</details>
</section>
<section class="js-only" id="mine" hidden><h2>내 견적 확인 목록 <span id="count"></span></h2><ul id="kept"></ul><p id="nostore" hidden>이 기기에는 저장이 안 돼요. 창을 닫으면 목록이 사라져요.</p></section>
<div class="js-only" id="passbook">
<h2>AI가 추천한 주는 칠한 칸</h2>
<ul class="book" id="book">${pick ? dotsHtml(s, pick.dots) : ''}</ul>
<p class="small">칸은 왼쪽부터 ${s.dotWeeks.map(md).join('\u00a0· ')} 주</p>
</div>
</div>
<details id="others"${pick ? '' : ' open'}><summary>${many}</summary>
<div class="js-only"><p class="small">가나다순이에요. 순위가 아니에요.</p>
<ul class="wall" aria-label="${many}">
${rows}
</ul></div>
<div class="nojs"><ul class="plain">${plain}</ul></div>
<div id="more"><h3>추천 이름 ${s.names.length}개 중 ${num(s.linked.names)}개가 이어 준다고 적은 곳</h3>
<p>AI가 추천한 이름 가운데 여기서 모아 본 것이에요. ${md(s.week)} 주 추천 ${num(s.thisWeek.slots)}번 중 <b>${num(s.thisWeek.coSlots)}번</b>이 이어 준다고 적은 회사였어요.</p>
<p>${kinds}</p>
<p>이름 ${s.names.length}개는 회사 ${num(s.linked.allCompanies)}곳, ${md(s.week)} 주 이름은 ${num(s.thisWeek.distinct)}개.</p>
</div>
</details>
<footer>
${sourceLine(`${md(s.week)} 주`, due(s))}
${LATE}
<p>겹쳐 센 건 이 서비스예요. 허가와 보험은 확인하지 않았어요. ${LIMIT}</p>
<p class="links"><a href="${esc(NOTICE)}" rel="noreferrer">소비자원 안내</a><a href="${CATALOG}" rel="noreferrer">GenRank 목록</a></p>
</footer>
<script type="application/json" id="data">${json({ ais: s.dotAis, names: data, seen, same, week: md(s.week), span: span(s), ask: smsOf(''), todo: todoOf(), notGood: NOTGOOD, ties: s.names.flatMap((n) => n.tie?.prefixes ?? []) })}</script>`;
}

export function homeMeta(moving) {
  const s = checkScreen(moving), b = s.broker;
  const fact = b.cites
    ? `${span(s)} AI 추천 이사 답의 출처 ${num(s.cites)}번 가운데 ${num(b.cites)}번(${pct(b.share)})이 추천 이름 속 중개 회사 ${b.companies.length}곳의 홈페이지.`
    : `${span(s)} AI 추천 이사 답의 출처 ${num(s.cites)}번에 추천 이름 속 중개 회사 홈페이지는 0번.`;
  return { title: SHARE_ALT, desc: `${fact} 이름을 눌러 나르는 곳인지 확인해요.` };
}

export function namesMeta(moving) {
  const s = checkScreen(moving);
  return {
    title: `그 이름은 나르는 곳인가 · ${APP}`,
    desc: `${md(s.week)} 주 AI 추천 이사 이름 ${s.names.length}개 중 ${s.linked.names}개가 이어 준다고 적은 곳. 회사 안내를 줄인 말과 ${s.dotWeeks.length}주 추천 칸을 보고, 업체에 보낼 문자를 복사해요.`,
  };
}
