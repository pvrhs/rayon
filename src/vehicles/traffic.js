import * as THREE from 'three';
import { clamp } from '../core/utils.js';
import { BUS, makeBus } from './bus.js';

// Движение по большой улице: автобусы и троллейбусы по расписанию, легковые между ними.
// Дорога это ломаная с пробегом s, dir говорит, в какую сторону едем. Едут справа, тормозят перед всем живым.
const GAP = 3.2;

// самая длинная прямая цепочка большой улицы через двор
function mainRoad(city) {
  const parts = city.roads.filter((r) => r.c === 0).map((r) => r.p.map((q) => [q[0], q[1]]));
  const same = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1.5;
  const start = parts.reduce((m, p) => {
    const d = Math.min(...p.map((q) => Math.hypot(q[0] + 100, q[1] - 190)));
    return d < m.d ? { d, p } : m;
  }, { d: 1e9 }).p;
  let P = start.slice();
  const used = new Set([start]);
  for (const end of [0, 1]) {
    for (let n = 0; n < 40; n++) {
      const tip = P.at(-1), pre = P.at(-2), a = Math.atan2(tip[1] - pre[1], tip[0] - pre[0]);
      let best = null;
      for (const q of parts) {
        if (used.has(q)) continue;
        const L = same(q[0], tip) ? q : same(q.at(-1), tip) ? q.slice().reverse() : null;
        if (!L) continue;
        const b = Math.atan2(L[1][1] - L[0][1], L[1][0] - L[0][0]) - a,
          turn = Math.abs(Math.atan2(Math.sin(b), Math.cos(b)));
        if (turn < 0.7 && (!best || turn < best.turn)) best = { turn, L, q };
      }
      if (!best) break;
      used.add(best.q);
      P = P.concat(best.L.slice(1));
    }
    P.reverse();
    if (end) break;
  }
  return P;
}

export function makeTraffic({ scene, world, city, autos, life, nav, audio, say, D, shops, stops, people, lite, api }) {
  const P = mainRoad(city), S = [0], A = api.p;
  for (let i = 1; i < P.length; i++) S.push(S[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const LEN = S.at(-1);
  const raw = (s) => {
    s = clamp(s, 0, LEN - 0.01);
    let i = 1;
    while (S[i] < s) i++;
    const k = (s - S[i - 1]) / (S[i] - S[i - 1]);
    return [P[i - 1][0] + (P[i][0] - P[i - 1][0]) * k, P[i - 1][1] + (P[i][1] - P[i - 1][1]) * k];
  };
  // точка на полосе и куда смотрит нос
  const at = (s, dir, off) => {
    const a = raw(s - 5), b = raw(s + 5), m = raw(s), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const ux = ((b[0] - a[0]) / l) * dir, uz = ((b[1] - a[1]) / l) * dir;
    return {
      x: (m[0] * 2 + a[0] + b[0]) / 4 - uz * off,
      z: (m[1] * 2 + a[1] + b[1]) / 4 + ux * off,
      a: Math.atan2(ux, uz),
    };
  };
  const project = (x, z) => {
    let best = { d: 1e9 };
    for (let i = 1; i < P.length; i++) {
      const dx = P[i][0] - P[i - 1][0], dz = P[i][1] - P[i - 1][1], l = S[i] - S[i - 1];
      const t = clamp(((x - P[i - 1][0]) * dx + (z - P[i - 1][1]) * dz) / (l * l), 0, 1);
      const px = P[i - 1][0] + dx * t, pz = P[i - 1][1] + dz * t, d = Math.hypot(px - x, pz - z);
      if (d < best.d) best = { d, s: S[i - 1] + l * t, side: Math.sign(dx * (z - pz) - dz * (x - px)) || 1 };
    }
    return best;
  };
  const halts = stops.map(([x, z]) => {
    const q = project(x, z);
    return { x, z, s: q.s, dir: q.side, off: q.d };
  });

  // дальше этих концов никто не ездит: там разворот, игрок туда почти не заходит
  const LO = Math.max(5, Math.min(...halts.map((h) => h.s)) - 420),
    HI = Math.min(LEN - 5, Math.max(...halts.map((h) => h.s)) + 420);

  // ── машины и автобусы ──
  const all = [];
  const spread = (i, n, dir) => ((i + (dir > 0 ? 0.15 : 0.6)) / n) * (HI - LO) + LO;
  autos.cars.filter((o) => o.flow).forEach((o, i, L) => {
    const dir = i % 2 ? 1 : -1;
    if (lite && i > 3) return;
    all.push({
      o,
      dir,
      s: spread(i, L.length, dir),
      lane: i % 3 ? 1.9 : 5.2,
      off: 0,
      v: 9,
      max: 11 + (i % 4) * 1.3,
      r: -2.2,
      f: 2.2,
      y: 0,
      st: 0,
    });
  });
  const FLEET = [['bus', '35', -1], ['trolley', '1', 1], ['bus', '37', 1], ['trolley', '2', -1]];
  FLEET.slice(0, lite ? 2 : 4).forEach(([kind, route, dir], i) => {
    const b = makeBus(kind, route), home = halts.filter((h) => h.dir === dir);
    const near = home.reduce((m, h) => (Math.hypot(h.x, h.z) < Math.hypot(m.x, m.z) ? h : m), home[0] || halts[0]);
    scene.add(b.g);
    const segs = Array.from({ length: 4 }, () => {
      const q = { ax: 1e5, az: 1e5, bx: 1e5, bz: 1e5, y0: -5, y1: 2.9, cam: false };
      world.segs.push(q);
      return q;
    });
    all.push({
      bus: b,
      kind,
      route,
      dir,
      segs,
      s: near.s - dir * [433, 60, 300, 700][i],
      lane: 5.2,
      off: 0,
      v: 6,
      max: 10.5,
      r: BUS.r,
      f: BUS.f,
      y: 0,
      st: 0,
      open: 0,
      wait: 0,
      last: null,
      in: [],
    });
  });
  for (const c of all) c.off = c.lane;
  const box4 = (c) => {
    const s = Math.sin(c.a), k = Math.cos(c.a), w = BUS.W;
    const Q = [[c.r, -w], [c.f, -w], [c.f, w], [c.r, w]].map(([u, v]) => [c.x + u * s - v * k, c.z + u * k + v * s]);
    Q.forEach((q, i) => {
      const n = Q[(i + 1) % 4], g = c.segs[i];
      [g.ax, g.az, g.bx, g.bz] = [q[0], q[1], n[0], n[1]];
    });
  };
  const local = (c, x, z) => {
    const dx = x - c.x, dz = z - c.z, s = Math.sin(c.a), k = Math.cos(c.a);
    return [dx * s + dz * k, -dx * k + dz * s];
  };

  // ── люди: ждут, садятся, выходят, идут по делам ──
  const doors = [
    ...shops.portals.slice(0, 5).map((q) => [q.a[0], q.a[2]]),
    ...D.entrances.map((e) => [e.x ?? e[0], e.z ?? e[1]]).filter((q) => Math.hypot(q[0], q[1] - 80) < 170),
  ].filter((q) => Number.isFinite(q[0]) && Number.isFinite(q[1]));
  const stopsNear = halts.filter((h) => Math.hypot(h.x, h.z) < 330);
  const seatAt = (h, i) => { // место в ряду перед остановкой
    const q = at(h.s, h.dir, h.off - 1.7), u = ((i % 5) - 2) * 1.05, v = i > 4 ? 0.8 : 0;
    return { x: q.x + Math.sin(q.a) * u - Math.cos(q.a) * v, z: q.z + Math.cos(q.a) * u + Math.sin(q.a) * v, a: q.a };
  };
  const doorOf = (c, i) => {
    const x = BUS.doors[i % 3], w = BUS.W + 0.75;
    return { x: c.x + x * Math.sin(c.a) - w * Math.cos(c.a), z: c.z + x * Math.cos(c.a) + w * Math.sin(c.a) };
  };
  const show = (f, x, z) => {
    const q = { x, y: 0, z };
    world.resolve(q, 0.3);
    f.gone = false;
    f.dead = 0;
    f.down = f.mood = null;
    f.hp = undefined;
    f.m = 0;
    f.go = null;
    f.g.position.set(q.x, world.height(q.x, q.z, 1), q.z);
    f.c[2] = 0.24;
    life.suit(f);
    f.g.rotation.set(0, f.a || 0, 0);
    for (const o of [...f.l, ...f.arms, ...f.kn, ...f.el, f.head]) o.rotation.set(0, 0, 0);
  };
  const hide = (f) => {
    f.gone = true;
    f.g.visible = false;
    f.c[0] = 1e6;
  };
  const trip = (f, x, z) => {
    const p = f.g.position;
    f.way = [...(nav.route(p.x, p.z, x, z) || []), [x, z]];
    f.to = { x, z };
  };
  const toStop = (f) => {
    const p = f.g.position;
    f.halt = stopsNear.slice().sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
    const q = seatAt(f.halt, f.no2);
    trip(f, q.x, q.z);
    f.st = 'come';
  };
  const mind = (f, dt, t) => {
    const p = f.g.position;
    if (f.mood) { // напугали: бежит, потом вспоминает, куда шёл
      f.mood.t -= dt;
      const a = Math.atan2(p.x - A.x, p.z - A.z);
      life.march(f, p.x + Math.sin(a) * 9, p.z + Math.cos(a) * 9, 3.6, dt);
      if (f.mood.t < 0) {
        f.mood = null;
        if (f.st !== 'home') toStop(f);
        else trip(f, f.to.x, f.to.z);
      }
      return;
    }
    if (f.st === 'come' || f.st === 'home') {
      const w = f.way[0];
      const d = life.march(f, w[0], w[1], f.pace, dt, 0.4);
      f.late = (f.late || 0) + dt;
      if (d < (f.way.length > 1 ? 1.6 : 0.8) || f.late > 25) {
        f.late = 0;
        f.way.shift();
        if (!f.way.length) {
          if (f.st === 'come') f.st = 'wait';
          else {
            hide(f);
            f.st = 'in';
            f.t = 8 + Math.random() * 22;
          }
        }
      }
      return;
    }
    if (f.st === 'wait') {
      const c = all.find((b) => b.bus && b.stop === f.halt && b.open > 0.9 && b.wait > 1.4);
      if (c && f.sure) {
        const q = doorOf(c, f.no2);
        if (life.march(f, q.x, q.z, 1.7, dt, 0.2) < 0.75) {
          hide(f);
          f.st = 'ride';
          f.bus = c;
        }
        return;
      }
      if (!c) f.sure = Math.random() < 0.8; // не мой номер, подожду следующий
      const q = seatAt(f.halt, f.no2), D0 = Math.hypot(q.x - p.x, q.z - p.z);
      if (D0 > 0.5) life.march(f, q.x, q.z, 1, dt, 0.3);
      else {
        life.march(f, p.x, p.z, 0, dt, 1);
        let da = q.a + Math.PI / 2 + Math.sin(t * 0.2 + f.no2) * 0.6 - f.a;
        da = Math.atan2(Math.sin(da), Math.cos(da));
        f.a += da * Math.min(1, dt * 2);
        f.g.rotation.y = f.a;
        f.head.rotation.set(0, Math.sin(t * 0.5 + f.no2 * 2) * 0.5, 0);
      }
    }
  };
  const crowd = people.map((o, i) => {
    const f = life.extra(o, mind);
    f.no2 = i;
    f.pace = 1.15 + (i % 3) * 0.17;
    f.st = 'in';
    f.t = i * 1.5;
    return f;
  });
  const settle = (f) => { // в самом начале половина уже стоит на остановке
    f.halt = stopsNear[f.no2 % Math.min(2, stopsNear.length)];
    const q = seatAt(f.halt, f.no2);
    show(f, q.x, q.z);
    f.st = 'wait';
  };

  // ── ход ──
  let clock = 0, honk = 0, first = true;
  const obstacles = [];
  const drive = (c, dt) => {
    const h = c.o;
    if (h && (api.mine() === h || h.by || h.wreck || h.burning || h.hp < 60 || Math.abs(h.vx) + Math.abs(h.vz) > 0.6)) {
      if (api.mine() === h && c.v > 2) say('эй, это моя тачка!');
      h.flow = false;
      return false;
    }
    // что впереди
    let room = 1e9, me = false;
    for (const q of all) {
      if (q === c || q.dir !== c.dir || Math.abs(q.off - c.off) > 2.4) continue;
      const g = (q.s - c.s) * c.dir;
      if (g > 0) room = Math.min(room, g + q.r - c.f - GAP);
    }
    if (c.x !== undefined) {
      for (const q of obstacles) {
        if (q.o === h) continue;
        const [u, w] = local(c, q.x, q.z);
        if (u > c.f - 0.5 && u < 34 && Math.abs(w) < (c.bus ? BUS.W : 0.9) + q.r) {
          const g = u - c.f - q.r - 1.4;
          if (g < room) {
            room = g;
            me = q.me;
          }
        }
      }
    }
    // остановка
    let off = c.lane;
    if (c.bus) {
      const n = halts.find((e) =>
        e.dir === c.dir && e !== c.last && (e.s - c.s) * c.dir > -1 && (e.s - c.s) * c.dir < 60
      );
      if (n) {
        const g = (n.s - c.s) * c.dir;
        if (g < 34) off = Math.max(c.lane, Math.min(n.off - 3.8, 7.5));
        room = Math.min(room, g);
        if (g < 0.7 && c.v < 0.4 && !c.stop) {
          c.stop = n;
          c.wait = 0;
        }
      }
      if (c.stop) {
        c.wait += dt;
        room = 0;
        const shut = c.wait > 9;
        c.open = clamp(c.open + (shut ? -dt : dt) * 1.1, 0, 1);
        if (c.wait > 2 && !c.out) {
          c.out = true;
          crowd.filter((f) => f.st === 'ride' && (f.bus === c || Math.random() < 0.4)).slice(0, 3).forEach((f, i) => {
            const q = doorOf(c, i + 1), d = doors[Math.floor(Math.random() * doors.length)];
            if (!stopsNear.includes(c.stop)) return;
            show(f, q.x, q.z);
            trip(f, d[0], d[1]);
            f.st = 'home';
          });
        }
        if (shut && c.open <= 0) {
          c.last = c.stop;
          c.stop = null;
          c.out = false;
        }
      }
    }
    c.off += clamp(off - c.off, -dt * 0.16 * c.v, dt * 0.16 * c.v);
    const want = Math.min(c.max, Math.sqrt(Math.max(0, room) * 2 * (c.bus ? 1.6 : 2.6)));
    c.brk = want < c.v - 0.3;
    c.v = Math.max(0, c.v + clamp(want - c.v, -(c.bus ? 5 : 7) * dt, (c.bus ? 1.1 : 2) * dt));
    if (me && c.v < 0.5 && (honk -= dt) < 0) {
      honk = 2.5 + Math.random() * 2;
      audio.wild('honk', c);
    }
    c.s += c.v * c.dir * dt;
    if (c.s < LO || c.s > HI) { // конец улицы: разворот и обратно
      c.dir *= -1;
      c.s = clamp(c.s, LO + 1, HI - 1);
      c.last = null;
    }
    const q = at(c.s, c.dir, c.off);
    c.x = q.x;
    c.z = q.z;
    c.a = q.a;
    const d = Math.hypot(q.x - api.cam.x, q.z - api.cam.z);
    if (h) autos.glide(h, q.x, q.z, q.a, c.v, dt, d < 330);
    else {
      box4(c);
      c.bus.g.visible = d < 330;
      if (c.bus.g.visible) {
        c.y = world.height(q.x, q.z, 1);
        c.bus.g.position.set(q.x, c.y, q.z);
        c.bus.g.rotation.y = q.a - Math.PI / 2;
        for (const w of c.bus.wheels) w.rotation.z -= (c.v * dt) / c.bus.R;
        c.bus.open(c.open);
        c.bus.brake(c.brk || c.stop);
      }
    }
    c.d = d;
    // не успел затормозить
    if (c.v > 2 && Math.abs(A.y - c.y) < 1.6) {
      const [u, w] = local(c, A.x, A.z);
      if (u > c.r && u < c.f + 0.5 && Math.abs(w) < (c.bus ? BUS.W : 0.85) + 0.32) {
        api.struck(Math.sin(c.a) * c.v, Math.cos(c.a) * c.v, c.v);
      }
    }
    return true;
  };
  return {
    all,
    halts,
    crowd,
    at,
    LEN,
    update(dt, t) {
      dt = Math.min(dt, 0.1);
      clock += dt;
      if (first && clock > 1) {
        first = false;
        crowd.filter((_, i) => i % 2 === 0).forEach(settle);
      }
      obstacles.length = 0;
      if (api.live()) obstacles.push({ x: A.x, z: A.z, r: api.mine() ? 1.4 : 0.45, me: true, o: api.mine() });
      for (const o of autos.cars) {
        if (!o.flow && o.live && (o.tag || o.used) && o !== api.mine()) {
          obstacles.push({ x: o.pos.x, z: o.pos.z, r: 1, o });
        }
      }
      for (const f of life.folk) {
        if (!f.gone && !f.down && Math.abs(f.g.position.y) < 1.5) {
          obstacles.push({ x: f.g.position.x, z: f.g.position.z, r: 0.3 });
        }
      }
      for (let i = all.length; i--;) if (!drive(all[i], dt)) all.splice(i, 1);
      const loud = all.filter((c) => c.d < 90).sort((a, b) => a.d - b.d);
      for (const k of [0, 1]) audio.road(k, loud[k]);
      for (const f of crowd) {
        if (f.st === 'in' && (f.t -= dt) < 0) {
          const q = doors[Math.floor(Math.random() * doors.length)];
          if (Math.hypot(q[0] - A.x, q[1] - A.z) < 9) continue; // не из воздуха перед носом
          show(f, q[0], q[1]);
          toStop(f);
        }
        if (f.dead && f.down?.t > 70 && Math.hypot(f.g.position.x - A.x, f.g.position.z - A.z) > 60 && !f.med) {
          hide(f);
          f.dead = 0;
          f.down = null;
          f.st = 'in';
          f.t = 40;
        }
      }
    },
  };
}
