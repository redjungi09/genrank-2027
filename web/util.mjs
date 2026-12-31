export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const md = (week) => `${Number(week.slice(5, 7))}/${Number(week.slice(8, 10))}`;
export const addDays = (day, n) => new Date(Date.parse(day) + n * 86400000).toISOString().slice(0, 10);
export const nextWeek = (week) => addDays(week, 7);
// 한 주의 답은 다음 날인 월요일 갱신에서 올라온다(deploy/README.md)
export const updateDay = (week) => `${md(addDays(week, 1))}(월)`;
// data/links.json에 주소가 있을 때만 링크를 단다. 없는 주소는 만들지 않는다
export const source = (link, label, cls = 'src') => (link ? ` <a class="${cls}" href="${esc(link.url)}">${label} ↗</a>` : '');
export const countOf = (x) => (x?.asked ? `${x.asked}번 중 ${x.recommended}번` : '측정 없음');
// 횟수는 GenRank의 이름 하나만 센다(감사 52, 53, 60~62번). 긴 말은 통장 맨 위 횟수 밑에 한 번만 적는다
export const SCOPE = '이 이름만 셉니다(같은 회사의 다른 이름은 제외).';
// 맨 아래 단서. 화면과 공유 그림이 같은 말을 쓴다
export const LIMIT = 'AI 추천 기록일 뿐, 잘 팔리거나 좋다는 뜻은 아닙니다.';
