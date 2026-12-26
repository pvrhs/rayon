import * as THREE from 'three';
import { clamp, loft, merge, paint, rng, smooth, tileNoise } from '../core/utils.js';
import { FACES } from './cast.js';
import { attach, throat } from './portraits/index.js';
import { gearOf, headGeometry, personMaterial, REG, UV } from './residents.js';
import {
  armT,
  bareArm,
  bareW,
  boot,
  cloth,
  ell,
  fist,
  hand,
  HIP,
  jacketW,
  legT,
  pants,
  pantsTex,
  pantsW,
  ridge,
  seg,
  SH,
  sheet,
  skinOf,
  smin,
  sneaker,
  sneakerPart,
  tab,
  TH,
  TL,
  weigh,
} from './body.js';
import { restFist } from './grip.js';
import { benchOutfit } from './bench-clothes.js';

// Тела прохожих: те же лепка и мягкие суставы, что у героя, но грубее сетка и свои фигуры, крой и ткань
const memo = (f, m = new Map()) => (...a) => {
  const k = a.join();
  if (!m.has(k)) m.set(k, f(...a));
  return m.get(k);
};
const LITE = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches,
  V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const S1 = Math.sin(TH), C1 = Math.cos(TH), S2 = Math.sin(TL), C2 = Math.cos(TL), Hq = LITE ? 0.024 : 0.0165;

// ── верх: y, полуширина, полуглубина, сдвиг вперёд ──
const BODY = [
  [0.5, 0.225, 0.188, 0.004],
  [0.64, 0.222, 0.178, 0.004],
  [0.78, 0.206, 0.16, 0.002],
  [0.9, 0.203, 0.156, 0.003],
  [1.02, 0.198, 0.15, 0.004],
  [1.16, 0.2, 0.148, 0.002],
  [1.27, 0.203, 0.146, 0],
  [1.35, 0.188, 0.13, -0.006],
  [1.41, 0.15, 0.108, -0.014],
  [1.45, 0.106, 0.094, -0.018],
  [1.49, 0.08, 0.086, -0.018],
];
const FEM = [
  [0.5, 1.08, 1.02],
  [0.72, 1.02, 0.99],
  [0.88, 0.98, 0.98],
  [0.98, 0.9, 0.92],
  [1.08, 0.77, 0.8],
  [1.16, 0.79, 0.8],
  [1.27, 0.87, 0.86],
  [1.36, 0.93, 0.9],
  [1.45, 0.92, 0.92],
];
const SHORT = [[0, 0.063], [0.06, 0.069], [0.14, 0.072], [0.25, 0.078]],
  LONG = [[0, 0.064], [0.08, 0.067], [0.2, 0.058], [0.3, 0.054], [0.42, 0.05], [0.53, 0.042], [0.56, 0.041]],
  COAT = [[0, 0.077], [0.072, 0.083], [0.18, 0.076], [0.27, 0.072], [0.321, 0.075], [0.385, 0.069], [0.46, 0.064], [
    0.49,
    0.066,
  ], [
    0.517,
    0.049,
  ], [0.554, 0.045]];
const HEMS = { tee: 0.83, coat: 0.79, half: 0.6, dress: 0.5 };
function garment(kind, sleeve, neck, fem, belly, puff) {
  const hem = HEMS[kind],
    out = kind === 'coat' || kind === 'half' ? 0.014 : 0,
    A = { s: SHORT, l: LONG, c: COAT }[sleeve],
    end = sleeve === 's' ? 0.245 : 0.55,
    loose = sleeve === 'c' ? 1.25 : 1;
  const roll = (u) => Math.exp(-u * u);
  const trunk = (x, y, z, fold) => {
    let a = tab(BODY, y, 1) + out, b = tab(BODY, y, 2) + out, c = tab(BODY, y, 3);
    if (fem) {
      const k = out ? (puff ? 0.4 : 0.65) : 1;
      a *= 1 + (tab(FEM, y, 1) - 1) * k;
      b *= 1 + (tab(FEM, y, 2) - 1) * k;
    }
    if (belly) {
      const g = Math.exp(-(((y - 1.02) / 0.13) ** 2));
      b += 0.034 * g;
      c += 0.03 * g;
      a += 0.016 * g;
    }
    let d = ell(x, z - c, a, b);
    if (d > 0.09) return d;
    if (fem) d = smin(d, Math.hypot((Math.abs(x) - 0.07) * 0.95, y - 1.235, z - 0.074 - out) - 0.063 - out * 0.4, 0.05);
    if (!fold) return d;
    const w = smooth(1.42, 1.3, y), sk = smooth(0.86, 0.7, y);
    d -= w * 0.0052 *
        (ridge(x * 6 + 3, y * 9 + Math.abs(x) * 6, z * 6 + 9) + 0.6 * ridge(x * 13 + 7, y * 16 - x * 7, z * 12)) +
      0.0045 * Math.exp(-(((y - hem - 0.07) / 0.05) ** 2)) * ridge(x * 7, y * 26, z * 7 + 3);
    if (kind === 'dress') {
      d -= sk * 0.009 * Math.sin(Math.atan2(x, z) * 11 + Math.sin(y * 9)) +
        sk * 0.003 * Math.sin(Math.atan2(x, z) * 23);
    }
    if (out) {
      // Молния держит середину, ткань собирается в складки над поясом и у карманов.
      const flank = Math.abs(x), front = smooth(0.01, 0.12, z), free = 1 - front * roll(x / 0.032);
      const y0 = y - hem, drag = y0 - 0.062 - 0.24 * flank + 0.02 * Math.sin(x * 31 + z * 13);
      const pocket = (flank + 0.4 * y - 0.522) / 0.014;
      d -= 0.009 * roll((y0 - 0.061) / 0.05) - 0.009 * roll(y0 / 0.028) +
        free *
          (0.012 * roll(drag / 0.029) - 0.007 * roll((drag - 0.042) / 0.016) + 0.006 * roll((drag - 0.081) / 0.033));
      d -= front * (0.005 * roll(x / 0.021) + 0.0075 * roll(pocket) * roll((y - 0.99) / 0.073));
      if (puff) {
        d -= w * 0.019 * (Math.sqrt(Math.abs(Math.sin((y0 + 0.009 * Math.sin(x * 17 + z * 5)) * Math.PI * 10))) - 0.43);
      }
    }
    return d;
  };
  return (X, y, z) => {
    const x = Math.abs(X);
    let d = Math.max(trunk(X, y, z, true), hem - y, y - 1.462);
    if (y > 1.33) {
      d = smin(
        d,
        seg(x, y, z, [0.05, 1.447, -0.02], [0.173, 1.391, -0.012], 0.041 + out * 0.4, 0.05 + out * 0.4),
        0.05,
      );
    }
    const t = armT(x, y), u = (x - SH[0]) * C1 + (y - SH[1]) * S1, v = z - SH[2];
    let s = t < 0 ? Math.hypot(t, u, v) - A[0][1] : Math.hypot(u, v * 0.95) - tab(A, t);
    if (s < 0.07 && t > 0) {
      const q = Math.atan2(v, u),
        f = (0.0042 + 0.0065 * Math.exp(-(((t - 0.31) / 0.07) ** 2)) +
          (sleeve === 's' ? 0 : 0.004 * Math.exp(-(((t - 0.5) / 0.05) ** 2)))) * loose;
      s -= smooth(0.03, 0.12, t) * f * ridge(t * 22 + Math.sin(q) * 1.1, Math.cos(q) * 1.5 + 5, Math.sin(q) * 1.5 + 5);
      if (puff) s -= smooth(0.02, 0.1, t) * 0.01 * (Math.sqrt(Math.abs(Math.sin(t * Math.PI * 10.5))) - 0.45);
    }
    if (out && s < 0.045 && t > 0.12) {
      const kink = t - 0.33 * v + 0.21 * u + 0.012 * Math.sin(28 * t + 17 * v + 9 * X);
      s += 0.01 * roll((kink - 0.276) / 0.017) + 0.008 * roll((kink - 0.351) / 0.014) -
        0.005 * roll((kink - 0.314) / 0.023) - 0.0065 * roll((kink - 0.446) / 0.028);
    }
    s = Math.max(s, t - end);
    d = smin(d, s, 0.032);
    if (y > 1.38) {
      const a = Math.atan2(X, z + 0.012), co = Math.cos(a), R = ell(X, z + 0.014, 0.088, 0.092);
      d = smin(
        d,
        neck === 'stand'
          ? Math.hypot(Math.max(Math.abs(y - 1.468 + 0.012 * co) - 0.032, 0), R) - 0.0125
          : neck === 'lapel'
          ? Math.hypot(Math.max(Math.abs(y - 1.452 + 0.03 * co) - 0.022, 0), ell(X, z + 0.014, 0.1, 0.1)) - 0.013
          : Math.hypot(Math.max(Math.abs(y - 1.452 + 0.016 * co) - 0.008, 0), ell(X, z + 0.014, 0.08, 0.084)) - 0.011,
        0.012,
      );
      if (neck !== 'crew') d = Math.max(d, Math.min(0.068 - Math.hypot(x, (z + 0.01) * 0.95), y - 1.44));
    }
    return d;
  };
}
const topGeo = memo((kind, sleeve, neck, fem, belly, puff, sit) => {
  const f = garment(kind, sleeve, neck, fem, belly, puff),
    long = kind === 'dress' || kind === 'half',
    w0 = jacketW(false, true);
  const wt = (X, y, z) => {
    const L = w0(X, y, z), arm = L[0][1] + L[1][1], b = 1 - arm;
    if (!long && !sit) return L;
    const l = (sit ? smooth(0.96, 0.8, y) : smooth(0.9, 0.6, y) * 0.66) * b,
      k = smooth(-0.07, 0.07, X),
      r = smooth(0.98, 0.84, y) * 0.55 * (b - l);
    return [L[0], L[1], [0, r], [6, l * (1 - k)], [7, l * k], [1, b - l - r]];
  };
  return weigh(
    skinOf(f, [-0.66, HEMS[kind] - 0.045, -0.25], [0.66, 1.56, 0.25], Hq, {
      ao: {
        r: [[0.02, 0.28], [0.05, 0.3]],
        f: (x, y, z) => Math.min(f(x, y, z), y < 0.95 && !long ? pants(x, y, z, false) : 1),
      },
    }),
    wt,
  );
});
// ── низ: штаны или голые ноги под платьем ──
const SHIN = [[0, 0.086], [0.2, 0.078], [0.4, 0.056], [0.47, 0.054], [0.58, 0.056], [0.7, 0.046], [0.82, 0.036], [
  0.91,
  0.037,
]];
const bareLeg = (X, y, z) => {
  const x = Math.abs(X), t = legT(x, y), u = (x - HIP[0]) * C2 + (y - HIP[1]) * S2;
  return Math.max(
    Math.hypot(u, z + 0.012 * Math.exp(-(((t - 0.6) / 0.12) ** 2)) - 0.004) - tab(SHIN, t),
    t - 0.93,
    0.05 - t,
  );
};
const legGeo = memo((bare) => {
  const f = bare ? bareLeg : (x, y, z) => pants(x, y, z, false) + 0.028 * smooth(0.79, 0.88, y);
  return weigh(
    skinOf(f, [-0.31, 0.0, -0.18], [0.31, 1.06, 0.18], bare ? Hq * 0.8 : Hq, {
      ao: { r: [[0.02, 0.28], [0.05, 0.3]], f },
      col: bare ? flesh : null,
    }),
    pantsW,
  );
});
const armG = memo(() =>
    weigh(skinOf(bareArm, [-0.56, 0.86, -0.075], [0.56, 1.4, 0.065], LITE ? 0.015 : 0.0115, { col: flesh }), bareW)
  ),
  flesh = () => [0.62, 0.36, 0.28];
const handG = memo((s, shut) =>
  skinOf(
    shut ? fist(s) : hand(s),
    shut ? [-0.06, -0.075, -0.075] : [-0.055, -0.475, -0.055],
    shut ? [0.06, 0.12, 0.045] : [0.055, -0.215, 0.078],
    LITE ? 0.0085 : 0.0062,
    { ao: { r: [[0.006, 0.35], [0.018, 0.3]], f: shut ? fist(s) : hand(s) }, col: flesh },
  )
);
const shoeG = memo((low, hex, mono) => {
  const f = low ? sneaker : boot,
    c = new THREE.Color(hex),
    w = mono ? new THREE.Color('#15110e') : new THREE.Color(c.r + c.g + c.b > 1.2 ? '#efede6' : '#d2cfc6');
  return skinOf(f, [-0.075, -0.52, -0.11], [0.075, -0.25, 0.225], LITE ? 0.011 : 0.0075, {
    ao: { r: [[0.012, 0.3], [0.03, 0.2]], f },
    col: low
      ? (...q) => {
        const [a, b, d] = sneakerPart(...q);
        return mono && d
          ? [0.1, 0.075, 0.06]
          : [c.r * a + w.r * b + 0.6 * d, c.g * a + w.g * b + 0.6 * d, c.b * a + w.b * b + 0.58 * d];
      }
      : (x, y) => (y < -0.467 ? [0.012, 0.012, 0.011] : [c.r, c.g, c.b]),
  });
});
const tone = memo((hex) => {
  const a = new THREE.Color(hex), b = new THREE.Color('#cfa38c');
  return new THREE.MeshStandardMaterial({
    vertexColors: true,
    color: a.setRGB(a.r / b.r, a.g / b.g, a.b / b.b),
    roughness: 0.6,
    envMapIntensity: 0.9,
  });
});
const plain = memo((hex, rough) =>
    new THREE.MeshStandardMaterial({ vertexColors: true, color: hex, roughness: rough })
  ),
  shoeM = memo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }));
const legMat = memo((hex, denim) =>
  cloth(
    pantsTex(true, LITE),
    [0.62, 1.1, 1.1],
    new THREE.Color(hex).multiplyScalar(denim ? 1.75 : 1.45),
    [0, 0, 0],
    denim ? 0.95 : 0.88,
  )
);

// ── ткань верха: рисуем в метрах, перед и спина ──
const arm = (t, u) => [SH[0] + t * S1 + u * C1, SH[1] - t * C1 + u * S1],
  rgb = (c, a = 1) => {
    const q = new THREE.Color(c).convertLinearToSRGB();
    return `rgba(${Math.round(q.r * 255)},${Math.round(q.g * 255)},${Math.round(q.b * 255)},${a})`;
  };
let NC = null;
const grain = () => {
  if (NC) return NC;
  const n = tileNoise(256, 5, 5, 6161, 0.58), c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d'), im = g.createImageData(256, 256);
  for (let i = 0; i < 65536; i++) {
    const v = 128 + (n[i] - 0.5) * 210;
    im.data.set([v, v, v, 255], i * 4);
  }
  g.putImageData(im, 0, 0);
  return (NC = c);
};
const topMat = memo((k, col, extra, det, seed) => {
  const W = LITE ? 512 : 1024,
    S = sheet(W, W, 1.24, 1.6, 1.15),
    r = rng(seed * 31 + 7),
    { g, h, line, seam, each } = S,
    [cardi, long, stripe, gear, riot] = det.split('|');
  g.fillStyle = rgb(col);
  g.fillRect(0, 0, W, W);
  const M = (s, P) => P.map((p) => p.map((v, i) => (i % 2 ? v : v * s))),
    hem = +long,
    put = (q, x, y, t, px, c) => {
      q.save();
      q.translate(x, y);
      q.scale(0.001, -0.001);
      q.font = `700 ${px}px Arial, sans-serif`;
      q.textAlign = 'center';
      q.textBaseline = 'middle';
      q.fillStyle = c;
      q.fillText(t, 0, 0);
      q.restore();
    },
    rect = (q, x, y, w, l, c) => {
      q.fillStyle = c;
      q.fillRect(x - w / 2, y - l / 2, w, l);
    };
  for (const back of [0, 1]) {
    each((a, b) => {
      if (k === 'plaid') {
        for (let x = -0.6; x < 0.6; x += 0.058) {
          rect(a, x, 1, 0.021, 1.4, 'rgba(0,0,0,.36)');
          rect(a, x + 0.029, 1, 0.004, 1.4, 'rgba(255,255,255,.26)');
        }
        for (let y = 0.4; y < 1.6; y += 0.058) {
          rect(a, 0, y, 1.3, 0.021, 'rgba(0,0,0,.36)');
          rect(a, 0, y + 0.029, 1.3, 0.004, 'rgba(255,255,255,.26)');
        }
      }
      if (k === 'flower') {
        for (let i = 0; i < 620; i++) {
          const x = r.range(-0.6, 0.6), y = r.range(0.45, 1.55), R = r.range(0.004, 0.0095);
          a.fillStyle = r.pick([
            'rgba(233,223,208,.85)',
            'rgba(201,96,106,.85)',
            'rgba(217,176,74,.8)',
            'rgba(127,154,104,.75)',
          ]);
          for (let j = 0; j < 5; j++) {
            a.beginPath();
            a.arc(x + Math.cos(j * 1.256) * R, y + Math.sin(j * 1.256) * R, R * 0.72, 0, 7);
            a.fill();
          }
          rect(a, x, y, R * 0.7, R * 0.7, 'rgba(60,44,24,.8)');
        }
      }
      if (k === 'camo') {
        for (let i = 0; i < 900; i++) {
          a.fillStyle = r.pick(['#2c3022', '#5e5c3e', '#1b1d17', '#6f6a4c', '#3f4430']);
          a.beginPath();
          const x = r.range(-0.62, 0.62), y = r.range(0.45, 1.6), R = r.range(0.01, 0.036), p = r() * 6;
          for (let j = 0; j <= 9; j++) {
            const q = (j / 9) * 6.283, l = R * (0.7 + 0.45 * Math.sin(q * 2 + p) + 0.2 * Math.sin(q * 3 + p));
            a.lineTo(x + Math.cos(q) * l * 1.5, y + Math.sin(q) * l * 0.8);
          }
          a.fill();
        }
      }
      if (k === 'knit' || cardi) {
        const box = cardi && !back ? [[-1, -0.062], [0.062, 1]] : [[-1, 1]];
        for (const [x0, x1] of box) {
          a.save();
          a.beginPath();
          a.rect(Math.max(-0.62, x0), 0.74, Math.min(0.62, x1) - Math.max(-0.62, x0), 0.9);
          a.clip();
          if (cardi) {
            a.fillStyle = rgb(cardi);
            a.fillRect(-0.62, 0.7, 1.24, 1);
          }
          for (let x = -0.62; x < 0.62; x += 0.009) {
            rect(a, x, 1.1, 0.003, 1, 'rgba(0,0,0,.26)');
            rect(b, x, 1.1, 0.003, 1, 'rgb(84,84,84)');
          }
          a.restore();
        }
        if (cardi && !back) {
          for (const s of [-1, 1]) line(a, [[s * 0.062, 1.5], [s * 0.062, 0.74]], 0.006, 'rgba(0,0,0,.4)');
        }
        if (cardi && !back) {
          for (let y = 0.82; y < 1.36; y += 0.09) {
            a.fillStyle = '#d9cfb8';
            a.beginPath();
            a.arc(0.072, y, 0.0062, 0, 7);
            a.fill();
          }
        }
        if (cardi) line(a, [[-0.62, 0.745], [0.62, 0.745]], 0.006, 'rgba(0,0,0,.45)');
      }
      for (const s of [-1, 1]) {
        if (extra !== 'light') {
          seam(M(s, back ? [[0.1, 1.42], [0.16, 1.3, 0.215, 1.2]] : [[0.07, 1.46], [0.13, 1.33, 0.215, 1.2]]), 0.003);
        }
        if (k !== 'flower') {
          seam(M(s, [[0.198, 1.18], [0.2, hem + 0.02]]), 0);
        }
      }
      seam([[-0.25, hem + 0.022], [0.25, hem + 0.022]], 0.002);
      if (extra === 'light') {
        for (const s of [-1, 1]) line(a, M(s, [arm(0.228, -0.09), arm(0.228, 0.09)]), 0.0018, 'rgba(0,0,0,.35)');
        if (k === 'plaid' && !back) {
          rect(a, 0, 1.1, 0.03, 0.8, 'rgba(0,0,0,.18)');
          line(b, [[0.016, 1.5], [0.016, 0.7]], 0.004, 'rgb(30,30,30)');
          for (let y = 0.87; y < 1.42; y += 0.085) {
            a.fillStyle = '#e4dfd3';
            a.beginPath();
            a.arc(0, y, 0.0055, 0, 7);
            a.fill();
          }
          rect(a, 0.095, 1.24, 0.09, 0.1, 'rgba(0,0,0,.14)');
          line(a, [[0.05, 1.265], [0.14, 1.265]], 0.003, 'rgba(0,0,0,.5)');
        }
        if (k === 'tee' && !back && seed % 3 === 1) {
          rect(
            a,
            0.085,
            1.27,
            0.034,
            0.012,
            new THREE.Color(col).getHSL({}).l > 0.4 ? 'rgba(20,22,28,.8)' : 'rgba(225,222,212,.8)',
          );
        }
        return;
      }
      // тёплая одежда: молния или пуговицы, карманы, строчка
      if (k !== 'wool') {
        for (const s of [-1, 1]) line(a, M(s, [arm(0.505, -0.08), arm(0.505, 0.08)]), 0.0022, 'rgba(0,0,0,.4)');
      }
      if (stripe) {
        for (const s of [-1, 1]) {
          for (const u of [0.018, 0.034]) {
            line(a, M(s, [arm(0.02, u), arm(0.55, u * 0.8)]), 0.0085, 'rgba(208,208,202,.95)');
          }
        }
      }
      if (k === 'puffer') {
        for (let y = hem + 0.1; y < 1.42; y += 0.1) {
          line(a, [[-0.23, y], [0.23, y]], 0.003, 'rgba(0,0,0,.4)');
          for (let i = 0; i < 40; i++) {
            const x = r.range(-0.22, 0.22);
            line(
              a,
              [[x, y + 0.002], [x + r.range(-0.006, 0.006), y + r.range(0.008, 0.024)]],
              0.0016,
              `rgba(${r() < 0.6 ? '0,0,0' : '255,255,255'},.14)`,
            );
          }
        }
      }
      if (k === 'nylon' || k === 'leather' || k === 'camo') {
        const elastic = 'rgba(0,0,0,.26)';
        rect(a, 0, hem + 0.022, 0.461, 0.044, elastic);
        for (let x = -0.22; x < 0.22; x += 0.005) line(b, [[x, hem], [x, hem + 0.04]], 0.0019, '#565656');
        for (const s of [-1, 1]) {
          seam(M(s, [[0.008, 1.31], [0.118, 1.306, 0.184, 1.285]]), 0.004);
          line(a, M(s, [arm(0.535, -0.087), arm(0.535, 0.087)]), 0.051, elastic);
          for (let u = -0.069; u < 0.07; u += 0.005) line(b, M(s, [arm(0.512, u), arm(0.561, u)]), 0.0017, '#515151');
          seam(M(s, [arm(0.074, -0.005), arm(0.504, 0.003)]), 0.004);
        }
      }
      if (back) {
        return;
      }
      if (k === 'wool') {
        line(a, [[0.03, 1.3], [0.034, hem]], 0.004, 'rgba(0,0,0,.6)');
        line(b, [[0.03, 1.3], [0.034, hem]], 0.006, 'rgb(20,20,20)');
        for (const s of [-1, 1]) {
          const P = M(s, [[0.055, 1.46], [0.125, 1.36], [0.092, 1.34], [0.112, 1.325], [0.026 * s, 1.17]]);
          line(a, P, 0.0035, 'rgba(0,0,0,.55)');
          line(b, P, 0.006, 'rgb(215,215,215)');
        }
        for (let y = 1.13; y > hem + 0.12; y -= 0.125) {
          a.fillStyle = '#17120f';
          a.beginPath();
          a.arc(-0.008, y, 0.0125, 0, 7);
          a.fill();
          b.fillStyle = 'rgb(235,235,235)';
          b.beginPath();
          b.arc(-0.008, y, 0.0125, 0, 7);
          b.fill();
          rect(a, -0.011, y + 0.004, 0.005, 0.003, 'rgba(255,255,255,.35)');
        }
        for (const s of [-1, 1]) {
          const y = Math.max(0.94, hem + 0.12);
          rect(a, s * 0.115, y, 0.12, 0.02, 'rgba(0,0,0,.28)');
          line(a, [[s * 0.055, y - 0.01], [s * 0.175, y - 0.01]], 0.003, 'rgba(0,0,0,.6)');
        }
        return;
      }
      rect(a, 0, 1.1, 0.026, 1.0, 'rgba(0,0,0,.3)');
      line(b, [[0, 1.6], [0, hem]], 0.012, 'rgb(60,60,60)');
      line(a, [[0, 1.6], [0, hem]], 0.0065, k === 'leather' ? '#6f6f6c' : '#101012');
      line(a, [[0, 1.6], [0, hem]], 0.0034, 'rgba(196,196,190,.9)', [0.0026, 0.0018]);
      for (const s of [-1, 1]) {
        line(a, M(s, [[0.012, hem + 0.018], [0.012, 1.459]]), 0.0017, 'rgba(226,209,187,.36)', [0.003, 0.0024]);
        line(a, M(s, [[0.107, 1.05], [0.158, 0.929]]), 0.014, 'rgba(0,0,0,.32)');
        line(b, M(s, [[0.112, 1.05], [0.161, 0.929]]), 0.012, '#bababa');
        seam(M(s, [[0.121, 1.053], [0.17, 0.933]]), 0.0025);
      }
      rect(a, 0, 1.425, 0.016, 0.018, '#544f49');
      rect(b, 0, 1.425, 0.016, 0.018, '#ececec');
      line(a, [[0.002, 1.422], [0.008, 1.389]], 0.009, '#8c8981');
      line(a, [[0.002, 1.418], [0.007, 1.395]], 0.004, '#262420');
      for (const s of [-1, 1]) {
        const P = M(s, [[0.1, 1.05], [0.15, 0.93]]);
        line(a, P, 0.007, 'rgba(0,0,0,.6)');
        line(b, P, 0.008, 'rgb(28,28,28)');
        if (k === 'uni' || k === 'camo') {
          const y = 1.235, w = 0.105, l = 0.115, x = s * 0.1;
          a.strokeStyle = 'rgba(0,0,0,.5)';
          a.lineWidth = 0.003;
          a.strokeRect(x - w / 2, y - l / 2, w, l);
          rect(a, x, y + 0.045, w, 0.034, 'rgba(0,0,0,.24)');
          b.strokeStyle = 'rgb(30,30,30)';
          b.lineWidth = 0.005;
          b.strokeRect(x - w / 2, y - l / 2, w, l);
        }
      }
      if (gear === 'med') {
        const lit = '#d9dce0';
        rect(a, 0, 1.06, 1.3, 0.05, lit);
        rect(a, 0, 0.9, 1.3, 0.05, lit);
        for (const s of [-1, 1]) line(a, M(s, [arm(0.36, -0.09), arm(0.36, 0.09)]), 0.045, lit);
        if (back) {
          rect(a, 0, 1.24, 0.27, 0.085, '#f1f1ee');
          put(a, 0, 1.24, 'СКОРАЯ', 58, '#1d2b52');
        } else {
          rect(a, 0.1, 1.25, 0.05, 0.016, '#f1f1ee');
          rect(a, 0.1, 1.25, 0.016, 0.05, '#f1f1ee');
        }
      }
      if (gear === 'cop') {
        for (const s of [-1, 1]) {
          rect(a, s * 0.1, 1.312, 0.102, 0.026, '#0d111c');
          put(a, s * 0.1, 1.312, s < 0 ? 'МІЛІЦЫЯ' : 'МУС', 19, '#d8b13c');
        }
        if (!riot) {
          a.fillStyle = '#c9ccd2';
          a.beginPath();
          a.ellipse(0.1, 1.215, 0.014, 0.019, 0, 0, 7);
          a.fill();
          a.fillStyle = '#a3261f';
          a.beginPath();
          a.arc(0.1, 1.215, 0.007, 0, 7);
          a.fill();
        }
        for (const s of [-1, 1]) {
          const [x, y] = arm(0.13, 0.035);
          a.fillStyle = '#7d1c1a';
          a.beginPath();
          a.ellipse(s * x, y, 0.022, 0.028, s * 0.5, 0, 7);
          a.fill();
          a.strokeStyle = '#d8b13c';
          a.lineWidth = 0.0035;
          a.stroke();
        }
      }
    }, back);
  }
  g.save();
  g.globalCompositeOperation = 'soft-light';
  g.globalAlpha = k === 'nylon' || k === 'leather' ? 0.4 : 0.55;
  for (let x = 0; x < W; x += 256) for (let y = 0; y < W; y += 256) g.drawImage(grain(), x, y);
  g.restore();
  if (k === 'leather' || k === 'nylon' || k === 'camo') {
    h.save();
    h.globalAlpha = 0.31;
    for (let x = 0; x < W; x += 256) for (let y = 0; y < W; y += 256) h.drawImage(grain(), x, y);
    h.restore();
  }
  return cloth(
    S.pack(),
    [1.24, 1.6, 1.15],
    '#fff',
    [0, 0, 0],
    { leather: 0.51, nylon: 0.65, puffer: 0.62, uni: 0.8 }[k] || 0.93,
  );
});
const bagG = memo(() =>
  merge(
    [
      loft(
        [[-0.84, 0.05, 0.14], [-0.81, 0.072, 0.175], [-0.64, 0.066, 0.17], [-0.52, 0.045, 0.15], [-0.51, 0.03, 0.14]],
        22,
        0.045,
        7,
      ),
      ...[-0.05, 0.05].map((z) => loft([[-0.54, 0.004, 0.004, 0, z * 1.4], [-0.38, 0.004, 0.004, 0, z * 0.5]], 6)),
    ].map((g) => paint(g, '#ffffff')),
  )
);
const SPH = () => new THREE.Sphere(V3(0, 0.9, 0), 1.3);

export function makePerson(o, { light = false, sit = false, lite = false } = {}) {
  const f = FACES[o.face],
    fem = !f.m && !o.kid,
    gran = light && f.old > 0.6 && fem,
    dress = light && o.dress,
    g = new THREE.Group(),
    IN = new THREE.Group();
  g.add(IN);
  if (sit) IN.position.y = -0.05;
  const bench = sit && benchOutfit(o, light, lite || LITE, f.skin);
  const bone = (p, x, y, z) => {
      const b = new THREE.Bone();
      b.position.set(x, y, z);
      p.add(b);
      return b;
    },
    mesh = (q, m, p) => {
      const n = new THREE.Mesh(q, m);
      p.add(n);
      return n;
    },
    root = bone(IN, 0, 0, 0),
    body = bone(IN, 0, 0.98, 0),
    head = bone(body, 0, 0.526, 0.004),
    L = {};
  const rest = 0.12 + (o.k === 'puffer' && !light ? 0.07 : 0) + (o.belly ? 0.03 : 0) - 0.03,
    skin = tone(f.skin),
    glove = !light && !o.nog && (fem || o.kid) ? plain(o.kid ? o.hc : '#241f1e', 0.9) : skin,
    low = (light && !o.gear) || new THREE.Color(o.shoe).getHSL({}).l > 0.4,
    bareL = dress,
    slimA = fem ? 0.86 : o.kid ? 0.92 : 1,
    slimL = fem ? 0.92 : 1;
  for (const s of [-1, 1]) {
    const sp = bone(body, s * SH[0], SH[1] - 0.98, SH[2]),
      sh = bone(sp, 0, 0, 0),
      el = bone(sh, s * 0.02, -0.3, 0),
      hip = bone(IN, s * HIP[0], HIP[1], 0),
      kn = bone(hip, s * 0.014, -0.45, 0);
    sp.userData.shoulder = true;
    sp.rotation.z = s * rest;
    sh.rotation.z = s * (TH - rest);
    if (bench) {
      hip.position.copy(bench.soles[s < 0 ? 0 : 1]);
      L[s] = { sh, el, hip, kn, grip: () => {} };
      continue;
    }
    hip.rotation.z = s * TL;
    const palm = mesh(handG(s, 0), glove, el);
    let fs = null;
    const grip = (on) => {
      if (on && !fs) {
        fs = mesh(handG(-s, 1), glove, el);
        restFist(fs, s);
        L[s].fs = fs;
      }
      if (fs) fs.visible = on;
      palm.visible = !on;
    };
    mesh(shoeG(low ? 1 : 0, o.shoe, fem && light && o.dress ? 1 : 0), shoeM(), kn);
    L[s] = { sh, el, hip, kn, grip };
  }
  const l = L[-1],
    r = L[1],
    wrists = bench ? [bone(root, 0, 0, 0), bone(root, 0, 0, 0)] : [],
    bones = [root, body, l.sh, r.sh, l.el, r.el, l.hip, r.hip, l.kn, r.kn, ...wrists];
  IN.updateMatrixWorld(true);
  const sk = new THREE.Skeleton(
    bones,
    bones.map((b) => new THREE.Matrix4().copy(b.matrixWorld).invert().multiply(IN.matrixWorld)),
  );
  const wear = (q, m) => {
      const n = new THREE.SkinnedMesh(q, m);
      n.bind(sk, new THREE.Matrix4());
      n.boundingSphere = SPH();
      IN.add(n);
      return n;
    },
    F = fem ? 1 : 0;
  const long = !light && o.long,
    kind = light ? (dress ? 'dress' : 'tee') : long ? 'half' : 'coat',
    TK = light ? o.sk : o.k,
    sleeve = light ? (gran ? 'l' : 's') : 'c',
    neck = light ? 'crew' : TK === 'wool' ? 'lapel' : 'stand';
  if (bench) {
    wear(bench.geo, bench.material);
    bench.bind(body, wrists, [l.hip, r.hip], g.scale);
  } else {
    wear(
      topGeo(kind, sleeve, neck, F, o.belly ? 1 : 0, TK === 'puffer' && !light ? 1 : 0, sit ? 1 : 0),
      topMat(
        TK,
        light ? o.top : o.coat,
        light ? 'light' : 'warm',
        [
          gran ? o.cardi || '#6d5a4e' : '',
          HEMS[kind],
          o.stripe && !light ? 1 : '',
          o.gear || (o.med ? 'med' : ''),
          o.riot ? 1 : '',
        ].join('|'),
        f.seed,
      ),
    );
    wear(legGeo(bareL ? 1 : 0), bareL ? tone(gran ? '#a9806a' : f.skin) : legMat(o.leg, o.lk === 'denim'));
    if (sleeve === 's') wear(armG(), skin);
    for (const s of [-1, 1]) {
      L[s].sh.rotation.z = 0;
      L[s].hip.rotation.z = 0;
      L[s].sh.scale.set(slimA, 1, slimA);
      L[s].hip.scale.set(slimL, 1, slimL);
    }
  }
  // The atlas is only needed for secondary gear and the fallback head.
  let atlas;
  const detail = () => atlas ??= personMaterial(o, light, lite);
  throat(body, f);
  const hat = light ? (f.old > .95 && fem ? 'scarf' : 'none') : o.hat;
  if (!attach(head, detail, o, hat, o.locks || 0, .032, lite)) {
    const hd = mesh(headGeometry(o.face, 0, { hat, locks: o.locks || 0, lite, neck: false }), detail(), head);
    hd.position.y = .032;
  }
  if (o.kid) head.scale.setScalar(1.17);
  if (!light && !o.gear && TK === 'wool' && !(o.hat === 'scarf')) mesh(scarfG(), detail(), body);
  if (o.gear) {
    const q = mesh(merge(gearOf({ ...o, w: 1 })), detail(), body);
    q.position.y = -0.98;
    q.scale.set(1.13, 1, 1.17);
    if (o.gear === 'cop') q.position.z = 0.002;
  }
  if (o.gear === 'cop') mesh(backG(), backM(), body);
  if (o.bag && !sit) mesh(bagG(), plain(o.hat === 'ushanka' ? '#a39f92' : o.bag, 0.7), L[1].el);
  const k = o.kid ? 0.94 : 1 + (o.w - 1) * (fem ? 0.75 : 0.8), W = fem && o.w < 1 ? 0.93 : k;
  const N = 0.92;
  g.scale.set(o.h * W * N, o.h, o.h * W * 0.96);
  if (!o.kid) head.scale.set(1 / W / N, 1, 1 / W / 0.96);
  return {
    g,
    l: [L[-1].hip, L[1].hip],
    arms: [L[-1].sh, L[1].sh],
    kn: [L[-1].kn, L[1].kn],
    el: [L[-1].el, L[1].el],
    head,
    body,
    grip: (a, b) => {
      L[-1].grip(a);
      L[1].grip(b);
    },
    hold3: { body, arms: [L[-1].sh, L[1].sh], el: [L[-1].el, L[1].el], fist: (i) => L[i ? 1 : -1].fs },
  };
}
const scarfG = memo(() =>
  UV(
    loft(
      [[0.42, 0.098, 0.094, 0, -0.01], [0.455, 0.106, 0.106, 0, -0.006], [0.5, 0.092, 0.1, 0, -0.004], [
        0.535,
        0.078,
        0.088,
        0,
        -0.004,
      ], [0.53, 0.066, 0.07, 0, -0.006]],
      32,
      0.03,
      4,
    ),
    REG.scarf,
  )
);
// надпись на спине отдельной полоской: на ткань её не нарисовать, вылезет на бока
const backG = memo(() => {
  const g = new THREE.PlaneGeometry(0.27, 0.066, 12, 1).rotateY(Math.PI), P = g.attributes.position;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i);
    P.setXYZ(i, x, P.getY(i) + 0.255, -0.181 + x * x * 1.9);
  }
  g.computeVertexNormals();
  return g;
});
const backM = memo(() => {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#0d1220';
  g.fillRect(0, 0, 512, 128);
  g.font = '700 92px Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#dfe3e4';
  g.fillText('МІЛІЦЫЯ', 256, 69, 480);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.7 });
});
