// Шапки, шарфы, цепи, очки, перчатки и сумки владельца. Форма моя, ткань и логотипы с его фото
import * as THREE from 'three';
import { box, clamp, lerp, loft, merge, paint } from '../core/utils.js';
import { asset } from '../core/assets.js';
import { BAGS } from './bag-shapes.js';
import { cuff, hoodie, torsoSdf } from './body.js';
import { headForm } from './residents.js';

const memo = (f, m = new Map()) => (...a) => {
    const k = a.join();
    if (!m.has(k)) m.set(k, f(...a));
    return m.get(k);
  },
  V = (x, y, z) => new THREE.Vector3(x, y, z);
const LITE = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
const pic = memo((k) => {
  const t = new THREE.Texture(), im = new Image();
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  im.onload = () => {
    t.image = im;
    t.needsUpdate = true;
  };
  im.src = asset(`accessories/${k}.webp`);
  return t;
});
const cloth = memo((k, rough = 0.95, bump = 1.2, both = 1) => {
  const t = pic(k);
  return new THREE.MeshStandardMaterial({
    map: t,
    bumpMap: bump ? t : null,
    bumpScale: bump,
    roughness: rough,
    side: both ? THREE.DoubleSide : THREE.FrontSide,
  });
});
const plain = memo((r, m = 0) =>
  new THREE.MeshStandardMaterial({ vertexColors: true, roughness: r, metalness: m, side: THREE.DoubleSide })
);
// обод по сечениям, текстура по длине дуги: снизу вверх, перед посередине
const ring = (S, seg = 44, v0 = 0, v1 = 1, rep = 1) => {
  const g = loft(S, seg), U = g.attributes.uv, L = [0];
  for (let i = 1; i < S.length; i++) {
    L.push(L[i - 1] + Math.hypot(S[i][0] - S[i - 1][0], ((S[i][1] - S[i - 1][1]) + (S[i][2] - S[i - 1][2])) / 2));
  }
  for (let i = 0; i < S.length; i++) {
    for (let k = 0; k <= seg; k++) U.setXY(i * (seg + 1) + k, (k / seg) * rep, lerp(v0, v1, L[i] / L.at(-1)));
  }
  return g;
};
const grid = (nu, nv, f) => {
  const P = [], U = [], I = [];
  for (let j = 0; j <= nv; j++) {
    for (let i = 0; i <= nu; i++) {
      const u = i / nu, v = j / nv, p = f(u, v);
      P.push(p.x, p.y, p.z);
      U.push(u, v);
      if (i && j) {
        const m = j * (nu + 1) + i;
        I.push(m - nu - 2, m - nu - 1, m, m - nu - 2, m, m - 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setIndex(I);
  g.computeVertexNormals();
  return g;
};
const rgb = (g, c) => paint(g, c);

// ── на голову ── y: низ головы
const HY = 0.045, K = (a) => a.map(([y, x, z, c = -0.004]) => [HY + y, x, z, 0, c]);
const beanie = memo((peak, fold) =>
  ring(
    K([
      [0.131, 0.08, 0.1],
      [0.126, 0.086, 0.106],
      [0.133, fold ? 0.092 : 0.088, fold ? 0.112 : 0.108],
      [0.172, fold ? 0.093 : 0.088, fold ? 0.113 : 0.108],
      [0.18, 0.088, 0.108],
      [0.205, 0.083, 0.102, -0.007],
      [0.232, 0.069, 0.086, -0.01],
      [0.255 + peak * 0.3, 0.045, 0.057, -0.012],
      [0.268 + peak * 0.8, 0.018, 0.022, -0.013],
      [0.27 + peak, 0.001, 0.001, -0.013],
    ]),
  )
);
const crown = memo((tall) =>
  ring(
    K([
      [0.146, 0.08, 0.1],
      [0.143, 0.085, 0.105],
      [0.18, 0.086, 0.106, -0.005],
      [0.212, 0.08, 0.098, -0.007],
      [0.236 + tall, 0.06, 0.074, -0.009],
      [0.251 + tall, 0.03, 0.038, -0.01],
      [0.254 + tall, 0.001, 0.001, -0.01],
    ]),
  )
);
const brim = memo((len, flat) =>
  grid(18, 5, (u, v) => {
    const a = (u - 0.5) * 2.5,
      s = Math.sin(a),
      c = Math.cos(a),
      k = (1 - v) * len * Math.cos(a * 0.62) ** 0.7,
      x = s * 0.085 * (1 + (1 - v) * 0.05);
    return V(x, HY + 0.149 - k * 0.2 - flat * x * x * (2 + (1 - v) * 3.2), c * 0.105 - 0.004 + k);
  })
);
const button = memo((h, c) =>
  rgb(new THREE.SphereGeometry(0.0075, 10, 6).scale(1, 0.5, 1).translate(0, HY + h, -0.01), c)
);
const HATS = {
  h1: ['beanie', 0.012, 1],
  h2: ['beanie', 0, 1],
  h3: ['beanie', 0.014, 1],
  h4: ['beanie', 0.004, 1],
  h5: ['beanie', 0.02, 1],
  h6: ['beanie', 0.014, 1],
  h7: ['beanie', 0.012, 1],
  h8: ['beanie', 0.004, 1],
  h9: ['beanie', 0, 0],
  h11: ['beanie', 0.004, 0],
  h12: ['beanie', 0.01, 1],
  h13: ['beanie', 0.004, 1],
  h14: ['cap', 0.072, 1, '#7a4a2c'],
  h15: ['cap', 0.072, 1, '#8b8347'],
  h16: ['cap', 0.078, 1, '#33353b'],
  h17: ['cap', 0.066, 0.4, '#2b327c'],
  h18: ['cap', 0.066, 0.4, '#c42c20'],
  h19: ['cap', 0.066, 0.35, '#55511f'],
  h20: ['cap', 0.08, 0.6, '#20264a'],
};
function hat(k) {
  const [kind, a, b, c] = HATS[k] || [];
  if (kind === 'beanie') return [[beanie(a, b), cloth(k, 0.97, 2.2)]];
  if (kind === 'cap') {
    return [[crown(0), cloth(k, 0.9, 1)], [brim(a, b), cloth(k + 'b', 0.9, 1)], [button(0.254, c), plain(0.8)]];
  }
  if (k === 'h21') return [[crown(-0.004), cloth(k, 0.42, 1.5)], [memo21(), cloth('h21b', 0.42, 1.5)]];
  if (k === 'h22') return [[visor(), cloth(k, 0.9, 1)], [brim(0.075, 1), cloth('h22b', 0.9, 1)]];
  if (k === 'h23') {
    return [[crown(0.006), cloth(k, 0.62, 1.6)], [flaps(), cloth('h23b', 0.62, 1.6)], [
      brim(0.055, 0.8),
      cloth('h23b', 0.62, 1.6),
    ]];
  }
  if (k === 'h24') {
    const [g, r] = bala();
    return [[g, cloth(k, 0.95, 1)], [r, plain(0.8)]];
  }
  if (k === 'h25') return [[muffs(), cloth(k, 1, 2)], [band(), cloth('h25b', 1, 2)]];
  return [];
}
const memo21 = memo(() => {
  const g = ring(
    K([[0.104, 0.128, 0.15, -0.004], [0.102, 0.125, 0.147, -0.004], [0.128, 0.104, 0.125, -0.004], [
      0.15,
      0.086,
      0.106,
      -0.004,
    ]]),
    44,
    0,
    1,
    5,
  );
  return g;
});
const visor = memo(() =>
  ring(K([[0.146, 0.081, 0.101], [0.143, 0.086, 0.106], [0.188, 0.087, 0.107, -0.005], [0.19, 0.083, 0.103, -0.005]]))
);
const flaps = memo(() => {
  const L = [];
  for (const s of [-1, 1]) {
    L.push(
      new THREE.SphereGeometry(0.052, 16, 12).scale(0.36, 1.45, 0.95).rotateZ(s * 0.05).translate(
        s * 0.087,
        HY + 0.1,
        -0.008,
      ),
    );
  }
  L.push(
    ring(
      K([[0.142, 0.092, 0.112, -0.006], [0.15, 0.097, 0.117, -0.006], [0.182, 0.097, 0.117, -0.006], [
        0.19,
        0.088,
        0.108,
        -0.006,
      ]]),
      44,
      0,
      1,
      3,
    ),
  );
  return merge(L);
});
const bala = memo(() => {
  const y = HY,
    g = loft([
      [y - 0.09, 0.07, 0.074, 0, -0.002],
      [y - 0.02, 0.066, 0.074, 0, 0.006],
      [y, 0.067, 0.08, 0, 0.012],
      [y + 0.05, 0.08, 0.1, 0, 0.012],
      [y + 0.12, 0.085, 0.107],
      [y + 0.19, 0.079, 0.1, 0, -0.005],
      [y + 0.232, 0.045, 0.058, 0, -0.008],
      [y + 0.242, 0.001, 0.001, 0, -0.008],
    ], 40),
    P = g.attributes.position,
    U = g.attributes.uv;
  for (let i = 0; i < P.count; i++) {
    U.setXY(i, clamp((P.getZ(i) + 0.112) / 0.225, 0.02, 0.98), clamp((P.getY(i) - y + 0.09) / 0.335, 0.01, 0.99));
  }
  const b = (r, x, yy, z, c, sx = 1, sy = 1, sz = 1) =>
      rgb(new THREE.SphereGeometry(r, 14, 10).scale(sx, sy, sz).translate(x, yy, z), c),
    L = [rgb(new THREE.SphereGeometry(0.018, 12, 10).scale(1, 1.3, 1).translate(0, y + 0.072, 0.106), '#8a6a1c')];
  for (const s of [-1, 1]) {
    L.push(
      b(0.026, s * 0.031, y + 0.119, 0.0835, '#b48b78', 1.15, 0.62, 0.72),
      b(0.012, s * 0.031, y + 0.119, 0.0945, '#e8e4dc', 1.15, 0.62, 0.72),
      b(0.0058, s * 0.031, y + 0.119, 0.1025, '#15110f', 1, 1, 0.5),
    );
  }
  return [g, merge(L)];
});
const muffs = memo(() =>
  merge(
    [-1, 1].map((s) =>
      new THREE.SphereGeometry(0.041, 20, 14).scale(0.42, 1, 1).translate(s * 0.094, HY + 0.108, -0.01)
    ),
  )
);
const band = memo(() =>
  grid(30, 2, (u, v) => {
    const a = (u - 0.5) * 3.3;
    return V(Math.sin(a) * 0.096, HY + 0.12 + Math.cos(a) * 0.128, -0.01 + (v - 0.5) * 0.028);
  })
);

// ── лицо ──
const form = memo(() => headForm(0));
const NOSE = (a, y) => 0.02 * Math.exp(-((a / 0.2) ** 2)) * Math.exp(-(((y - 0.072) / 0.032) ** 2));
const muzzle = memo(() =>
  grid(26, 10, (u, v) => {
    const a = (u - 0.5) * 2.5,
      b = Math.abs(a) / 1.25,
      y = lerp(0.004 + 0.03 * b * b, 0.099 - 0.03 * b, v),
      [x, z] = form()(a, y),
      e = 0.006 + NOSE(a, y) + 0.003 * Math.sin(v * Math.PI) - 0.004 * b ** 6;
    return V(x + Math.sin(a) * e, HY + y, z + Math.cos(a) * e);
  })
);
const loops = memo((c) => {
  const L = [];
  for (const s of [-1, 1]) {
    for (const [y0, y1] of [[0.07, 0.122], [0.034, 0.082]]) {
      const [x, z] = form()(s * 1.24, y0),
        p = new THREE.CatmullRomCurve3([
          V(x * 1.02, HY + y0, z),
          V(s * 0.082, HY + (y0 + y1) / 2 + 0.006, 0.012),
          V(s * 0.086, HY + y1, -0.012),
        ]);
      L.push(rgb(new THREE.TubeGeometry(p, 10, 0.0014, 5), c));
    }
  }
  return merge(L);
});
const specs = memo(() => {
  const L = [], g = '#caa24c', y = HY + 0.119, z = form()(0.32, 0.119)[1] + 0.017;
  for (const s of [-1, 1]) {
    L.push(
      new THREE.TorusGeometry(0.0225, 0.0011, 6, 30).scale(1.04, 0.95, 1).rotateY(s * 0.12).translate(s * 0.0315, y, z),
    );
    L.push(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          V(s * 0.0545, y + 0.004, z - 0.004),
          V(s * 0.072, y + 0.005, z - 0.02),
          V(s * 0.0825, y + 0.004, 0.01),
          V(s * 0.083, y - 0.004, -0.022),
          V(s * 0.08, y - 0.022, -0.03),
        ]),
        20,
        0.0013,
        5,
      ),
    );
  }
  L.push(
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        V(-0.0095, y + 0.004, z + 0.001),
        V(0, y + 0.0085, z + 0.004),
        V(0.0095, y + 0.004, z + 0.001),
      ]),
      8,
      0.0012,
      5,
    ),
  );
  return rgb(merge(L), g);
});
const lens = memo(() =>
    merge(
      [-1, 1].map((s) =>
        new THREE.CircleGeometry(0.0218, 24).scale(1.04, 0.95, 1).rotateY(s * 0.12).translate(
          s * 0.0315,
          HY + 0.119,
          form()(0.32, 0.119)[1] + 0.017,
        )
      ),
    )
  ),
  lensM = memo(() =>
    new THREE.MeshPhysicalMaterial({
      color: '#dfe8ea',
      transparent: true,
      opacity: 0.14,
      roughness: 0.04,
      metalness: 0,
      clearcoat: 1,
      depthWrite: false,
    })
  );
const face = (
  k,
) => (k === 'f1'
  ? [[specs(), plain(0.28, 1)], [lens(), lensM()]]
  : [[muzzle(), cloth(k, 0.92, 1)], [loops('#17181a'), plain(0.9)]]);

// ── шея и грудь ── координаты корпуса: y 0 на поясе, pad: толщина куртки
const front = memo((x, y, pad) => {
  let z = 0.32;
  for (let i = 0; i < 50; i++) {
    const d = hoodie(x, y + 0.98, z);
    z -= d * 0.8;
    if (d < 0.0006) break;
  }
  return Math.max(z, 0.05) + pad;
});
const around = memo((a, y, pad) => {
  let r = 0.42;
  const s = Math.sin(a), c = Math.cos(a);
  for (let i = 0; i < 60; i++) {
    const d = torsoSdf(s * r, y + 0.98, c * r);
    r -= d * 0.8;
    if (d < 0.0006) break;
  }
  return V(s * (r + pad), y, c * (r + pad));
});
const wrap = memo((pad) => {
  const N = 48, M = 12;
  return grid(N, M, (u, v) => {
    const a = u * Math.PI * 2 - Math.PI,
      b = v * Math.PI * 2,
      r = 0.03 + 0.004 * Math.sin(a * 5) + 0.003 * Math.sin(a * 9 + 1),
      f = Math.cos(a),
      R1 = 0.09 + pad * 0.5,
      R2 = 0.086 + pad * 0.5,
      y = 0.482 - f * 0.02;
    return V(Math.sin(a) * (R1 + Math.cos(b) * r), y + Math.sin(b) * r * 1.35, f * (R2 + Math.cos(b) * r) + 0.004);
  });
});
const tail = (s, x0, len, w, pad, up) =>
  grid(8, 26, (u, v) => {
    const t = 1 - v,
      y = lerp(0.47, 0.47 - len, t),
      x = x0 * s + (u - 0.5) * w + s * 0.018 * t + Math.sin(t * 5 + s) * 0.004,
      z = y > 0.42
        ? lerp(front(+x.toFixed(2), 0.42, pad), 0.118 + pad * 0.5, (y - 0.42) / 0.05)
        : front(+x.toFixed(2), +y.toFixed(2), pad);
    return V(x, y, z + 0.012 + up + Math.sin(u * 9.4 + t * 4) * 0.0035);
  });
const scarf = memo((pad, fringe) => {
  const a = wrap(pad).clone(), U = a.attributes.uv;
  for (let i = 0; i < U.count; i++) U.setXY(i, U.getY(i) * 2, U.getX(i) * 2.4);
  const L = [a, tail(1, 0.045, 0.45, 0.115, pad, 0), tail(-1, 0.03, 0.36, 0.115, pad, 0.01)];
  if (fringe) {
    for (const [s, x0, len, up] of [[1, 0.045, 0.45, 0], [-1, 0.03, 0.36, 0.01]]) {
      for (let i = 0; i < 16; i++) {
        const x = x0 * s + (i / 15 - 0.5) * 0.112 + s * 0.018,
          y = 0.47 - len,
          z = front(+x.toFixed(2), +y.toFixed(2), pad) + 0.012 + up;
        L.push(grid(1, 2, (u, v) =>
          V(
            x + (u - 0.5) * 0.004 + Math.sin(i * 7) * 0.003 * (1 - v),
            y - (1 - v) * (0.032 + 0.006 * Math.sin(i * 3)),
            z + Math.sin(i * 5) * 0.002,
          )));
      }
    }
  }
  return merge(L);
});
const collar = memo((pad) => {
  const g = ring(
      [
        [0.445, 0.1 + pad * 0.6, 0.095 + pad * 0.6, 0, -0.002],
        [0.475, 0.088 + pad * 0.3, 0.086 + pad * 0.3, 0, -0.003],
        [0.512, 0.079, 0.082, 0, -0.006],
        [0.516, 0.074, 0.077, 0, -0.006],
      ],
      48,
      0,
      1,
      2,
    ),
    P = g.attributes.position;
  for (let i = 0; i < 49; i++) {
    const x = P.getX(i), k = Math.max(0, 1 - Math.abs(x) / 0.085) * (P.getZ(i) > 0 ? 1 : 0);
    if (k) {
      const y = 0.445 - k * 0.09;
      P.setY(i, y);
      P.setZ(i, Math.max(P.getZ(i), front(+x.toFixed(2), +y.toFixed(2), pad) + 0.008));
    }
  }
  g.computeVertexNormals();
  return g;
});
const neckPath = memo((low, pad) => {
  const L = [V(0, 0.5, -0.07 - pad * 0.4)],
    f = (x, y) => front(+x.toFixed(2), +y.toFixed(2), pad) + 0.004,
    half = [[0.062, 0.492, -0.045], [0.088, 0.478, 0.012], [0.08, 0.44, null], [0.055, lerp(0.42, low, 0.45), null], [
      0.025,
      lerp(0.42, low, 0.82),
      null,
    ]];
  const R = half.map(([x, y, z]) => V(x + (z === null ? 0 : pad * 0.4), y, z ?? f(x, y)));
  L.push(...R, V(0, low, f(0, low)), ...R.map((p) => V(-p.x, p.y, p.z)).reverse());
  return new THREE.CatmullRomCurve3(L, true, 'centripetal');
});
const links = (path, step, r, w) => {
  const len = path.getLength(),
    n = Math.round(len / step),
    L = [],
    Q = new THREE.Quaternion(),
    M = new THREE.Matrix4(),
    X = V(1, 0, 0);
  for (let i = 0; i < n; i++) {
    const p = path.getPointAt(i / n), t = path.getTangentAt(i / n);
    Q.setFromUnitVectors(X, t);
    const g = new THREE.TorusGeometry(r, w, LITE ? 4 : 5, LITE ? 7 : 9).scale(1.35, 0.9, 1).rotateX(
      i % 2 ? Math.PI / 2 : 0.2,
    );
    L.push(g.applyMatrix4(M.compose(p, Q, V(1, 1, 1))));
  }
  return merge(L);
};
const cap = (a, b, r) => {
  const d = b.clone().sub(a), g = new THREE.CapsuleGeometry(r, d.length(), 3, 7);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()));
  return g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
};
const bones = () => {
  const L = [
    new THREE.SphereGeometry(0.0085, 10, 8).scale(0.9, 1.1, 0.95).translate(0, 0, 0),
    new THREE.SphereGeometry(0.006, 8, 6).translate(0, -0.008, 0.002),
    cap(V(0, -0.013, 0), V(0, -0.044, 0), 0.0017),
  ];
  for (let i = 0; i < 4; i++) {
    L.push(
      new THREE.TorusGeometry(0.0092 - i * 0.0008, 0.0011, 4, 12).rotateX(Math.PI / 2).scale(1, 1, 0.6).translate(
        0,
        -0.018 - i * 0.0052,
        0,
      ),
    );
  }
  L.push(new THREE.SphereGeometry(0.0075, 8, 6).scale(1.1, 0.6, 0.5).translate(0, -0.046, 0));
  for (const s of [-1, 1]) {
    L.push(
      cap(V(s * 0.004, -0.0165, 0), V(s * 0.013, -0.0165, 0), 0.0013),
      cap(V(s * 0.013, -0.017, 0), V(s * 0.0165, -0.006, 0), 0.0014),
      cap(V(s * 0.0165, -0.006, 0), V(s * 0.0185, 0.008, 0), 0.0013),
      cap(V(s * 0.005, -0.049, 0), V(s * 0.0055, -0.069, 0), 0.0018),
      cap(V(s * 0.0055, -0.071, 0), V(s * 0.005, -0.091, 0), 0.0015),
      new THREE.SphereGeometry(0.003, 6, 5).scale(1, 0.6, 1.7).translate(s * 0.005, -0.094, 0.002),
    );
  }
  return merge(L);
};
const fist = () => {
  const L = [
    new THREE.CylinderGeometry(0.0085, 0.0105, 0.022, 12).translate(0, 0, 0),
    new THREE.TorusGeometry(0.01, 0.0016, 5, 14).rotateX(Math.PI / 2).translate(0, -0.011, 0),
    new THREE.TorusGeometry(0.0088, 0.0014, 5, 14).rotateX(Math.PI / 2).translate(0, 0.009, 0),
    new THREE.SphereGeometry(0.0115, 12, 9).scale(1.05, 1, 0.85).translate(0, -0.021, 0),
  ];
  for (let i = 0; i < 4; i++) {
    L.push(cap(V(-0.0085 + i * 0.0057, -0.018, 0.0095), V(-0.0085 + i * 0.0057, -0.0275, 0.008), 0.0029));
  }
  return merge(L);
};
const neck = memo((k, pad) => {
  if (k === 'n1' || k === 'n2') return [[scarf(pad, k === 'n1'), cloth(k, 1, 1)]];
  if (k === 'n3') return [[collar(pad), cloth(k, 0.95, 1.5)]];
  if (k === 'n6') {
    const p = neckPath(0.2, pad),
      z = front(0, 0.16, pad) + 0.012,
      hex = new THREE.TorusGeometry(0.031, 0.0065, 4, 6).rotateZ(Math.PI / 6).translate(0, 0.165, z);
    return [[rgb(new THREE.TubeGeometry(p, 90, 0.0035, 5, true), '#141416'), plain(0.85)], [
      merge(
        [hex, new THREE.TorusGeometry(0.025, 0.0022, 6, 28).translate(0, 0.165, z + 0.003)].map((g) =>
          rgb(g, '#cfd3d8')
        ),
      ),
      plain(0.22, 1),
    ], [glass(z), lensM()]];
  }
  const low = { n4: 0.2, n5: 0.29, n7: 0.42 }[k],
    p = neckPath(low, pad),
    r = { n4: 0.0036, n5: 0.0034, n7: 0.0072 }[k],
    L = [links(p, r * 2.05, r, r * 0.3)],
    z = front(0, +(low - 0.03).toFixed(2), pad) + 0.012;
  if (k === 'n4') L.push(bones().scale(1.25, 1.25, 1.25).translate(0, low - 0.014, z));
  if (k === 'n5') L.push(fist().scale(1.3, 1.3, 1.3).translate(0, low - 0.018, z + 0.006));
  if (k === 'n7') L.push(new THREE.TorusGeometry(0.017, 0.0032, 8, 26).translate(0, low - 0.018, z));
  return [[rgb(merge(L), k === 'n7' ? '#b9bcc0' : '#d2d5d9'), plain(0.27, 1)]];
});
const glass = (z) => new THREE.CircleGeometry(0.025, 24).translate(0, 0.165, z + 0.002);

// ── руки ── перчатка: та же кисть, чуть толще
const GLOVE = { g1: '#2b2c30', g2: '#151b2b', g3: '#3a3218' };
const puff = memo((id, src) => {
  const g = src().clone(), P = g.attributes.position, N = g.attributes.normal, U = new Float32Array(P.count * 2);
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
    U[i * 2] = (x + z) * 7 + 0.5;
    U[i * 2 + 1] = y * 8;
    P.setXYZ(i, x + N.getX(i) * 0.0055, y + N.getY(i) * 0.0045, z + N.getZ(i) * 0.0055);
  }
  g.setAttribute('uv', new THREE.BufferAttribute(U, 2));
  return g;
});
export const gloveOf = (k, id, src) => (k === 'g4' ? null : [puff(id, src), gloveM(k)]);
const gloveM = memo((k) => {
  const t = pic(k);
  return new THREE.MeshStandardMaterial({
    map: k === 'g3' ? t : null,
    color: k === 'g3' ? '#fff' : GLOVE[k],
    bumpMap: t,
    bumpScale: 1.5,
    roughness: 0.93,
  });
});
const wristR = memo((y) => {
  let r = 0.2;
  for (let i = 0; i < 50; i++) {
    const d = cuff(r, y, 0);
    r -= d * 0.8;
    if (d < 0.0006) break;
  }
  return Math.max(r, 0.034);
});
const gauntlet = memo((bare) => {
  const R = (y) => (bare ? 0.036 + Math.max(0, y + 0.25) * 0.11 : wristR(+y.toFixed(2)) + 0.004),
    S = [-0.25, -0.2, -0.15, -0.1, -0.06].map((y) => [y, R(y), R(y)]),
    a = ring(S, 26, 0, 1, 2),
    L = [];
  for (let j = 0; j < 6; j++) {
    for (let i = 0; i < 9; i++) {
      const y = -0.238 + j * 0.032,
        b = ((i + (j % 2) / 2) / 9) * 6.2832,
        r = R(y),
        g = new THREE.ConeGeometry(0.0058, 0.022, 7).translate(0, 0.011, 0).rotateX(Math.PI / 2).rotateY(b).translate(
          Math.sin(b) * r,
          y,
          Math.cos(b) * r,
        );
      L.push(g);
    }
  }
  for (const y of [-0.247, -0.064]) {
    L.push(new THREE.TorusGeometry(R(y) + 0.001, 0.0028, 6, 30).rotateX(Math.PI / 2).translate(0, y, 0));
  }
  return [a, rgb(merge(L), '#c4c8cd')];
});

// ── сумки ── силуэт снят с фото построчно
const cushion = memo((k, H, T) => {
  const Q = BAGS[k],
    at = (v, i) => {
      const q = clamp((1 - v) * 11, 0, 10.999), j = Math.floor(q);
      return lerp(Q[j][i], Q[j + 1][i], q - j) * H;
    },
    side = (d) =>
      grid(18, 16, (u, v) => {
        const a = at(v, 0),
          b = at(v, 1),
          e = (1 - Math.abs(2 * u - 1) ** 3.2) ** 0.55 * (1 - Math.abs(2 * v - 1) ** 6) ** 0.5;
        return V(lerp(a, b, u), (v - 0.5) * H, d * T * (0.12 + 0.88 * e) * (d > 0 ? 1 : 0.45));
      }),
    f = side(1),
    b = side(-1),
    rim = grid(48, 1, (u, v) => {
      const t = u * 4, q = t < 1 ? [t, 0] : t < 2 ? [1, t - 1] : t < 3 ? [3 - t, 1] : [0, 4 - t];
      return V(lerp(at(q[1], 0), at(q[1], 1), q[0]), (q[1] - 0.5) * H, T * (v ? 0.12 : -0.054));
    });
  const U = rim.attributes.uv;
  for (let i = 0; i < U.count; i++) U.setXY(i, 0.08 + 0.84 * Math.abs(((U.getX(i) * 4) % 2) - 1), 0.12);
  return merge([f, b, rim]);
});
const belt = (P, w, nrm, c, closed = false) => {
  const path = new THREE.CatmullRomCurve3(P, closed, 'centripetal'), n = closed ? 70 : 36;
  return rgb(
    grid(2, n, (u, v) => {
      const p = path.getPointAt(v), t = path.getTangentAt(v), o = nrm(p).normalize(), s = o.cross(t).normalize();
      return p.addScaledVector(s, (u - 0.5) * w);
    }),
    c,
  );
};
const out = (p) => V(p.x, 0, p.z), OUT = (p) => (p.y > 0.42 ? V(p.x * 0.35, 1, p.z * 0.4) : out(p));
const PACK = { b1: [0.42, 0.13, '#4c4a31'], b2: [0.38, 0.075, '#6b3524'], b4: [0.44, 0.11, '#161a2a'] },
  SIDE = {
    b3: [0.25, 0.055, '#121314', 1.05],
    b5: [0.24, 0.06, '#39342f', 1.0],
    b6: [0.34, 0.05, '#5d6131', 1.75],
    b7: [0.36, 0.03, '#c9c79a', 1.75],
    b8: [0.25, 0.07, '#a3201c', 1.0],
  };
const bag = memo((k, pad) => {
  if (PACK[k]) {
    const [H, T, c] = PACK[k], y = 0.24, z = around(Math.PI, 0.26, pad).z, L = [];
    for (const s of [-1, 1]) {
      const P = [
        V(s * 0.075, 0.41, z - 0.01),
        V(s * 0.09, 0.475 + pad * 0.6, -0.045),
        V(s * 0.095, 0.468 + pad * 0.6, 0.02),
      ];
      for (const [x, yy] of [[0.1, 0.4], [0.112, 0.31], [0.13, 0.22]]) P.push(V(s * x, yy, front(x, yy, pad) + 0.004));
      P.push(around(s * 1.5, 0.15, pad + 0.006), V(s * 0.12, 0.1, z - 0.005));
      L.push(belt(P, 0.034, OUT, c));
    }
    const g = cushion(k, H, T).clone().rotateY(Math.PI).translate(0, y, z - T * 0.45 - 0.004);
    return [[g, cloth(k, k === 'b1' ? 0.92 : 0.5, 1)], [merge(L), plain(0.9)]];
  }
  const [H, T, c, a] = SIDE[k], low = -0.05, P = [];
  for (let i = 0; i < 26; i++) {
    const b = (i / 26) * 6.2832, x = Math.sin(b - (a - 1.57) * 0.6), y = 0.2 - x * 0.25;
    P.push(around(+b.toFixed(3), +(y > 0.4 ? 0.4 + (y - 0.4) * 0.9 : y).toFixed(3), pad + 0.006));
  }
  const q = around(a, low + 0.02, pad),
    g = cushion(k, H, T).clone().rotateY(a).translate(
      q.x + Math.sin(a) * T * 0.5,
      low - H * 0.28,
      q.z + Math.cos(a) * T * 0.5,
    );
  return [[g, cloth(k, { b3: 0.3, b8: 0.45, b7: 0.6 }[k] || 0.9, 1)], [belt(P, 0.03, out, c, true), plain(0.85)]];
});

export const HATBASE = (k) => (k === 'h24' ? 'bala' : k === 'h22' || k === 'h25' ? 'none' : 'bald');
// надеваем: head и body кости, coat: толщина верха
export function putOn(
  { head, body, el, mesh },
  { hat: h, neck: n, face: f, hand, bag: b },
  { coat = 0, bare = false, masked = false } = {},
) {
  const put = (L, p) => {
    for (const [g, m] of L) {
      const q = mesh(g, m, p);
      q.castShadow = false;
    }
  };
  if (h) put(hat(h), head);
  if (f && !masked) put(face(f), head);
  if (n) put(neck(n, coat), body);
  if (b) put(bag(b, coat), body);
  if (hand === 'g4') {
    const [a, s] = gauntlet(bare);
    put([[a, cloth('g4', 0.5, 1.5)], [s, plain(0.3, 1)]], el);
  }
}
