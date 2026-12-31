// 가짜 결과물의 화면. 제품 화면이 아니다. 값은 모두 "예시 데이터"다. 가짜 저장소의 scripts/build.mjs도 이 파일로 화면을 다시 만든다.
import { NEWNAME } from './appname.mjs';
import { agree, agreeHolds, alone, md, past, turned } from './past.mjs';

export const J = (x) => JSON.stringify(x, null, 1) + '\n';
const markText = (m) => { const [k, v] = m.split(':'); return { ai_added: `새 AI ${v}`, ai_removed: `없어진 AI ${v}`, question_added: `새 질문 ${v}`, question_removed: `없어진 질문 ${v}`, method_changed: `측정 방식 ${v?.replace('>', '에서 ')}`, gap: `${v}주 전과 비교` }[k]; };
// 여기에 쓴 색, 크기, 간격은 모두 DOCS의 design.md에 있다
const CSS = `body{font:1rem/1.6 system-ui,sans-serif;margin:0 auto;padding:16px;max-width:640px;color:#1b1b1b;background:#fff;overflow-wrap:anywhere}h1{font-size:1.75rem;margin:0 0 16px;line-height:1.3}h2{font-size:1.25rem;margin:24px 0 8px}p{margin:0 0 12px}ul{margin:0 0 16px;padding:0 0 0 20px}li{margin:0 0 8px}small{font-size:.875rem;color:#4a5a4a}button,a.big{min-height:44px;min-width:44px;font:inherit;padding:8px 12px;color:#1b1b1b;background:#eef3ee;border:1px solid #557055;border-radius:8px}a.big{display:inline-block;box-sizing:border-box}a{color:#075e38}a.main{color:#fff;background:#075e38}button.send{color:#075e38;background:#fff;border:2px solid #075e38}input{font:inherit;box-sizing:border-box;width:100%;min-height:44px;padding:8px 12px;border:1px solid #557055;border-radius:8px;background:#fff;color:#1b1b1b}table{width:100%;border-collapse:collapse}th,td{padding:4px;border-bottom:1px solid #557055;text-align:left}svg{display:block;width:100%;height:auto}.err{color:#9b1c1c}.g{display:grid;gap:8px}[data-check=glass]{text-align:left}`;
const JS = `const Q=new URLSearchParams(location.search).get('week'),W=[...document.querySelectorAll('[data-check=week]')];let i=W.findIndex(w=>w.dataset.week===Q);if(i<0){i=W.length-1;document.querySelector('.nowak').hidden=!Q}
function show(k){if(k<0||k>=W.length)return;i=k;W.forEach((w,j)=>w.hidden=j!==i);history.replaceState(null,'','?week='+W[i].dataset.week)}
document.querySelector('[data-check=prev-week]').onclick=()=>show(i-1);document.querySelector('[data-check=next-week]').onclick=()=>show(i+1);
addEventListener('keydown',e=>{if(e.key==='ArrowLeft')show(i-1);if(e.key==='ArrowRight')show(i+1)});
document.querySelectorAll('[data-check=glass]').forEach(b=>b.onclick=()=>{const d=b.nextElementSibling;d.hidden=!d.hidden;b.setAttribute('aria-expanded',String(!d.hidden))});document.querySelectorAll('.send').forEach(b=>b.onclick=()=>navigator.clipboard?.writeText(location.href).catch(()=>{}));show(i);`;
// 마지막 주에서 9일이 지나면 늦었다고 알리고 지난 약속을 감춘다
const TARDY = `if(Date.now()-Date.parse(document.body.dataset.latest)>9*864e5){document.querySelector('.late').hidden=false;document.querySelectorAll('.due').forEach(e=>e.hidden=true)}`;
const LATE = '<p class="err late" hidden>새 측정 주가 아직 올라오지 않았습니다. 갱신은 매주 월요일입니다.</p>', due = (week) => `<p class="due">다음 주 결과는 ${md(new Date(Date.parse(week) + 8 * 864e5).toISOString().slice(0, 10))}에 올라올 예정입니다.</p>`, dated = (html, week) => html.replace('<body>', `<body data-latest="${week}">`);
const FIND = `const q=document.querySelector('#q'),L=[...document.querySelectorAll('[data-find]')],plain=s=>s.toLowerCase().replace(/\\s+/g,'');
q.addEventListener('input',()=>{const t=plain(q.value),hit=L.filter(l=>l.dataset.find.split('|').some(x=>plain(x).includes(t)));L.forEach(l=>l.hidden=hit.length>0&&!hit.includes(l));document.querySelector('.miss').hidden=hit.length>0});`;
const head = (title, desc) => `<!doctype html>\n<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><meta name="description" content="${desc}"><meta property="og:title" content="${title}"><meta property="og:description" content="${desc}"><style>${CSS}</style></head><body>`;
export const OURS = '판정 문장은 GenRank.com의 자료로 이 서비스가 계산한 것입니다. GenRank.com이 판정한 것이 아닙니다.';
export const WHOLINE = '브랜드 마케팅 담당자가 월요일 아침에 보고할지 기다릴지 정하는 화면입니다.';

// 장부: 합계 줄, 지난 판정 줄, 주별 표
function bookHtml(x, led, i) {
  const upto = led.weeks.slice(0, i + 1), now = led.weeks[i], seg = upto.filter((w) => w.segment === now.segment), rows = [];
  for (const w of seg) if (w.total.line === 2) rows.push(`<li>합계 ${md(w.week)} 주에 기준을 넘음</li>`); else if (w.total.line === 4) rows.push(`<li>합계 ${md(w.week)} 주에 되돌아감</li>`);
  for (const { id, name } of x.ais) { let from = null; for (const w of upto) { const s = w.ais[id]?.state; if (w.opening) from = null; if (s === '확인 중') from = w.week; else if (from && ['이어짐', '되돌아감', '알 수 없음'].includes(s)) { rows.push(`<li>${name} ${md(from)} 주 확인 중 → ${md(w.week)} 주 ${s}</li>`); from = null; } } if (from) rows.push(`<li>${name} ${md(from)} 주 확인 중</li>`); }
  return `<ul class="book"><li>합계 ${seg.map((w) => `${md(w.week)} 주 ${w.asked}번 중 ${w.balance}번`).join(' · ')}</li>${rows.join('')}</ul>
<table><tr><th>주</th><th>새로 나옴</th><th>빠짐</th><th>나온 수</th></tr>${upto.map((w) => `<tr><th>${md(w.week)} 주</th>${w.opening ? '<td colspan="2">첫 기록</td>' : `<td>${w.deposit}</td><td>${w.withdraw}</td>`}<td>${w.balance} <small>/${w.asked}</small></td></tr>`).join('')}</table>`;
}
const loneText = (k, n) => (!k ? 'AI 한 곳만 한 추천은 없습니다' : k < n ? `이 가운데 AI 한 곳만 한 것은 ${k}번입니다` : k === 1 ? '이 1번은 AI 한 곳만 한 추천입니다' : `${k}번 모두 AI 한 곳만 한 추천입니다`);
// 판정 전(첫 줄 1번)인 주만 횟수가 판정 문장 위에 온다(결정 0014)
const headline = (w) => `<p data-check="headline">${w.total.text}</p>`, was = (led, w) => { const y = led.weeks.find((x) => x.week === w.comparedTo); return y ? `<p>${md(y.week)} 주에는 ${y.asked}번 물어 ${y.balance}번</p>\n` : ''; };
// rec이 null이면 "지어낸 예시" 화면이다. 갱신되지 않으므로 다음 날짜를 약속하지 않는다
export function pageHtml(x, led, rec, note = '예시 데이터. 우리가 센 값입니다.') {
  const b = x.bankbook, last = led.weeks.at(-1), nm = Object.fromEntries(x.ais.map((a) => [a.id, a.name]));
  const wk = led.weeks.map((w, i) => `<section data-check="week" data-week="${w.week}"><h2>${w.week} 주</h2>
${w.total.line === 1 ? '' : `${headline(w)}\n`}<p><span data-check="balance">${w.asked}번 물어 ${w.balance}번</span> <small>이 이름만 셉니다</small></p>
${w.marks.some((m) => m.startsWith('method_changed:')) ? '<p>측정 방식이 바뀐 주입니다</p>\n' : ''}<p data-check="alone">${loneText(alone(x.weeks[i].cells), w.balance)}</p>
${was(led, w)}<p data-check="flow">${w.opening ? '첫 기록' : `${md(w.comparedTo)} 주보다 새로 나옴 ${w.deposit} 빠짐 ${w.withdraw} 새로 측정된 추천 ${w.newlyMeasured} 측정이 빠진 추천 ${w.droppedMeasured}`} 측정 없음 ${w.unmeasured}칸</p>
${w.total.line === 1 ? `${headline(w)}\n` : ''}<p><button class="send">이 주 주소 보내기</button></p>
${rec && w === last && w.deposit ? `<p>지난 기록, ${md(rec.from)} 주에서 ${md(rec.to)} 주: <span data-check="past-new">전주에는 없던 추천 ${rec.fresh[0]}건 중 ${rec.fresh[1]}건이 남음</span>, <span data-check="past-kept">이어진 추천 ${rec.kept[0]}건 중 ${rec.kept[1]}건이 남음</span></p>\n` : ''}${w.asked && !w.balance ? '<p>이 주에는 어느 AI의 답에도 이 브랜드가 나오지 않았습니다.</p>\n' : ''}${w.marks.map((m) => `<p data-check="mark">${markText(m)}</p>`).join('')}<div class="g">${Object.entries(w.ais).map(([a, s]) => `<div><button data-check="glass" data-ai="${a}" aria-expanded="false">${nm[a]} ${s.asked ? `${s.asked}번 중 ${s.recommended}번` : '측정 없음'} ${s.state ?? '첫 기록'}</button><div data-check="detail" data-ai="${a}" hidden>${nm[a]}: 이 이름만, 질문마다 추천 여부</div></div>`).join('')}</div>
${bookHtml(x, led, i)}${w.opening ? '' : '\n<h2>바뀐 질문</h2><p class="near">이 이름만 셉니다</p>'}</section>`).join('\n');
  return `${dated(head(`${b.brand} AI 추천 통장: ${last.week} 주`, `${b.brand} AI 추천 통장. ${last.week} 주에 ${last.asked}번 물어 ${last.balance}번 추천`), last.week)}<main><h1>${b.brand} AI 추천 통장</h1><p>${note}</p><p>${WHOLINE}</p>
${LATE}
<p class="err nowak" hidden>주소에 적힌 주의 기록이 없어 다른 주를 보여 줍니다.</p>
<p><button data-check="prev-week">이전 주</button> <button data-check="next-week">다음 주</button></p>
${wk}
<h2>질문</h2><ul>${x.questions.map((q) => `<li data-check="question">${q.text}</li>`).join('')}</ul>${rec === null ? '' : due(last.week)}</main>
<footer data-check="source"><p>출처: GenRank.com, 측정 주 ${last.week}. Source: GenRank.com</p><p>${OURS}</p><p>작은 변화는 놓칠 수 있습니다.</p><p><a class="big main" href="https://genrank.com/">질문 원문 보기</a> <a class="big" href="/">다른 통장</a></p></footer><script>${JS}${TARDY}</script></body></html>\n`;
}
const PIC = `<svg role="img" aria-label="잔 여섯 개 가운데 두 개만 차 있는 그림" viewBox="0 0 320 120">${[0, 1, 2, 3, 4, 5].map((i) => `<rect x="${8 + i * 52}" y="20" width="40" height="80" stroke="#075e38" fill="${i < 2 ? '#075e38' : '#fff'}"/>`).join('')}</svg>`;
// 맨 위: 조건이 맞으면 함께 추천한 AI 수의 비교, 아니면 가장 많이 바뀐 브랜드, 그것도 없으면 숫자 없는 문장(결정 0016)
const cells = (what, [n, k]) => `<svg role="img" aria-label="${what}: ${n}칸 가운데 ${k}칸이 비었습니다." viewBox="0 0 ${n * 4} 40">${Array.from({ length: n }, (_, i) => `<rect class="c-${i < n - k ? 'stay' : 'gone'}" x="${i * 4}" y="0" width="3" height="40" stroke="#075e38" fill="${i < n - k ? '#075e38' : '#fff'}"/>`).join('')}</svg>`;
const changed = (a, z) => (a.method === z.method ? '' : `<p>측정 방식 바뀜(${a.method} → ${z.method})</p>`);
// 측정 방식의 앞자리가 바뀐 주: 다시 견주는 때와 지난 결과(감사 42번)
const lastHtml = (T) => { const L = T?.last; return !T ? '' : `<p data-check="next-compare">${md(T.now)} 주부터 새 방식으로 쟀습니다(${T.methods.join(', ')}).<span class="due" data-due> 빠르면 ${md(new Date(Date.parse(T.now) + 8 * 864e5).toISOString().slice(0, 10))}부터 다시 견줍니다.</span></p>${L ? `<section data-check="last-compare" data-from="${L.from}" data-to="${L.to}"><h2>지난 결과: ${md(L.from)} 주 → ${md(L.to)} 주</h2><p>이번 주 수가 아닙니다. AI ${L.ais}곳, 브랜드 ${L.brands}개, 질문 ${L.questions}개.</p><p data-check="last-one">AI 한 곳만 추천 ${L.one[0]}건 중 ${L.one[1]}건 빠짐</p>${cells('AI 한 곳만', L.one)}<p data-check="last-four">AI 4곳 이상이 추천 ${L.four[0]}건 중 ${L.four[1]}건 빠짐</p>${cells('4곳 이상', L.four)}</section><p data-check="last-how">세는 법: ${md(L.from)} 주의 추천을 ${md(L.to)} 주에 다시 봤습니다.${L.methods.map((m) => ` 측정 방식 번호가 다릅니다(${m}).`).join('')}</p>` : ''}`; };
export function topHtml(bs, leds, names) {
  const A = agree(bs, (k) => names[k]?.hide), { one, four } = A;
  if (agreeHolds(A)) return `<section data-check="agree"><h1>AI 한 곳만 한 추천 ${one[0]}건, 일주일 뒤 ${one[1]}건이 빠졌습니다</h1><p>4곳 이상이 함께한 추천은 ${four[0]}건 중 ${four[1]}건</p><p>AI ${A.ais}곳 · ${md(A.from)} 주 → ${md(A.to)} 주 · 브랜드 ${A.brands}개, 질문 ${A.questions}개</p><p data-check="agree-one">AI 한 곳만 ${one[0]}건 중 ${one[1]}건 빠짐</p>${cells('AI 한 곳만', one)}<p data-check="agree-four">4곳 이상 ${four[0]}건 중 ${four[1]}건 빠짐</p>${cells('4곳 이상', four)}</section><p data-check="agree-how">세는 법: ${md(A.from)} 주의 추천을 ${md(A.to)} 주에 다시 봤습니다.${A.methods.map((m) => ` 측정 방식 번호가 다릅니다(${m}).`).join('')}</p>`;
  const can = bs.map((b, i) => ({ b, y: leds[i].weeks.at(-2), w: leds[i].weeks.at(-1) })).filter(({ b, y, w }) => !names[b.bankbook.slug]?.hide && y && w.week === A.to && !w.opening && w.asked === y.asked && !w.unmeasured && !y.unmeasured && w.deposit + w.withdraw).sort((p, q) => q.w.deposit + q.w.withdraw - p.w.deposit - p.w.withdraw)[0];
  if (!can) return `<h1>지난주와 견줄 결과가 없습니다</h1>${lastHtml(turned(bs, (k) => names[k]?.hide))}`;
  const d = can.w.balance - can.y.balance; return `<h1>${can.b.bankbook.brand}, AI 추천${d ? `이 ${can.w.gapWeeks === 1 ? '한 주' : `${can.w.gapWeeks}주`} 사이 ${Math.abs(d)}번 ${d > 0 ? '늘었습니다' : '줄었습니다'}` : ' 횟수는 같은데 나온 질문이 바뀌었습니다'}</h1>${changed(...can.b.weeks.slice(-2))}`;
}
const homeHtml = (bs, names, week, top) => `${dated(head(`${NEWNAME}: AI 추천 예시`, '예시 데이터로 만든 AI 추천 통장 목록'), week)}<main>${top}<p>예시 데이터</p>${LATE}${PIC}<p><label for="q">브랜드 찾기</label> <input id="q" type="search"></p><p class="err miss" hidden>찾는 이름의 통장이 없습니다. 아래에서 고르세요.</p><ul>${bs.map((x) => { const b = x.bankbook, n = names[b.slug] ?? {}; return `<li data-find="${[b.brand, ...(n.aliases ?? []), ...(n.maker ?? [])].join('|')}"><a class="big" data-check="pick" href="/b/${b.slug}/">${b.brand}</a></li>`; }).join('')}</ul>${due(week)}</main><footer><p>${NEWNAME}</p><p>출처: GenRank.com. Source: GenRank.com</p></footer><script>${FIND}${TARDY}</script></body></html>\n`;
const lostHtml = () => `${head('없는 주소: AI 추천 예시', '찾는 화면이 없을 때 나오는 예시 화면')}<main><h1>이 주소에는 화면이 없습니다</h1><p>예시 데이터</p><p><a class="big" href="/">첫 화면으로 가기</a></p></main></body></html>\n`;

// 칸 파일과 장부에서 배포 폴더의 파일을 만든다
export function siteFiles(bs, leds, names = {}) {
  const F = {}, rec = past(bs).findLast((r) => r.fresh[0]);
  bs.forEach((b, i) => { F[`b/${b.bankbook.slug}/index.html`] = pageHtml(b, leds[i], rec); });
  F['index.html'] = homeHtml(bs, names, bs.map((b) => b.weeks.at(-1).week).sort().at(-1), topHtml(bs, leds, names)); F['404.html'] = lostHtml();
  F['pages.json'] = J({ schema: 'pages/1', home: '/', pages: bs.map((b) => ({ url: `/b/${b.bankbook.slug}/`, slug: b.bankbook.slug })) });
  F['sitemap.xml'] = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${['/', ...bs.filter((b) => !names[b.bankbook.slug]?.hide).map((b) => `/b/${b.bankbook.slug}/`)].map((u) => `<url><loc>https://example.invalid/genrank${u}</loc></url>`).join('\n')}\n</urlset>\n`;
  return F;
}
// twist: 다시 만든 화면만 틀리게 할 때 쓰는 함수의 글. (글, 파일 이름) => 글
export const buildJs = (url, twist = '(t)=>t') => `import fs from 'node:fs';import path from 'node:path';import {siteFiles} from '${url}';
const all=(d)=>fs.readdirSync(d).sort().map(f=>JSON.parse(fs.readFileSync(d+'/'+f,'utf8'))),twist=${twist};
const at=(b)=>['ga','na','da'].indexOf(b.bankbook.slug),bs=all('data/cells').sort((a,b)=>at(a)-at(b)),by=new Map(all('data/ledger').map(l=>[l.slug,l])),names=JSON.parse(fs.readFileSync('data/names.json','utf8')).bankbooks;
for(const [f,t] of Object.entries(siteFiles(bs,bs.map(b=>by.get(b.bankbook.slug)),names))){const p='dist/'+f;fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,twist(t,f))}\n`;

export const DOCS = {
  'design/brief.md': `# 브리프(예시)

- 사용자: 예시 회사의 마케팅 담당자. 월요일 아침 회의 5분 전, 휴대폰으로 연다
- 목적: 이 앱은 마케팅 담당자가 지난주와 달라진 추천을 보고할지 정하게 하려고 만든다
- 핵심 화면: 통장. 여기에서 이번 주 판정 문장을 읽는다
- 정보 우선순위:
  1. 이번 주 판정 문장
  2. 물은 횟수와 추천 횟수
  3. AI마다의 횟수
  숨길 것: 세는 방법의 설명
- 실제 데이터: 보통 "예시 브랜드 ga", 긴 값 "아주긴이름을가진예시브랜드", 빈 값 "측정 없음"
- 플랫폼: 웹, 폭 360px과 1280px
- 하지 않을 것: 로그인, 알림
`,
  'design/references.md': `# 레퍼런스(예시)

${[['예시 은행 앱, 거래 내역', '잔액 글자를 화면에서 가장 크게 맨 위에 둔 것', '열자마자 답을 읽는다', '아래쪽 광고 줄'], ['예시 가계부 앱, 월별 화면', '줄 사이 간격 12px과 오른쪽에 맞춘 숫자', '숫자를 위아래로 견주기 쉽다', '분류마다 다른 색'], ['예시 날씨 앱, 주간 화면', '이전 주와 다음 주 버튼을 제목 바로 아래에 둔 것', '엄지로 넘길 수 있다', '움직이는 배경']].map(([a, b, c, d]) => `- 출처: ${a}\n- 가져올 것: ${b}\n- 왜 통하는가: ${c}\n- 가져오지 않을 것: ${d}\n`).join('\n')}`,
  'design/flow.md': `# 흐름(예시)

첫 화면 → 통장

${['첫 화면', '통장'].map((x) => `## ${x}\n\n- 가장 중요한 것: ${x === '통장' ? '이번 주 판정 문장' : '브랜드 찾기'}\n- 주요 행동: ${x === '통장' ? '이 주 주소 보내기' : '브랜드 고르기'}\n- 기본: 자료가 있는 화면\n- 로딩: 불러오는 것이 없어 생기지 않음\n- 빈 화면: 찾은 것이 없다는 글과 목록\n- 오류: 없는 주소라는 글과 첫 화면으로 가는 버튼\n- 데이터가 아주 많을 때: 100개까지 세로로 이어짐\n`).join('\n')}`,
  'design/design.md': `# 디자인 값(예시)

## 색
- 배경: #fff
- 본문: #1b1b1b
- 보조: #4a5a4a
- 구분선: #557055
- 강조: #075e38
- 오류: #9b1c1c
- 성공: #075e38
- 버튼 바탕: #eef3ee
- 이유: 흰 바탕에서 글자 대비가 4.5:1을 넘는 색만 골랐다

## 강조색을 쓰는 곳
- 링크, 주요 버튼 하나, 찬 잔

## 글꼴
- 운영체제 글꼴, 굵기 400과 700
- 이유: 내려받는 글꼴이 없어 느린 휴대폰에서도 바로 뜬다

## 글자 크기
- 14px, 16px, 20px, 28px
- 이유: 판정 문장과 제목을 크기만으로 구분한다

## 간격
- 4px, 8px, 12px, 16px, 20px, 24px
- 이유: 묶음 안은 12px 이하, 묶음 사이는 24px로 나눈다

## 모서리
- 8px
- 이유: 누르는 것에만 둥근 모서리를 준다

## 구분 방법
- 선을 쓴다. 그림자는 쓰지 않는다

## 문구 말투
- "기다리세요", "다음 주에 다시 보세요", "찾는 이름의 통장이 없습니다"
`,
};
