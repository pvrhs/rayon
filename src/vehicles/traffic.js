import * as THREE from 'three';
import { EXTRA } from '../core/config.js';
import { TOWN } from '../world/area.js';
import { clamp } from '../core/utils.js';
import { adaptive, interval, tick } from '../npc/cadence.js';
import { BUS, makeBus } from './bus.js';

// Движение по большой улице: автобусы и троллейбусы по расписанию, легковые между ними.
// Дорога это ломаная с пробегом s, dir говорит, в какую сторону едем. Едут справа, тормозят перед всем живым.
const GAP = 3.2;

// самая длинная прямая цепочка большой улицы через двор
export function mainRoad(city, near = [-100, 190], top = 0, most = 40) {
  const parts = city.roads.filter((r) => r.c <= top).map((r) => r.p.map((q) => [q[0], q[1], r.w]));
  const same = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1.5;
  const start = parts.reduce((m, p) => {
    const d = Math.min(...p.map((q) => Math.hypot(q[0] - near[0], q[1] - near[1])));
    return d < m.d ? { d, p } : m;
  }, { d: 1e9 }).p;
  let P = start.slice();
  const used = new Set([start]);
  for (const end of [0, 1]) {
    for (let n = 0; n < most; n++) {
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

// Дорога из двух половин с газоном посередине: ведём её по середине газона, четвёртое число это
// расстояние от середины до середины своей половины. Едут справа, поэтому каждая сторона попадает на свою половину сама.
function halves(P, city) {
  const L = [], near = city.roads.filter((r) => r.c === 0 && r.ln);
  let left = 0;
  for (let i = 1; i < P.length; i++) {
    const [ax, az, w] = P[i - 1],
      [bx, bz] = P[i],
      l = Math.hypot(bx - ax, bz - az),
      ux = (bx - ax) / l,
      uz = (bz - az) / l;
    if (l < 0.01) continue;
    let s = left;
    for (; s < l; s += 22) L.push({ x: ax + ux * s, z: az + uz * s, ux, uz, w, o: null });
    left = s - l;
  }
  for (const r of near) {
    for (let i = 1; i < r.p.length; i++) {
      const [ax, az] = r.p[i - 1], [bx, bz] = r.p[i], dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz);
      for (const q of L) {
        if (Math.abs(q.x - (ax + bx) / 2) > l / 2 + 45 || Math.abs(q.z - (az + bz) / 2) > l / 2 + 45) continue;
        if (Math.abs(q.ux * dz - q.uz * dx) > 0.3 * l) continue; // не параллельно
        const t = ((q.x - ax) * dx + (q.z - az) * dz) / (l * l);
        if (t < -0.05 || t > 1.05) continue;
        const o = (ax + dx * t - q.x) * -q.uz + (az + dz * t - q.z) * q.ux;
        if (Math.abs(o) > 5.5 && Math.abs(o) < 44 && (q.o === null || Math.abs(o) < Math.abs(q.o))) q.o = o;
      }
    }
  }
  const known = L.filter((q) => q.o !== null);
  if (!known.length) return P;
  const side = Math.sign(known.reduce((s, q) => s + Math.sign(q.o), 0)) || 1;
  for (const q of L) {
    if (q.o === null || Math.sign(q.o) !== side) q.g = 0;
    else q.g = Math.abs(q.o);
  }
  // короткий пропуск это перекрёсток: берём ширину у соседей. Длинный значит, что половины сошлись в одну дорогу
  for (let i = 0; i < L.length; i++) {
    if (L[i].g) continue;
    let k = i;
    while (k < L.length && !L[k].g) k++;
    const a = L[i - 1]?.g, b = L[k]?.g;
    if (a && b && k - i < 7) { for (let e = i; e < k; e++) L[e].g = a + ((b - a) * (e - i + 1)) / (k - i + 1); }
    i = k;
  }
  return L.map((q, i) => {
    const N = L.slice(Math.max(0, i - 4), i + 5), g = N.reduce((s, e) => s + e.g, 0) / N.length;
    return [q.x - q.uz * side * g / 2, q.z + q.ux * side * g / 2, q.w, g / 2];
  });
}
// улицы, по которым ездят. Движение живёт на одной, ближней к игроку; wire: над ней троллейбусные провода
const memo = new WeakMap();
export function streetLines(city) {
  let L = memo.get(city);
  if (!L) {
    L = [{ P: mainRoad(city), wire: true }];
    for (const [near, wire, top = 0] of EXTRA.lines) L.push({ P: halves(mainRoad(city, near, top, 120), city), wire });
    memo.set(city, L);
  }
  return L;
}

export function makeTraffic({ scene, world, city, autos, life, nav, audio, say, D, shops, stops, people, lite, api }) {
  const A = api.p,
    lines = streetLines(city).map(({ P }) => {
      const S = [0];
      for (let i = 1; i < P.length; i++) S.push(S[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
      return { P, S, LEN: S.at(-1) };
    });
  let { P, S, LEN } = lines[0], line = lines[0], halts, LO, HI;
  const raw = (s) => {
    s = clamp(s, 0, LEN - 0.01);
    let i = 1, end = S.length - 1;
    while (i < end) {
      const mid = (i + end) >> 1;
      if (S[mid] < s) i = mid + 1;
      else end = mid;
    }
    const k = (s - S[i - 1]) / (S[i] - S[i - 1]);
    const a = P[i - 1], b = P[i], h = a[3] || 0;
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, h + ((b[3] || 0) - h) * k];
  };
  // точка на полосе и куда смотрит нос
  const at = (s, dir, off) => {
    const a = raw(s - 5), b = raw(s + 5), m = raw(s), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const ux = ((b[0] - a[0]) / l) * dir, uz = ((b[1] - a[1]) / l) * dir;
    off += m[2];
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
  for (const q of [...lines.slice(1), lines[0]]) { // дворовая улица последняя: с неё и начинаем
    ({ P, S, LEN } = q);
    q.halts = (q === lines[0] ? stops : city.stops).map(([x, z]) => {
      const e = project(x, z);
      return { x, z, s: e.s, dir: e.side, off: e.d - raw(e.s)[2], d: e.d };
    });
    if (q !== lines[0]) q.halts = q.halts.filter((h) => h.off > 3 && h.off < 24 && h.s > 40 && h.s < LEN - 40);
    // дальше этих концов никто не ездит: там разворот, игрок туда почти не заходит
    q.LO = q === lines[0] ? Math.max(5, Math.min(...q.halts.map((h) => h.s)) - 420) : 8;
    q.HI = q === lines[0] ? Math.min(LEN - 5, Math.max(...q.halts.map((h) => h.s)) + 420) : LEN - 8;
  }
  ({ halts, LO, HI } = line);
  // игрок ушёл на другую большую улицу: весь поток переезжает к нему, пока его не видно
  const change = () => {
    const far = (q) => {
      ({ P, S, LEN } = q);
      return project(A.x, A.z);
    };
    let best = null, was = null;
    for (const q of lines) {
      const e = far(q);
      if (q === line) was = e;
      if (!best || e.d < best.e.d) best = { q, e };
    }
    if (best.q !== line && was.d > 230 && best.e.d < 210) {
      line = best.q;
      let k = 0;
      for (const c of all) {
        if (c.own || c.o?.by || c.o === api.mine() || c.inside) continue;
        const lo = line.LO + 5, hi = line.HI - 5, step = 135 + 48 * (k >> 1) + (c.bus ? 30 : 0);
        c.dir = k % 2 ? 1 : -1;
        c.s = clamp(best.e.s - c.dir * step, lo, hi);
        k++;
        c.off = c.lane;
        c.v = c.max * 0.6;
        c.stop = c.last = null;
        c.cadence = c.plan = null;
        c.open = c.wait = 0;
        c.out = false;
      }
      for (const f of crowd) {
        if (f.st === 'ride') {
          f.st = 'in';
          f.t = 20;
        }
      }
    }
    ({ P, S, LEN, halts, LO, HI } = line);
  };

  // ── машины и автобусы ──
  const all = [];
  const spread = (i, n, dir) => ((i + (dir > 0 ? 0.15 : 0.6)) / n) * (HI - LO) + LO;
  autos.cars.filter((o) => o.flow).forEach((o, i, L) => {
    const dir = i % 2 ? 1 : -1;
    if (lite && i > 5) return;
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
  const FLEET = TOWN
    ? [['bus', '1', -1], ['bus', '2', 1]] // в маленьком городе троллейбусов нет
    : [['bus', '35', -1], ['trolley', '1', 1], ['bus', '37', 1], ['trolley', '2', -1]];
  FLEET.slice(0, lite ? 2 : 4).forEach(([kind, route, dir], i) => {
    const b = makeBus(kind, route), home = halts.filter((h) => h.dir === dir);
    const near = home.reduce((m, h) => (Math.hypot(h.x, h.z) < Math.hypot(m.x, m.z) ? h : m), home[0] || halts[0]);
    scene.add(b.g);
    const segs = Array.from({ length: 4 }, () => {
      const q = { ax: 1e5, az: 1e5, bx: 1e5, bz: 1e5, y0: -5, y1: 2.9, cam: false, moving: true };
      world.segs.push(q);
      return q;
    });
    all.push({
      n: i,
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
  const stopsNear = lines[0].halts.filter((h) => Math.hypot(h.x, h.z) < 330);
  const seatAt = (h, i) => { // место в ряду перед остановкой
    const q = h.row ??= at(h.s, h.dir, h.off - 1.7), u = ((i % 5) - 2) * 1.05, v = i > 4 ? 0.8 : 0;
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
    f.cadence = null;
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
  const passenger = (f, dt, t) => {
    // У дверей и при испуге каждый шаг важен. Вдали пассажиры всё равно должны
    // добраться до остановки, пока автобус идёт по расписанию.
    const waiting = f.st === 'wait', active = f.mood || f.med || (waiting && all.some((c) => c.stop === f.halt));
    const period = active ? 0 : interval(api, f.g.position);
    const step = tick(f, waiting ? period : Math.min(period, 1), dt);
    if (!step) return;
    if (waiting && step > 0.1) {
      const q = seatAt(f.halt, f.no2), p = f.g.position;
      if (Math.hypot(q.x - p.x, q.z - p.z) <= 0.5) return mind(f, step, t);
    }
    // На пути домой и к остановке не перепрыгиваем через стенки и углы маршрута.
    const count = Math.ceil(step / 0.1);
    for (let i = 0; i < count && !f.gone; i++) mind(f, step / count, t);
  };
  const crowd = people.map((o, i) => {
    const f = life.extra(o, adaptive ? passenger : mind);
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

  // ── кто за рулём ──
  const cast = crowd.map((f) => f.o);
  all.filter((c) => c.o).forEach((c, i) => {
    c.men = [{ ...cast[i % cast.length] }];
    if (i % 3 === 1) c.men.push({ ...cast[(i + 3) % cast.length] });
  });
  let look = 0, seen = [];
  const riders = (t, dt) => { // сидящих видно только в ближних машинах
    if ((look -= dt) < 0) {
      look = 0.4;
      seen = all.filter((c) => c.men && c.o.live && c.d < (lite ? 38 : 75)).sort((a, b) => a.d - b.d).slice(
        0,
        lite ? 2 : 5,
      );
    }
    for (const c of all) {
      if (c.men && (seen.includes(c) || c.o.inside?.length)) api.seat(c.o, seen.includes(c) ? c.men : [], t);
    }
  };
  const YELL = ['Ты чё творишь?!', 'Э, это моя тачка!', 'Помогите, грабят!', 'Всё, забирай, только не бей!'];
  // человек вылезает и бежит прочь
  const flee = (x, z, a, line) => {
    const f = crowd.find((q) => q.gone && q.st !== 'out') || crowd.find((q) => q.gone);
    if (!f) return null;
    show(f, x, z);
    f.a = a;
    const d = doors[Math.floor(Math.random() * doors.length)];
    trip(f, d[0], d[1]);
    f.st = 'home';
    f.mood = { k: 'run', t: 5 + Math.random() * 4, w: 0 };
    if (line) api.shout(f, line);
    return f;
  };
  const leave = (c) => {
    const o = c.o, n = c.men?.length || 0;
    api.seat(o, [], 0);
    if (o.wreck || !n) return;
    const mine = api.mine() === o;
    for (let k = 0; k < n; k++) {
      const q = autos.W(o, 0.1, 0, (k ? 1 : -1) * (o.S.W + 0.75));
      const f = flee(q.x, q.z, o.a, k ? '' : mine ? YELL[Math.floor(Math.random() * YELL.length)] : 'Ты куда прёшь?!');
      if (f && mine && !k) api.crime('jack', f.g.position, f);
    }
  };
  // ── угнанный автобус: дальше он живёт как большая машина ──
  const seize = (c) => {
    if (c.own) return c.own;
    const V = (x, y, z) => new THREE.Vector3(x, y, z), eye = [4.98, 1.98, -0.62];
    const B = c.own = {
      car: true,
      big: c,
      type: 'bus',
      name: 'руль',
      pos: V(c.x, c.y, c.z),
      a: c.a,
      v: c.v,
      vx: Math.sin(c.a) * c.v,
      vz: Math.cos(c.a) * c.v,
      w: 0,
      st: 0,
      lean: 0,
      dive: 0,
      hp: 100,
      open: true,
      used: true,
      live: null,
      broken: new Set(),
      lost: new Set(),
      flat: new Set(),
      segs: c.segs,
      S: { W: BUS.W, f: BUS.f, r: BUS.r, B: 0, B0: BUS.doors[0], belt: 1.2, wr: 1, acc: 0.42, grip: 5, base: 6 },
      K: { name: 'за руль', seat: eye[1] - 1.76, back: eye[0] - 0.13, side: -eye[2], eye, max: 13, fast: 19 },
    };
    c.stop = null;
    c.cadence = c.plan = null;
    c.out = false;
    c.idle = 0;
    return B;
  };
  const jack = (c) => {
    const first = !c.own, B = seize(c);
    if (first) {
      const at2 = (u, w) => autos.W(B, u, 0, w), q = at2(4.9, -BUS.W - 0.8);
      const f = flee(q.x, q.z, c.a, YELL[Math.floor(Math.random() * 3)]);
      if (f) api.crime('jack', f.g.position, f);
      crowd.filter((e) => e.st === 'ride' && e.bus === c).forEach((e, i) => {
        if (i > 2) {
          e.st = 'in';
          e.t = 15 + i * 4;
          return;
        }
        const p = at2(BUS.doors[(i + 1) % 3], BUS.W + 0.8);
        flee(p.x, p.z, c.a, '');
      });
    }
    return B;
  };
  const own = (c, dt) => { // без расписания: стоит, катится или едет под кем-то
    const B = c.own, mine = B === api.mine(), move = Math.abs(B.vx) + Math.abs(B.vz) > 0.01;
    if (mine || B.by) c.idle = 0;
    else {
      if (move) autos.coast(B, dt);
      c.idle += dt;
    }
    for (const s of c.segs) s.car = mine || B.by || move ? B : undefined;
    if (!B.by) B.pos.y = world.height(B.pos.x, B.pos.z, B.pos.y + 0.6);
    c.x = B.pos.x;
    c.y = B.pos.y;
    c.z = B.pos.z;
    c.a = B.a;
    c.v = Math.abs(B.v);
    c.brk = c.v > 1 && (B.dive || 0) < -0.01;
    c.open = clamp(c.open - dt, 0, 1);
    if (c.idle > 90 && Math.hypot(c.x - A.x, c.z - A.z) > 170) { // бросили: парк забирает и пускает по маршруту
      const e =
        Math.hypot(at(LO, 1, 0).x - A.x, at(LO, 1, 0).z - A.z) > Math.hypot(at(HI, 1, 0).x - A.x, at(HI, 1, 0).z - A.z);
      for (const s of c.segs) s.car = undefined;
      c.own = null;
      c.s = e ? LO + 2 : HI - 2;
      c.dir = e ? 1 : -1;
      c.off = c.lane;
      c.v = 0;
      c.last = null;
    }
  };

  // ── ход ──
  let clock = 0, honk = 0, first = true;
  const obstacles = [];
  const paintBus = (c, dt) => {
    const v = c.own ? c.own.v : c.v;
    c.d = Math.hypot(c.x - api.cam.x, c.z - api.cam.z);
    c.bus.g.visible = c.d < 330;
    if (!c.bus.g.visible) return;
    c.y = world.height(c.x, c.z, c.own ? c.y + 0.6 : 1);
    c.bus.g.position.set(c.x, c.y, c.z);
    c.bus.g.rotation.y = c.a - Math.PI / 2;
    for (const w of c.bus.wheels) w.rotation.z -= (v * dt) / c.bus.R;
    c.bus.open(c.open);
    c.bus.brake(c.brk || c.stop);
  };
  const ram = (c) => { // не успел затормозить
    if (c.own && c.own === api.mine()) return;
    if (c.v > 2 && Math.abs(A.y - c.y) < 1.6) {
      const [u, w] = local(c, A.x, A.z);
      if (u > c.r && u < c.f + 0.5 && Math.abs(w) < (c.bus ? BUS.W : 0.85) + 0.32) {
        api.struck(Math.sin(c.a) * c.v, Math.cos(c.a) * c.v, c.v);
      }
    }
  };
  let mid = null, midT = 0; // где по улице сейчас игрок
  const gather = () => {
    obstacles.length = 0;
    if (api.live()) obstacles.push({ x: A.x, z: A.z, r: api.mine() ? 1.4 : 0.45, me: true, o: api.mine() });
    for (const o of autos.cars) {
      if (!o.flow && o.live && (o.tag || o.used) && o !== api.mine()) {
        obstacles.push({ x: o.pos.x, z: o.pos.z, r: 1, o });
      }
    }
    for (const c of all) {
      if (!c.own || c.own === api.mine()) continue;
      for (const u of [-4.6, 0, 4.6]) {
        obstacles.push({ x: c.x + Math.sin(c.a) * u, z: c.z + Math.cos(c.a) * u, r: 1.4 });
      }
    }
    for (const f of life.folk) {
      if (!f.gone && !f.down && Math.abs(f.g.position.y) < 1.5) {
        obstacles.push({ x: f.g.position.x, z: f.g.position.z, r: 0.3 });
      }
    }
  };
  // Обзор дороги можно делать реже. До неподвижной помехи вычитаем свой путь,
  // до машины впереди каждый кадр берём её настоящий пробег, даже если она резко тормозит.
  const survey = (c) => {
    const h = c.o, plan = c.plan ??= {};
    plan.s = c.s;
    plan.lead = null;
    plan.me = false;
    plan.room = h?.flat.size ? 0 : 1e9;
    let gap = 1e9;
    for (const q of all) {
      if (q === c || q.own || q.dir !== c.dir || Math.abs(q.off - c.off) > 2.4) continue;
      const g = (q.s - c.s) * c.dir;
      if (g > 0 && g + q.r < gap) {
        gap = g + q.r;
        plan.lead = q;
      }
    }
    if (c.x !== undefined) {
      const s = Math.sin(c.a), k = Math.cos(c.a), width = c.bus ? BUS.W : 0.9;
      for (const q of obstacles) {
        if (q.o === h) continue;
        const dx = q.x - c.x, dz = q.z - c.z;
        if (Math.abs(dx) > 34 + width + q.r || Math.abs(dz) > 34 + width + q.r) continue;
        const u = dx * s + dz * k;
        if (u > c.f - 0.5 && u < 34 && Math.abs(-dx * k + dz * s) < width + q.r) {
          const g = u - c.f - q.r - 1.4;
          if (g < plan.room) {
            plan.room = g;
            plan.me = q.me;
          }
        }
      }
    }
    plan.halt = c.bus &&
      halts.find((e) => e.dir === c.dir && e !== c.last && (e.s - c.s) * c.dir > -1 && (e.s - c.s) * c.dir < 60);
  };
  const due = (c, dt) => {
    const h = c.o, plan = c.plan;
    if (!plan || life.ride?.c === c || h?.flat.size || h?.live || c.inside) {
      c.cadence = null;
      return true;
    }
    const lead = plan.lead;
    if (lead && (lead.own || lead.dir !== c.dir || lead.o?.flow === false || (lead.s - c.s) * c.dir <= 0)) return true;
    let period = interval(api, c);
    if (period === Infinity) {
      // Дальняя машина должна вернуться, автобус — приехать по расписанию.
      // Новый обзор по мере продвижения, в заторе проверяем, освободилась ли дорога.
      if (Math.abs(c.s - plan.s) >= 12) return true;
      if (plan.room < 34 || (lead && Math.abs(lead.s - c.s) < 45)) period = 1;
    }
    return tick(c, period, dt) !== 0;
  };
  const place = (c) => {
    const q = at(c.s, c.dir, c.off);
    c.x = q.x;
    c.z = q.z;
    c.a = q.a;
    c.stale = false;
  };
  const drive = (c, dt) => {
    if (c.own) {
      own(c, dt);
      paintBus(c, dt);
      ram(c);
      return true;
    }
    const h = c.o;
    if (
      h &&
      (api.mine() === h || h.by || h.wreck || h.burning || h.hp < 60 || h.halt ||
        (h.flat.size && c.v < 0.4) ||
        Math.abs(h.vx) + Math.abs(h.vz) > 0.6)
    ) {
      if (h.halt) { // водителя убили: машина катится дальше сама и сбавляет ход
        h.vx = Math.sin(h.a) * c.v;
        h.vz = Math.cos(h.a) * c.v;
        h.w = (Math.random() - 0.5) * 0.5;
      }
      h.flow = false;
      h.halt = false;
      leave(c);
      return false;
    }
    if (c.scan) {
      if (c.stale) place(c);
      survey(c);
    }
    const plan = c.plan, lead = plan.lead;
    // Успел развернуться или переехать на другой конец улицы в этом же кадре.
    const ahead = lead && lead.dir === c.dir && (lead.s - c.s) * c.dir > 0;
    const gap = ahead ? (lead.s - c.s) * c.dir + lead.r - c.f - GAP : 1e9;
    const blocked = plan.room - (c.s - plan.s) * c.dir, me = plan.me && blocked < gap;
    let room = Math.min(gap, blocked);
    // остановка
    let off = c.lane;
    if (c.bus) {
      const n = plan.halt;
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
          c.plan = c.cadence = null;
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
      c.plan = c.cadence = null;
    }
    // проехал мимо и укатил: снова выезжает с дальнего конца, поэтому улица не пустеет
    if (h && mid && (c.s - mid.s) * c.dir > 175 && (c.jump = (c.jump || 0) - dt) < 0) {
      c.jump = 0.4 + Math.random() * 1.4;
      const s = mid.s - c.dir * (165 + Math.random() * 25);
      if (s > LO + 5 && s < HI - 5 && !all.some((e) => e !== c && e.dir === c.dir && Math.abs(e.s - s) < 19)) {
        c.s = s;
        c.plan = c.cadence = null;
        c.v = c.max * 0.8;
        c.off = c.lane;
      }
    }
    // Вне отрисовки достаточно пробега. Запас до границы 330 м больше пути между обзорами.
    // При остановке уточняем координаты дверей даже вдали: через них выйдут пассажиры.
    if (!c.scan && c.plan && !c.stop && c.d > 345 && (c.x - api.cam.x) ** 2 + (c.z - api.cam.z) ** 2 > 345 ** 2) {
      c.stale = true;
      return true;
    }
    place(c);
    if (h) {
      c.d = Math.hypot(c.x - api.cam.x, c.z - api.cam.z);
      autos.glide(h, c.x, c.z, c.a, c.v, dt, c.d < 330);
    } else {
      box4(c);
      paintBus(c, dt);
    }
    ram(c);
    return true;
  };
  return {
    all,
    riders,
    // за рулём никого не осталось
    lost(o, who, k) {
      const c = all.find((q) => q.o === o);
      if (!c) return;
      c.men = c.men.filter((m) => m !== who);
      if (!k) o.halt = true; // пассажира не стало, а водитель едет дальше
    },
    seize,
    jack,
    get halts() {
      return halts;
    },
    crowd,
    at,
    get LEN() {
      return LEN;
    },
    get LO() {
      return LO;
    },
    get HI() {
      return HI;
    },
    update(dt, t) {
      dt = Math.min(dt, 0.1);
      clock += dt;
      if (first) {
        const half = crowd.filter((_, i) => i % 2 === 0);
        if (half.map(life.suit.ready).every(Boolean) && clock > 1) {
          first = false;
          half.forEach(settle);
        }
      }
      if ((midT -= dt) < 0) {
        midT = 0.5;
        change();
        const q = project(A.x, A.z);
        mid = q.d < 170 ? q : null;
      }
      let needObstacles = false;
      for (const c of all) {
        c.scan = !c.own && (!adaptive || due(c, dt));
        if (c.scan) needObstacles = true;
      }
      if (needObstacles) gather();
      for (let i = all.length; i--;) if (!drive(all[i], dt)) all.splice(i, 1);
      riders(t, dt);
      const loud = all.filter((c) => c.d < 90 && !(c.own && !c.own.by)).sort((a, b) => a.d - b.d);
      for (const k of [0, 1]) audio.road(k, loud[k]);
      for (const f of crowd) {
        if (f.st === 'in' && (f.t -= dt) < 0 && life.suit.ready(f)) {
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
