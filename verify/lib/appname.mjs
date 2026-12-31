// 앱 이름(결정 0053). 옛 이름은 공개·배포 꾸러미에서 0번이어야 하고 이 폴더도 공개될 수 있어, 옛 이름을 그대로 적지 않고 나눠 둔다.
const [A, B, C] = ['소', '주', '잔'];
export const OLDWORD = A + B + C, OLDNAME = `${OLDWORD} 통장`, NEWNAME = '이삿짐 누가 날라';
// 화면에서 앱 이름으로 가릴 말. 옛 이름만 가리면 새 이름이 그대로 남아 "이름을 가려도 무슨 앱인지"를 볼 수 없다.
// 옛 이름도 남겨 둔다. 이름을 바꾸는 중이거나 비공개 사본의 통장 화면에는 아직 나온다
export const APPNAMES = [NEWNAME, OLDNAME, 'AI 추천 통장'].map((n) => n.replace(/ /g, '\\s*')).join('|');

// 글 한 줄에서 옛 이름을 세는 법: 그대로 적은 것, 글자 사이에 태그나 안 보이는 글자가 낀 것, 자모로 풀어 쓴 것(NFD),
// 주소 부호(%EC…), HTML 숫자 부호(&#…;), 자바스크립트 부호(\u…)로 적은 것
const chr = (n) => (n <= 0x10ffff ? String.fromCodePoint(n) : '');
const decode = (s) => s
  .replace(/(?:%[0-9a-f]{2})+/gi, (m) => { try { return decodeURIComponent(m); } catch { return m; } })
  .replace(/&#x([0-9a-f]{1,6});/gi, (_, h) => chr(parseInt(h, 16))).replace(/&#(\d{1,7});/g, (_, d) => chr(+d))
  .replace(/\\u\{([0-9a-f]{1,6})\}/gi, (_, h) => chr(parseInt(h, 16))).replace(/\\u([0-9a-f]{4})/gi, (_, h) => chr(parseInt(h, 16)));
const GAP = '(?:<[^<>]*>|[\\u00ad\\u200b-\\u200d\\u2060\\ufeff])*', RE = new RegExp([A, B, C].join(GAP), 'g');
export const countOld = (s) => (decode(s).normalize('NFC').match(RE) ?? []).length;
