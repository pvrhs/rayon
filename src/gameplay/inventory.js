import * as THREE from 'three';
import { canvas, clamp, tex } from '../core/utils.js';

// Карманы: что лежит, что с этим сделать, что из этого собрать. Плюс малая нужда, как в девяностых за гаражами.
const I = (s) => `<svg viewBox="0 0 48 48" aria-hidden="true">${s}</svg>`,
  P = (d, f, x = '') => `<path d="${d}" fill="${f}" ${x}/>`,
  L = (d, c, w = 2) =>
    `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`,
  C = (x, y, r, f) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}"/>`;
const BOT = P('M20 4h8v10c0 4 5 5 5 11v17a3 3 0 0 1-3 3H18a3 3 0 0 1-3-3V25c0-6 5-7 5-11z', '#4e7a45') +
    P('M15 27h18v10H15z', '#c9bd98') + L('M19 24v16', 'rgba(255,255,255,.35)'),
  PET = (x, y, a) =>
    `<g transform="translate(${x} ${y}) rotate(${a})">${P('M-4-11h8v24h-8z', '#b52d25')}${
      P('M-4-3h8v5h-8z', '#d8c23a')
    }${L('M0-11c0-4 3-4 3-8', '#a9a598', 1.5)}</g>`;
export const THINGS = {
  bottle: ['бутылка', I(BOT), 'в руки'],
  molotov: [
    'молотов',
    I(
      BOT + P('M20 5c-5-2-3 6-6 8 6 0 8-2 10-4 2 3 5 4 9 3-3-3-1-8-5-8z', '#d8cdb4') +
        P('M24 0c3 3 6 5 3 9-2-1-4-1-5 0-2-3 2-5 2-9z', '#f08a2c'),
    ),
    'в руки',
  ],
  petard: ['петарды', I(PET(17, 26, -14) + PET(30, 26, 12)), 'в руки'],
  bomb: [
    'связка петард',
    I(PET(14, 27, -6) + PET(23, 25, 0) + PET(32, 27, 6) + P('M8 25h31v7H8z', '#2d3032')),
    'в руки',
  ],
  smoke: [
    'дымовуха',
    I(
      C(24, 28, 12, '#c9ccc9') + L('M14 24l20 8M13 30l18 8M18 18l17 7', '#8f9493', 1.5) +
        L('M24 16c-4-4 4-6 0-12', '#b9bdbd', 3),
    ),
    'бросить под ноги',
  ],
  bint: [
    'бинт',
    I(
      P('M8 16h26a8 8 0 0 1 0 18H8z', '#e6e2d6') + C(34, 25, 8.5, '#d2ccbb') + C(34, 25, 3, '#8d8776') +
        P('M15 19h4v12h-4zM11 23h12v4H11z', '#b5342c'),
    ),
    'перевязаться',
  ],
  hleb: [
    'хлеб',
    I(
      P('M6 22c0-8 8-10 18-10s18 2 18 10c0 3-2 4-3 5v9H9v-9c-1-1-3-2-3-5z', '#a5672f') +
        L('M15 17l4 6M23 16l4 6M31 17l4 6', '#d9a55f', 2.500),
    ),
    'съесть',
  ],
  semki: [
    'семки',
    I(
      P('M13 8l22 0 3 34H10z', '#2f5f9a') + P('M11 18h26l1 12H10z', '#e5dfcf') +
        [[17, 24], [24, 23], [31, 25]].map(([x, y]) => P(`M${x} ${y - 4}c3 3 3 6 0 8-3-2-3-5 0-8z`, '#25211d')).join(
          '',
        ),
    ),
    'погрызть',
  ],
  sigi: [
    'сигареты',
    I(
      P('M12 14h24v29H12z', '#e9e5da') + P('M12 14h24v11H12z', '#a5261f') +
        P('M16 5h4v10h-4zM22 3h4v12h-4z', '#f3f1ea') + P('M16 5h4v4h-4zM22 3h4v4h-4z', '#cf9a55'),
    ),
    'закурить',
  ],
  rag: [
    'тряпка',
    I(
      P('M7 15c8-7 13 2 20-3s10-1 14 2c-3 6 1 11-1 19-8 5-12-1-19 3s-10 1-13-2c3-7-3-12-1-19z', '#b9a98a') +
        L('M13 20c6-3 10 2 16-1M14 29c6-3 11 2 19-2', '#8f8168'),
    ),
  ],
  gas: [
    'бензин',
    I(
      P('M9 13h20l10 8v22H9z', '#a5261f') + P('M12 6h14v7h-4v-3h-6v3h-4z', '#7d1c17') +
        P('M32 8l8 7-3 3-7-6z', '#d8c23a') + L('M16 22l14 15M30 22L16 37', '#7d1c17', 3),
    ),
  ],
  nail: [
    'гвозди',
    I(
      [[14, -18], [24, 4], [33, 22]].map(([x, a]) =>
        `<g transform="translate(${x} 24) rotate(${a})">${
          P('M-4-17h8v3h-8z', '#aab0b3') + P('M-1.500-14h3V12L0 18l-1.500-6z', '#8a9195')
        }</g>`
      ).join(''),
    ),
  ],
  tape: [
    'изолента',
    I(C(24, 24, 17, '#2b4f86') + C(24, 24, 9, '#c9bd98') + C(24, 24, 6.500, '#16181a') + L('M24 41h15', '#2b4f86', 5)),
  ],
  odek: [
    'одеколон «Тройной»',
    I(
      P('M19 4h10v7H19z', '#c9a94a') + P('M12 14h24v29H12z', '#7fae7d') + P('M15 21h18v14H15z', '#e9e5d2') +
        L('M19 25h10M19 30h10', '#4e7a45'),
    ),
  ],
  ball: ['теннисный шарик', I(C(24, 25, 14, '#eceae2') + L('M12 20c8 4 17 3 23-3', '#c4c0b3', 1.500))],
  paper: [
    'газета',
    I(
      P('M7 9h27v32H7z', '#d9d5c8') + P('M34 14h6v27H34z', '#bdb8a9') + P('M11 13h19v5H11z', '#3a3c3d') +
        L('M11 23h8M11 27h8M11 31h8M11 35h8M23 23h7M23 27h7M23 31h7M23 35h7', '#7d7b73', 1.500),
    ),
  ],
  nbat: [
    'бита с гвоздями',
    I(
      P('M9 43l-4-4L26 14c3-4 6-9 11-10s8 4 6 8-7 6-10 10z', '#b08a56') + L('M5 39l9-9M9 43l9-9', '#23201e', 4) +
        L('M28 8l-3-5M36 2l0-3M43 14l5 1M34 21l5 4M24 17l-5-2M30 13l3 3', '#c3c9cc', 2.200),
    ),
    'в руки',
  ],
};
const MAKE = [
    ['molotov', 1, { bottle: 1, rag: 1, gas: 1 }],
    ['nbat', 1, { nail: 5, tape: 1 }],
    ['bomb', 1, { petard: 5, tape: 1 }],
    ['smoke', 1, { ball: 1, paper: 1 }],
    ['bint', 1, { rag: 1, odek: 1 }],
  ],
  KEYS = Object.keys(THINGS),
  WHY = {
    molotov: 'горит, как положено',
    nbat: 'бьёт больнее обычной',
    bomb: 'валит с ног и мнёт машины',
    smoke: 'в дыму мусора тебя теряют',
    bint: 'лечит полностью',
  };
// что лежит в мусорках: вес, вещь, сколько
const JUNK = [
  [3, 'rag', 1],
  [3, 'paper', 1],
  [2, 'nail', 3],
  [1.5, 'tape', 1],
  [1.4, 'ball', 1],
  [1.2, 'odek', 1],
  [2.5, 'bottle', 1],
  [0.8, 'semki', 1],
  [1.2, 'rub', 4],
  [1.2, null, 0],
];
export function makePack({ box, scene, world, hands, talk, life, audio, boom, net, api }) {
  const bag = talk.bag;
  for (const k of KEYS) if (k !== 'bottle' && k !== 'molotov') bag[k] = bag[k] | 0;
  hands.slots.forEach((v, i) => {
    if (typeof v === 'string' && !THINGS[v]) hands.slots[i] = null;
  });
  let on = false, sel = null;
  const p = api.p;
  const num = (k) => (k === 'bottle' ? hands.count : bag[k] | 0),
    add = (k, n) => {
      if (k === 'bottle') hands.give(clamp(hands.count + n, 0, 9));
      else bag[k] = clamp((bag[k] | 0) + n, 0, 99);
    },
    done = () => {
      talk.save();
      hands.refresh();
      if (on) draw();
    };
  const el = (t, c, s) => {
      const o = document.createElement(t);
      if (c) o.className = c;
      if (s !== undefined) o.textContent = s;
      return o;
    },
    btn = (s, f, c) => {
      const o = el('button', c, s);
      o.type = 'button';
      o.onclick = f;
      return o;
    };
  // ── что делает вещь ──
  const smokes = [],
    eat = (hp, t) => {
      api.heal(hp);
      audio.hit('munch', p);
      api.say(t);
    };
  const USE = {
      bottle: () => hands.pick(1),
      molotov: () => hands.pick(4),
      petard: () => hands.pick(3),
      bomb: () => hands.pick(3),
      nbat: () => hands.pick(5),
      hleb: () => {
        add('hleb', -1);
        eat(45, 'хлеб, свежий');
      },
      semki: () => {
        add('semki', -1);
        eat(12, 'семки жареные');
      },
      bint: () => {
        add('bint', -1);
        api.heal(100);
        audio.hit('swing', p);
        api.say('перевязался, как новый');
      },
      sigi: () => {
        add('sigi', -1);
        audio.hit('match', p);
        cig = 14;
        api.say('перекур');
      },
      smoke: () => {
        add('smoke', -1);
        smoke(p.x, p.y, p.z);
        net.event([15, p.x, p.y, p.z]);
        api.say('дымовуха пошла');
      },
    },
    HOLD = ['bottle', 'molotov', 'petard', 'bomb', 'nbat'];
  let cig = 0;
  const smoke = (x, y, z) => {
    if (smokes.length > 5) smokes.shift();
    smokes.push({ x, y, z, t: 0, k: 0 });
    audio.hit('match', { x, y, z });
  };
  const use = (k) => {
    if (!USE[k] || num(k) < 1) return;
    USE[k]();
    done();
    if (HOLD.includes(k)) hide();
  };
  const make = (r) => {
    const [k, n, need] = r;
    if (Object.entries(need).some(([q, m]) => num(q) < m) || (k === 'nbat' && bag.nbat)) return false;
    for (const [q, m] of Object.entries(need)) add(q, -m);
    add(k, n);
    sel = PUT[k] ?? k;
    audio.hit('craft', p);
    api.say('собрал: ' + THINGS[k][0]);
    done();
    return true;
  };
  // отдать тому, кто рядом
  const pal = () => {
    let b = null;
    for (const o of net.others.values()) {
      const d = Math.hypot(o.x - p.x, o.z - p.z);
      if (d < 4 && Math.abs(o.y - p.y) < 2 && (!b || d < b.d)) b = { d, o };
    }
    return b?.o;
  };
  const give = (k) => {
    const o = pal();
    if (!o || num(k) < 1) return;
    add(k, -1);
    net.event([13, (o.j || 0) % 1e6, KEYS.indexOf(k)]);
    api.say(`отдал: ${THINGS[k][0]}`);
    done();
  };
  // ── ячейки: число это оружие по номеру, строка это вещь из кармана ──
  const NM = ['кулак', 'бутылка', 'спички', 'петарды', 'молотов', 'бита', 'нож', 'пистолет', 'автомат'],
    PUT = { bottle: 1, molotov: 4, petard: 3, bomb: 3, nbat: 5 },
    pics = new Map(),
    isW = (id) => typeof id === 'number';
  const pic = (id) => {
    if (!isW(id)) return THINGS[id][1];
    const key = id + (id === 5 && bag.nbat ? 'n' : id === 3 && bag.bomb ? 'b' : '');
    if (!pics.has(key)) pics.set(key, `<img alt="" draggable="false" src="${api.snap(hands.thing(id), id)}">`);
    return pics.get(key);
  };
  const have = (id) => (isW(id) ? hands.has(id) : num(id) > 0),
    name = (
      id,
    ) => (isW(id)
      ? (id === 5 && bag.nbat ? 'бита с гвоздями' : id === 3 && bag.bomb ? 'связка петард' : NM[id])
      : THINGS[id][0]),
    count = (
      id,
    ) => (!isW(id)
      ? (num(id) > 1 ? num(id) : '')
      : id === 1
      ? hands.count || ''
      : id === 3
      ? (bag.petard | 0) + (bag.bomb | 0) || ''
      : id === 4
      ? bag.molotov || ''
      : id > 6 && hands.arms[id].own
      ? hands.arms[id].mag + hands.arms[id].ammo
      : '');
  // что куда: рука, ячейка, карман, выкинуть
  function move(id, from, to) {
    if (id === null || !to || from === to) return;
    const fs = from[0] === 's' ? +from.slice(1) : -1;
    if (to === 'hand') {
      if (isW(id)) {
        if (!have(id)) {
          api.say('этого сейчас нет');
          return;
        }
        hands.pick(id);
        audio.hit(id > 6 ? 'load' : 'take', p);
      } else use(id);
    } else if (to[0] === 's') {
      hands.setSlot(+to.slice(1), id);
      audio.hit('tick', p);
    } else if (to === 'bag') {
      if (fs >= 0) hands.clearSlot(fs);
      else if (from === 'hand') hands.pick(0);
      else return;
      audio.hit('tick', p);
    } else if (to === 'out') {
      if (id === 0 || id === 2 || id === 5 || id === 6) {
        api.say(id ? 'это всегда при тебе' : 'кулаки не выкинешь');
        return;
      }
      if (isW(id)) { if (!hands.toss(id)) return; }
      else {
        if (num(id) < 1) return;
        add(id, -1);
      }
      audio.hit('fall', p);
      api.say('выкинул: ' + name(id));
    }
    sel = id;
    done();
  }
  let drag = null;
  const spot = (e) => document.elementFromPoint(e.clientX, e.clientY)?.closest('#pack [data-drop]'),
    over = (o) => {
      for (const q of box.querySelectorAll('.over')) q.classList.remove('over');
      o?.classList.add('over');
    };
  const endDrag = () => {
    drag?.g?.remove();
    drag = null;
    over(null);
  };
  addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id0) return;
    const [x, y] = api.pt(e);
    if (!drag.g) {
      if (Math.hypot(x - drag.x, y - drag.y) < 7) return;
      if (!have(drag.id)) {
        drag = null;
        return;
      }
      drag.g = el('div', 'ghost');
      drag.g.innerHTML = pic(drag.id);
      box.append(drag.g);
    }
    e.preventDefault();
    drag.g.style.transform = `translate(${x - drag.ox}px, ${y - drag.oy}px)`;
    const o = spot(e);
    over(o);
    drag.g.classList.toggle('bye', o?.dataset.drop === 'out');
  }, { passive: false });
  addEventListener('pointerup', (e) => {
    if (!drag || e.pointerId !== drag.id0) return;
    const d = drag;
    if (!d.g) {
      endDrag();
      return;
    }
    d.g.remove();
    const o = spot(e), out = false;
    endDrag();
    skip = performance.now() + 60;
    move(d.id, d.from, o ? o.dataset.drop : out ? 'out' : '');
  });
  addEventListener('pointercancel', endDrag);
  let skip = 0;
  // плитка: тянется, выбирается, двойной клик берёт в руку
  const tile = (id, from, n = '') => {
    const b = el('button', 'cell');
    b.type = 'button';
    if (from !== 'bag') b.dataset.drop = from;
    if (n) b.append(el('u', '', n));
    if (id === null) {
      b.classList.add('none');
      b.setAttribute('aria-label', 'пустая ячейка ' + n);
      return b;
    }
    b.insertAdjacentHTML('beforeend', pic(id));
    b.append(el('b', '', count(id)));
    if (!have(id)) b.classList.add('off');
    b.setAttribute('aria-label', `${name(id)}${count(id) ? ', ' + count(id) : ''}`);
    b.setAttribute('aria-pressed', id === sel);
    b.addEventListener('pointerdown', (e) => {
      if (e.button) return;
      const [x, y] = api.pt(e),
        r = box.getBoundingClientRect(),
        o = api.pt({ clientX: r.left, clientY: r.top }),
        o2 = api.pt({ clientX: r.right, clientY: r.bottom });
      drag = { id, from, id0: e.pointerId, x, y, ox: Math.min(o[0], o2[0]) + 32, oy: Math.min(o[1], o2[1]) + 32 };
    });
    b.onclick = () => {
      if (performance.now() < skip) return;
      const now = performance.now();
      if (sel === id && now - lastTap < 380) {
        lastTap = 0;
        move(id, from, 'hand');
        return;
      }
      lastTap = now;
      sel = id;
      draw();
    };
    return b;
  };
  let lastTap = 0;
  function draw() {
    if (drag) endDrag();
    const S = hands.slots;
    const guns = [0, 5, 6, 7, 8, 1, 4, 3, 2].filter((m) => m && !S.includes(m) && have(m)),
      items = KEYS.filter((k) => !(k in PUT) && num(k) > 0 && !S.includes(k));
    if (sel === null || (!isW(sel) && !have(sel))) sel = hands.mode || items[0] || 5;
    const wear = el('div', 'wear'), hand = el('div', 'hand');
    hand.append(tile(hands.mode, 'hand'), el('span', '', 'в руке'));
    const belt = el('div', 'belt');
    S.forEach((v, i) => belt.append(tile(v, 's' + i, i + 1)));
    const out = el('div', 'cell out');
    out.dataset.drop = 'out';
    out.innerHTML = I(L('M11 15h26M20 15v-4h8v4M15 15l2 25h14l2-25M21 21v13M27 21v13', '#b9bebf', 2.5));
    out.setAttribute('aria-label', 'выкинуть');
    belt.append(out);
    wear.append(hand, belt);
    const grid = el('div', 'grid');
    grid.dataset.drop = 'bag';
    for (const k of [...guns, ...items]) grid.append(tile(k, 'bag'));
    if (!guns.length && !items.length) grid.append(el('p', '', 'пусто. поройся в мусорках, загляни в ларёк'));
    for (let i = guns.length + items.length; i < 10 && (guns.length || items.length); i++) {
      const e = el('i', 'cell none');
      grid.append(e);
    }
    const act = el('div', 'act');
    if (sel !== null) {
      act.append(el('strong', '', name(sel)));
      if (isW(sel)) {
        if (sel === hands.mode && sel) act.append(btn('убрать', () => move(sel, 'hand', 'bag')));
        else if (sel !== hands.mode && have(sel)) act.append(btn('в руку', () => move(sel, 'bag', 'hand'), 'go'));
      } else if (THINGS[sel][2]) act.append(btn(THINGS[sel][2], () => use(sel), 'go'));
      const o = pal(), gk = isW(sel) ? { 1: 'bottle', 3: bag.bomb ? 'bomb' : 'petard', 4: 'molotov' }[sel] : sel;
      if (o && gk && num(gk)) act.append(btn('отдать: ' + (o.name || 'игрок'), () => give(gk)));
    }
    const list = el('div', 'make');
    for (const r of MAKE) {
      const [k, , need] = r,
        row = el('div', 'row'),
        pi = el('i'),
        txt = el('div'),
        ok = Object.entries(need).every(([q, m]) => num(q) >= m),
        had = k === 'nbat' && bag.nbat;
      pi.innerHTML = THINGS[k][1];
      const line = el('span');
      Object.entries(need).forEach(([q, m], i) => {
        if (i) line.append(', ');
        line.append(el('em', num(q) >= m ? 'ok' : '', `${THINGS[q][0]} ${Math.min(num(q), m)}/${m}`));
      });
      txt.append(el('strong', '', THINGS[k][0]), el('small', '', WHY[k]), line);
      const b = btn(had ? 'есть' : 'собрать', () => make(r));
      b.disabled = !ok || !!had;
      row.append(pi, txt, b);
      list.append(row);
    }
    const foot = el('div', 'foot');
    foot.append(
      btn('отлить', () => {
        hide();
        pee();
      }),
      el('span', '', 'материалы: мусорки, багажники, ларёк'),
    );
    const y = box.querySelector('.scroll')?.scrollTop || 0, sc = el('div', 'scroll');
    {
      const a = el('div'), b = el('div');
      a.append(wear, act, el('h3', '', 'остальное, тяни в ячейку или в руку'), grid, foot);
      b.append(el('h3', '', 'собрать самому'), list);
      sc.append(a, b);
    }
    box.replaceChildren(sc);
    sc.scrollTop = y;
  }
  const show = () => {
      if (on || !api.free()) return;
      on = true;
      api.open();
      box.hidden = false;
      draw();
    },
    hide = () => {
      if (!on) return;
      on = false;
      endDrag();
      box.hidden = true;
      box.replaceChildren();
      api.shut();
    };
  // ── порыться ──
  const rummage = (o) => {
    const S = JUNK.reduce((a, q) => a + q[0], 0);
    let v = Math.random() * S, q = JUNK[0];
    for (const e of JUNK) {
      if ((v -= e[0]) <= 0) {
        q = e;
        break;
      }
    }
    o.back = clock + 40;
    audio.hit('rustle', p);
    if (!q[1]) {
      api.say(Math.random() < 0.5 ? 'одни очистки' : 'пусто, кто-то уже порылся');
      return;
    }
    if (q[1] === 'rub') {
      bag.rub += q[2];
      api.say(`мелочь, ${q[2]} р`);
    } else {
      add(q[1], q[2]);
      api.say(`нашёл: ${THINGS[q[1]][0]}${q[2] > 1 ? ', ' + q[2] : ''}`);
    }
    done();
  };
  const bin = (at) => {
    const o = { back: 0 };
    life.spots.push({
      get x() {
        return at().x;
      },
      get z() {
        return at().z;
      },
      y: () => {
        const q = at();
        return q.y ?? world.height(q.x, q.z, p.y);
      },
      rad: 1.25,
      label: () => 'порыться в мусорке',
      test: () => !life.ride && clock > o.back,
      act: () => rummage(o),
    });
  };
  // ── струя: капли по дуге, лужа, пар зимой, тушит огонь ──
  const N = 150,
    D = Array.from({ length: N }, () => ({ t: 9, p: new THREE.Vector3(), v: new THREE.Vector3() })),
    im = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.0085, 7, 5).scale(1, 1, 3.4),
      new THREE.MeshStandardMaterial({
        color: '#e3cf62',
        roughness: 0.12,
        transparent: true,
        opacity: 0.8,
        envMapIntensity: 1.6,
      }),
      N,
    );
  im.frustumCulled = false;
  im.userData.live = true;
  im.visible = false;
  im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(im);
  const pudT = (() => {
      const [c, g] = canvas(128);
      for (let i = 0; i < 26; i++) {
        const a = i * 2.4,
          l = Math.sqrt(i / 26) * 34,
          x = 64 + Math.cos(a) * l,
          y = 64 + Math.sin(a) * l,
          e = g.createRadialGradient(x, y, 0, x, y, 22);
        e.addColorStop(0, 'rgba(255,255,255,.5)');
        e.addColorStop(0.7, 'rgba(255,255,255,.35)');
        e.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = e;
        g.fillRect(0, 0, 128, 128);
      }
      return tex(c, { repeat: false });
    })(),
    puds = [],
    flat = new THREE.PlaneGeometry(1, 1, 4, 4).rotateX(-Math.PI / 2),
    mt = new THREE.Matrix4(),
    qt = new THREE.Quaternion(),
    one = new THREE.Vector3(1, 1, 1),
    zero = new THREE.Vector3(0, 0, 0),
    fw = new THREE.Vector3(0, 0, 1),
    dv = new THREE.Vector3();
  let k = 0, me = 0, full = 9, clock = 0, sndT = 0, seen = 0, live = 0;
  const wet = (x, y, z) => {
    let b = puds.find((q) =>
      Math.abs(q.m.position.y - y) < 0.3 && Math.hypot(q.m.position.x - x, q.m.position.z - z) < 0.3 + q.s * 0.35
    );
    if (!b) {
      if (puds.length > 13) {
        const q = puds.shift();
        q.m.removeFromParent();
        q.m.material.dispose();
      }
      const m = new THREE.Mesh(
        flat,
        new THREE.MeshStandardMaterial({
          map: pudT,
          color: '#8f7f34',
          roughness: 0.06,
          transparent: true,
          opacity: 0.45,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -5,
        }),
      );
      m.userData.live = true;
      m.renderOrder = 3;
      m.rotation.y = Math.random() * 6;
      m.position.set(x, y + 0.012, z);
      scene.add(m);
      b = { m, s: 0.12, t: 0 };
      puds.push(b);
    }
    b.s = Math.min(1.15, b.s + 0.0022 / (0.3 + b.s));
    b.t = 0;
    b.m.scale.set(b.s, 1, b.s);
    for (const f of boom.fires) {
      if (!f.car && Math.hypot(f.x - x, f.z - z) < f.rad + 0.4 && Math.abs(f.y - y) < 1) f.t += f.d * 0.004;
    }
  };
  const drip = (x, y, z, a, pw, up) => {
    for (let i = 0; i < 2; i++) {
      const o = D[k];
      k = (k + 1) % N;
      const q = a + (Math.random() - 0.5) * 0.05,
        v = 3.1 * pw * (0.96 + Math.random() * 0.08),
        fx = -Math.sin(q),
        fz = -Math.cos(q);
      o.t = -i * 0.008;
      o.p.set(x + fx * 0.17, y, z + fz * 0.17);
      o.v.set(fx * v, 1.25 * pw + up, fz * v);
      o.g = world.height(x + fx * 0.8, z + fz * 0.8, y);
    }
    live = 2;
  };
  const stop = () => {
      if (!me) return;
      me = 0;
      net.event([14, 0]);
      api.pose(false);
    },
    pee = () => {
      if (me) {
        stop();
        return;
      }
      if (!api.free() || life.ride || api.fly()) return;
      if (full < 1.5) {
        api.say('пока нечем, подожди минутку');
        return;
      }
      me = clock + 0.01;
      seen = 0;
      audio.hit('zip', p);
      net.event([14, 1]);
      api.pose(true);
      api.say('ширинка расстёгнута');
    };
  const pack = {
    show,
    hide,
    pee,
    stop,
    make,
    use,
    move,
    face: (v) => ({ html: pic(v), name: name(v), count: count(v), have: have(v) }),
    quick(k) {
      if (num(k) < 1) {
        api.say(`${THINGS[k][0]}: кончились`);
        return;
      }
      if (USE[k]) use(k);
      else api.say(THINGS[k][0]);
    },
    num,
    add,
    bin,
    rummage,
    MAKE,
    get on() {
      return on;
    },
    get peeing() {
      return !!me;
    },
    puds,
    smokes,
    toggle: () => (on ? hide() : show()),
    hidden: (q) =>
      smokes.some((s) => s.t > 0.8 && s.t < 15 && Math.hypot(q.x - s.x, q.z - s.z) < 4.2 && Math.abs(q.y - s.y) < 3),
    remote(e, o) {
      if (e[0] === 13) {
        const i = KEYS[e[2] | 0];
        if (e[1] === net.tag && i && i !== 'nbat' && Math.hypot(o.x - p.x, o.z - p.z) < 8) {
          add(i, 1);
          api.say(`${o.name || 'игрок'} дал тебе: ${THINGS[i][0]}`);
          audio.hit('clink', p);
          done();
        }
      } else if (e[0] === 14) o.pee = e[1] ? clock + 11 : 0;
      else if (e[0] === 15 && e.slice(1, 4).every(Number.isFinite) && Math.hypot(e[1] - o.x, e[3] - o.z) < 8) {
        smoke(e[1], e[2], e[3]);
      }
    },
    update(dt, cold) {
      clock += dt;
      full = Math.min(9, full + (me ? -dt : dt * 0.16));
      if (me) {
        const T = clock - me, pw = clamp(T * 2.5, 0, 1) * clamp(full * 0.9, 0.25, 1);
        if (full <= 0 || life.ride || api.fly() || !api.standing()) {
          stop();
          if (full <= 0) api.say('полегчало');
        } else if (T > 0.35) {
          drip(p.x, p.y + 0.86, p.z, api.yaw(), pw, clamp(api.pitch() + 0.25, -0.5, 0.9) * 1.5);
          if (!seen && T > 1.6) {
            seen = 1;
            api.seen();
          }
        }
      }
      for (const o of net.others.values()) {
        if (o.pee > clock && o.hero && !o.veh) {
          drip(o.x, o.y + 0.86, o.z, o.a + Math.PI, 0.95, 0);
          o.hero.pee = 1;
        } else if (o.hero) o.hero.pee = 0;
      }
      if (cig > 0) {
        cig -= dt;
        if (Math.random() < dt * 3.5) {
          boom.puff(
            1.99,
            p.x - Math.sin(api.yaw()) * 0.3,
            p.y + 1.55,
            p.z - Math.cos(api.yaw()) * 0.3,
            0,
            0.35,
            0,
            0.03,
            0.22,
            1.6,
          );
        }
      }
      for (let i = smokes.length - 1; i >= 0; i--) {
        const s = smokes[i];
        s.t += dt;
        if (s.t > 17) {
          smokes.splice(i, 1);
          continue;
        }
        if (s.t < 12 && (s.k -= dt) < 0) {
          s.k = 0.045;
          const a = Math.random() * 6.28, v = 0.5 + Math.random() * 1.3;
          boom.puff(
            2,
            s.x,
            s.y + 0.2,
            s.z,
            Math.cos(a) * v,
            0.25 + Math.random() * 0.7,
            Math.sin(a) * v,
            0.5,
            2.3 + Math.random() * 1.3,
            4.2,
          );
        }
      }
      for (const q of puds) {
        q.t += dt;
        q.m.material.opacity = 0.45 * clamp((70 - q.t) / 20, 0, 1);
      }
      im.visible = live > 0;
      if (live <= 0) return;
      live -= dt;
      let hit = null;
      D.forEach((o, i) => {
        o.t += dt;
        const a = o.t > 0 && o.t < 1.6;
        if (a) {
          o.v.y -= 9.8 * dt;
          o.p.addScaledVector(o.v, dt);
          if (o.p.y < o.g + 0.6) {
            const h = world.height(o.p.x, o.p.z, o.p.y + 0.35);
            if (o.p.y < h + 0.01) {
              o.t = 9;
              hit = o;
              wet(o.p.x, h, o.p.z);
            }
          }
        }
        im.setMatrixAt(
          i,
          a && o.t < 9
            ? mt.compose(o.p, qt.setFromUnitVectors(fw, dv.copy(o.v).normalize()), one)
            : mt.compose(o.p, qt.identity(), zero),
        );
      });
      im.instanceMatrix.needsUpdate = true;
      if (hit && clock > sndT) {
        sndT = clock + 0.07;
        audio.hit('pee', hit.p);
        if (cold && Math.random() < 0.4) boom.puff(2, hit.p.x, hit.p.y + 0.05, hit.p.z, 0, 0.5, 0, 0.08, 0.4, 1.1);
      }
    },
  };
  return pack;
}
