import * as THREE from 'three';
import { box, merge } from '../core/utils.js';
import { streetLines } from '../vehicles/traffic.js';
import { S } from '../core/seasons.js';
import { TOWN } from './area.js';
import { catalog } from './catalog.js';

// Низкая оградка на газоне посередине проспекта. Секции ломаются, как оградки во дворе: их знает smashable.js.
const LONG = 3, CHUNK = 36, BAR = '#8e9391';

export function buildMedianFence({ scene, world, city, smash, from, to, lite }) {
  const list = [], P = !TOWN && streetLines(city)[1]?.P, ways = [];
  if (!P) return { list, update() {} }; // в другом городе такой улицы нет
  for (const r of city.roads) {
    if (r.c > 2) continue;
    for (let i = 1; i < r.p.length; i++) {
      const [ax, az] = r.p[i - 1], [bx, bz] = r.p[i], l = Math.hypot(bx - ax, bz - az);
      if (l < 0.05 || Math.max(ax, bx) < from - 60 || Math.min(ax, bx) > to + 60) continue;
      ways.push({ ax, az, ux: (bx - ax) / l, uz: (bz - az) / l, l, w: r.w / 2 });
    }
  }
  const wide = 1.5 * (25 + Math.max(0, ...P.map((q) => q[3] || 0))), // дальше middle ни на что не смотрит
    wayAt = catalog(ways, ({ ax, az, ux, uz, l }) => [
      Math.min(ax, ax + ux * l) - wide,
      Math.min(az, az + uz * l) - wide,
      Math.max(ax, ax + ux * l) + wide,
      Math.max(az, az + uz * l) + wide,
    ]);
  // середина газона между двумя проезжими частями; null, если газона нет или рядом съезд
  const middle = (x, z, ux, uz, half) => {
    let lo = -1e9, hi = 1e9;
    const cross = [];
    for (const q of wayAt(x, z)) {
      const dx = x - q.ax, dz = z - q.az, t = dx * q.ux + dz * q.uz, R = half + 25;
      if (t < -R || t > q.l + R || Math.abs(dx * q.uz - dz * q.ux) > R) continue;
      const along = Math.abs(q.ux * ux + q.uz * uz) > 0.96;
      if (!along) {
        cross.push(q);
        continue;
      }
      if (t < -2 || t > q.l + 2) continue;
      const k = Math.max(0, Math.min(q.l, t)), o = (q.ax + q.ux * k - x) * -uz + (q.az + q.uz * k - z) * ux;
      if (o < 0) lo = Math.max(lo, o + q.w);
      else hi = Math.min(hi, o - q.w);
    }
    if (lo < -30 || hi > 30 || hi - lo < 1.3) return null;
    const o = (lo + hi) / 2, X = x - uz * o, Z = z + ux * o;
    for (const q of cross) {
      const k = Math.max(0, Math.min(q.l, (X - q.ax) * q.ux + (Z - q.az) * q.uz));
      if (Math.hypot(q.ax + q.ux * k - X, q.az + q.uz * k - Z) < q.w + 3) return null;
    }
    return [X, Z];
  };
  let left = 0;
  for (let i = 1; i < P.length; i++) {
    const a = P[i - 1], b = P[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l < 0.05) continue;
    const ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l;
    let s = left;
    for (; s < l; s += LONG) {
      const x0 = a[0] + ux * s, z0 = a[1] + uz * s;
      if (x0 < from || x0 > to || !a[3]) continue;
      const m = middle(x0, z0, ux, uz, a[3]);
      if (!m) continue;
      const [x, z] = m;
      // у перекрёстков, разворотов и переходов проход свободен
      if (city.zebras.some((q) => Math.hypot(q.x - x, q.z - z) < 14 + (a[3] || 0))) continue;
      list.push({ x, z, a: -Math.atan2(uz, ux), ux, uz });
    }
    left = s - l;
  }
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.3 });
  const bars = lite ? [0] : [-1, -0.5, 0, 0.5, 1];
  const parts = [
    box(0.07, 0.95, 0.07, -LONG / 2, 0.47, 0, BAR),
    box(LONG, 0.05, 0.04, 0, 0.88, 0, BAR),
    box(LONG, 0.04, 0.03, 0, 0.22, 0, BAR),
    ...bars.map((x) => box(0.025, 0.64, 0.025, x, 0.55, 0, BAR)),
  ];
  const one = merge(parts), n = one.attributes.position.count, cuts = [0];
  for (const g of parts) cuts.push(cuts.at(-1) + g.attributes.position.count);
  const meshes = [];
  for (let i = 0; i < list.length; i += CHUNK) {
    const L = list.slice(i, i + CHUNK), geo = merge(L.map((q) => one.clone().rotateY(q.a).translate(q.x, 0, q.z)));
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, mat), { center, radius } = geo.boundingSphere;
    mesh.matrixAutoUpdate = false;
    geo.boundingSphere.radius += 25; // высоту земли добавляет видеокарта
    scene.add(mesh);
    meshes.push({ mesh, x: center.x, z: center.z, r: radius + (lite ? 90 : 170) });
    L.forEach((q, k) => {
      const h = LONG / 2, s0 = world.segs.length;
      world.seg([q.x - q.ux * h, q.z - q.uz * h], [q.x + q.ux * h, q.z + q.uz * h], -5, 0.95, false);
      smash.push({
        kind: 'rail',
        x: q.x,
        z: q.z,
        y: 0,
        a: q.a,
        top: 0.95,
        hp: 6,
        segs: world.segs.slice(s0),
        mesh,
        cuts: cuts.map((c) => c + n * k),
      });
    });
  }
  S.on((q) => mat.color.set(q.win > 0.5 ? '#e6eaec' : '#ffffff'));
  return {
    count: list.length,
    list,
    update(p) {
      for (const m of meshes) m.mesh.visible = Math.hypot(m.x - p.x, m.z - p.z) < m.r;
    },
  };
}
