// 모든 화면의 머리와 틀. 이사 화면(배포판)과 통장 화면이 함께 쓴다.
import { esc } from './util.mjs';

export function shell({ title, desc, url, siteUrl, base, example, body, bodyAttr = '', image = 'share.png', imageAlt = title, noindex, css = 'style.css', js = 'app.js' }) {
  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>${noindex ? '\n<meta name="robots" content="noindex">' : ''}
<meta name="description" content="${esc(desc)}">
<meta property="og:type" content="website">
<meta property="og:locale" content="ko_KR">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(url)}">
<meta property="og:image" content="${esc(siteUrl + image)}">
<meta property="og:image:alt" content="${esc(imageAlt)}">
<meta name="twitter:card" content="summary_large_image">
<link rel="canonical" href="${esc(url)}">
<link rel="icon" href="data:,">
<link rel="stylesheet" href="${base}${css}">
<script>document.documentElement.classList.add('js')</script>
<script src="${base}${js}" defer onerror="document.documentElement.classList.remove('js')"></script>
</head>
<body${bodyAttr}>
${example ? '<p class="example">예시 데이터 · 지어낸 브랜드와 숫자입니다</p>' : ''}
<main>
${body}
</main>
</body>
</html>
`;
}
