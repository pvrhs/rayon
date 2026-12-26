import * as THREE from 'three';
import { box, merge, rod } from '../core/utils.js';
import { distSeg, inside } from './collision.js';

// Рельеф. Вся игра считается на ровной земле, а высоту добавляет видеокарта: каждая точка мира поднимается на E(x, z).
// Поэтому подъезды, лифт, стены и машины работают как раньше. Под домами площадки ровные, лестницы сидят точно в склоне.
const M = 1024,
  HALF = 310,
  S = M / (HALF * 2),
  F = new Float32Array(M * M),
  uE = { value: null },
  u0 = { value: 0 },
  uI = { value: 0 },
  zero = { value: 0 };
export const relief = {
  on: false,
  at: () => 0,
  grad: () => [0, 0],
  flights: [],
  set e0(v) {
    u0.value = v;
  },
  get e0() {
    return u0.value;
  },
};

// за краем карты высот земля плавно выходит на ровное
const samp = (x, z) => {
  const d = Math.max(Math.abs(x), Math.abs(z)) - HALF + 4, e = samp0(x, z);
  if (d <= 0) return e;
  const t = Math.min(1, d / 135);
  return e + (uI.value - e) * t * t * (3 - 2 * t);
};
const samp0 = (x, z) => {
  const u = Math.min(M - 1.001, Math.max(0, (x + HALF) * S - 0.5)),
    v = Math.min(M - 1.001, Math.max(0, (z + HALF) * S - 0.5)),
    i = u | 0,
    j = v | 0,
    a = u - i,
    b = v - j,
    k = j * M + i;
  return (F[k] * (1 - a) + F[k + 1] * a) * (1 - b) + (F[k + M] * (1 - a) + F[k + M + 1] * a) * b;
};
const ss = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// ── шейдеры ──
const HEAD = `uniform highp sampler2D tE; uniform float uE0, uEi; float rS = 0.;
float eAt(vec2 p) { vec2 q = abs(p); return mix(textureLod(tE, p * ${
  (1 / (HALF * 2)).toFixed(9)
} + .5, 0.).r, uEi, smoothstep(0., 135., max(q.x, q.y) - ${HALF - 4}.)); }
vec4 relV(vec4 w, vec2 a) { rS = eAt(a) - uE0; w.y += rS; return viewMatrix * w; }
vec4 relV(vec4 w) { return relV(w, w.xz); }
`;
const C = THREE.ShaderChunk, INST = '(modelMatrix * instanceMatrix[3]).xz';
C.project_vertex = `vec4 mvPosition = vec4(transformed, 1.);
#ifdef USE_INSTANCING
  mvPosition = relV(modelMatrix * instanceMatrix * mvPosition, ${INST});
#else
  mvPosition = relV(modelMatrix * mvPosition);
#endif
gl_Position = projectionMatrix * mvPosition;`;
// тени печём один раз, поэтому там высота без сдвига камеры
C.worldpos_vertex = C.worldpos_vertex.replace(
  'worldPosition = modelMatrix * worldPosition;',
  `worldPosition = modelMatrix * worldPosition;
#ifdef USE_INSTANCING
  worldPosition.y += eAt(${INST});
#else
  worldPosition.y += eAt(worldPosition.xz);
#endif`,
);
THREE.ShaderLib.sprite.vertexShader = THREE.ShaderLib.sprite.vertexShader.replace(
  /vec4 mvPosition = modelViewMatrix\s*\[\s*3\s*\];/,
  'vec4 mvPosition = relV(modelMatrix[3]);',
);
const own = new WeakMap();
Object.defineProperty(THREE.Material.prototype, 'onBeforeCompile', {
  configurable: true,
  set(f) {
    own.set(this, f);
  },
  get() {
    const m = this, f = own.get(m);
    return (s, r) => {
      f?.call(m, s, r);
      if (!/project_vertex|worldpos_vertex|relV\(/.test(s.vertexShader)) return;
      s.uniforms.tE = uE;
      s.uniforms.uEi = uI;
      s.uniforms.uE0 = m.isMeshDepthMaterial || m.isMeshDistanceMaterial ? zero : u0;
      s.vertexShader = HEAD + s.vertexShader;
    };
  },
});
THREE.Material.prototype.customProgramCacheKey = function () {
  const f = own.get(this);
  return f ? f.toString() : 'relief';
};
// копия материала вместе с его шейдерной добавкой: обычный clone() её теряет
export const twin = (m) => {
  const c = m.clone(), f = own.get(m);
  if (f) own.set(c, f);
  return c;
};
// что видно, решаем с учётом высоты
const sp = new THREE.Sphere(),
  FP = THREE.Frustum.prototype,
  lift = (f) => {
    if (relief.on) {
      sp.center.y += samp(sp.center.x, sp.center.z) - u0.value;
      sp.radius += Math.min(3, sp.radius * 0.35);
    }
    return f.intersectsSphere(sp);
  };
FP.intersectsObject = function (o) {
  const q = o.boundingSphere !== undefined ? o : o.geometry;
  if (q.boundingSphere === null) q.computeBoundingSphere();
  sp.copy(q.boundingSphere).applyMatrix4(o.matrixWorld);
  return lift(this);
};
FP.intersectsSprite = function (o) {
  sp.center.set(0, 0, 0).applyMatrix4(o.matrixWorld);
  sp.radius = 0.75;
  return lift(this);
};

// человек на склоне стоит прямо: встречный перекос матрицы гасит наклон земли
export function rigid(o) {
  const up = o.updateMatrix;
  o.updateMatrix = function () {
    up.call(this);
    const [gx, gz] = relief.grad(this.position.x, this.position.z);
    if (Math.abs(gx) + Math.abs(gz) < 0.004) return;
    const e = this.matrix.elements;
    for (let c = 0; c < 12; c += 4) e[c + 1] -= gx * e[c] + gz * e[c + 2];
  };
  return o;
}

// ── карта высот из data/relief.json ──
export function loadRelief(D) {
  const q = D.relief, n = q.n, bin = atob(q.d), A = new Float32Array(n * n);
  for (let i = 0, s = 0; i < n; i++) A[i] = s += q.r[i];
  for (let j = 1; j < n; j++) {
    let s = 0;
    for (let i = 0; i < n; i++) {
      const d = i ? (bin.charCodeAt((j - 1) * (n - 1) + i - 1) << 24) >> 24 : q.c[j - 1];
      s += d;
      A[j * n + i] = A[(j - 1) * n + i] + s;
    }
  }
  // сетка 2 м → 0.6 м, сплайном
  const W = Array.from({ length: M }, (_, i) => {
    const x = ((i + 0.5) / S) / q.cell,
      k = Math.floor(x),
      t = x - k,
      c = (v) => Math.min(n - 1, Math.max(0, v)),
      w = [(1 - t) ** 3 / 6, (3 * t ** 3 - 6 * t * t + 4) / 6, (-3 * t ** 3 + 3 * t * t + 3 * t + 1) / 6, t ** 3 / 6];
    return [c(k - 1), c(k), c(k + 1), c(k + 2), ...w];
  });
  const T = new Float32Array(M * n);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < M; i++) {
      const w = W[i], o = j * n;
      T[j * M + i] = (A[o + w[0]] * w[4] + A[o + w[1]] * w[5] + A[o + w[2]] * w[6] + A[o + w[3]] * w[7]) / 100;
    }
  }
  for (let j = 0; j < M; j++) {
    const w = W[j], a = w[0] * M, b = w[1] * M, c = w[2] * M, d = w[3] * M;
    for (let i = 0; i < M; i++) F[j * M + i] = T[a + i] * w[4] + T[b + i] * w[5] + T[c + i] * w[6] + T[d + i] * w[7];
  }
  const each = (P, R, f) => {
    const X = P.map((p) => p[0]),
      Z = P.map((p) => p[1]),
      g = (v) => Math.min(M - 1, Math.max(0, Math.floor((v + HALF) * S)));
    for (let j = g(Math.min(...Z) - R); j <= g(Math.max(...Z) + R); j++) {
      for (let i = g(Math.min(...X) - R); i <= g(Math.max(...X) + R); i++) {
        f(j * M + i, (i + 0.5) / S - HALF, (j + 0.5) / S - HALF);
      }
    }
  };
  for (const b of D.buildings) { // под домом ровно до сантиметра
    if (!b.p.some((p) => Math.abs(p[0]) < HALF && Math.abs(p[1]) < HALF)) continue;
    const V = [];
    each(b.p, 0, (k, x, z) => {
      if (inside(x, z, b.p)) V.push(F[k]);
    });
    if (!V.length) continue;
    const m = V.sort((a, c) => a - c)[V.length >> 1];
    each(b.p, 3, (k, x, z) => {
      let d = 0;
      if (!inside(x, z, b.p)) {
        d = 9;
        b.p.forEach((p, i) => {
          d = Math.min(d, distSeg(x, z, p, b.p[(i + 1) % b.p.length]));
        });
      }
      F[k] += (m - F[k]) * (1 - ss(1.2, 3, d));
    });
  }
  // лестницы: марши по 8–10 ступеней, между ними ровные площадки
  const G = new Float32Array(M * M).fill(4), plan = [];
  for (const s of q.steps) {
    const P = s.p;
    if (!P.every((p) => Math.abs(p[0]) < 298 && Math.abs(p[1]) < 298)) continue;
    const L = [0];
    for (let i = 1; i < P.length; i++) L.push(L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
    const len = L.at(-1),
      e1 = samp(...P[0]),
      e2 = samp(...P.at(-1)),
      dh = e2 - e1,
      n0 = Math.max(2, Math.round(Math.abs(dh) / 0.15));
    if (Math.abs(dh) < 0.25) continue;
    // углом: маршей столько, сколько прямых кусков, на поворотах площадка
    const cut = [0];
    for (let i = 1; i < P.length - 1; i++) {
      const a = Math.atan2(P[i][1] - P[i - 1][1], P[i][0] - P[i - 1][0]),
        b = Math.atan2(P[i + 1][1] - P[i][1], P[i + 1][0] - P[i][0]);
      if (Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a))) > 0.26) cut.push(L[i]);
    }
    cut.push(len);
    const pad = s.ramp ? 1.5 : 1.3,
      seg = cut.slice(1).map((e, i) => [cut[i] + (i ? pad : 0), e - (i < cut.length - 2 ? pad : 0)]).filter((q) =>
        q[1] - q[0] > 1
      ),
      sum = seg.reduce((a, q) => a + q[1] - q[0], 0),
      fl = [];
    let done = 0, gone = 0;
    seg.forEach(([a, b]) => {
      const l = b - a;
      gone += l;
      const n = Math.round((n0 * gone) / sum) - done;
      if (n < 1) return;
      const t = l / n < 0.44 ? l / n : 0.36,
        N = l / n < 0.44 ? 1 : Math.max(1, Math.round(n / 9)),
        land = (l - n * t) / N;
      let c = a + land / 2, d = 0;
      for (let k = 0; k < N; k++) {
        const m = Math.round((n * (k + 1)) / N) - d;
        fl.push({
          a: c,
          b: c + m * t,
          n: m,
          tr: t,
          h0: e1 + (dh * (done + d)) / n0,
          h1: e1 + (dh * (done + d + m)) / n0,
        });
        d += m;
        c += m * t + land;
      }
      done += n;
    });
    if (!fl.length) continue;
    const H = (v) => {
        let h = e1;
        for (const f of fl) if (v > f.a) h = f.h0 + (f.h1 - f.h0) * Math.min(1, (v - f.a) / (f.b - f.a));
        return h;
      },
      hw = s.ramp ? 1.35 : 1.1,
      wide = fl.length > 1 ? 3.4 : 2.6;
    each(P, hw + wide + 1, (k, x, z) => {
      let d = 1e9, v = 0;
      for (let i = 1; i < P.length; i++) {
        const A0 = P[i - 1],
          B0 = P[i],
          dx = B0[0] - A0[0],
          dz = B0[1] - A0[1],
          l = L[i] - L[i - 1],
          r = Math.min(1, Math.max(0, ((x - A0[0]) * dx + (z - A0[1]) * dz) / l / l)),
          e = Math.hypot(x - A0[0] - dx * r, z - A0[1] - dz * r);
        if (e < d) {
          d = e;
          v = L[i - 1] + r * l;
        }
      }
      F[k] += (H(v) - F[k]) * (1 - ss(hw + 0.5, hw + 0.5 + wide, d));
      for (const f of fl) G[k] = Math.min(G[k], Math.max(d - hw - 0.1, f.a - v, v - f.b));
    });
    const at = (v) => {
      let i = 1;
      while (i < L.length - 1 && L[i] < v) i++;
      const l = L[i] - L[i - 1], ux = (P[i][0] - P[i - 1][0]) / l, uz = (P[i][1] - P[i - 1][1]) / l, r = v - L[i - 1];
      return [P[i - 1][0] + ux * r, P[i - 1][1] + uz * r, ux, uz];
    };
    plan.push({ s, fl, at, H, hw });
  }
  {
    let s = 0;
    for (let i = 0; i < M; i++) s += F[i] + F[(M - 1) * M + i] + F[i * M] + F[i * M + M - 1];
    uI.value = s / M / 4;
  }
  const O = new Uint16Array(M * M * 2), hf = THREE.DataUtils;
  for (let k = 0; k < M * M; k++) {
    O[k * 2] = hf.toHalfFloat(F[k]);
    F[k] = hf.fromHalfFloat(O[k * 2]);
    O[k * 2 + 1] = hf.toHalfFloat(G[k]);
  }
  const t = new THREE.DataTexture(O, M, M, THREE.RGFormat, THREE.HalfFloatType);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  uE.value = t;
  relief.near = (x, z) => {
    const i = Math.round((x + HALF) * S - 0.5), j = Math.round((z + HALF) * S - 0.5);
    return i < 0 || j < 0 || i >= M || j >= M ? 9 : G[j * M + i];
  };
  Object.assign(relief, {
    on: true,
    tex: uE,
    at: samp,
    grad: (
      x,
      z,
      d = 0.45,
    ) => [(samp(x + d, z) - samp(x - d, z)) / (2 * d), (samp(x, z + d) - samp(x, z - d)) / (2 * d)],
    plan,
  });
  return relief;
}

// ── лестницы из бетона ──
export function buildSteps(scene, mats, world) {
  const L = [],
    X = [],
    conc = ['#a19e96', '#98958d', '#a8a59c'],
    unwarp = (g, base) => {
      const P = g.attributes.position;
      for (let i = 0; i < P.count; i++) P.setY(i, P.getY(i) + base - samp(P.getX(i), P.getZ(i)));
      return g;
    };
  relief.plan.forEach(({ s, fl, at, H, hw }, no) => {
    const wide = Math.hypot(s.p[0][0] + 97.7, s.p[0][1] - 104.7) < 2,
      green = wide ? '#c9bb98' : no % 3 ? '#4c6a58' : '#55708a', // широкая лестница: бетонные щёки и бежевая труба
      put = (g, v, off = 0) => {
        const [x, z, ux, uz] = at(v);
        return g.rotateY(Math.atan2(ux, uz)).translate(x + uz * off, 0, z - ux * off);
      },
      W = (v, off) => {
        const [x, z, ux, uz] = at(v);
        return [x + uz * off, z - ux * off];
      };
    for (const f of fl) {
      const tr = f.tr;
      for (let k = 0; k < f.n; k++) {
        const v = f.a + (k + 0.5) * tr, up = f.h1 > f.h0 ? 1 : -1;
        L.push(unwarp(put(box(hw * 2, 0.34, tr + 0.03, 0, -0.17, 0, conc[(k + no) % 3]), v), H(v)));
        if (k === 0 || k === f.n - 1) {
          X.push(unwarp(put(box(hw * 2 - 0.04, 0.012, 0.07, 0, 0.004, -up * (tr / 2 - 0.05), '#c0a02c'), v), H(v)));
        }
      }
      for (const v of [f.a, f.b]) {
        L.push(put(box(hw * 2 + 0.44, 0.4, 0.56, 0, -0.17, 0, '#8f8c84'), v + (v === f.a ? -0.27 : 0.27)));
      }
      const m = (f.a + f.b) / 2, l = f.b - f.a, n = Math.max(1, Math.round(l / 0.6));
      for (let k = 0; k < n; k++) {
        const v = f.a - 0.3 + ((l + 0.6) * (k + 0.5)) / n, d = (l + 0.6) / n;
        L.push(put(box(hw * 2 + 0.5, 0.3, d + 0.02, 0, -0.33, 0, '#7f7c75'), v));
        for (const e of [-1, 1]) {
          L.push(put(
            wide ? box(0.4, 1.1, d + 0.005, 0, 0.12, 0, '#a09c93') : box(0.24, 0.62, d + 0.005, 0, -0.12, 0, '#8d8a83'),
            v,
            e * (hw + (wide ? 0.2 : 0.12)),
          ));
        }
      }
      if (s.ramp) {
        for (const o of [hw - 0.3, hw - 0.86]) {
          for (let k = 0; k < n; k++) {
            L.push(put(box(0.2, 0.1, l / n + 0.004, 0, 0.055, 0, '#8a8780'), f.a + (l * (k + 0.5)) / n, o));
          }
        }
      }
      if (s.rail) {
        for (const e of [-1, 1]) {
          const o = e * (hw + 0.12), q = Math.max(1, Math.round(l / 1.5)), V = [];
          for (let k = 0; k <= q; k++) V.push(f.a + (l * k) / q);
          for (const v of V) {
            const [x, z] = W(v, o);
            X.push(rod([x, 0.1, z], [x, 1.04, z], 0.022, green));
          }
          for (let k = 1; k < V.length; k++) {
            const A = W(V[k - 1], o), B = W(V[k], o);
            X.push(
              rod([A[0], 1.04, A[1]], [B[0], 1.04, B[1]], 0.027, green),
              rod([A[0], 0.6, A[1]], [B[0], 0.6, B[1]], 0.014, green),
            );
            world.seg(A, B, -5, 1.05, false);
          }
        }
      }
      relief.flights.push({ x: at(m)[0], z: at(m)[1], l, h: Math.abs(f.h1 - f.h0), a: at(f.a), b: at(f.b) });
    }
  });
  if (!L.length) return;
  for (const [Q, mt] of [[L, mats.bare], [X, mats.bare]]) {
    const g = merge(Q), m = new THREE.Mesh(g, mt);
    m.castShadow = m.receiveShadow = true;
    m.frustumCulled = false;
    scene.add(m);
  }
}
