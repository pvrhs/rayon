// столкновения: стены отрезками, стволы и столбы кругами
export class World {
  constructor() {
    this.segs = [];
    this.circles = [];
    this.stairs = null;
    this.ground = () => 0;
    this.plats = [];
    this.surfs = [];
    this.grad = () => [0, 0];
  }
  seg(a, b, y0 = -5, y1 = 99, cam = true) {
    this.segs.push({ ax: a[0], az: a[1], bx: b[0], bz: b[1], y0, y1, cam });
  }
  ring(r, y0, y1) {
    r.forEach((p, i) => this.seg(p, r[(i + 1) % r.length], y0, y1));
  }
  circle(x, z, r) {
    this.circles.push([x, z, r]);
  }
  obb(x, z, hx, hz, a, y1 = 99) { // повёрнутый прямоугольник
    const c = Math.cos(a),
      s = Math.sin(a),
      P = [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]].map(([u, v]) => [x + u * c + v * s, z - u * s + v * c]);
    P.forEach((p, i) => this.seg(p, P[(i + 1) % 4], -5, y1, false));
  }
  resolve(p, r, wheels = false) {
    for (let k = 0; k < 3; k++) {
      let hit = false;
      for (const s of this.segs) {
        if (p.y < s.y0 || p.y > s.y1 || (wheels && s.car)) continue;
        // Координаты дверей и машин меняются. Отсекаем по текущим концам, до проекции.
        if (
          p.x + r < Math.min(s.ax, s.bx) || p.x - r > Math.max(s.ax, s.bx) ||
          p.z + r < Math.min(s.az, s.bz) || p.z - r > Math.max(s.az, s.bz)
        ) continue;
        const dx = s.bx - s.ax, dz = s.bz - s.az, L = dx * dx + dz * dz;
        if (!L) continue;
        let t = ((p.x - s.ax) * dx + (p.z - s.az) * dz) / L;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const ex = p.x - s.ax - dx * t, ez = p.z - s.az - dz * t, d = Math.hypot(ex, ez);
        if (d < r && d > 1e-6) {
          p.x += (ex / d) * (r - d);
          p.z += (ez / d) * (r - d);
          hit = true;
        }
      }
      for (const c of this.circles) {
        const ex = p.x - c[0], ez = p.z - c[1], R = r + c[2];
        if (wheels && (c.man || c.loose)) continue;
        if (Math.abs(ex) > R || Math.abs(ez) > R) continue;
        const d = Math.hypot(ex, ez);
        if (d < R && d > 1e-6) {
          p.x += (ex / d) * (R - d);
          p.z += (ez / d) * (R - d);
          hit = true;
        }
      }
      if (!hit) break;
    }
  }
  // доля пути камеры до первой стены
  ray(x0, z0, x1, z1, y) {
    let best = 1;
    const rx = x1 - x0,
      rz = z1 - z0,
      left = Math.min(x0, x1),
      right = Math.max(x0, x1),
      back = Math.min(z0, z1),
      front = Math.max(z0, z1);
    for (const s of this.segs) {
      if (!s.cam || y < s.y0 || y > s.y1) continue;
      if (
        left > Math.max(s.ax, s.bx) || right < Math.min(s.ax, s.bx) ||
        back > Math.max(s.az, s.bz) || front < Math.min(s.az, s.bz)
      ) continue;
      const sx = s.bx - s.ax, sz = s.bz - s.az, den = rx * sz - rz * sx;
      if (Math.abs(den) < 1e-9) continue;
      const t = ((s.ax - x0) * sz - (s.az - z0) * sx) / den, u = ((s.ax - x0) * rz - (s.az - z0) * rx) / den;
      if (t > 0 && t < best && u >= 0 && u <= 1) best = t;
    }
    return best;
  }
  surf(ring, y) {
    const X = ring.map((p) => p[0]), Z = ring.map((p) => p[1]);
    this.surfs.push({ ring, y, x0: Math.min(...X), x1: Math.max(...X), z0: Math.min(...Z), z1: Math.max(...Z) });
  }
  height(x, z, y) {
    if (this.stairs) {
      const h = this.stairs(x, z, y);
      if (h !== null) return h;
    }
    let h = this.ground(x, z);
    for (const p of this.plats) {
      const dx = x - p.x, dz = z - p.z, u = Math.abs(dx * p.c - dz * p.s), v = Math.abs(dx * p.s + dz * p.c);
      if (u < p.hx && v < p.hz) h = Math.max(h, p.y);
    }
    for (const s of this.surfs) {
      if (s.y > h && s.y <= y + 0.62 && x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1 && inside(x, z, s.ring)) h = s.y;
    }
    return h;
  }
}
export function distSeg(x, z, a, b) {
  const dx = b[0] - a[0],
    dz = b[1] - a[1],
    t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
}
export function inside(x, z, ring) {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i], [xj, zj] = ring[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}

// Быстрая проверка для неподвижных контуров карты, до точной проекции на отрезки.
export function bounds(points) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const [x, z] of points) {
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x);
    z0 = Math.min(z0, z);
    z1 = Math.max(z1, z);
  }
  return { x0, x1, z0, z1 };
}
export function nearby(b, x, z, padding = 0) {
  return x >= b.x0 - padding && x <= b.x1 + padding && z >= b.z0 - padding && z <= b.z1 + padding;
}
