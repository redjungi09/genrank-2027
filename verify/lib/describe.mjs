// V76 검색과 공유에 나가는 설명(감사 235번). 화면의 두 줄을 이어 붙이다 "아니에요.."와 줄바꿈이 검색 설명에 들어간 적이 있다.
// 배포 폴더의 HTML을 하나도 빼지 않고 본다(404 포함). 부호로 적은 줄바꿈(&#10;)도 풀어서 본다
import fs from 'node:fs';
import path from 'node:path';
import { parse } from 'node-html-parser';
import { Missing, read, walk } from './checks.mjs';

const TAGS = { description: '검색 설명', 'og:description': '공유 설명', 'twitter:description': '공유 설명(twitter)', 'og:title': '공유 제목', 'twitter:title': '공유 제목(twitter)', 'og:image:alt': '공유 그림 설명' }, MUST = ['description', 'og:description'];
// 줄임표(...)는 겹마침표가 아니다. 물음표나 느낌표 바로 뒤의 마침표는 겹친 것이다
export function untidy(t) {
  const at = (m) => `"${t.slice(Math.max(0, m.index - 12), m.index + m[0].length + 6).replace(/\s+/g, ' ').trim()}"`, dots = t.match(/(?<!\.)\.\s*\.(?!\.)|[?!。]\s*\.(?!\.)|。\s*。/), line = t.match(/[\r\n\u2028\u2029]/);
  return [...(dots ? [`마침표가 겹침 ${at(dots)}`] : []), ...(line ? [`줄바꿈이 들어 있음 ${at(line)}`] : [])];
}
export function v76(c) {
  const files = fs.existsSync(c.dist) ? walk(c.dist).filter((f) => f.endsWith('.html')).sort() : []; if (!files.length) throw new Missing('배포 폴더(dist)에 HTML 없음');
  const bad = []; let n = 0;
  for (const f of files) {
    const u = `/${path.relative(c.dist, f).replaceAll('\\', '/')}`, h = parse(read(f)), got = h.querySelectorAll('meta').map((m) => [m.getAttribute('name') ?? m.getAttribute('property') ?? '', m.getAttribute('content') ?? '']).filter(([k]) => TAGS[k]);
    for (const k of MUST) if (!got.some(([x, v]) => x === k && v.trim())) bad.push(`${u}: ${TAGS[k]}이 없음`);
    for (const [k, v] of [...got.map(([k, v]) => [TAGS[k], v]), ['제목', (h.querySelector('title')?.text ?? '').trim()]]) { n++; bad.push(...untidy(v).map((m) => `${u}: ${k}에 ${m}`)); }
  }
  c.note = `HTML ${files.length}개의 설명과 제목 ${n}개`; return bad;
}
