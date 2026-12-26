// Дома: контуры с карты превращаются в панельки с подъездами, лоджиями и крышами. Плюс гаражи и сарай.
import { Batch, box, clamp, lerp, merge, paint, rng } from '../core/utils.js';
import { CUSTOM } from './landmarks.js';
import { EXTRA, HOME, LOOK, STYLE } from '../core/config.js';
import * as THREE from 'three';
import { buildFlat } from './flat.js';
import { buildGarages } from './garages.js';
import { buildShed } from './props.js';
import { buildStairwell } from './stairwell.js';
import { distSeg } from './collision.js';
import { makeKit, orient, porchGeo, roof, simplify, wall } from './building.js';
import { padRing } from '../vehicles/skateboard.js';

export async function buildHouses({ D, M, T, breath, scene, world }) {
  await breath(14);
  const kit = makeKit(M), norm = (r) => simplify(orient(r));
  const len = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
  const along = (a, b, p) => ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / len(a, b);
  const roofY = (fl) => LOOK.plinthH + fl * LOOK.floorH + 0.88;
  let flatBays = [];
  const walks = [], hedges = [], lowFences = [], benches = [], porches = [], homeRings = [];
  const arches = [];
  const service = D.roads.filter((r) => !['footway', 'path', 'steps', 'cycleway'].includes(r.k));
  const roadDist = (x, z) => {
    let d = 1e9;
    for (const r of service) {
      for (let i = 1; i < r.p.length; i++) {
        d = Math.min(d, distSeg(x, z, r.p[i - 1], r.p[i]) - (EXTRA.roadWidth[r.k] || 5) / 2);
      }
    }
    return d;
  };
  const porch = [porchGeo(false), porchGeo(true)];
  let mainAt = null;

  function addPorch(at, s, main, col) {
    const m = at(s, 0),
      o = new THREE.Vector3().setFromMatrixPosition(m),
      n = new THREE.Vector3().setFromMatrixColumn(m, 2),
      u = new THREE.Vector3().setFromMatrixColumn(m, 0),
      a = Math.atan2(-u.z, u.x);
    if (o.length() > 210) return;
    porches.push({ m, main, col });
    const W = (x, z) => [o.x + u.x * x + n.x * z, o.z + u.z * x + n.z * z];
    const [px, pz] = W(0, 1.3);
    world.plats.push({ x: px, z: pz, hx: 2.2, hz: 1.32, c: Math.cos(a), s: Math.sin(a), y: 0.16 });
    world.seg(W(-1.92, 0), W(-1.92, 2.3), -5, 2.6);
    if (col) {
      const c = W(1.3, 2.05);
      world.circle(...c, 0.2);
      world.seg(W(1.95, 0.4), W(1.95, 2.3), -5, 1, false);
    } else {
      world.seg(W(-1.92, 2.28), W(-0.62, 2.28), -5, 2.6);
      world.seg(W(-0.62, 2.28), W(-0.62, 0), -5, 2.6);
      world.seg(W(1.93, 0), W(1.93, 2.0), -5, 2.6, false);
    }
    let d = 3;
    while (d < 17 && roadDist(o.x + n.x * d, o.z + n.z * d) > 0) d += 0.5;
    if (d < 17) walks.push({ p: [W(col ? 0.1 : 0.4, 1.5), W(col ? 0.1 : 0.4, d)], w: 2.7 });
    if (d > 6 && o.length() < 150) {
      const b = col ? W(-3.4, Math.min(d - 2, 4.4)) : W(-1.75, 4.6);
      benches.push({ x: b[0], z: b[1], a: a + Math.PI / 2, main, blue: !col && !main, urn: !!col });
      if (!col) {
        const q = W(3.1, 4.7);
        benches.push({ x: q[0], z: q[1], a: a - Math.PI / 2 - 0.2, blue: true, urn: false });
      }
    } // слева от дорожки тёмная лавка, справа синяя
    if (main) mainAt = { m, o, n, u, a };
  }

  const facadeEdge = (B, a, b, opt, col = true) => {
    const L = len(a, b);
    if (L < 0.5) return null;
    const w = wall(B, kit, a, b, opt);
    const top = LOOK.plinthH + opt.floors * LOOK.floorH + 0.85;
    if (col) {
      const st = (opt.stairs || []).find((s) => s.main),
        P = (s) => [a[0] + ((b[0] - a[0]) * s) / L, a[1] + ((b[1] - a[1]) * s) / L];
      if (st) {
        const c = w.bays.find((q) => q.st === st).s + 1.5;
        world.seg(a, P(c - 1.42), -5, top);
        world.seg(P(c + 1.42), b, -5, top);
      } else world.seg(a, b, -5, top);
    }
    for (const y of w.bays) if (y.st) addPorch(w.at, y.s + 1.5, y.st.main, opt.style?.porch);
    return w;
  };

  { // дом 42: пять секций, у каждой своя высота
    const r = rng(4242),
      g = new THREE.Group(),
      n = HOME.front.length - 1,
      F = HOME.front,
      K = HOME.back,
      tint = LOOK.byNumber.home;
    scene.add(g);
    for (let j = 0; j < n; j++) {
      const e = n - j,
        fl = HOME.floors[e - 1],
        main = e === HOME.mainEntrance,
        B = new Batch(),
        base = { floors: fl, tint, r };
      const a = F[j + 1], b = F[j], ent = HOME.entrances[e - 1];
      const fw = facadeEdge(B, a, b, {
        ...base,
        stairs: [{ s: along(a, b, ent), main }],
        insulated: false,
        fix: {
          5: [[1, -9, -1, '#cfd0ce']],
          4: [[0, -9, -1, '#cdb3ab']],
          3: [[0, -9, 9, '#dcd7e2']],
          2: [[3, 1, 3, '#cfd0ce']],
          1: [[5, -3, -1, '#cfd0ce']],
        }[e],
        hero: main ? HOME.heroFloor - 1 : -1,
        concaveA: j === 2,
        concaveB: j === 3,
      });
      if (main) {
        const q = fw.bays.findIndex((y) => y.st), c = fw.bays[q].s + 1.5;
        flatBays = fw.bays.slice(q + 1, q + 3).map((y) => {
          const [w, ow, cols] = y.k === 'w2' ? [3, 1.38, 2] : [3.4, 2.05, 3], s = y.s - c;
          return { s, e: s + w * y.sc, cols, o: [s + ((w - ow) / 2) * y.sc, 0.84, s + ((w + ow) / 2) * y.sc, 2.3] };
        });
      }
      if (j) {
        const u = HOME.floors[e], lo = Math.min(u, fl), hi = Math.max(u, fl);
        if (lo !== hi) world.seg(F[j], K[j], roofY(lo) - 0.5, roofY(hi) - 0.03);
      }
      facadeEdge(B, K[j], K[j + 1], { ...base, back: true });
      facadeEdge(B, F[j], K[j], { ...base, shared: j > 0 }, j === 0);
      facadeEdge(B, K[j + 1], F[j + 1], { ...base, shared: j < n - 1 }, j === n - 1);
      B.build(g);
      const ring = [a, b, K[j], K[j + 1]];
      homeRings.push(ring);
      world.surf(ring, roofY(fl));
      roof(ring, LOOK.plinthH + fl * LOOK.floorH + 1.0, M, g, { vents: 3, r });
      const nx = -(b[1] - a[1]) / len(a, b), nz = (b[0] - a[0]) / len(a, b);
      hedges.push([[a[0] + nx * 1.5, a[1] + nz * 1.5], [b[0] + nx * 1.5, b[1] + nz * 1.5]]);
    }
  }
  const backs = []; // задняя сторона жёлтого дома: магазинчики на первом этаже
  const later = []; // приметные дома строим после земли
  for (const b of D.buildings) {
    if (b.id === HOME.id) continue;
    const ring = norm(b.p),
      c = ring.reduce((s, p) => [s[0] + p[0] / ring.length, s[1] + p[1] / ring.length], [0, 0]),
      dist = Math.hypot(...c);
    if (dist > 330 || ring.length < 3) continue;
    if (CUSTOM.has(b.id)) {
      later.push(b);
      continue;
    }
    const r = rng(b.id), g = new THREE.Group();
    scene.add(g);
    if (['garages', 'service', 'warehouse', 'roof', 'guardhouse'].includes(b.kind)) {
      if (b.id === EXTRA.garageId) {
        buildGarages(g, b.p, M, world);
        world.surf(b.p, 2.9);
        continue;
      }
      buildShed(g, b, ring, M, world, b.kind === 'roof' ? 'veranda' : '');
      world.surf(ring, b.kind === 'garages' ? 2.7 : b.kind === 'roof' ? 2.9 : 3.5);
      continue;
    }
    world.surf(ring, roofY(Math.max(1, b.levels)));
    const flat = b.kind === 'apartments' || b.kind === 'dormitory',
      kg = b.kind === 'kindergarten',
      B = new Batch(),
      floors = Math.max(1, b.levels),
      far = dist > 165,
      style = STYLE[b.id];
    const tint = style
      ? new THREE.Color(style.tint).multiplyScalar(1.45)
      : flat
      ? LOOK.byNumber[b.n] || '#b9ad9b'
      : kg
      ? '#c2ad78'
      : r.pick(['#b3aca0', '#a9a8a4', '#b8a894']);
    const ents = D.entrances.map((e) => ({
      e,
      i: ring.map((p, i) => [distSeg(e[0], e[1], p, ring[(i + 1) % ring.length]), i]).sort((x, y) => x[0] - y[0])[0],
    })).filter((q) => q.i[0] < 2.5);
    const front = new Set(ents.map((q) => q.i[1]));
    ring.forEach((p, i) => {
      const q = ring[(i + 1) % ring.length];
      const stairs = flat
        ? ents.filter((x) => x.i[1] === i).map((x) => ({ s: along(p, q, x.e) })).sort((x, y) => x.s - y.s).filter((s) =>
          s.s > 1.6 && s.s < len(p, q) - 1.6
        )
        : [];
      const o = {
        floors,
        tint,
        r,
        far,
        style,
        kind: flat ? 'panel' : 'plaster',
        back: flat && !front.has(i) && len(p, q) > 16.5,
        insulated: flat && r() < LOOK.insulatedShare,
        paraTint: kg ? '#a5614a' : null,
      };
      // арка: проезд сквозь дом высотой в два этажа
      const L = len(p, q),
        P = (s) => [p[0] + ((q[0] - p[0]) * s) / L, p[1] + ((q[1] - p[1]) * s) / L],
        tn = (D.tunnels || []).find((u) => u.some((v) => distSeg(v[0], v[1], p, q) < 1.2) && L > 12);
      if (!tn) {
        const w = facadeEdge(B, p, q, { ...o, stairs });
        if (w && EXTRA.shopBacks.includes(b.id) && o.back && len(p, q) > 60) backs.push({ w, p, q });
        return;
      }
      const m = along(p, q, tn.slice().sort((x, y) => distSeg(...x, p, q) - distSeg(...y, p, q))[0]),
        W = 2.5,
        s0 = Math.max(0, m - W),
        s1 = Math.min(L, m + W);
      if (s0 > 1) {
        facadeEdge(B, p, P(s0), {
          ...o,
          back: s0 > 16.5 && o.back,
          stairs: stairs.filter((s) => s.s < s0 - 1.5),
        });
      }
      if (L - s1 > 1) {
        facadeEdge(B, P(s1), q, {
          ...o,
          back: L - s1 > 16.5 && o.back,
          stairs: stairs.filter((s) => s.s > s1 + 1.5).map((s) => ({ ...s, s: s.s - s1 })),
        });
      }
      wall(B, kit, P(s0), P(s1), {
        ...o,
        back: false,
        floors: floors - 2,
        stairs: [{ s: -99 }].slice(1),
        base: 2 * LOOK.floorH,
        archTop: true,
      });
      arches.push([P(s0), P(s1), tn, style?.arch]);
    });
    B.build(g);
    roof(ring, LOOK.plinthH + floors * LOOK.floorH + 1.0, M, g, { vents: flat ? Math.round(ring.length / 2) : 1, r });
  }
  for (const key of new Set(porches.map((p) => (p.main ? 'main' : p.col || '')))) {
    const l = porches.filter((p) => (p.main ? 'main' : p.col || '') === key),
      im = new THREE.InstancedMesh(key === 'main' ? porch[1] : key ? porchGeo(false, key) : porch[0], M.prop, l.length);
    l.forEach((p, k) => im.setMatrixAt(k, p.m));
    im.castShadow = im.receiveShadow = true;
    im.computeBoundingSphere();
    scene.add(im);
  }
  await breath(18);
  const stair = buildStairwell(scene, world, T, mainAt.m, HOME.floors[HOME.mainEntrance - 1], flatBays[0].e - 1.15),
    flat = buildFlat(stair, world, T, mainAt.m, flatBays);
  scene.add(flat.g);
  { // своды арок: два торца одного проезда соединяем стенками и потолком
    const seen = new Map();
    for (const [a, b, t, c] of arches) {
      if (!seen.has(t)) seen.set(t, []);
      seen.get(t).push([a, b, c]);
    }
    const L = [],
      h = 2 * LOOK.floorH + 0.05,
      side = (a, b, col) => {
        const l = len(a, b);
        L.push(
          box(l, h, 0.12, 0, h / 2, 0, col || '#8d877c').rotateY(-Math.atan2(b[1] - a[1], b[0] - a[0])).translate(
            (a[0] + b[0]) / 2,
            0,
            (a[1] + b[1]) / 2,
          ),
        );
        world.seg(a, b, -5, h);
      };
    for (const e of seen.values()) {
      if (e.length < 2) continue;
      const [[a, b, col], [c, d]] = e;
      side(a, d, col);
      side(b, c, col);
      const g = new THREE.BufferGeometry(), P = [a, d, c, a, c, b];
      g.setAttribute(
        'position',
        new THREE.Float32BufferAttribute([...P, ...P.slice().reverse()].flatMap((p) => [p[0], h, p[1]]), 3),
      );
      g.computeVertexNormals();
      L.push(paint(g, '#7d786e'));
    }
    if (L.length) {
      const m = new THREE.Mesh(merge(L), M.bare);
      m.receiveShadow = true;
      scene.add(m);
    }
  }
  // тротуар вдоль проезда со стороны дома
  const nearFront = (x, z) => {
    let b = [1e9];
    for (let i = 1; i < HOME.front.length; i++) {
      const p = HOME.front[i - 1],
        q = HOME.front[i],
        t = clamp(along(p, q, [x, z]) / len(p, q), 0, 1),
        c = [lerp(p[0], q[0], t), lerp(p[1], q[1], t)],
        d = Math.hypot(c[0] - x, c[1] - z);
      if (d < b[0]) b = [d, ...c];
    }
    return b;
  };
  const drive = [];
  for (const s of D.roads.filter((r) => r.k === 'service')) {
    let run = [];
    for (let i = 1; i < s.p.length; i++) {
      const n = Math.ceil(len(s.p[i - 1], s.p[i]) / 1.5);
      for (let k = 0; k < n; k++) {
        const x = lerp(s.p[i - 1][0], s.p[i][0], k / n),
          z = lerp(s.p[i - 1][1], s.p[i][1], k / n),
          f = nearFront(x, z),
          dx = s.p[i][0] - s.p[i - 1][0],
          dz = s.p[i][1] - s.p[i - 1][1];
        if (f[0] < 21 && (x - f[1]) * 0.9 - (z - f[2]) * 0.3 > 0) {
          run.push([x + ((f[1] - x) / f[0]) * 4.1, z + ((f[2] - z) / f[0]) * 4.1]);
          drive.push({ x, z, a: Math.atan2(-dz, dx), f });
        }
      }
    }
    if (run.length > 6) walks.push({ p: run, w: 1.9 });
  }
  for (const { p, q } of backs) {
    const L = len(p, q),
      ux = (q[0] - p[0]) / L,
      uz = (q[1] - p[1]) / L,
      W = (s, n) => [p[0] + ux * s - uz * n, p[1] + uz * s + ux * n];
    walks.push({ p: [W(1, 1.9), W(L - 1, 1.9)], w: 2.8 });
  }
  D.parking.push(...EXTRA.lots);
  walks.push(...EXTRA.paths);
  EXTRA.flat = [padRing];
  walks.push({ p: [[-127, 235.5], [-134, 234.2]], w: 2 }, { p: [[-93, 231], [-88.5, 222], [-86.5, 208]], w: 2 });
  return {
    backs,
    benches,
    drive,
    flat,
    hedges,
    homeRings,
    later,
    len,
    lowFences,
    mainAt,
    porches,
    roadDist,
    stair,
    walks,
  };
}
