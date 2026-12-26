import * as THREE from 'three';
import { EXTRA } from '../core/config.js';
import { buildMarket } from '../world/market.js';
export function planPopulation({ scene, D, city, G, world, touch, shops, autos, mainAt, hp, walks, benches }) {
  const routes = [
    ...walks.filter((w) => w.p.length > 6).map((w) => w.p),
    ...D.roads.filter((q) => q.k === 'footway' && q.p.every((v) => Math.hypot(...v) < 175)).map((q) => q.p),
  ];
  const seat =
    benches.filter((b) => !b.blue).map((b) => ({ ...b, d: Math.hypot(b.x - mainAt.o.x, b.z - mainAt.o.z) })).sort((
      a,
      b,
    ) => a.d - b.d)[0];
  // кто где стоит: гопники на кортах, нарики за гаражами, алкаши у магазина, садик на площадке
  const market = buildMarket(scene, world, G, touch);
  const WALK = touch
      ? [0, 29, 2, 22, 9, 31, 10, 45, 39, 40]
      : [0, 29, 2, 9, 22, 10, 8, 31, 11, 32, 12, 30, 13, 23, 45, 48, 38, 39, 40, 41, 42, 43, 44],
    KIDS = (touch ? [34, 35] : [34, 35, 36, 37]).map((k) => ({ x: 49, z: -36, r: 5, k }));
  { // школьники во дворе ближайшей школы
    const mid = (b) => [0, 1].map((i) => b.p.reduce((a, q) => a + q[i], 0) / b.p.length);
    const school = city.B.filter((b) => b.st === 2 && b.lv > 2).map(mid)
      .sort((a, b) => Math.hypot(...a) - Math.hypot(...b))[0];
    if (school) {
      const spot = { x: school[0], y: 0, z: school[1] + 30 };
      world.resolve(spot, 2);
      for (const k of touch ? [46, 47] : [45, 46, 47, 48, 49, 50]) KIDS.push({ x: spot.x, z: spot.z, r: 9, k });
    }
  }
  const crewAt = (L) => {
    const put = (x, z, k, to, pose) => {
      const q = { x, y: G.height(x, z), z };
      world.resolve(q, 0.5);
      L.push({ x: q.x, z: q.z, a: Math.atan2(to[0] - q.x, to[1] - q.z), k, pose });
    };
    const q = shops.portals[0], trio = [[6, -62], [7.5, -60.6], [5.6, -59.9]], C = [6.4, -60.8];
    trio.slice(0, touch ? 2 : 3).forEach(([x, z], i) => put(x, z, 26 + i, C, 'squat'));
    put(24, -88, 24, [25, -87]);
    if (!touch) put(25.4, -87, 25, [24, -88]);
    if (q) {
      const c = Math.cos(q.yaw), n = Math.sin(q.yaw), X = q.a[0] - c * 4, Z = q.a[2] + n * 4;
      put(X, Z, touch ? 23 : 5 + 17, [X + 1, Z]);
      if (!touch) L.at(-1).k = 23;
    }
    put(45.5, -32, 33, [49, -36]);
  };
  const standAt = () => {
    const L = [],
      pair = (x, z, dx, dz, a, b, job) => {
        const l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l;
        L.push({ x: x - ux * 0.5, z: z - uz * 0.5, a: Math.atan2(ux, uz) + 0.18, k: a, talk: 1 }, {
          x: x + ux * 0.5,
          z: z + uz * 0.5,
          a: Math.atan2(-ux, -uz) + 0.1,
          k: b,
          talk: 1,
        });
      };
    for (const [u, n] of [[-6.5, 6.4], [6.8, 6.6], [-8.5, 6.8], [8.8, 7], [-3, 7.2], [3.4, 7.4], [-11, 6.6]]) {
      const [x, z] = hp(u, n), q1 = { x, y: G.height(x, z), z };
      world.resolve(q1, 1.1);
      if (Math.hypot(q1.x - x, q1.z - z) > 0.02 || (seat && Math.hypot(seat.x - x, seat.z - z) < 2.6)) continue;
      pair(x, z, mainAt.u.x, mainAt.u.z, 6, 4);
      break;
    }
    const q = shops.portals[0];
    if (q) {
      const c = Math.cos(q.yaw), n = Math.sin(q.yaw);
      pair(q.a[0] + c * 2.7, q.a[2] - n * 2.7, c, -n, 7, 3);
    }
    market.spots.slice(0, touch ? 2 : 5).forEach((q, i) => {
      L.push({ x: q.x, z: q.z, a: q.a, k: [1, 5, 8, 7, 2][i], talk: 1 });
    });
    for (const [i, k] of [[0, 5], [1, 9], [4, 7], [7, 3], [9, 1], [12, 7], [13, 8]]) {
      const c = shops.clerks[i];
      if (c) L.push({ shop: c.shop, x: c.x, y: c.y, z: c.z, a: c.a, k: k === 9 ? 10 : k, talk: 1 });
    }
    crewAt(L);
    {
      const o = autos.cars.find((q) => q.tag === 'uaz'),
        v = new THREE.Vector3(),
        at = (u, w) => autos.W(o, u, 0, w, v).clone(),
        A = at(0.5, -1.75),
        B = at(-0.6, -1.75),
        d = Math.atan2(B.x - A.x, B.z - A.z);
      L.push({ x: A.x, z: A.z, a: d - 0.3, k: 14, talk: 1 }, { x: B.x, z: B.z, a: d + Math.PI + 0.3, k: 15, talk: 1 }); // двое у машины
      for (const [x, z, a, k] of EXTRA.tih) {
        const q1 = { x, y: G.height(x, z), z };
        world.resolve(q1, 0.45);
        L.push({ x: q1.x, z: q1.z, a, k });
      }
      // ещё наряд у магазина и ОМОН, который появляется по розыску
      const s = shops.portals[0];
      if (s && !touch) {
        const c = Math.cos(s.yaw), n = Math.sin(s.yaw);
        for (const [e, k] of [[-3.4, 14], [-4.6, 15]]) {
          const q1 = { x: s.a[0] + c * e, y: 0, z: s.a[2] - n * e };
          world.resolve(q1, 0.45);
          L.push({ x: q1.x, z: q1.z, a: s.yaw + (k === 14 ? 0.5 : -0.4), k, talk: 1 });
        }
      }
      for (let i = 0; i < (touch ? 3 : 6); i++) L.push({ x: A.x, z: A.z, a: 0, k: 18 + (i % 2) });
      for (const k of [20, 21]) L.push({ x: A.x, z: A.z, a: 0, k });
    }
    return L;
  };
  return { routes, seat, WALK, KIDS, standAt };
}
