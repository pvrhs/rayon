// Случайный игрок: полминуты жмёт всё подряд и собирает ошибки, от которых замирает картинка.
// Открой игру через deno task dev, в консоли браузера набери:
//   await import('/tests/random-player.js'); console.log(await randomPlayer(35))
// Хороший результат: errs пустой, bad равен 0.
globalThis.randomPlayer = async (sec = 45, seed = 1, draw = false) => {
  const d = globalThis.district, errs = new Map(), raf = window.requestAnimationFrame;
  window.requestAnimationFrame = () => 0;
  let s = seed;
  const r = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  await new Promise((q) => setTimeout(q, 200));
  const render = d.R.render;
  if (!draw) d.R.render = () => {};
  const K = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'Space', 'KeyC'],
    note = (e, w) => {
      const k = (e.stack || String(e)).split('\n').slice(0, 3).join(' | ').replace(/http:\/\/localhost:\d+/g, '');
      const q = errs.get(k) || { n: 0, w };
      q.n++;
      errs.set(k, q);
    },
    act = (w, fn) => {
      try {
        fn();
      } catch (e) {
        note(e, w);
      }
    };
  d.enter();
  d.audio?.toggle?.();
  const T0 = performance.now();
  let n = 0, slowest = 0, sw = '', last = '', yaw = 0, maxV = 0, bad = 0;
  while (performance.now() - T0 < sec * 1000) {
    if (n % 20 === 0) {
      for (const k of K) {
        r() < (k === 'KeyW' ? 0.75 : k === 'ShiftLeft' ? 0.6 : 0.2)
          ? d.keys.add?.(k) ?? (d.keys[k] = true)
          : d.keys.delete?.(k) ?? (d.keys[k] = false);
      }
    }
    if (r() < 0.05) d.turnTo(yaw += r() * 2 - 1);
    const q = r();
    if (q < 0.05) act(last = 'use ' + d.hands.mode, () => d.hands.use());
    else if (q < 0.07) act(last = 'pick', () => d.hands.slot(Math.floor(r() * 9)));
    else if (q < 0.085) act(last = 'act', () => d.life.act());
    else if (q < 0.09) act(last = 'spit', () => d.hands.spit());
    else if (q < 0.093) act(last = 'swear', () => d.swear());
    else if (q < 0.097) act(last = 'talk', () => d.talk.choose(Math.floor(r() * 4)));
    else if (q < 0.099) act(last = 'third', () => d.set({ third: r() < 0.5 }));
    else if (q < 0.1005 && d.pack) {
      act(last = 'pack', () => {
        const k = Math.floor(r() * 7), b = d.talk.bag;
        if (k === 0) d.pack.toggle();
        else if (k === 1) {
          d.pack.hide();
          d.pack.pee();
        } else if (k === 2) {
          for (
            const m of ['rag', 'gas', 'tape', 'odek', 'ball', 'paper', 'nail', 'petard', 'hleb', 'semki', 'sigi']
          ) b[m] = 9;
        } else if (k < 5) d.pack.make(d.pack.MAKE[Math.floor(r() * 5)]);
        else {d.pack.use(
            ['bomb', 'smoke', 'bint', 'nbat', 'hleb', 'semki', 'sigi', 'bottle', 'molotov'][Math.floor(r() * 9)],
          );}
      });
    } else if (q < 0.103) {
      act(last = 'to car', () => {
        if (d.life.ride) return;
        const c = d.autos.cars[Math.floor(r() * d.autos.cars.length)],
          a = d.autos.W(c, 0, 0, (c.S.W + 0.5) * (r() < 0.5 ? 1 : -1));
        d.pose(a.x, d.world.height(a.x, a.z, 3), a.z, r() * 6, 0, false);
      });
    } else if (q < 0.105) {
      act(last = 'to spot', () => {
        if (d.life.ride) return;
        const o = d.life.spots[Math.floor(r() * d.life.spots.length)];
        d.pose(o.x, o.y(), o.z, r() * 6, 0, false);
      });
    } else if (q < 0.1055) {
      act(last = 'boom', () => d.boom.explode(d.autos.cars[Math.floor(r() * d.autos.cars.length)]));
    } else if (q < 0.1057) {
      act(last = 'guns', () => {
        d.hands.give2(8, 90);
        d.hands.give2(7, 24);
      });
    } else if (q < 0.10575) {
      act(last = 'far', () => {
        if (!d.life.ride) {
          const x = r() * 2600 - 1800, z = r() * 2200 - 500;
          d.pose(x, 0, z, 0, 0, false);
        }
      });
    } else if (q < 0.1059) {
      act(last = 'map', () => {
        d.nav.mark(r() * 2600 - 1800, r() * 2200 - 500);
      });
    } else if (q < 0.10605) {
      act(last = 'season', () => d.season(['winter', 'summer', 'spring', 'autumn'][Math.floor(r() * 4)]));
    }
    const a = performance.now();
    try {
      d.frame(r() < 0.1 ? 0.05 : 0.02);
    } catch (e) {
      note(e, 'frame after ' + last);
    }
    const b = performance.now() - a;
    if (b > slowest && n > 20) {
      slowest = b;
      sw = last;
    }
    maxV = Math.max(maxV, Math.abs(d.life.ride?.v || 0));
    if (!isFinite(d.p.x + d.p.y + d.p.z) || !isFinite(d.cam.position.y)) {
      bad++;
      if (bad === 1) note(new Error('NaN'), last);
      d.home();
    }
    if (++n % 200 === 0) await new Promise((q) => setTimeout(q, 0));
  }
  d.R.render = render;
  window.requestAnimationFrame = raf;
  return JSON.stringify(
    {
      frames: n,
      slowest: Math.round(slowest),
      sw,
      maxV: +maxV.toFixed(1),
      bad,
      errs: [...errs].map(([k, q]) => [q.n, q.w, k]),
    },
    null,
    1,
  );
};
