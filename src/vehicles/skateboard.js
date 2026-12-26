// Скейты и рампа: квотеры, фанбокс, труба. Олли, вращения, кикфлип, грэб, слайд, очки и рекорд на всех
import * as THREE from 'three';
import { box, clamp, merge, paint, rod } from '../core/utils.js';
import { rigid } from '../world/terrain.js';

export const SPOT = { x: -110, z: 236, hu: 17.6, hv: 6 };
const HH = 1.45,
  RR = 2.1,
  TT = Math.sqrt(RR * RR - (RR - HH) ** 2),
  LIP = 14.6,
  DECK = 16.2,
  WV = 4.4,
  BASE = 0.07,
  F = { a: -3.6, b: -1.4, c: 1.4, d: 3.6, v0: -3.4, v1: -0.2, h: 0.62 },
  RAIL = { v: 2.4, u: 2.7, y: 0.4 },
  G0 = 10;
// высота фигур над плитой, null за её краем
export function rampAt(x, z) {
  const u = x - SPOT.x, v = z - SPOT.z, au = Math.abs(u);
  if (au > SPOT.hu || Math.abs(v) > SPOT.hv) return null;
  if (au > LIP - TT && Math.abs(v) < WV) {
    if (au >= DECK) return 0;
    if (au >= LIP) return HH;
    const k = au - (LIP - TT);
    return RR - Math.sqrt(RR * RR - k * k);
  }
  if (v > F.v0 && v < F.v1 && u > F.a && u < F.d) {
    return F.h * Math.min(1, (u - F.a) / (F.b - F.a), (F.d - u) / (F.d - F.c));
  }
  return 0;
}
const top = (x, z) => {
  const h = rampAt(x, z);
  return h === null ? null : h + BASE;
};
export const padRing = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map((
  [a, b],
) => [SPOT.x + a * SPOT.hu, SPOT.z + b * SPOT.hv]);

function buildSpot(scene, world) {
  const L = [],
    S = [],
    at = (g) => g.translate(SPOT.x, 0, SPOT.z),
    ply = '#8a6f4c',
    ply2 = '#775d3e',
    steel = '#8b9093';
  const slab = new THREE.BoxGeometry(SPOT.hu * 2, 0.5, SPOT.hv * 2, 36, 1, 12).translate(0, BASE - 0.25, 0);
  S.push(paint(slab, '#7d7d7a'));
  // лента поверхности: профиль [u, y] на ширину v0..v1
  const strip = (P, v0, v1, col, n = 6) => {
    const V = [], I = [];
    for (let j = 0; j <= n; j++) for (const [u, y] of P) V.push(u, y + BASE, v0 + ((v1 - v0) * j) / n);
    const m = P.length;
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < m - 1; i++) {
        const a = j * m + i, b = a + 1, c = a + m, d = c + 1;
        if (P[0][0] < P.at(-1)[0]) I.push(a, c, b, b, c, d);
        else I.push(a, b, c, b, d, c);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((V.length / 3) * 2), 2));
    g.setIndex(I);
    g.computeVertexNormals();
    return paint(g, col);
  };
  const side = (P, v, col) => {
    const s = new THREE.Shape();
    P.forEach(([u, y], i) => (i ? s.lineTo(u, y + BASE) : s.moveTo(u, y + BASE)));
    const g = new THREE.ShapeGeometry(s);
    g.translate(0, 0, v);
    const g2 = g.clone(), I = g2.index.array;
    for (let i = 0; i < I.length; i += 3) [I[i], I[i + 1]] = [I[i + 1], I[i]];
    g2.attributes.normal.array.forEach((q, i, a) => {
      a[i] = -q;
    });
    return [paint(g, col), paint(g2, col)];
  };
  for (const k of [-1, 1]) {
    const P = [];
    for (let i = 0; i <= 14; i++) {
      const q = (TT * i) / 14;
      P.push([k * (LIP - TT + q), RR - Math.sqrt(RR * RR - q * q)]);
    }
    L.push(
      strip(P, -WV, WV, ply),
      strip([[k * LIP, HH], [k * DECK, HH]], -WV, WV, ply2),
      strip([[k * DECK, HH], [k * (DECK + 0.001), 0]], -WV, WV, ply2),
    );
    const out = [...P, [k * DECK, HH], [k * DECK, 0]];
    for (const v of [-WV, WV]) L.push(...side(out, v, '#5f4c35'));
    S.push(rod([k * LIP, HH + BASE, -WV], [k * LIP, HH + BASE, WV], 0.03, steel));
    for (const v of [-WV, -WV / 3, WV / 3, WV]) {
      S.push(rod([k * (DECK - 0.05), HH, v], [k * (DECK - 0.05), HH + 1.05, v], 0.024, steel));
    }
    for (const y of [0.55, 1.02]) {
      S.push(rod([k * (DECK - 0.05), HH + BASE + y, -WV], [k * (DECK - 0.05), HH + BASE + y, WV], 0.022, steel));
    }
    for (let j = 1; j < 4; j++) {
      const v = -WV + (WV * 2 * j) / 4;
      for (let i = 0; i < 14; i++) {
        L.push(
          rod(
            [P[i][0], P[i][1] + BASE + 0.001, v],
            [P[i + 1][0], P[i + 1][1] + BASE + 0.001, v],
            0.004,
            '#4a3a27',
            0.004,
            4,
          ),
        );
      }
    }
    world.seg([SPOT.x + k * DECK, SPOT.z - WV], [SPOT.x + k * DECK, SPOT.z + WV], -5, HH + 1.1, false);
    for (const v of [-WV, WV]) {
      world.seg([SPOT.x + k * (LIP - 0.9), SPOT.z + v], [SPOT.x + k * DECK, SPOT.z + v], -5, HH - 0.3, false);
    }
  }
  const B = [[F.a, 0], [F.b, F.h], [F.c, F.h], [F.d, 0]];
  for (let i = 0; i < 3; i++) L.push(strip([B[i], B[i + 1]], F.v0, F.v1, i === 1 ? ply2 : ply, 3));
  for (const v of [F.v0, F.v1]) {
    L.push(...side(B, v, '#5f4c35'));
    S.push(rod([F.b, F.h + BASE, v], [F.c, F.h + BASE, v], 0.022, steel));
  }
  S.push(rod([-RAIL.u, RAIL.y + BASE, RAIL.v], [RAIL.u, RAIL.y + BASE, RAIL.v], 0.03, '#a33327'));
  for (const u of [-RAIL.u + 0.2, 0, RAIL.u - 0.2]) {
    S.push(
      rod([u, BASE, RAIL.v], [u, RAIL.y + BASE, RAIL.v], 0.022, '#a33327'),
      box(0.2, 0.012, 0.2, u, BASE + 0.006, RAIL.v, '#6d2a22'),
    );
  }
  // лавка для зрителей
  for (const v of [5.55, 5.72, 5.89]) S.push(box(2.2, 0.035, 0.13, -8, 0.5, v - 0.15, '#5a4630'));
  for (const u of [-8.9, -7.1]) S.push(box(0.09, 0.42, 0.45, u, 0.28, 5.57, '#6f706d'));
  world.obb(SPOT.x - 8, SPOT.z + 5.57, 1.1, 0.24, 0, 0.5);
  // чужие фигуры на фанере: просто цветные пятна и полосы
  const clean = (g) => {
    const q = g.index ? g.toNonIndexed() : g;
    for (const n of Object.keys(q.attributes)) {
      if (!['position', 'normal', 'uv', 'color'].includes(n)) q.deleteAttribute(n);
    }
    return q;
  };
  const wood = new THREE.Mesh(
      at(merge(L.map(clean))),
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, side: THREE.DoubleSide }),
    ),
    hard = new THREE.Mesh(
      at(merge(S.map(clean))),
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.08 }),
    );
  for (const m of [wood, hard]) {
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
  }
}

const COL = ['#b23a2c', '#1f1f22', '#3f6f8f', '#c7a53a', '#4e7a48', '#7b4b86', '#c9c4b6'];
function deckMesh(i) {
  const L = [],
    c = COL[i % COL.length],
    g = box(0.205, 0.016, 0.56, 0, 0, 0, '#161617'),
    under = box(0.2, 0.004, 0.555, 0, -0.011, 0, c);
  L.push(g, under);
  for (const k of [-1, 1]) {
    const n = new THREE.CylinderGeometry(0.1025, 0.1025, 0.016, 14, 1, false, 0, Math.PI).rotateY(-Math.PI / 2)
        .translate(0, 0, 0.07),
      q = box(0.205, 0.016, 0.075, 0, 0, 0.0355, '#161617');
    const u = new THREE.CylinderGeometry(0.1, 0.1, 0.004, 14, 1, false, 0, Math.PI).rotateY(-Math.PI / 2).translate(
      0,
      -0.011,
      0.07,
    );
    for (const [m, col] of [[paint(n, '#161617')], [q], [paint(u, c)]]) {
      m.rotateX(-0.36).translate(0, 0, 0.278);
      if (k < 0) m.rotateY(Math.PI);
      L.push(m);
    }
    L.push(
      box(0.05, 0.035, 0.05, 0, -0.026, k * 0.205, '#9a9da0'),
      rod([-0.085, -0.042, k * 0.205], [0.085, -0.042, k * 0.205], 0.009, '#9a9da0'),
    );
    for (const s of [-1, 1]) {
      L.push(
        paint(
          new THREE.CylinderGeometry(0.027, 0.027, 0.034, 14).rotateZ(Math.PI / 2).translate(
            s * 0.088,
            -0.042,
            k * 0.205,
          ),
          '#ddd8c8',
        ),
      );
    }
  }
  return merge(L.map((q) => {
    const m = q.index ? q.toNonIndexed() : q;
    for (const n of Object.keys(m.attributes)) {
      if (!['position', 'normal', 'uv', 'color'].includes(n)) m.deleteAttribute(n);
    }
    return m;
  }));
}
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), dummy = () => ({ rotation: { x: 0, y: 0, z: 0 } });

export function makeSkate({ scene, world, G, relief, places }) {
  buildSpot(scene, world);
  const old = world.height.bind(world);
  world.height = (x, z, y) => {
    const h = old(x, z, y), e = top(x, z);
    return e === null ? h : e <= y + 0.75 || y === undefined ? Math.max(h, e) : Math.max(h, BASE);
  };
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }), api = {}, best = { n: '', p: 0 };
  const S = { api, best, top, boards: [] };
  const slope = (x, z, a, y) => {
    const e = 0.07, sx = Math.sin(a) * e, sz = Math.cos(a) * e, p = top(x + sx, z + sz), q = top(x - sx, z - sz);
    if (p !== null && q !== null) return clamp((p - q) / (2 * e), -3.2, 3.2);
    const g = world.grad(x, z);
    return clamp((g[0] * sx + g[1] * sz) / e, -0.5, 0.5);
  };
  const hard = (x, z) => top(x, z) !== null || G.roadAt(x, z) > 0.3 || G.walkAt(x, z) > 0.35;
  S.boards = places.map(([x, z, a], i) => {
    const g = new THREE.Group(), d = new THREE.Mesh(deckMesh(i), mat);
    d.castShadow = true;
    d.position.y = 0.069;
    g.add(d);
    g.rotation.order = 'YXZ';
    scene.add(rigid(g));
    const o = {
      kind: 'board',
      K: { seat: 0.1, back: 0, name: 'на скейт' },
      g,
      d,
      f: dummy(),
      fw: dummy(),
      rw: dummy(),
      R: 0.03,
      a,
      h: a,
      off: 0,
      v: 0,
      st: 0,
      pitch: 0,
      up: 0,
      push: 0,
      cam: 0,
      air: false,
      vy: 0,
      vx: 0,
      vz: 0,
      ky: 0,
      fl: 0,
      by: null,
    };
    o.pose = (x, y, z, a, st) => {
      const k = Math.atan(slope(x, z, a, y)), hh = world.height(x, z, y);
      o.up = Math.max(0, y - hh);
      const want = o.up > 0.12 ? 0 : k;
      o.pitch += (want - o.pitch) * (o.up > 0.12 ? 0.12 : 0.45);
      g.position.set(x, y, z);
      const F1 = st > 1.02 ? (st - 1.02) / 0.95 : 0;
      g.rotation.set(-o.pitch, a, F1 ? 0 : -clamp(st, -1, 1) * 0.12);
      d.rotation.z = F1 * Math.PI * 2;
      d.position.y = 0.069 + Math.sin(F1 * Math.PI) * 0.12;
    };
    o.drop = () => {
      const p = g.position;
      o.v = 0;
      o.air = false;
      o.push = 0;
      o.pitch = 0;
      o.st = 0;
      const y = world.height(p.x, p.z, p.y);
      for (let i = 0; i < 12; i++) o.pose(p.x, y, p.z, o.a, 0);
    };
    o.start = () => {
      Object.assign(o, {
        h: o.a,
        off: 0,
        v: 0,
        vy: 0,
        ky: 0,
        air: false,
        fl: 0,
        grind: 0,
        cam: 0,
        was: true,
        at: performance.now(),
      });
      reset(o);
    };
    o.drive = (...q) => drive(o, ...q);
    g.position.set(x, world.height(x, z, 2), z);
    o.drop();
    return o;
  });
  const reset = (o) => {
    o.spin = 0;
    o.flips = 0;
    o.grab = 0;
    o.slid = 0;
    o.peak = 0;
    o.y0 = null;
  };
  const lift = (o, vy, y) => {
    o.air = true;
    o.vy = vy;
    if (o.y0 === null) o.y0 = y;
  };
  const bail = (o, t) => {
    const vx = o.air ? o.vx : Math.sin(o.h) * o.v, vz = o.air ? o.vz : Math.cos(o.h) * o.v;
    api.leave();
    api.floor(clamp(vx, -6, 6) * 0.8, clamp(vz, -6, 6) * 0.8, t);
  };
  const score = (o) => {
    const L = [];
    let n = 0;
    const turns = Math.round(Math.abs(o.spin) / Math.PI);
    if (turns) {
      L.push(turns * 180 + '');
      n += turns * 120;
    }
    if (o.flips) {
      L.push(o.flips > 1 ? 'кикфлип x' + o.flips : 'кикфлип');
      n += o.flips * 180;
    }
    if (o.grab > 0.2) {
      L.push('грэб');
      n += Math.round(o.grab * 200);
    }
    if (o.slid > 0.25) {
      L.push('слайд');
      n += Math.round(o.slid * 260);
    }
    if (o.peak > 0.9) {
      L.push('вылет ' + o.peak.toFixed(1).replace('.', ',') + ' м');
      n += Math.round(o.peak * 110);
    }
    if (!n) return 0;
    n = Math.round((n * (1 + (L.length - 1) * 0.5)) / 10) * 10;
    const rec = n > best.p;
    if (rec) {
      best.p = n;
      best.n = 'ты';
    }
    api.say(L.join(' + ') + ': ' + n + (rec && n >= 150 ? ', рекорд' : ''));
    if (n >= 150) api.event([12, n]);
    S.last = { n, L };
    return n;
  };
  // чужой трюк: слышно всем рядом, рекорд общий
  S.heard = (e, o, p) => {
    const n = clamp(Math.round(+e[1] || 0), 0, 9990), who = o.name || 'кто-то';
    if (!n) return;
    const rec = n > best.p;
    if (rec) {
      best.p = n;
      best.n = who;
    }
    if (Math.hypot(o.x - p.x, o.z - p.z) < 70) api.say(who + ' сделал трюк на ' + n + (rec ? ', это рекорд' : ''));
  };
  function land(o, p, h, hit) {
    const sn0 = slope(p.x, p.z, o.h, p.y), c = 1 / Math.hypot(1, sn0), sn = sn0 * c, hs = Math.hypot(o.vx, o.vz);
    p.y = h;
    o.air = false;
    const r = wrap(o.a - o.h), odd = Math.abs(r) > Math.PI / 2, err = Math.abs(odd ? wrap(r - Math.PI) : r);
    if (hs > 0.2 || o.vert) o.v = Math.max(0, hs * c - hit * sn * 0.96);
    o.vert = false;
    api.sound('bat', p);
    api.shake(clamp(hit * 0.05, 0, 0.35));
    o.ky = 0;
    if ((o.fl > 0 && o.fl < 0.8) || err > 0.95 || hit > 9.5) {
      bail(o, o.fl > 0 && o.fl < 0.8 ? 'не докрутил флип' : err > 0.95 ? 'криво приземлился' : 'высоковато');
      return true;
    }
    if (o.fl) {
      o.flips++;
      o.fl = 0;
    }
    o.off = odd ? Math.PI : 0;
    o.fix = wrap(o.a - o.h - o.off);
    score(o);
    reset(o);
    return false;
  }
  function drive(o, dt, f, s, run, p, space, low) {
    const tap = space && !o.was;
    o.was = space;
    const max = run ? 8.2 : 6;
    let push = false;
    dt = Math.min(dt, 0.05);
    if (!o.air && !o.grind) {
      const good = hard(p.x, p.z), M = good ? max : 2;
      const flat = Math.abs(slope(p.x, p.z, o.h, p.y)) < 0.12;
      if (f > 0 && o.v < M && flat) {
        o.v = Math.min(M, o.v + (good ? 3.6 : 2) * f * dt);
        push = true;
      } else if (f < 0) o.v -= Math.sign(o.v) * Math.min(Math.abs(o.v), 7 * dt);
      else o.v -= Math.sign(o.v) * Math.min(Math.abs(o.v), (0.12 + Math.abs(o.v) * 0.035) * dt);
      if (!good) o.v *= Math.exp(-dt * Math.max(0, Math.abs(o.v) - 1.6) * 0.9);
      o.st += (s - o.st) * Math.min(1, dt * 8);
      const da = -o.st * dt * clamp(Math.abs(o.v) / 1.5, 0.35, 1) * (2.7 - clamp(Math.abs(o.v) / 8, 0, 1) * 1.1);
      o.h += da;
      api.turn(da);
      if (tap) {
        lift(o, 3.7 + clamp(o.ky, -0.5, 3), p.y);
        o.vx = Math.sin(o.h) * o.v;
        o.vz = Math.cos(o.h) * o.v;
        api.sound('bat', p);
      } else {
        const N = Math.max(1, Math.ceil((Math.abs(o.v) * dt) / 0.05)), e = dt / N;
        for (let i = 0; i < N && !o.air; i++) {
          const k = slope(p.x, p.z, o.h, p.y), c = 1 / Math.hypot(1, k), was = o.v;
          o.v -= 9.8 * k * c * e;
          const u0 = p.x - SPOT.x, vv = p.z - SPOT.z, ox = p.x, oz = p.z;
          p.x += Math.sin(o.h) * o.v * c * e;
          p.z += Math.cos(o.h) * o.v * c * e;
          const u1 = p.x - SPOT.x;
          if (was > 0 && o.v <= 0 && Math.abs(k) > 0.15) {
            o.h += Math.PI;
            o.off += Math.PI;
            o.v = -o.v;
            o.cam += Math.PI;
          } // не доехал до верха: катится обратно
          if (Math.abs(vv) < WV && Math.abs(u0) < LIP && Math.abs(u1) >= LIP && o.v > 1.6) { // вылет с кромки вверх и обратно в рампу
            const q = Math.sign(u1);
            lift(o, o.v * (TT / RR), HH + BASE);
            o.vert = true;
            o.vx = -q * 0.5;
            o.vz = Math.cos(o.h) * o.v * 0.4;
            p.x = SPOT.x + q * (LIP - 0.03);
            p.y = HH + BASE;
            const n = Math.atan2(-q * Math.max(1.2, o.v * 0.5), o.vz);
            o.cam += wrap(n - o.h);
            o.h = n;
            api.sound('tick', p);
            break;
          }
          world.resolve(p, 0.28, false);
          const d = Math.hypot(p.x - ox, p.z - oz), w = Math.abs(o.v) * c * e;
          if (w > 0.004 && d < w * 0.55) {
            if (Math.abs(o.v) > 4.2) {
              bail(o, 'влетел');
              return 0;
            }
            o.v *= -0.2;
          }
          const h = world.height(p.x, p.z, p.y + 0.3), y = p.y + o.ky * e;
          if (h - p.y > 0.24 && top(p.x, p.z) === null) {
            if (Math.abs(o.v) > 4.5) {
              bail(o, 'споткнулся о бордюр');
              return 0;
            }
            o.v *= 0.5;
          }
          if ((o.ky > 0.5 && y - h > 0.004) || p.y - h > 0.22) {
            lift(o, Math.max(0, o.ky), p.y);
            p.y = Math.max(y, h);
            o.vx = Math.sin(o.h) * o.v * c;
            o.vz = Math.cos(o.h) * o.v * c;
          } else {
            o.ky = (h - p.y) / e;
            p.y = h;
          }
        }
      }
      const r = wrap(o.h + o.off - o.a);
      o.a = wrap(o.a + r * Math.min(1, dt * 14));
    } else if (o.grind) {
      const u = p.x - SPOT.x;
      o.slid += dt;
      o.gv -= Math.sign(o.gv) * 0.6 * dt;
      p.x += o.gv * dt;
      p.z = SPOT.z + RAIL.v;
      p.y = RAIL.y + BASE;
      if (Math.random() < 0.25) api.sound('steel', p);
      if (Math.abs(u) > RAIL.u || tap || Math.abs(o.gv) < 0.4) {
        o.grind = 0;
        o.air = true;
        o.vy = tap ? 3.2 : 0.7;
        o.vx = o.gv;
        o.vz = 0;
      }
    } else {
      o.vy -= G0 * dt;
      const N = Math.max(1, Math.ceil((Math.hypot(o.vx, o.vz) * dt) / 0.08));
      for (let i = 0; i < N; i++) {
        p.x += (o.vx * dt) / N;
        p.z += (o.vz * dt) / N;
        world.resolve(p, 0.28, false);
      }
      p.y += o.vy * dt;
      o.peak = Math.max(o.peak, p.y - o.y0);
      const da = -s * 6.6 * dt;
      o.a = wrap(o.a + da);
      o.spin += da;
      o.st = 0;
      if (tap && !o.fl) {
        o.fl = 0.02;
        api.sound('swing', p);
      }
      if (o.fl) o.fl = Math.min(1, o.fl + dt / 0.42);
      if (o.fl >= 1) {
        o.flips++;
        o.fl = 0;
      }
      if (low) o.grab += dt;
      const h = world.height(p.x, p.z, p.y + 0.3), u = p.x - SPOT.x, dv = p.z - SPOT.z - RAIL.v;
      if (
        o.vy < 0.6 && !o.vert && Math.abs(u) < RAIL.u && Math.abs(dv) < 0.42 && p.y > RAIL.y + BASE - 0.12 &&
        p.y < RAIL.y + BASE + 0.16 && Math.abs(o.vx) > 1.2
      ) {
        o.grind = 1;
        o.gv = o.vx * 1.02;
        o.h = o.vx > 0 ? Math.PI / 2 : -Math.PI / 2;
        api.sound('steel', p);
        if (o.fl) {
          o.flips++;
          o.fl = 0;
        }
      } else if (p.y <= h && o.vy <= 0) { if (land(o, p, h, -o.vy)) return 0; }
    }
    if (o.cam) {
      const q = o.cam * Math.min(1, dt * 4.5);
      o.cam = Math.abs(o.cam) < 0.01 ? 0 : o.cam - q;
      api.turn(q);
    }
    o.push = push ? (o.push + dt / 0.95) % 1 : Math.max(0, o.push > 0.5 ? 0 : o.push - dt * 3);
    o.low = low && o.air;
    o.st = o.fl ? 1.02 + o.fl * 0.95 : clamp(o.st, -1, 1);
    o.pose(p.x, p.y, p.z, o.a, o.st);
    if (o.fl) o.st = 1.02 + o.fl * 0.95;
    const sp = o.air ? Math.hypot(o.vx, o.vz) : Math.abs(o.grind ? o.gv : o.v);
    api.roll(o.air ? 0 : sp, hard(p.x, p.z));
    return sp;
  }
  return S;
}
