import { clamp } from '../core/utils.js';

// Розыск: свидетели звонят в 102, К601 выезжает, наряд бежит. Скрылся с глаз и переждал: звёзды гаснут.
const HEAT = {
  gun: 0.8,
  down: 0.7,
  hit: 0.5,
  knife: 0.95,
  run: 1.2,
  boom: 2,
  car: 0.35,
  cop: 1.75,
  call: 1,
  steal: 0.6,
  rob: 0.9,
  till: 1.9,
  pee: 0.75,
};
export function makeLaw({ autos, life, world, nav, talk, audio, say, api }) {
  const car = autos.cars.find((o) => o.tag === 'uaz'),
    G = (g) => life.folk.filter((f) => f.o.gear === g),
    cops = G('cop').filter((f) => !f.o.riot),
    riot = G('cop').filter((f) => f.o.riot),
    tih = G('tih'),
    TAG = { law: 1 },
    A = api.p;
  let heat = 0,
    unseen = 0,
    state = 'post',
    t0 = 0,
    path = null,
    pi = 0,
    re = 0,
    stuck = 0,
    rev = 0,
    fails = 0,
    boomT = -9,
    clock = 0,
    bustT = 0,
    tick = 0,
    last = { x: 0, z: 0 };
  const calls = [];
  let waveT = 6, sent = 0, calm = 0, quiet = 0;
  const mode = () => api.mode?.() ?? 1,
    WANT = () => (mode() > 1 ? [0, 0, 4, 6, 8, 10] : [0, 0, 2, 4, 5, 7]),
    MORE = [0, 0, 3, 6, 9, 12];
  const stars = () => Math.min(5, Math.floor(heat + 0.3)),
    dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z),
    pos = (f) => f.g.position,
    free = () => !car.wreck && !car.burning && life.ride !== car && (!car.by || car.by === TAG) && car.hp > 5;
  const crew = () => (stars() >= 3 || riot.some((f) => !f.gone) ? [...cops, ...riot] : cops),
    out = () => [...cops, ...riot].filter((f) => !f.gone);
  const body = (f) => {
    if (f.dead && f.down) life.bury?.(f);
  }; // убитый остаётся лежать, а на его место придёт другой
  const hide = (f) => {
    body(f);
    f.gone = true;
    f.mood = null;
    f.down = null;
    f.talking = false;
    pos(f).set(0, -500, 0);
    f.c[0] = 1e6;
    f.g.visible = false;
  };
  const show = (f, x, z) => {
    body(f);
    const q = { x, y: car.pos.y + 0.3, z };
    world.resolve(q, 0.3);
    f.gone = false;
    f.down = null;
    f.mood = null;
    f.hp = undefined;
    f.stag = 0;
    f.m = 0;
    life.suit(f);
    f.g.rotation.order = 'XYZ';
    for (const o of [...f.l, ...f.arms, ...f.kn, ...f.el, f.head]) o.rotation.set(0, 0, 0);
    f.g.rotation.set(0, f.a, 0);
    pos(f).set(q.x, world.height(q.x, q.z, car.pos.y + 0.4), q.z);
    f.c[2] = 0.24;
    f.back = 0;
  };
  const post = () => {
    for (const f of cops) {
      body(f);
      f.dead = 0;
      f.hp = undefined;
      f.gone = false;
      f.mood = null;
      f.down = null;
      f.back = 0;
      f.c[2] = 0.24;
      f.g.rotation.set(0, f.a, 0);
      pos(f).set(f.stand.x, pos(f).y < -99 ? 0 : pos(f).y, f.stand.z);
    }
    for (const f of riot) hide(f);
    for (const f of tih) {
      if (f.mood?.law) {
        f.mood = null;
        f.back = 0;
      }
    }
    state = 'post';
    path = null;
    if (car.by === TAG) car.by = null;
  };
  const park = () => {
    if (free()) {
      car.pos.copy(car.home);
      car.a = car.a0;
      car.vx =
        car.vz =
        car.w =
        car.v =
        car.st =
          0;
      car.pos.y = world.height(car.pos.x, car.pos.z, 1);
      autos.promote(car);
      autos.rest(car);
    }
    post();
  };
  const law = {
    get stars() {
      return stars();
    },
    get heat() {
      return heat;
    },
    get hot() {
      return unseen < 1.5;
    },
    get state() {
      return state;
    },
    car,
    cops,
    riot,
    tih,
    // преступление: видит милиция, сразу; видят люди, звонят; никто не видел, ничего не было
    crime(kind, at, victim = null) {
      if (!api.live() || !mode() || victim?.o?.undead) return;
      if (clock < quiet && kind !== 'cop' && kind !== 'gun' && kind !== 'boom') return;
      if (kind === 'boom') {
        if (clock - boomT < 2.5) {
          if (heat) heat = Math.min(5.2, heat + 0.4);
          return;
        }
        boomT = clock;
      }
      if (victim?.o?.gear) kind = 'cop';
      const v = HEAT[kind] || 0.3;
      if (
        kind === 'cop' || out().some((f) => !f.down && pos(f).y > -99 && dist(pos(f), at) < 45 && clear(pos(f), at))
      ) {
        add(v);
        return;
      }
      const R = kind === 'boom' ? 90 : 28,
        w = [...life.folk, ...life.sitters].find((f) =>
          f !== victim && !f.gone && !f.down && !f.o.kid && !f.stand?.y && Math.abs(pos(f).y - at.y) < 4 &&
          dist(pos(f), at) < R
        );
      if (!w && kind !== 'boom') return;
      calls.push({ t: clock + (kind === 'boom' ? 2.5 : 4), v });
      if (w && heat < 0.7 && heat + v >= 0.7) {
        setTimeout(() =>
          talk.over(
            w,
            ['Алло, милиция?', 'Сто два? Тут бандит!', 'Всё, звоню участковому!'][Math.floor(Math.random() * 3)],
          ), 1300);
      }
    },
    call() {
      calls.push({ t: clock + 1.5, v: 0 });
      add(HEAT.call);
    },
    add: (v) => add(v),
    clear(quiet) {
      if (heat && !quiet) {
        say('оторвался, розыск снят');
        api.news('lost');
      }
      heat = 0;
      unseen = 0;
      calls.length = 0;
      bustT = 0;
      sent = 0;
      calm = 0;
    },
    // сдался: стволы опускают, садятся в машину и уезжают; минуту на мелочи не смотрят
    peace() {
      const on = heat > 0 || out().concat(tih).some((f) => f.mood?.law);
      law.clear(true);
      quiet = clock + 60;
      for (const f of riot) if (!f.gone && !f.down && dist(pos(f), A) > 30) hide(f);
      return on;
    },
    reset() {
      law.clear(true);
      park();
    },
    update(dt, t) {
      clock += dt;
      tick -= dt;
      for (let i = calls.length - 1; i >= 0; i--) {
        if (clock > calls[i].t) {
          if (calls[i].v) add(calls[i].v);
          calls.splice(i, 1);
        }
      }
      const n = stars(), P = { x: A.x, y: A.y, z: A.z }, hid = api.hidden();
      if (state === 'post' && !n) return;
      // видят ли
      const eyes = out().concat(tih.filter((f) => f.mood?.law)).filter((f) => !f.down).map(pos);
      if (state === 'drive') eyes.push(car.pos);
      const saw = !hid && eyes.some((q) => {
        const d = dist(q, P);
        return Math.abs(q.y - P.y) < 9 && (d < 7 || (d < 48 && clear(q, P)));
      });
      if (saw) {
        unseen = 0;
        last = { x: P.x, z: P.z };
      } else unseen += dt;
      if (n && unseen > (mode() > 1 ? 9 + n * 4 : 6 + n * 2.5) && !calls.length) law.clear();
      if (!mode() && heat) law.clear(true);
      if (
        n && mode() < 2 && state !== 'drive' && state !== 'board' &&
        !out().concat(tih).some((f) => !f.down && f.mood?.law)
      ) {
        if ((calm += dt) > 7 && (n < 2 || sent >= MORE[n])) {
          law.clear(true);
          say('отбился, больше никого не пришлют');
        }
      } else calm = 0;
      if (tick <= 0) {
        tick = 0.25;
        orders(n);
      }
      if (state === 'drive' || state === 'home') drive(dt, n);
      if (life.ride !== car && (!car.by || car.by === TAG)) {
        car.beam = n && !car.wreck ? (state === 'drive' ? 2 : 1) : 0;
      }
      wave(dt, n);
      // приняли: лежишь, а наряд рядом
      if (n && api.lying() && out().concat(tih).some((f) => !f.down && f.mood?.law && dist(pos(f), P) < 2.2)) {
        bustT += dt;
        if (bustT > 0.9) {
          bustT = 0;
          api.busted(n);
        }
      } else bustT = Math.max(0, bustT - dt);
    },
  };
  // подмога: подтягиваются из-за домов, пока идёт война
  function wave(dt, n) {
    waveT -= dt;
    if (n < 2 || waveT > 0 || unseen > 14 || !nav.N.length) return;
    waveT = n > 3 ? 2.5 : 4.5;
    if (out().filter((f) => !f.down).length >= WANT()[n] || (mode() < 2 && sent >= MORE[n])) return;
    const far = (f) => dist(pos(f), A),
      L = [...(state === 'foot' ? cops : []), ...riot].filter((
        f,
      ) => (f.gone ? !f.med : f.dead && f.down && !f.med && f.down.t > 8 && life.load?.f !== f));
    if (!L.length) return;
    const f = L[Math.floor(Math.random() * L.length)];
    const near = nav.around(A.x, A.z, 62);
    if (!near.length) return;
    for (let i = 0; i < 60; i++) {
      const q = nav.N[near[Math.floor(Math.random() * near.length)]], d = dist(q, A);
      if (d < 24 || d > 62 || (d < 48 && clear(q, A))) continue;
      f.a = Math.atan2(A.x - q.x, A.z - q.z);
      show(f, q.x + Math.random() * 2 - 1, q.z + Math.random() * 2 - 1);
      pos(f).y = world.height(pos(f).x, pos(f).z, 1);
      sent++;
      go(f, null);
      if (Math.random() < 0.5) talk.bark(f, 'see');
      return;
    }
  }
  function clear(a, b) {
    return world.ray(a.x, a.z, b.x, b.z, Math.max(a.y, 0) + 1.2) > 0.985;
  }
  function add(v) {
    if (!mode()) return;
    const a = stars();
    heat = Math.min(5.2, heat + v);
    const b = stars();
    if (b > a) {
      unseen = 0;
      last = { x: A.x, z: A.z };
      if (!a) {
        t0 = clock;
        api.news('wanted');
        audio.hit('radio', A);
      }
      if (b === 3) api.news('riot');
    }
  }
  const go = (f, at) => {
    if (f.gone || f.down) return;
    if (!f.mood?.law) {
      f.mood = { k: 'mad', law: true, t: 99, cd: 0.4, sw: 0, side: 1, w: 0, s: Math.random() < 0.5 ? 1 : -1 };
    }
    f.mood.at = at;
    f.mood.fast = stars() > 1;
  };
  function orders(n) {
    const P = A,
      far = (f) => dist(pos(f), P),
      see = unseen < 1.5,
      spot = () => {
        const k = Math.floor(clock / 4), a = k * 2.4, r = unseen > 5 ? 9 : 0;
        return { x: last.x + Math.cos(a) * r, z: last.z + Math.sin(a) * r };
      };
    if (n) { for (const f of tih) if (!f.gone && (f.mood?.law || (n > 1 && far(f) < 60))) go(f, see ? null : spot()); }
    if (!n && state !== 'board' && state !== 'home') {
      for (const f of tih) {
        if (f.mood?.law) {
          f.mood = null;
          f.back = 0;
        }
      }
      state = 'board';
      t0 = clock;
    }
    if (n && state === 'post') {
      state = free() ? 'board' : 'foot';
      t0 = clock;
    }
    if (n && state === 'home') {
      state = 'drive';
      path = null;
    }
    if (state === 'board') {
      const L = out();
      if (n && L.some((f) => !f.down && far(f) < 16) && !life.ride && see) {
        state = 'foot';
        return;
      }
      if (!free()) {
        if (n) state = 'foot';
        else if (clock - t0 > 6 && L.every((f) => far(f) > 25)) post();
        return;
      }
      let on = 0;
      for (const [i, f] of L.entries()) {
        const w = autos.W(car, 0.2 - (i >> 1) * 0.8, 0, (car.S.W + 0.5) * (i % 2 ? 1 : -1));
        if (dist(pos(f), w) < 1.9 || (clock - t0 > 7 && far(f) > 14)) hide(f);
        else {
          go(f, { x: w.x, z: w.z });
          on++;
        }
      }
      if (!on || (clock - t0 > 11 && [...cops, ...riot].some((f) => f.gone && !(f.o.riot && L.includes(f))))) {
        state = n ? 'drive' : 'home';
        path = null;
        fails = 0;
        stuck = 0;
        t0 = clock;
        autos.promote(car);
        car.used = true;
        car.by = TAG;
        car.vx = car.vz = 0;
      }
    } else if (state === 'foot') {
      const L = out();
      for (const f of L) go(f, see ? null : spot());
      const near = Math.min(99, ...L.filter((f) => !f.down).map(far));
      if (free() && L.length && (near > 40 || (life.ride && near > 14 && Math.abs(life.ride.v) > 4))) {
        state = 'board';
        t0 = clock;
      }
    }
  }
  function unload() {
    if (car.by === TAG) car.by = null;
    car.st = 0;
    state = 'foot';
    for (const [i, f] of crew().entries()) {
      if (f.gone) {
        const w = autos.W(car, 0.3 - (i >> 1) * 0.9, 0, (car.S.W + 0.55) * (i % 2 ? 1 : -1));
        f.a = car.a;
        show(f, w.x, w.z);
        go(f, null);
      }
    }
    const f = out()[0];
    if (f) talk.bark(f, 'see');
  }
  // водитель: едет по дорогам, срезает к тебе в конце, сдаёт назад, если упёрся
  function drive(dt, n) {
    if (!free()) {
      if (car.by === TAG) car.by = null;
      if (car.wreck || car.burning) {
        for (const f of crew()) {
          if (f.gone) {
            const a = Math.random() * 6.28;
            f.a = a;
            show(f, car.pos.x + Math.cos(a) * 3, car.pos.z + Math.sin(a) * 3);
          }
        }
      }
      state = 'foot';
      return;
    }
    const back = state === 'home',
      T = back ? car.home : unseen < 1.5 ? A : last,
      d = dist(car.pos, T),
      v = Math.abs(car.v);
    re -= dt;
    if (!back && d > 230 && dist(car.pos, A) > 200) {
      const L = nav.around(T.x, T.z, 160).filter((i) =>
        nav.N[i].main && dist(nav.N[i], T) > 90 && dist(nav.N[i], A) > 80
      );
      if (L.length) {
        const k = nav.N[L[Math.floor(Math.random() * L.length)]], z = nav.N[k.e.find((e) => e[2])?.[0]] || T;
        car.pos.x = k.x;
        car.pos.z = k.z;
        car.pos.y = world.height(k.x, k.z, 1);
        car.a = Math.atan2(z.x - k.x, z.z - k.z);
        car.vx = car.vz = car.w = 0;
        path = null;
        re = 0;
        return;
      }
    } // далеко в городе приезжает ближайший экипаж
    if (back && (d < 7 || clock - t0 > 70) && (d < 7 || dist(car.pos, A) > 55)) {
      park();
      return;
    }
    if (!back && d < (life.ride ? 7 : 12) + n && (!life.ride || Math.abs(life.ride.v) < 3)) {
      autos.drive(car, dt, 0, 0, false, api.dummy, true);
      if (v < 1.6) unload();
      return;
    }
    if (!path || re <= 0) {
      re = back ? 6 : 1.4;
      path = nav.route(car.pos.x, car.pos.z, T.x, T.z, true);
      pi = 0;
      if (path) {
        while (
          pi < path.length - 1 &&
          dist(car.pos, { x: path[pi + 1][0], z: path[pi + 1][1] }) <
            dist({ x: path[pi][0], z: path[pi][1] }, { x: path[pi + 1][0], z: path[pi + 1][1] })
        ) pi++;
      }
    }
    while (
      path && pi < path.length - 1 && Math.hypot(path[pi][0] - car.pos.x, path[pi][1] - car.pos.z) < 5 + v * 0.35
    ) pi++;
    const end = !path || pi >= path.length - 1,
      q = end && d < 45 ? [T.x, T.z] : path ? path[pi] : [T.x, T.z],
      w = Math.atan2(q[0] - car.pos.x, q[1] - car.pos.z) - car.a,
      e = Math.atan2(Math.sin(w), Math.cos(w));
    const top = (back ? 8 : 8.5 + n * 1.6) * (1 - Math.min(0.72, Math.abs(e) * 0.75));
    let f = car.v < top ? 1 : car.v > top + 3 ? -0.6 : 0, st = clamp(-e * 2.1, -1, 1);
    if (rev > 0) {
      rev -= dt;
      f = -1;
      st = -st;
    } else if (Math.abs(e) > 2.1 && v < 3) {
      f = -1;
      st = -Math.sign(st || 1);
    }
    autos.drive(car, dt, f, st, false, api.dummy, false);
    stuck = v < 0.7 ? stuck + dt : Math.max(0, stuck - dt * 2);
    if (stuck > 1.6 && rev <= 0) {
      stuck = 0;
      rev = 1.3;
      if (++fails > 2) {
        fails = 0;
        const away = dist(car.pos, A) > 40 || !clear(car.pos, A);
        if (path && away) {
          const k = path[Math.min(path.length - 1, pi + 1)];
          car.pos.x = k[0];
          car.pos.z = k[1];
          car.pos.y = world.height(k[0], k[1], car.pos.y + 1);
          const z = path[Math.min(path.length - 1, pi + 2)];
          if (z !== k) car.a = Math.atan2(z[0] - k[0], z[1] - k[1]);
          car.vx = car.vz = 0;
          rev = 0;
        } else if (!back && d < 60) {
          car.vx = car.vz = 0;
          unload();
        }
      }
    }
    // сбивает на ходу
    if (!life.ride && car.v > 3.2 && !api.lying()) {
      const s = Math.sin(car.a),
        c = Math.cos(car.a),
        dx = A.x - car.pos.x,
        dz = A.z - car.pos.z,
        u = dx * s + dz * c,
        k = -dx * c + dz * s;
      if (Math.abs(k) < car.S.W + 0.25 && u > 0 && u < car.S.f + 0.6 && Math.abs(A.y - car.pos.y) < 1.4) {
        api.floor(s * car.v * 0.9, c * car.v * 0.9, 'К601 тебя сбил');
      }
    }
  }
  for (const f of riot) hide(f);
  return law;
}
