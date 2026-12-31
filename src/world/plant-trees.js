// Деревья, кусты, трава, а также город вокруг двора и магазины: деревья должны знать, где они стоят.
import { StaticInstances } from '../render/instances.js';
import { EXTRA, HOME } from '../core/config.js';
import { SPOT } from '../vehicles/skateboard.js';
import { buildCity, cityRings } from './city.js';
import { relief } from './terrain.js';
import { S } from '../core/seasons.js';
import { buildCustom } from './landmarks.js';
import { partyAt, partyClear } from './corner-shop.js';
import { buildExtras, buildShops } from './shops.js';
import { buildSecondFlat } from './second-flat.js';
import { buildGrass, buildTrees, makeLawn } from './nature.js';
import { buildForestFloor } from './forest-floor.js';
import { buildStreet } from './street.js';
import { buildTrails } from './trail-details.js';
import { rng } from '../core/utils.js';
import { catalog } from './catalog.js';
import { distSeg, inside } from './collision.js';

export async function plantTrees(
  {
    D,
    G,
    M,
    T,
    autos,
    breath,
    hedges,
    homeRings,
    later,
    len,
    lotG,
    mainAt,
    maps,
    porches,
    roadDist,
    scene,
    shade,
    lite,
    world,
  },
) {
  const bounds = (g) => {
    const X = g.map((p) => p[0]), Z = g.map((p) => p[1]);
    return { g, x0: Math.min(...X), x1: Math.max(...X), z0: Math.min(...Z), z1: Math.max(...Z) };
  };
  const rings = [...homeRings, ...D.buildings.filter((b) => b.id !== HOME.id).map((b) => b.p), ...cityRings(D)].map(
      bounds,
    ),
    woods = D.woods.map(bounds),
    inWood = (x, z) => {
      for (const w of woods) {
        if (x >= w.x0 && x <= w.x1 && z >= w.z0 && z <= w.z1 && inside(x, z, w.g)) return true;
      }
      return false;
    },
    near = (x, z, limit = 1e9) => {
      let d = limit;
      for (const b of rings) {
        if (x < b.x0 - d || x > b.x1 + d || z < b.z0 - d || z > b.z1 + d) continue;
        const g = b.g;
        if (x < b.x0 - 60 || x > b.x1 + 60 || z < b.z0 - 60 || z > b.z1 + 60) continue;
        if (inside(x, z, g)) return 0;
        for (let i = 0; i < g.length; i++) d = Math.min(d, distSeg(x, z, g[i], g[(i + 1) % g.length]));
      }
      return d;
    };
  const trees = [];
  // у каждого места свой случай: где на одном устройстве дерево не влезло, соседние от этого не сдвинутся.
  // На телефоне деревья те же самые, просто каждое третье-четвёртое пропускаем
  const luck = (a, b, c = 0) => rng((Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ Math.imul(c, 83492791)) >>> 0),
    spot = (x, z) => luck(Math.round(x * 4), Math.round(z * 4), 515);
  const carAt = catalog(autos.cars, ({ pos: { x, z } }) => [x - 4, z - 4, x + 4, z + 4]);
  let thin = false;
  const tree = (k, x, z, s = 1) => {
    if (Math.hypot(x - 14, z - 223) < 7) return; // вход в банк не загораживать
    if (partyClear(x, z)) return; // и угловой магазин, где гуляют
    // каждое восьмое лиственное молодое: такие машина валит
    if (/maple|birch|linden|spruce/.test(k) && spot(x, z)() < 0.12) s *= k === 'birch' ? 0.4 : 0.52;
    trees.push({ k, x, z, y: G.height(x, z), s, thin });
  };
  for (let x = -288, i = 0; x < 288; x += 4.9, i++) {
    for (let z = -288, j = 0; z < 288; z += 4.9, j++) {
      const r = luck(i, j, 1);
      thin = false;
      const X = x + r.range(-2.2, 2.2),
        Z = z + r.range(-2.2, 2.2),
        wood = inWood(X, Z),
        q = r();
      if (
        G.roadAt(X, Z) > 0.03 || G.walkAt(X, Z) > 0.12 || roadDist(X, Z) < 0.9 ||
        (Math.abs(X - SPOT.x) < SPOT.hu + 2.2 && Math.abs(Z - SPOT.z) < SPOT.hv + 2.2)
      ) continue;
      if (wood) {
        if (near(X, Z, 2) < 2) continue; // дом у леса: сквозь него ничего не растёт
        if (q < 0.74) {
          const t = r();
          tree(t < 0.52 ? 'pine' : t < 0.82 ? 'spruce' : 'birch', X, Z, r.range(0.85, 1.15));
        } else if (q < 0.82) tree('bush', X, Z);
        continue;
      }
      const d = near(X, Z),
        play = D.play.some((p) => inside(X, Z, p.p)),
        car = carAt(X, Z).some((o) => Math.abs(o.pos.x - X) + Math.abs(o.pos.z - Z) < 3.6);
      if (d < 1.4 || play || car) continue;
      thin = r() < 0.3;
      if (d < 3.6) {
        if (q < 0.4) tree('bush', X, Z, r.range(0.7, 1));
        else if (q < 0.62 && d > 1.9) tree('thuja', X, Z, r.range(0.8, 1.15));
        continue;
      }
      const far = Math.hypot(X, Z) > 150,
        thick = EXTRA.dense.some((g) => inside(X, Z, g)),
        bare = EXTRA.open.some((g) => inside(X, Z, g)),
        p = bare ? 0.04 : thick ? 0.66 : 0.33;
      if (mainAt) {
        const ex = X - mainAt.o.x,
          ez = Z - mainAt.o.z,
          n = ex * mainAt.n.x + ez * mainAt.n.z,
          u = ex * mainAt.u.x + ez * mainAt.u.z;
        if (n > 3 && n < 24 && Math.abs(u) < 8) continue;
      }
      if (q < p) {
        const t = r();
        tree(
          t < 0.045 && d > 4.5 ? 'spruce' : t < 0.36 ? 'birch' : t < 0.7 ? 'maple' : 'linden',
          X,
          Z,
          r.range(0.75, 1.05),
        );
      } else if (q < p + (thick ? 0.24 : bare ? 0.05 : 0.17)) tree(r() < 0.22 ? 'thuja' : 'bush', X, Z);
    }
  }
  // аллея вдоль улиц: клёны и липы рядом с бордюром, как на панораме
  for (const R of D.roads) {
    if (['secondary', 'residential', 'trunk'].includes(R.k)) {
      let s = 3;
      for (let i = 1; i < R.p.length; i++) {
        const A = R.p[i - 1], B = R.p[i], L = len(A, B), u = [(B[0] - A[0]) / L, (B[1] - A[1]) / L];
        while (s < L) {
          for (const k of [-1, 1]) {
            const r = luck(Math.round((A[0] + u[0] * s) * 4), Math.round((A[1] + u[1] * s) * 4), k + 5);
            const o = k * ((EXTRA.roadWidth[R.k] || 8) / 2 + 3.6 + r.range(-0.5, 0.5)),
              x = A[0] + u[0] * s - u[1] * o,
              z = A[1] + u[1] * s + u[0] * o;
            if (
              (R.k === 'trunk' ? Math.max(Math.abs(x), Math.abs(z)) > 297 : Math.hypot(x, z) > 285) || r() < 0.22 ||
              G.roadAt(x, z) > 0.03 ||
              G.walkAt(x, z) > 0.15 || near(x, z) < 4 || inside(x, z, lotG) ||
              [EXTRA.stop, EXTRA.stop2].some((q) => Math.hypot(x - q[0], z - q[1]) < 9) ||
              Math.hypot(x + 38, z - 224) < 17 || Math.hypot(x - 16, z - 222) < 8 || EXTRA.zebras.some((q) =>
                Math.hypot(x - q[0], z - q[1]) < 12
              ) || trees.some((q) => Math.hypot(q.x - x, q.z - z) < 4.2)
            ) continue;
            thin = r() < 0.35;
            tree(r() < 0.72 ? 'maple' : 'linden', x, z, r.range(0.85, 1.1));
          }
          s += 7.5;
        }
        s -= L;
      }
    }
  }
  thin = false;
  for (const [k, x, z, s] of EXTRA.entry) {
    if (G.roadAt(x, z) > 0.03 || G.walkAt(x, z) > 0.2 || near(x, z) < 1.5) continue;
    for (let i = trees.length - 1; i >= 0; i--) if (Math.hypot(trees[i].x - x, trees[i].z - z) < 2) trees.splice(i, 1);
    trees.push({ k, x, z, y: G.height(x, z), s });
  }
  for (const [x, z] of EXTRA.islets) tree('maple', x, z, 0.62);
  tree('birch', -211.4, 60.6, 1.15);
  tree('birch', -201.6, 64.6, 1.1); // островки у торгового центра и две берёзы у жёлтого здания
  // клён, берёза и ели у подъезда
  if (mainAt) {
    const P = (u, n) => [mainAt.o.x + mainAt.u.x * u + mainAt.n.x * n, mainAt.o.z + mainAt.u.z * u + mainAt.n.z * n];
    for (
      const [k, u, n, s] of [
        ['maple', -7.2, 5.2, 0.95],
        ['birch', 4.4, 3.6, 0.95],
        ['linden', 9.5, 4.2, 0.8],
        ['spruce', -11, 4.8, 0.8],
        ['bush', 3.9, 1.6, 0.8],
        ['bush', -4.4, 1.8, 0.8],
      ]
    ) {
      const [x, z] = P(u, n);
      if (G.walkAt(x, z) < 0.4) tree(k, x, z, s);
    }
  }
  for (const [a, b] of hedges) {
    const l = len(a, b);
    for (let s = 0.8, i = 0; s < l; s += 1.35, i++) {
      thin = i % 3 === 1;
      if ((s % 13) > 10.4) continue;
      const x = a[0] + ((b[0] - a[0]) * s) / l, z = a[1] + ((b[1] - a[1]) * s) / l;
      if (
        G.walkAt(x, z) < 0.1 && G.roadAt(x, z) < 0.05 &&
        !porches.some((p) => Math.hypot(p.m.elements[12] - x, p.m.elements[14] - z) < 3.6)
      ) {
        tree('bush', x, z, spot(x, z).range(0.88, 1.12));
        trees.at(-1).hedge = true;
      }
    }
  } // живая изгородь под окнами
  thin = false;
  // яблоневый сад на траве за почтой: ряды старых яблонь
  const garden = [];
  {
    const ring = EXTRA.orchard, [o, a] = ring, L = len(o, a), u = [(a[0] - o[0]) / L, (a[1] - o[1]) / L];
    for (let i = trees.length - 1; i >= 0; i--) if (inside(trees[i].x, trees[i].z, ring)) trees.splice(i, 1);
    for (let i = 0; i < 12; i++) {
      for (let j = 0; j < 8; j++) {
        const young = luck(i, j, 9);
        const s = i * 5.2 + 2 + young.range(-0.5, 0.5), n = j * 5 + 2 + young.range(-0.5, 0.5);
        const x = o[0] + u[0] * s - u[1] * n, z = o[1] + u[1] * s + u[0] * n;
        if (
          !inside(x, z, ring) || G.roadAt(x, z) > 0.03 || G.walkAt(x, z) > 0.1 || G.trodAt(x, z) > 0.1 ||
          near(x, z) < 2.6 ||
          young() < 0.12
        ) continue;
        tree('apple', x, z, young.range(0.88, 1.12));
        garden.push(trees.at(-1));
      }
    }
  }
  { // круглый куст в клумбе у углового магазина
    for (const [a, b, q] of [[0, 0, 1], [-0.5, 0.15, 0.8], [0.5, -0.1, 0.85], [0.15, 0.4, 0.75], [-0.2, -0.4, 0.8]]) {
      const [x, z] = partyAt(11.4 + a, 2.75 + b);
      trees.push({ k: 'bush', x, z, y: 0.55, s: q * 1.1, thin: false });
    }
  }
  if (lite) { for (let i = trees.length - 1; i >= 0; i--) if (trees[i].thin) trees.splice(i, 1); }
  const walk0 = G.walkAt;
  G.walkAt = (x, z) => Math.max(walk0(x, z), G.trodAt(x, z)); // на протоптанном трава не растёт
  await breath(38);
  const forest = buildTrees(scene, T, trees, lite, shade);
  world.pads = [];
  const own = scene.children.length;
  for (const b of later) buildCustom(scene, b, M, world, G);
  for (const o of scene.children.slice(own)) if (o.isMesh) o.userData.wreck = 'house';
  // у стен отмостка, у подъездов плиты: там трава не растёт
  const slab = (x, z) =>
    world.pads.some(([a, b, ux, uz, half, n]) => {
      const dx = x - a, dz = z - b, q = dz * ux - dx * uz;
      return q > -0.2 && q < n && Math.abs(dx * ux + dz * uz) < half;
    }) ||
    (Math.abs(x - SPOT.x) < SPOT.hu + 0.1 && Math.abs(z - SPOT.z) < SPOT.hv + 0.1) ||
    world.platformsAt(x, z).some((p) => {
      const dx = x - p.x, dz = z - p.z;
      return Math.abs(dx) + Math.abs(dz) < (p.hx + p.hz) * 1.5 + 1 && Math.abs(dx * p.c - dz * p.s) < p.hx + 0.35 &&
        Math.abs(dx * p.s + dz * p.c) < p.hz + 0.5;
    });
  const detail = new StaticInstances();
  buildGrass(detail, G, (x, z) => near(x, z, 0.6) < 0.6 || slab(x, z) || inWood(x, z));
  buildForestFloor({ detail, T, G, D, world, trees, blocked: (x, z) => near(x, z, 1) < 1 || slab(x, z), lite });
  const lawn = makeLawn(scene, G, (x, z) => near(x, z, 1.05) < 1.05 || slab(x, z), lite, inWood);
  buildTrails(scene, detail, G, D, M, trees, (x, z) => near(x, z, 0.8) < 0.8, lite);
  const plants = detail.build(scene);
  G.walkAt = walk0;
  // город вокруг двора
  await breath(42);
  const city = await buildCity({ scene, D, T, world, trees: forest, lite, breath, maps: await maps() });
  forest.far();
  {
    const h = G.height, a = G.roadAt, w = G.walkAt;
    G.height = (x, z) => (city.inn(x, z) ? h(x, z) : 0);
    G.roadAt = (x, z) => (city.inn(x, z) ? a(x, z) : city.roadAt(x, z));
    G.walkAt = (x, z) => (city.inn(x, z) ? w(x, z) : city.walkAt(x, z));
    S.on((q) => {
      relief.ice = q.win > 0.5;
    });
    // в воде дно ниже: и человек, и машина стоят на дне
    world.ground = (x, z) => G.height(x, z) - relief.depth(x, z);
  }
  await breath(47);
  const shops = buildShops(scene, D, M, world, G);
  const flat2 = buildSecondFlat({ scene, world, T, M, G, city, shops });
  buildExtras(scene, D, M, world, G);
  const street = buildStreet(scene, D, M, world, G, (x, z) => near(x, z));
  for (const t of trees) {
    if (t.k !== 'bush') world.circles.push(t.c = [t.x, t.z, t.r + 0.05]);
    G.thaw(
      t.x,
      t.z,
      t.k === 'spruce' ? 2.8 : t.k === 'bush' || t.k === 'thuja' ? 1 : 1.5,
      t.k === 'spruce' ? 0.95 : 0.6,
    );
  }
  G.finish();
  return { city, flat2, forest, garden, lawn, near, plants, shops, trees };
}
