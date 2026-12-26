import * as THREE from 'three';
import { lerp, merge, rng } from '../core/utils.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
function tube(pts, rad, seg, uvK = 0.64) {
  const P = [], N = [], U = [], I = [], girth = Math.min(1, rad[0] * 5.2);
  let u, length = 0;
  pts.forEach((p, i) => {
    const prev = Math.max(0, i - 1), next = Math.min(i + 1, pts.length - 1);
    const d = pts[next].clone().sub(pts[prev]);
    const taper = (rad[prev] - rad[next]) / Math.max(0.001, d.length());
    d.normalize();
    // На изгибе поворачиваем кольцо вслед за стволом, чтобы кора не перекручивалась.
    if (!u) u = (Math.abs(d.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0)).cross(d);
    u.addScaledVector(d, -u.dot(d)).normalize();
    const v = d.clone().cross(u);
    if (i) length += p.distanceTo(pts[prev]);
    for (let k = 0; k <= seg; k++) {
      const t = k / seg * Math.PI * 2, n = u.clone().multiplyScalar(Math.cos(t)).addScaledVector(v, Math.sin(t));
      const flute = seg < 7
        ? 0
        : Math.sin(t * 3 + 0.28 * i) * 0.044 + Math.sin(t * 5 - 0.14 * i) * (i < 2 ? 0.14 : 0.047);
      const radius = rad[i] * (1 + flute);
      P.push(p.x + n.x * radius, p.y + n.y * radius, p.z + n.z * radius);
      n.addScaledVector(d, taper).normalize();
      N.push(n.x, n.y, n.z);
      U.push(k / seg * girth, length * uvK);
      if (i && k) {
        const q = i * (seg + 1) + k;
        I.push(q, q - 1, q - seg - 2, q, q - seg - 2, q - seg - 1);
      }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setIndex(I);
  return g;
}

function stem(pts, radii, uv = 0.56) {
  const [a, b] = pts, r = radii[0];
  const base = (h) => a.clone().lerp(b, (h - a.y) / (b.y - a.y));
  // У земли ствол расширяется, чуть выше сужается до радиуса столкновения.
  const stem = tube(
    [a, base(0.04), base(0.14), base(0.34), ...pts.slice(1)],
    [r * 1.77, r * 1.31, r * 1.14, r * 1.02, ...radii.slice(1)],
    15,
    uv,
  );
  const roots = [stem];
  for (let i = 0; i < 5; i++) {
    const yaw = i * 2.4 + r * 17,
      along = (scale, y, a) => base(y).add(V(Math.cos(a) * r * scale, 0, Math.sin(a) * r * scale));
    roots.push(
      tube(
        [
          along(0.63, 0.28 + 0.11 * Math.sin(yaw), yaw),
          along(1.19, 0.053, yaw + 0.09),
          along(1.92 + 0.28 * Math.cos(i), -0.062, yaw + 0.21),
        ],
        [r * 0.34, r * 0.38, r * 0.14],
        5,
        uv,
      ),
    );
  }
  return merge(roots);
}

// Вдали оставляем часть веток и увеличиваем каждую из них.
const thin = (list, n = 3, k = 1.6) =>
  cards(
    list.filter((_, i) => i % n === 0).map((c) => {
      const m = c.p.reduce((a, v) => a.add(v), V(0, 0, 0)).multiplyScalar(0.25);
      return { ...c, p: c.p.map((v) => v.clone().sub(m).multiplyScalar(k).add(m)) };
    }),
  );
const stub = (P, R, uv) => tube([P[0], P[P.length >> 1], P.at(-1)], [R[0], R[R.length >> 1], R.at(-1)], 4, uv);

// У каждой карточки четыре угла и общая нормаль, направленная вверх и наружу.
export function cards(list) {
  const P = [], N = [], U = [], C = [], I = [];
  for (const { p, n, c = 1, uv = [[0, 0], [1, 0], [1, 1], [0, 1]] } of list) {
    const b = P.length / 3;
    p.forEach((q, i) => {
      P.push(q.x, q.y, q.z);
      N.push(n.x, n.y, n.z);
      U.push(...uv[i]);
      const k = Array.isArray(c) ? c[i] : c;
      C.push(k, k, k);
    });
    I.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.setIndex(I);
  return g;
}

// Побег вытянут вдоль своей оси роста. Середина нижнего края лежит на родительской ветке.
function spray(tw, root, tip, angle, width, shade = 1) {
  const radius = Math.sin(root.x * 17 + tip.y * 8) > 0 ? width : -width;
  const edge = V(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
  tw.push({
    p: [tip.clone().sub(edge), tip.clone().add(edge), root.clone().add(edge), root.clone().sub(edge)],
    n: V(0.25 * Math.sin(angle), 0.92, 0.25 * Math.cos(angle)).normalize(),
    c: [shade, shade, 0.68, 0.68],
  });
}

function crown(tw, r, H, spread, birch) {
  const lush = [], mid = V(0, H * (birch ? 0.6 : 0.62), 0);
  for (const card of tw) {
    const m = card.p.reduce((p, v) => p.add(v), V(0, 0, 0)).multiplyScalar(0.25);
    const o = m.clone().sub(mid).normalize(), n = V(o.x * 0.7, o.y * 0.6 + 0.55, o.z * 0.7).normalize();
    const k = H > 5
      ? Math.min(1, 0.42 + 0.62 * Math.hypot(m.x, (m.y - mid.y) * 0.8, m.z) / spread) * (0.8 + 0.25 * Math.max(0, o.y))
      : 0.87 + o.y * 0.15;
    const a = r() * 3.14, s = card.p[0].distanceTo(card.p[1]) * 0.60, h = s * 0.94;
    const q = m.add(V(r.range(-0.61, 0.61), r.range(-0.5, 0.61), r.range(-0.61, 0.61)).multiplyScalar(s));
    const dx = Math.cos(a) * s, dz = Math.sin(a) * s, t = r.range(-0.8, 0.8) * h;
    lush.push({ p: card.p, n, c: k }, {
      p: [
        V(q.x - dx, q.y - h, q.z - dz),
        V(q.x + dx, q.y - h + t, q.z + dz),
        V(q.x + dx, q.y + h + t, q.z + dz),
        V(q.x - dx, q.y + h, q.z - dz),
      ],
      n,
      c: k * 0.92,
    });
  }
  return { twig: cards(tw), lush: cards(lush), lushFar: thin(lush), lush2: thin(lush, 9, 2.5) };
}

function leafless(seed, { H, r0, birch, first, spread, droop }) {
  const r = rng(seed), trunk = [], tr = [], lean = r.range(-0.05, 0.05), br = [], tw = [], outline = [], seg = 9;
  let x = 0, z = 0;
  for (let i = 0; i <= seg; i++) {
    const t = i / seg;
    trunk.push(V(x, t * H - 0.15, z));
    tr.push(r0 * Math.pow(1 - t, 0.75) + 0.008);
    x += lean * 1.4 + r.range(-0.12, 0.12) * (t + 0.3);
    z += r.range(-0.13, 0.13) * (t + 0.3);
  }
  const at = (t) => {
    const f = Math.min(seg - 0.001, t * seg), i = f | 0;
    return trunk[i].clone().lerp(trunk[i + 1], f - i);
  };
  const hang = (p, a, scale) => {
    const h = scale * r.range(0.98, 1.61) * Math.min(1, H / 11);
    for (let j = 0; j < 2; j++) {
      const b = a + r.range(-0.93, 0.93), d = (birch ? r.range(0.06, 0.48) : r.range(0.28, 0.99)) * h;
      const tip = p.clone().add(V(Math.cos(b) * d, h * (birch ? -1 : r.range(0.46, 1.08)), Math.sin(b) * d));
      spray(tw, p, tip, b + (j ? 0.62 : 1.97), h * r.range(0.52, 0.78), r.range(0.73, 1.21));
    }
  };
  const n = birch ? 24 : 17;
  for (let i = 0; i < n; i++) {
    const t = lerp(first, 0.97, i / n) + r.range(-0.015, 0.015), a = i * 2.4 + r.range(-0.5, 0.5);
    const L = spread * (birch ? 1.05 - t * 0.85 : 1.1 - t * 0.7) * r.range(0.75, 1.15);
    let p = at(t), pitch = birch ? r.range(0.75, 1.05) : r.range(0.42, 0.94), yaw = a;
    const pts = [p], rad = [r0 * (birch ? 0.3 : 0.46) * (1 - t * 0.7)], steps = 5;
    for (let j = 1; j <= steps; j++) {
      const step = L * r.range(0.78, 1.22) / steps;
      p = p.clone().add(
        V(Math.cos(yaw) * Math.cos(pitch), Math.sin(pitch), Math.sin(yaw) * Math.cos(pitch)).multiplyScalar(step),
      );
      yaw += r.range(-0.31, 0.31);
      pitch += r.range(-0.19, 0.23) - droop;
      pts.push(p);
      rad.push(rad[0] * (1 - j / steps) ** 1.23 + 0.007);
      if (j >= 3) hang(p, yaw, j === steps ? 1.09 : 0.84);
      if (j === steps) break;
      const b = yaw + r.sign() * r.range(0.49, 1.31), l = L * r.range(0.24, 0.52);
      const q = p.clone().add(V(Math.cos(b) * l, l * r.range(0.05, 0.82), Math.sin(b) * l));
      const bend = p.clone().lerp(q, 0.46).add(
        V(r.range(-0.17, 0.15), r.range(-0.09, 0.18), r.range(-0.16, 0.16)).multiplyScalar(l),
      );
      br.push(tube([p, bend, q], [rad[j] * 0.62, Math.max(0.006, rad[j] * 0.39), 0.0055], 3));
      hang(q, b, 0.92);
    }
    br.push(tube(pts, rad, 5));
    const tip = pts[0].clone().lerp(p, 1.31);
    for (const side of [-0.8, 0.8]) spray(outline, pts[0], tip, a + 1.57 + side, L * 0.69);
  }
  hang(trunk.at(-1), 0, 0.8);
  const uv = birch ? 0.24 : 0.56;
  return {
    trunk: stem(trunk, tr, uv),
    branch: merge(br),
    ...crown(tw, r, H, spread, birch),
    far: cards(outline),
    far2: thin(outline, 2, 1.08),
    stub: stub(trunk, tr, uv),
    r: r0,
  };
}

function shrub(seed, H) {
  // У куста несколько стволиков от корня. Изгородь остаётся густой и без листвы.
  const r = rng(seed), stems = [], forks = [], tw = [], outline = [], detail = rng(seed + 364), n = 8 + (seed % 2);
  const offset = (a, s, h) => V(Math.cos(a) * s, h, Math.sin(a) * s);
  const tip = (p, a, s) => {
    for (let j = -1; j <= 1; j += 2) {
      const b = a + j * r.range(0.12, 1.21);
      const q = p.clone().add(offset(b, s * r.range(0.29, 1.09), s * r.range(0.56, 1.1)));
      const start = p.clone().lerp(q, 0.46).add(
        offset(b + 1.6, detail.range(-0.035, 0.035), detail.range(-0.025, 0.04)),
      );
      if (j > 0) {
        forks.push(tube([p, start, q], [0.005, 0.0036, 0.0015], 3));
        spray(tw, start, q.clone().add(offset(b, 0.063, 0.056)), b + 1.3, s * 0.41, r.range(0.8, 1.16));
      } else spray(tw, p, q, b + 1.57, s * 0.73, r.range(0.8, 1.16));
    }
  };
  for (let i = 0; i < n; i++) {
    const a = i * 2.4 + r.range(-0.42, 0.42), d = i < 2 ? r.range(0.13, 0.31) : r.range(0.48, 0.97);
    const height = H * r.range(0.7, 0.97) - d * 0.56;
    const p = [offset(a, r.range(0.03, 0.14), -0.085)];
    for (let j = 1; j <= 5; j++) {
      const u = j / 5;
      const q = offset(a + r.range(-0.21, 0.21), d * u * (1.29 - 0.25 * u) + 0.065, height * u);
      q.x += r.range(-0.047, 0.047);
      q.z += r.range(-0.047, 0.047);
      p.push(q);
      if (j === 5 || (j === 1 && i % 2)) continue;
      const b = a + (j % 2 ? 1 : -1) * r.range(0.55, 1.94), l = H * r.range(0.135, 0.315);
      const bend = q.clone().add(offset(b, l * 0.37, l * 0.33));
      const end = bend.clone().add(offset(b + r.range(-0.51, 0.51), l * 0.57, l * r.range(0.19, 0.88)));
      forks.push(tube([q, bend, end], [0.014 - 0.0016 * j, 0.006, 0.0028], 3));
      tip(end, b, r.range(0.22, 0.39));
    }
    stems.push(tube(p, [0.025, 0.02, 0.016, 0.011, 0.008, 0.003], 4));
    tip(p[5], a, r.range(0.30, 0.45));
    spray(outline, p[0], p[5].clone().add(offset(a, 0.12, 0.31)), a + 1.57, 0.51);
  }
  return { trunk: merge(stems), branch: merge(forks), ...crown(tw, r, H, 1, false), far: cards(outline), r: 0.02 };
}

function spruce(seed, H, lo = false, wide = 0.2, dens = 0) {
  const r = rng(seed), L = [], R0 = H * wide, n = dens || Math.round(H * (lo ? 1.05 : 1.62));
  const hanging = !lo && !dens;
  for (let i = 0; i < n; i++) {
    const t = i / n, y = dens ? lerp(0.12, H - 0.15, t) : lerp(0.96, H - 0.22, t);
    const R = R0 * Math.pow(1 - t, 0.85) * r.range(0.82, 1.14) + 0.17, k = t > 0.85 ? 4 : lo ? 5 : 7;
    for (let j = 0; j < k; j++) {
      const a = j / k * 6.283 + i * 0.9 + r.range(-0.3, 0.3),
        rr = R * r.range(0.63, 1.2),
        ca = Math.cos(a),
        sa = Math.sin(a);
      const dr = (lerp(dens ? 0.33 : 0.56, -0.38, t) + r.range(-0.16, 0.15)) * rr,
        yj = r.range(-0.25, 0.25) * (dens ? 0.3 : 1);
      const w = (rr * 0.41 + 0.09) * (lo ? 1.32 : 1), S = lo ? 1 : 2;
      const curl = r.range(0.04, 0.16), roll = r.range(-0.21, 0.21), sweep = r.range(-0.32, 0.32);
      const pt = (u, side, dy) => {
        const f = u * u, off = w * (side * (0.57 + 0.63 * u) + sweep * f);
        const h = y + yj - dr * u + Math.max(0, dr) * 0.32 * f + curl * rr * f * u + roll * off;
        return V(ca * rr * u - sa * off, h + dy * (0.64 + 0.71 * u), sa * rr * u + ca * off);
      };
      const shade = r.range(0.72, 1.16) * (0.82 + 0.21 * t);
      if (hanging) {
        // Боковые побеги свисают в разные стороны и крепятся вдоль изгиба еловой лапы.
        const bough = (s) => pt(s, 0, 0);
        const fan = (p, q, edge, normal, c0, c1, u = 0, v = 1) => {
          L.push({
            p: [p.clone().sub(edge), q.clone().sub(edge), q.clone().add(edge), p.clone().add(edge)],
            n: normal,
            c: [c0, c1, c1 * 1.18, c0 * 1.12],
            uv: [[u, 0], [v, 0], [v, 1], [u, 1]],
          });
        };
        const N = V(ca * 0.61, 0.8, sa * 0.61).normalize();
        const edge = V(-sa * w * 0.27, w * 0.32, ca * w * 0.27);
        fan(bough(0), bough(0.52), edge, N, shade * 0.32, shade * 0.61, 0, 0.52);
        fan(bough(0.52), bough(1), edge, N, shade * 0.61, shade, 0.52, 1);
        for (const sign of [-1, 1]) {
          const shoots = t > 0.82 ? 2 : 4;
          for (let j = 0; j < shoots; j++) {
            const u = (j + r.range(0.13, 0.71)) / shoots * 0.86;
            const p = bough(u), phi = a + sign * r.range(0.64, 1.29);
            const l = (0.9 - u * 0.59) * w * r.range(1.09, 1.61);
            const sag = r.range(0.59, 1.1) - 0.49 * t;
            const q = p.clone().add(V(Math.cos(phi) * l, -l * sag, Math.sin(phi) * l));
            const width = l * r.range(0.34, 0.58);
            const edge = V(-Math.sin(phi) * width, r.range(-0.68, 0.68) * width, Math.cos(phi) * width);
            const light = shade * r.range(0.67, 1.18) * (0.74 + 0.28 * u);
            fan(p, q, edge, V(Math.cos(phi) * 0.74, 0.66, Math.sin(phi) * 0.74), light * 0.38, light);
          }
        }
        continue;
      }
      for (let s = 0; s < S; s++) {
        const u0 = s / S, u1 = (s + 1) / S, c0 = shade * (0.32 + u0 * 0.91), c1 = shade * (0.32 + u1 * 0.91);
        for (const side of [-1, 1]) {
          const u = 0.5 + 0.5 * side, drop = -w * (0.37 + side * roll);
          const nrm = V(ca * 0.53 - sa * side * 0.36, 0.86, sa * 0.53 + ca * side * 0.36).normalize();
          L.push({
            p: [pt(u0, side, drop), pt(u1, side, drop), pt(u1, 0, 0), pt(u0, 0, 0)],
            n: nrm,
            c: [c0, c1, c1 * 1.12, c0 * 1.12],
            uv: [[u0, u], [u1, u], [u1, 0.5], [u0, 0.5]],
          });
        }
        // Под гребнем ветки свисает короткий ряд хвои.
        L.push({
          p: [pt(u0, 0, -w * 0.83), pt(u1, 0, -w * 0.83), pt(u1, 0, 0.02), pt(u0, 0, 0.02)],
          n: V(ca, 0.28, sa).normalize(),
          c: [c0 * 0.47, c1 * 0.56, c1 * 0.77, c0 * 0.74],
          uv: [[u0, 0], [u1, 0], [u1, 0.56], [u0, 0.56]],
        });
      }
    }
  }
  if (lo) return { leaf: cards(L) };
  const tr = [V(0, -0.2, 0), V(0, H * 0.5, 0), V(0, H - 0.1, 0)], rd = dens ? [0.068, 0.04, 0.008] : [0.17, 0.1, 0.012];
  return { trunk: dens ? tube(tr, rd, 6) : stem(tr, rd), stub: stub(tr, rd, 0.56), leaf: cards(L), r: 0.2 };
}

function pine(seed, H) {
  const r = rng(seed), L = [], tr = [], rd = [], br = [];
  let x = 0, z = 0;
  for (let i = 0; i <= 7; i++) {
    const t = i / 7;
    tr.push(V(x, t * H - 0.2, z));
    rd.push(0.19 * (1 - t * 0.75));
    x += r.range(-0.14, 0.14);
    z += r.range(-0.14, 0.14);
  }
  for (let i = 0; i < 26; i++) {
    const t = lerp(0.56, 1.02, i / 26),
      a = i * 2.4 + r(),
      R = (1.12 - t) * H * 0.36 * r.range(0.5, 1.1) + 0.2,
      y = t * H,
      p = V(x * t + Math.cos(a) * R, y + R * 0.12, z * t + Math.sin(a) * R),
      s = r.range(0.95, 1.5) * H / 17;
    const u = Math.min(6.999, (y - R * 0.2 + 0.2) / H * 7), j = u | 0;
    const root = tr[j].clone().lerp(tr[j + 1], u - j);
    br.push(tube([root, root.clone().lerp(p, 0.58).add(V(0, -R * 0.1, 0)), p], [0.047, 0.026, 0.009], 3));
    for (let k = 0; k < 3; k++) {
      const b = r() * 6.28,
        dx = Math.cos(b) * s,
        dz = Math.sin(b) * s,
        h = s * 0.62,
        q = r.range(-0.4, 0.4) * h,
        n = V(Math.cos(a) * 0.4, 0.85, Math.sin(a) * 0.4).normalize();
      L.push({
        p: [
          V(p.x - dx, p.y - h, p.z - dz),
          V(p.x + dx, p.y - h + q, p.z + dz),
          V(p.x + dx, p.y + h + q, p.z + dz),
          V(p.x - dx, p.y + h, p.z - dz),
        ],
        n,
        c: [0.55, 0.55, 1.1, 1.1],
      });
    }
  }
  return { trunk: stem(tr, rd), branch: merge(br), leaf: cards(L), far: thin(L), stub: stub(tr, rd, 0.56), r: 0.22 };
}

export function makeTreeShapes() {
  return {
    birch: [0, 1, 2].map((i) =>
      leafless(200 + i, {
        H: [15.5, 18, 13][i],
        r0: [0.15, 0.18, 0.12][i],
        birch: true,
        first: 0.22,
        spread: 4.4,
        droop: 0.2,
      })
    ),
    linden: [0, 1, 2].map((i) =>
      leafless(300 + i, {
        H: [11, 13.5, 8][i],
        r0: [0.17, 0.2, 0.12][i],
        birch: false,
        first: 0.2,
        spread: [5.2, 6, 3.8][i],
        droop: -0.02,
      })
    ),
    maple: [0, 1, 2].map((i) =>
      leafless(350 + i, {
        H: [9.5, 11.5, 7.5][i],
        r0: [0.16, 0.19, 0.12][i],
        birch: false,
        first: 0.24,
        spread: [4.6, 5.4, 3.5][i],
        droop: 0.05,
      })
    ),
    bush: [1.82, 2.11, 1.94].map((h, i) => shrub(400 + i, h)),
    spruce: [0, 1, 2].map((i) => ({
      ...spruce(500 + i, [15, 11, 18][i]),
      low: spruce(500 + i, [15, 11, 18][i], true).leaf,
      low2: spruce(500 + i, [15, 11, 18][i], true, 0.23, [9, 7, 10][i]).leaf,
    })),
    thuja: [0, 1, 2].map((i) => ({
      ...spruce(700 + i, [2.6, 3.4, 1.0][i], false, [0.17, 0.15, 0.62][i], [15, 19, 7][i]),
      r: [0.3, 0.32, 0.45][i],
    })),
    pine: [0, 1, 2].map((i) => pine(600 + i, [17, 20, 15][i])),
  };
}
