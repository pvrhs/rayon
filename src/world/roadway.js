// Есть ли в точке дорога или стоянка. Считаем по самим линиям карты, а не по картинке: картинка на слабых телефонах
// крупнее, и от этого магазины вставали бы на разных устройствах в разные места.
import { ringBox, ringTest } from './catalog.js';

const S = 40;

export function makeRoadway(roads, lots) {
  // в клетке: line отрезки подряд по пять чисел [начало x, z, сдвиг до конца x, z, полширины в квадрате], lot стоянки
  const grid = new Map(),
    put = (x0, z0, x1, z1, f) => {
      for (let i = Math.floor(x0 / S); i <= Math.floor(x1 / S); i++) {
        for (let j = Math.floor(z0 / S); j <= Math.floor(z1 / S); j++) {
          const k = i * 8192 + j;
          let c = grid.get(k);
          if (!c) grid.set(k, c = { line: [], lot: [] });
          f(c);
        }
      }
    };
  for (const q of roads) {
    const w = q.w / 2;
    for (let i = 1; i < q.p.length; i++) {
      const [ax, az] = q.p[i - 1], [bx, bz] = q.p[i];
      put(
        Math.min(ax, bx) - w,
        Math.min(az, bz) - w,
        Math.max(ax, bx) + w,
        Math.max(az, bz) + w,
        (c) => c.line.push(ax, az, bx - ax, bz - az, w * w),
      );
    }
  }
  for (const p of lots) {
    const [x0, z0, x1, z1] = ringBox(p), has = ringTest(p);
    put(x0, z0, x1, z1, (c) => c.lot.push(has));
  }
  return (x, z) => {
    const c = grid.get(Math.floor(x / S) * 8192 + Math.floor(z / S));
    if (!c) return false;
    const L = c.line;
    for (let i = 0; i < L.length; i += 5) {
      const px = x - L[i], pz = z - L[i + 1], dx = L[i + 2], dz = L[i + 3];
      const t = (px * dx + pz * dz) / (dx * dx + dz * dz || 1), k = t < 0 ? 0 : t > 1 ? 1 : t;
      const u = px - dx * k, v = pz - dz * k;
      if (u * u + v * v < L[i + 4]) return true;
    }
    for (const has of c.lot) if (has(x, z)) return true;
    return false;
  };
}
