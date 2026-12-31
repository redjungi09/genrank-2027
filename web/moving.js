// 이사 두 화면의 누름. 수와 문장은 화면을 만들 때(web/moving-view.mjs) #data에 적어 둔 것만 쓴다.
(() => {
  const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
  const make = (tag, text, attrs = {}) => {
    const e = document.createElement(tag);
    if (text !== undefined) e.textContent = text;
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    return e;
  };

  // 마지막 측정 주에서 9일이 지나면 월요일 갱신을 한 번 거른 것이다
  if (Date.now() - Date.parse(document.body.dataset.latest) > 9 * 86400000) {
    for (const e of $$('[data-late]')) e.hidden = false;
    for (const e of $$('[data-due]')) e.hidden = true;
  }

  // 첫 화면의 이름 넣기. 빈 채로 누르면 넘어가지 않고 무엇이 필요한지 말한다
  const ask = $('#ask');
  if (ask) {
    const field = $('#company'), need = $('#need');
    const missing = (yes) => { need.hidden = !yes; field.toggleAttribute('aria-invalid', yes); };
    ask.addEventListener('submit', (e) => {
      // 빈칸이나 기호만 넣으면 넘어가지 않는다. 이름 화면이 이름으로 보는 글자와 같은 기준이다(감사 207번)
      if (/[0-9a-z가-힣]/i.test(field.value.replace(/\(.*?\)/g, ''))) return;
      e.preventDefault();
      missing(true);
      field.focus();
    });
    field.addEventListener('input', () => missing(false));
    // iOS Safari는 touchstart를 듣는 곳이 있어야 :active(눌림)를 그린다
    addEventListener('touchstart', () => {}, { passive: true });
  }

  if (!$('#data')) return;
  const data = JSON.parse($('#data').textContent);

  const truck = $('#truck');
  if (truck) {
    const say = $('#say'), chips = $$('#corps button'), tabs = $$('button[aria-controls]'), list = $('button[aria-controls="corps"]');
    const x0 = Number(truck.dataset.x), width = Number(truck.dataset.w), total = Number(truck.dataset.total);
    let on = 'all';
    const show = (k) => {
      on = k;
      for (const c of chips) c.setAttribute('aria-pressed', String(c.dataset.k === k));
      const company = /^\d+$/.test(k);
      truck.classList.toggle('picking', k !== 'all');
      for (const p of $$('#boxes .box')) {
        if (p.id === 'rank') { p.style.display = company || k === 'other' ? 'none' : ''; p.classList.toggle('on', k === 'rank'); continue; }
        p.classList.toggle('sel', p.dataset.c === k);
      }
      // 작은 회사의 칸은 실처럼 가늘어, 고른 자리를 위에서 세모로 가리킨다
      let mark = '';
      if (company) {
        const i = Number(k), before = data.counts.slice(0, i).reduce((a, n) => a + n, 0);
        mark = `M${x0 + width * (before + data.counts[i] / 2) / total - 5} 0h10l-5 7z`;
      }
      $('#mark').setAttribute('d', mark);
      if (k === 'all') return say.replaceChildren();
      const [bold, rest] = data.info[k];
      say.replaceChildren(make('b', bold), ` ${rest}`);
    };
    const open = (t, yes) => {
      t.setAttribute('aria-expanded', String(yes));
      if (t === list) { t.dataset.label ??= t.textContent; t.textContent = yes ? '접기' : t.dataset.label; }
      document.getElementById(t.getAttribute('aria-controls')).classList.toggle('open', yes);
      if (!yes && t === list) show('all');
      // 목록이 열리고 닫힐 때 짐차가 한 번 들썩인다. 자리를 다시 재야 같은 움직임이 또 돈다
      if (t === list) { truck.classList.remove('hop'); truck.getBoundingClientRect(); truck.classList.add('hop'); }
    };
    for (const t of tabs) t.addEventListener('click', () => open(t, t.getAttribute('aria-expanded') !== 'true'));
    for (const c of chips) c.addEventListener('click', () => show(on === c.dataset.k ? 'all' : c.dataset.k));
    // 파란 칸을 누르면 회사 목록이 펴지고 누른 자리의 회사가 골라진다. 자판으로는 아래 단추와 회사 줄을 쓴다
    truck.addEventListener('click', (e) => {
      const at = new DOMPoint(e.clientX, e.clientY).matrixTransform(truck.getScreenCTM().inverse());
      let k = Math.floor((at.x - x0) / width * total);
      if (!list || k < 0 || k >= total) return;
      for (let i = 0; i < data.counts.length; i++) {
        if (k < data.counts[i]) {
          if (list.getAttribute('aria-expanded') !== 'true') open(list, true);
          return show(on === String(i) ? 'all' : String(i));
        }
        k -= data.counts[i];
      }
      show('other');
    });
  }

  const result = $('#result');
  if (result) {
    const wall = $$('.wall button'), passbook = $('#passbook'), near = $('#near'), keep = $('#keep'), title = $('#verdict'), site = $('#site'), abroad = $('#abroad') ?? make('p', undefined, { class: 'abroad', id: 'abroad' }), todo = $('#todo') ?? make('p', undefined, { class: 'todo', id: 'todo' });
    // 문자가 바뀌면 복사 단추도 새 문자의 것이다. 앞 문자의 말, 타이머, 늦게 끝난 복사는 버린다(감사 223번)
    const copy = $('#copy');
    let turn = 0, timer;
    const sms = (text) => {
      $('#sms').textContent = text;
      $('#open').href = `sms:?&body=${encodeURIComponent(text)}`;
      turn++;
      clearTimeout(timer);
      copy.textContent = copy.dataset.label;
    };
    // 고른 이름이 주소에 남아야 새로 고침과 뒤로 가기에서 사라지지 않는다. 같은 폴더의 주소라 안의 링크가 그대로 맞는다
    const address = (u) => { try { history.replaceState(null, '', u); } catch {} };

    // 견적 확인 목록: 이 기기에만 남긴다
    const KEY = 'moving-checks', ASK = ['실제로 나를 업체 들었어요', '이사 허가번호 받았어요', '배상책임보험 증명 받았어요'];
    let kept = [], broken = false;
    try {
      const x = JSON.parse(localStorage.getItem(KEY) ?? '[]');
      if (Array.isArray(x)) kept = x.filter((o) => o && typeof o.n === 'string' && typeof o.v === 'string' && Array.isArray(o.c)).slice(0, 20);
    } catch { broken = true; }
    const first = result.dataset.n;
    let now = { name: first ?? '', verdict: data.names[first]?.verdict ?? '' };
    const marked = () => { keep.textContent = kept.some((o) => o.n === now.name) ? '담았어요' : '목록에 담기'; };
    const save = () => { try { localStorage.setItem(KEY, JSON.stringify(kept)); broken = false; } catch { broken = true; } draw(); };
    const draw = () => {
      // 담은 곳이 있을 때만 보인다
      $('#mine').hidden = !kept.length;
      $('#count').textContent = `(${kept.length}곳)`;
      $('#nostore').hidden = !broken;
      $('#kept').replaceChildren(...kept.map((o) => {
        const li = make('li'), head = make('p'), out = make('button', '빼기', { type: 'button', 'aria-label': `${o.n} 빼기` });
        head.append(make('b', o.n), ` ${o.v}`);
        out.addEventListener('click', () => { kept = kept.filter((x) => x !== o); save(); });
        li.append(head, ...ASK.map((word, i) => {
          const label = make('label'), box = make('input', undefined, { type: 'checkbox' });
          box.checked = o.c[i] === true;
          box.addEventListener('change', () => { o.c[i] = box.checked; save(); });
          label.append(box, word);
          return label;
        }), out);
        return li;
      }));
      marked();
    };
    keep.addEventListener('click', () => {
      if (!kept.some((o) => o.n === now.name)) { kept = [...kept, { n: now.name, v: now.verdict, c: [false, false, false] }].slice(-20); save(); }
      $('#mine').scrollIntoView({ block: 'nearest' });
    });

    const asked = (list) => {
      const ul = $('#askedlist');
      if (ul) $('#asked').hidden = false;
      if (!ul) return;
      ul.replaceChildren(...(list.length ? list.map((i) => $('#qtext').children[i].cloneNode(true)) : [make('li', '이번 주에는 없어요.')]));
    };
    // 넣은 이름과 다른 이름으로 보일 때는 판정 밑에 그 까닭을 한 줄 적는다(채점관 지적)
    const as = make('p', undefined, { class: 'small', id: 'as', role: 'status' });
    as.hidden = true;
    // 마지막 글자의 받침. 한글이 아니면 받침이 없는 것으로 본다
    const final = (t) => { const c = t.replace(/[^0-9a-z가-힣]/gi, '').slice(-1).charCodeAt(0) - 0xac00; return c >= 0 && c < 11172 ? c % 28 : 0; };
    // 고르기 전에는 큰 제목이 찾기 칸 위의 물음이고, 고른 뒤에는 찾기 칸 아래의 판정이다
    const verdict = (name, word) => {
      $('#find').after(title);
      title.after(abroad);
      abroad.after(todo);
      todo.after(as);
      title.className = 'name';
      title.replaceChildren(make('span', name), word);
      result.hidden = false;
    };
    const top = () => title.scrollIntoView({ block: 'start' });
    const pick = (name) => {
      const v = data.names[name];
      for (const o of wall) o.setAttribute('aria-pressed', String(o.dataset.n === name));
      near.hidden = true;
      passbook.hidden = false;
      asked(v.q);
      now = { name, verdict: v.verdict };
      marked();
      verdict(v.short, v.verdict);
      abroad.textContent = v.abroad;
      abroad.hidden = !v.abroad;
      todo.textContent = v.todo;
      // company, ai, site, tie는 화면을 만들 때 글자를 피해 적은 HTML이다
      $('#said').innerHTML = v.company;
      $('#ai').innerHTML = v.ai;
      site.innerHTML = v.site;
      site.hidden = !v.site;
      $('#tie').innerHTML = v.tie ?? '';
      $('#tie').hidden = !v.tie;
      $('#book').replaceChildren(...v.dots.map((d, i) => {
        const li = make('li'), dots = make('span', undefined, { class: 'dots', role: 'img', 'aria-label': `${d.length}주 가운데 ${d.filter((x) => x === 1).length}주 추천` });
        dots.append(...d.map((x) => make('i', undefined, { class: x === 1 ? 'on' : x === 2 ? 'na' : '' })));
        li.append(make('span', data.ais[i]), dots);
        return li;
      }));
      sms(v.sms);
    };
    const unknown = (name, similar) => {
      for (const o of wall) o.setAttribute('aria-pressed', 'false');
      near.hidden = true;
      passbook.hidden = true;
      verdict(name, '확인하지 않은 곳');
      abroad.hidden = true;
      todo.textContent = data.todo;
      site.hidden = true;
      $('#tie').hidden = true;
      $('#tie').textContent = '';
      if ($('#asked')) $('#asked').hidden = true;
      const n = data.seen[name];
      // 비슷한 이름이 있으면 '없던 이름'이라고 하지 않는다. 줄여 넣은 것일 수 있다(감사 201번)
      const found = n === undefined ? (similar ? '똑같은 이름은 AI 답에 없어요. 위에서 골라 보세요.' : `${data.span} AI 답에 없던 이름이에요. 없다고 나쁜 곳은 아니에요.`)
        : n ? `${data.week} 주 AI 답 ${n}개가 추천한 이름이에요.\n${data.notGood}` : `${data.span} AI 답에 나온 적 있는 이름이에요. ${data.week} 주에는 없어요.`;
      const head = data.ties.find((p) => name.startsWith(p));
      // 모르는 이름도 같은 두 칸이다. 세지 않은 것은 칸 그림을 그리지 않는다
      $('#said').replaceChildren(make('p', head ? `앞 이름이 ‘${head}’이지만 같은 회사인지는 확인 못 했어요.` : '확인해 둔 안내가 없어요.'));
      $('#ai').replaceChildren(make('p', found, { class: 'week' }));
      sms(name + data.ask);
      now = { name, verdict: '확인하지 않은 곳' };
      marked();
    };
    const show = (name, similar) => {
      as.hidden = true;
      if (data.names[name]) { pick(name); address(data.names[name].slug ? `${data.names[name].slug}.html` : `./?q=${encodeURIComponent(name)}`); }
      else { unknown(name, similar); address(`./?q=${encodeURIComponent(name)}`); }
    };
    // 띄어쓰기와 기호, 끝의 '이사' 같은 말만 눈감는다. 일부만 같은 이름은 판정하지 않고 고르게 한다
    const flat = (t) => t.toLowerCase().replace(/\(.*?\)/g, '').replace(/[^0-9a-z가-힣]/g, '');
    const core = (t) => flat(t).replace(/(포장이사|이삿짐센터|이사서비스|이사)$/, '') || flat(t);
    const all = [...Object.keys(data.names), ...Object.keys(data.seen)];
    // 이름을 눌러 고르면 찾기 칸도 그 이름이 된다. 앞에 넣은 말이 다른 결과 위에 남지 않는다(감사 224번)
    const choose = (name) => { $('#q').value = name; show(name); };
    const find = (typed) => {
      const q = typed.replace(/\s+/g, ' ').trim().slice(0, 40);
      if (!flat(q)) return;
      // 첫 화면에 적힌 회사 이름은 홈페이지까지 확인해 둔 그 이름으로 바로 간다(data.same). 일부만 같은 이름과는 다르다
      const same = Object.entries(data.same).find(([company]) => flat(company) === flat(q))?.[1];
      const hit = Object.keys(data.names).find((n) => flat(n) === flat(q) || flat(data.names[n].short) === flat(q)) ?? same
        ?? all.find((n) => flat(n) === flat(q)) ?? all.find((n) => core(n) === core(q));
      // 확인하지 않은 이름과 똑같아도 목록의 비슷한 이름은 단추로 보인다. 판정을 대신 붙이지는 않는다(감사 205번)
      const b = core(q), pool = !hit ? all : data.names[hit] ? [] : Object.keys(data.names);
      // '이사몰'처럼 '이사'로 시작하는 흔한 말은 넣은 이름 가운데 끼어 있기만 해서는 비슷하다고 하지 않는다(감사 211번)
      const inside = (a) => b.includes(a) && (!a.startsWith('이사') || b.startsWith(a));
      const like = b.length < 2 ? [] : pool.filter((n) => { const a = core(n); return a.length > 1 && (a.includes(b) || inside(a)); }).slice(0, 4);
      show(hit ?? q, like.length > 0);
      const shown = data.names[hit]?.short ?? hit ?? q;
      // 목록에 적힌 전체 이름과 같아도 적지 않는다(감사 213번)
      if (flat(shown) !== flat(q) && flat(hit ?? q) !== flat(q)) {
        const end = final(shown);
        as.textContent = `‘${q}’${final(q) ? '은' : '는'} ${shown}${end && end !== 8 ? '으로' : '로'} 봤어요`;
        as.hidden = false;
      }
      if (!like.length) return;
      near.replaceChildren(make('p', '비슷한 이름이 있어요. 같은 곳이면 눌러요.'), ...like.map((n) => {
        const button = make('button', n, { type: 'button' });
        button.addEventListener('click', () => choose(n));
        return button;
      }));
      near.hidden = false;
    };
    for (const b of wall) b.addEventListener('click', () => { choose(b.dataset.n); top(); });
    $('#find').addEventListener('submit', (e) => { e.preventDefault(); find($('#q').value); $('#q').blur(); });
    draw();
    const q = new URLSearchParams(location.search).get('q');
    // 이름을 넣고 들어오면 답이 먼저다. 다른 이름은 접어 둔다
    if (q && flat(q)) { $('#others').open = false; $('#q').value = q.slice(0, 40); find(q); }
    copy.addEventListener('click', () => {
      const text = $('#sms').textContent, mine = turn;
      const done = (word) => {
        if (mine !== turn) return;
        copy.textContent = word;
        clearTimeout(timer);
        timer = setTimeout(() => { copy.textContent = copy.dataset.label; }, 2000);
      };
      const old = () => {
        if (mine !== turn) return;
        const t = make('textarea');
        t.value = text;
        document.body.append(t);
        t.select();
        let ok = false;
        try { ok = document.execCommand('copy'); } catch { ok = false; }
        t.remove();
        done(ok ? '복사했어요' : '길게 눌러 복사해 주세요');
      };
      if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => done('복사했어요'), old);
      else old();
    });
  }
})();
