// Управление пальцами: слева ходить, справа смотреть, кнопки поверх экрана.
// g: общее с main.js состояние (куда смотрим, летим ли, от чьего лица).
import { cfg } from './settings.js';
import { clamp } from '../core/utils.js';

export function touchControls(
  g,
  { $, TP, TW, beam, cv, giveUp, hands, home, hub, keys, say, size, stick, swear, toFly, turn, wheel, wide },
) {
  const base = $('stick'), knob = base.firstElementChild, pad = $('pad'), T0 = new Map(), H = document.documentElement;
  const rest = () => {
    stick.f = stick.s = 0;
    stick.run = stick.lock = false;
    base.classList.remove('run');
  };
  const down = (e, look) => {
    e.preventDefault();
    for (const q of e.changedTouches) {
      const [X, Y] = TP(q), L = !look && X < TW() * 0.42 && ![...T0.values()].some((v) => v.L);
      T0.set(q.identifier, { L, x: X, y: Y });
      if (L) {
        rest();
        Object.assign(base.style, { left: X + 'px', top: Y + 'px', bottom: 'auto' });
        base.classList.add('on');
      }
    }
  };
  const drag1 = (e) => {
    e.preventDefault();
    for (const q of e.changedTouches) {
      const v = T0.get(q.identifier);
      if (!v) continue;
      const [X, Y] = TP(q), dx = X - v.x, dy = Y - v.y;
      if (v.L) {
        const d = Math.hypot(dx, dy), c = Math.min(1, 50 / (d || 1));
        stick.s = (dx * c) / 50;
        stick.f = (-dy * c) / 50;
        stick.run = d > 62;
        stick.lock = dy < -72 && Math.abs(dx) < 46;
        base.classList.toggle('run', stick.run);
        knob.style.transform = `translate(${dx * c}px, ${dy * c}px)`;
      } else {
        const k = (0.0032 + Math.min(0.0034, Math.hypot(dx, dy) * 0.00016)) * (cfg.sens / 100);
        g.yaw -= dx * k;
        g.pitch = clamp(g.pitch - dy * k * 0.8 * (cfg.invY ? -1 : 1), -1.45, 1.45);
        v.x = X;
        v.y = Y;
      }
    }
  };
  const up = (e) => {
    for (const q of e.changedTouches) {
      if (T0.get(q.identifier)?.L) {
        if (stick.lock) {
          stick.f = 1;
          stick.s = 0;
          stick.run = true;
        } else rest();
        base.classList.remove('on');
        Object.assign(base.style, { left: '', top: '', bottom: '' });
        knob.style.transform = '';
      }
      T0.delete(q.identifier);
    }
  };
  // палец на кнопке тоже крутит камеру
  for (const [o, look] of [[cv, false], [pad, true]]) {
    o.addEventListener('touchstart', (e) => down(e, look), { passive: false });
    o.addEventListener('touchmove', drag1, { passive: false });
    o.addEventListener('touchend', up);
    o.addEventListener('touchcancel', up);
  }
  const tap = (id, f, off) => {
    const o = $(id);
    o.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (g.playing) f(o);
    });
    if (off) { for (const n of ['pointerup', 'pointercancel']) o.addEventListener(n, () => off(o)); }
  };
  tap('tJump', () => {
    if (!g.fly) g.wantJump = true;
    keys.add('Space');
  }, () => keys.delete('Space'));
  tap('tLow', (b) => {
    if (g.fly) {
      keys.add('KeyC');
      return;
    }
    stick.low = !stick.low;
    b.setAttribute('aria-pressed', stick.low);
  }, () => keys.delete('KeyC'));
  tap('tHome', () => home());
  tap('tMenu', () => {
    rest();
    hub.open('карта');
  });
  tap('tFly', toFly);
  tap('tView', () => {
    g.third = !g.third;
  });
  tap('tHit', () => hands.use(), () => hands.trig(false));
  tap('tItem', () => wheel.open());
  tap('tSpit', () => hands.spit());
  tap('tSwear', () => swear());
  $('tRot').setAttribute('aria-pressed', g.wantTurn);
  tap('tRot', (b) => {
    g.wantTurn = !g.wantTurn;
    b.setAttribute('aria-pressed', g.wantTurn);
    try {
      localStorage.setItem('rayon.turn', g.wantTurn ? '1' : '0');
    } catch { /* хранилища нет */ }
    turn(true);
    size();
    wide();
    say(g.wantTurn ? 'экран боком' : 'экран не крутится');
  });
  tap('tPack', () => {
    rest();
    hub.open('инвентарь');
  });
  tap('tGive', () => giveUp());
  tap('tBeam', beam);
  tap('tBrake', () => keys.add('Space'), () => keys.delete('Space'));
}
