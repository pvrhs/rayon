import * as THREE from 'three';
import { canvas, clamp, lerp, loft, merge, rng, smooth, tex, tileNoise } from '../core/utils.js';

// Люди района. Все выдуманные: лица рисует код, ни одного настоящего фото здесь нет.
// На человека один лист 1024×1024: сверху лицо, снизу куртка, рукав, штаны и мелочи.
const HH = 0.232, mm = 0.001;
const RING = [
  [0, 0.026, 0.022, 0.062],
  [0.008, 0.037, 0.037, 0.05],
  [0.02, 0.05, 0.058, 0.034],
  [0.035, 0.06, 0.076, 0.018],
  [0.055, 0.066, 0.086, 0.008],
  [0.08, 0.07, 0.092, 0.002],
  [0.105, 0.073, 0.096, -0.003],
  [0.13, 0.0755, 0.099, -0.005],
  [0.155, 0.0765, 0.1, -0.007],
  [0.18, 0.073, 0.096, -0.009],
  [0.2, 0.063, 0.084, -0.011],
  [0.216, 0.046, 0.063, -0.013],
  [0.227, 0.026, 0.037, -0.014],
  [0.232, 0.002, 0.002, -0.014],
];
const ringAt = (y) => {
  let i = 0;
  while (i < RING.length - 2 && RING[i + 1][0] < y) i++;
  const p = RING[Math.max(0, i - 1)],
    a = RING[i],
    b = RING[i + 1],
    q = RING[Math.min(RING.length - 1, i + 2)],
    h = b[0] - a[0],
    t = clamp((y - a[0]) / h, 0, 1);
  return [1, 2, 3].map((k) => {
    const m0 = ((b[k] - p[k]) / (b[0] - p[0])) * h, m1 = ((q[k] - a[k]) / (q[0] - a[0])) * h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * a[k] + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * b[k] + (t3 - t2) * m1;
  });
};
const angOf = (t) => Math.PI * (0.55 * t + 0.45 * t * t * t);
const G2 = (x, y, cx, cy, sx, sy) => Math.exp(-(((x - cx) / sx) ** 2) - ((y - cy) / sy) ** 2);
export const headForm = (face) => {
  const f = FACES[face];
  return (a, y) => base(f, a, clamp(y, 0, HH));
};
const NOSE = [
  [0.066, 0],
  [0.072, 0.007],
  [0.078, 0.0175],
  [0.084, 0.0205],
  [0.092, 0.017],
  [0.103, 0.0115],
  [0.114, 0.0075],
  [0.125, 0.0045],
  [0.138, 0.001],
  [0.15, 0],
];
const line = (T, x) => {
  if (x <= T[0][0]) return T[0][1];
  for (let i = 1; i < T.length; i++) {
    if (x <= T[i][0]) {
      const k = (x - T[i - 1][0]) / (T[i][0] - T[i - 1][0]);
      return T[i - 1][1] + (T[i][1] - T[i - 1][1]) * k * k * (3 - 2 * k);
    }
  }
  return T.at(-1)[1];
};

function base(f, a, y) {
  const [W, D, cz] = ringAt(y),
    jaw = 1 + (f.jaw - 1) * Math.exp(-(((y - 0.03) / 0.045) ** 2)),
    wd = f.wide * jaw,
    s = Math.sin(a),
    c = Math.cos(a),
    q = Math.pow(Math.pow(Math.abs(c), 2.2) + Math.pow(Math.abs(s), 2.2), -1 / 2.2);
  return [s * q * W * wd, c * q * D + cz];
}
function skull(f, a, y) {
  let [x, z] = base(f, a, y);
  if (Math.cos(a) < 0.05) return [x, z];
  const ax = Math.abs(x), k = clamp(Math.cos(a) * 3, 0, 1), m = f.m;
  let d = line(NOSE, y) * f.nose * Math.exp(-((x / (y < 0.095 ? 0.0085 * f.noseW : 0.0068)) ** 2)) +
    0.0075 * f.noseW * G2(ax, y, 0.0112 * f.noseW, 0.0775, 0.0046, 0.0052);
  d += -0.0068 * G2(ax, y, 0.032, 0.118, 0.0165, 0.0105) + 0.0056 * G2(ax, y, 0.0315, 0.1165, 0.012, 0.0068) +
    (0.0026 + 0.0022 * m + 0.0028 * (f.ridge || 0)) * G2(ax, y, 0.026, 0.1325, 0.021, 0.0062) +
    (0.0025 + f.cheek * 0.003) * G2(ax, y, 0.045, 0.091, 0.017, 0.014) -
    0.003 * f.thin * G2(ax, y, 0.045, 0.058, 0.016, 0.018);
  d += 0.004 * G2(x, y, 0, 0.052, 0.025, 0.014) + 0.0034 * f.lips * G2(x, y, 0, 0.0565, 0.0185, 0.0035) +
    0.0042 * f.lips * G2(x, y, 0, 0.0472, 0.0155, 0.0042) - 0.0034 * G2(x, y, 0, 0.0523, 0.021, 0.0017) -
    0.003 * G2(x, y, 0, 0.0385, 0.015, 0.0042) + 0.006 * f.chin * G2(x, y, 0, 0.018, 0.017, 0.012) -
    0.0012 * f.old * G2(ax, y, 0.029 + (0.07 - y) * 0.25, 0.066, 0.0035, 0.014);
  return [x, z + d * k];
}
export const UV = (g, [x0, y0, x1, y1]) => {
  const u = g.attributes.uv, p = g.attributes.position;
  if (u.getY(0) === 0 && u.getY(u.count - 1) === 1 && p.getY(0) > p.getY(u.count - 1)) [y0, y1] = [y1, y0]; // сверху вниз, как растёт одежда
  for (let i = 0; i < u.count; i++) {
    u.setXY(i, (x0 + (x1 - x0) * clamp(u.getX(i), 0, 1)) / 1024, 1 - (y1 + (y0 - y1) * clamp(u.getY(i), 0, 1)) / 1024);
  }
  return g;
};
export const REG = {
  face: [0, 0, 1024, 512],
  torso: [3, 515, 509, 1021],
  up: [515, 515, 701, 765],
  low: [515, 771, 701, 1021],
  thigh: [707, 515, 893, 765],
  calf: [707, 771, 893, 1021],
  hat: [899, 515, 1021, 637],
  hair: [899, 643, 1021, 765],
  shoe: [899, 771, 1021, 829],
  hand: [899, 835, 1021, 893],
  bag: [899, 899, 1021, 957],
  scarf: [899, 963, 1021, 1021],
};

function headGeo(f, lite) {
  const ys = [];
  const add = (a, b, s) => {
      for (let y = a; y < b - 1e-6; y += s) ys.push(y);
    },
    q = lite ? 1.8 : 1;
  add(0, 0.03, 0.004 * q);
  add(0.03, 0.14, 0.0021 * q);
  add(0.14, 0.2, 0.007 * q);
  add(0.2, 0.2319, 0.0032 * q);
  ys.push(HH);
  const N = lite ? 56 : 92, P = [], U = [], I = [];
  ys.forEach((y, i) => {
    for (let k = 0; k <= N; k++) {
      const t = (k / N) * 2 - 1, [x, z] = skull(f, angOf(t), y);
      P.push(x, y, z);
      U.push((t + 1) / 2, y / HH);
      if (i && k) {
        const m = i * (N + 1) + k;
        I.push(m - N - 2, m - N - 1, m, m - N - 2, m, m - 1);
      }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setIndex(I);
  g.computeVertexNormals();
  return UV(g, REG.face);
}
const hairLine = (f, a) => {
  const b = Math.abs(a);
  return line(
    f.m
      ? [
        [0, 0.186 + f.bald * 0.02],
        [0.5, 0.188 + f.bald * 0.026],
        [0.85, 0.172 + f.bald * 0.02],
        [1.15, 0.142],
        [1.32, 0.104],
        [1.5, 0.112],
        [1.75, 0.135],
        [2.0, 0.07],
        [2.3, 0.045],
        [3.2, 0.04],
      ]
      : [[0, 0.183], [0.6, 0.178], [1.0, 0.15], [1.25, 0.1], [1.45, 0.09], [2, 0.05], [3.2, 0.03]],
    b,
  );
};
function hairGeo(f, th) {
  // пряди: каждая со своей высотой и наклоном, край неровный, у мужиков виски и затылок короче
  const N = 120,
    M = 46,
    P = [],
    U = [],
    I = [],
    r = rng(f.seed + 5),
    ph = [r() * 6, r() * 6, r() * 6],
    side = r() < 0.5 ? -1 : 1,
    K = 34,
    lock = Array.from({ length: K }, () => [r.range(0.55, 1.3), r.range(-1, 1), r()]),
    at = (a, y) => {
      const q = ((a / Math.PI + 1) / 2) * K + Math.sin(y * 34 + ph[0]) * 0.35,
        i = Math.floor(q),
        t = q - i,
        A = lock[((i % K) + K) % K];
      return [A[0], Math.sin(t * Math.PI), A[1], A[2]];
    };
  for (let i = 0; i <= M; i++) {
    for (let k = 0; k <= N; k++) {
      const t = (k / N) * 2 - 1,
        a = Math.PI * t,
        y0 = 0.03 + (HH - 0.03) * Math.sin((i / M) * Math.PI * 0.5),
        [x, z] = base(f, a, y0),
        [hi, bump, , rnd] = at(a, y0),
        fr = Math.cos(a),
        h = hairLine(f, a) + (f.m ? 0.005 : 0.003) * (rnd - 0.5) * 2 +
          (fr > 0.6 && f.m ? 0.004 * Math.sin(a * 13 + ph[1]) : 0),
        m = clamp((y0 - h + 0.002) / 0.01, 0, 1),
        top = smooth(0.145, 0.205, y0);
      const len = f.m ? lerp(0.0032, th * 1.35, top) * (1 + 0.35 * Math.max(0, fr) * top) : th * (0.75 + 0.45 * top),
        o = m > 0 ? len * m * (0.62 + 0.5 * hi * (0.35 + 0.65 * bump)) : -0.006,
        l = Math.hypot(x, z + 0.012) || 1,
        sw = m * top * 0.006 * side * (0.4 + bump);
      P.push(
        x + (x / l) * o + sw,
        y0 + o * top * 1.15 + (f.m ? 0.004 * top * m * bump * (hi - 0.6) : 0),
        z + ((z + 0.012) / l) * o + (f.m && fr > 0.5 ? 0.004 * m * bump * top : 0),
      );
      U.push((k / N) * 6 % 1, i / M);
      if (i && k) {
        const q = i * (N + 1) + k;
        I.push(q - N - 2, q - N - 1, q, q - N - 2, q, q - 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setIndex(I);
  g.computeVertexNormals();
  return UV(g, REG.hair);
}

// ── рисование ──
let NOI = null;
const noiseC = () => {
  if (NOI) return NOI;
  const S = 256,
    n = tileNoise(S, 24, 3, 4041, 0.6),
    b = tileNoise(S, 5, 4, 4042, 0.55),
    [c, g] = canvas(S),
    im = g.createImageData(S, S);
  for (let i = 0; i < S * S; i++) {
    const k = 128 + (n[i] - 0.5) * 150 + (b[i] - 0.5) * 120;
    im.data.set([k, k, k, 255], i * 4);
  }
  g.putImageData(im, 0, 0);
  return (NOI = c);
};
const mixC = (a, b, k) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString();
function paintFace(g, f, r) {
  const toT = (x, y) => {
    let a = 0;
    {
      let lo = 0, hi = 1.5;
      for (let i = 0; i < 22; i++) {
        a = (lo + hi) / 2;
        if (base(f, a, y)[0] < Math.abs(x)) lo = a;
        else hi = a;
      }
    }
    let lo = 0, hi = 1;
    for (let i = 0; i < 20; i++) {
      const m = (lo + hi) / 2;
      if (angOf(m) < a) lo = m;
      else hi = m;
    }
    return Math.sign(x) * lo;
  };
  const P = (x, y) => [(toT(x * mm, clamp(y * mm, 0.001, 0.23)) + 1) * 512, (1 - (y * mm) / HH) * 512];
  const at = (x, y, fn) => {
    const [px, py] = P(x, y), kx = (P(x + 1, y)[0] - P(x - 1, y)[0]) / 2;
    g.save();
    g.translate(px, py);
    g.scale(kx, 512 / HH / 1000);
    fn();
    g.restore();
  };
  const rgba = (c, a) => {
    const q = new THREE.Color(c);
    return `rgba(${Math.round(q.clone().convertLinearToSRGB().r * 255)},${
      Math.round(q.clone().convertLinearToSRGB().g * 255)
    },${Math.round(q.clone().convertLinearToSRGB().b * 255)},${a})`;
  };
  const blob = (x, y, rx, ry, c, a) =>
    at(x, y, () => {
      g.scale(rx, ry);
      const q = g.createRadialGradient(0, 0, 0, 0, 0, 1);
      q.addColorStop(0, rgba(c, a));
      q.addColorStop(0.5, rgba(c, a * 0.55));
      q.addColorStop(1, rgba(c, 0));
      g.fillStyle = q;
      g.fillRect(-1, -1, 2, 2);
    });
  const both = (fn) => {
      fn(-1);
      fn(1);
    },
    path = (pts, w, c) => {
      g.strokeStyle = c;
      g.lineWidth = w;
      g.lineCap = 'round';
      g.lineJoin = 'round';
      g.beginPath();
      const q = pts.map((p) => P(...p));
      g.moveTo(...q[0]);
      for (let i = 1; i < q.length - 1; i++) {
        g.quadraticCurveTo(...q[i], (q[i][0] + q[i + 1][0]) / 2, (q[i][1] + q[i + 1][1]) / 2);
      }
      g.lineTo(...q.at(-1));
      g.stroke();
    };
  const sk = f.skin, dk = mixC(sk, '#4a2418', 0.55), red = mixC(sk, '#c0503f', 0.6), old = f.old;
  g.fillStyle = sk;
  g.fillRect(0, 0, 1024, 512);
  blob(0, 165, 55, 30, '#fff0dc', 0.16);
  both((s) => {
    blob(s * 40, 84, 24, 20, red, 0.42 + f.flush * 0.3);
    blob(s * 32, 121, 20, 10, dk, 0.24);
    blob(s * 19, 117, 7, 11, dk, 0.26);
    blob(s * 58, 60, 26, 30, dk, 0.22);
    blob(s * 30, 106, 16, 6, mixC(sk, '#5b3a4a', 0.6), 0.22 + old * 0.35);
    blob(s * 62, 130, 18, 26, dk, 0.16);
  });
  blob(0, 84, 13, 10, red, 0.42 + f.flush * 0.35);
  blob(0, 100, 5, 22, '#fff0dc', 0.2);
  blob(0, 70, 15, 5, dk, 0.5);
  blob(0, 39, 20, 6, dk, 0.42);
  blob(0, 18, 22, 12, red, 0.16);
  blob(0, 2, 90, 9, dk, 0.6);
  g.save();
  g.globalCompositeOperation = 'soft-light';
  g.globalAlpha = 0.22;
  for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) g.drawImage(noiseC(), i * 256, j * 256);
  g.restore();
  for (let i = 0; i < 40 + f.spots * 260; i++) {
    const x = r.range(-62, 62), y = r.range(20, 180);
    const [px, py] = P(x, y);
    g.fillStyle = rgba(r() < 0.5 ? red : dk, r.range(0.08, 0.3));
    g.beginPath();
    g.ellipse(px, py, r.range(0.8, 2.6), r.range(0.6, 1.7), 0, 0, 7);
    g.fill();
  }
  const wr = (pts, w, a) => {
    path(pts, w, rgba(dk, a));
    path(pts.map(([x, y]) => [x, y - 1.3]), w * 0.8, rgba('#ffe9d6', a * 0.35));
  };
  if (old > 0.15) {
    for (const y of [152, 160, 169]) {
      wr([[-38, y - 2], [-18, y + r.range(0, 3)], [0, y - 1], [20, y + r.range(0, 3)], [38, y - 2]], 1.6, old * 0.42);
    }
    both((s) => {
      for (let k = -1; k < 2; k++) wr([[s * 49, 117 + k * 3], [s * 56, 118 + k * 7]], 1.3, old * 0.45);
      wr([[s * 19, 106], [s * 31, 101], [s * 44, 106]], 1.6, old * 0.5);
      wr([[s * 5, 128], [s * 6, 138]], 1.8, old * 0.45);
      if (!f.m) { for (let k = 0; k < 4; k++) wr([[s * (3 + k * 5), 60], [s * (3 + k * 5.5), 66]], 1, old * 0.35); }
    });
  }
  both((s) => wr([[s * 15, 80], [s * 22, 71], [s * 28, 58], [s * 29, 47]], 2.4, 0.16 + old * 0.4));
  if (f.ridge) {
    both((s) => {
      wr([[s * 5, 123], [s * 6.5, 131], [s * 5, 139]], 2.2, 0.6);
      wr([[s * 9, 125], [s * 12, 131]], 1.5, 0.4);
      for (let i = 0; i < 16; i++) blob(s * r.range(30, 58), r.range(76, 100), r.range(3, 9), r.range(2, 6), red, 0.16);
      blob(s * 47, 64, 13, 20, dk, 0.42);
      blob(s * 30, 126, 21, 6, dk, 0.35);
    });
  }
  // губы
  const lip = f.m ? mixC(sk, '#8e3f38', 0.45) : f.paint || mixC(sk, '#a8403f', 0.6), L = 23 * (0.85 + f.lips * 0.15);
  at(0, 52, () => {
    g.fillStyle = rgba(mixC(lip, '#3a1010', 0.18), 0.85);
    g.beginPath();
    g.moveTo(-L, 0);
    g.quadraticCurveTo(-9, -6.4 * f.lips, -3.5, -6.6 * f.lips);
    g.quadraticCurveTo(0, -4.4 * f.lips, 3.5, -6.6 * f.lips);
    g.quadraticCurveTo(9, -6.4 * f.lips, L, 0);
    g.quadraticCurveTo(0, 2.2, -L, 0);
    g.fill();
    g.fillStyle = rgba(lip, 0.82);
    g.beginPath();
    g.moveTo(-L, 0);
    g.quadraticCurveTo(0, 2.2, L, 0);
    g.quadraticCurveTo(10, 8.8 * f.lips, 0, 8.8 * f.lips);
    g.quadraticCurveTo(-10, 8.8 * f.lips, -L, 0);
    g.fill();
    g.fillStyle = 'rgba(255,225,215,.2)';
    g.beginPath();
    g.ellipse(0, 4.6, 8, 1.5, 0, 0, 7);
    g.fill();
    g.strokeStyle = 'rgba(48,14,12,.85)';
    g.lineWidth = 1.1;
    g.beginPath();
    g.moveTo(-L - 1, -0.6 + f.mood);
    g.quadraticCurveTo(-8, 1.6, 0, 0.7);
    g.quadraticCurveTo(8, 1.6, L + 1, -0.6 + f.mood);
    g.stroke();
  });
  both((s) => {
    blob(s * L, 51, 4, 4, dk, 0.45);
    at(s * 7.4 * f.noseW, 73.5, () => {
      g.fillStyle = 'rgba(36,12,10,.85)';
      g.beginPath();
      g.ellipse(0, 0, 3.5, 1.7, s * 0.3, 0, 7);
      g.fill();
    });
    path([[s * 15 * f.noseW, 81], [s * 16 * f.noseW, 76], [s * 12 * f.noseW, 73]], 2, rgba(dk, 0.5));
  });
  // глаза
  both((s) =>
    at(s * 31.5, 116.5, () => {
      g.scale(s * 1.1, 1.16);
      const w = 14.2,
        o = f.eye,
        U = () => {
          g.moveTo(-w, 1.6);
          g.bezierCurveTo(-8, -6.6 * o, 5, -7.4 * o, w, -1);
        },
        lid = () => {
          g.beginPath();
          U();
          g.bezierCurveTo(7, 5.2 * o, -6, 5.8 * o, -w, 1.6);
        };
      g.save();
      lid();
      g.clip();
      g.fillStyle = '#ebe5dc';
      g.fillRect(-20, -12, 40, 24);
      g.fillStyle = 'rgba(170,80,70,.35)';
      g.beginPath();
      g.ellipse(-w, 1.6, 4.5, 3, 0, 0, 7);
      g.fill();
      const q = g.createRadialGradient(-0.3, -0.6, 1.4, -0.3, -0.6, 6);
      q.addColorStop(0, mixC(f.iris, '#0a0705', 0.35));
      q.addColorStop(0.55, mixC(f.iris, '#ffffff', 0.12));
      q.addColorStop(0.85, f.iris);
      q.addColorStop(1, '#12100f');
      g.fillStyle = q;
      g.beginPath();
      g.arc(-0.3, -0.6, 6, 0, 7);
      g.fill();
      g.fillStyle = '#070606';
      g.beginPath();
      g.arc(-0.3, -0.6, 2.5, 0, 7);
      g.fill();
      const sh = g.createLinearGradient(0, -7, 0, 2);
      sh.addColorStop(0, 'rgba(25,12,10,.5)');
      sh.addColorStop(1, 'rgba(25,12,10,0)');
      g.fillStyle = sh;
      g.fillRect(-20, -12, 40, 16);
      g.fillStyle = 'rgba(255,255,255,.92)';
      g.beginPath();
      g.arc(s * 1.8 - 0.3, -2.5, 1.05, 0, 7);
      g.fill();
      g.restore();
      g.strokeStyle = f.m ? 'rgba(42,22,16,.9)' : 'rgba(18,10,9,.96)';
      g.lineWidth = f.m ? 1.3 : 2;
      g.beginPath();
      U();
      g.stroke();
      g.strokeStyle = rgba(dk, 0.6);
      g.lineWidth = 0.8;
      g.beginPath();
      g.moveTo(-w, 1.6);
      g.bezierCurveTo(-6, 6 * o, 7, 5.4 * o, w, -1);
      g.stroke();
      g.lineWidth = 1.2;
      g.strokeStyle = rgba(dk, 0.72);
      g.beginPath();
      g.moveTo(-w + 1, -3.5);
      g.bezierCurveTo(-7, -10.5 * o, 7, -11.5 * o, w + 2, -4 + old * 3);
      g.stroke();
      if (!f.m) {
        g.strokeStyle = 'rgba(18,10,9,.8)';
        g.lineWidth = 0.6;
        for (let k = 0; k < 9; k++) {
          const x = -5 + k * 2.3, y = -5.8 * o * (1 - ((x - 1) / 17) ** 2);
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x + 1 + k * 0.25, y - 3);
          g.stroke();
        }
      }
    })
  );
  // брови, волосы, щетина
  const hc = f.hair,
    hs = (x, y, dx, dy, w, a, c = hc) => {
      const [px, py] = P(x, y);
      g.strokeStyle = rgba(mixC(c, r() < 0.5 ? '#000000' : '#ffffff', r.range(0, 0.22)), a);
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(px, py);
      g.lineTo(px + dx * 3.6, py - dy * 2.2);
      g.stroke();
    };
  both((s) => {
    for (let i = 0; i < 190 * f.brow; i++) {
      const k = r(), x = 13 + k * 33, y = 131 + Math.sin(k * 2.5) * 5.5 + r.range(-2.5, 2.5) * f.brow * (1 - k * 0.55);
      hs(
        s * x,
        y,
        s * r.range(1.5, 3.4),
        r.range(0.4, 2) * (1 - k * 1.3),
        1.15,
        0.6,
        f.browC || mixC(hc, '#241a14', 0.35),
      );
    }
  });
  if (f.beard) {
    const full = f.beard > 1, n = full ? 5200 : 3400;
    for (let i = 0; i < n; i++) {
      const x = r.range(-64, 64), y = r.range(2, 92), b = Math.abs(x), up = b < 30 ? 69 : 44 + (b - 30) * 1.25;
      if (y > up || (b < 21 && y > 43 && y < 62) || (b < 7 && y > 33 && y < 43)) continue;
      const e = clamp((up - y) / 9, 0, 1);
      if (full) hs(x, y, Math.sign(x) * r.range(-0.3, 1), -r.range(1.4, 3.6), 1.1, 0.55 * e);
      else {
        const [px, py] = P(x, y);
        g.fillStyle = rgba(mixC(hc, '#30303a', 0.5), 0.34 * e);
        g.fillRect(px, py, 1.3, 1.3);
      }
    }
    blob(0, 25, 58, 32, mixC(hc, '#2a2a30', 0.5), full ? 0.45 : 0.22);
  }
  if (f.stache) {
    for (let i = 0; i < 700; i++) {
      const x = r.range(-24, 24), y = 63 + r.range(-4.5, 5) - Math.abs(x) * 0.2;
      hs(x, y, Math.sign(x) * r.range(0.5, 2), -r.range(1, 2.8), 1.2, 0.7);
    }
  }
  if (!f.shave) {
    for (let px = 0; px < 1024; px += 3) {
      const h = hairLine(f, angOf(px / 512 - 1));
      for (let q = 0; q < 3; q++) {
        g.fillStyle = rgba(mixC(hc, sk, 0.12), 0.34);
        g.fillRect(px, 0, 3, Math.max(0, (1 - (h + r.range(-0.002, 0.008)) / HH) * 512));
      }
    }
  }
  for (let i = 0; i < (f.shave ? 0 : 9000); i++) {
    const t = r.range(-1, 1), a = angOf(t), y = r.range(0.03, HH), h = hairLine(f, a), e = clamp((y - h) / 0.008, 0, 1);
    if (r() > e) continue;
    g.strokeStyle = rgba(mixC(hc, r() < 0.55 ? '#000000' : '#ffffff', r.range(0, 0.2)), 0.8);
    g.lineWidth = r.range(1.2, 2.6);
    const px = (t + 1) * 512, py = (1 - y / HH) * 512;
    g.beginPath();
    g.moveTo(px, py);
    g.lineTo(px + r.range(-3, 3), py + r.range(6, 13));
    g.stroke();
  }
}
function cloth(g, [x0, y0, x1, y1], c, r, { k = 'wool', folds = 14, dir = 0 } = {}) {
  const w = x1 - x0, h = y1 - y0;
  g.save();
  g.beginPath();
  g.rect(x0 - 3, y0 - 3, w + 6, h + 6);
  g.clip();
  g.translate(x0, y0);
  g.fillStyle = c;
  g.fillRect(-3, -3, w + 6, h + 6);
  if (k === 'puffer') {
    const n = Math.max(4, Math.round(h / 52)), H = h / n;
    for (let i = 0; i < n; i++) {
      const q = g.createLinearGradient(0, i * H, 0, (i + 1) * H);
      q.addColorStop(0, 'rgba(0,0,0,.55)');
      q.addColorStop(0.16, 'rgba(255,255,255,.1)');
      q.addColorStop(0.42, 'rgba(255,255,255,.2)');
      q.addColorStop(0.85, 'rgba(0,0,0,.16)');
      q.addColorStop(1, 'rgba(0,0,0,.6)');
      g.fillStyle = q;
      g.fillRect(-3, i * H, w + 6, H + 1);
      for (let j = 0; j < w / 13; j++) {
        const x = r() * w;
        g.strokeStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${r.range(0.05, 0.18)})`;
        g.lineWidth = r.range(1, 3);
        g.beginPath();
        g.moveTo(x, i * H + 1);
        g.quadraticCurveTo(x + r.range(-6, 6), i * H + H * 0.25, x + r.range(-9, 9), i * H + H * r.range(0.3, 0.5));
        g.stroke();
      }
    }
  }
  if (k === 'plaid') {
    for (let x = 0; x < w; x += 42) {
      g.fillStyle = 'rgba(0,0,0,.34)';
      g.fillRect(x, 0, 17, h);
      g.fillStyle = 'rgba(255,255,255,.24)';
      g.fillRect(x + 27, 0, 3, h);
    }
    for (let y = 0; y < h; y += 42) {
      g.fillStyle = 'rgba(0,0,0,.34)';
      g.fillRect(0, y, w, 17);
      g.fillStyle = 'rgba(255,255,255,.24)';
      g.fillRect(0, y + 27, w, 3);
    }
  }
  if (k === 'flower') {
    for (let i = 0; i < (w * h) / (w < 130 ? 900 : 420); i++) {
      const x = r() * w, y = r() * h, q = r.pick(['#e9dfd0', '#c9606a', '#d9b04a', '#7f9a68']);
      g.fillStyle = q;
      for (let j = 0; j < 5; j++) {
        g.beginPath();
        g.arc(x + Math.cos(j * 1.256) * 3.4, y + Math.sin(j * 1.256) * 3.4, 2.5, 0, 7);
        g.fill();
      }
      g.fillStyle = '#4a3a20';
      g.beginPath();
      g.arc(x, y, 1.6, 0, 7);
      g.fill();
    }
  }
  if (k === 'camo') {
    for (let i = 0; i < (w * h) / 500; i++) {
      g.fillStyle = r.pick(['#2c3022', '#5e5c3e', '#1b1d17', '#6f6a4c']);
      g.beginPath();
      const x = r() * w, y = r() * h;
      g.ellipse(x, y, r.range(6, 22), r.range(4, 11), r() * 3, 0, 7);
      g.fill();
    }
  }
  if (k === 'denim') {
    for (let x = 0; x < w; x += 2) {
      g.fillStyle = `rgba(${r() < 0.5 ? '255,255,255' : '0,0,0'},.07)`;
      g.fillRect(x, 0, 1, h);
    }
    const q = g.createLinearGradient(0, 0, w, 0);
    q.addColorStop(0.3, 'rgba(255,255,255,0)');
    q.addColorStop(0.5, 'rgba(225,232,240,.22)');
    q.addColorStop(0.7, 'rgba(255,255,255,0)');
    g.fillStyle = q;
    g.fillRect(0, 0, w, h);
  }
  if (k === 'knit') {
    for (let x = 0; x < w; x += 7) {
      g.fillStyle = 'rgba(0,0,0,.28)';
      g.fillRect(x, 0, 2.4, h);
      g.fillStyle = 'rgba(255,255,255,.12)';
      g.fillRect(x + 4, 0, 1.6, h);
    }
    for (let y = 0; y < h; y += 5) {
      g.fillStyle = 'rgba(0,0,0,.1)';
      g.fillRect(0, y, w, 1.5);
    }
  }
  for (let i = 0; i < folds; i++) {
    const x = r() * w,
      y = r() * h,
      l = r.range(0.12, 0.34) * h,
      a = (dir ? 1.45 : 0.25) + r.range(-0.5, 0.5),
      wd = r.range(5, 15),
      dx = Math.cos(a) * l,
      dy = Math.sin(a) * l,
      nx = -Math.sin(a),
      ny = Math.cos(a);
    for (const [o, q] of [[0, '0,0,0'], [wd * 0.9, '255,255,255']]) {
      for (const [m, al] of [[1, 0.05], [0.6, 0.06], [0.28, 0.08]]) {
        g.strokeStyle = `rgba(${q},${q[0] === '0' ? (k === 'tee' ? al * 0.55 : al * 1.5) : al * 0.8})`;
        g.lineCap = 'round';
        g.lineWidth = wd * m;
        g.beginPath();
        g.moveTo(x + nx * o, y + ny * o);
        g.quadraticCurveTo(
          x + dx * 0.5 + nx * (o + l * 0.12),
          y + dy * 0.5 + ny * (o + l * 0.12),
          x + dx + nx * o,
          y + dy + ny * o,
        );
        g.stroke();
      }
    }
  }
  g.globalCompositeOperation = 'soft-light';
  g.globalAlpha = k === 'leather' ? 0.3 : 0.34;
  for (let x = 0; x < w; x += 128) for (let y = 0; y < h; y += 128) g.drawImage(noiseC(), x, y, 128, 128);
  g.restore();
}
const front = (g, o, f, light) => { // детали спереди: середина листа 256 смотрит вперёд
  const [x0, y0, , y1] = REG.torso,
    X = 256,
    zip = (c = '#0f0f10') => {
      g.fillStyle = 'rgba(0,0,0,.35)';
      g.fillRect(X - 7, y0, 14, y1 - y0);
      g.fillStyle = c;
      g.fillRect(X - 2.5, y0, 5, y1 - y0);
      g.fillStyle = 'rgba(220,220,215,.55)';
      for (let y = y0; y < y1; y += 6) g.fillRect(X - 1.5, y, 3, 2.4);
    },
    pocket = (y, h, a = 0.5) => {
      for (const s of [-1, 1]) {
        g.save();
        g.translate(X + s * 74, y);
        g.rotate(s * 0.12);
        g.strokeStyle = `rgba(0,0,0,${a})`;
        g.lineWidth = 2.5;
        g.strokeRect(-26, 0, 52, h);
        g.fillStyle = 'rgba(255,255,255,.08)';
        g.fillRect(-26, 2, 52, 3);
        g.restore();
      }
    },
    seam = () => {
      g.strokeStyle = 'rgba(0,0,0,.4)';
      g.lineWidth = 2;
      for (const x of [130, 382]) {
        g.beginPath();
        g.moveTo(x, y0);
        g.lineTo(x, y1);
        g.stroke();
      }
    };
  seam();
  if (light) {
    if (o.sk === 'plaid') {
      g.fillStyle = 'rgba(0,0,0,.25)';
      g.fillRect(X - 9, y0, 18, y1 - y0);
      g.fillStyle = '#e4dfd3';
      for (let y = y0 + 50; y < y1; y += 62) {
        g.beginPath();
        g.arc(X, y, 3.4, 0, 7);
        g.fill();
      }
    }
    return;
  }
  if (o.k === 'wool') {
    g.strokeStyle = 'rgba(0,0,0,.6)';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(X + 5, y0);
    g.lineTo(X + 5, y1);
    g.stroke();
    g.beginPath();
    g.moveTo(X - 46, y0);
    g.lineTo(X - 14, y0 + 150);
    g.lineTo(X + 5, y0 + 176);
    g.moveTo(X + 46, y0);
    g.lineTo(X + 24, y0 + 150);
    g.lineTo(X + 5, y0 + 176);
    g.stroke();
    for (let k = 0; k < 4; k++) {
      const y = y0 + 190 + k * 66;
      g.fillStyle = '#17120f';
      g.beginPath();
      g.arc(X - 9, y, 7, 0, 7);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,.25)';
      g.beginPath();
      g.arc(X - 11, y - 2, 2.4, 0, 7);
      g.fill();
    }
    pocket(y0 + 330, 16, 0.6);
  } else {
    zip(o.k === 'leather' ? '#8a8a86' : '#0f0f10');
    pocket(y0 + (o.long ? 260 : 330), o.k === 'puffer' ? 8 : 74, 0.45);
    if (o.k === 'camo') pocket(y0 + 150, 60, 0.4);
  }
  if (o.stripe) {
    g.fillStyle = '#c9c9c4';
    g.fillRect(x0, y0 + 96, 506, 9);
    g.fillRect(x0, y0 + 114, 506, 5);
  }
};

const D = {
  m: 1,
  wide: 1,
  jaw: 1,
  nose: 1,
  noseW: 1,
  cheek: 0.5,
  thin: 0.3,
  lips: 1,
  chin: 1,
  old: 0,
  eye: 1,
  brow: 1,
  flush: 0.3,
  spots: 0.1,
  mood: 0,
  bald: 0,
  beard: 0,
  stache: 0,
  hair: '#4a3526',
  iris: '#6b7d86',
  skin: '#cfa38c',
  seed: 1,
};
export const FACES = [
  { jaw: 1.12, nose: 1.05, beard: 1, brow: 1.15, hair: '#3a2a1f', iris: '#5d7480', skin: '#cc9f88', seed: 11 },
  {
    m: 0,
    wide: 1.04,
    jaw: 1.05,
    nose: 1.1,
    noseW: 1.12,
    old: 1,
    eye: 0.78,
    brow: 0.45,
    lips: 0.72,
    hair: '#b9b4ac',
    iris: '#75868a',
    skin: '#c99c86',
    flush: 0.7,
    spots: 0.7,
    mood: 0.8,
    seed: 12,
  },
  {
    wide: 1.05,
    jaw: 1.08,
    nose: 1.22,
    noseW: 1.2,
    old: 0.8,
    eye: 0.82,
    stache: 1,
    bald: 0.8,
    hair: '#8c8780',
    iris: '#5c6a5a',
    skin: '#c08d76',
    flush: 0.9,
    spots: 0.5,
    mood: 0.6,
    seed: 13,
  },
  {
    m: 0,
    wide: 0.95,
    jaw: 0.88,
    nose: 0.82,
    noseW: 0.88,
    lips: 1.18,
    eye: 1.14,
    brow: 0.6,
    cheek: 0.9,
    hair: '#8a5c34',
    iris: '#4f7a68',
    skin: '#d8b09b',
    chin: 0.8,
    paint: '#a8484a',
    seed: 14,
  },
  {
    jaw: 0.98,
    nose: 0.95,
    thin: 1,
    brow: 0.9,
    hair: '#7a5a38',
    iris: '#7690a0',
    skin: '#d2a992',
    eye: 0.95,
    mood: 0.5,
    spots: 0.5,
    seed: 15,
  },
  {
    m: 0,
    wide: 1.08,
    jaw: 1.12,
    nose: 1.0,
    noseW: 1.2,
    old: 0.85,
    eye: 0.8,
    brow: 0.5,
    lips: 0.8,
    hair: '#8f4a32',
    iris: '#6b5a40',
    skin: '#cb9d87',
    flush: 0.8,
    spots: 0.6,
    paint: '#93424a',
    seed: 16,
  },
  {
    jaw: 1.05,
    nose: 1.12,
    beard: 2,
    brow: 1.3,
    hair: '#2a201a',
    iris: '#4e3a28',
    skin: '#bd8e74',
    old: 0.25,
    seed: 17,
  },
  {
    m: 0,
    wide: 0.98,
    jaw: 0.92,
    nose: 0.92,
    lips: 1.05,
    eye: 1.05,
    brow: 0.7,
    hair: '#2f221b',
    iris: '#5b4430',
    skin: '#d3a88f',
    old: 0.3,
    paint: '#8d3a40',
    seed: 18,
  },
  {
    jaw: 1.16,
    wide: 1.07,
    nose: 1.0,
    noseW: 1.15,
    beard: 1,
    bald: 1,
    brow: 0.8,
    hair: '#4c4038',
    iris: '#66808e',
    skin: '#c89a84',
    old: 0.4,
    flush: 0.6,
    seed: 19,
  },
  {
    jaw: 0.9,
    wide: 0.97,
    nose: 0.78,
    noseW: 0.9,
    eye: 1.15,
    lips: 1.05,
    brow: 0.7,
    cheek: 1,
    hair: '#a17a4c',
    iris: '#5d88a0',
    skin: '#dcb5a0',
    chin: 0.7,
    flush: 0.7,
    spots: 0.6,
    seed: 20,
  },
  {
    shave: 1,
    bald: 1,
    wide: 0.945,
    jaw: 0.93,
    nose: 1.12,
    noseW: 1.05,
    cheek: 1.5,
    thin: 1.5,
    lips: 0.74,
    chin: 1.15,
    brow: 0.32,
    ridge: 1,
    ear: 1,
    hair: '#c3a27a',
    iris: '#8296a0',
    skin: '#d6a795',
    flush: 0.55,
    spots: 1.5,
    mood: 1.1,
    eye: 0.7,
    old: 0.28,
    seed: 31,
  }, // бритый, под маску
].map((f) => ({ ...D, ...f }));
// лицо под выбор игрока: берём готовое и меняем кожу, волосы, бороду
const OWNF = new Map();
export function faceFor(base, { skin, hair, beard = 0, cut = 0 }) {
  if (!skin && !hair && !beard && !cut) return base;
  const k = [base, skin, hair, beard, cut].join();
  if (OWNF.has(k)) return OWNF.get(k);
  const f = { ...FACES[base] };
  if (skin) f.skin = skin;
  if (hair) f.hair = hair;
  if (beard) {
    f.beard = [0, 0, 1, 2, 0][beard];
    f.stache = beard === 4 || beard === 3 ? 1 : 0;
  }
  if (cut === 1) {
    f.bald = 1;
    f.shave = 1;
  }
  if (cut === 2) f.bald = 0;
  if (f.shave && cut === 2) f.shave = 0;
  FACES.push(f);
  OWNF.set(k, FACES.length - 1);
  return FACES.length - 1;
}
export const dropMaterial = (m) => {
  for (const [k, v] of MATS) if (v === m) MATS.delete(k);
  m.map?.dispose();
  m.dispose();
};
// одежда: k ткань зимой, sk ткань летом
export const PEOPLE = [
  {
    face: 0,
    k: 'puffer',
    coat: '#23262b',
    hat: 'beanie',
    hc: '#17181a',
    leg: '#2b3344',
    lk: 'denim',
    shoe: '#1b1a19',
    w: 1.02,
    h: 1.02,
    sk: 'tee',
    top: '#c9c6bd',
    job: 'phone',
  },
  {
    face: 1,
    k: 'wool',
    coat: '#5b3f38',
    hat: 'scarf',
    hc: '#34506e',
    leg: '#2b2523',
    shoe: '#1a1614',
    w: 1.14,
    h: 0.91,
    long: 1,
    bag: '#6b6446',
    sk: 'flower',
    top: '#3f4f6b',
    dress: 1,
    cardi: '#7b6a5a',
    v: 0.7,
  },
  {
    face: 2,
    k: 'camo',
    coat: '#4a4b38',
    hat: 'ushanka',
    hc: '#3b2d22',
    leg: '#26282a',
    shoe: '#201c18',
    w: 1.1,
    h: 0.99,
    belly: 1,
    sk: 'plaid',
    top: '#8b4a3c',
    bag: '#b2ada1',
    v: 0.95,
  },
  {
    face: 3,
    k: 'puffer',
    coat: '#b9a88f',
    hat: 'beanie',
    hc: '#d5cbbb',
    leg: '#1f2023',
    shoe: '#e0dcd4',
    w: 0.86,
    h: 0.96,
    long: 1,
    locks: 1,
    sk: 'tee',
    top: '#e6e0d6',
    job: 'phone',
    v: 1.3,
  },
  {
    face: 4,
    k: 'nylon',
    coat: '#16181d',
    hat: 'cap',
    hc: '#121315',
    leg: '#16181d',
    stripe: 1,
    shoe: '#d9d7d0',
    w: 0.96,
    h: 1.03,
    sk: 'tee',
    top: '#1d1e21',
    v: 1.45,
    job: 'smoke',
  },
  {
    face: 5,
    k: 'wool',
    coat: '#56604e',
    hat: 'scarf',
    hc: '#6e2430',
    leg: '#2a2522',
    shoe: '#19140f',
    w: 1.16,
    h: 0.9,
    long: 1,
    bag: '#74302a',
    sk: 'flower',
    top: '#6b3c4a',
    dress: 1,
    cardi: '#4f5a52',
    v: 0.75,
  },
  {
    face: 6,
    k: 'leather',
    coat: '#1d1a18',
    hat: 'beanie',
    hc: '#2c2d30',
    leg: '#23252b',
    lk: 'denim',
    shoe: '#151312',
    w: 1.06,
    h: 1.04,
    sk: 'tee',
    top: '#4d5548',
    job: 'smoke',
  },
  {
    face: 7,
    k: 'wool',
    coat: '#2c3140',
    hat: 'none',
    hc: '#8b2f34',
    leg: '#1c1c1f',
    shoe: '#17130f',
    w: 0.9,
    h: 0.97,
    long: 1,
    locks: 1,
    scarf: '#8b2f34',
    bag: '#2b2320',
    sk: 'flower',
    top: '#7c4036',
    dress: 1,
    v: 1.25,
  },
  {
    face: 8,
    k: 'nylon',
    coat: '#37475a',
    hat: 'beanie',
    hc: '#23303d',
    leg: '#2a2b2d',
    shoe: '#1b1a19',
    w: 1.12,
    h: 1.0,
    belly: 1,
    sk: 'tee',
    top: '#41586e',
    v: 1.1,
  },
  {
    face: 9,
    k: 'puffer',
    coat: '#a8432f',
    hat: 'beanie',
    hc: '#2f4a68',
    leg: '#232a3a',
    lk: 'denim',
    shoe: '#3b4652',
    w: 0.8,
    h: 0.74,
    sk: 'tee',
    top: '#d9b23f',
    v: 1.7,
    kid: 1,
  },
];

PEOPLE.push({
  ...PEOPLE[0],
  face: 4,
  k: 'nylon',
  coat: '#49523f',
  hat: 'cap',
  hc: '#2a2c2e',
  leg: '#35363a',
  lk: 'wool',
  w: 0.98,
  h: 0.99,
  top: '#6b7a86',
  job: '',
}, {
  ...PEOPLE[7],
  face: 3,
  k: 'puffer',
  coat: '#5d3a4a',
  hat: 'beanie',
  hc: '#c9bfb0',
  top: '#4f6b57',
  w: 0.92,
  h: 0.94,
  scarf: '#c9bfb0',
}, {
  ...PEOPLE[6],
  face: 8,
  k: 'wool',
  coat: '#3c3a38',
  hat: 'cap',
  hc: '#26241f',
  leg: '#2e2c2a',
  lk: 'wool',
  long: 1,
  w: 1.05,
  h: 1.01,
  sk: 'plaid',
  top: '#4a5a78',
  job: '',
}, {
  ...PEOPLE[8],
  face: 0,
  k: 'camo',
  coat: '#4a4b38',
  hat: 'beanie',
  hc: '#2d2f26',
  belly: 0,
  w: 1.0,
  h: 1.05,
  bag: '#22252a',
  top: '#8a8f94',
  job: '',
});

// 14, 15 милиция: тёмно-синяя форма, кепи; 16, 17 «тихари»: спортивка, кепка или шапка, лицо закрыто. own: одежда одна на все сезоны
PEOPLE.push({
  face: 8,
  own: 1,
  gear: 'cop',
  k: 'uni',
  coat: '#1b2336',
  hat: 'cap',
  hc: '#182034',
  leg: '#1a2133',
  lk: 'wool',
  shoe: '#141312',
  w: 1.06,
  h: 1.03,
  job: '',
}, {
  face: 4,
  own: 1,
  gear: 'cop',
  k: 'uni',
  coat: '#1c2438',
  hat: 'cap',
  hc: '#182034',
  leg: '#1a2133',
  lk: 'wool',
  shoe: '#141312',
  w: 0.99,
  h: 1.02,
  job: 'smoke',
}, {
  face: 0,
  own: 1,
  gear: 'tih',
  mask: 'med',
  k: 'nylon',
  coat: '#17191d',
  hat: 'cap',
  hc: '#111214',
  leg: '#33415c',
  lk: 'denim',
  shoe: '#dcdad4',
  w: 1.07,
  h: 1.04,
  bag: 0,
  job: '',
}, {
  face: 6,
  own: 1,
  gear: 'tih',
  mask: 'bala',
  k: 'nylon',
  coat: '#4b5148',
  hat: 'beanie',
  hc: '#141517',
  leg: '#23252a',
  lk: 'denim',
  shoe: '#2a2c30',
  w: 1.09,
  h: 1.01,
  bag: 0,
  job: 'phone',
});
// 18, 19: подкрепление на три звезды, чёрная форма, лица закрыты
PEOPLE.push({
  face: 8,
  own: 1,
  gear: 'cop',
  riot: 1,
  mask: 'bala',
  k: 'uni',
  coat: '#121417',
  hat: 'beanie',
  hc: '#0e0f11',
  leg: '#131518',
  lk: 'wool',
  shoe: '#0d0d0e',
  w: 1.13,
  h: 1.05,
  job: '',
}, {
  face: 0,
  own: 1,
  gear: 'cop',
  riot: 1,
  mask: 'bala',
  k: 'uni',
  coat: '#121417',
  hat: 'beanie',
  hc: '#0e0f11',
  leg: '#131518',
  lk: 'wool',
  shoe: '#0d0d0e',
  w: 1.1,
  h: 1.02,
  job: '',
});
// 20, 21: бригада скорой
PEOPLE.push({
  face: 8,
  own: 1,
  med: 1,
  k: 'nylon',
  coat: '#b3271f',
  hat: 'none',
  hc: '#1d2b52',
  leg: '#1b2748',
  lk: 'wool',
  shoe: '#1a1a1c',
  w: 1.04,
  h: 1.02,
  job: '',
}, {
  face: 4,
  own: 1,
  med: 1,
  k: 'nylon',
  coat: '#b3271f',
  hat: 'cap',
  hc: '#1d2b52',
  leg: '#1b2748',
  lk: 'wool',
  shoe: '#1a1a1c',
  w: 0.98,
  h: 0.99,
  job: '',
});
// народ с характером: 22-23 алкаши, 24-25 нарики, 26-28 гопники, 29-30 мамы с колясками, 31 бабка с тележкой, 32 дед с палкой, 33 воспиталка, 34-37 малые из садика. safe: их не тронуть
{
  const n = FACES.length;
  FACES.push(
    { ...FACES[8], old: 0.55, flush: 1.7, spots: 1.6, beard: 2, eye: 0.72, bald: 0.6, skin: '#bd7f6b', seed: 41 },
    {
      ...FACES[2],
      old: 0.55,
      flush: 1.8,
      spots: 1.3,
      beard: 2,
      stache: 0,
      eye: 0.7,
      skin: '#b87766',
      hair: '#6d655c',
      seed: 42,
    },
    { ...FACES[4], thin: 1.9, eye: 0.74, spots: 1.2, skin: '#c9b09e', flush: 0.05, jaw: 0.9, beard: 1, seed: 43 },
    { ...FACES[10], thin: 1.7, eye: 0.72, spots: 1.1, skin: '#c4a995', flush: 0.1, seed: 44 },
    { ...FACES[10], seed: 45, flush: 0.5 },
    { ...FACES[9], hair: '#3a2a1f', skin: '#d6ab94', seed: 46 },
  );
  const KID = { ...PEOPLE[9], safe: 1, h: 0.6, w: 0.78, v: 1.1, sad: 1 };
  PEOPLE.push(
    {
      face: n,
      kind: 'alk',
      bottle: 1,
      k: 'wool',
      coat: '#4a443a',
      hat: 'ushanka',
      hc: '#3a332b',
      leg: '#33302b',
      shoe: '#1c1815',
      w: 1.03,
      h: 0.98,
      long: 1,
      sk: 'plaid',
      top: '#5c5546',
      v: 0.62,
      job: '',
    },
    {
      face: n + 1,
      kind: 'alk',
      bottle: 1,
      k: 'nylon',
      coat: '#3e4a52',
      hat: 'beanie',
      hc: '#5a2f2a',
      leg: '#2f3540',
      lk: 'denim',
      shoe: '#29231d',
      w: 1.0,
      h: 0.96,
      sk: 'tee',
      top: '#7d7a6e',
      v: 0.6,
      job: '',
    },
    {
      face: n + 2,
      kind: 'nar',
      k: 'nylon',
      coat: '#2c2f2b',
      hat: 'beanie',
      hc: '#1d1e20',
      leg: '#30343c',
      lk: 'denim',
      shoe: '#8c8a84',
      w: 0.88,
      h: 1.0,
      sk: 'tee',
      top: '#4a4d50',
      job: '',
    },
    {
      face: n + 3,
      kind: 'nar',
      k: 'puffer',
      coat: '#3b3541',
      hat: 'none',
      hc: '#22242a',
      leg: '#24262b',
      shoe: '#6f6c66',
      w: 0.9,
      h: 1.02,
      sk: 'tee',
      top: '#6b5a62',
      job: '',
    },
    {
      face: 4,
      kind: 'gop',
      k: 'nylon',
      coat: '#15203a',
      hat: 'cap',
      hc: '#111214',
      leg: '#15203a',
      stripe: 1,
      shoe: '#e2e0da',
      w: 1.0,
      h: 1.01,
      sk: 'tee',
      top: '#e0ddd4',
      job: 'smoke',
    },
    {
      face: n + 4,
      kind: 'gop',
      k: 'nylon',
      coat: '#17181b',
      hat: 'cap',
      hc: '#3a3d42',
      leg: '#17181b',
      stripe: 1,
      shoe: '#d6d4ce',
      w: 1.05,
      h: 1.0,
      sk: 'tee',
      top: '#2a2c30',
      job: '',
    },
    {
      face: 0,
      kind: 'gop',
      k: 'leather',
      coat: '#191715',
      hat: 'beanie',
      hc: '#121315',
      leg: '#1b2a22',
      stripe: 1,
      shoe: '#dedcd6',
      w: 1.06,
      h: 1.03,
      sk: 'tee',
      top: '#c8c5bc',
      job: '',
    },
    { ...PEOPLE[3], kind: 'mama', safe: 1, pram: 1, coat: '#8a4f5a', hc: '#e0d6c8', bag: 0, job: '', v: 0.95 },
    {
      ...PEOPLE[7],
      kind: 'mama',
      safe: 1,
      pram: 2,
      k: 'puffer',
      coat: '#3f5148',
      hat: 'beanie',
      hc: '#c7a24a',
      bag: 0,
      job: '',
      v: 0.9,
    },
    { ...PEOPLE[1], cart: 1, coat: '#3e4d3c', hc: '#7a2e35', bag: 0, v: 0.6 },
    { ...PEOPLE[2], cane: 1, k: 'wool', coat: '#3b3a37', hat: 'cap', hc: '#2b2a27', bag: 0, long: 1, v: 0.55 },
    {
      ...PEOPLE[7],
      kind: 'vosp',
      safe: 1,
      k: 'puffer',
      coat: '#7c3f8a',
      hat: 'beanie',
      hc: '#ece6dc',
      bag: 0,
      job: '',
    },
    { ...KID },
    { ...KID, face: n + 5, coat: '#2f6f8f', hc: '#c9402f', leg: '#3a3040' },
    { ...KID, coat: '#c98a2b', hc: '#3f7f4d', h: 0.57 },
    { ...KID, face: n + 5, coat: '#8a3f72', hc: '#e2c64a', leg: '#4a2a3a', h: 0.62 },
  );
  PEOPLE[9].safe = 1;
  // 38-44: прохожие в вещах с его страницы. Одеты по набору look, лица свои, выдуманные
  const FAN = { own: 1, face: 0, shoe: '#1b1a19', w: 1, h: 1, job: '' };
  PEOPLE.push(
    { ...FAN, look: [6, 25, 2, 3, 0, 3, 2, 0, 3, 3, 0, 14, 0, 0, 0, 0, 0, 0] },
    { ...FAN, look: [5, 18, 1, 4, 0, 0, 0, 0, 4, 2, 0, 5, 0, 0, 0, 0, 0, 0], v: 1.4 },
    { ...FAN, face: 8, look: [6, 29, 6, 3, 0, 2, 3, 0, 4, 4, 0, 11, 0, 0, 0, 0, 1, 0], v: 1.1 },
    { ...FAN, look: [5, 15, 19, 1, 0, 1, 1, 0, 3, 3, 0, 9, 0, 0, 0, 0, 0, 5] },
    { ...FAN, look: [4, 21, 9, 0, 0, 0, 0, 0, 4, 3, 1, 4, 0, 0, 0, 0, 0, 0], job: 'phone' },
    { ...FAN, look: [6, 30, 20, 2, 0, 0, 0, 0, 3, 2, 0, 1, 0, 23, 0, 1, 0, 0] },
    { ...FAN, look: [6, 0, 14, 6, 0, 1, 1, 2, 3, 2, 0, 3, 3, 0, 7, 0, 0, 0], v: 1.3 },
  );
  // 45-50: школьники с ранцами, их не тронуть
  const PUPIL = { ...PEOPLE[9], safe: 1, h: 0.76, w: 0.82, v: 1.35 };
  PEOPLE.push(
    { ...PUPIL, pack: '#2b4f8a', top: '#e8e6e0', coat: '#39424f', hc: '#7a2b2b', leg: '#22252c' },
    { ...PUPIL, pack: '#8a2f3a', top: '#d9a7b8', coat: '#6b2f45', hc: '#d8d2c4', leg: '#262a38', face: n + 5, h: 0.72 },
    { ...PUPIL, pack: '#3a6a45', top: '#6f8a72', coat: '#2f3a30', hc: '#20242a', leg: '#30343c', h: 0.84 },
    { ...PUPIL, pack: '#b0762a', top: '#8fb0d0', coat: '#4a5f78', hc: '#c7a24a', leg: '#23262d', face: n + 5, h: 0.8 },
    { ...PUPIL, pack: '#1d1f24', top: '#2a2c30', coat: '#23262b', hc: '#17181a', leg: '#2b3344', h: 0.88 },
    { ...PUPIL, pack: '#7a4a8a', top: '#efe9dc', coat: '#c0a8b8', hc: '#e8e2d6', leg: '#3a3040', face: n + 5, h: 0.69 },
  );
}
// маска прямо на листе лица: ткань до переносицы или вся голова с прорезью
function veil(g, o) {
  const Y = (mm) => (1 - mm / 232) * 512, X = 512;
  g.save();
  if (o.mask === 'bala') {
    g.fillStyle = '#15161a';
    g.beginPath();
    g.rect(0, 0, 1024, 512);
    g.ellipse(X, Y(119), 170, 34, 0, 0, 7);
    g.fill('evenodd');
    g.strokeStyle = 'rgba(255,255,255,.07)';
    g.lineWidth = 7;
    g.beginPath();
    g.ellipse(X, Y(119), 174, 38, 0, 0, 7);
    g.stroke();
  } else {
    g.fillStyle = '#101114';
    g.beginPath();
    g.moveTo(X - 232, Y(80));
    g.quadraticCurveTo(X - 90, Y(92), X, Y(103));
    g.quadraticCurveTo(X + 90, Y(92), X + 232, Y(80));
    g.lineTo(X + 236, Y(26));
    g.quadraticCurveTo(X, Y(-14), X - 236, Y(26));
    g.closePath();
    g.fill();
    for (let k = 0; k < 4; k++) {
      g.strokeStyle = 'rgba(255,255,255,.09)';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(X - 200, Y(70 - k * 13));
      g.quadraticCurveTo(X, Y(78 - k * 15), X + 200, Y(70 - k * 13));
      g.stroke();
    }
    g.strokeStyle = '#101114';
    g.lineWidth = 5;
    for (const s of [-1, 1]) {
      g.beginPath();
      g.moveTo(X + s * 230, Y(78));
      g.lineTo(X + s * 300, Y(112));
      g.moveTo(X + s * 232, Y(30));
      g.lineTo(X + s * 305, Y(82));
      g.stroke();
    }
  }
  g.restore();
}
// нашивки: грудь, спина, рукава, кокарда
function badges(g) {
  const [x0, y0, x1, y1] = REG.torso,
    T = (t, x, y, px, c) => {
      g.fillStyle = c;
      g.font = `700 ${px}px Arial, sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(t, x, y);
    };
  g.save();
  g.beginPath();
  g.rect(x0, y0, x1 - x0, y1 - y0);
  g.clip();
  for (const s of [-1, 1]) {
    g.fillStyle = 'rgba(0,0,0,.3)';
    g.fillRect(256 + s * 58 - 30, y0 + 142, 60, 62);
    g.fillStyle = 'rgba(255,255,255,.07)';
    g.fillRect(256 + s * 58 - 30, y0 + 142, 60, 14);
    g.fillStyle = '#10131c';
    g.fillRect(256 + s * 58 - 31, y0 + 122, 62, 17);
    T(s < 0 ? 'МІЛІЦЫЯ' : 'МУС', 256 + s * 58, y0 + 131, 12, '#d8b13c');
  }
  g.fillStyle = '#c9ccd2';
  g.beginPath();
  g.ellipse(256 + 58, y0 + 172, 9, 12, 0, 0, 7);
  g.fill();
  g.fillStyle = '#a3261f';
  g.beginPath();
  g.arc(256 + 58, y0 + 172, 4.5, 0, 7);
  g.fill();
  for (const x of [x0, x1]) {
    g.fillStyle = '#0f1421';
    g.fillRect(x - 84, y0 + 128, 168, 40);
    T('МІЛІЦЫЯ', x, y0 + 149, 32, '#dfe3e4');
  }
  g.restore();
  for (const x of [46, 139]) {
    const X = REG.up[0] + x, Y = REG.up[1] + 62;
    g.fillStyle = '#7d1c1a';
    g.beginPath();
    g.moveTo(X - 17, Y - 20);
    g.lineTo(X + 17, Y - 20);
    g.lineTo(X + 17, Y + 8);
    g.quadraticCurveTo(X + 12, Y + 20, X, Y + 25);
    g.quadraticCurveTo(X - 12, Y + 20, X - 17, Y + 8);
    g.fill();
    g.strokeStyle = '#d8b13c';
    g.lineWidth = 2.5;
    g.stroke();
    T('МУС', X, Y - 11, 10, '#e6c65a');
    g.fillStyle = '#d8b13c';
    g.beginPath();
    g.arc(X, Y + 5, 7, 0, 7);
    g.fill();
  }
  for (const q of [REG.thigh, REG.calf]) {
    for (const x of [46, 139]) {
      g.fillStyle = '#8e1f1c';
      g.fillRect(q[0] + x - 1.5, q[1], 3, q[3] - q[1]);
    }
  }
}
export const gearOf = (o) => { // ремень, погоны, рация, кобура или сумка через плечо
  const w = o.w,
    B = (a, b, c, x, y, z, R0, rz = 0, ry = 0) =>
      UV(new THREE.BoxGeometry(a, b, c).rotateZ(rz).rotateY(ry).translate(x, y, z), R0),
    L = [];
  if (o.gear === 'cop') {
    L.push(
      UV(
        loft(
          [[0.93, 0.192 * w, 0.142], [0.932, 0.197 * w, 0.147], [0.972, 0.197 * w, 0.146], [0.974, 0.19 * w, 0.14]],
          40,
        ),
        REG.shoe,
      ),
      B(0.05, 0.04, 0.012, 0, 0.951, 0.148, REG.scarf),
      B(0.05, 0.15, 0.075, -0.2 * w, 0.88, 0.02, REG.shoe),
      B(0.055, 0.1, 0.035, 0.13 * w, 0.93, 0.135, REG.shoe, 0, 0.6),
      B(0.035, 0.09, 0.028, 0.105 * w, 1.35, 0.118, REG.shoe, 0.1),
      UV(new THREE.CylinderGeometry(0.003, 0.004, 0.09, 6).translate(0.115 * w, 1.43, 0.112), REG.shoe),
    );
    for (const s of [-1, 1]) L.push(B(0.095, 0.01, 0.05, s * 0.125 * w, 1.432, -0.004, REG.shoe, -s * 0.42));
  } else {
    const P = [];
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * 6.2832, x = Math.sin(a), y = 1.16 - x * 0.24;
      P.push(new THREE.Vector3(x * (y > 1.33 ? 0.15 : 0.205) * w, y, Math.cos(a) * 0.15));
    }
    L.push(
      UV(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P, true), 60, 0.009, 6, true), REG.hat),
      UV(
        loft([[-0.075, 0.07, 0.02], [-0.068, 0.082, 0.03], [0.05, 0.082, 0.032], [0.062, 0.07, 0.022]], 20).rotateZ(
          -0.35,
        ).translate(0.085 * w, 1.03, 0.165),
        REG.hat,
      ),
    );
  }
  return L;
};
const hats = { // те же мерки, что у голов в выборе персонажа
  beanie: (L, y) => {
    L.push(
      UV(
        loft(
          [
            [y + 0.135, 0.085, 0.105, 0, -0.004],
            [y + 0.142, 0.089, 0.109, 0, -0.004],
            [y + 0.168, 0.089, 0.109, 0, -0.005],
            [y + 0.175, 0.084, 0.104, 0, -0.005],
            [y + 0.21, 0.079, 0.098, 0, -0.009],
            [y + 0.242, 0.056, 0.07, 0, -0.012],
            [y + 0.262, 0.02, 0.03, 0, -0.012],
            [y + 0.264, 0.001, 0.001, 0, -0.012],
          ],
          40,
          0.012,
          3,
        ),
        REG.hat,
      ),
    );
  },
  cap: (L, y) => {
    L.push(
      UV(
        loft([
          [y + 0.145, 0.083, 0.103, 0, -0.004],
          [y + 0.18, 0.083, 0.103, 0, -0.005],
          [y + 0.225, 0.07, 0.086, 0, -0.008],
          [y + 0.248, 0.03, 0.04, 0, -0.01],
          [y + 0.25, 0.001, 0.001, 0, -0.01],
        ], 40),
        REG.hat,
      ),
    );
    const v = new THREE.CylinderGeometry(0.078, 0.078, 0.006, 28, 1, false, -1.25, 2.5).scale(1, 1, 1.15).rotateX(0.16)
      .translate(0, y + 0.147, 0.066);
    L.push(UV(v, REG.hat));
  },
  ushanka: (L, y) => {
    hats.cap2(L, y);
    for (const s of [-1, 1]) {
      L.push(
        UV(
          new THREE.SphereGeometry(0.046, 16, 12).scale(0.45, 1.35, 1).translate(s * 0.088, y + 0.092, -0.008),
          REG.bag,
        ),
      );
    }
    L.push(
      UV(
        loft(
          [[y + 0.148, 0.094, 0.114, 0, -0.003], [y + 0.155, 0.103, 0.124, 0, -0.003], [
            y + 0.2,
            0.103,
            0.124,
            0,
            -0.004,
          ], [y + 0.208, 0.09, 0.11, 0, -0.004]],
          40,
          0.04,
          8,
        ),
        REG.bag,
      ),
    );
  },
  hood: (L, y) => {
    L.push(
      UV(
        loft(
          [
            [y - 0.07, 0.13, 0.13, 0, -0.03],
            [y + 0.05, 0.102, 0.1, 0, -0.037],
            [y + 0.16, 0.102, 0.106, 0, -0.032],
            [y + 0.24, 0.087, 0.1, 0, -0.018],
            [y + 0.275, 0.03, 0.04, 0, -0.02],
            [y + 0.277, 0.001, 0.001, 0, -0.02],
          ],
          40,
          0.02,
        ),
        REG.hat,
      ),
    );
  },
  cap2: (L, y) => {
    L.push(
      UV(
        loft([[y + 0.19, 0.088, 0.108, 0, -0.005], [y + 0.235, 0.078, 0.096, 0, -0.008], [
          y + 0.258,
          0.03,
          0.04,
          0,
          -0.01,
        ], [y + 0.26, 0.001, 0.001, 0, -0.01]], 36),
        REG.hat,
      ),
    );
  },
  scarf: (L, y) => { // платок: обнимает голову, лицо открыто
    const N = 56, M = 30, P = [], U = [], I = [];
    for (let i = 0; i <= M; i++) {
      for (let k = 0; k <= N; k++) {
        const t = k / N,
          a = (t - 0.5) * Math.PI * 2,
          b = Math.abs(a),
          v = i / M,
          y0 = -0.05 + v * 0.295,
          yy = clamp(y0, 0.001, HH),
          [W, D1, cz] = ringAt(clamp(yy, 0.075, HH)),
          flare = y0 < 0.06
            ? (0.06 - y0) * (0.1 + 0.26 * clamp(b / 1.5 - 0.3, 0, 1)) - (y0 < 0.01 ? clamp(1.2 - b, 0, 1) * 0.012 : 0)
            : 0,
          op = Math.max(0, 1 - (b / (0.78 + 0.1 * Math.sin(v * 3))) ** 6),
          hole = op * clamp((y0 - 0.004) / 0.012, 0, 1) * clamp((0.178 - y0) / 0.012, 0, 1),
          o = 0.013 + flare + 0.0025 * Math.sin(a * 11 + y0 * 50) - hole * 0.045;
        const top = clamp((y0 - 0.2) / 0.045, 0, 1);
        P.push(
          Math.sin(a) * (W + o) * Math.sqrt(1 - top * 0.6),
          y + Math.min(y0, 0.232) + 0.01 * (y0 > 0.19 ? 1 : 0),
          Math.cos(a) * (D1 + o) * Math.sqrt(1 - top * 0.6) + cz,
        );
        U.push((t * 4) % 1, v);
        if (i && k) {
          const q = i * (N + 1) + k;
          I.push(q - N - 2, q - N - 1, q, q - N - 2, q, q - 1);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    g.setIndex(I);
    g.computeVertexNormals();
    L.push(
      UV(g, REG.hat),
      UV(new THREE.SphereGeometry(0.02, 12, 9).scale(1.3, 1, 0.8).translate(0, y - 0.022, 0.093), REG.hat),
    );
    for (const s of [-1, 1]) {
      L.push(
        UV(
          new THREE.ConeGeometry(0.022, 0.09, 8).scale(1, 1, 0.4).rotateZ(s * 0.5).translate(
            s * 0.024,
            y - 0.058,
            0.09,
          ),
          REG.hat,
        ),
      );
    }
  },
};
const ears = (L, y, e = 0) => {
  for (const s of [-1, 1]) {
    const M = new THREE.Matrix4().makeRotationY(s * (0.32 + e * 0.3)).setPosition(
      s * (0.076 - e * 0.0065),
      y + 0.106 - e * 0.004,
      -0.012,
    );
    L.push(
      UV(new THREE.SphereGeometry(0.026, 14, 10).scale(0.28, 1.15 - e * 0.04, 0.68).applyMatrix4(M), REG.hand),
      UV(
        new THREE.TorusGeometry(0.0215, 0.0052, 8, 22, 4.6).rotateZ(-0.7).scale(0.68, 1.32, 1).rotateY(Math.PI / 2)
          .translate(s * 0.006, 0, 0).applyMatrix4(M),
        REG.hand,
      ),
    );
  }
};

// голова отдельно: пригодится и герою
export function headGeometry(face, y, { hat = 'none', locks = 0, lite = false, neck = true } = {}) {
  const f = FACES[face], L = [headGeo(f, lite).translate(0, y, 0)];
  if (neck) {
    L.push(
      UV(
        loft([[y - 0.1, 0.056, 0.058, 0, -0.018], [y + 0.0, 0.05, 0.054, 0, -0.014], [
          y + 0.05,
          0.05,
          0.054,
          0,
          -0.012,
        ]], 20),
        REG.hand,
      ),
    );
  }
  if (hat !== 'scarf') ears(L, y, f.ear);
  if (hats[hat]) hats[hat](L, y);
  if (hat === 'none' && f.bald < 0.9) L.push(hairGeo(f, f.m ? 0.009 : 0.014).translate(0, y, 0));
  if (locks) {
    const q = UV(
      loft(
        [
          [y + 0.15, 0.079, 0.088, 0, -0.022],
          [y + 0.1, 0.087, 0.09, 0, -0.03],
          [y + 0.03, 0.09, 0.086, 0, -0.036],
          [y - 0.05, 0.096, 0.072, 0, -0.052],
          [y - 0.13, 0.09, 0.05, 0, -0.075],
          [y - 0.17, 0.07, 0.03, 0, -0.085],
        ],
        40,
        0.03,
        f.seed,
      ),
      REG.hair,
    );
    if (locks === 2) {
      const P = q.attributes.position, I = q.index.array, K = [];
      for (let i = 0; i < I.length; i += 3) {
        if (
          Math.min(P.getZ(I[i]), P.getZ(I[i + 1]), P.getZ(I[i + 2])) < 0.004 ||
          Math.min(P.getY(I[i]), P.getY(I[i + 1]), P.getY(I[i + 2])) > y + 0.1
        ) K.push(I[i], I[i + 1], I[i + 2]);
      }
      q.setIndex(K);
    }
    L.push(q);
  }
  return merge(L);
}
const MATS = new Map();
export function personMaterial(o, light, lite = false) {
  const key = JSON.stringify(o) + light;
  if (MATS.has(key)) return MATS.get(key);
  const f = FACES[o.face], r = rng(f.seed * 97 + (light ? 1 : 0)), [c, g] = canvas(1024);
  paintFace(g, f, r);
  if (o.mask) veil(g, o);
  const gran = light && !f.m && f.old > 0.6,
    glove = !light && !f.m && !o.kid && !o.nog ? '#241f1e' : null,
    bare = (R0) => {
      cloth(g, R0, f.skin, r, { k: 'skin', folds: 0 });
    },
    half = (R0, col, k) => {
      cloth(g, R0, col, r, { k, folds: 5 });
      g.fillStyle = 'rgba(0,0,0,.35)';
    };
  const TK = light ? (o.sk === 'tee' ? 'tee' : o.sk) : o.k,
    top = light ? o.top : o.coat,
    stripe = (R0, x) => {
      g.fillStyle = '#c9c9c4';
      g.fillRect(R0[0] + x, R0[1], 5, R0[3] - R0[1]);
      g.fillRect(R0[0] + x + 10, R0[1], 5, R0[3] - R0[1]);
    };
  cloth(g, REG.torso, top, r, { k: TK, folds: TK === 'puffer' ? 6 : light ? 15 : 26 });
  front(g, o, f, light);
  if (light) {
    half(REG.up, top, TK);
    bare([REG.up[0], REG.up[1] + 150, REG.up[2], REG.up[3]]);
    g.fillStyle = 'rgba(0,0,0,.4)';
    g.fillRect(REG.up[0], REG.up[1] + 145, 186, 5);
    bare(REG.low);
    if (gran) {
      const kc = o.cardi || '#6d5a4e';
      cloth(g, REG.up, kc, r, { k: 'knit', folds: 6 });
      cloth(g, REG.low, kc, r, { k: 'knit', folds: 6 });
      const [x0, y0, x1, y1] = REG.torso, X = 256;
      for (const s of [-1, 1]) {
        cloth(g, s < 0 ? [x0, y0, X - 62, y0 + (y1 - y0) * 0.62] : [X + 62, y0, x1, y0 + (y1 - y0) * 0.62], kc, r, {
          k: 'knit',
          folds: 6,
        });
      }
    }
  } else {
    cloth(g, REG.up, top, r, { k: TK, folds: 9 });
    cloth(g, REG.low, top, r, { k: TK, folds: 9 });
    g.fillStyle = 'rgba(0,0,0,.45)';
    g.fillRect(REG.low[0], REG.low[3] - 26, 186, 3);
  }
  if (light && o.dress && gran) {
    cloth(g, REG.thigh, '#8f6b56', r, { k: 'wool', folds: 3 });
    cloth(g, REG.calf, '#8f6b56', r, { k: 'wool', folds: 7 });
  } else if (light && o.dress) {
    bare(REG.thigh);
    bare(REG.calf);
  } else {
    cloth(g, REG.thigh, o.leg, r, { k: o.lk || 'wool', folds: 8, dir: 1 });
    cloth(g, REG.calf, o.leg, r, { k: o.lk || 'wool', folds: 13 });
  }
  if (o.stripe) {
    for (const q of light ? [REG.thigh, REG.calf] : [REG.up, REG.low, REG.thigh, REG.calf]) {
      stripe(q, 39);
      stripe(q, 132);
    }
  }
  cloth(g, REG.hat, o.hc, r, { k: o.hat === 'scarf' ? 'flower' : o.hat === 'cap' ? 'wool' : 'knit', folds: 3 });
  cloth(g, REG.hair, f.hair, r, { k: 'hair', folds: 0 });
  for (let i = 0; i < 260; i++) {
    g.strokeStyle = `rgba(${r() < 0.6 ? '0,0,0' : '255,240,220'},${r.range(0.04, 0.15)})`;
    g.lineWidth = r.range(0.6, 2);
    const x = r.range(899, 1021);
    g.beginPath();
    g.moveTo(x, 642);
    g.quadraticCurveTo(x + r.range(-4, 4), 704, x + r.range(-3, 3), 766);
    g.stroke();
  }
  cloth(g, REG.shoe, o.shoe, r, { k: 'leather', folds: 2 });
  cloth(g, REG.hand, glove || mixC(f.skin, '#b0584a', 0.18), r, { k: 'skin', folds: 0 });
  cloth(g, REG.bag, o.hat === 'ushanka' ? '#3a2c22' : o.bag || '#333333', r, { k: 'wool', folds: 6 });
  cloth(g, REG.scarf, o.scarf || (o.k === 'wool' ? o.hc : o.coat), r, { k: o.gear ? 'nylon' : 'knit', folds: 4 });
  if (o.gear === 'cop') {
    badges(g);
    const [a, b, c1, d] = REG.hat;
    for (const y of [b + 34, d - 34]) {
      g.fillStyle = '#d8b13c';
      g.beginPath();
      g.ellipse((a + c1) / 2, y, 5, 9, 0, 0, 7);
      g.fill();
      g.fillStyle = '#a3261f';
      g.beginPath();
      g.arc((a + c1) / 2, y, 2.6, 0, 7);
      g.fill();
    }
  }
  let out = c;
  if (lite) {
    const [c2, g2] = canvas(512);
    g2.imageSmoothingQuality = 'high';
    g2.drawImage(c, 0, 0, 512, 512);
    out = c2;
    c.width = c.height = 0;
  }
  const t = tex(out, { repeat: false }),
    m = new THREE.MeshStandardMaterial({
      map: t,
      bumpMap: t,
      bumpScale: 0.6,
      roughness: o.k === 'leather' && !light ? 0.5 : 0.84,
      side: THREE.DoubleSide,
      envMapIntensity: 1.1,
    });
  MATS.set(key, m);
  return m;
}
export function makePerson(o, { light = false, sit = false, lite = false } = {}) {
  const f = FACES[o.face],
    gran = light && f.old > 0.95 && !f.m,
    g = new THREE.Group(),
    M = personMaterial(o, light, lite),
    w = o.w,
    b = light ? 0.86 : o.k === 'puffer' ? 1.07 : 1,
    fem = f.m ? 0 : 1,
    long = sit ? 0 : light ? o.dress : o.long,
    put = (L, p) => {
      const m = new THREE.Mesh(merge(L), M);
      p.add(m);
      return m;
    },
    joint = (p, x, y, z = 0) => {
      const q = new THREE.Group();
      q.position.set(x, y, z);
      p.add(q);
      return q;
    };
  const hem = long ? (light ? 0.52 : 0.46) : sit ? 0.86 : light ? 0.86 : 0.79, bel = o.belly ? 0.045 : 0.0, S = [];
  for (
    const y of [
      hem,
      hem + 0.02,
      ...[0.6, 0.72, 0.82, 0.92, 1.02, 1.12, 1.22, 1.31, 1.37, 1.41, 1.445, 1.475, 1.5].filter((y) =>
        y > hem + 0.05 && (!light || y < 1.46)
      ),
    ]
  ) {
    const X = line(
        fem
          ? [[0.45, 0.225], [0.8, 0.198], [0.92, 0.192], [1.1, 0.158], [1.28, 0.176], [1.36, 0.178], [1.4, 0.158], [
            1.45,
            0.082,
          ], [1.5, 0.062]]
          : [[0.45, 0.2], [0.8, 0.185], [0.95, 0.178], [1.1, 0.176], [1.28, 0.198], [1.36, 0.2], [1.4, 0.176], [
            1.45,
            0.088,
          ], [1.5, 0.062]],
        y,
      ),
      Z = line(
        [[0.45, 0.165], [0.8, 0.138], [1.0, 0.13], [1.25, 0.134], [1.36, 0.118], [1.42, 0.092], [1.5, 0.064]],
        y,
      ),
      bul = bel * Math.exp(-(((y - 1.03) / 0.14) ** 2)) + (fem ? 0.022 * Math.exp(-(((y - 1.26) / 0.06) ** 2)) : 0);
    S.push([
      y,
      X * w * (y < 1.43 ? b : 1),
      (Z + bul * 0.6) * (0.5 + w * 0.5) * (y < 1.43 ? b : 1),
      0,
      bul * 0.6 - (y > 1.4 ? 0.012 : 0),
    ]);
  }
  const T = [
    UV(loft(S, 44, o.k === 'wool' || light ? 0.012 : 0.02, f.seed), REG.torso),
    UV(
      loft([[0.74, 0.12 * w, 0.1], [0.8, 0.155 * w, 0.118], [0.92, 0.15 * w, 0.11]], 24),
      long ? REG.torso : REG.thigh,
    ),
  ];
  if (!light && o.gear) {
    T.push(
      UV(
        loft(
          [[1.42, 0.1, 0.088, 0, -0.012], [1.45, 0.082, 0.082, 0, -0.01], [1.488, 0.07, 0.076, 0, -0.008], [
            1.492,
            0.066,
            0.072,
            0,
            -0.008,
          ], [1.47, 0.06, 0.064, 0, -0.008]],
          32,
          0.01,
          4,
        ),
        REG.scarf,
      ),
    );
  } else if (!light) {
    T.push(
      UV(
        loft(
          [[1.43, 0.098, 0.09, 0, -0.01], [1.465, 0.1, 0.1, 0, -0.006], [1.5, 0.088, 0.096, 0, -0.004], [
            1.53,
            0.078,
            0.088,
            0,
            -0.004,
          ], [1.525, 0.066, 0.07, 0, -0.006]],
          32,
          0.03,
          4,
        ),
        REG.scarf,
      ),
    );
  }
  if (!light && o.k === 'puffer' && !o.locks) {
    T.push(
      UV(
        new THREE.TorusGeometry(0.088, 0.034, 10, 26, Math.PI * 1.3).rotateZ(-Math.PI * 0.15).rotateX(-Math.PI / 2)
          .rotateY(Math.PI).scale(1.15, 1.2, 1).translate(0, 1.465, -0.045),
        REG.up,
      ),
    );
  }
  if (o.gear) T.push(...gearOf(o));
  put(T, g);
  const head = joint(g, 0, 1.5),
    hd = put([
      headGeometry(o.face, 0, {
        hat: light ? (gran ? 'scarf' : 'none') : o.hat,
        locks: o.locks || (light && o.hat === 'scarf' ? 0 : 0),
        lite,
      }),
    ], head);
  hd.position.y = 0.012;
  const arms = [], el = [], l = [], kn = [], hx = (fem ? 0.158 : 0.176) * w * b;
  for (const s of [-1, 1]) {
    const a = joint(g, s * hx, 1.358), t = light ? 0.8 : b;
    put([
      UV(
        loft(
          [
            [0.046, 0.006, 0.01, -s * 0.016],
            [0.04, 0.03, 0.036, -s * 0.012],
            [0.016, 0.052, 0.058, -s * 0.004],
            [-0.04, 0.059, 0.066],
            [-0.15, 0.052, 0.058],
            [-0.285, 0.046, 0.051],
          ].map((q) => [q[0], q[1] * t, q[2] * t, q[3] || 0]),
          22,
          0.03,
          6 + s,
        ),
        REG.up,
      ),
    ], a);
    const e = joint(a, 0, -0.275),
      F = [
        UV(
          loft(
            [[0.025, 0.036, 0.04], [0.0, 0.0465, 0.051], [-0.12, 0.044, 0.047], [-0.215, 0.04, 0.043], [
              -0.235,
              0.036,
              0.039,
            ], [-0.236, 0.026, 0.03]].map((q) => [q[0], q[1] * (light ? 0.74 : t), q[2] * (light ? 0.76 : t)]),
            20,
            light ? 0 : 0.035,
            16 + s,
          ),
          REG.low,
        ),
        UV(
          loft([[-0.222, 0.02, 0.026], [-0.25, 0.017, 0.031], [-0.29, 0.0155, 0.041], [-0.318, 0.012, 0.039], [
            -0.326,
            0.005,
            0.03,
          ]], 16),
          REG.hand,
        ),
      ];
    for (let k = 0; k < 4; k++) {
      const q = [0.05, 0.057, 0.053, 0.042][k];
      F.push(
        UV(
          new THREE.CapsuleGeometry(0.0082, q, 3, 7).translate(0, -q / 2, 0).rotateZ(-s * 0.42).rotateX(
            -0.06 + k * 0.05,
          ).translate(0, -0.314, 0.029 - k * 0.0195),
          REG.hand,
        ),
      );
    }
    F.push(
      UV(
        new THREE.CapsuleGeometry(0.0095, 0.042, 3, 7).rotateX(-0.6).rotateZ(-s * 0.35).translate(
          -s * 0.01,
          -0.28,
          0.043,
        ),
        REG.hand,
      ),
    );
    if (o.bag && s > 0 && !sit) {
      F.push(
        UV(
          loft(
            [[-0.8, 0.05, 0.14], [-0.77, 0.072, 0.175], [-0.6, 0.066, 0.17], [-0.48, 0.045, 0.15], [-0.47, 0.03, 0.14]],
            22,
            0.045,
            7,
          ),
          REG[o.hat === 'ushanka' ? 'scarf' : 'bag'],
        ),
        ...[-0.05, 0.05].map((z) =>
          UV(new THREE.CylinderGeometry(0.004, 0.004, 0.17, 6).rotateX(z * 4).translate(0, -0.41, z * 0.8), REG.shoe)
        ),
      );
    }
    put(F, e);
    arms.push(a);
    el.push(e);
    const tk = light && o.dress ? 0.78 : 1,
      h = joint(g, s * 0.088 * w, 0.9),
      R1 = sit && !light ? REG.scarf : REG.thigh;
    put([
      UV(
        loft(
          [[0.05, 0.05, 0.06], [0.02, 0.082, 0.094], [-0.06, 0.088, 0.1], [-0.22, 0.079, 0.088], [-0.43, 0.06, 0.066]]
            .map((q) => [q[0], q[1] * tk * (0.6 + w * 0.4), q[2] * tk]),
          24,
          0.02,
          26 + s,
        ),
        sit && !light ? REG.up : R1,
      ),
    ], h);
    const n = joint(h, 0, -0.42);
    put([
      UV(
        loft(
          [[0.03, 0.05, 0.056], [0, 0.0615, 0.068], [-0.12, 0.059, 0.068, 0, -0.006], [-0.3, 0.052, 0.057, 0, -0.002], [
            -0.4,
            0.056,
            0.064,
            0,
            0.004,
          ], [-0.415, 0.05, 0.058, 0, 0.004]].map((q) => [q[0], q[1] * tk, q[2] * tk, 0, q[4] || 0]),
          22,
          light && o.dress ? 0 : 0.04,
          36 + s,
        ),
        REG.calf,
      ),
      UV(
        loft([[-0.34, 0.042, 0.05, 0, 0], [-0.405, 0.043, 0.075, 0, 0.018], [-0.43, 0.046, 0.115, 0, 0.045], [
          -0.455,
          0.0485,
          0.134,
          0,
          0.054,
        ], [-0.468, 0.049, 0.136, 0, 0.054]], 22),
        REG.shoe,
      ),
      UV(
        loft([[-0.462, 0.051, 0.14, 0, 0.054], [-0.482, 0.05, 0.139, 0, 0.054], [-0.483, 0.001, 0.001, 0, 0.05]], 22),
        REG[o.shoe[1] > 'b' ? 'hand' : 'shoe'],
      ),
    ], n);
    l.push(h);
    kn.push(n);
  }
  if (sit && fem && (light || o.long)) {
    put([
      UV(
        loft(
          [
            [0.1, 0.17 * w, 0.115],
            [0.04, 0.196 * w, 0.125],
            [-0.1, 0.206 * w, 0.118],
            [-0.3, 0.206 * w, 0.106],
            [-0.44, 0.208 * w, 0.1],
            [-0.485, 0.206 * w, 0.075],
            [-0.492, 0.17 * w, 0.02],
          ],
          40,
          0.03,
          9,
        ).rotateX(-1.5).translate(0, 0.9, 0),
        REG.torso,
      ),
      UV(
        loft(
          [[0.63, 0.211 * w, 0.09, 0, 0.436], [0.64, 0.213 * w, 0.095, 0, 0.436], [0.74, 0.21 * w, 0.092, 0, 0.44], [
            0.86,
            0.207 * w,
            0.084,
            0,
            0.436,
          ], [0.97, 0.2 * w, 0.066, 0, 0.42]],
          44,
          0.05,
          10,
        ),
        REG.torso,
      ),
    ], g);
  }
  g.scale.setScalar(o.h);
  return { g, l, arms, kn, el, head };
}
