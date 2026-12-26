import * as THREE from 'three';
import { box, clamp, merge, rod } from '../core/utils.js';
import { rigid } from '../world/terrain.js';

// Скорая: кто лежит и не встаёт, к тому едет машина с сиреной. Двое откачивают или уносят на носилках.
export function makeMedics({ scene, autos, life, world, nav, talk, say, api }) {
  const car = autos.cars.find((o) => o.tag === 'med'),
    crew = life.folk.filter((f) => f.o.med),
    BY = { law: 1, med: 1 },
    A = api.p;
  if (!car || !crew.length) return null;
  const pos = (f) => f.g.position,
    dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z),
    pick = (L) => L[Math.floor(Math.random() * L.length)],
    clear = (a, b) => world.ray(a.x, a.z, b.x, b.z, Math.max(a.y, 0) + 1.4) > 0.985;
  let state = 'idle',
    clock = 0,
    tick = 0,
    t0 = 0,
    wait = 0,
    path = null,
    pi = 0,
    re = 0,
    stuck = 0,
    rev = 0,
    fails = 0,
    goal = null,
    job = null,
    runs = 0;
  const lost = [], away = [];
  const cot = (() => {
    const L = [], c = '#c9ccd0';
    for (const s of [-1, 1]) {
      L.push(
        rod([s * 0.27, 0, -1.25], [s * 0.27, 0, 1.25], 0.016, c),
        rod([s * 0.27, 0, -1.25], [s * 0.27, 0, -1.08], 0.021, '#17181a'),
        rod([s * 0.27, 0, 1.08], [s * 0.27, 0, 1.25], 0.021, '#17181a'),
      );
    }
    L.push(
      box(0.54, 0.02, 1.96, 0, -0.012, 0, '#b8401f'),
      box(0.42, 0.06, 0.3, 0, 0.03, -0.8, '#e8e6e0'),
      box(0.56, 0.012, 0.07, 0, 0.004, 0.35, '#1c1d20'),
    );
    const m = rigid(new THREE.Mesh(merge(L), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 })));
    m.visible = false;
    m.castShadow = true;
    scene.add(m);
    return m;
  })();
  const flat = (f) => {
    for (const o of [...f.l, ...f.arms, ...f.kn, ...f.el, f.head]) o.rotation.set(0, 0, 0);
    f.body?.rotation.set(0, 0, 0);
  };
  const hide = (f) => {
    f.gone = true;
    f.task = f.mood = f.down = null;
    f.dead = 0;
    pos(f).set(0, -500, 0);
    f.c[0] = 1e6;
    f.g.visible = false;
  };
  const show = (f, x, z, a) => {
    const q = { x, y: car.pos.y + 0.3, z };
    world.resolve(q, 0.3);
    f.gone = false;
    f.down = f.mood = null;
    f.dead = 0;
    f.hp = undefined;
    f.m = 0;
    f.a = a;
    life.suit(f);
    f.g.rotation.order = 'XYZ';
    f.g.rotation.set(0, a, 0);
    flat(f);
    pos(f).set(q.x, world.height(q.x, q.z, car.pos.y + 0.4), q.z);
    f.c[2] = 0.24;
    f.back = 0;
  };
  const park = () => {
    cot.visible = false;
    for (const f of crew) hide(f);
    if (life.ride !== car) {
      if (!car.wreck && !car.burning) autos.renew(car);
      car.by = null;
      car.beam = 0;
    }
    state = 'idle';
    job = null;
    path = null;
    wait = clock + 6;
  };
  // кому нужна помощь: лежит, не на крыше, ещё никто не занялся
  const need = (f) =>
    f.dead && !f.o.undead && f.down && !f.down.seen && f.down.up < 0 && !f.med && !f.o.med && f.down.t > 4 &&
    Math.abs(pos(f).y - world.height(pos(f).x, pos(f).z, 1)) < 2.4 && pos(f).y < 3;
  const list = (at, R) =>
    life.folk.filter((f) => need(f) && !lost.includes(f) && dist(pos(f), at) < R).sort((a, b) =>
      dist(pos(a), at) - dist(pos(b), at)
    );
  const where = (
    f,
  ) => (f.down?.p
    ? {
      x: (f.down.p[1].x + f.down.p[2].x + f.down.p[3].x + f.down.p[4].x) / 4,
      y: pos(f).y,
      z: (f.down.p[1].z + f.down.p[2].z + f.down.p[3].z + f.down.p[4].z) / 4,
    }
    : pos(f));
  function call(f) {
    const T = where(f),
      L = nav.around(T.x, T.z, 210).filter((i) => {
        const q = nav.N[i];
        return q.main && dist(q, T) > 85 && dist(q, A) > 75 && !clear(q, A);
      });
    if (!L.length) {
      lost.push(f);
      return;
    }
    const near = L.sort((a, b) => dist(nav.N[a], T) - dist(nav.N[b], T)).slice(0, 14),
      k = nav.N[pick(near)],
      z = nav.N[k.e.find((e) => e[2])?.[0]] || T;
    if (car.used || car.live) autos.renew(car);
    car.pos.set(k.x, world.height(k.x, k.z, 1), k.z);
    car.a = Math.atan2(z.x - k.x, z.z - k.z);
    autos.promote(car);
    car.used = true;
    car.by = BY;
    car.vx =
      car.vz =
      car.w =
      car.v =
      car.st =
        0;
    autos.rest(car);
    car.beam = 2;
    state = 'go';
    t0 = clock;
    path = null;
    re =
      stuck =
      rev =
      fails =
        0;
    goal = f;
    runs++;
    if (dist(T, A) < 60 && runs < 4) say('скорая едет');
  }
  // за рулём: по дорогам, к концу напрямик, упёрся: назад
  function pilot(dt, T, top0, stop) {
    const d = dist(car.pos, T), v = Math.abs(car.v);
    re -= dt;
    if (d < stop || (path && pi >= path.length - 1 && fails > 1 && d < 40)) {
      autos.drive(car, dt, 0, 0, false, api.dummy, true);
      return v < 0.8;
    }
    if (!path || re <= 0) {
      re = 5;
      path = nav.route(car.pos.x, car.pos.z, T.x, T.z, true);
      pi = 0;
      if (path) {
        while (
          pi < path.length - 1 &&
          dist(car.pos, { x: path[pi + 1][0], z: path[pi + 1][1] }) <
            Math.hypot(path[pi][0] - path[pi + 1][0], path[pi][1] - path[pi + 1][1])
        ) pi++;
      }
    }
    while (
      path && pi < path.length - 1 && Math.hypot(path[pi][0] - car.pos.x, path[pi][1] - car.pos.z) < 5 + v * 0.35
    ) pi++;
    const end = !path || pi >= path.length - 1,
      q = end && d < 30 ? [T.x, T.z] : path ? path[pi] : [T.x, T.z],
      w = Math.atan2(q[0] - car.pos.x, q[1] - car.pos.z) - car.a,
      e = Math.atan2(Math.sin(w), Math.cos(w));
    if (end && path && d > 30 && Math.hypot(q[0] - car.pos.x, q[1] - car.pos.z) < 4) {
      autos.drive(car, dt, 0, 0, false, api.dummy, true);
      return v < 0.8;
    }
    const ahead = !life.ride && dist(car.pos, A) < 9 &&
        Math.abs(Math.atan2(A.x - car.pos.x, A.z - car.pos.z) - car.a) % 6.28 < 0.4,
      top = Math.min(top0, 1.6 + Math.max(0, d - stop) * 0.42) * (1 - Math.min(0.72, Math.abs(e) * 0.75));
    let f = ahead ? -1 : car.v < top ? 1 : car.v > top + 2 ? -0.6 : 0, st = clamp(-e * 2.1, -1, 1);
    if (ahead && car.v < 0.4) f = 0;
    if (rev > 0) {
      rev -= dt;
      f = -1;
      st = -st;
    } else if (Math.abs(e) > 2.1 && v < 3) {
      f = -1;
      st = -Math.sign(st || 1);
    }
    autos.drive(car, dt, f, st, false, api.dummy, false);
    stuck = v < 0.7 && !ahead ? stuck + dt : Math.max(0, stuck - dt * 2);
    if (stuck > 1.6 && rev <= 0) {
      stuck = 0;
      rev = 1.3;
      if (++fails > 2) {
        const seen = dist(car.pos, A) < 40 && clear(car.pos, A);
        if (path && !seen) {
          fails = 0;
          const k = path[Math.min(path.length - 1, pi + 1)];
          car.pos.x = k[0];
          car.pos.z = k[1];
          car.pos.y = world.height(k[0], k[1], car.pos.y + 1);
          const z = path[Math.min(path.length - 1, pi + 2)];
          if (z !== k) car.a = Math.atan2(z[0] - k[0], z[1] - k[1]);
          car.vx = car.vz = 0;
          rev = 0;
        } else if (d < 60) return true;
      }
    }
    return false;
  }
  // на коленях у раненого: один качает, второй держит голову
  const kneel = (f, at, t, lead) => {
    const p = pos(f);
    f.a = Math.atan2(at.x - p.x, at.z - p.z);
    f.m = 0;
    p.y = world.height(p.x, p.z, p.y + 0.5) - 0.41 * f.h;
    f.g.rotation.set(0, f.a, 0);
    const k = lead ? Math.sin(t * 10.5) : Math.sin(t * 1.7) * 0.4;
    f.body?.rotation.set(0.52 + k * 0.05, 0, 0);
    f.head.rotation.set(0.35, 0, 0);
    for (const i of [0, 1]) {
      const s = i ? 1 : -1;
      f.l[i].rotation.set(-0.12, 0, s * 0.12);
      f.kn[i].rotation.set(1.68, 0, 0);
      f.arms[i].rotation.set(-0.95 + k * 0.06, 0, -s * (lead ? 0.3 : 0.12));
      f.el[i].rotation.set(lead ? -0.12 : -0.5, 0, 0);
    }
  };
  const grab = (f, a) => {
    f.a = a;
    f.g.rotation.y = a;
    for (const i of [0, 1]) {
      f.arms[i].rotation.set(-0.12, 0, (i ? 1 : -1) * 0.16);
      f.el[i].rotation.set(-0.22, 0, 0);
    }
  };
  const leave = (f) => {
    if (!f) return;
    f.med = 0;
    if (f.task && !f.o.med) f.task = null;
  };
  function next() {
    const L = list(car.pos, 55);
    if (!L.length || clock - t0 > 150) {
      job = null;
      state = 'back';
      t0 = clock;
      return;
    }
    const f = L[0];
    f.med = 1;
    f.down.hold = 1e6;
    job = { f, k: 'run', t: 0 };
  }
  // общий шаг бригады
  function work(dt) {
    const up = crew.filter((f) => !f.gone && !f.down);
    job.t += dt;
    const { f } = job;
    if (!up.length || life.ride === car || car.wreck) {
      drop();
      state = 'back';
      t0 = clock;
      return;
    }
    const a = up[0], b = up[1];
    if (job.k === 'run') {
      if (!f.down) {
        leave(f);
        next();
        return;
      }
      const T = where(f), ux = Math.sin(a.a), uz = Math.cos(a.a);
      const d = life.march(a, T.x, T.z, 4.6, dt, 0.62);
      if (b) life.march(b, T.x + uz * 0.9 + ux * 0.2, T.z - ux * 0.9 + uz * 0.2, 4.4, dt, 0.5);
      if (d < 0.75) {
        job.k = 'help';
        job.t = 0;
        if (dist(T, A) < 25) {
          talk.over(
            a,
            pick(['Разойдись, дай воздуха!', 'Пульс есть, качаем.', 'Давай, дыши, родной.', 'Отойдите все, работаем.']),
          );
        }
      } else if (job.t > 26) {
        lost.push(f);
        f.down.hold = 1e9;
        leave(f);
        next();
      }
      return;
    }
    if (job.k === 'help') {
      if (!f.down) {
        leave(f);
        next();
        return;
      }
      const T = where(f), t = clock;
      kneel(a, T, t, true);
      if (b) {
        if (dist(pos(b), T) > 1.15 && job.t < 2.5) life.march(b, T.x, T.z, 3, dt, 0.8);
        else kneel(b, T, t, false);
      }
      if ((f.o.gear || f.rot) && job.t > 3) {
        f.down.seen = 1;
        talk.over(
          a,
          pick([
            'Этот всё. Холодный.',
            'Поздно. Накрывать нечем, пусть лежит.',
            'Пульса нет. Поехали отсюда.',
            'Готов. Это уже не к нам.',
          ]),
        );
        for (const m of up) {
          flat(m);
          pos(m).y = world.height(pos(m).x, pos(m).z, pos(m).y + 0.7);
        }
        leave(f);
        next();
        return;
      }
      if (job.t > 5.5) {
        if (up.length < 2 || Math.random() < 0.45) {
          f.dead = 0;
          f.meek = 1;
          f.down.hold = f.down.t;
          talk.over(
            a,
            pick([
              'Живой! Вставай потихоньку.',
              'Жить будет. Иди домой, отлежись.',
              'Всё, оклемался. Больше не падай.',
            ]),
          );
          job.k = 'wake';
          job.t = 0;
          for (const m of up) {
            flat(m);
            pos(m).y = world.height(pos(m).x, pos(m).z, pos(m).y + 0.7);
          }
        } else lift(f, a, b);
      }
      return;
    }
    if (job.k === 'wake') {
      if (job.t > 2.4) {
        leave(f);
        next();
      }
      return;
    }
    // несём: первый спиной к раненому, второй сзади
    if (job.k === 'carry') {
      if (up.length < 2 || f.gone) {
        drop();
        next();
        return;
      }
      const R = autos.W(car, car.S.r - 1.9, 0, 0),
        c = job.c,
        d = dist(c, R),
        w = Math.atan2(R.x - c.x, R.z - c.z) + job.w;
      let e = w - job.a;
      e = Math.atan2(Math.sin(e), Math.cos(e));
      job.a += e * Math.min(1, dt * 2.6);
      const v = job.t < 0.9 ? 0 : Math.min(1.9, 0.5 + d),
        q = { x: c.x + Math.sin(job.a) * v * dt, y: c.y, z: c.z + Math.cos(job.a) * v * dt };
      if (job.t < 13) world.resolve(q, 0.45);
      const real = Math.hypot(q.x - c.x, q.z - c.z) / Math.max(dt, 1e-4);
      job.w = v && real < v * 0.5 ? clamp(job.w + job.s * dt * 3, -2, 2) : job.w * Math.exp(-dt);
      c.x = q.x;
      c.z = q.z;
      c.y = world.height(c.x, c.z, c.y + 0.4);
      const s = Math.sin(job.a),
        k = Math.cos(job.a),
        h = c.y + 0.12 + 0.62 * Math.min(1, job.t / 0.9),
        bob = Math.abs(Math.cos(a.ph)) * 0.012 * a.m;
      cot.visible = true;
      cot.position.set(c.x, h + bob, c.z);
      cot.rotation.set(0, job.a, 0);
      for (const [m, o] of [[a, 1.32], [b, -1.36]]) {
        const p = pos(m);
        p.x = c.x + s * o;
        p.z = c.z + k * o;
        p.y = world.height(p.x, p.z, c.y + 0.4);
        m.c[0] = 1e6;
        m.m += (Math.min(1, real / 1.7) - m.m) * Math.min(1, dt * 8);
        m.ph += dt * 6.4 * m.m;
        m.g.rotation.set(0.03, job.a, 0);
        life.gait(m, 0.44 * m.m, 0);
        m.head.rotation.set(0, 0, 0);
        grab(m, job.a);
      }
      f.g.rotation.order = 'YXZ';
      f.g.rotation.set(-Math.PI / 2, job.a, 0);
      pos(f).set(c.x + s * 0.88, h + bob + 0.13, c.z + k * 0.88);
      f.g.visible = true;
      f.head.rotation.set(0.1, Math.sin(clock) * 0.15, 0);
      for (const i of [0, 1]) {
        f.arms[i].rotation.set(-0.25, 0, (i ? 1 : -1) * 0.05);
        f.el[i].rotation.set(-0.9, 0, (i ? -1 : 1) * 0.6);
      }
      if (d < 0.8 || job.t > 40) {
        cot.visible = false;
        const back = { f, t: clock + 80 };
        leave(f);
        hide(f);
        away.push(back);
        job = null;
        for (const m of up) m.m = 0;
        if (list(car.pos, 55).length) next();
        else {
          state = 'back';
          t0 = clock;
        }
      }
    }
  }
  function lift(f, a, b) {
    const T = where(f), d = f.down;
    f.down = null;
    f.dead = 0;
    f.c[0] = 1e6;
    flat(f);
    f.sh.visible = false;
    f.task = () => {};
    job = {
      f,
      k: 'carry',
      t: 0,
      c: { x: T.x, y: world.height(T.x, T.z, T.y + 0.5), z: T.z },
      a: d ? Math.atan2(d.p[3].x + d.p[4].x - d.p[1].x - d.p[2].x, d.p[3].z + d.p[4].z - d.p[1].z - d.p[2].z) : 0,
      w: 0,
      s: Math.random() < 0.5 ? 1 : -1,
    };
    for (const m of [a, b]) flat(m);
    talk.over(b, pick(['Грузим. Раз, два, взяли.', 'В реанимацию его.', 'Аккуратнее, голову держи.']));
  }
  // бригаду сбили: раненый падает с носилок и ждёт следующих
  function drop() {
    cot.visible = false;
    const f = job?.f;
    if (f && job.k === 'carry' && !f.gone) {
      f.task = null;
      pos(f).y = job.c.y + 0.3;
      life.knock(f, 0.4, 0.4, 'punch');
      f.dead = 1;
      if (f.down) f.down.hold = 1e9;
    } else if (f?.down) f.down.hold = 1e9;
    leave(f);
    job = null;
  }
  for (const f of crew) hide(f);
  return {
    car,
    crew,
    get state() {
      return state;
    },
    get job() {
      return job;
    },
    away,
    rest(f) {
      hide(f);
      f.med = 0;
      away.push({ f, t: clock + (f.o.gear ? 45 : 70) });
    },
    reset() {
      if (job) drop();
      for (const q of away) q.t = 0;
      if (state !== 'idle') park();
      lost.length = 0;
    },
    update(dt) {
      clock += dt;
      for (const f of crew) if (!f.gone && f.mood && f.task) f.mood = null;
      // выписали: возвращается на своё место, когда никто не смотрит
      for (let i = away.length - 1; i >= 0; i--) {
        const { f, t } = away[i];
        if (clock < t) continue;
        if (f.o.riot || !f.gone) {
          away.splice(i, 1);
          continue;
        }
        if (f.o.gear === 'cop' && !api.quiet()) continue;
        const h = f.stand ? { x: f.stand.x, z: f.stand.z } : null;
        if (h && dist(h, A) < 45) continue;
        if (!h) f.s = Math.random() * f.path.L;
        f.gone = false;
        f.back = 0;
        f.hp = undefined;
        f.c[2] = 0.24;
        f.g.rotation.order = 'XYZ';
        f.g.rotation.set(0, f.a, 0);
        flat(f);
        f.sh.visible = true;
        pos(f).y = f.stand?.y ?? 0;
        life.suit(f);
        away.splice(i, 1);
      }
      if (state === 'idle') {
        if ((tick -= dt) > 0 || clock < wait) return;
        tick = 0.6;
        if (lost.length) { for (let i = lost.length - 1; i >= 0; i--) if (!lost[i].down) lost.splice(i, 1); }
        if (life.ride === car || car.wreck) return;
        const L = list(A, 160);
        if (L.length) call(L[0]);
        return;
      }
      if (state !== 'back' && (life.ride === car || car.wreck || car.burning) && !job) {
        state = 'back';
        t0 = clock;
      }
      if (state === 'go') {
        if (clock - t0 > 75) {
          if (goal) lost.push(goal);
          state = 'back';
          t0 = clock;
          return;
        }
        if (!goal || !goal.down || goal.gone) goal = list(car.pos, 120)[0];
        if (!goal) {
          state = 'back';
          t0 = clock;
          return;
        }
        if (pilot(dt, where(goal), 14, 12)) {
          car.by = null;
          car.open = true;
          car.st = 0;
          car.beam = 1;
          state = 'work';
          t0 = clock;
          crew.forEach((f, i) => {
            const w = autos.W(car, 0.6, 0, (car.S.W + 0.55) * (i ? 1 : -1));
            show(f, w.x, w.z, car.a);
            f.task = () => {};
          });
          next();
        }
        return;
      }
      if (state === 'work') {
        if (job) work(dt);
        return;
      }
      // назад в машину и уехали
      const ok = !car.wreck && !car.burning && life.ride !== car, L = crew.filter((f) => !f.gone);
      if (!car.by) {
        let n = 0;
        for (const f of L) {
          if (f.down) {
            n++;
            continue;
          }
          f.task ||= () => {};
          const w = ok
              ? autos.W(car, 0.6, 0, (car.S.W + 0.45) * (f === crew[0] ? -1 : 1))
              : { x: pos(f).x * 2 - A.x, z: pos(f).z * 2 - A.z },
            d = life.march(f, w.x, w.z, ok ? 3.4 : 4.4, dt, 0.4);
          if (ok ? d < 0.8 || clock - t0 > 16 : dist(pos(f), A) > 55 && !clear(pos(f), A)) hide(f);
          else n++;
        }
        if (ok && (n === 0 || (clock - t0 > 40 && n < L.length + 1 && L.every((f) => f.down)))) {
          car.by = BY;
          autos.promote(car);
          car.used = true;
          path = null;
          re =
            stuck =
            rev =
            fails =
              0;
          t0 = clock;
          car.beam = 1;
        }
        if (!ok && (n === 0 || clock - t0 > 90) && dist(car.pos, A) > 70) park();
        else if (!ok && n === 0 && clock - t0 > 60 && car.wreck) {
          state = 'idle';
          wait = clock + 30;
        }
        return;
      }
      if (!goal?.x) {
        const Q = nav.around(car.pos.x, car.pos.z, 240).map((i) => nav.N[i]).filter((q) =>
          q.main && dist(q, car.pos) > 130 && dist(q, A) > 110
        );
        goal = Q.length ? pick(Q) : { x: car.home.x, z: car.home.z };
      }
      const gone = pilot(dt, goal, 11, 8), far = dist(car.pos, A);
      if ((far > 85 && !clear(car.pos, A)) || far > 160 || (gone && far > 60) || clock - t0 > 80) {
        goal = null;
        park();
      }
    },
  };
}
