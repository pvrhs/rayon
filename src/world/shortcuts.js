import { bounds, inside, nearby } from './collision.js';

// Тропинки, которых нет на карте, но которые протаптывают ноги: вокруг торцов домов,
// от конца каждой оборванной дорожки до ближайшей другой, напрямик к ларькам и лавкам.
const ROOM = 270; // дальше земля уже городская
const REACH = 42;

const nearest = (line, x, z) => {
  let best = [1e9, 0, 0];
  for (let i = 1; i < line.length; i++) {
    const [ax, az] = line[i - 1], dx = line[i][0] - ax, dz = line[i][1] - az;
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    const px = ax + dx * t, pz = az + dz * t, d = Math.hypot(x - px, z - pz);
    if (d < best[0]) best = [d, px, pz];
  }
  return best;
};

export function findShortcuts(D, places = []) {
  const near = (p) => Math.abs(p[0]) < ROOM && Math.abs(p[1]) < ROOM;
  const houses = D.buildings.filter((b) => b.p.some(near)).map((b) => ({ ...b, box: bounds(b.p) }));
  const probes = [[0, 0], [1.1, 0], [-1.1, 0], [0, 1.1], [0, -1.1]];
  const cross = (a, b, c, d) => {
    const side = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
    return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
  };
  const blocked = (a, b) => {
    for (const f of D.fences) for (let i = 1; i < f.p.length; i++) if (cross(a, b, f.p[i - 1], f.p[i])) return true;
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.8);
    for (let i = 0; i <= n; i++) {
      const x = a[0] + ((b[0] - a[0]) * i) / n, z = a[1] + ((b[1] - a[1]) * i) / n;
      for (const h of houses) {
        if (!nearby(h.box, x, z, 1.1)) continue;
        for (const [dx, dz] of probes) {
          if (inside(x + dx, z + dz, h.p)) return true;
        }
      }
    }
    return false;
  };
  const lines = D.roads.map((r) => r.p), made = [];
  const extents = new Map(lines.map((p) => [p, bounds(p)]));
  const add = (p) => {
    // чуть изгибаем: по линейке никто не ходит
    const o = [p[0]];
    for (let i = 1; i < p.length; i++) {
      const [ax, az] = p[i - 1], [bx, bz] = p[i], l = Math.hypot(bx - ax, bz - az);
      if (l > 9) {
        const k = Math.sin(ax * 3.1 + bz * 1.7) * Math.min(1.1, l * 0.05), nx = -(bz - az) / l, nz = (bx - ax) / l;
        const q = [(ax + bx) / 2 + nx * k, (az + bz) / 2 + nz * k];
        if (!blocked(p[i - 1], q) && !blocked(q, p[i])) o.push(q);
      }
      o.push(p[i]);
    }
    const line = o.map((q) => q.map((v) => Math.round(v * 10) / 10));
    lines.push(line);
    extents.set(line, bounds(line));
    made.push({ k: 'path', p: line, trodden: true });
  };
  // от точки до ближайших дорожек, до двух штук в разные стороны
  const reach = (p, count, own = null) => {
    const list = lines.filter((l) => l !== own && nearby(extents.get(l), p[0], p[1], REACH)).map((l) =>
      nearest(l, ...p)
    ).sort((a, b) => a[0] - b[0]);
    if (!list.length || (count === 1 && list[0][0] < 2.5)) return;
    const taken = [];
    for (const [d, x, z] of list) {
      if (d > REACH || taken.length >= count) break;
      if (d < 2.5) {
        taken.push([x, z]);
        continue;
      }
      const u = [(x - p[0]) / d, (z - p[1]) / d];
      if (
        taken.some((t) => {
          const l = Math.hypot(t[0] - p[0], t[1] - p[1]) || 1;
          return Math.hypot(t[0] - x, t[1] - z) < 14 || ((t[0] - p[0]) * u[0] + (t[1] - p[1]) * u[1]) / l > 0.3;
        }) || blocked(p, [x, z])
      ) continue;
      taken.push([x, z]);
      add([p, [x, z]]);
    }
  };

  // торцы жилых домов: вдоль стены и дальше к дорожкам с обеих сторон
  for (const h of houses) {
    if (h.levels < 5) continue;
    const n = h.p.length - (String(h.p[0]) === String(h.p.at(-1)) ? 1 : 0);
    for (let i = 0; i < n; i++) {
      const a = h.p[i], b = h.p[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (l < 9 || l > 19 || !near(a) || !near(b)) continue;
      const ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l, mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
      const s = inside(mx - uz * 1.5, mz + ux * 1.5, h.p) ? 1 : -1, out = 3.4;
      const at = (t) => [a[0] + ux * t + uz * s * out, a[1] + uz * t - ux * s * out];
      const A = at(-2), B = at(l + 2);
      if (blocked(A, B) || lines.some((q) => nearest(q, (A[0] + B[0]) / 2, (A[1] + B[1]) / 2)[0] < 5)) continue;
      add([A, B]);
      const own = lines.at(-1);
      reach(A, 1, own);
      reach(B, 1, own);
    }
  }
  for (const p of places) if (near(p)) reach(p, 2);
  // оборванные дорожки
  for (const r of D.roads) {
    if (r.k !== 'footway' && r.k !== 'path' && r.k !== 'service') continue;
    for (const p of [r.p[0], r.p.at(-1)]) if (near(p)) reach(p, 1, r.p);
  }
  return made;
}
