// Деревья, кусты, трава, а также город вокруг двора и магазины: деревья должны знать, где они стоят.
import { EXTRA, HOME } from '../core/config.js';
import { SPOT } from '../vehicles/skateboard.js';
import { buildCity } from './city.js';
import { buildCustom } from './landmarks.js';
import { buildExtras, buildShops } from './shops.js';
import { buildGrass, buildTrees, makeLawn } from './nature.js';
import { buildStreet } from './street.js';
import { distSeg, inside } from './collision.js';

export async function plantTrees(
  { D, G, M, T, autos, breath, hedges, homeRings, later, len, lotG, mainAt, porches, r, roadDist, scene, touch, world },
) {
  const rings = [...homeRings, ...D.buildings.filter((b) => b.id !== HOME.id).map((b) => b.p)],
    near = (x, z) => {
      let d = 1e9;
      for (const g of rings) {
        if (Math.abs(g[0][0] - x) > 90 || Math.abs(g[0][1] - z) > 90) continue;
        if (inside(x, z, g)) return 0;
        for (let i = 0; i < g.length; i++) d = Math.min(d, distSeg(x, z, g[i], g[(i + 1) % g.length]));
      }
      return d;
    };
  const trees = [];
  const tree = (k, x, z, s = 1) => {
    if (Math.hypot(x - 14, z - 223) < 7) return; // вход в банк не загораживать
    trees.push({ k, x, z, y: G.height(x, z), s });
  };
  for (let x = -288; x < 288; x += 4.9) {
    for (let z = -288; z < 288; z += 4.9) {
      const X = x + r.range(-2.2, 2.2),
        Z = z + r.range(-2.2, 2.2),
        wood = D.woods.some((w) => inside(X, Z, w)),
        q = r();
      if (
        G.roadAt(X, Z) > 0.03 || G.walkAt(X, Z) > 0.12 || roadDist(X, Z) < 0.9 ||
        (Math.abs(X - SPOT.x) < SPOT.hu + 2.2 && Math.abs(Z - SPOT.z) < SPOT.hv + 2.2)
      ) continue;
      if (wood) {
        if (q < 0.74) {
          const t = r();
          tree(t < 0.52 ? 'pine' : t < 0.82 ? 'spruce' : 'birch', X, Z, r.range(0.85, 1.15));
        } else if (q < 0.82) tree('bush', X, Z);
        continue;
      }
      const d = near(X, Z),
        play = D.play.some((p) => inside(X, Z, p.p)),
        dc = autos.cars.reduce((m, o) => Math.min(m, Math.abs(o.pos.x - X) + Math.abs(o.pos.z - Z)), 99);
      if (d < 1.4 || play || dc < 3.6 || (touch && r() < 0.3)) continue;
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
    if (['secondary', 'residential'].includes(R.k)) {
      let s = 3;
      for (let i = 1; i < R.p.length; i++) {
        const A = R.p[i - 1], B = R.p[i], L = len(A, B), u = [(B[0] - A[0]) / L, (B[1] - A[1]) / L];
        while (s < L) {
          for (const k of [-1, 1]) {
            const o = k * ((EXTRA.roadWidth[R.k] || 8) / 2 + 3.6 + r.range(-0.5, 0.5)),
              x = A[0] + u[0] * s - u[1] * o,
              z = A[1] + u[1] * s + u[0] * o;
            if (
              Math.hypot(x, z) > 285 || r() < 0.22 || (touch && r() < 0.35) || G.roadAt(x, z) > 0.03 ||
              G.walkAt(x, z) > 0.15 || near(x, z) < 4 || inside(x, z, lotG) ||
              [EXTRA.stop, EXTRA.stop2].some((q) => Math.hypot(x - q[0], z - q[1]) < 9) ||
              Math.hypot(x + 38, z - 224) < 17 || Math.hypot(x - 16, z - 222) < 8 || EXTRA.zebras.some((q) =>
                Math.hypot(x - q[0], z - q[1]) < 12
              ) || trees.some((q) => Math.hypot(q.x - x, q.z - z) < 4.2)
            ) continue;
            tree(r() < 0.72 ? 'maple' : 'linden', x, z, r.range(0.85, 1.1));
          }
          s += 7.5;
        }
        s -= L;
      }
    }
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
    for (let s = 0.8; s < l; s += touch ? 2.2 : 1.35) {
      if ((s % 13) > 10.4) continue;
      const x = a[0] + ((b[0] - a[0]) * s) / l, z = a[1] + ((b[1] - a[1]) * s) / l;
      if (
        G.walkAt(x, z) < 0.1 && G.roadAt(x, z) < 0.05 &&
        !porches.some((p) => Math.hypot(p.m.elements[12] - x, p.m.elements[14] - z) < 3.6)
      ) tree('bush', x, z, r.range(0.62, 0.8));
    }
  } // живая изгородь под окнами
  const walk0 = G.walkAt;
  G.walkAt = (x, z) => Math.max(walk0(x, z), G.trodAt(x, z)); // на протоптанном трава не растёт
  await breath(38);
  const forest = buildTrees(scene, T, trees, touch);
  buildGrass(scene, G, (x, z) => near(x, z) < 0.6);
  const lawn = makeLawn(scene, G, (x, z) => near(x, z) < 0.35, touch);
  G.walkAt = walk0;
  for (const b of later) buildCustom(scene, b, M, world, G);
  // город вокруг двора
  await breath(42);
  const city = buildCity({ scene, D, T, world, trees: forest, lite: touch });
  {
    const h = G.height, a = G.roadAt, w = G.walkAt;
    G.height = (x, z) => (city.inn(x, z) ? h(x, z) : 0);
    G.roadAt = (x, z) => (city.inn(x, z) ? a(x, z) : city.roadAt(x, z));
    G.walkAt = (x, z) => (city.inn(x, z) ? w(x, z) : city.walkAt(x, z));
    world.ground = G.height;
  }
  await breath(47);
  const shops = buildShops(scene, D, M, world, G);
  buildExtras(scene, D, M, world, G);
  const street = buildStreet(scene, D, M, world, G, (x, z) => near(x, z));
  for (const t of trees) {
    if (t.k !== 'bush') world.circle(t.x, t.z, t.r + 0.05);
    G.thaw(
      t.x,
      t.z,
      t.k === 'spruce' ? 2.8 : t.k === 'bush' || t.k === 'thuja' ? 1 : 1.5,
      t.k === 'spruce' ? 0.95 : 0.6,
    );
  }
  G.finish();
  return { city, forest, lawn, near, shops, trees };
}
