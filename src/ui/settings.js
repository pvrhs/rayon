import { clamp } from '../core/utils.js';

// Настройки: графика, звук, управление, игра. Всё меняется сразу, за меню видно район.
const DEF = {
  auto: 1,
  res: 150,
  sharp: 45,
  blur: 0,
  grain: 60,
  draw: 100,
  grass: 1,
  shadow: 2,
  fov: 59,
  bright: 100,
  fps: 0,
  sens: 100,
  invY: 0,
  cops: 1,
  vox: 100,
};
const LIM = {
  auto: [0, 1],
  res: [50, 200],
  sharp: [0, 100],
  blur: [0, 100],
  grain: [0, 100],
  draw: [35, 200],
  grass: [0, 1],
  shadow: [0, 3],
  fov: [55, 100],
  bright: [60, 160],
  fps: [0, 1],
  sens: [20, 300],
  invY: [0, 1],
  cops: [0, 2],
  vox: [0, 150],
};
const SETS = {
  low: ['низкая', { res: 75, draw: 45, grass: 0, shadow: 1, sharp: 55 }],
  mid: ['средняя', { res: 100, draw: 80, grass: 1, shadow: 2, sharp: 50 }],
  high: ['высокая', { res: 150, draw: 110, grass: 1, shadow: 2, sharp: 40 }],
  ultra: ['ультра', { res: 200, draw: 170, grass: 1, shadow: 3, sharp: 30 }],
};
export const cfg = { ...DEF };
export function loadCfg(touch) {
  if (touch) Object.assign(DEF, { res: 100, sharp: 35 });
  Object.assign(cfg, DEF);
  try {
    const q = JSON.parse(localStorage.getItem('rayon.cfg') || '{}');
    for (const k in DEF) if (typeof q[k] === 'number' && Number.isFinite(q[k])) cfg[k] = clamp(q[k], ...LIM[k]);
  } catch { /* хранилища нет */ }
  return cfg;
}

export function makeMenu({ box, touch, apply, close, audio, music, sound, mic, boss, net, keysHelp, quality, style }) {
  const el = (t, c, s) => {
      const o = document.createElement(t);
      if (c) o.className = c;
      if (s !== undefined) o.textContent = s;
      return o;
    },
    save = () => {
      try {
        localStorage.setItem('rayon.cfg', JSON.stringify(cfg));
      } catch { /* хранилища нет */ }
    };
  let tab = 'графика', on = false, body;
  const set = (k, v, keep) => {
    cfg[k] = v;
    if (['res', 'draw', 'grass', 'shadow'].includes(k) && !keep) cfg.auto = 0;
    save();
    apply(k);
  };
  const row = (name, ...x) => {
    const r = el('div', 'row');
    r.append(el('span', '', name), ...x);
    return r;
  };
  const slide = (name, val, a, b, step, put, unit = '') => {
    const l = el('label', 'row'), i = el('input'), n = el('b', '', val + unit);
    Object.assign(i, { type: 'range', min: a, max: b, step });
    i.value = val;
    i.oninput = () => {
      n.textContent = i.value + unit;
      put(+i.value);
    };
    l.append(el('span', '', name), i, n);
    return l;
  };
  const pick = (name, L, cur, put) => {
    const g = el('div', 'seg');
    g.setAttribute('role', 'group');
    g.setAttribute('aria-label', name);
    for (const [v, t] of L) {
      const b = el('button', '', t);
      b.type = 'button';
      b.setAttribute('aria-pressed', v === cur);
      b.onclick = () => {
        put(v);
        show();
      };
      g.append(b);
    }
    return row(name, g);
  };
  const yes = (name, v, put) => pick(name, [[1, 'да'], [0, 'нет']], v ? 1 : 0, put),
    S = (name, k, step = 5, unit = '') =>
      slide(name, cfg[k], ...LIM[k], step, (v) => {
        const a = cfg.auto;
        set(k, v);
        if (a !== cfg.auto) marks();
      }, unit);
  const now =
      () => (cfg.auto
        ? 'auto'
        : Object.keys(SETS).find((k) => Object.entries(SETS[k][1]).every(([n, v]) => n === 'sharp' || cfg[n] === v)) ||
          'own'),
    marks = () => {
      const k = now(), L = ['auto', ...Object.keys(SETS)];
      body.querySelectorAll('.seg')[1]?.querySelectorAll('button').forEach((b, i) =>
        b.setAttribute('aria-pressed', L[i] === k)
      );
    };
  const PAGES = {
    графика() {
      body.append(
        pick('рисовка', [['real', 'реализм'], ['toon', 'комикс']], style.on ? 'toon' : 'real', (v) => {
          if ((v === 'toon') !== style.on) style.set(v);
        }),
        pick('качество', [['auto', 'само'], ...Object.entries(SETS).map(([k, v]) => [k, v[0]])], now(), (k) => {
          if (k === 'auto') {
            Object.assign(cfg, {
              auto: 1,
              res: DEF.res,
              draw: DEF.draw,
              grass: DEF.grass,
              shadow: DEF.shadow,
              sharp: DEF.sharp,
            });
          } else Object.assign(cfg, SETS[k][1], { auto: 0 });
          save();
          apply('all');
        }),
        S('чёткость', 'res', 5, '%'),
        S('резкость', 'sharp'),
        S('размытие по краям', 'blur'),
        S('зерно плёнки', 'grain'),
        S('яркость', 'bright', 5, '%'),
        S('даль прорисовки', 'draw', 5, '%'),
        S('угол обзора', 'fov', 1, '°'),
        pick('тени', [[0, 'нет'], [1, 'мягкие'], [2, 'чёткие'], [3, 'макс']], cfg.shadow, (v) => set('shadow', v)),
        yes('густая трава', cfg.grass, (v) => set('grass', v)),
        yes('показывать FPS', cfg.fps, (v) => set('fps', v)),
      );
      if (touch) {
        body.append(
          pick(
            'текстуры',
            [['', 'само'], ['full', 'полные'], ['lite', 'лёгкие']],
            quality.get(),
            (v) => quality.set(v),
          ),
          el('p', 'note', 'Текстуры меняются с перезагрузкой страницы.'),
        );
      }
      body.append(
        el('p', 'note', 'Тормозит: сначала убавь чёткость и тени. «Само» подстраивается под твоё устройство.'),
        Object.assign(el('button', 'wide', 'сбросить графику'), {
          type: 'button',
          onclick: () => {
            for (
              const k of ['auto', 'res', 'sharp', 'blur', 'grain', 'draw', 'grass', 'shadow', 'fov', 'bright', 'fps']
            ) cfg[k] = DEF[k];
            save();
            apply('all');
            show();
          },
        }),
      );
    },
    звук() {
      const V = (k, d) => {
        let v = d;
        try {
          const q = localStorage.getItem('rayon.vol.' + k);
          if (q !== null && q !== '' && +q >= 0 && +q <= 100) v = +q;
        } catch { /* хранилища нет */ }
        return v;
      };
      body.append(
        yes('звук', audio.on, (v) => {
          if (audio.on !== !!v) sound();
        }),
        slide('звуки игры', V('fx', 100), 0, 100, 5, (v) => vol('fx', v), '%'),
        yes('музыка', music.on, (v) => music.set(!!v)),
        slide('громкость музыки', V('mus', 70), 0, 100, 5, (v) => vol('mus', v), '%'),
      );
      if (mic.can()) {
        body.append(
          S('голоса пацанов', 'vox', 5, '%'),
          yes('мой микрофон', mic.on, (v) => {
            if (mic.on !== !!v) {
              mic.toggle();
              setTimeout(() => on && tab === 'звук' && show(), 1500);
            }
          }),
          el('p', 'note', 'Голоса слышно по всему району. Пока кто-то говорит, игра звучит тише.'),
        );
      }
    },
    управление() {
      body.append(
        S(touch ? 'скорость камеры' : 'скорость мыши', 'sens', 5, '%'),
        yes('вверх и вниз наоборот', cfg.invY, (v) => set('invY', v)),
        keysHelp(),
      );
    },
    район() {
      body.append(
        pick(
          'милиция',
          [...(boss.on ? [[0, 'не трогает']] : []), [1, 'обычная'], [2, 'злая']],
          boss.on ? cfg.cops : Math.max(1, cfg.cops),
          (v) => set('cops', v),
        ),
        el(
          'p',
          'note',
          `Обычная отстаёт, когда кончилась подмога.${
            boss.on ? (touch ? ' Кнопка с флажком' : ' Кнопка H') + ' в игре сбрасывает звёзды.' : ''
          }`,
        ),
      );
      if (boss.on) {
        const B = (t, f, s) =>
          Object.assign(el('button', 'wide', t), {
            type: 'button',
            onclick: (e) => {
              f();
              e.target.textContent = s;
              setTimeout(() => {
                e.target.textContent = t;
              }, 1800);
            },
          });
        body.append(
          el('h3', '', 'ты главный'),
          el('p', 'note', 'Время года, которое ставишь ты, меняется у всех.'),
          B('собрать всех ко мне', () => boss.go(3), 'собираю'),
          B('снять розыск со всех', () => boss.go(2), 'сняла'),
          B('перезапустить игру у всех', () => boss.go(1), 'перезапускаю'),
        );
      } else {
        const i = el('input');
        Object.assign(i, { type: 'password', placeholder: 'код главного', autocomplete: 'off' });
        i.setAttribute('aria-label', 'Код главного');
        i.onchange = async () => {
          if (!i.value) return;
          if (await boss.enter(i.value)) show();
          else {
            i.value = '';
            i.placeholder = 'не тот код';
          }
        };
        body.append(row('главный', i));
      }
    },
  };
  const vol = (k, v) => {
    audio.setVol(k, (v / 100) ** 1.6);
    try {
      localStorage.setItem('rayon.vol.' + k, v);
    } catch { /* хранилища нет */ }
    if (v > 0) {
      if (!audio.on) sound();
      if (k === 'mus' && !music.on) music.set(true);
    }
  };
  function show() {
    const y = body?.scrollTop || 0;
    box.replaceChildren();
    const h = el('header'), t = el('nav');
    for (const k of Object.keys(PAGES)) {
      const b = el('button', '', k);
      b.type = 'button';
      b.setAttribute('aria-pressed', k === tab);
      b.onclick = () => {
        tab = k;
        body.scrollTop = 0;
        show();
      };
      t.append(b);
    }
    h.append(t);
    body = el('div', 'body');
    const x = el('button', 'done', 'готово');
    x.type = 'button';
    x.onclick = () => menu.close();
    box.append(h, body, x);
    PAGES[tab]();
    body.scrollTop = y;
  }
  const menu = {
    get on() {
      return on;
    },
    get box() {
      return box;
    },
    open(k) {
      if (k) tab = k;
      on = true;
      box.hidden = false;
      document.documentElement.classList.add('setup');
      show();
    },
    close() {
      if (!on) return;
      on = false;
      box.hidden = true;
      document.documentElement.classList.remove('setup');
      close();
    },
    refresh() {
      if (on && tab !== 'графика') show();
    },
  };
  return menu;
}
