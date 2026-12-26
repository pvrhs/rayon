import {
  BEARD,
  cleanLook,
  cleanName,
  CUT,
  FACE,
  FACES2,
  fromCode,
  GLOVES,
  HAIR,
  HATC,
  HATS,
  HEADS,
  HOODS,
  NECKS,
  PANTS,
  randomLook,
  SACKS,
  SHOES,
  SKIN,
  TALL,
  TEES,
  toCode,
  WIDE,
} from '../characters/appearance.js';
import { itemIcon } from '../core/assets.js';
import { myLink, saveChars } from '../online/character-storage.js';

// Свои персонажи: до шести штук, хранит их online/character-storage.js. Учётки и пароля нет: на другой телефон переносит личная ссылка или код.
const MAX = 6;

const wild1 = 'linear-gradient(135deg,#685838 45%,#1b1a16 46% 60%,#565c42 61%)',
  wild2 = 'linear-gradient(135deg,#54544a 45%,#1b1a16 46% 60%,#464a3e 61%)';
const TABS = [
  ['лицо', 1, [
    ['лицо', 3, FACE.map((_, i) => [String(i + 1)])],
    ['кожа', 4, SKIN, 'c'],
    ['причёска', 7, CUT.map((n) => [n])],
    ['волосы', 5, HAIR, 'c'],
    ['борода', 6, BEARD.map((n) => [n])],
  ]],
  ['шапки', 1, [['с грейлда', 13, HATS, 'g'], ['простые', 0, HEADS.map(([n]) => [n])], ['цвет', 10, HATC, 'c']]],
  ['одежда', 0, [
    ['куртка stone island', 1, HOODS.slice(14), 'g', '', 14],
    ['блэк-метал майка', 12, TEES, 'g'],
    ['штаны с grailed', 2, PANTS.slice(10), 'g', '', 10],
    ['худи', 1, HOODS.slice(0, 14), 'c', wild1],
    ['штаны', 2, PANTS.slice(0, 10), 'c', wild2],
  ]],
  ['обувь', 0, [['с грейлда', 11, SHOES.slice(8).map(([n, c], i) => [n, c, `o${i + 1}`]), 'g', '', 8], [
    'простая',
    11,
    SHOES.slice(0, 8),
    'c',
  ]]],
  ['аксессуары', 0, [['сумки и рюкзаки', 17, SACKS, 'g'], ['шея', 14, NECKS, 'g'], ['лицо', 15, FACES2, 'g'], [
    'руки',
    16,
    GLOVES,
    'g',
  ]]],
  ['тело', 0, [['рост', 8, TALL, 'r', ['ниже', 'выше']], ['телосложение', 9, WIDE, 'r', ['худой', 'здоровый']]]],
];
export function makeEditor({ box, chars, change, say, close }) {
  const el = (t, o = {}, ...k) => {
      const e = document.createElement(t);
      for (const [a, v] of Object.entries(o)) {
        if (a === 'on') e.onclick = v;
        else if (a in e && a !== 'role') e[a] = v;
        else e.setAttribute(a, v);
      }
      e.append(...k);
      return e;
    },
    me = () => chars.list[chars.cur];
  let tab = 2, kill = 0;
  const ed = { on: false, rot: 0, face: 0 };
  const list = el('div', { className: 'chars', role: 'group', 'aria-label': 'Мои персонажи' }),
    name = el('input', {
      id: 'edName',
      maxLength: 14,
      placeholder: 'имя',
      autocomplete: 'off',
      spellcheck: false,
      'aria-label': 'Имя персонажа',
    }),
    tabs = el('div', { className: 'tabs', role: 'group', 'aria-label': 'Что менять' }),
    body = el('div', { className: 'rows' }),
    code = el('input', {
      id: 'edCode',
      placeholder: 'вставь код персонажа',
      autocomplete: 'off',
      spellcheck: false,
      'aria-label': 'Код персонажа',
    });
  const put = (dress) => {
    if (!saveChars(chars) && !put.said) {
      put.said = 1;
      say('браузер не даёт сохранить: возьми «мою ссылку» и заходи по ней');
    }
    change(dress);
  };
  const pick = (i, v) => {
    const L = [...me().look];
    L[i] = v;
    if (i !== 3 && !me().look[0] && !L[3]) L[3] = 10;
    if ([3, 5, 6, 7].includes(i) && (L[0] === 0 || L[0] === 4) && !L[13]) {
      L[0] = 6;
      say('маску снял, чтобы было видно');
    }
    if (i === 7 && v === 2 && L[0] === 5) L[0] = 6;
    if (i === 1) L[12] = 0;
    if (i === 0 || i === 10) L[13] = 0;
    if (i === 15 && v && !L[13] && [0, 4].includes(L[0])) {
      L[0] = 6;
      say('маску снял, чтобы было видно');
    }
    if (i === 15 && v && HATS[L[13]][2] === 'h24') L[13] = 0;
    if (i === 10 && [0, 5, 6].includes(L[0])) L[0] = 1;
    me().look = L;
    put(true);
    draw();
  };
  const go = (i) => {
    chars.cur = i;
    kill = 0;
    put(true);
    draw();
  };
  const add = (c) => {
    if (chars.list.length >= MAX) {
      say('шесть персонажей это потолок, удали лишнего');
      return false;
    }
    chars.list.push(c);
    go(chars.list.length - 1);
    return true;
  };
  function draw() {
    list.replaceChildren(
      ...chars.list.map((c, i) =>
        el('button', {
          type: 'button',
          textContent: c.name || 'без имени',
          'aria-pressed': i === chars.cur,
          on: () => go(i),
        })
      ),
      ...(chars.list.length < MAX
        ? [el('button', {
          type: 'button',
          textContent: '+ новый',
          on: () => {
            if (add({ name: '', look: randomLook() })) name.focus({ preventScroll: true });
          },
        })]
        : []),
    );
    if (document.activeElement !== name) name.value = me().name;
    name.value ||= me().name;
    ed.face = TABS[tab][1];
    tabs.replaceChildren(
      ...TABS.map(([n], i) =>
        el('button', {
          type: 'button',
          textContent: n,
          'aria-pressed': i === tab,
          on: () => {
            tab = i;
            draw();
            body.parentNode.scrollTop = 0;
          },
        })
      ),
    );
    body.replaceChildren(...TABS[tab][2].map(([title, i, L, kind, x, k0 = 0]) => {
      if (kind === 'r') {
        const r = el('input', { type: 'range', min: 0, max: L - 1, step: 1, value: me().look[i], 'aria-label': title });
        r.oninput = () => {
          const q = [...me().look];
          q[i] = +r.value;
          me().look = q;
          put(true);
        };
        return el(
          'div',
          { className: 'row' },
          el('h3', { textContent: title }),
          el('div', { className: 'rng' }, el('span', { textContent: x[0] }), r, el('span', { textContent: x[1] })),
        );
      }
      const now = L[me().look[i] - k0]?.[0];
      return el(
        'div',
        { className: 'row' },
        el('h3', { textContent: kind && now ? `${title}: ${now}` : title }),
        el(
          'div',
          { className: kind === 'g' ? 'sw pic' : kind ? 'sw' : 'bt', role: 'group', 'aria-label': title },
          ...L.map(([n, c, key], q) => {
            const k = q + k0;
            const b = el('button', { type: 'button', 'aria-pressed': me().look[i] === k, on: () => pick(i, k) });
            if (kind) {
              b.title = n;
              b.setAttribute('aria-label', n);
              if (kind === 'g' && key) b.style.background = `${c} center/cover url(${itemIcon(key)})`;
              else if (c || x) b.style.background = c || x;
              else b.textContent = '–';
            } else b.textContent = n;
            return b;
          }),
        ),
      );
    }));
    del.textContent = kill ? 'точно удалить?' : 'удалить';
    del.hidden = chars.list.length < 2;
  }
  const del = el('button', {
    type: 'button',
    on: () => {
      if (!kill) {
        kill = 1;
        draw();
        return;
      }
      chars.list.splice(chars.cur, 1);
      go(Math.max(0, chars.cur - 1));
    },
  });
  const copy = async () => {
    const c = toCode(me());
    code.value = c;
    try {
      await navigator.clipboard.writeText(c);
      say('код скопирован, вставь его на другом телефоне');
    } catch {
      code.focus();
      code.select();
      say('выдели и скопируй код');
    }
  };
  const link = async () => {
    const c = myLink(me());
    try {
      await navigator.clipboard.writeText(c);
      say('ссылка скопирована: заходи по ней, и персонаж всегда твой');
    } catch {
      code.value = c;
      code.focus();
      code.select();
      say('выдели и скопируй ссылку');
    }
  };
  const load = () => {
    const m = /[#&]p=([^&\s]+)/.exec(code.value);
    if (m) {
      try {
        code.value = decodeURIComponent(m[1]);
      } catch { /* не ссылка */ }
    }
    const c = fromCode(code.value);
    if (!c) {
      say(code.value.trim() ? 'код не подходит, проверь буквы' : 'сначала вставь код');
      return;
    }
    if (add(c)) {
      code.value = '';
      say('персонаж добавлен');
    }
  };
  name.oninput = () => {
    me().name = cleanName(name.value);
    put(false);
    const b = list.children[chars.cur];
    if (b) b.textContent = me().name || 'без имени';
  };
  box.append(
    el(
      'div',
      { className: 'panel' },
      el(
        'div',
        { className: 'top' },
        name,
        el('button', {
          type: 'button',
          className: 'ok',
          textContent: 'сохранить',
          on: () => api.close(),
        }),
      ),
      list,
      tabs,
      el(
        'div',
        { className: 'scroll' },
        body,
        el(
          'div',
          { className: 'foot' },
          el('button', {
            type: 'button',
            textContent: 'случайный',
            on: () => {
              me().look = randomLook();
              put(true);
              draw();
            },
          }),
          del,
          ...(location.protocol.startsWith('http') && !globalThis.claude
            ? [el('button', { type: 'button', textContent: 'моя ссылка', on: link })]
            : []),
          el('button', { type: 'button', textContent: 'скопировать код', on: copy }),
        ),
        el('div', { className: 'code' }, code, el('button', { type: 'button', textContent: 'загрузить', on: load })),
      ),
    ),
  );
  // крутить персонажа пальцем или мышью
  let x0 = null;
  box.addEventListener('pointerdown', (e) => {
    if (e.target === box) {
      x0 = e.clientX;
      box.setPointerCapture(e.pointerId);
    }
  });
  box.addEventListener('pointermove', (e) => {
    if (x0 !== null) {
      ed.rot += (e.clientX - x0) * 0.011;
      x0 = e.clientX;
    }
  });
  for (const n of ['pointerup', 'pointercancel']) {
    box.addEventListener(n, () => {
      x0 = null;
    });
  }
  box.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape' || (e.key === 'Enter' && e.target === name)) api.close();
    if (e.key === 'Enter' && e.target === code) load();
  });
  const api = Object.assign(ed, {
    open() {
      ed.on = true;
      ed.rot = 0;
      kill = 0;
      name.value = me().name;
      box.hidden = false;
      document.documentElement.classList.add('edit');
      draw();
      box.querySelector('.ok').focus({ preventScroll: true });
    },
    close() {
      if (!ed.on) return;
      ed.on = false;
      saveChars(chars)
        ? say(`${me().name || 'персонаж'} сохранён, в следующий раз зайдёшь им же`)
        : say('браузер не даёт сохранить: возьми «мою ссылку» и заходи по ней');
      box.hidden = true;
      document.documentElement.classList.remove('edit');
      close();
    },
    draw,
  });
  return api;
}
