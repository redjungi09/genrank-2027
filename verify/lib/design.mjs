// 화면을 만든 뒤 보는 일곱 가지 가운데 V13(axe), V14(360px, 44px)에 없던 것. 기준과 까닭은 verify/README.md 9장.
// 기계가 정할 수 없는 항목은 통과로 치지 않는다. HUMAN과 c.human에 모아 "사람 확인 필요, 미확인"으로만 적는다.
import fs from 'node:fs';
import path from 'node:path';
import { Missing, copyProject, drop, read, run, squash, walk } from './checks.mjs';
import { openSite } from './browser.mjs';
import { APPNAMES } from './appname.mjs';

export const SHOTS = 'verify/.shots';
export const HUMAN = [
  `흐리게 해도 우선순위 1번이 가장 먼저 보임 (볼 그림: ${SHOTS}/*-흐림.png)`,
  `앱 이름을 가려도 무슨 앱인지 앎 (볼 그림: ${SHOTS}/*-이름가림.png)`,
  '강조한 버튼이 그 화면의 주요 행동과 같음 (design/flow.md와 견줌)',
  '지워도 목적 달성에 문제없는 화면이 남아 있지 않음 (design/flow.md)',
  '레퍼런스가 실제 출시된 앱 화면이고, 직접 열어 봤고, 같은 분야 2개와 다른 분야 1개 이상 (design/references.md)',
  '상태 안내와 이유 문장의 뜻이 맞음. 기계는 글이 있는지만 봄',
];
// 첫 화면, 통장 목록, 이름 화면. 목록을 첫 화면이 아닌 곳에 두면 pages.json의 list에 적는다. 안 적으면 첫 화면이 목록이다
export const HOME = (c) => c.pages.home ?? '/', LIST = (c) => c.pages.list ?? HOME(c), NAMES = (c) => c.pages.names ?? null, MORE = (c) => [...new Set([LIST(c), NAMES(c)])].filter((u) => u && u !== HOME(c)), PHONE = { viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true };
export const NOWHERE = '없는브랜드zzqx', SEARCH = 'input[type=search]:visible,input[type=text]:visible,input:not([type]):visible';
export const site = (f) => async (c) => { c.pages; const s = await openSite(c.dist); try { return await f(c, s); } finally { await s.close(); } };
export const lines = (p) => p.evaluate(() => document.body.innerText.split('\n').map((x) => x.trim()).filter(Boolean));
export const fresh = (now, before) => { const b = new Set(before); return now.filter((x) => !b.has(x)); };
export const type = async (p, t) => { await p.locator(SEARCH).first().fill(t); await p.waitForTimeout(150); };
export const openAll = async (p) => {
  await p.evaluate(() => document.querySelectorAll('details').forEach((d) => { d.open = true; }));
  const g = p.locator('[data-check=glass]:visible').first(); if (await g.count()) { await g.evaluate((e) => e.click()); await p.waitForTimeout(500); } // 펼치기만 한다. 정말 눌리는지는 V15, V16이 본다. 손가락 누름은 화면을 여럿 열면 가끔 멈춘다
};
// 화면마다 볼 상태. 찾기 칸이 없으면 찾기 상태는 뺀다.
// 이사의 안쪽 화면: 이름 쪽, 질문 쪽, 셈 방법 쪽과 이름 넣는 칸의 세 모습(아는 이름, 없는 이름, 비슷한 이름이 여럿)
const enter = (t) => async (q) => { await q.locator('#q').fill(t); await q.locator('#q').press('Enter'); await q.waitForTimeout(100); };
const inside = (c) => (c.inner.length < 3 ? [] : [
  ...[['이름쪽', /\/moving-[^/]+\.html$/], ['질문쪽', /\/q-[^/]+\.html$/], ['셈방법', /\/all\.html$/]].flatMap(([id, re]) => { const u = c.inner.find((x) => re.test(x)); return u ? [{ id, url: u }, { id: `${id}-펼침`, url: u, act: openAll }] : []; }),
  { id: '이름-없는이름', url: NAMES(c), act: enter(NOWHERE) }, { id: '이름-비슷한이름', url: NAMES(c), act: enter('이사') }, { id: '이름-담음', url: NAMES(c), act: async (q) => { await enter(NOWHERE)(q); await q.locator('#keep').click(); } },
]);
async function states(c, s) {
  if (c.only) { const q = await s.page(HOME(c)), tabs = await q.locator('button[aria-controls]:visible').count(); await q.context().close(); return [{ id: '첫화면', url: HOME(c) }, ...Array.from({ length: tabs }, (_, i) => ({ id: `첫화면-칸${i + 1}`, url: HOME(c), act: (p) => p.locator('button[aria-controls]:visible').nth(i).click() })), { id: '첫화면-빈칸', url: HOME(c), act: (p) => p.locator('form button:visible').first().click() }, { id: '이름', url: NAMES(c) }, { id: '이름-펼침', url: NAMES(c), act: async (p) => { await p.locator('[data-n]:visible').last().click(); await openAll(p); } }, ...inside(c), { id: '없는주소', url: '/no-such-page' }]; }
  const [a, ...rest] = c.pages.pages.slice(0, 3).map((x) => x.url), p = await s.page(LIST(c)), has = await p.locator(SEARCH).count(), at = LIST(c) === HOME(c) ? '첫화면' : '목록';
  const pick = has ? (await p.locator('[data-check=pick]').first().textContent({ timeout: 2000 }).catch(() => '')).trim().slice(0, 2) : ''; const q = await s.page(HOME(c)), tabs = MORE(c).length ? await q.locator('button[aria-controls]:visible').count() : 0; await q.context().close(); await p.context().close();
  return [
    { id: '첫화면', url: HOME(c) }, { id: '첫화면-펼침', url: HOME(c), act: openAll },
    ...(has ? [{ id: `${at}-찾음`, url: LIST(c), act: (q) => type(q, pick) }, { id: `${at}-못찾음`, url: LIST(c), act: (q) => type(q, NOWHERE) }] : []),
    // 첫 화면의 단추로 펴는 칸은 하나씩 편다. 이름 화면은 다른 이름을 고른 모습도 본다
    ...Array.from({ length: tabs }, (_, i) => ({ id: `첫화면-칸${i + 1}`, url: HOME(c), act: (q) => q.locator('button[aria-controls]:visible').nth(i).click() })),
    ...(LIST(c) === HOME(c) ? [] : [{ id: '목록', url: LIST(c) }, { id: '목록-펼침', url: LIST(c), act: openAll }]),
    ...(NAMES(c) ? [{ id: '이름', url: NAMES(c) }, { id: '이름-펼침', url: NAMES(c), act: async (q) => { await q.locator('[data-n]:visible').last().click(); await openAll(q); } }] : []),
    { id: '통장', url: a }, { id: '통장-펼침', url: a, act: openAll }, { id: '통장-없는주', url: `${a}?week=1999-01-03` }, ...rest.map((url, i) => ({ id: `통장${i + 2}`, url })),
    ...inside(c), { id: '없는주소', url: '/b/no-such-page/' },
  ];
}
// 화면 셋씩 함께 연다. 결과는 목록의 차례대로 돌려준다.
export async function each(list, f, n = 3) { const out = Array(list.length); let k = 0; await Promise.all(Array.from({ length: Math.min(n, list.length) }, async () => { while (k < list.length) { const i = k++; out[i] = await f(list[i], i); } })); return out; }
const visit = async (s, st, opt) => { const p = await s.page(st.url, opt); await st.act?.(p); return p; };
export const group = (list) => { const m = new Map(); for (const [k, v] of list) m.has(k) ? m.get(k).n++ : m.set(k, { v, n: 1 }); return [...m.values()].map(({ v, n }) => (n > 1 ? `${v} (같은 것 ${n}곳)` : v)); };

// ---------- V35 스크린샷 ----------
// 그림의 점 가운데 가장 많은 색과 다른 점의 비율. 거의 0이면 빈 그림이다.
const inkOf = (p, png) => p.evaluate(async (src) => {
  const i = new Image(); i.src = src; await i.decode(); const w = 200, h = Math.max(1, Math.min(2000, Math.round((i.height * w) / i.width))), k = document.createElement('canvas'); k.width = w; k.height = h;
  const x = k.getContext('2d'); x.drawImage(i, 0, 0, w, h); const d = x.getImageData(0, 0, w, h).data, m = new Map(); for (let j = 0; j < d.length; j += 4) { const c = (d[j] >> 4) * 256 + (d[j + 1] >> 4) * 16 + (d[j + 2] >> 4); m.set(c, (m.get(c) ?? 0) + 1); }
  return 1 - Math.max(...m.values()) / (w * h);
}, `data:image/png;base64,${png.toString('base64')}`);
// 보이는 글에서 앱 이름을 ■로 바꾼다. 이름이 태그로 나뉘어 있어도 찾게 글을 이어 놓고 본다. 돌려주는 것: 가린 곳의 수, 가린 뒤에도 남은 이름
const MASK = (names) => {
  const t = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, (x) => (x.parentElement?.closest('script,style,noscript,template') ? 2 : 1)), l = []; while (t.nextNode()) l.push(t.currentNode);
  const all = l.map((x) => x.data).join(''), hit = [...all.matchAll(new RegExp(names, 'g'))], out = all.split('');
  for (const m of hit) for (let i = m.index; i < m.index + m[0].length; i++) if (/\S/.test(all[i])) out[i] = '■';
  let i = 0; for (const x of l) { const n = x.data.length; x.data = out.slice(i, i + n).join(''); i += n; }
  return [hit.length, document.body.innerText.match(new RegExp(names))?.[0] ?? ''];
};
export const v35 = site(async (c, s) => {
  const dir = path.join(c.root, SHOTS), blank = await s.page(c.only ? '/404.html' : '/pages.json'); drop(dir); fs.mkdirSync(dir, { recursive: true }); let n = 0, named = 0;
  const blind = [], jobs = (await states(c, s)).flatMap((st) => [[st, 360, PHONE], [st, 1280, { viewport: { width: 1280, height: 800 } }]]);
  const bad = await each(jobs, async ([st, w, opt]) => {
    const p = await visit(s, st, opt), shot = async (tail) => { const f = `${st.id}-${w}${tail}.png`, png = await p.screenshot({ path: path.join(dir, f), fullPage: !tail, animations: 'disabled' }); n++; return [f, png]; };
    const [f, png] = await shot(''), ink = await inkOf(blank, png);
    if (w === 360 && ['첫화면', '통장'].includes(st.id)) {
      const [k, left] = await p.evaluate(MASK, APPNAMES); if (st.id === '첫화면') { named = k; if (!k) blind.push('첫화면: 앱 이름이 글로 없어 이름을 가린 그림이 가리지 않은 그림과 같음'); } if (left) blind.push(`${st.id}: 이름을 가린 뒤에도 "${left}"이(가) 보임`);
      await shot('-이름가림');
      await p.reload(); await p.addStyleTag({ content: 'html{filter:blur(6px)}' }); await shot('-흐림');
    }
    await p.context().close(); return ink < 0.002 ? [`${f}: 빈 그림. 바탕과 다른 점이 ${(ink * 100).toFixed(2)}%`] : [];
  });
  c.note = `${SHOTS}에 ${n}장. 첫 화면에서 가린 앱 이름 ${named}곳. 열어 보는 것은 사람 몫`; return [...bad.flat(), ...blind];
});

// ---------- V36 명도 대비 ----------
const CONTRAST = () => {
  const x = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true }), memo = {};
  const rgba = (s) => (memo[s] ??= (() => { x.clearRect(0, 0, 1, 1); x.fillStyle = s; x.fillRect(0, 0, 1, 1); const d = x.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; })());
  const over = (t, b) => [0, 1, 2].map((i) => t[i] * t[3] + b[i] * (1 - t[3])).concat(1);
  const lum = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ratio = (a, b) => { const [h, l] = [lum(a), lum(b)].sort((p, q) => q - p); return (h + 0.05) / (l + 0.05); };
  const hex = (c) => '#' + c.slice(0, 3).map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
  // 뒤에 깔린 바탕색. 그림이나 그라데이션이 끼면 null
  const ground = (e) => { const l = []; for (let n = e; n; n = n.parentElement) { const s = getComputedStyle(n); if (s.backgroundImage !== 'none') return null; const c = rgba(s.backgroundColor); if (c[3] > 0) l.push(c); if (c[3] === 1) break; } return l.reverse().reduce((b, t) => over(t, b), [255, 255, 255, 1]); };
  const faint = (e) => { let o = 1; for (let n = e; n; n = n.parentElement) o *= Number(getComputedStyle(n).opacity); return o; };
  const vis = (e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true }), off = (e) => e.closest('[disabled],[aria-disabled=true]');
  const who = (e) => `${e.tagName.toLowerCase()}${e.classList.length ? '.' + [...e.classList].join('.') : ''}`, say = (t) => `"${t.trim().replace(/\s+/g, ' ').slice(0, 16)}"`;
  const bad = [], blind = []; let texts = 0, edges = 0;
  const text = (e, color, t) => {
    const s = getComputedStyle(e), b = ground(e); if (!b) { blind.push(`${who(e)} ${say(t)}`); return; }
    const c = rgba(color), f = over([c[0], c[1], c[2], c[3] * faint(e)], b), r = ratio(f, b), px = parseFloat(s.fontSize), big = px >= 24 || (px >= 18.66 && Number(s.fontWeight) >= 700), want = big ? 3 : 4.5; texts++;
    if (r < want) bad.push([`t${hex(f)}${hex(b)}${who(e)}`, `글자 대비 ${r.toFixed(2)}:1, ${want}:1이어야 함. ${who(e)} ${say(t)} ${hex(f)} / ${hex(b)}`]);
  };
  for (const e of document.body.querySelectorAll('*')) {
    if (!vis(e) || e.closest('svg') || off(e) || ['SCRIPT', 'STYLE'].includes(e.tagName)) continue;
    const r = e.getBoundingClientRect(); if (r.width <= 2 || r.height <= 2) continue;
    const own = [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.data).join(' '); if (own.trim()) text(e, getComputedStyle(e).color, own);
    if (e.placeholder && !e.value) text(e, getComputedStyle(e, '::placeholder').color, e.placeholder);
  }
  // 경계: 네 변의 선이나 채운 색 가운데 하나가 바깥 바탕과 3:1이면 된다. 선도 채움도 없는 글자 버튼은 경계가 없어 재지 않는다.
  for (const e of document.querySelectorAll('button,a[href],select,textarea,summary,[role=button],input:not([type=hidden],[type=range],[type=checkbox],[type=radio])')) {
    if (!vis(e) || off(e)) continue; const out = ground(e.parentElement), s = getComputedStyle(e), own = rgba(s.backgroundColor);
    const sides = ['Top', 'Right', 'Bottom', 'Left'].filter((k) => parseFloat(s[`border${k}Width`]) > 0 && !['none', 'hidden'].includes(s[`border${k}Style`])).map((k) => rgba(s[`border${k}Color`])).filter((c) => c[3] > 0);
    if (sides.length < 4 && own[3] === 0) continue; if (!out) { blind.push(`${who(e)} 경계`); continue; }
    const fill = over(own, out), f = ratio(fill, out); if (sides.length < 4 && f < 1.02) continue;
    const line = sides.length === 4 ? Math.min(...sides.map((c) => ratio(over(c, fill), out))) : 0, r = Math.max(f, line); edges++;
    if (r < 3) bad.push([`e${who(e)}${hex(out)}${r.toFixed(2)}`, `버튼 경계 대비 ${r.toFixed(2)}:1, 3:1이어야 함. ${who(e)} ${say(e.innerText || e.getAttribute('aria-label') || e.placeholder || '')} 바깥 ${hex(out)}`]);
  }
  return { bad, blind, texts, edges };
};
export const v36 = site(async (c, s) => {
  let texts = 0, edges = 0; const blind = new Set();
  const all = (await each(await states(c, s), async (st) => { const p = await visit(s, st, PHONE), r = await p.evaluate(CONTRAST); texts += r.texts; edges += r.edges; r.blind.forEach((x) => blind.add(x)); await p.context().close(); return r.bad.map(([k, v]) => [k, `${st.id}: ${v}`]); })).flat();
  if (blind.size) c.human.push(`그림이나 그라데이션 위라 대비를 재지 못한 ${blind.size}곳: ${[...blind].slice(0, 3).join(', ')}`);
  c.note = `글자 ${texts}곳, 경계 ${edges}곳`; return texts ? group(all) : ['잰 글자가 하나도 없음'];
});

// ---------- V37 로딩, 빈 화면, 오류 ----------
export const CALLS = /\bfetch\s*\(|XMLHttpRequest|EventSource|\bimport\s*\(/;
// 스크립트 없이 지난 주 주소를 열었을 때 보이는 주, 그 까닭을 적은 안내, 안내의 링크가 닿는 곳에 지난 주가 모두 있는지
const OLDWEEK = (all) => {
  const md = (w) => `${+w.slice(5, 7)}/${+w.slice(8)}`, has = (t, w) => new RegExp(`(?<!\\d)${md(w)}(?!\\d)`).test(t), see = [...document.querySelectorAll('[data-check=week]')].filter((e) => e.checkVisibility()).map((e) => e.dataset.week);
  const note = [...document.querySelectorAll('p,li')].find((e) => e.checkVisibility() && see[0] && has(e.innerText, see[0]) && /주소|넘길|넘기/.test(e.innerText) && /없|못|않/.test(e.innerText));
  const link = [...(note?.querySelectorAll('a[href*="#"]') ?? [])].some((a) => { const t = document.getElementById(decodeURIComponent(a.hash.slice(1))), part = []; for (let e = t; e && (e === t || (/^H\d$/.test(t.tagName) && !/^H\d$/.test(e.tagName))); e = e.nextElementSibling) if (e.checkVisibility()) part.push(e.innerText); return a.checkVisibility() && all.filter((w) => !see.includes(w)).every((w) => has(part.join('\n'), w)); });
  return { see, note: note?.innerText.replace(/\s+/g, ' ').trim(), link };
};
export const v37 = site(async (c, s) => {
  const bad = [], u = c.pages.pages[0].url, note = [];
  const text = async (url, opt, act) => { const p = await s.page(url, opt); await act?.(p); const l = await lines(p); await p.context().close(); return l; };
  // 오류: 없는 주소
  if (!fs.existsSync(path.join(c.dist, '404.html'))) bad.push('오류 상태: 404.html이 없음. 없는 주소를 열면 안내가 없음');
  else {
    const p = await s.page('/b/no-such-page/'), l = await lines(p), home = new URL(HOME(c), s.base).pathname;
    if (!l.some((x) => /없|못|않/.test(x))) bad.push('오류 상태: 없는 주소의 화면에 무엇이 없는지 적은 글이 없음');
    const to = await p.$$eval('a[href]', (a) => a.filter((x) => x.checkVisibility() && x.origin === location.origin).map((x) => x.pathname)); if (!to.some((x) => s.strip(x) === home)) bad.push('오류 상태: 없는 주소의 화면에 첫 화면으로 가는 링크가 없음'); await p.context().close();
  }
  // 오류: 기록이 없는 주
  const base = await text(u), odd = fresh(await text(`${u}?week=1999-01-03`), base);
  if (!odd.some((x) => /없|못|않|최근/.test(x))) bad.push(`오류 상태: ${u}?week=1999-01-03을 열어도 그 주가 없다는 안내가 없음`);
  // 오류: 스크립트가 없거나 못 받아 지난 주 주소를 열어도 그 주로 넘길 수 없음(제품 감사 44번). 그 주가 보이거나, 보이는 주를 적은 안내와 지난 주의 수로 가는 길이 있어야 한다
  let still = 0; const lost = (await each(c.pages.pages, async ({ url, slug }) => {
    const all = (c.truth.get(slug)?.weeks ?? []).map((w) => w.week).sort(); if (all.length < 2) return [];
    const at = `${url}?week=${all[0]}`, p = await s.page(at, { ...PHONE, javaScriptEnabled: false }), r = await p.evaluate(OLDWEEK, all); await p.context().close(); if (r.see.includes(all[0])) return [];
    still++; const say = `${at}: 스크립트가 없으면 ${r.see.join(', ') || '아무 주도 안'} 보이는데`;
    if (!r.note) return [['nojs', `${say} 그렇다는 안내가 없음`]]; if (!r.link) return [['nojsto', `${say} 안내에 지난 주의 수로 가는 링크가 없거나, 닿은 곳에 지난 주가 없음`]];
    const on = await s.page(at, PHONE), wrong = (await lines(on)).some((x) => squash(x).startsWith(r.note.slice(0, 20))); await on.context().close();
    return wrong ? [['nojson', `${at}: 주를 넘길 수 있는데도 "${r.note.slice(0, 20)}"이라고 적음`]] : [];
  }, 6)).flat(); bad.push(...group(lost)); note.push(`스크립트 없이 지난 주 주소를 연 통장 ${c.pages.pages.length}쪽${still ? `, 최근 주만 보이는 ${still}쪽은 안내와 링크까지 봄` : ''}`);
  // 빈 화면: 찾은 것이 없음
  const p = await s.page(LIST(c));
  if (await p.locator(SEARCH).count()) {
    const before = await lines(p); await type(p, NOWHERE); const now = await lines(p);
    if (!fresh(now, before).some((x) => /없|못|않/.test(x))) bad.push('빈 화면: 찾기에 없는 이름을 넣어도 못 찾았다는 안내가 없음'); note.push('찾기 결과 0개');
  } else note.push('찾기 칸 없음');
  await p.context().close();
  // 로딩: 화면이 뜬 뒤에 불러오는 것이 있을 때만 있을 수 있다
  const code = walk(c.dist).filter((f) => /\.m?js$/.test(f)).map(read).concat([HOME(c), ...MORE(c), ...c.pages.pages.slice(0, 3).map((x) => x.url)].map((x) => c.html(x)?.querySelectorAll('script').map((y) => y.text).join('\n') ?? ''));
  if (!code.some((t) => CALLS.test(t))) note.push('불러오는 코드가 없어 로딩 상태가 생기지 않음');
  else {
    const mine = (r) => ['fetch', 'xhr', 'eventsource'].includes(r.request().resourceType());
    for (const url of [HOME(c), ...MORE(c), u]) {
      let hit = 0; const slow = await s.page(url, { before: (ctx) => ctx.route('**/*', async (r) => { if (!mine(r)) return r.fallback(); hit++; await new Promise((ok) => setTimeout(ok, 4000)); return r.fallback().catch(() => {}); }) });
      await slow.waitForTimeout(400); const l = await lines(slow), busy = await slow.locator('[aria-busy=true]:visible,[role=progressbar]:visible').count();
      if (!hit) { await slow.context().close(); continue; }
      if (!busy && !l.some((x) => /불러오|로딩|기다려/.test(x))) bad.push(`로딩 상태: ${url}에서 불러오는 동안 안내가 없음`); await slow.context().close();
      const done = await text(url, {}, (q) => q.waitForTimeout(400)), cut = await text(url, { before: (ctx) => ctx.route('**/*', (r) => (mine(r) ? r.abort() : r.fallback())) }, (q) => q.waitForTimeout(400));
      if (!fresh(cut, done).some((x) => /못|실패|오류|다시/.test(x))) bad.push(`오류 상태: ${url}에서 불러오기가 끊겨도 안내가 없음`);
    }
  }
  c.note = note.join(', '); return bad;
});

// ---------- V38, V39 넘침, 잘림, 겹침, 가려짐 ----------
export const LAYOUT = (W) => {
  const out = [], who = (e) => `${e.tagName.toLowerCase()}${e.classList.length ? '.' + [...e.classList].join('.') : ''}`, say = (t) => `"${t.trim().replace(/\s+/g, ' ').slice(0, 16)}"`;
  const sw = Math.max(document.documentElement.scrollWidth, document.body.scrollWidth); if (sw > W + 1) out.push(['w', `가로 ${sw}px. ${W}px를 넘음`]);
  const items = [], y0 = scrollY, stuck = new Set(), t = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (t.nextNode()) {
    const e = t.currentNode.parentElement; if (!t.currentNode.data.trim() || !e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || e.closest('svg,script,style')) continue;
    const chain = []; let pin = false, tiny = false; for (let n = e; n && n !== document.documentElement; n = n.parentElement) { const s = getComputedStyle(n), b = n.getBoundingClientRect(); if (['fixed', 'sticky'].includes(s.position)) { pin = true; stuck.add(n); } if (s.overflowX !== 'visible' && s.display !== 'inline' && (b.width <= 2 || b.height <= 2)) tiny = true; chain.push([n, s, b]); }
    if (tiny) continue;
    const g = document.createRange(); g.selectNodeContents(t.currentNode);
    for (const q of g.getClientRects()) {
      if (q.width < 1) continue; const cut = q.height * 0.2, r = { l: q.left, r: q.right, t: q.top + cut, b: q.bottom - cut }, past = (b) => Math.max(r.r - b.right, b.left - r.l, r.b - b.bottom, b.top - r.t);
      let scroll = false, box = false, hit = false;
      for (const [n, s, b] of chain) {
        if (n === document.body) break;
        if (/auto|scroll/.test(s.overflowX + s.overflowY)) { scroll = true; break; }
        if (/hidden|clip/.test(s.overflowX + s.overflowY) && past(b) > 2) { out.push([`c${who(n)}${who(e)}`, `글자가 잘림. ${who(e)} ${say(t.currentNode.data)}`]); hit = true; break; }
        if (!box && s.display !== 'inline' && (['Top', 'Right', 'Bottom', 'Left'].every((k) => parseFloat(s[`border${k}Width`]) > 0) || !/, 0\)$|^transparent$/.test(s.backgroundColor))) { box = true; if (past(b) > 2) { out.push([`b${who(n)}${who(e)}`, `글자가 상자 ${who(n)} 밖으로 나감. ${who(e)} ${say(t.currentNode.data)}`]); hit = true; break; } }
      }
      if (!scroll && !hit && (r.r > W + 1 || r.l < -1)) out.push([`v${who(e)}`, `글자가 화면 밖으로 나감. ${who(e)} ${say(t.currentNode.data)}`]);
      if (!scroll && !hit) items.push({ e, r, pin, s: say(t.currentNode.data), y: r.t + y0 });
    }
  }
  const flow = items.filter((x) => !x.pin).sort((a, b) => a.y - b.y);
  flow.forEach((a, i) => { for (let j = i + 1; j < flow.length && flow[j].r.t < a.r.b; j++) { const b = flow[j]; if (a.e === b.e) continue; const w = Math.min(a.r.r, b.r.r) - Math.max(a.r.l, b.r.l), h = Math.min(a.r.b, b.r.b) - Math.max(a.r.t, b.r.t); if (w > 2 && h > 0.3 * Math.min(a.r.b - a.r.t, b.r.b - b.r.t)) out.push([`o${who(a.e)}${who(b.e)}`, `글자가 겹침. ${who(a.e)} ${a.s}, ${who(b.e)} ${b.s}`]); } });
  // 글자의 가운데를 다른 것이 덮는지. 위에 붙어 있는 줄은 넘기면 비키므로 높이만 따로 본다.
  // 안에 든 것이 덮을 때는 바탕을 칠한 것만 친다. 바탕이 없는 링크는 글자가 비쳐 보인다.
  const solid = (e) => { const s = getComputedStyle(e); return s.backgroundImage !== 'none' || !/, 0\)$|^transparent$/.test(s.backgroundColor); };
  const H = innerHeight, free = (e) => { for (let n = e; n; n = n.parentElement) if (stuck.has(n) || ['fixed', 'sticky'].includes(getComputedStyle(n).position)) return true; return false; };
  for (let y = 0; y < document.documentElement.scrollHeight; y += H / 2) {
    scrollTo({ top: y, behavior: 'instant' }); const d = scrollY - y0;
    for (const x of flow) { const cy = (x.r.t + x.r.b) / 2 - d, cx = (Math.max(0, x.r.l) + Math.min(W, x.r.r)) / 2; if (x.seen || cy < 0 || cy >= H || cx < 0 || cx >= W) continue; const top = document.elementFromPoint(cx, cy); if (!top || free(top)) continue; x.seen = 1; if (!top.contains(x.e) && (!x.e.contains(top) || solid(top)) && top.getRootNode() === document && !(top.closest('label') && top.closest('label') === x.e.closest('label'))) out.push([`h${who(x.e)}${who(top)}`, `글자가 ${who(top)}에 가려짐. ${who(x.e)} ${x.s}`]); }
  }
  scrollTo({ top: y0, behavior: 'instant' });
  const pinned = [...stuck].reduce((a, e) => a + e.getBoundingClientRect().height, 0); if (pinned > H / 2) out.push(['p', `붙어 있는 줄이 화면 높이의 ${Math.round((pinned / H) * 100)}%를 가림`]);
  return { out, n: items.length };
};
const look = async (p, w) => { const r = await p.evaluate(LAYOUT, w); return r.n ? r.out : [['0', '보이는 글자가 없음']]; };
export const LONG = '아주긴이름을가진예시브랜드인터내셔널코리아프리미엄에디션 Internationalsuperlongname 2027';
export const LONGQ = '예시 질문입니다. 출장과 여행을 자주 다니는 사람이 기내에 들고 탈 수 있으면서 노트북과 옷을 함께 넣어도 가볍고 바퀴가 조용한 가방을 고르려면 어떤 브랜드를 먼저 봐야 하나요?';
export const FULL = 100, WEEKS = 12;
export async function v38(c) {
  c.pages; const bad = [];
  const s = await openSite(c.dist); let all = [], usual = [];
  try { all = (await each(await states(c, s), async (st) => { const p = await visit(s, st, PHONE), l = await look(p, 360); await p.context().close(); return l.map(([k, v]) => [k, `지금 자료 ${st.id}: ${v}`]); })).flat(); usual = await (async () => { const l = []; for (const x of c.pages.pages.slice(0, 3)) { const p = await s.page(x.url); l.push(...await lines(p)); await p.context().close(); } return l; })(); } finally { await s.close(); }
  bad.push(...group(all));
  // 복사본의 자료를 극단값으로 바꿔 화면을 다시 만든다. 진짜 자료와 dist는 건드리지 않는다.
  const make = c.cfg.commands?.build ?? (fs.existsSync(path.join(c.root, 'scripts/build.mjs')) ? ['node', 'scripts/build.mjs'] : null);
  if (!make) { if (bad.length) return bad; throw new Missing('화면만 다시 만드는 명령(scripts/build.mjs) 없음. 긴 이름, 큰 수, 0개와 100개를 넣어 볼 수 없음'); }
  const calc = c.cmd('calc'), d = copyProject(c), env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(GENRANK|NODE_OPTIONS|VERIFY_)/.test(k)));
  const sh = async (a, what) => { const r = await run(process.execPath, a.slice(1), { cwd: d, env, timeout: 120000 }); if (r.code) throw new Error(`${what} 종료 코드 ${r.code}: ${r.stderr.slice(-300)}`); };
  try {
    const cell = (k) => path.join(d, c.cfg.cells, `${k}.json`), led = (k) => path.join(d, c.cfg.ledger, `${k}.json`), J = (f, x) => fs.writeFileSync(f, JSON.stringify(x));
    const nf = path.join(d, 'data/names.json'), names = fs.existsSync(nf) ? JSON.parse(read(nf)) : null, base = c.cells.filter((x) => !names?.bankbooks?.[x.bankbook.slug]?.hide), src = base[0];
    // 긴 이름, 추천 0번, 큰 수, 12주를 통장 하나씩에 넣고 통장을 100개로 채운다
    const put = async (slug, f, big) => {
      const j = structuredClone(src); Object.assign(j.bankbook, { slug, brand: `예시 브랜드 ${slug}` }); f?.(j); J(cell(slug), j); await sh([...calc, cell(slug), led(slug)], '계산기');
      if (big) { const l = JSON.parse(read(led(slug))); for (const w of l.weeks) for (const k of ['asked', 'balance', 'deposit', 'withdraw']) if (w[k] !== null) w[k] = 9999; J(led(slug), l); }
    };
    const own = walk(path.join(d, c.cfg.cells)).filter((f) => f.endsWith('.json')).sort(); for (const f of own.slice(0, Math.max(0, own.length + 4 - FULL))) { const k = JSON.parse(read(f)).bankbook.slug; fs.rmSync(f); fs.rmSync(led(k), { force: true }); }
    await Promise.all([
      put('x-long', (j) => { j.bankbook.brand = LONG; j.questions.forEach((q) => { q.text = LONGQ; }); }),
      put('x-zero', (j) => { for (const w of j.weeks) for (const q of Object.values(w.cells)) for (const k of Object.keys(q)) q[k] = 0; }),
      put('x-big', null, true),
      put('x-weeks', (j) => { while (j.weeks.length < WEEKS) { const w = structuredClone(j.weeks.at(-1)); w.week = new Date(Date.parse(w.week) + 7 * 864e5).toISOString().slice(0, 10); j.weeks.push(w); } }),
    ]);
    const have = Math.max(0, own.length - Math.max(0, own.length + 4 - FULL)), one = JSON.parse(read(cell('x-long'))), ledger = JSON.parse(read(led('x-long')));
    for (let i = have + 4; i < FULL; i++) { const slug = `x-n${i}`; J(cell(slug), { ...one, bankbook: { ...one.bankbook, slug, brand: `예시 브랜드 ${i}` } }); J(led(slug), { ...ledger, slug }); }
    await sh(make, '극단값으로 화면 만들기'); const dist = path.join(d, c.cfg.dist), pages = JSON.parse(read(path.join(dist, 'pages.json'))), url = (k) => pages.pages.find((x) => x.slug === k)?.url;
    if (pages.pages.length !== FULL) bad.push(`통장 ${FULL}개를 넣었는데 화면은 ${pages.pages.length}개`);
    const t = await openSite(dist), seen = {}; let hard = [];
    try {
      const list = [['통장 100개 첫 화면', HOME(c)], ...(LIST(c) === HOME(c) ? [] : [['통장 100개 목록', LIST(c)]]), ['긴 이름', url('x-long')], ['추천 0번', url('x-zero')], ['큰 수 9999', url('x-big')], [`${WEEKS}주`, url('x-weeks')]];
      for (const [what, u] of list) if (!u) bad.push(`${what}: 화면이 만들어지지 않음`);
      hard = (await each(list.filter(([, u]) => u).flatMap(([what, u]) => [360, 1280].flatMap((w) => [null, openAll].map((act) => [what, u, w, act]))), async ([what, u, w, act]) => { const p = await t.page(u, w === 360 ? PHONE : { viewport: { width: w, height: 800 } }); if (!act) seen[what] = await lines(p); await act?.(p); const l = await look(p, w); await p.context().close(); return l.map(([k, v]) => [k + what, `${what}${act ? ', 펼침' : ''} ${w}px: ${v}`]); })).flat();
      const p = await t.page(LIST(c), PHONE); if (await p.locator(SEARCH).count()) { await type(p, LONG.slice(0, 4)); for (const [k, v] of await look(p, 360)) hard.push([k + 'q', `긴 이름을 찾음 360px: ${v}`]); } await p.context().close();
    } finally { await t.close(); }
    // 0번을 그냥 비워 두지 않고 글로 알리는지. 0번이 아닌 화면에도 있는 문장은 치지 않는다.
    const flat = (l) => l.map((x) => x.replace(/\d+/g, '')), plain = [...flat(usual), ...flat(seen[`${WEEKS}주`] ?? [])];
    if (!fresh(flat(seen['추천 0번'] ?? []), plain).some((x) => /(추천|나오|나온|답).{0,30}(없|않)/.test(x))) bad.push('추천 0번: 추천이 없었다는 안내 글이 없음');
    bad.push(...group(hard));
  } finally { drop(d); }
  c.note = `지금 자료, 이름 ${LONG.length}자, 질문 ${LONGQ.length}자, 수 9999, 추천 0번, ${WEEKS}주, 통장 ${FULL}개`; return bad;
}
// 줄의 끝에 홀로 남은 가운뎃점. 다음 줄이 있는 줄만 본다(제품 감사 46번)
export const DOTS = (sel) => [...document.querySelectorAll(sel)].filter((e) => e.checkVisibility()).flatMap((el) => {
  const rows = [], t = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), g = document.createRange();
  while (t.nextNode()) [...t.currentNode.data].forEach((x, i) => { if (/\s/.test(x)) return; g.setStart(t.currentNode, i); g.setEnd(t.currentNode, i + 1); const b = g.getBoundingClientRect(), l = rows.at(-1); if (!b.width) return; if (l && Math.abs(l.y - (b.top + b.bottom) / 2) < 6) l.s += x; else rows.push({ y: (b.top + b.bottom) / 2, s: x }); });
  return rows.slice(0, -1).filter((r) => r.s.endsWith('·')).map((r) => r.s);
});
export const SCALES = [130, 200];
const grow = async (p, k) => { await p.evaluate((n) => { const l = [...document.body.querySelectorAll('*')].filter((e) => !e.closest('svg')).concat(document.body).map((e) => [e, parseFloat(getComputedStyle(e).fontSize)]); for (const [e, f] of l) e.style.setProperty('font-size', `${(f * n) / 100}px`, 'important'); }, k); await p.waitForTimeout(100); };
// 모든 주와 모든 AI의 질문, 접힌 글을 한꺼번에 편다. 눌러서 한 번에 하나만 펴면 어느 주, 어느 AI에만 있는 넘침을 놓친다(제품 감사 43번)
const unfold = (p) => p.evaluate(() => {
  document.querySelectorAll('details').forEach((d) => { d.open = true; }); let n = 0;
  for (const e of document.querySelectorAll('[data-check=week],[data-check=detail]')) { e.hidden = false; e.classList.add('on', 'open'); if (getComputedStyle(e).display === 'none') e.style.setProperty('display', 'block', 'important'); n += e.checkVisibility(); }
  return n;
});
const WIDE = (w) => document.documentElement.scrollWidth > w + 1 ? [...document.body.querySelectorAll('*')].filter((e) => !e.closest('svg') && e.checkVisibility()).map((e) => [Math.round(e.getBoundingClientRect().right - w), e]).filter(([d]) => d > 1).sort((a, b) => b[0] - a[0]).slice(0, 1).map(([d, e]) => `${d}px, "${e.textContent.trim().replace(/\s+/g, ' ').slice(0, 20)}"`)[0] ?? '글자 밖의 것' : null;
// 브라우저 설정에서 기본 글자를 두 배로 키운 사람. 위의 배율과 달리 px로 적은 글은 그대로 남는다(제품 감사 77번)
const FONT = 32, FONTS = () => [...document.body.querySelectorAll('*')].map((e) => [parseFloat(getComputedStyle(e).fontSize), !e.closest('svg') && e.checkVisibility() && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()), e.textContent.trim().replace(/\s+/g, ' ').slice(0, 20)]);
async function widened(c, s) {
  const t = await openSite(c.dist, { font: FONT }); try {
    return (await each(await states(c, s), async (st) => {
      const [p, q] = await Promise.all([visit(s, st, PHONE), visit(t, st, PHONE)]), [a, b] = await Promise.all([p.evaluate(FONTS), q.evaluate(FONTS)]), root = await q.evaluate(() => getComputedStyle(document.documentElement).fontSize), out = [];
      const still = a.map(([z, seen, text], i) => ({ z, seen, text, y: b[i]?.[0] })).filter((x) => x.seen && Math.abs(x.y / x.z - FONT / 16) > 0.02);
      if (a.length !== b.length) out.push(['fn', `기본 글자 ${FONT}px ${st.id}: 요소 수가 달라 견줄 수 없음`]); else if (still.length) out.push(['fs', `기본 글자를 16px에서 ${FONT}px로 키워도(html ${root}) ${st.id}에서 함께 안 커지는 글 ${still.length}개: "${still[0].text}" ${still[0].z}px → ${still[0].y}px`]);
      for (const w of [360, 390]) { await q.setViewportSize({ ...PHONE.viewport, width: w }); for (const [k, v] of await look(q, w)) out.push([`f${k}`, `기본 글자 ${FONT}px ${st.id} ${w}px: ${v}`]); }
      await Promise.all([p.context().close(), q.context().close()]); return out;
    })).flat();
  } finally { await t.close(); }
}
export const v39 = site(async (c, s) => {
  const all = (await each((await states(c, s)).flatMap((st) => SCALES.map((k) => [st, k])), async ([st, k]) => {
    const p = await visit(s, st, PHONE); await grow(p, k);
    const l = await look(p, 360); await p.context().close(); return l.map(([key, v]) => [key + k, `글자 ${k}% ${st.id}: ${v}`]);
  })).flat();
  // 통장은 모두, 다 편 채로 본다. 넘침은 쪽수를 세고, 잘림·겹침·가려짐은 위와 같이 적는다. 모든 주를 함께 펴면 위에 붙는 줄도 주마다 하나씩이라 그 높이는 위에서만 본다. 브랜드마다 이름과 질문의 길이가 달라 몇 쪽만 보면 놓친다
  const big = SCALES.at(-1), shown = [];
  const over = await each(c.pages.pages, async ({ url }) => {
    const p = await s.page(url, PHONE), out = []; shown.push(await unfold(p)); await grow(p, big);
    for (const w of [360, 390]) { await p.setViewportSize({ ...PHONE.viewport, width: w }); const v = await p.evaluate(WIDE, w); if (v) out.push([w, `${url} ${v}`]); for (const [key, v] of await look(p, w)) if (!/^[wvp]/.test(key)) all.push([key + big, `글자 ${big}%로 다 편 ${url} ${w}px: ${v}`]); }
    await p.context().close(); return out;
  }, 6);
  for (const w of [360, 390]) { const l = over.flat().filter(([k]) => k === w).map(([, v]) => v); if (l.length) all.push([`wide${w}`, `글자 ${big}%로 다 편 통장 ${c.pages.pages.length}쪽 가운데 ${l.length}쪽이 ${w}px에서 옆으로 넘침: ${l[0]}`]); }
  if (c.only) all.push(...await (await import('./only-screens.mjs')).bigAll(c, s, grow, look));
  if (shown.some((n) => !n)) all.push(['shut', `주와 질문을 하나도 펴지 못한 통장 ${shown.filter((n) => !n).length}쪽`]);
  all.push(...await widened(c, s));
  c.note = `360px에서 ${SCALES.join('%, ')}%, 브라우저 기본 글자 ${FONT}px. ${c.only ? `이사 화면 ${c.inner.length + 2}쪽과 404` : `통장 ${c.pages.pages.length}쪽`}은 다 펴서 360px와 390px`; return group(all);
});

// ---------- V40 design.md에 없는 값 ----------
// 제목, 목록, 표, 굵은 글씨 가운데 무엇으로 적어도 "이름: 값"으로 읽는다. 다음 이름이 나올 때까지가 그 칸이다.
const FIELDS = {
  brief: ['사용자', '목적', '핵심 화면', '정보 우선순위', '실제 데이터', '플랫폼', '하지 않을 것'],
  design: ['색', '강조색을 쓰는 곳', '글꼴', '글자 크기', '간격', '모서리', '구분 방법', '문구 말투'],
  reference: ['출처', '가져올 것', '왜 통하는가', '가져오지 않을 것'],
};
export function fields(text, names) {
  const out = []; let cur = null;
  const plain = (s) => s.replace(/\*\*|`/g, '').replace(/\|\s*$/, ''), named = (l) => [...names].sort((a, b) => b.length - a.length).find((x) => l.startsWith(x) && /^\s*(\([^)]*\))?\s*([:：|]|$)/.test(l.slice(x.length)));
  for (const raw of text.split(/\r?\n/)) {
    // "1. 사용자: …"의 번호는 뗀다. "1. 사용자가 먼저 볼 것"의 번호는 그 줄의 뜻이므로 남긴다
    let l = plain(raw.replace(/^[\s>#|*+-]+/, '')); const rest = l.replace(/^\d+\.\s+(?=\S)/, ''); if (named(rest)) l = rest;
    const n = named(l);
    if (n) out.push(cur = { name: n, text: l.slice(n.length).replace(/^\s*(\([^)]*\))?\s*[:：|]?\s*/, '') }); else if (cur && !/^```/.test(raw.trim())) cur.text += `\n${l}`;
  }
  return out.map((x) => ({ ...x, text: x.text.replace(/\|\s*:?-{2,}.*$/gm, '').trim() }));
}
const doc = (c, n) => { const f = path.join(c.root, 'design', `${n}.md`); return fs.existsSync(f) ? read(f) : null; };
const values = (t) => t.split('\n').map((l) => l.replace(/이유.*$/, '')).join('\n');
const COLOR = /#[0-9a-f]{3,8}\b|\b(?:rgb|hsl)a?\([^)]*\)|\b(?:hwb|lab|lch|oklab|oklch|color)\([^)]*\)/gi;
const sizes = (t) => { const u = [...t.matchAll(/(\d*\.?\d+)\s*(px|rem)\b/g)].map((m) => +m[1] * (m[2] === 'rem' ? 16 : 1)); return [...new Set(u.length ? u : [...t.matchAll(/(?<![\d.#a-z])(\d+(?:\.\d+)?)(?![\d.]|\s*(?:단계|종|개|배))/gi)].map((m) => +m[1]))]; };
export function spec(text) {
  const f = Object.fromEntries(fields(text, FIELDS.design).map((x) => [x.name, values(x.text)])), g = (k) => f[k] ?? '';
  return { colors: g('색').match(COLOR) ?? [], font: sizes(g('글자 크기')), space: sizes(g('간격')), radius: sizes(g('모서리')), weight: [...g('글꼴').matchAll(/\b([1-9]00)\b/g)].map((m) => +m[1]) };
}
function declarations(css, where) {
  const out = []; for (const m of css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/url\([^)]*\)/g, '').matchAll(/(?:^|[;{\s])(--[\w-]+|[a-z-]+)\s*:\s*([^;{}]+)(?=[;}]|$)/gi)) out.push({ prop: m[1].toLowerCase(), value: m[2].replace(/!important/, '').trim(), where }); return out;
}
export const v40 = async (c) => {
  c.pages; const text = doc(c, 'design'); if (text === null) throw new Missing('design/design.md 없음. 화면 담당이 12/26까지 씀');
  const want = spec(text), D = [], htmls = new Map(), rel = (f) => path.relative(c.dist, f).replace(/\\/g, '/');
  for (const f of walk(c.dist)) {
    if (f.endsWith('.css')) D.push(...declarations(read(f), rel(f)));
    if (/\.m?js$/.test(f)) for (const m of read(f).matchAll(/#[0-9a-f]{6}\b|#[0-9a-f]{3}\b(?=["'`;])/gi)) D.push({ prop: 'color', value: m[0], where: rel(f) });
    if (f.endsWith('.html')) { const t = read(f), add = (k, g) => { if (!htmls.has(k)) { htmls.set(k, 1); D.push(...g()); } }; for (const m of t.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)) add(m[1], () => declarations(m[1], rel(f))); for (const m of t.matchAll(/\sstyle="([^"]*)"/g)) add(m[1], () => declarations(m[1], rel(f))); for (const m of t.matchAll(/\s(fill|stroke|stop-color|color|bgcolor)="([^"]*)"/g)) add(m[1] + m[2], () => [{ prop: m[1], value: m[2], where: rel(f) }]); }
  }
  const vars = {}; for (const x of D) if (x.prop.startsWith('--')) (vars[x.prop] ??= []).push(x.value);
  const solve = (v, k = 0) => (k > 5 ? [v] : (() => { const m = v.match(/var\(\s*(--[\w-]+)\s*(?:,\s*([^()]*))?\)/); return m ? [...(vars[m[1]] ?? []), ...(m[2] ? [m[2]] : [])].flatMap((y) => solve(v.replace(m[0], y), k + 1)) : [v]; })());
  const bad = new Map(), add = (kind, v, x) => { const k = `${kind} ${v}`; bad.has(k) ? bad.get(k).n++ : bad.set(k, { n: 1, at: `${x.where} ${x.prop}` }); };
  const near = (l, n) => l.some((x) => Math.abs(x - n) < 0.05), lens = (v) => [...v.matchAll(/(?<![\w.#-])-?(\d*\.?\d+)(px|rem|em|%|vw|vh|ch|pt)?(?![\w.%])/g)].filter((m) => +m[1] !== 0);
  const known = (l, m) => (['px', 'rem'].includes(m[2]) ? near(l, +m[1] * (m[2] === 'rem' ? 16 : 1)) : text.includes(m[0].replace('-', '')) && !!m[2]), show = (m) => (m[2] === 'rem' ? `${m[1]}rem(${+(m[1] * 16).toFixed(2)}px)` : m[0].replace('-', ''));
  const tokens = [];
  for (const x of D) for (const v of new Set(x.prop.startsWith('--') ? [x.value] : solve(x.value))) {
    if (/color|background|border|outline|fill|stroke|shadow|^--/.test(x.prop)) for (const t of v.replace(/var\([^)]*\)/g, '').match(new RegExp(`${COLOR.source}|(?<![\\w-])[a-z]+(?![\\w(-])`, 'gi')) ?? []) tokens.push([t, x]);
    if (/^(margin|padding)(-|$)|^(row-|column-|grid-)?gap$/.test(x.prop)) for (const m of lens(v)) if (!known(want.space, m)) add('간격', show(m), x);
    if (/radius$/.test(x.prop)) for (const m of lens(v)) if (!known(want.radius, m)) add('모서리', show(m), x);
    if (x.prop === 'font-size') for (const m of lens(v)) if (!known(want.font, m)) add('글자 크기', show(m), x);
    if (x.prop === 'font') { const m = lens(v).find((y) => y[2]); if (m && !known(want.font, m)) add('글자 크기', show(m), x); }
    if (x.prop === 'font-weight' && want.weight.length) { const n = { normal: 400, bold: 700 }[v] ?? +v; if (n && !want.weight.includes(n)) add('굵기', String(n), x); }
  }
  const s = await openSite(c.dist);
  try {
    const p = await s.page(HOME(c)), hex = await p.evaluate((l) => { const x = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d'); return l.map((t) => { if (/^(transparent|currentcolor|inherit|initial|unset|revert|none)$/i.test(t) || !CSS.supports('color', t)) return null; x.fillStyle = '#000'; x.fillStyle = t; return x.fillStyle; }); }, [...want.colors, ...tokens.map((y) => y[0])]);
    const ok = new Set(hex.slice(0, want.colors.length)); tokens.forEach(([t, x], i) => { const h = hex[want.colors.length + i]; if (h && !ok.has(h)) add('색', t.toLowerCase(), x); }); await p.context().close();
    // 코드에 안 적혀 브라우저 기본값이나 em으로 정해진 글자 크기는 화면에서 잰다
    for (const st of await states(c, s)) { const q = await visit(s, st, PHONE); for (const [n, w] of await q.evaluate(() => { const m = new Map(); for (const e of document.body.querySelectorAll('*')) if (!e.closest('svg') && e.checkVisibility() && [...e.childNodes].some((y) => y.nodeType === 3 && y.data.trim())) { const f = parseFloat(getComputedStyle(e).fontSize); if (!m.has(f)) m.set(f, `${e.tagName.toLowerCase()}${e.classList.length ? '.' + e.classList[0] : ''}`); } return [...m]; })) if (!near(want.font, n) && ![...bad.keys()].some((k) => k.startsWith('글자 크기') && Math.abs((k.includes('rem') ? parseFloat(k.match(/\(([\d.]+)px/)?.[1]) : parseFloat(k.slice(6))) - n) < 0.05)) add('글자 크기', `${+n.toFixed(2)}px(화면에서 잼)`, { where: st.id, prop: w }); await q.context().close(); }
  } finally { await s.close(); }
  const raw = D.filter((x) => !x.prop.startsWith('--') && !x.value.includes('var(') && x.value.match(COLOR)).length; c.note = `선언 ${D.length}개. 색을 변수가 아니라 그대로 적은 곳 ${raw}`;
  return [...bad].map(([k, v]) => `design.md에 없는 ${k}. ${v.at}${v.n > 1 ? ` 등 ${v.n}곳` : ''}`);
};

// ---------- V41 design/ 문서 ----------
const VAGUE = /깔끔|느낌|세련|모던|직관|예쁘|감각적|트렌디/, CHECKABLE = /크기|크게|작게|위치|위에|아래|왼쪽|오른쪽|가운데|맨 위|첫 줄|간격|여백|순서|먼저|다음에|색|회색|굵|높이|너비|폭|\d+\s*(px|pt|dp|배|줄|칸|개)/;
const MANY = /,|、|\s및\s|그리고|\s\+\s|\s&\s/, clean = (t) => t.replace(/\[가정\]/g, '').trim();
const DOCS = {
  brief(t) {
    const bad = [], f = fields(t, FIELDS.brief), g = (k) => clean(f.find((x) => x.name === k)?.text ?? '');
    for (const k of FIELDS.brief) if (!g(k)) bad.push(`"${k}" 칸이 비었거나 없음`);
    if (/^(\s*)(모든\s*(사람|사용자|분)|누구나|모두|전\s*국민|일반\s*사용자)/.test(g('사용자'))) bad.push(`사용자 칸이 "${g('사용자').slice(0, 20)}". 누가, 어떤 상황에서인지 적어야 함`);
    const p = g('정보 우선순위'); if (p) {
      const numbered = [...p.matchAll(/(?:^|[\/\n|])[\s*-]*(\d)(?:번|순위)?\s*[.:)]?\s+([^\/\n|]+)/g)].map((m) => [+m[1], m[2].trim()]), parts = numbered.length ? numbered : p.split(/[\/\n]/).map((x, i) => [i + 1, x.trim()]).filter(([, x]) => x), one = parts.filter(([n]) => n === 1).map(([, x]) => x);
      if (one.length !== 1) bad.push(`정보 우선순위 1번이 ${one.length}개. 딱 하나여야 함`); else if (MANY.test(one[0])) bad.push(`정보 우선순위 1번에 둘 이상을 적음: "${one[0].slice(0, 30)}"`);
      for (const n of [2, 3]) if (!parts.some(([k]) => k === n)) bad.push(`정보 우선순위 ${n}번이 없음`); if (!/숨길/.test(p)) bad.push('정보 우선순위에 "숨길 것"이 없음');
    }
    const d = g('실제 데이터'); if (d && !/긴/.test(d)) bad.push('실제 데이터에 긴 값 예시가 없음'); if (d && !/빈|없음|0/.test(d)) bad.push('실제 데이터에 빈 값 예시가 없음');
    if (g('플랫폼') && !/\d{3}/.test(g('플랫폼'))) bad.push('플랫폼 칸에 기준 화면 크기가 없음'); return bad;
  },
  references(t) {
    const bad = [], sets = []; for (const x of fields(t, FIELDS.reference)) { if (x.name === '출처') sets.push({}); if (sets.length) sets.at(-1)[x.name] ??= clean(x.text.split(/\n\s*\n/)[0]); }
    if (sets.length < 3 || sets.length > 5) bad.push(`레퍼런스 ${sets.length}개. 3~5개여야 함`);
    sets.forEach((x, i) => { const w = `${i + 1}번째`, t1 = x['가져올 것'] ?? ''; for (const k of FIELDS.reference) if (!x[k]) bad.push(`${w}: "${k}" 칸이 비었거나 없음`); if (/dribbble|behance/i.test(x['출처'] ?? '')) bad.push(`${w}: 콘셉트 시안 사이트를 출처로 씀`); if (!t1) return; const v = t1.match(VAGUE); if (v) bad.push(`${w}: 가져올 것에 확인할 수 없는 말 "${v[0]}"`); else if (!CHECKABLE.test(t1)) bad.push(`${w}: 가져올 것에 크기, 위치, 간격, 순서, 색 가운데 하나가 없음: "${t1.slice(0, 30)}"`); }); return bad;
  },
  flow(t) {
    const cut = t.split(/(?=가장 중요한 것)/).slice(1), bad = []; if (!cut.length) return ['"가장 중요한 것"을 적은 화면이 하나도 없음'];
    cut.forEach((x, i) => { const w = `${i + 1}번째 화면`; if (!/가장 중요한 것[^:：|\n]*[:：|]\s*\S/.test(x)) bad.push(`${w}: 가장 중요한 것이 비었음`); if (!/주요 행동[^:：|\n]*[:：|]\s*\S/.test(x)) bad.push(`${w}: 주요 행동이 비었거나 없음`); for (const [k, re] of [['기본', /기본/], ['로딩', /로딩/], ['빈 화면', /빈 화면/], ['오류', /오류/], ['데이터가 아주 많을 때', /많을 때/]]) if (!re.test(x)) bad.push(`${w}: "${k}" 상태가 없음`); }); return bad;
  },
  design(t) {
    const bad = [], f = fields(t, FIELDS.design), g = (k) => f.find((x) => x.name === k)?.text ?? '', v = spec(t);
    for (const k of FIELDS.design) if (!g(k)) bad.push(`"${k}" 칸이 비었거나 없음`);
    if (g('색')) for (const k of ['배경', '본문', '보조', '구분선', '강조', '오류', '성공']) if (!new RegExp(`${k}[^\\n]*?(#[0-9a-f]{3,8}|(rgb|hsl)a?\\()`, 'i').test(g('색'))) bad.push(`색: "${k}"의 값이 없음`);
    if (g('글자 크기') && (v.font.length < 4 || v.font.length > 5)) bad.push(`글자 크기 ${v.font.length}단계. 4~5단계여야 함`);
    if (g('글꼴') && (new Set(v.weight).size < 2 || new Set(v.weight).size > 3)) bad.push(`굵기 ${new Set(v.weight).size}개. 400, 700처럼 숫자로 2~3개여야 함`);
    const odd = v.space.filter((n) => n % 4); if (odd.length) bad.push(`간격 ${odd.join(', ')}이(가) 4의 배수가 아님`); if (g('간격') && !v.space.length) bad.push('간격에 값이 없음');
    if (g('모서리') && (v.radius.length < 1 || v.radius.length > 2)) bad.push(`모서리 ${v.radius.length}종. 1~2종이어야 함`);
    const talk = (g('문구 말투').match(/["“'‘][^"”'’\n]{2,}["”'’]/g) ?? []).length; if (g('문구 말투') && talk < 3) bad.push(`문구 말투 예시 ${talk}개. 따옴표로 3개를 적어야 함`);
    for (const k of ['색', '글꼴', '글자 크기', '간격', '모서리']) if (g(k)) { const w = g(k).match(/이유\s*[:：]?\s*([^\n]*)/); if (!w || w[1].trim().length < 5) bad.push(`"${k}"에 이유가 없음`); else if (VAGUE.test(w[1])) bad.push(`"${k}"의 이유가 확인할 수 없는 말: "${w[1].trim().slice(0, 30)}"`); } return bad;
  },
};
export function v41(c) {
  const none = [], bad = []; for (const [n, f] of Object.entries(DOCS)) { const t = doc(c, n); if (t === null) none.push(`design/${n}.md`); else for (const m of f(t)) bad.push(`design/${n}.md: ${m}`); }
  if (none.length) { const m = `${none.join(', ')} 없음. 화면 담당이 12/26까지 씀`; if (!bad.length) throw new Missing(m); bad.push(`아직 없음: ${m}`); }
  c.note = '칸과 숫자만 봄. 내용이 맞는지는 사람이 봄'; return bad;
}

// ---------- V42 주요 버튼 ----------
export const v42 = site(async (c, s) => {
  const bad = [], zero = [];
  for (const st of await states(c, s)) {
    const p = await visit(s, st, PHONE);
    const l = await p.evaluate(() => {
      const x = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true }), rgba = (t) => { x.clearRect(0, 0, 1, 1); x.fillStyle = t; x.fillRect(0, 0, 1, 1); return [...x.getImageData(0, 0, 1, 1).data]; };
      const lum = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; }, back = (e) => { for (let n = e; n; n = n.parentElement) { const c = rgba(getComputedStyle(n).backgroundColor); if (c[3] === 255) return c; } return [255, 255, 255, 255]; };
      return [...document.querySelectorAll('button,a[href],[role=button],input[type=submit],input[type=button]')].filter((e) => e.checkVisibility() && !e.closest('[disabled],[aria-disabled=true]')).filter((e) => !(e.hasAttribute('aria-pressed') && (e.closest('ul,ol,[role=group]')?.querySelectorAll('[aria-pressed]').length ?? 0) >= 3)).filter((e) => { const s = getComputedStyle(e); if (s.backgroundImage !== 'none') return true; const c = rgba(s.backgroundColor); if (c[3] < 128) return false; const [h, k] = [lum(c), lum(back(e.parentElement))].sort((a, b) => b - a); return (h + 0.05) / (k + 0.05) >= 3; }).map((e) => (e.innerText || e.getAttribute('aria-label') || '').trim().slice(0, 16));
    });
    if (l.length > 1) bad.push(`${st.id}: 강조한 버튼 ${l.length}개(${l.slice(0, 4).join(', ')}). 1개여야 함`); if (!l.length) zero.push(st.id); await p.context().close();
  }
  if (zero.length) c.human.push(`색을 채운 버튼이 없는 화면 ${zero.length}개(${zero.join(', ')})에서 주요 버튼이 무엇인지`); c.note = '색을 채운 버튼을 셈. 셋 이상 가운데 하나를 고르는 단추 묶음(aria-pressed)은 세지 않음'; return bad;
});
