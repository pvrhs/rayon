import * as THREE from 'three';
import { canvas, clamp, lerp, rng, smooth, thin, tileNoise } from '../core/utils.js';

// Тело чувака лепится как из глины: формула расстояния до поверхности, по ней сетка, складки и мягкие веса костей.
// Поза лепки: руки разведены на TH, ноги на TL. Всё в метрах, пол y = 0, лицом в +Z.
export const TH = 0.55;
export const TL = 0.05;
export const SH = [0.2, 1.378, -0.008];
export const HIP = [0.098, 0.95, 0];
const S1 = Math.sin(TH), C1 = Math.cos(TH), S2 = Math.sin(TL), C2 = Math.cos(TL);
export const smin = (a, b, k) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
const NZ = (() => {
  const r = rng(9090), a = new Float32Array(32768);
  for (let i = 0; i < 32768; i++) a[i] = r();
  return a;
})();
const noise = (x, y, z) => {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
  let a = x - X, b = y - Y, c = z - Z;
  a = a * a * (3 - 2 * a);
  b = b * b * (3 - 2 * b);
  c = c * c * (3 - 2 * c);
  const i = X & 31,
    i1 = (X + 1) & 31,
    j = (Y & 31) << 5,
    j1 = ((Y + 1) & 31) << 5,
    k = (Z & 31) << 10,
    k1 = ((Z + 1) & 31) << 10;
  const p = NZ[i + j + k] + (NZ[i1 + j + k] - NZ[i + j + k]) * a,
    q = NZ[i + j1 + k] + (NZ[i1 + j1 + k] - NZ[i + j1 + k]) * a,
    u = NZ[i + j + k1] + (NZ[i1 + j + k1] - NZ[i + j + k1]) * a,
    v = NZ[i + j1 + k1] + (NZ[i1 + j1 + k1] - NZ[i + j1 + k1]) * a;
  return (p + (q - p) * b) * (1 - c) + (u + (v - u) * b) * c;
};
export const ridge = (x, y, z) => {
  const n = 1 - Math.abs(2 * noise(x, y, z) - 1);
  return n * n - 0.42;
}; // складка: острый гребень, мягкая впадина
export const tab = (T, x, k = 1) => {
  if (x <= T[0][0]) return T[0][k];
  for (let i = 1; i < T.length; i++) {
    if (x <= T[i][0]) {
      const t = (x - T[i - 1][0]) / (T[i][0] - T[i - 1][0]);
      return lerp(T[i - 1][k], T[i][k], t * t * (3 - 2 * t));
    }
  }
  return T[T.length - 1][k];
};
export const ell = (x, z, a, b) => {
  const q = Math.hypot(x / a, z / b), g = Math.hypot(x / a / a, z / b / b);
  return g < 1e-6 ? -Math.min(a, b) : (q * (q - 1)) / g;
};
export const seg = (x, y, z, A, B, r0, r1) => {
  const dx = B[0] - A[0],
    dy = B[1] - A[1],
    dz = B[2] - A[2],
    t = clamp(((x - A[0]) * dx + (y - A[1]) * dy + (z - A[2]) * dz) / (dx * dx + dy * dy + dz * dz), 0, 1);
  return Math.hypot(x - A[0] - dx * t, y - A[1] - dy * t, z - A[2] - dz * t) - r0 - (r1 - r0) * t;
};
const rbox = (x, y, z, a, b, c, r) => {
  const X = Math.abs(x) - a + r, Y = Math.abs(y) - b + r, Z = Math.abs(z) - c + r;
  return Math.hypot(Math.max(X, 0), Math.max(Y, 0), Math.max(Z, 0)) + Math.min(0, Math.max(X, Y, Z)) - r;
};

// ── худи ──
const TORSO = [
  [0.84, 0.186, 0.138, 0],
  [0.885, 0.19, 0.142, 0],
  [0.905, 0.206, 0.156, 0.002],
  [0.96, 0.217, 0.164, 0.004],
  [1.06, 0.212, 0.157, 0.004],
  [1.18, 0.208, 0.15, 0.002],
  [1.29, 0.204, 0.146, 0],
  [1.36, 0.186, 0.128, -0.006],
  [1.41, 0.148, 0.106, -0.014],
  [1.45, 0.106, 0.094, -0.018],
  [1.49, 0.082, 0.086, -0.018],
];
const ARM = [[0, 0.073], [0.1, 0.071], [0.2, 0.064], [0.3, 0.06], [0.4, 0.056], [0.465, 0.059], [0.5, 0.055], [
  0.517,
  0.043,
], [0.565, 0.041]];
export const armT = (x, y) => (x - SH[0]) * S1 - (y - SH[1]) * C1;
function torso(x, y, z) {
  const cz = tab(TORSO, y, 3);
  let d = ell(x, z - cz, tab(TORSO, y, 1), tab(TORSO, y, 2));
  if (d > 0.09) return d;
  const w = smooth(1.42, 1.3, y) * smooth(0.9, 0.93, y),
    a = 0.0045 + 0.0085 * Math.exp(-(((y - 0.965) / 0.05) ** 2)) + 0.003 * Math.exp(-(((y - 1.27) / 0.06) ** 2));
  d -= w * a * (ridge(x * 5 + 3, y * 24 + Math.abs(x) * 9, z * 6 + 9) + 0.5 * ridge(x * 11 + 7, y * 9 - x * 7, z * 11));
  if (z > 0) {
    d -= 0.005 * smooth(0.035, 0.05, Math.abs(x)) * smooth(0.215, 0.19, Math.abs(x)) * smooth(0.905, 0.925, y) *
      smooth(1.075, 1.06, y); // карманы
  }
  return d;
}
function sleeve(x, y, z) {
  const t = armT(x, y), u = (x - SH[0]) * C1 + (y - SH[1]) * S1, v = z - SH[2];
  if (t < 0) return Math.hypot(t, u, v) - 0.073;
  let d = Math.hypot(u, v * 0.96) - tab(ARM, t);
  if (d < 0.07) {
    const q = Math.atan2(v, u),
      a = 0.0035 + 0.008 * Math.exp(-(((t - 0.31) / 0.065) ** 2)) + 0.008 * Math.exp(-(((t - 0.455) / 0.04) ** 2));
    d -= smooth(0.03, 0.12, t) * smooth(0.52, 0.5, t) * a *
      ridge(t * 25 + Math.sin(q) * 1.1, Math.cos(q) * 1.5 + 5, Math.sin(q) * 1.5 + 5);
  }
  return Math.max(d, t - 0.566);
}
function hood(x, y, z) {
  // ворот капюшона вокруг шеи и мешок за спиной
  const X = x,
    Z = z + 0.012,
    a = Math.atan2(X, Z),
    k = Math.cos(a),
    yc = 1.476 - 0.026 * k - (k > 0 ? 0.02 * k ** 8 : 0),
    R = ell(X, Z, 0.106, 0.108),
    h = 0.02 + 0.016 * (1 - k) * 0.5;
  let d = Math.hypot(Math.max(Math.abs(y - yc) - h, 0), R) - 0.0165 - 0.004 * ridge(a * 2.2 + 4, y * 22, 3);
  const bag = (() => {
    const p = x / 0.128,
      q = (y - 1.41) / 0.1,
      r = (z + 0.122) / 0.058,
      l = Math.hypot(p, q, r),
      g = Math.hypot(p / 0.128, q / 0.1, r / 0.056);
    return g < 1e-6 ? -0.05 : (l * (l - 1)) / g;
  })();
  d = smin(d, bag - 0.007 * ridge(x * 8 + 2, y * 15 + Math.abs(x) * 12, 7), 0.035);
  return d;
}
export function hoodie(X, y, z) {
  const x = Math.abs(X), t = torso(X, y, z);
  let d = Math.max(t, 0.846 - y, y - 1.468);
  if (y > 1.35) d = smin(d, seg(x, y, z, [0.05, 1.45, -0.02], [0.175, 1.4, -0.012], 0.044, 0.058), 0.05);
  d = smin(d, sleeve(x, y, z), 0.055);
  if (y > 1.28) {
    d = smin(d, hood(X, y, z), 0.022);
    d = Math.max(d, Math.min(0.071 - Math.hypot(x, (z + 0.01) * 0.95), y - 1.445));
    if (y > 1.56) d = Math.max(d, y - 1.575);
  }
  return d;
}
// капюшон на голове: мягкая оболочка с вырезом под лицо, в осях головы
const ball3 = (x, y, z, a, b, c) => {
  const l = Math.hypot(x / a, y / b, z / c), g = Math.hypot(x / a / a, y / b / b, z / c / c);
  return g < 1e-6 ? -Math.min(a, b, c) : (l * (l - 1)) / g;
};
export function hoodUp(x, y, z) {
  const Y = y - 0.2,
    Z = z + 0.022,
    k = 1 + 0.16 * smooth(0.02, -0.2, Y),
    o = ball3(x, Y * (Y < 0 ? 0.62 : 1), Z, 0.112 * k, 0.142, 0.132 * k) -
      0.0045 * ridge(x * 9 + 4, y * 13 + Math.abs(x) * 9, z * 8 + 2) -
      0.006 * Math.exp(-((x / 0.008) ** 2)) * (Z < 0 ? 1 : 0.4);
  const inn = ball3(x, Y * (Y < 0 ? 0.62 : 1), Z, 0.112 * k - 0.015, 0.127, 0.132 * k - 0.015),
    face = ball3(x, y - 0.168, z - 0.145, 0.077, 0.118, 0.115);
  return Math.max(-smin(-o, inn, 0.01), -face, -0.062 - y);
}
// ── карго ──
// ── куртка: свободнее худи, манжеты без резинки, капюшон или стойка, короткая или парка до бедра, стёганая ──
const JT = [
    [0.86, 0.212, 0.162, 0.003],
    [0.96, 0.214, 0.164, 0.004],
    [1.06, 0.214, 0.16, 0.004],
    [1.18, 0.212, 0.154, 0.002],
    [1.29, 0.207, 0.149, 0],
    [1.36, 0.189, 0.131, -0.006],
    [1.41, 0.151, 0.109, -0.014],
    [1.45, 0.109, 0.097, -0.018],
    [1.49, 0.085, 0.089, -0.018],
  ],
  JS = [[0.78, 0.21, 0.161, 0.002], ...JT],
  JL = [[0.6, 0.236, 0.186, 0.004], [0.75, 0.223, 0.173, 0.003], ...JT];
const ARMJ = [[0, 0.069], [0.06, 0.0745], [0.12, 0.0765], [0.2, 0.072], [0.3, 0.068], [0.4, 0.064], [0.49, 0.062], [
  0.55,
  0.059,
]];
export const HEM = (long) => (long ? 0.62 : 0.8);
const jTorso = (x, y, z, long, quilt) => {
  const T = long ? JL : JS;
  let d = ell(x, z - tab(T, y, 3), tab(T, y, 1), tab(T, y, 2));
  if (d > 0.09) return d;
  const w = smooth(1.42, 1.3, y);
  d -= w * 0.0055 *
    (ridge(x * 6 + 3, y * 9 + Math.abs(x) * 6, z * 6 + 9) + 0.6 * ridge(x * 13 + 7, y * 16 - x * 7, z * 12));
  if (quilt) d -= w * 0.011 * (Math.sqrt(Math.abs(Math.sin((y - HEM(long)) * Math.PI * 10))) - 0.45);
  return d;
};
const jSleeve = (x, y, z, quilt) => {
  const t = armT(x, y), u = (x - SH[0]) * C1 + (y - SH[1]) * S1, v = z - SH[2];
  if (t < 0) return Math.hypot(t, u, v) - 0.069;
  let d = Math.hypot(u, v * 0.96) - tab(ARMJ, t);
  if (d < 0.07) {
    const q = Math.atan2(v, u), a = 0.004 + 0.007 * Math.exp(-(((t - 0.31) / 0.07) ** 2));
    d -= smooth(0.03, 0.12, t) * a * ridge(t * 22 + Math.sin(q) * 1.1, Math.cos(q) * 1.5 + 5, Math.sin(q) * 1.5 + 5);
    if (quilt) d -= smooth(0.02, 0.1, t) * 0.009 * (Math.sqrt(Math.abs(Math.sin(t * Math.PI * 10.5))) - 0.45);
  }
  return Math.max(d, t - 0.55, 0.012 - Math.min(0.05 - Math.hypot(u, v), 0.56 - t) - 0.02);
};
export const jacketOf = (long, collar, quilt) => (X, y, z) => {
  const x = Math.abs(X), hem = HEM(long);
  let d = Math.max(jTorso(X, y, z, long, quilt), hem - y, y - 1.468);
  if (y < hem + 0.05) d = Math.max(d, Math.min(hem + 0.03 - y, 0.012 - jTorso(X, y, z, long, false) - 0.026));
  if (y > 1.35) d = smin(d, seg(x, y, z, [0.05, 1.45, -0.02], [0.174, 1.394, -0.012], 0.046, 0.054), 0.05);
  d = smin(d, jSleeve(x, y, z, quilt), 0.034);
  if (y > 1.28) {
    if (collar) {
      const R = ell(X, z + 0.014, 0.09, 0.094);
      d = smin(
        d,
        Math.hypot(Math.max(Math.abs(y - 1.468 + 0.012 * Math.cos(Math.atan2(X, z + 0.012))) - 0.034, 0), R) - 0.0115,
        0.018,
      );
    } else d = smin(d, hood(X, y, z), 0.022);
    d = Math.max(d, Math.min(0.071 - Math.hypot(x, (z + 0.01) * 0.95), y - 1.445));
  }
  return d;
};
// футболка и лонгслив: прямые, рукав до середины плеча или до кисти; голая рука под рукавом
const ARMT = [[0, 0.066], [0.06, 0.0715], [0.14, 0.076], [0.25, 0.083]],
  ARML = [[0, 0.066], [0.06, 0.071], [0.12, 0.069], [0.25, 0.062], [0.4, 0.056], [0.5, 0.052], [0.53, 0.046], [
    0.56,
    0.044,
  ]],
  ARMN = [[0, 0.05], [0.12, 0.049], [0.22, 0.044], [0.3, 0.039], [0.37, 0.041], [0.46, 0.034], [0.518, 0.0305], [
    0.545,
    0.024,
  ]];
export const teeOf = (long) => (X, y, z) => {
  const x = Math.abs(X);
  let d = Math.max(
    jTorso(X, y, z, false, false) + 0.007 * smooth(0.85, 1, y) - 0.004 * smooth(0.95, 0.8, y),
    0.815 - y,
    y - 1.462,
  );
  if (y > 1.33) d = smin(d, seg(x, y, z, [0.05, 1.445, -0.02], [0.172, 1.388, -0.012], 0.04, 0.05), 0.05);
  const t = armT(x, y), u = (x - SH[0]) * C1 + (y - SH[1]) * S1, v = z - SH[2], end = long ? 0.55 : 0.245;
  let s = t < 0 ? Math.hypot(t, u, v) - 0.066 : Math.hypot(u, v * 0.94) - tab(long ? ARML : ARMT, t);
  if (s < 0.07 && t > 0) {
    const q = Math.atan2(v, u);
    s -= smooth(0.03, 0.12, t) * 0.0045 *
      ridge(t * 24 + Math.sin(q) * 1.1, Math.cos(q) * 1.5 + 5, Math.sin(q) * 1.5 + 5);
  }
  s = Math.max(s, t - end);
  if (!long) s = Math.max(s, Math.min(0.068 - Math.hypot(u, v), t - end + 0.05));
  d = smin(d, s, 0.03);
  if (y > 1.4) {
    d = smin(
      d,
      Math.hypot(
        Math.max(Math.abs(y - 1.452 + 0.016 * Math.cos(Math.atan2(X, z + 0.012))) - 0.008, 0),
        ell(X, z + 0.014, 0.086, 0.088),
      ) - 0.007,
      0.01,
    );
    d = Math.max(d, Math.min(0.071 - Math.hypot(x, (z + 0.01) * 0.95), y - 1.43));
  }
  return d;
};
export const bareArm = (X, y, z) => {
  const x = Math.abs(X), t = armT(x, y), u = (x - SH[0]) * C1 + (y - SH[1]) * S1, v = z - SH[2];
  return Math.max(
    Math.hypot(u - 0.02 * smooth(0.08, 0.3, t), v * (1 - 0.22 * smooth(0.38, 0.5, t))) - tab(ARMN, t),
    t - 0.545,
    0.1 - t,
  );
};
export const bareW = (X, y) => {
  const s = X < 0 ? 0 : 1, e = smooth(0.245, 0.365, armT(Math.abs(X), y));
  return [[2 + s, 1 - e], [4 + s, e]];
};
export const jacketW = (long, tee) => (X, y, z) => {
  const x = Math.abs(X),
    s = X < 0 ? 0 : 1,
    a = smooth(-0.035, 0.04, torso(X, y, z) - sleeve(x, y, z)) * smooth(-0.08, 0.06, armT(x, y)),
    e = smooth(0.245, 0.365, armT(x, y)),
    b = 1 - a,
    l = long ? smooth(0.88, 0.62, y) * 0.62 * b : tee ? smooth(0.96, 0.82, y) * 0.4 * b : 0,
    r = smooth(0.96, 0.82, y) * 0.55 * (b - l),
    k = smooth(-0.06, 0.06, X);
  return [[2 + s, a * (1 - e)], [4 + s, a * e], [0, r], [6, l * (1 - k)], [7, l * k], [1, b - l - r]];
};
export const legT = (x, y) => (x - HIP[0]) * S2 - (y - HIP[1]) * C2;
const LEG = [
  [-0.06, 0.09, 0.1],
  [0.04, 0.1, 0.116],
  [0.16, 0.097, 0.106],
  [0.3, 0.087, 0.094],
  [0.45, 0.079, 0.088],
  [0.6, 0.08, 0.09],
  [0.75, 0.083, 0.094],
  [0.86, 0.088, 0.1],
  [0.905, 0.086, 0.099],
];
const HIPS = [[0.8, 0.17, 0.12, -0.006], [0.88, 0.183, 0.138, -0.01], [0.95, 0.172, 0.13, -0.008], [
  1.04,
  0.158,
  0.115,
  0,
]];
export const jeans = (X, y, z) => pants(X, y, z, false);
export function pants(X, y, z, cargo = true) {
  const x = Math.abs(X), t = legT(x, y), u = (x - HIP[0]) * C2 + (y - HIP[1]) * S2, s = X < 0 ? 11 : 0;
  let d = ell(u, z - tab([[0, 0], [0.3, 0.004], [0.6, -0.008], [0.9, 0]], t), tab(LEG, t, 1), tab(LEG, t, 2));
  if (d < 0.08) {
    const q = Math.atan2(z, u),
      a = 0.004 + 0.006 * Math.exp(-(((t - 0.44) / 0.09) ** 2)) + 0.0135 * smooth(0.66, 0.86, t) +
        0.004 * Math.exp(-(((t - 0.06) / 0.07) ** 2));
    d -= a *
      (ridge(t * 21 + Math.sin(q + s) * 1.2, Math.cos(q) * 1.4 + 5 + s, Math.sin(q) * 1.4 + 8) +
        0.45 * ridge(t * 7 + 3, Math.cos(q) * 3 + s, Math.sin(q) * 3 + 2));
  }
  d = Math.max(d, t - 0.906 - 0.012 * Math.sin(z * 30), -t - 0.1);
  // боковой карман с клапаном
  if (cargo) {
    const px = u - 0.083 + Math.abs(z) * 0.22, py = t - 0.3;
    d = smin(d, rbox(px, py, z + 0.004, 0.017, 0.088, 0.074, 0.011), 0.02);
    d = smin(d, rbox(px - 0.004, py + 0.076, z + 0.004, 0.018, 0.027, 0.079, 0.006), 0.004);
  }
  if (y > 0.72) {
    const h = Math.max(ell(X, z - tab(HIPS, y, 3), tab(HIPS, y, 1), tab(HIPS, y, 2)), 0.79 - y, y - 1.03);
    d = smin(d, h, 0.045);
  }
  return d;
}

// ── кисть: ладонь к бедру, пальцы расслаблены. Локти в нуле, запястье ниже ──
const FN = [[0.03, 0.069, 0.0088], [0.0095, 0.077, 0.0091], [-0.011, 0.072, 0.0086], [-0.03, 0.056, 0.0078]];
export function hand(s) {
  const L = FN.map(([z, l, r], k) => {
    const P = [[-s * 0.001, -0.376 + (k === 3 ? 0.008 : k === 0 ? 0.002 : 0), z]];
    let a = 0.18 + k * 0.05;
    for (const q of [0.46, 0.31, 0.25]) {
      const p = P.at(-1), m = l * q * 1.02;
      P.push([p[0] - s * Math.sin(a) * m, p[1] - Math.cos(a) * m, p[2] - z * 0.1 * q]);
      a += 0.36 + k * 0.05;
    }
    return [P, r];
  });
  return (x, y, z) => {
    let d = seg(x, y, z * 0.76, [0, -0.2, 0], [0, -0.292, 0.001], 0.027, 0.0225);
    const palm = smooth(-0.296, -0.373, y);
    const arch = 0.0025 * (1 - 2 * (z / 0.042) ** 2) * palm;
    d = smin(
      d,
      rbox(x - s * arch, y + 0.336, z - 0.0005, 0.014 - 0.001 * palm, 0.047, 0.036 + 0.004 * palm, 0.0125),
      0.028,
    );
    d = smin(d, seg(x, y, z, [-s * 0.008, -0.305, 0.022], [-s * 0.011, -0.338, 0.031], 0.014, 0.012), 0.018);
    let f = 1;
    for (const [P, r] of L) {
      for (let i = 0; i < 3; i++) {
        f = Math.min(f, seg(x, y, z, P[i], P[i + 1], r * (1.04 - i * 0.07), r * (0.98 - i * 0.08)));
      }
    }
    d = smin(d, f, 0.009);
    if (s * x > 0.006 && y < -0.31 && y > -0.389) {
      const v = (z + 0.06) % 0.02 - 0.01;
      d -= 0.00135 * Math.exp(-((v / 0.0048) ** 2) - ((y + 0.37) / 0.014) ** 2);
    }
    const T = [[-s * 0.01, -0.318, 0.034], [-s * 0.016, -0.352, 0.052], [-s * 0.021, -0.383, 0.056]];
    return smin(d, Math.min(seg(x, y, z, T[0], T[1], 0.0125, 0.0105), seg(x, y, z, T[1], T[2], 0.0105, 0.0088)), 0.011);
  };
}

// Кулак в осях запястья. Координаты фаланг и радиусы в миллиметрах.
// X к большому пальцу, Y к костяшкам, Z к тыльной стороне ладони.
// По умолчанию кулак сжат, true оставляет место под бутылку, 'idle' расслабляет пальцы.
export function fist(s, pose = false) {
  const loose = pose === 'idle', wide = pose === true;
  const fingers = [[30.5, 83, 6, 12.35], [10, 87, 7.5, 12.5], [-11, 82, 5, 11.1], [-29.5, 73, 1, 9.55]].map(
    ([x, y, z, r], i) => {
      const k = i === 3 ? 0.84 : 1, a = [x, y, z, r];
      const b = wide ? [x, 114 + (y - 83) * 0.6, -25] : loose ? [x + 0.6, y + 20 - i * 2.4, -17 - i] : [x, y + 16, -21];
      const c = wide
        ? [x * 0.98, 96, -62]
        : loose
        ? [x * 1.04, y + 16 - 4.5 * i, -38 + i * 2]
        : [x * 0.97, 71 - i * 2, -43 + i];
      const d = wide
        ? [x * 0.92, 63 + i * 2, -74]
        : loose
        ? [x * 0.93, 76 - 6 * i, -44 + i * 2]
        : [x * 0.9, 53 - i, -28];
      return [a, [...b, 11 * k], [...c, 9.45 * k], [...d, 8.95 * k]];
    },
  );
  const thumb = [
    [18, 12, -6, 16],
    loose || wide ? [33, 29, -17, 15.5] : [28, 31, -17, 15],
    loose ? [40, 52, -29, 13.4] : wide ? [42, 33, -46, 12.8] : [32, 52, -43, 12.65],
    loose ? [53, 79, -33, 11.8] : wide ? [26, 53, -75, 10.8] : [7, 67, -54, 10.7],
  ];
  const bone = (x, y, z, a, b) => seg(x, y, z, a, b, a[3], b[3]);
  const field = (X, Y, Z) => {
    const x = X * -1000 * s, y = Y * 1000, z = Z * 1000;
    // Овал запястья, свод ладони и подушечки у основания большого пальца и мизинца.
    const palm = smooth(-3, 60, y),
      w = 30 + 11 * palm + 0.055 * Math.max(0, -y),
      h = 21 - 4 * palm + 0.075 * Math.max(0, -y);
    const u = x / w, v = (z - palm * (1.4 - 4.3 * u * u + 2.2 * u)) / h;
    const edge = (Math.sqrt(u * u + v * v - 0.53 * palm * Math.min(1, u * u) * Math.min(1, v * v)) - 1) * h;
    const end = y - 81 + Math.max(0, -x) * 0.245;
    let d = -smin(-edge, -end, 22);
    if (y < -12) return d * 0.001;
    d = smin(d, seg(x, y, z, [-14, 14, -5], [-27, 55, -5], 15, 13), 9);
    d = smin(d, bone(x, y, z, thumb[0], thumb[1]), 15);
    d = smin(d, seg(x, y, z, [25, 30, -10], [31, 64, -2], 14, 10), 12);
    if (loose) d = smin(d, seg(x, y, z, [29, 59, -8], [35, 44, -23], 9, 10), 8);
    if (y > 25) {
      let f = 100;
      for (let i = 0; i < 4; i++) {
        const [a, b, c, e] = fingers[i];
        if (Math.abs(x - a[0]) > 30) continue;
        const root = bone(x, y, z, a, b);
        d = smin(d, root, 14);
        const mid = smin(bone(x, y, z, b, c), bone(x, y, z, c, e), 4.5);
        f = Math.min(f, mid);
      }
      d = smin(d, f, 4.7);
    }
    if (z > 7 && y > 0 && y < 94 && d < 8) {
      // Сухожилия расходятся веером от запястья к костяшкам.
      const fan = 0.52 + y * 0.0058, x0 = (x + 3 - y * 0.03) / fan;
      const t = (x0 + 101) % 20 - 10;
      const bump = 0.68 * Math.exp(-t * t / 20) + 1.1 * Math.exp(-((y - 77) ** 2) / 184 - t * t / 54);
      d -= bump * smooth(7, 17, z) * smooth(0, 27, y) * smooth(94, 82, y);
    }
    const tip = smin(bone(x, y, z, thumb[1], thumb[2]), bone(x, y, z, thumb[2], thumb[3]), 4);
    return smin(d, tip, 2 + 8 * smooth(52, 23, y)) * 0.001;
  };
  field.digits = [...fingers, thumb];
  return field;
}
export const cuff = (x, y, z) => {
  const r = tab([[-0.46, 0.082], [-0.25, 0.068], [-0.09, 0.062], [-0.052, 0.054], [-0.038, 0.044], [0.004, 0.042]], y),
    d = Math.hypot(x, z) - r,
    q = Math.atan2(z, x);
  return Math.max(
    d - (y < -0.045 ? 0.009 * ridge(y * 24 + Math.sin(q), Math.cos(q) * 1.4 + 4, Math.sin(q) * 1.4 + 6) : 0),
    y - 0.004,
    -0.46 - y,
  );
};
// ── берцы, в осях колена ──
const SOLE = [[-0.09, 0.02], [-0.075, 0.035], [-0.03, 0.036], [0.03, 0.033], [0.1, 0.045], [0.15, 0.045], [
  0.185,
  0.032,
], [0.2, 0.012]];
export function boot(x, y, z) {
  const w = tab(SOLE, z),
    side = Math.max(Math.abs(x) - w, -0.088 - z, z - 0.2),
    sole = Math.max(side - 0.004, -0.5 - y, y + 0.468),
    top = tab([[-0.09, -0.44], [0, -0.4], [0.08, -0.415], [0.14, -0.428], [0.2, -0.45]], z);
  let d = -smin(-side, top - y, 0.034);
  d = Math.max(d, -0.475 - y);
  d = smin(d, Math.max(ell(x, z + 0.018 - (y + 0.4) * 0.05, 0.05, 0.063), y + 0.27, -0.46 - y), 0.035);
  d -= 0.0025 * ridge(x * 30, y * 60, z * 26) * smooth(0.09, 0.02, Math.abs(z - 0.045));
  return Math.min(d, sole);
}

// кроссовки: низкий верх, толстая подошва, носок
const LOWTOP = [[-0.09, -0.402], [-0.045, -0.408], [0.02, -0.392], [0.065, -0.406], [0.12, -0.43], [0.165, -0.446], [
  0.2,
  -0.462,
]];
const sock = (x, y, z) => Math.max(ell(x, z + 0.016 - (y + 0.4) * 0.05, 0.037, 0.044), y + 0.27, -0.45 - y);
export function sneaker(x, y, z) {
  const w = tab(SOLE, z) + 0.002,
    side = Math.max(Math.abs(x) - w, -0.09 - z, z - 0.2),
    sole = Math.max(side - 0.005 + 0.003 * smooth(-0.478, -0.462, y), -0.5 - y, y + 0.462);
  let d = -smin(-side, tab(LOWTOP, z) - y, 0.036);
  d = Math.max(d, -0.475 - y, -(Math.max(ell(x, z + 0.016, 0.041, 0.05), -0.415 - y)));
  return Math.min(d, sole, sock(x, y, z));
}
// обувь с Grailed: мид и сандалии
export const midBoot = (h) => (x, y, z) => smin(Math.max(boot(x, y, z), y - h), sock(x, y, z), 0.002);
const FOOT = [[-0.085, -0.41], [-0.03, -0.405], [0.03, -0.42], [0.08, -0.44], [0.13, -0.452], [0.185, -0.462]];
const footOf = (x, y, z) => {
  const side = Math.max(Math.abs(x) - tab(SOLE, z) + 0.004, -0.08 - z, z - 0.188);
  return smin(Math.max(-smin(-side, tab(FOOT, z) - y, 0.03), -0.475 - y), sock(x, y, z), 0.03);
};
export const sandal = (x, y, z) => {
  const side = Math.max(Math.abs(x) - tab(SOLE, z) - 0.007, -0.096 - z, z - 0.205),
    sole = Math.max(side, -0.5 - y, y + 0.466 - 0.006 * smooth(0.03, 0.05, Math.abs(x))),
    f = footOf(x, y, z),
    s = Math.max(f - 0.006, Math.min(Math.abs(z - 0.045), Math.abs(z - 0.115)) - 0.016, -0.47 - y);
  return Math.min(sole, f, s);
};
export const sandalPart = (
  x,
  y,
  z,
) => (y < -0.464 && Math.abs(x) > tab(SOLE, z) - 0.004 || y < -0.472
  ? 0
  : footOf(x, y, z) > 0.0035
  ? (Math.abs(x) > tab(SOLE, z) - 0.012 ? 2 : 1)
  : 3);
export const isSock = (x, y, z) => sock(x, y, z) < 0.0022;
export const sneakerPart = (
  x,
  y,
  z,
  n,
) => (y < -0.4625
  ? [0, 1, 0]
  : sock(x, y, z) < 0.0022
  ? [0, 0, 1]
  : z > 0.045 && z < 0.118 && Math.abs(x) < 0.021 && n[1] > 0.35 && Math.sin(z * 520) > 0.1
  ? [0, 0, 1]
  : Math.abs(x) > 0.02 && z > -0.035 && z < 0.05 && Math.abs(((z + y * 0.9 + 0.4) * 60) % 1) < 0.3
  ? [0.25, 0, 0.6]
  : [1, 0, 0]);

// ── сетка по формуле ──
export function skinOf(f, lo, hi, h, { ao = null, col = null } = {}) {
  const n = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / h) + 1),
    [nx, ny, nz] = n,
    D = new Float32Array(nx * ny * nz),
    B = 4,
    at = (i, j, k) => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k += B) {
    for (let j = 0; j < ny; j += B) {
      for (let i = 0; i < nx; i += B) {
        const c = f(lo[0] + (i + 1.5) * h, lo[1] + (j + 1.5) * h, lo[2] + (k + 1.5) * h),
          far = Math.abs(c) > h * 4.2 + 0.016;
        for (let c2 = k; c2 < Math.min(nz, k + B); c2++) {
          for (let b = j; b < Math.min(ny, j + B); b++) {
            for (let a = i; a < Math.min(nx, i + B); a++) {
              D[at(a, b, c2)] = far ? c : f(lo[0] + a * h, lo[1] + b * h, lo[2] + c2 * h);
            }
          }
        }
      }
    }
  }
  const id = new Int32Array(nx * ny * nz).fill(-1),
    P = [],
    I = [],
    E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]],
    v = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) {
    for (let j = 0; j < ny - 1; j++) {
      for (let i = 0; i < nx - 1; i++) {
        let m = 0;
        for (let c = 0; c < 8; c++) {
          v[c] = D[at(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))];
          if (v[c] < 0) m |= 1 << c;
        }
        if (!m || m === 255) continue;
        let X = 0, Y = 0, Z = 0, q = 0;
        for (const [a, b] of E) {
          if (v[a] < 0 !== v[b] < 0) {
            const t = v[a] / (v[a] - v[b]);
            X += (a & 1) + ((b & 1) - (a & 1)) * t;
            Y += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t;
            Z += (a >> 2) + ((b >> 2) - (a >> 2)) * t;
            q++;
          }
        }
        id[at(i, j, k)] = P.length / 3;
        P.push(lo[0] + (i + X / q) * h, lo[1] + (j + Y / q) * h, lo[2] + (k + Z / q) * h);
      }
    }
  }
  const quad = (a, b, c, d, flip) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) I.push(a, c, b, a, d, c);
    else I.push(a, b, c, a, c, d);
  };
  for (let k = 1; k < nz - 1; k++) {
    for (let j = 1; j < ny - 1; j++) {
      for (let i = 1; i < nx - 1; i++) {
        const s = D[at(i, j, k)] < 0;
        if (s !== D[at(i + 1, j, k)] < 0) {
          quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !s);
        }
        if (s !== D[at(i, j + 1, k)] < 0) {
          quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !s);
        }
        if (s !== D[at(i, j, k + 1)] < 0) {
          quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !s);
        }
      }
    }
  }
  const N = new Float32Array(P.length),
    C = new Float32Array(P.length),
    e = h * 0.36,
    g = [0, 0, 0],
    grad = (x, y, z) => {
      g[0] = f(x + e, y, z) - f(x - e, y, z);
      g[1] = f(x, y + e, z) - f(x, y - e, z);
      g[2] = f(x, y, z + e) - f(x, y, z - e);
      const l = Math.hypot(...g) || 1;
      g[0] /= l;
      g[1] /= l;
      g[2] /= l;
      return l / (2 * e);
    };
  for (let i = 0; i < P.length; i += 3) {
    let x = P[i], y = P[i + 1], z = P[i + 2];
    const l = grad(x, y, z), m = clamp(f(x, y, z) / Math.max(0.5, l), -h * 0.5, h * 0.5);
    x = P[i] -= g[0] * m;
    y = P[i + 1] -= g[1] * m;
    z = P[i + 2] -= g[2] * m;
    if (m) grad(x, y, z);
    N.set(g, i);
    let a = 1;
    if (ao) { for (const [r, w] of ao.r) a -= w * clamp(1 - ao.f(x + g[0] * r, y + g[1] * r, z + g[2] * r) / r, 0, 1); }
    const c = col ? col(x, y, z, g) : [1, 1, 1];
    a = Math.max(0.12, a);
    for (let q = 0; q < 3; q++) C[i + q] = c[q] * a;
  }
  const G = new THREE.BufferGeometry();
  G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  G.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  G.setAttribute('color', new THREE.BufferAttribute(C, 3));
  G.setIndex(I);
  return G;
}
// веса: номера костей 0 таз, 1 корпус, 2-3 плечи, 4-5 локти, 6-7 бёдра, 8-9 колени (чётное слева по −X)
export function weigh(G, fn) {
  const P = G.attributes.position, n = P.count, I = new Uint16Array(n * 4), W = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const L = fn(P.getX(i), P.getY(i), P.getZ(i)).filter((q) => q[1] > 0.004).sort((a, b) => b[1] - a[1]).slice(0, 4),
      s = L.reduce((a, q) => a + q[1], 0);
    L.forEach(([b, w], k) => {
      I[i * 4 + k] = b;
      W[i * 4 + k] = w / s;
    });
  }
  G.setAttribute('skinIndex', new THREE.BufferAttribute(I, 4));
  G.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4));
  return G;
}
export const torsoSdf = (x, y, z) => torso(x, y, z);
export const hoodieW = (X, y, z) => {
  const x = Math.abs(X),
    s = X < 0 ? 0 : 1,
    a = smooth(-0.035, 0.04, torso(X, y, z) - sleeve(x, y, z)) * smooth(-0.08, 0.06, armT(x, y)),
    e = smooth(0.245, 0.365, armT(x, y)),
    r = smooth(0.96, 0.85, y) * 0.55 * (1 - a);
  return [[2 + s, a * (1 - e)], [4 + s, a * e], [0, r], [1, 1 - a - r]];
};
export const pantsW = (X, y) => {
  const x = Math.abs(X),
    t = legT(x, y),
    l = smooth(-0.03, 0.13, t),
    k = smooth(0.385, 0.515, t),
    r = smooth(-0.035, 0.035, X),
    b = smooth(0.94, 1.0, y) * 0.6;
  return [[0, (1 - l) * (1 - b)], [1, (1 - l) * b], [6, l * (1 - r) * (1 - k)], [7, l * r * (1 - k)], [
    8,
    l * (1 - r) * k,
  ], [9, l * r * k]];
};

// ── краска: рисуем по фото вещей, без самих фото ──
// лист: верхняя половина перед, нижняя спина. В альфе высота ткани: швы, резинка, строчка
export function sheet(W, H, xr, y1, yr) {
  const [c, g] = canvas(W, H), [ch, h] = canvas(W, H);
  h.fillStyle = 'rgb(128,128,128)';
  h.fillRect(0, 0, W, H);
  const kx = W / xr, ky = H / 2 / yr;
  const each = (fn, back = 0) => {
    for (const q of [g, h]) {
      q.save();
      q.beginPath();
      q.rect(0, back * H / 2, W, H / 2);
      q.clip();
      q.translate(W / 2, back * H / 2 + y1 * ky);
      q.scale(kx, -ky);
    }
    fn(g, h);
    g.restore();
    h.restore();
  };
  const line = (q, P, w, col, dash) => {
    q.strokeStyle = col;
    q.lineWidth = w;
    q.lineCap = dash ? 'butt' : 'round';
    q.lineJoin = 'round';
    q.setLineDash(dash || []);
    q.beginPath();
    P.forEach((p, i) => (i ? (p.length > 2 ? q.quadraticCurveTo(...p) : q.lineTo(...p)) : q.moveTo(...p)));
    q.stroke();
    q.setLineDash([]);
  };
  const seam = (P, two = 0.005) => {
    line(g, P, 0.0045, 'rgba(20,18,12,.4)');
    line(h, P, 0.0045, 'rgb(40,40,40)');
    for (const o of two ? [-two, two] : []) {
      const Q = P.map((p) => p.map((v, i) => (i % 2 ? v + o * 0.75 : v + o * 0.75)));
      line(g, Q, 0.0011, 'rgba(206,196,160,.5)', [0.003, 0.0016]);
      line(h, Q, 0.0018, 'rgb(170,170,170)', [0.003, 0.0016]);
    }
  };
  const pack = () => {
    const a = g.getImageData(0, 0, W, H).data,
      b = h.getImageData(0, 0, W, H).data,
      o = new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
    for (let i = 0; i < o.length; i += 4) o[i + 3] = b[i];
    const t = new THREE.DataTexture(o, W, H);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 8;
    t.needsUpdate = true;
    for (const q of [c, ch]) q.width = q.height = 0;
    return thin(t);
  };
  return { g, h, W, H, each, line, seam, pack };
}
function wash(S, pal, seed) { // разводы ручной покраски
  const Q = 512,
    [c, g] = canvas(Q),
    a = tileNoise(Q, 3, 6, seed, 0.56),
    b = tileNoise(Q, 5, 6, seed + 9, 0.6),
    e = tileNoise(Q, 9, 5, seed + 17, 0.6),
    im = g.createImageData(Q, Q);
  for (let i = 0; i < Q * Q; i++) {
    const x = (i % Q) / Q,
      y = Math.floor(i / Q) / Q,
      u = smooth(0.42, 0.58, a[i]),
      v = smooth(0.45, 0.6, b[i]),
      w = smooth(0.52, 0.72, e[i]),
      k = 0.86 + (e[i] - 0.5) * 0.5 + (a[i] - 0.5) * 0.25,
      q = pal.at(x, (y * 2) % 1, y >= 0.5);
    for (let j = 0; j < 3; j++) {
      im.data[i * 4 + j] = lerp(
        lerp(lerp(pal.c[0][j], pal.c[1][j], clamp(u * 0.75 + q[0], 0, 1)), pal.c[2][j], clamp(v * 0.6 + q[1], 0, 1)),
        pal.c[3][j],
        clamp(w * 0.45 + q[2], 0, 0.9),
      ) * k;
    }
    im.data[i * 4 + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  S.g.imageSmoothingQuality = 'high';
  S.g.drawImage(c, 0, 0, S.W, S.H);
}
const blob = (g, r, x, y, R, col) => {
  g.fillStyle = col;
  g.beginPath();
  const n = 11, p = r() * 6;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * 6.2832, q = R * (0.78 + 0.3 * Math.sin(a * 2 + p) + 0.22 * Math.sin(a * 3 + p * 2));
    g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
  }
  g.fill();
};
function splat(g, r, [x, y, R, n], dark = ['26,26,21', '34,33,26', '30,38,32'], halo = '46,72,60') { // пятна краски: гроздь, капли, зелёный ореол
  n = Math.round(n * 0.42);
  for (let i = 0; i < n; i++) {
    const a = r() * 6.283,
      d = R * Math.pow(r(), 0.7),
      s = i < 3 ? r.range(0.2, 0.36) * R : Math.pow(r(), 3.2) * R * 0.3 + 0.0014,
      X = x + Math.cos(a) * d,
      Y = y + Math.sin(a) * d * 1.15;
    if (r() < 0.4) blob(g, r, X, Y, s * 1.45, `rgba(${halo},.2)`);
    blob(g, r, X, Y, s, `rgba(${dark[Math.floor(r() * dark.length)]},${r.range(0.62, 0.93)})`);
    if (r() < 0.25) blob(g, r, X, Y - s * 1.6, s * 0.4, `rgba(${dark[0]},.8)`);
  }
}
const memo = (f, m = new Map()) => (...a) => {
  const k = a.join();
  if (!m.has(k)) m.set(k, f(...a));
  return m.get(k);
};
export const hoodieTex = memo((plain, lite) => {
  const q = lite ? 1024 : 2048, S = sheet(q, q, 1.24, 1.6, 0.8), r = rng(5151), { g, h, line, seam, each } = S;
  if (plain) {
    wash(S, { c: [[205, 205, 205], [186, 186, 186], [222, 222, 222], [174, 174, 174]], at: () => [0, 0, 0] }, 900);
  } else {wash(S, {
      c: [[148, 138, 100], [166, 118, 76], [122, 128, 104], [98, 112, 94]],
      at: (x, y, back) => {
        const o = Math.exp(-(((x - 0.45) / 0.12) ** 2) - ((y - 0.34) / 0.2) ** 2);
        return [
          o * 0.5 + (x < 0.3 ? 0.3 : 0) - (x > 0.62 ? 0.35 : 0),
          (x > 0.6 ? 0.45 : 0) + (back ? 0.12 : 0),
          smooth(0.7, 0.92, y) * 0.45,
        ];
      },
    }, 911);}
  if (!plain) {
    for (const back of [0, 1]) {
      each((a) => {
        const L = back
          ? [[0.12, 1.22, 0.07, 60], [-0.13, 1.02, 0.09, 80], [0.02, 1.34, 0.05, 20], [0.42, 1.06, 0.09, 60], [
            -0.4,
            1.12,
            0.08,
            50,
          ], [0.1, 0.94, 0.06, 40]]
          : [
            [-0.165, 1.16, 0.055, 46],
            [-0.1, 1.045, 0.06, 60],
            [0.13, 1.09, 0.08, 95],
            [0.175, 1.2, 0.05, 34],
            [0.1, 0.95, 0.075, 60],
            [-0.13, 0.95, 0.07, 52],
            [0.03, 1.0, 0.03, 14],
            [0.46, 1.03, 0.08, 74],
            [0.39, 1.13, 0.06, 40],
            [-0.44, 1.05, 0.075, 60],
            [-0.33, 1.2, 0.05, 26],
            [0.02, 1.3, 0.04, 8],
            [0.28, 1.31, 0.04, 14],
          ];
        for (const s of L) splat(a, r, s);
        for (let i = 0; i < 90; i++) {
          blob(a, r, r.range(-0.6, 0.6), r.range(0.85, 1.5), r.range(0.001, 0.004), 'rgba(28,27,21,.7)');
        }
        for (const s of [-1, 1]) {
          for (let i = 0; i < 12; i++) {
            blob(a, r, s * r.range(0.06, 0.18), r.range(0.92, 1.03), r.range(0.012, 0.034), 'rgba(40,74,62,.13)');
          }
        }
      }, back);
    }
  }
  const arm = (t, u) => [SH[0] + t * S1 + u * C1, SH[1] - t * C1 + u * S1];
  for (const back of [0, 1]) {
    each((a, b) => {
      for (const s of [-1, 1]) {
        const M = (P) => P.map((p) => p.map((v, i) => (i % 2 ? v : v * s)));
        seam(M(back ? [[0.13, 1.385], [0.15, 1.28, 0.225, 1.2]] : [[0.07, 1.47], [0.125, 1.33, 0.225, 1.2]]));
        seam(M([arm(0.51, -0.06), arm(0.51, 0.06)]), 0.004);
        for (let i = -14; i <= 14; i++) {
          const P = M([arm(0.514, i * 0.0034), arm(0.566, i * 0.0034)]);
          line(a, P, 0.0011, 'rgba(12,11,8,.34)');
          line(b, P, 0.0016, 'rgb(64,64,64)');
        }
      }
      seam([[-0.25, 0.903], [0.25, 0.903]], 0.004);
      for (let x = -0.24; x < 0.24; x += 0.0042) {
        line(a, [[x, 0.84], [x, 0.9]], 0.0013, 'rgba(12,11,8,.32)');
        line(b, [[x, 0.84], [x, 0.9]], 0.002, 'rgb(64,64,64)');
      }
      if (back) return;
      for (const s of [-1, 1]) {
        const M = (P) => P.map((p) => p.map((v, i) => (i % 2 ? v : v * s)));
        seam(M([[0.042, 0.905], [0.044, 1.0, 0.085, 1.055], [0.12, 1.068, 0.215, 1.07]]));
        const z = M([[0.085, 0.995], [0.175, 1.022]]);
        line(a, z, 0.0085, 'rgba(18,17,14,.85)');
        line(b, z, 0.008, 'rgb(20,20,20)');
        line(a, z, 0.0042, 'rgba(178,174,160,.95)', [0.0022, 0.0013]);
        line(b, z, 0.0042, 'rgb(225,225,225)', [0.0022, 0.0013]);
      }
      if (plain) return; // буквы AJ контуром, строчка в два ряда
      const A = [
          [-0.142, 1.13],
          [-0.108, 1.233],
          [-0.069, 1.233],
          [-0.045, 1.138],
          [-0.07, 1.135],
          [-0.076, 1.159],
          [-0.106, 1.157],
          [-0.116, 1.131],
          [-0.142, 1.13],
        ],
        A1 = [[-0.101, 1.177], [-0.079, 1.178], [-0.085, 1.211], [-0.09, 1.211], [-0.101, 1.177]],
        J = [
          [0.045, 1.236],
          [0.104, 1.24],
          [0.1, 1.165],
          [0.098, 1.14, 0.07, 1.139],
          [0.022, 1.139],
          [0.024, 1.166],
          [0.062, 1.166],
          [0.072, 1.167, 0.073, 1.18],
          [0.076, 1.213],
          [0.043, 1.211],
          [0.045, 1.236],
        ];
      for (const P of [A, A1, J]) {
        line(a, P, 0.0056, 'rgba(60,54,36,.45)');
        line(a, P, 0.0042, 'rgba(214,208,184,.96)', [0.0036, 0.0011]);
        line(b, P, 0.0052, 'rgb(225,225,225)', [0.0036, 0.0011]);
      }
      a.fillStyle = '#b79a2e';
      a.fillRect(0.166, 0.912, 0.012, 0.036);
      a.fillStyle = 'rgba(20,18,10,.8)';
      for (let i = 0; i < 5; i++) a.fillRect(0.169, 0.917 + i * 0.006, 0.006, 0.003);
    }, back);
  }
  return S.pack();
});
export const pantsTex = memo((plain, lite) => {
  const S = sheet(lite ? 512 : 1024, lite ? 1024 : 2048, 0.62, 1.1, 1.1), r = rng(6161), { line, seam, each } = S;
  if (plain) {
    wash(S, { c: [[205, 205, 205], [186, 186, 186], [222, 222, 222], [170, 170, 170]], at: () => [0, 0, 0] }, 930);
  } else {wash(S, {
      c: [[172, 167, 150], [170, 134, 104], [136, 144, 132], [102, 110, 100]],
      at: (x, y) => {
        const o = Math.exp(-(((x - 0.5) / 0.3) ** 2) - ((y - 0.25) / 0.2) ** 2);
        return [o * 0.45 - (y > 0.6 ? 0.25 : 0), Math.abs(x - 0.5) > 0.24 ? 0.3 : 0, smooth(0.45, 0.8, y) * 0.5];
      },
    }, 941);}
  for (const back of [0, 1]) {
    each((a, b) => {
      if (!plain) {
        const D = ['34,42,34', '40,50,42', '28,30,26'], H = '58,82,66';
        for (
          const s of back
            ? [[-0.12, 0.86, 0.05, 30], [0.11, 0.7, 0.07, 60], [-0.13, 0.5, 0.07, 70], [0.14, 0.33, 0.07, 60], [
              -0.15,
              0.2,
              0.06,
              40,
            ]]
            : [
              [0.1, 0.9, 0.05, 34],
              [0.05, 0.8, 0.04, 16],
              [-0.1, 0.78, 0.045, 16],
              [-0.11, 0.56, 0.065, 70],
              [-0.14, 0.44, 0.05, 34],
              [0.12, 0.57, 0.07, 84],
              [0.15, 0.45, 0.06, 50],
              [-0.15, 0.25, 0.07, 60],
              [0.14, 0.24, 0.08, 74],
              [0.02, 0.88, 0.03, 10],
              [0.16, 0.7, 0.05, 26],
            ]
        ) splat(a, r, s, D, H);
        for (let i = 0; i < 120; i++) {
          blob(a, r, r.range(-0.28, 0.28), r.range(0.05, 1), r.range(0.001, 0.0045), 'rgba(36,40,32,.65)');
        }
        for (let i = 0; i < 34; i++) {
          blob(
            a,
            r,
            r.range(-0.24, 0.24),
            r.range(0.05, 1),
            r.range(0.02, 0.05),
            r() < 0.5 ? 'rgba(150,84,48,.1)' : 'rgba(44,70,60,.12)',
          );
        }
      }
      for (const s of [-1, 1]) {
        const M = (P) => P.map((p) => [p[0] * s, p[1]]);
        seam(M([[0.03, 0.555], [0.23, 0.57]]));
        seam(M([[0.04, 0.405], [0.24, 0.41]]));
        seam(M([[0.05, 0.062], [0.25, 0.062]]), 0);
        seam(M([[0.182, 0.95], [0.2, 0.5], [0.226, 0.05]]), 0.004);
        const F = M([[0.16, 0.725], [0.215, 0.725]]);
        line(a, F, 0.004, 'rgba(16,16,12,.55)');
        line(b, F, 0.005, 'rgb(20,20,20)');
        if (!back) {
          seam(M([[0.1, 0.99], [0.17, 0.88]]));
        } else seam(M([[0.05, 0.9], [0.13, 0.905], [0.128, 0.8], [0.09, 0.78], [0.052, 0.8], [0.05, 0.9]]), 0.003);
      }
      seam([[0, 1.0], [0, 0.8]]);
    }, back);
  }
  return S.pack();
});
const weave = memo(() => {
  const S = 128, d = new Uint8Array(S * S * 4), n = tileNoise(S, 32, 2, 4711);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const v = 128 + 26 * Math.sin(((x + y) / S) * 6.2832 * 24) + (n[y * S + x] - 0.5) * 190;
      d.fill(v, (y * S + x) * 4, (y * S + x) * 4 + 4);
    }
  }
  const t = new THREE.DataTexture(d, S, S);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
});
// ткань: рисунок ложится с трёх сторон по форме, без растяжек
export function cloth(map, rect, color = '#fff', off = [0, 0, 0], rough = 0.94) {
  const m = new THREE.MeshStandardMaterial({ map, color, roughness: rough, vertexColors: true, envMapIntensity: 0.9 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uRc = { value: new THREE.Vector3(...rect) };
    s.uniforms.uOf = { value: new THREE.Vector3(...off) };
    s.uniforms.uWv = { value: weave() };
    s.vertexShader = s.vertexShader.replace(
      '#include <common>',
      '#include <common>\nattribute vec3 pos0; varying vec3 vPb, vNb; uniform vec3 uOf;',
    ).replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\nvPb = (dot(abs(pos0), vec3(1.)) > 0. ? pos0 : position) + uOf; vNb = normal;',
    );
    s.fragmentShader = s.fragmentShader.replace(
      '#include <common>',
      `#include <common>
varying vec3 vPb, vNb; uniform vec3 uRc; uniform sampler2D uWv; float hCl;`,
    )
      .replace(
        '#include <map_pars_fragment>',
        `#include <map_pars_fragment>
vec4 clT(float x, float y, float b) { return texture2D(map, vec2(.5 + x / uRc.x, clamp((uRc.y - y) / uRc.z, .002, .998) * .5 + b)); }`,
      )
      .replace(
        '#include <map_fragment>',
        `vec3 cN = normalize(vNb), cW = pow(abs(cN), vec3(4.)); cW /= cW.x + cW.y + cW.z;
vec4 cF = clT(cN.z > 0. ? vPb.x : -vPb.x, vPb.y, cN.z > 0. ? 0. : .5) * cW.z + clT(vPb.z * .9, vPb.y, .5) * cW.x + clT(vPb.x, vPb.y + vPb.z, .5) * cW.y;
float cV = texture2D(uWv, vPb.xy * 22.).r * cW.z + texture2D(uWv, vPb.zy * 22.).r * cW.x + texture2D(uWv, vPb.xz * 22.).r * cW.y;
hCl = cF.a * .0056 + cV * .0007; diffuseColor.rgb *= cF.rgb * (.82 + cV * .34) * (.8 + cF.a * .4);`,
      )
      .replace( // ворс: ткань мягко светлеет по краю силуэта, как настоящий хлопок
        '#include <opaque_fragment>',
        `{ float fz = 1. - abs(dot(normalize(normal), normalize(vViewPosition))); outgoingLight += diffuseColor.rgb * (reflectedLight.indirectDiffuse / max(diffuseColor.rgb, vec3(.02)) * .5 + .02) * fz * fz * fz * .55; }
#include <opaque_fragment>`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `{ vec3 pS = -vViewPosition, qx = dFdx(pS), qy = dFdy(pS), r1 = cross(qy, normal), r2 = cross(normal, qx); float dt = dot(qx, r1) * faceDirection; vec3 gr = sign(dt) * (dFdx(hCl) * r1 + dFdy(hCl) * r2); normal = normalize(abs(dt) * normal - gr); }`,
      );
  };
  return m;
}
