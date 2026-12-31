// 화면 동작: 주 넘기기(버튼, 화살표 키, 손가락), 잔 열기, 주소 보내기, 브랜드 찾기. 밖으로 아무것도 부르지 않는다.
(() => {
  const $ = (q, el = document) => el.querySelector(q);
  const $$ = (q, el = document) => [...el.querySelectorAll(q)];
  const still = matchMedia('(prefers-reduced-motion: reduce)');

  // 브랜드 찾기: GenRank의 이름, 보여 줄 이름, 다른 이름, 만드는 회사를 모두 대 본다. 띄어쓰기와 영문 대소문자는 보지 않는다
  const input = $('#q');
  if (input) {
    const plain = (s) => s.toLowerCase().replace(/\s+/g, '');
    const all = $$('[data-find]').map((a) => ({ a, terms: a.dataset.find.split('|') }));
    // 0 이름 앞이 맞음, 1 낱말 앞이 맞음, 2 중간이 맞음
    const score = (term, want) => {
      if (plain(term).startsWith(want)) return 0;
      const words = term.toLowerCase().split(/[\s().·]+/);
      if (words.some((_, i) => words.slice(i).join('').startsWith(want))) return 1;
      return plain(term).includes(want) ? 2 : 9;
    };
    const hits = $('[data-hits]');
    input.addEventListener('input', () => {
      const want = plain(input.value);
      const found = want ? all.map((x) => ({ ...x, s: Math.min(...x.terms.map((t) => score(t, want))) })).filter((x) => x.s < 9)
        .sort((a, z) => a.s - z.s || a.a.textContent.localeCompare(z.a.textContent, 'ko')) : [];
      hits.replaceChildren(...found.map(({ a }) => {
        const li = document.createElement('li'), link = a.cloneNode(true), cat = document.createElement('small');
        link.removeAttribute('data-find');
        cat.textContent = a.dataset.cat;
        link.append(cat);
        li.append(link);
        return li;
      }));
      for (const el of $$('[data-list]')) el.hidden = found.length > 0;
      if (want && !found.length) $('[data-all]').open = true;
      // 못 찾으면 다른 통장을 고를 수 있게 목록을 그대로 둔다
      $('[data-miss]').hidden = !want || found.length > 0;
    });
    // 찾기 칸을 누르면 화면 위로 올려, 자판이 올라와도 찾은 브랜드가 보이게 한다
    input.addEventListener('focus', () => input.closest('.find').scrollIntoView({ block: 'start' }));
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) $('a', hits)?.click(); });
  }

  // 첫 화면 그림: 손잡이를 끌면 다음 주에 남지 않은 잔이 뒤에서부터 비워진다
  const drain = $('[data-drain]');
  if (drain) {
    const cups = $$('.crowd path'), all = Number(drain.dataset.new), gone = Number(drain.max);
    drain.addEventListener('input', () => {
      const n = Number(drain.value), left = all - n;
      cups.forEach((c, i) => c.classList.toggle('kept', i < left));
      const picture = $('.crowd');
      picture.setAttribute('aria-label', picture.getAttribute('aria-label').replace(/\d+개만 차/, `${left}개만 차`));
      const { from, to } = drain.dataset;
      $('[data-left]').textContent = n === 0 ? `${from} 주 · ${all}건` : n === gone ? `${to} 주 · ${left}건 남음` : `넘기는 중 · ${left}건`;
    });
  }

  // 첫 화면 비교: 손잡이를 왼쪽으로 끌면 빠진 칸이 아래부터 다시 차서 앞 주 모습이 된다
  const agree = $('[data-agree]');
  if (agree) {
    const glasses = $$('.agree .two svg').map((g) => [g, $$('.c-gone', g)]);
    const counts = $$('.agree .two strong');
    agree.addEventListener('input', () => {
      const v = Number(agree.value), max = Number(agree.max), { from, to } = agree.dataset;
      glasses.forEach(([glass, gone], k) => {
        const empty = Math.round((gone.length * v) / max);
        gone.forEach((c, i) => c.setAttribute('class', i < gone.length - empty ? 'c-stay' : 'c-gone'));
        counts[k].textContent = counts[k].textContent.replace(/\d+건$/, `${empty}건`);
        glass.setAttribute('aria-label', glass.getAttribute('aria-label').replace(/\d+칸이 비었/, `${empty}칸이 비었`));
      });
      const say = v === max ? `지금 ${to} 주` : v === 0 ? `지금 ${from} 주` : '넘기는 중';
      agree.setAttribute('aria-valuetext', say);
      $('[data-agree-now]').textContent = say;
    });
  }

  // 주의 이름(일요일)에서 9일이 지나도록 새 주가 없으면, 월요일 갱신을 한 번 거른 것이다. 늦었다고 알리고, 지난 약속 날짜는 감춘다
  if (Date.now() - Date.parse(document.body.dataset.latest) > 9 * 86400000) {
    for (const el of $$('[data-late]')) el.hidden = false;
    for (const el of $$('[data-due]')) el.hidden = true;
  }

  const box = $('[data-weeks]');
  if (!box) return;

  // 누를 수 있는 곳은 여기서 버튼이 된다. 스크립트가 없으면 글로 남아, 눌러도 아무 일 없는 버튼이 보이지 않는다
  for (const el of $$('[data-press], .row[data-open], [data-go]', box)) {
    const button = document.createElement('button');
    button.type = 'button';
    for (const { name, value } of [...el.attributes]) if (name !== 'data-press') button.setAttribute(name, value);
    if (el.dataset.press) { button.setAttribute('aria-controls', el.dataset.press); button.setAttribute('aria-expanded', 'false'); }
    button.append(...el.childNodes);
    el.replaceWith(button);
  }
  const weeks = $$('[data-check=week]', box).sort((a, b) => a.dataset.week.localeCompare(b.dataset.week));
  // 누른 잔의 질문은 잔 바로 밑에서 펴진다. 스크립트가 없으면 질문 목록은 화면 아래에 그대로 있다
  for (const week of weeks) $('.strip', week)?.after($('.details', week));
  const prev = $('[data-check=prev-week]'), next = $('[data-check=next-week]');
  let now = weeks.length - 1;

  function show(i, push) {
    if (i < 0 || i >= weeks.length) return;
    const from = weeks[now], to = weeks[i], focused = from.contains(document.activeElement) && document.activeElement.closest('[data-ai]');
    const levels = new Map($$('[data-ai]', from).map((g) => [g.dataset.ai, $('.liquid', g)?.style.getPropertyValue('--l') ?? '100%']));
    now = i;
    for (const w of weeks) w.classList.toggle('on', w === to);
    $('[data-now]').textContent = to.dataset.label;
    $('[data-pos]').textContent = `${weeks.length}주 중 ${i + 1}번째`;
    prev.setAttribute('aria-disabled', i === 0);
    next.setAttribute('aria-disabled', i === weeks.length - 1);
    if (focused) $(`[data-ai="${focused.dataset.ai}"]`, to)?.focus({ preventScroll: true });
    if (push) {
      history.replaceState(null, '', `?week=${to.dataset.week}`);
      $('[data-nowak]').hidden = true;
      if (from !== to && !still.matches) {
        // 지난 높이에서 새 높이로 술이 움직여, 달라진 만큼이 눈에 보이게 한다
        for (const g of $$('[data-ai]', to)) {
          const liquid = $('.liquid', g);
          if (!liquid) continue;
          const level = liquid.style.getPropertyValue('--l');
          liquid.style.transition = 'none';
          liquid.style.setProperty('--l', levels.get(g.dataset.ai));
          liquid.getBoundingClientRect();
          liquid.style.transition = '';
          requestAnimationFrame(() => requestAnimationFrame(() => liquid.style.setProperty('--l', level)));
        }
      }
    }
  }

  const asked = new URLSearchParams(location.search).get('week');
  const at = weeks.findIndex((w) => w.dataset.week === asked);
  $('[data-nowak]').hidden = !asked || at >= 0;
  show(at >= 0 ? at : weeks.length - 1, false);

  prev.addEventListener('click', () => show(now - 1, true));
  next.addEventListener('click', () => show(now + 1, true));
  document.addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (e.key === 'ArrowLeft') show(now - 1, true);
    else if (e.key === 'ArrowRight') show(now + 1, true);
    else if (e.key === 'Escape') for (const g of $$('[aria-expanded=true]', weeks[now])) g.click();
  });

  // 손가락으로 옆으로 밀기: 오른쪽으로 밀면 지난주가 따라온다
  let start = null, dragged = false;
  box.addEventListener('pointerdown', (e) => {
    dragged = false;
    if (e.isPrimary && e.pointerType !== 'mouse') start = { x: e.clientX, y: e.clientY, id: e.pointerId };
  });
  box.addEventListener('pointermove', (e) => {
    if (!start || e.pointerId !== start.id) return;
    const dx = e.clientX - start.x, dy = e.clientY - start.y;
    if (!dragged && Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.5) { dragged = true; box.classList.add('drag'); }
    if (dragged && !still.matches) {
      const end = (dx > 0 && now === 0) || (dx < 0 && now === weeks.length - 1);
      box.style.transform = `translateX(${Math.max(-90, Math.min(90, end ? dx / 5 : dx / 2))}px)`;
    }
  });
  const drop = (e) => {
    if (!start || e.pointerId !== start.id) return;
    const dx = e.clientX - start.x;
    start = null;
    box.classList.remove('drag');
    box.style.transform = '';
    if (dragged && e.type === 'pointerup' && Math.abs(dx) > 60) show(dx > 0 ? now - 1 : now + 1, true);
  };
  box.addEventListener('pointerup', drop);
  box.addEventListener('pointercancel', drop);
  // 민 손가락이 잔 위에서 떨어져도 잔이 열리지 않게 한다
  box.addEventListener('click', (e) => { if (dragged && e.detail) { e.stopPropagation(); e.preventDefault(); } dragged = false; }, true);

  // 장부의 줄: AI 줄은 그 AI의 질문을 열고, 표의 주는 그 주로 넘긴다
  box.addEventListener('click', (e) => {
    const go = e.target.closest('tr')?.querySelector('[data-go]');
    if (go) {
      const i = weeks.findIndex((w) => w.dataset.week === go.dataset.go);
      if (i >= 0 && i !== now) { show(i, true); weeks[i].scrollIntoView({ behavior: still.matches ? 'auto' : 'smooth' }); }
      return;
    }
    const row = e.target.closest('[data-open]');
    if (!row) return;
    const cup = $(`[data-check=glass][data-ai="${row.dataset.open}"]`, row.closest('[data-check=week]'));
    // 초점도 잔으로 옮긴다. 다음 Tab이 펼친 질문으로 이어진다
    cup.focus({ preventScroll: true });
    if (cup.getAttribute('aria-expanded') === 'true') $('.strip', cup.closest('[data-check=week]')).scrollIntoView({ block: 'start', behavior: still.matches ? 'auto' : 'smooth' });
    else cup.click();
  });

  box.addEventListener('click', (e) => {
    const cup = e.target.closest('[data-check=glass]');
    if (!cup) return;
    const open = cup.getAttribute('aria-expanded') !== 'true', week = cup.closest('[data-check=week]');
    for (const other of $$('[data-check=glass]', week)) other.setAttribute('aria-expanded', 'false');
    for (const d of $$('[data-check=detail]', week)) d.classList.remove('open');
    cup.setAttribute('aria-expanded', open);
    if (open) {
      const d = document.getElementById(cup.getAttribute('aria-controls'));
      d.classList.add('open');
      // 잔을 맨 위에 두고 그 밑에 펴지게 한다. 펴진 것만 보이면 어느 잔을 눌렀는지 사라진다
      $('.strip', week).scrollIntoView({ block: 'start', behavior: still.matches ? 'auto' : 'smooth' });
    }
  });

  // 주마다 판정 바로 아래에 버튼이 있다. 보이는 주의 주소를 보낸다
  box.addEventListener('click', async (e) => {
    const button = e.target.closest('[data-share]');
    if (!button) return;
    const status = $('[data-shared]', button.closest('[data-check=week]'));
    const url = `${location.origin}${location.pathname.replace(/index\.html$/, '')}?week=${weeks[now].dataset.week}`;
    const say = (text) => { status.textContent = text; };
    try {
      if (navigator.share) { await navigator.share({ title: document.title, url }); say(''); }
      else { await navigator.clipboard.writeText(url); say('주소를 복사했습니다. 붙여 넣어 보내세요.'); }
    } catch (e) {
      if (e.name !== 'AbortError') say(`복사하지 못했습니다. 이 주소를 길게 눌러 복사하세요: ${url}`);
    }
  });
})();
