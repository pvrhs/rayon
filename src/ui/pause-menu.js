// Меню паузы одной полосой вкладок и колесо оружия, раскладка как в GTA 5 на ПК.
const el = (t, c, s) => {
  const o = document.createElement(t);
  if (c) o.className = c;
  if (s !== undefined) o.textContent = s;
  return o;
};

export function makeHub({ bar, tabs, info, onClose }) {
  const K = Object.keys(tabs), H = document.documentElement.classList;
  let tab = null, btns = {};
  const build = () => {
    const top = el('div', 'head'),
      nav = el('nav'),
      who = el('p'),
      x = el('button', 'x', matchMedia('(pointer: coarse)').matches ? 'закрыть' : 'Esc');
    x.type = 'button';
    x.setAttribute('aria-label', 'закрыть меню');
    x.onclick = () => hub.close();
    top.append(el('h2', '', 'район'), who, x);
    nav.setAttribute('role', 'tablist');
    for (const k of K) {
      const b = el('button', '', k);
      b.type = 'button';
      b.setAttribute('role', 'tab');
      b.onclick = () => hub.open(k);
      btns[k] = b;
      nav.append(b);
    }
    bar.replaceChildren(top, nav);
    hub.who = who;
  };
  const hub = {
    K,
    pages: tabs,
    get on() {
      return tab !== null;
    },
    get tab() {
      return tab;
    },
    open(k = K[0]) {
      if (tab === k) return;
      const was = tab;
      tab = k;
      if (was) tabs[was].hide();
      if (!was) {
        H.add('hub');
        bar.hidden = false;
      }
      for (const n of K) btns[n].setAttribute('aria-selected', n === k);
      hub.who.textContent = info();
      btns[k].scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
      tabs[k].show();
      document.activeElement?.blur?.();
    },
    step(d) {
      hub.open(K[(K.indexOf(tab) + d + K.length) % K.length]);
    },
    close(back = true) {
      if (!tab) return;
      const was = tab;
      tab = null;
      tabs[was].hide();
      H.remove('hub');
      bar.hidden = true;
      onClose(back);
    },
  };
  build();
  return hub;
}

// колесо: держишь Tab, ведёшь мышкой к ячейке, отпускаешь
export function makeWheel({ box, hands, face, pick }) {
  const NS = 'http://www.w3.org/2000/svg', N = 9, R0 = 104, R1 = 232, C = 250;
  let on = false, x = 0, y = 0, k = -1;
  const seg = [];
  const pt = (r, a) => `${C + Math.sin(a) * r} ${C - Math.cos(a) * r}`,
    svg = document.createElementNS(NS, 'svg'),
    mid = el('div', 'mid');
  svg.setAttribute('viewBox', '0 0 500 500');
  for (let i = 0; i < N; i++) {
    const a = (i - 0.5) / N * 6.2832 + 0.014,
      b = (i + 0.5) / N * 6.2832 - 0.014,
      q = document.createElementNS(NS, 'path');
    q.setAttribute(
      'd',
      `M${pt(R0, a + 0.012)}L${pt(R1, a)}A${R1} ${R1} 0 0 1 ${pt(R1, b)}L${pt(R0, b - 0.012)}A${R0} ${R0} 0 0 0 ${
        pt(R0, a + 0.012)
      }Z`,
    );
    svg.append(q);
    const c = el('div', 'it'), m = i / N * 6.2832, r = (R0 + R1) / 2;
    c.style.setProperty('--x', Math.sin(m) * r / 500);
    c.style.setProperty('--y', -Math.cos(m) * r / 500);
    seg.push([q, c]);
  }
  box.append(svg, ...seg.map((s) => s[1]), mid);
  const mark = (i) => {
    k = i;
    seg.forEach(([q], j) => q.classList.toggle('on', j === i));
    const v = i < 0 ? null : hands.slots[i], f = v === null || v === undefined ? null : face(v);
    mid.replaceChildren(
      el('strong', '', f ? f.name : i < 0 ? '' : 'пусто'),
      el('span', '', f && f.count ? String(f.count) : ''),
    );
  };
  const at = (
    dx,
    dy,
  ) => (Math.hypot(dx, dy) < 26 ? k : Math.round(((Math.atan2(dx, -dy) + 6.2832) % 6.2832) / (6.2832 / N)) % N);
  const w = {
    get on() {
      return on;
    },
    get k() {
      return k;
    },
    open() {
      if (on) return;
      on = true;
      x = y = 0;
      seg.forEach(([q, c], i) => {
        const v = hands.slots[i], f = v === null || v === undefined ? null : face(v);
        c.innerHTML = f ? f.html : '';
        c.append(el('b', '', f ? f.count : ''));
        q.classList.toggle('off', !f || !f.have);
        c.classList.toggle('off', !f || !f.have);
      });
      box.hidden = false;
      mark(hands.slots.indexOf(hands.mode));
    },
    move(dx, dy) {
      x += dx;
      y += dy;
      const l = Math.hypot(x, y);
      if (l > 90) {
        x *= 90 / l;
        y *= 90 / l;
      }
      mark(at(x, y));
    },
    turn(d) {
      mark((Math.max(0, k) + d + N) % N);
      x = y = 0;
    },
    close(take = true) {
      if (!on) return;
      on = false;
      box.hidden = true;
      if (take && k >= 0 && hands.slots[k] !== hands.mode) pick(k);
    },
  };
  // пальцем: просто нажать на ячейку
  seg.forEach(([q], i) =>
    q.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      mark(i);
      w.close();
    })
  );
  box.addEventListener('pointerdown', (e) => {
    if (e.target === box) w.close(false);
  });
  return w;
}

// простая страница: слева список или выбор, справа кнопки
export function page(box) {
  let L, R;
  const fresh = () => {
    L = el('div', 'list');
    R = el('div', 'info');
  };
  fresh();
  return {
    box(t) {
      const o = el('div', 'rows');
      L.append(el('h3', '', t), o);
      return o;
    },
    seg(t, opts, cur, put) {
      const g = el('div', 'seg');
      g.setAttribute('role', 'group');
      g.setAttribute('aria-label', t);
      for (const [v, n] of opts) {
        const b = el('button', '', n);
        b.type = 'button';
        b.setAttribute('aria-pressed', v === cur);
        b.onclick = () => put(v);
        g.append(b);
      }
      L.append(el('h3', '', t), g);
    },
    side([t, f]) {
      const b = el('button', '', t);
      b.type = 'button';
      b.onclick = () => f(b);
      R.append(b);
    },
    on() {
      box.replaceChildren(L, R);
      box.hidden = false;
    },
    off() {
      box.hidden = true;
      fresh();
    },
  };
}
