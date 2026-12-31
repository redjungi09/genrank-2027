// 배포판(이사 화면만, 결정 0045)의 시험: 안의 링크가 모두 닿고, 다른 업종 통장 쪽이 없고, 쪽마다 제목·설명·정식 주소가 있다.
//   node --test scripts/deploy.test.mjs            새로 만들어 본다
//   DEPLOY_DIST=<폴더> node --test ...             이미 만든 배포판을 본다
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { buildSite } from './lib/site.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const made = process.env.DEPLOY_DIST ? null : fs.mkdtempSync(path.join(os.tmpdir(), 'genrank-deploy-test-'));
const dist = process.env.DEPLOY_DIST ? path.resolve(ROOT, process.env.DEPLOY_DIST) : buildSite({ root: ROOT, out: path.join(made, 'site'), movingOnly: true });
after(() => { if (made) fs.rmSync(made, { recursive: true, force: true }); });

const siteUrl = JSON.parse(fs.readFileSync(path.join(ROOT, 'deploy', 'site.json'), 'utf8')).url, base = new URL(siteUrl).pathname;
const files = fs.readdirSync(dist, { recursive: true }).map((f) => String(f).replaceAll('\\', '/'));
const html = files.filter((f) => f.endsWith('.html'));
const read = (f) => fs.readFileSync(path.join(dist, f), 'utf8');
const exists = (p) => files.includes(p) || files.includes(`${p}index.html`) || p === '';

test('다른 업종의 통장 쪽, 목록, 예시 쪽이 없다', () => {
  assert.deepEqual(files.filter((f) => /^(b|brands|example|share)\//.test(f)), []);
});

test('안의 링크와 파일이 모두 닿는다', () => {
  const bad = [];
  for (const f of html) {
    const here = new URL(f, siteUrl);
    for (const [, v] of read(f).matchAll(/(?:href|src|action)="([^"]*)"/g)) {
      if (/^(?:data:|sms:|#)/.test(v)) continue;
      const u = new URL(v.replaceAll('&amp;', '&'), here);
      if (u.origin !== here.origin) continue;
      if (!u.pathname.startsWith(base) || !exists(decodeURIComponent(u.pathname.slice(base.length)))) bad.push(`${f} → ${v}`);
    }
  }
  assert.deepEqual(bad, []);
});

test('쪽마다 제목, 설명, 정식 주소, 공유 그림이 있고 제목이 겹치지 않는다', () => {
  const titles = new Map();
  for (const f of html.filter((x) => x !== '404.html')) {
    const h = read(f), title = h.match(/<title>([^<]+)<\/title>/)?.[1];
    assert.ok(title, f);
    assert.ok(!titles.has(title), `${f}와 ${titles.get(title)}의 제목이 같음`);
    titles.set(title, f);
    for (const re of [/name="description" content="[^"]+"/, /property="og:image" content="[^"]+"/]) assert.match(h, re, f);
    assert.equal(h.match(/rel="canonical" href="([^"]+)"/)?.[1], siteUrl + f.replace(/index\.html$/, ''), f);
  }
});

test('지도(sitemap)의 주소가 모두 있다', () => {
  const urls = [...read('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  assert.ok(urls.length > 1);
  assert.deepEqual(urls.filter((u) => !exists(u.slice(siteUrl.length))), []);
});
