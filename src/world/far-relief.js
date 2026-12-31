import * as THREE from 'three';
import { AREA, TOWN } from './area.js';
import { leaf } from '../core/remote.js';
import { catalog, ringTest } from './catalog.js';
import { distSeg, inside } from './collision.js';

// Земля за пределами двора. Высоты настоящие: спутниковая карта Copernicus, из которой убраны дома и лес
// (сетка 20 м в data/relief.json, раздел far). Здесь к ним добавляем берега, насыпи дорог и площадки под домами.
// w: карта шире, чем высока. На видеокарте она лежит двумя плитками 1024 на 1024, вторая начинается со столбца 1020
export const FAR = { n: 1024, w: 2044, split: 1020, cell: 4, x0: -2450, z0: -1200, level: -22 };
if (TOWN) { // другой город: та же сетка, растянутая на него
  FAR.x0 = AREA.x0 - 520;
  FAR.z0 = AREA.z0 - 520;
  FAR.cell = Math.ceil(Math.max((AREA.x1 - FAR.x0 + 520) / 2040, (AREA.z1 - FAR.z0 + 520) / 1020) * 4) / 4;
}
const ss = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
// Расстояние до стен контура. Math.hypot здесь не зовём: он в 25 раз медленнее корня, а точек миллионы. Последний бит
// не важен: высоты всё равно округляются до половинной точности
const toRing = (x, z, p) => {
  let best = 1e18;
  for (let i = 0, n = p.length; i < n; i++) {
    const a = p[i], b = p[i + 1 < n ? i + 1 : 0], dx = b[0] - a[0], dz = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
    const u = x - a[0] - dx * t, v = z - a[1] - dz * t, d = u * u + v * v;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
};
export const unpack = (q, s = 0) => {
  const o = [];
  let x = 0, y = 0;
  for (let i = s; i < q.length; i += 2) o.push([(x += q[i]) / 10, (y += q[i + 1]) / 10]);
  return o;
};

// земля со спутника: сетка разностей -> метры, между узлами гладкий сплайн
function satellite(q) {
  const { w, h } = q, bin = atob(q.d), A = new Float32Array(w * h);
  for (let i = 0, s = 0; i < w; i++) A[i] = s += q.r[i];
  for (let j = 1; j < h; j++) {
    let s = 0;
    for (let i = 0; i < w; i++) {
      s += i ? (bin.charCodeAt((j - 1) * (w - 1) + i - 1) << 24) >> 24 : q.c[j - 1];
      A[j * w + i] = A[(j - 1) * w + i] + s;
    }
  }
  for (let k = 0; k < A.length; k++) A[k] /= 20;
  const knots = (n, o, step, m) =>
    // для каждой строки или столбца карты: четыре узла и их веса
    Array.from({ length: n }, (_, i) => {
      const x = Math.max(0, Math.min(m - 1, (o + i * step) / q.cell)), k = Math.floor(x), t = x - k;
      const e = (v) => Math.min(m - 1, Math.max(0, v));
      return [
        e(k - 1),
        e(k),
        e(k + 1),
        e(k + 2),
        (1 - t) ** 3 / 6,
        (3 * t ** 3 - 6 * t * t + 4) / 6,
        (-3 * t ** 3 + 3 * t * t + 3 * t + 1) / 6,
        t ** 3 / 6,
      ];
    });
  return (nx, nz, ax, az, step) => {
    const X = knots(nx, ax - q.x0, step, w), Z = knots(nz, az - q.z0, step, h);
    const T = new Float32Array(nx * h), O = new Float32Array(nx * nz);
    for (let j = 0; j < h; j++) {
      const o = j * w;
      for (let i = 0; i < nx; i++) {
        const k = X[i];
        T[j * nx + i] = A[o + k[0]] * k[4] + A[o + k[1]] * k[5] + A[o + k[2]] * k[6] + A[o + k[3]] * k[7];
      }
    }
    for (let j = 0; j < nz; j++) {
      const k = Z[j], a = k[0] * nx, b = k[1] * nx, c = k[2] * nx, d = k[3] * nx;
      for (let i = 0; i < nx; i++) {
        O[j * nx + i] = T[a + i] * k[4] + T[b + i] * k[5] + T[c + i] * k[6] + T[d + i] * k[7];
      }
    }
    return O;
  };
}

// высота двора в точке: сетка M на M точек, квадрат от -HALF до HALF
export const yardMap = (F, M, HALF) => {
  const S = M / (HALF * 2);
  return (x, z) => {
    const u = Math.min(M - 1.001, Math.max(0, (x + HALF) * S - 0.5)),
      v = Math.min(M - 1.001, Math.max(0, (z + HALF) * S - 0.5)),
      i = u | 0,
      j = v | 0,
      a = u - i,
      b = v - j,
      k = j * M + i;
    return (F[k] * (1 - a) + F[k + 1] * a) * (1 - b) + (F[k + M] * (1 - a) + F[k + M + 1] * a) * b;
  };
};
// вся вода карты: у каждого озера свой уровень, у канала он меняется по длине
function waters(C, sat, yard, HALF) {
  const water = [
    ...C.a.water.map((q, i) => ({ p: unpack(q), area: true, y: sat.water[i] })),
    ...(C.a.canal || []).map((q, i) => ({ p: unpack(q), ys: sat.canal[i], y: Math.max(...sat.canal[i]) })),
  ];
  for (const w of water) {
    const X = w.p.map((p) => p[0]), Z = w.p.map((p) => p[1]);
    Object.assign(w, { x0: Math.min(...X), x1: Math.max(...X), z0: Math.min(...Z), z1: Math.max(...Z) });
    if (!w.area || w.x1 - w.x0 >= 60) continue;
    w.pond = true; // прудик сам по себе, со своим уровнем
    w.x = (w.x0 + w.x1) / 2, w.z = (w.z0 + w.z1) / 2;
    if (Math.max(Math.abs(w.x), Math.abs(w.z)) < HALF) w.y = yard(w.x, w.z) - 0.7;
  }
  return water;
}

// Высоты всей земли за двором. Считает фоновый поток: это сотни миллисекунд, а странице пока есть чем заняться.
// F0: карта двора M на M, к ней подводим край. Возвращает карту F и её же для видеокарты в половинной точности
export const farHeights = leaf('дальний рельеф', (C, sat, F0, M, HALF) => {
  const { n: N, w: W, cell, x0, z0 } = FAR, n = N / 2, w2 = W / 2, c = cell * 2, yard = yardMap(F0, M, HALF);
  const water = waters(C, sat, yard, HALF);
  // ── расстояние до воды на сетке 8 м ──
  const dist = new Float32Array(w2 * n).fill(1e4), lev = new Float32Array(w2 * n), ponds = [];
  const seed = (x, z, r, y) => {
    const i0 = Math.round((x - x0) / c), j0 = Math.round((z - z0) / c);
    for (let j = j0 - 2; j <= j0 + 2; j++) {
      for (let i = i0 - 2; i <= i0 + 2; i++) {
        if (i < 0 || j < 0 || i >= w2 || j >= n) continue;
        const d = Math.max(0, Math.hypot(x0 + i * c - x, z0 + j * c - z) - r), k = j * w2 + i;
        if (d < dist[k]) dist[k] = d, lev[k] = y;
      }
    }
  };
  for (const w of water) {
    if (w.pond) {
      ponds.push(w);
      continue;
    }
    const L = w.area ? [...w.p, w.p[0]] : w.p;
    for (let i = 1; i < L.length; i++) {
      const [ax, az] = L[i - 1], [bx, bz] = L[i], m = Math.ceil(Math.hypot(bx - ax, bz - az) / 5) || 1;
      for (let k = 0; k <= m; k++) {
        const y = w.area ? w.y : w.ys[i - 1] + ((w.ys[i] - w.ys[i - 1]) * k) / m;
        seed(ax + ((bx - ax) * k) / m, az + ((bz - az) * k) / m, w.area ? 0 : 3.5, y);
      }
    }
    if (!w.area) continue;
    for (let j = Math.max(0, Math.ceil((w.z0 - z0) / c)); j < n && z0 + j * c < w.z1; j++) {
      for (let i = Math.max(0, Math.ceil((w.x0 - x0) / c)); i < w2 && x0 + i * c < w.x1; i++) {
        const k = j * w2 + i;
        if (dist[k] > 0 && inside(x0 + i * c, z0 + j * c, w.p)) dist[k] = 0, lev[k] = w.y;
      }
    }
  }
  const D1 = c, D2 = c * Math.SQRT2;
  const pull = (k, o, d) => { // ближайшая вода и её уровень
    if (dist[o] + d < dist[k]) dist[k] = dist[o] + d, lev[k] = lev[o];
  };
  for (let j = 1; j < n; j++) {
    for (let i = 1; i < w2 - 1; i++) {
      const k = j * w2 + i;
      pull(k, k - 1, D1), pull(k, k - w2, D1), pull(k, k - w2 - 1, D2), pull(k, k - w2 + 1, D2);
    }
  }
  for (let j = n - 2; j >= 0; j--) {
    for (let i = w2 - 2; i > 0; i--) {
      const k = j * w2 + i;
      pull(k, k + 1, D1), pull(k, k + w2, D1), pull(k, k + w2 + 1, D2), pull(k, k + w2 - 1, D2);
    }
  }
  // ── земля без воды и с водой ──
  const land = satellite(sat)(w2, n, x0, z0, c), wet = new Float32Array(w2 * n);
  for (let j = 0; j < n; j++) {
    const z = z0 + j * c;
    for (let i = 0; i < w2; i++) {
      const x = x0 + i * c, k = j * w2 + i, d = dist[k], low = lev[k];
      let h = land[k];
      const m = Math.max(Math.abs(x), Math.abs(z)) - HALF + 4;
      if (m < 170) {
        const cl = (v) => Math.min(HALF - 4, Math.max(4 - HALF, v));
        h = m <= 0 ? yard(x, z) : yard(cl(x), cl(z)) + (h - yard(cl(x), cl(z))) * ss(0, 60, m);
      }
      land[k] = h;
      // у самой воды земля сходит к её уровню, дальше остаётся как есть
      wet[k] = d < 40 ? low + (Math.max(h, low + 0.8) - low) * ss(3, 24, d) : h;
    }
  }
  const F = new Float32Array(W * N),
    up = (A, x, z) => {
      const u = Math.min(w2 - 1.001, Math.max(0, x)), v = Math.min(n - 1.001, Math.max(0, z)), i = u | 0, j = v | 0;
      const a = u - i, b = v - j, k = j * w2 + i;
      return (A[k] * (1 - a) + A[k + 1] * a) * (1 - b) + (A[k + w2] * (1 - a) + A[k + w2 + 1] * a) * b;
    };
  for (let j = 0; j < N; j++) for (let i = 0; i < W; i++) F[j * W + i] = up(wet, i / 2, j / 2);
  const each = (ax, bx, az, bz, f) => {
    const i1 = Math.min(W - 1, Math.floor((bx - x0) / cell)), j1 = Math.min(N - 1, Math.floor((bz - z0) / cell));
    for (let j = Math.max(0, Math.ceil((az - z0) / cell)); j <= j1; j++) {
      for (let i = Math.max(0, Math.ceil((ax - x0) / cell)); i <= i1; i++) f(j * W + i, x0 + i * cell, z0 + j * cell);
    }
  };
  for (const q of ponds) {
    each(q.x0 - 9, q.x1 + 9, q.z0 - 9, q.z1 + 9, (k, x, z) => {
      let d = 0;
      if (!inside(x, z, q.p)) d = Math.min(...q.p.map((p, i) => distSeg(x, z, p, q.p[(i + 1) % q.p.length])));
      F[k] += (q.y - F[k]) * (1 - ss(2, 9, d));
    });
  }
  // ── дороги врезаны в склон ── полотно поперёк ровное и вдоль без волн, по бокам откосы. У воды работают насыпи ниже
  const lane = new Uint8Array(W * N); // клетки под полотном дорог
  const carve = (from, hold) => {
    const N1 = new Float32Array(W * N),
      N2 = new Float32Array(W * N),
      top = new Float32Array(W * N),
      STEP = 8,
      EDGE = HALF - 12;
    for (const r of C.r) {
      if (r[0] > 2) continue;
      const p = unpack(r, 3), hw = r[1] / 20 + 2, fade = r[0] < 2 ? 9 : 6, P = [p[0]];
      for (let i = 1; i < p.length; i++) {
        const [a, b] = [p[i - 1], p[i]], m = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / STEP) || 1;
        for (let s = 1; s <= m; s++) P.push([a[0] + ((b[0] - a[0]) * s) / m, a[1] + ((b[1] - a[1]) * s) / m]);
      }
      const raw = P.map(([x, z]) => from(x, z)), last = P.length - 1;
      const H = raw.map((_, i) => { // к концам сглаживаем слабее: там перекрёсток, высота общая
        const m = Math.min(5, i, last - i);
        let s = 0, q = 0;
        for (let k = -m; k <= m; k++) s += raw[i + k] * (m + 1 - Math.abs(k)), q += m + 1 - Math.abs(k);
        return s / q;
      });
      for (let i = 1; i <= last; i++) {
        const A = P[i - 1], B = P[i], R = hw + fade, dx = B[0] - A[0], dz = B[1] - A[1], l = dx * dx + dz * dz || 1;
        if (Math.max(Math.abs(A[0]), Math.abs(A[1])) < EDGE) continue;
        const dry = ss(60, 110, up(dist, (A[0] - x0) / c, (A[1] - z0) / c));
        if (dry <= 0 && !hold) continue;
        // Самое горячее место рельефа, миллионы клеток: цикл прямо здесь, без вызова функции на каждую, как в each
        const ax = A[0], az = A[1], h0 = H[i - 1], h1 = H[i], lost = hw - (dry > 0 ? 0 : 1), RR = R * R;
        const i0 = Math.max(0, Math.ceil((Math.min(ax, B[0]) - R - x0) / cell)),
          i1 = Math.min(W - 1, Math.floor((Math.max(ax, B[0]) + R - x0) / cell)),
          j1 = Math.min(N - 1, Math.floor((Math.max(az, B[1]) + R - z0) / cell));
        for (let j = Math.max(0, Math.ceil((Math.min(az, B[1]) - R - z0) / cell)); j <= j1; j++) {
          const z = z0 + j * cell;
          for (let e = i0; e <= i1; e++) {
            const x = x0 + e * cell, s = ((x - ax) * dx + (z - az) * dz) / l, t = s < 0 ? 0 : s > 1 ? 1 : s;
            const u = x - ax - dx * t, v = z - az - dz * t, dd = u * u + v * v;
            if (dd >= RR) continue;
            const d = Math.sqrt(dd), k = j * W + e;
            if (hold && d < lost) lane[k] = 1;
            if (dry <= 0) continue;
            const w = (1 - ss(hw, R, d)) * dry * (hold ? ss(1.5, 5.5, hold[k]) : 1), q = w * w * w;
            N1[k] += q * (h0 + (h1 - h0) * t);
            N2[k] += q;
            if (w > top[k]) top[k] = w;
          }
        }
      }
    }
    for (let k = 0; k < N2.length; k++) if (N2[k] > 1e-9) F[k] += (N1[k] / N2[k] - F[k]) * top[k];
  };
  carve((x, z) => up(wet, (x - x0) / c, (z - z0) / c));
  // ── насыпи: улица через воду не ныряет ──
  const lift = new Map();
  for (const r of C.r) {
    const foot = r[0] > 2, p = unpack(r, 3), hw = r[1] / 20 + 2.5, fade = foot ? 5 : r[0] < 2 ? 20 : 15;
    for (let i = 1; i < p.length; i++) {
      const [a, b] = [p[i - 1], p[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), m = Math.ceil(l / 24) || 1;
      for (let s = 0; s < m; s++) {
        const A = [0, 1].map((q) => a[q] + ((b[q] - a[q]) * s) / m),
          B = [0, 1].map((q) => a[q] + ((b[q] - a[q]) * (s + 1)) / m);
        if (up(dist, (A[0] - x0) / c, (A[1] - z0) / c) > (foot ? 14 : 70)) continue;
        const R = hw + fade;
        each(
          Math.min(A[0], B[0]) - R,
          Math.max(A[0], B[0]) + R,
          Math.min(A[1], B[1]) - R,
          Math.max(A[1], B[1]) + R,
          (k, x, z) => {
            const d = distSeg(x, z, A, B);
            if (d >= R) return;
            const w = 1 - ss(hw, R, d), u = (k % W) / 2, v = (k / W | 0) / 2;
            const h = up(land, u, v), low = lev[Math.min(n - 1, Math.round(v)) * w2 + Math.min(w2 - 1, Math.round(u))];
            // тропинка идёт по низкой дамбе
            lift.set(
              k,
              Math.max(lift.get(k) ?? -99, F[k] + (Math.min(Math.max(h, low + 1.5), foot ? low + 1.5 : 99) - F[k]) * w),
            );
          },
        );
      }
    }
  }
  for (const [k, h] of lift) F[k] = Math.max(F[k], h);
  // ── под домом ровно ── длинный дом на склоне идёт вместе с ним, иначе у торцов вырастали бы обрывы
  const wall = new Float32Array(W * N).fill(99); // сколько метров до ближайшего дома
  for (const q of C.b) {
    const p = unpack(q, 2), X = p.map((v) => v[0]), Z = p.map((v) => v[1]);
    const ax = Math.min(...X), bx = Math.max(...X), az = Math.min(...Z), bz = Math.max(...Z);
    if (Math.max(Math.abs(ax + bx), Math.abs(az + bz)) / 2 < 298) continue;
    // плоскость наименьших квадратов по земле под домом
    let m = 0, sx = 0, sz = 0, sh = 0, xx = 0, zz = 0, xz = 0, xh = 0, zh = 0;
    const L = [], cx = (ax + bx) / 2, cz = (az + bz) / 2;
    each(ax - 14, bx + 14, az - 14, bz + 14, (k, x, z) => {
      let d = 0;
      if (!inside(x, z, p)) d = Math.min(99, toRing(x, z, p));
      const u = x - cx, v = z - cz, h = F[k];
      if (d < 5) m++, sx += u, sz += v, sh += h, xx += u * u, zz += v * v, xz += u * v, xh += u * h, zh += v * h;
      if (d < 14) L.push(k, d, u, v);
      if (d < wall[k]) wall[k] = d;
    });
    if (!m) continue;
    const mx = sx / m, mz = sz / m, mh = sh / m;
    const A = xx / m - mx * mx + 9, B = xz / m - mx * mz, D = zz / m - mz * mz + 9;
    const E = xh / m - mx * mh, G = zh / m - mz * mh, det = A * D - B * B;
    let gx = (E * D - G * B) / det, gz = (G * A - E * B) / det;
    const drop = Math.abs(gx) * (bx - ax) + Math.abs(gz) * (bz - az), keep = drop > 2 ? 1 - 2 / drop : 0;
    gx *= keep, gz *= keep;
    for (let i = 0; i < L.length; i += 4) {
      const s = mh + (L[i + 2] - mx) * gx + (L[i + 3] - mz) * gz;
      F[L[i]] += (s - F[L[i]]) * (1 - ss(5.7, 14, L[i + 1]));
    }
  }
  // Площадка дома приподняла или утопила край соседней дороги и стоянки: выравниваем их ещё раз, уже вместе с ней.
  // Стоянка это ровная плоскость с небольшим уклоном, дорога снова идёт вдоль без волн
  const now = (x, z) => {
    const u = Math.min(W - 1.001, Math.max(0, (x - x0) / cell)), v = Math.min(N - 1.001, Math.max(0, (z - z0) / cell));
    const i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * W + i;
    return (F[k] * (1 - a) + F[k + 1] * a) * (1 - b) + (F[k + W] * (1 - a) + F[k + W + 1] * a) * b;
  };
  carve(now, wall);
  const wide = [];
  for (const q of C.a.lot || []) {
    const p = unpack(q), X = p.map((v) => v[0]), Z = p.map((v) => v[1]);
    const ax = Math.min(...X), bx = Math.max(...X), az = Math.min(...Z), bz = Math.max(...Z);
    if (Math.max(Math.abs(ax + bx), Math.abs(az + bz)) / 2 < 312) continue;
    if (Math.max(bx - ax, bz - az) > 130) { // огромная стоянка идёт по земле, но без бугров
      const L = [];
      each(ax - 6, bx + 6, az - 6, bz + 6, (k, x, z) => {
        const o = inside(x, z, p) || p.some((e, i) => distSeg(x, z, e, p[(i + 1) % p.length]) < 5);
        if (o && k > W && k < W * (N - 1)) L.push(k);
      });
      const G = new Float32Array(L.length);
      for (let n = 0; n < 24; n++) {
        L.forEach((k, i) => G[i] = (F[k - 1] + F[k + 1] + F[k - W] + F[k + W]) / 4);
        L.forEach((k, i) => F[k] += (G[i] - F[k]) * 0.8 * ss(1.5, 5.5, wall[k]));
      }
      wide.push(L);
      continue;
    }
    let m = 0, sx = 0, sz = 0, sh = 0, xx = 0, zz = 0, xz = 0, xh = 0, zh = 0;
    const L = [], cx = (ax + bx) / 2, cz = (az + bz) / 2;
    each(ax - 9, bx + 9, az - 9, bz + 9, (k, x, z) => {
      let d = 0;
      if (!inside(x, z, p)) d = Math.min(99, toRing(x, z, p));
      if (d >= 9) return;
      const u = x - cx, v = z - cz, h = F[k];
      if (d < 3) m++, sx += u, sz += v, sh += h, xx += u * u, zz += v * v, xz += u * v, xh += u * h, zh += v * h;
      L.push(k, d, u, v);
    });
    if (m < 3) continue;
    const mx = sx / m, mz = sz / m, mh = sh / m;
    const A = xx / m - mx * mx + 9, B = xz / m - mx * mz, D = zz / m - mz * mz + 9;
    const E = xh / m - mx * mh, G = zh / m - mz * mh, det = A * D - B * B;
    let gx = (E * D - G * B) / det, gz = (G * A - E * B) / det;
    const cut = Math.min(1, 0.07 / (Math.hypot(gx, gz) || 1));
    gx *= cut, gz *= cut;
    for (let i = 0; i < L.length; i += 4) {
      const h = mh + (L[i + 2] - mx) * gx + (L[i + 3] - mz) * gz, k = L[i];
      F[k] += (h - F[k]) * (1 - ss(3, 9, L[i + 1])) * ss(1.5, 5.5, wall[k]);
    }
  }
  carve(now, wall);
  // Круче 8% стоянку не строят: соседние точки сходятся, пока уклон не станет таким. Лишний перепад уходит в откос.
  // Делаем это после дорог, иначе проезд рядом снова задирает край
  for (const L of wide) {
    const MAX = 0.08 * cell, soft = new Map();
    for (const k of L) soft.set(k, ss(1.5, 5.5, wall[k])); // вместе с бордюром: у края тоже стоят машины
    const inn = [...soft.keys()];
    for (let n = 0; n < 500; n++) {
      let far = 0;
      for (let i = 0; i < inn.length; i++) { // то с начала, то с конца, чтобы не перекашивало
        const k = inn[n % 2 ? i : inn.length - 1 - i], a = soft.get(k);
        for (const o of [k + 1, k + W]) {
          const b = soft.get(o), e = F[o] - F[k], over = Math.abs(e) - MAX;
          if (b === undefined || over <= 0 || a + b < 0.01) continue;
          const t = (Math.sign(e) * over) / (a + b);
          F[k] += t * a, F[o] -= t * b;
          if (over > far) far = over;
        }
      }
      if (far < 0.03) break;
    }
  }
  // где дорога у самого дома всё равно вышла ступенькой, разглаживаем пятно вокруг неё
  const rough = new Set();
  for (const r of C.r) {
    if (r[0] > 2) continue;
    const p = unpack(r, 3);
    for (let i = 1; i < p.length; i++) {
      const [a, b] = [p[i - 1], p[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (l < 1) continue;
      const ux = (b[0] - a[0]) / l * 2, uz = (b[1] - a[1]) / l * 2;
      for (let s = 2; s < l; s += 4) {
        const x = a[0] + ux * s / 2, z = a[1] + uz * s / 2;
        if (Math.max(Math.abs(x), Math.abs(z)) < 325) continue;
        if (Math.abs(now(x + ux, z + uz) - now(x - ux, z - uz)) < 0.8) continue; // уклон 0.2
        each(x - 13, x + 13, z - 13, z + 13, (k, X, Z) => {
          if (Math.hypot(X - x, Z - z) < 13 && k > W && k < W * (N - 1)) rough.add(k);
        });
      }
    }
  }
  const L = [...rough], G = new Float32Array(L.length);
  for (let n = 0; n < 30; n++) {
    L.forEach((k, i) => G[i] = (F[k - 1] + F[k + 1] + F[k - W] + F[k + W]) / 4);
    L.forEach((k, i) => F[k] += (G[i] - F[k]) * 0.8);
  }
  // Последнее слово за дорогой: круче 12% она не бывает ни вдоль, ни поперёк. У стены дома высота держится,
  // остальное полотно подтягивается к ней, перепад уходит в откос. Идём только по тем клеткам, что ещё двигаются
  {
    const MAX = 0.12 * cell,
      soft = (k) => {
        const m = Math.max(Math.abs(x0 + (k % W) * cell), Math.abs(z0 + (k / W | 0) * cell));
        return m < HALF + 2 ? 0 : ss(0.5, 4, wall[k]);
      };
    const near = [1, -1, W, -W], moved = new Set();
    let go = [];
    for (let k = W; k < W * (N - 1); k++) if (lane[k]) go.push(k);
    for (let n = 0; n < 160 && go.length; n++) {
      const next = new Set();
      for (let i = 0; i < go.length; i++) {
        const k = go[n % 2 ? go.length - 1 - i : i];
        for (const o of near) {
          if (!lane[k + o]) continue;
          const e = F[k + o] - F[k], over = Math.abs(e) - MAX;
          if (over < 0.02) continue;
          const a = soft(k), b = soft(k + o);
          if (a + b < 0.01) continue;
          const t = (Math.sign(e) * over) / (a + b);
          F[k] += t * a, F[k + o] -= t * b;
          next.add(k), next.add(k + o), moved.add(k), moved.add(k + o);
          for (const q of near) next.add(k + q), next.add(k + o + q);
        }
      }
      go = [...next].filter((k) => lane[k]);
    }
    const side = new Set(); // откос рядом с подвинутым полотном
    for (const k of moved) for (let j = -2; j < 3; j++) for (let i = -2; i < 3; i++) side.add(k + j * W + i);
    const V = [...side].filter((k) => k > W && k < W * (N - 1) && !lane[k]), Y = new Float32Array(V.length);
    for (let n = 0; n < 6; n++) {
      V.forEach((k, i) => Y[i] = (F[k - 1] + F[k + 1] + F[k - W] + F[k + W]) / 4);
      V.forEach((k, i) => F[k] += (Y[i] - F[k]) * 0.6 * ss(5, 10, wall[k]) * (soft(k) > 0));
    }
  }
  const O = new Uint16Array(W * N), hf = THREE.DataUtils;
  for (let k = 0; k < W * N; k++) F[k] = hf.fromHalfFloat(O[k] = hf.toHalfFloat(F[k]));
  return { F, O };
});

// Ответы на вопросы про землю за двором по готовой карте высот
export function farRelief({ F, O }, C, sat, yard, HALF) {
  const { n: N, w: W, cell, x0, z0 } = FAR, water = waters(C, sat, yard, HALF);
  const at = (x, z) => {
    const u = Math.min(W - 1.001, Math.max(0, (x - x0) / cell)), v = Math.min(N - 1.001, Math.max(0, (z - z0) / cell));
    const i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * W + i;
    return (F[k] * (1 - a) + F[k + 1] * a) * (1 - b) + (F[k + W] * (1 - a) + F[k + W + 1] * a) * b;
  };
  // уровень воды: у озера число, у канала по точкам
  const level = (p) => {
    const w = water.find((w) => w.p[0][0] === p[0][0] && w.p[0][1] === p[0][1] && w.p.length === p.length);
    return w ? w.ys || w.y : FAR.level;
  };
  // Глубину спрашивают каждый кадр для всех, кто ходит и ездит, а озёр в городе сотни и у реки тысячи сторон.
  // Берём только воду рядом с точкой и те её берега, что ближе четырёх метров: дальше глубина уже наибольшая
  const pools = water.map((w) => {
    const L = w.p, sides = Array.from({ length: w.area ? L.length : L.length - 1 }, (_, i) => i);
    const shore = catalog(sides, (i) => {
      const a = L[i], b = L[(i + 1) % L.length];
      return [Math.min(a[0], b[0]) - 4, Math.min(a[1], b[1]) - 4, Math.max(a[0], b[0]) + 4, Math.max(a[1], b[1]) + 4];
    }, 16);
    return { w, shore, has: w.area && ringTest(L) };
  });
  const poolAt = catalog(pools, ({ w }) => [w.x0 - 4, w.z0 - 4, w.x1 + 4, w.z1 + 4], 64);
  // насколько глубоко в этой точке: 0 это берег или мост
  const depth = (x, z) => {
    if (Math.max(Math.abs(x), Math.abs(z)) < 300) return 0;
    const here = poolAt(x, z);
    if (!here.length) return 0;
    const e = at(x, z);
    let best = 0;
    for (const { w, shore, has } of here) {
      if (e > w.y + 0.35) continue;
      const L = w.p;
      let d = 1e9, y = w.y;
      for (const i of shore(x, z)) {
        const [ux, uz] = L[i], [vx, vz] = L[(i + 1) % L.length], q = distSeg(x, z, L[i], L[(i + 1) % L.length]);
        if (q >= d) continue;
        d = q;
        if (!w.ys) continue;
        const dx = vx - ux, dz = vz - uz, l = dx * dx + dz * dz || 1;
        y = w.ys[i] + (w.ys[i + 1] - w.ys[i]) * Math.min(1, Math.max(0, ((x - ux) * dx + (z - uz) * dz) / l));
      }
      if (e > y + 0.35) continue;
      const t = w.area ? (has(x, z) ? d : 0) : 3.25 - d;
      if (t <= 0) continue;
      best = Math.max(best, t);
    }
    return Math.min(1.25, best * 0.5);
  };
  // высота для точки k плитки t: так её ждёт общая картинка в terrain.js
  const half = (k, t) => O[(k / N | 0) * W + (k % N) + t * FAR.split];
  return { half, at, depth, level };
}
