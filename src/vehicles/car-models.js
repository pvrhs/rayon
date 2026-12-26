import * as THREE from 'three';
import { S } from '../core/seasons.js';
import { uazGeometry } from './uaz.js';
import { box, clamp, lerp, merge, paint, rod, smooth } from '../core/utils.js';

// Кузова протяжкой сечений. x вперёд, y вверх, +z направо, руль слева. Крыша со стойками и дырами под стёкла, внутри салон.
// top: линия капота и багажника, gh: силуэт крыши, B: средняя стойка, C: задний край боковых стёкол, ws/rs: где лобовое и заднее
export const SPECS = {
  lada: {
    r: -2.02,
    f: 2.02,
    W: 0.795,
    wx: [-1.212, 1.212],
    R: 0.3,
    belt: 0.92,
    wr: 0.61,
    B: -0.2,
    C: -0.94,
    ws: [0.27, 0.8],
    rs: [-1.25, -0.95],
    face: 'lada',
    chrome: 1,
    top: [[-2.02, 0.84], [-1.96, 0.9], [-1.2, 0.93], [-0.9, 0.93], [0.8, 0.9], [1.7, 0.85], [1.98, 0.82], [2.02, 0.78]],
    gh: [[-1.3, 0.93], [-0.93, 1.33], [-0.8, 1.41], [-0.25, 1.44], [0.18, 1.41], [0.27, 1.37], [0.86, 0.91]],
  },
  wagon: {
    r: -2.02,
    f: 2.02,
    W: 0.795,
    wx: [-1.212, 1.212],
    R: 0.3,
    belt: 0.92,
    wr: 0.61,
    B: -0.2,
    C: -1.72,
    D: -0.98,
    ws: [0.2, 0.8],
    rs: [-1.93, -1.77],
    face: 'lada',
    chrome: 0,
    top: [[-2.02, 0.84], [-1.96, 0.9], [-1.2, 0.93], [-0.9, 0.93], [0.8, 0.9], [1.7, 0.85], [1.98, 0.82], [2.02, 0.78]],
    gh: [[-1.95, 0.92], [-1.78, 1.36], [-1.6, 1.425], [-0.2, 1.44], [0.2, 1.41], [0.86, 0.91]],
  },
  audi: {
    r: -2.18,
    f: 2.18,
    W: 0.845,
    wx: [-1.27, 1.29],
    R: 0.305,
    belt: 0.93,
    wr: 0.6,
    B: -0.14,
    C: -1.12,
    ws: [0.24, 0.99],
    rs: [-1.55, -1.02],
    face: 'audi',
    chrome: 0,
    round: 0.075,
    top: [[-2.18, 0.78], [-2.12, 0.92], [-1.95, 0.95], [-1.3, 0.96], [0.9, 0.93], [1.55, 0.85], [2.0, 0.74], [
      2.14,
      0.69,
    ], [2.18, 0.63]],
    gh: [[-1.62, 0.95], [-1.02, 1.29], [-0.78, 1.365], [-0.4, 1.39], [-0.05, 1.39], [0.2, 1.35], [1.05, 0.92]],
  },
  hatch: {
    r: -1.92,
    f: 2.05,
    W: 0.865,
    wx: [-1.25, 1.28],
    R: 0.315,
    belt: 0.98,
    wr: 0.62,
    B: -0.12,
    C: -1.36,
    ws: [0.3, 1.1],
    rs: [-1.88, -1.5],
    face: 'modern',
    round: 0.09,
    top: [[-1.92, 0.9], [-1.87, 0.98], [0.95, 0.99], [1.55, 0.9], [1.95, 0.76], [2.05, 0.64]],
    gh: [[-1.9, 0.98], [-1.62, 1.36], [-1.3, 1.46], [-0.4, 1.5], [0.0, 1.49], [0.3, 1.44], [1.16, 0.99]],
  },
  sedan: {
    r: -2.3,
    f: 2.3,
    W: 0.9,
    wx: [-1.36, 1.38],
    R: 0.325,
    belt: 0.98,
    wr: 0.63,
    B: -0.1,
    C: -1.22,
    ws: [0.36, 1.2],
    rs: [-1.86, -1.12],
    face: 'modern',
    round: 0.09,
    top: [[-2.3, 0.86], [-2.24, 0.99], [-1.9, 1.03], [1.05, 0.98], [1.7, 0.89], [2.18, 0.74], [2.3, 0.62]],
    gh: [[-1.95, 1.0], [-1.1, 1.34], [-0.8, 1.42], [-0.35, 1.45], [0.05, 1.44], [0.36, 1.39], [1.26, 0.98]],
  },
  suv: {
    r: -2.18,
    f: 2.22,
    W: 0.915,
    wx: [-1.33, 1.34],
    R: 0.36,
    belt: 1.1,
    wr: 0.66,
    B: -0.12,
    C: -1.5,
    ws: [0.34, 1.05],
    rs: [-2.1, -1.74],
    face: 'modern',
    round: 0.09,
    top: [[-2.18, 1.0], [-2.12, 1.1], [0.9, 1.11], [1.6, 1.04], [2.08, 0.9], [2.22, 0.74]],
    gh: [[-2.14, 1.1], [-1.86, 1.5], [-1.55, 1.6], [-0.5, 1.65], [0.05, 1.64], [0.34, 1.57], [1.12, 1.1]],
  },
  van: {
    r: -2.18,
    f: 2.16,
    W: 0.905,
    wx: [-1.38, 1.36],
    R: 0.325,
    belt: 1.03,
    wr: 0.7,
    B: -0.05,
    C: -1.86,
    D: -1.05,
    ws: [0.5, 1.42],
    rs: [-2.14, -1.99],
    face: 'modern',
    round: 0.08,
    top: [[-2.18, 0.95], [-2.12, 1.03], [1.3, 1.04], [1.75, 0.92], [2.06, 0.78], [2.16, 0.65]],
    gh: [[-2.15, 1.03], [-2.03, 1.58], [-1.86, 1.71], [-0.4, 1.77], [0.2, 1.74], [0.5, 1.66], [1.5, 1.04]],
  },
};
// милицейский УАЗ «Хантер»: коробка на высоких колёсах, синяя полоса, маячок, запаска сзади
SPECS.uaz = {
  r: -2.12,
  f: 2.08,
  W: 0.86,
  wx: [-1.2, 1.18],
  R: 0.375,
  belt: 1.27,
  wr: 0.78,
  B: -0.14,
  C: -1.85,
  D: -0.95,
  face: 'uaz',
  max: 17,
  fast: 23,
};
// скорая: высокий белый фургон, красная полоса, 103, синие маячки
SPECS.med = {
  r: -2.62,
  f: 2.5,
  W: 0.99,
  wx: [-1.62, 1.6],
  R: 0.345,
  belt: 1.17,
  wr: 0.93,
  B: 0.36,
  C: -0.42,
  ws: [1.02, 1.86],
  rs: [-2.6, -2.55],
  face: 'modern',
  round: 0.08,
  max: 20,
  fast: 27,
  ey: 1.5,
  med: 1,
  top: [[-2.62, 1.14], [-2.57, 1.17], [1.6, 1.21], [1.98, 1.185], [2.32, 1.03], [2.5, 0.78]],
  gh: [[-2.6, 1.17], [-2.57, 1.95], [-2.45, 2.06], [0.7, 2.08], [1.02, 2.0], [1.95, 1.18]],
};
SPECS.taxi = { ...SPECS.sedan, taxi: 1 };
SPECS.tractor = {
  r: -1.95,
  f: 2.12,
  W: 0.98,
  belt: 1.5,
  wr: 0.66,
  B: -0.62,
  C: -1.36,
  R: 0.78,
  max: 8,
  fast: 12,
  tractor: 1,
};
function interp(tab, x) {
  if (x <= tab[0][0]) return tab[0][1];
  for (let i = 1; i < tab.length; i++) {
    if (x <= tab[i][0]) return lerp(tab[i - 1][1], tab[i][1], (x - tab[i - 1][0]) / (tab[i][0] - tab[i - 1][0]));
  }
  return tab.at(-1)[1];
}
function grid(stations, section) {
  const P = [], I = [], S = stations.map(section), m = S[0].length;
  S.forEach((s, i) =>
    s.forEach((p, k) => {
      P.push(stations[i].x, p[0], p[1]);
      if (i && k) {
        const q = i * m + k;
        I.push(q - m - 1, q, q - m, q - m - 1, q - 1, q);
      }
    })
  );
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setIndex(I);
  g.computeVertexNormals();
  const N = g.attributes.normal.array;
  return (pred) => {
    const a = [], b = [];
    for (let i = 1; i < S.length; i++) {
      for (let k = 1; k < m; k++) {
        if (pred((stations[i].x + stations[i - 1].x) / 2, k)) {
          const q = i * m + k;
          for (const v of [q - m - 1, q, q - m, q - m - 1, q - 1, q]) {
            a.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]);
            b.push(N[v * 3], N[v * 3 + 1], N[v * 3 + 2]);
          }
        }
      }
    }
    const o = new THREE.BufferGeometry();
    o.setAttribute('position', new THREE.Float32BufferAttribute(a, 3));
    o.setAttribute('normal', new THREE.Float32BufferAttribute(b, 3));
    return paint(o, '#fff');
  };
}
export function wheelGeo(R, style) {
  const cy = (r0, r1, w, z, c, n = 28) =>
      paint(new THREE.CylinderGeometry(r1, r0, w, n).rotateX(Math.PI / 2).translate(0, 0, z), c),
    L = [cy(R, R, 0.17, 0, '#0f0f10'), cy(R * 0.9, R * 0.97, 0.03, 0.09, '#141415')];
  if (style === 'modern') {
    L.push(cy(R * 0.68, R * 0.68, 0.02, 0.085, '#0c0c0d'));
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * 6.2832;
      L.push(
        box(0.05, R * 0.62, 0.025, 0, R * 0.33, 0.1, '#8d9093').rotateZ(a),
        box(0.022, R * 0.6, 0.02, 0.035, R * 0.33, 0.098, '#6f7275').rotateZ(a + 0.12),
      );
    }
    L.push(
      paint(new THREE.TorusGeometry(R * 0.68, 0.014, 6, 32).translate(0, 0, 0.095), '#94979a'),
      cy(0.05, 0.045, 0.03, 0.11, '#8d9093'),
    );
  } else {
    L.push(
      cy(R * 0.62, R * 0.62, 0.02, 0.1, style === 'audi' ? '#7d8083' : '#54565a'),
      cy(0.09, 0.075, 0.03, 0.102, '#8b8e90'),
    );
    for (let k = 0; k < 8; k++) {
      L.push(
        cy(style === 'audi' ? 0.027 : 0.02, 0.02, 0.012, 0.106, '#0a0a0a', 8).translate(
          Math.cos(k * 0.785) * R * 0.43,
          Math.sin(k * 0.785) * R * 0.43,
          0,
        ),
      );
    }
    if (style === 'audi') {
      L.push(paint(new THREE.TorusGeometry(R * 0.62, 0.012, 6, 30).translate(0, 0, 0.095), '#94979a'));
    }
  }
  return merge(L);
}

// «Беларус» 82-й: красный капот, большие колёса сзади, кабина
function tractor(o) {
  const red = '#ffffff', P = [], D = [], I = [], k = '#141516', fr = '#1d1e20';
  P.push(
    box(1.7, 0.56, 0.62, 1.05, 1.28, 0, red),
    box(1.6, 0.06, 0.5, 1.02, 1.58, 0, red),
    box(1.62, 0.1, 1.5, -0.72, 2.66, 0, red),
    box(1.45, 0.05, 1.32, -0.72, 2.73, 0, red),
  );
  for (const z of [1, -1]) {
    for (let i = 0; i < 7; i++) {
      const a = 0.35 + (i / 6) * 2.1;
      P.push(
        box(
          0.36,
          0.03,
          0.44,
          -1.12 + Math.cos(a) * 0.9,
          0.78 + Math.sin(a) * 0.9,
          z * 0.78,
          red,
          0,
          0,
          a + Math.PI / 2,
        ),
      );
    }
    P.push(box(0.62, 0.5, 0.05, -0.32, 1.22, z * 0.6, red));
  }
  D.push(
    box(1.9, 0.34, 0.44, 0.75, 0.86, 0, k),
    box(1.3, 0.5, 0.5, -0.9, 0.85, 0, k),
    box(0.03, 0.46, 0.5, 1.915, 1.24, 0, '#101112'),
    box(0.16, 0.12, 1.3, 1.3, 0.5, 0, k),
    box(0.34, 0.3, 0.42, 2.0, 0.78, 0, fr),
  );
  for (let i = 0; i < 7; i++) D.push(box(0.035, 0.014, 0.5, 1.92, 1.06 + i * 0.06, 0, '#6d7072'));
  for (const z of [1, -1]) {
    D.push(
      box(0.05, 0.15, 0.17, 1.92, 1.47, z * 0.16, '#cfd5d7'),
      box(0.02, 0.3, 0.02, 0.35 + 0.5, 1.25, z * 0.315, k),
      box(0.7, 0.28, 0.014, 1.0, 1.2, z * 0.314, '#0d0e0f'),
      box(0.4, 0.04, 0.3, -0.1, 0.62, z * 0.62, k),
      box(0.4, 0.04, 0.3, -0.05, 0.92, z * 0.66, k),
    );
  }
  D.push(
    rod([0.95, 1.5, 0.2], [0.95, 2.35, 0.2], 0.045, '#4a2c22'),
    rod([0.95, 2.33, 0.2], [0.86, 2.62, 0.2], 0.03, '#241c1a'),
    rod([1.35, 1.55, -0.18], [1.35, 1.95, -0.18], 0.05, k),
    paint(new THREE.CylinderGeometry(0.09, 0.09, 0.14, 14).translate(1.35, 2.0, -0.18), k),
    box(0.6, 0.12, 0.1, -1.95, 0.6, 0, k),
    rod([-1.5, 0.55, 0.32], [-2.05, 0.45, 0.32], 0.03, k),
    rod([-1.5, 0.55, -0.32], [-2.05, 0.45, -0.32], 0.03, k),
    box(0.02, 0.12, 0.5, -1.5, 1.3, 0.5, '#8f8f8a'),
  );
  const X0 = -1.38, X1 = 0.0, y0 = 1.1, y1 = 2.62, zz = 0.66;
  for (const x of [X0, X1, -0.62]) for (const z of [zz, -zz]) D.push(box(0.06, y1 - y0, 0.06, x, (y0 + y1) / 2, z, fr));
  D.push(box(0.05, 0.42, 1.3, X0, 1.3, 0, fr), box(0.05, 0.4, 1.3, X1, 1.3, 0, fr));
  for (const z of [1, -1]) {
    D.push(
      box(0.74, 0.42, 0.05, -1.0, 1.3, z * zz, fr),
      box(0.1, 0.2, 0.14, 0.12, 2.15, z * 0.85, k),
      rod([0, 2.3, z * zz], [0.12, 2.2, z * 0.84], 0.01, k),
    );
  }
  I.push(
    box(1.36, 0.04, 1.28, -0.69, 1.08, 0, '#1a1a1a'),
    box(0.44, 0.12, 0.46, -0.86, 1.3, 0, '#26221e'),
    box(0.1, 0.46, 0.44, -1.1, 1.55, 0, '#26221e', 0, 0, 0.12),
    box(0.2, 0.5, 0.7, -0.12, 1.38, 0, '#1c1d1f', 0, 0, 0.2),
    box(1.3, 0.03, 1.24, -0.69, 2.58, 0, '#2a2825'),
    rod([-0.45, 1.1, 0.3], [-0.5, 1.6, 0.34], 0.01, '#8d9092'),
    paint(new THREE.SphereGeometry(0.03, 10, 8).translate(-0.5, 1.61, 0.34), '#111'),
  );
  for (const z of [-0.14, 0.02, 0.18]) {
    I.push(
      paint(
        new THREE.CylinderGeometry(0.045, 0.045, 0.01, 18).rotateZ(Math.PI / 2).translate(-0.2, 1.58, z),
        '#b9b49f',
      ),
    );
  }
  const pane = (id, w, h, d, x, y, z) => {
    const geo = box(w, h, d, x, y, z, '#fff');
    geo.computeBoundingBox();
    return {
      id,
      geo,
      c: geo.boundingBox.getCenter(new THREE.Vector3()),
      s: geo.boundingBox.getSize(new THREE.Vector3()),
    };
  };
  const panes = [
    pane('ws', 0.012, 1.08, 1.26, X1, 2.05, 0),
    pane('rs', 0.012, 1.08, 1.26, X0, 2.05, 0),
    pane('fl', 0.56, 1.1, 0.012, -0.31, 2.03, -zz),
    pane('fr', 0.56, 1.1, 0.012, -0.31, 2.03, zz),
    pane('bl', 0.7, 1.08, 0.012, -1.0, 2.05, -zz),
    pane('br', 0.7, 1.08, 0.012, -1.0, 2.05, zz),
  ];
  const tyre = (() => {
    const L = [
      paint(new THREE.TorusGeometry(0.6, 0.19, 10, 32).scale(1, 1, 1.15), '#131313'),
      paint(new THREE.CylinderGeometry(0.46, 0.46, 0.1, 26).rotateX(Math.PI / 2).translate(0, 0, 0.02), '#a3271f'),
      paint(new THREE.CylinderGeometry(0.13, 0.13, 0.12, 14).rotateX(Math.PI / 2).translate(0, 0, 0.07), '#b7b2a4'),
    ];
    for (let i = 0; i < 22; i++) {
      for (const s of [1, -1]) {
        L.push(
          box(0.05, 0.1, 0.24, 0, 0.77, s * 0.1, '#0f0f0f', 0, s * 0.7, 0).rotateZ(
            ((i + (s > 0 ? 0 : 0.5)) / 22) * 6.2832,
          ),
        );
      }
    }
    return merge(L);
  })();
  const at = [];
  for (const z of [1, -1]) at.push([-1.12, 0.8, z * 0.78, z, 1], [1.3, 0.5, z * 0.74, z, 0.62]);
  const steer = merge([
    paint(new THREE.TorusGeometry(0.2, 0.014, 8, 30), '#101010'),
    paint(new THREE.CylinderGeometry(0.04, 0.04, 0.03, 14).rotateX(Math.PI / 2), '#101010'),
    box(0.38, 0.02, 0.012, 0, 0, 0, '#101010'),
    box(0.02, 0.2, 0.012, 0, -0.1, 0, '#101010'),
  ]).rotateY(-Math.PI / 2);
  const detail = merge(D), lights = merge([1, -1].map((z) => box(0.04, 0.1, 0.16, -1.6, 1.62, z * 0.8, '#ffffff')));
  return {
    spec: o,
    paint: merge(P),
    panes,
    glass: merge(panes.map((q) => q.geo)),
    detail,
    lights,
    inside: merge(I),
    steer,
    steerAt: [-0.32, 1.72, 0],
    wheel: tyre,
    wheelsAt: at,
    eye: [-0.78, 2.1, 0],
    roof: 2.74,
    whole: merge([
      detail,
      ...at.map(([x, y, z, s, k]) => {
        const g = tyre.clone();
        if (s < 0) g.rotateY(Math.PI);
        return g.scale(k, k, k).translate(x, y, z);
      }),
    ]),
  };
}
export function carGeometry(o) {
  if (o.tractor) return tractor(o);
  if (o.face === 'uaz') return uazGeometry(o);
  const { r, f, W, wx, R, belt, wr, B, C, D: DD, ws, rs, top, gh, face } = o,
    mod = face === 'modern',
    old = face === 'lada',
    st = [],
    rd = o.round || 0.045,
    Ra = R + 0.07,
    up0 = o.up || 0;
  const y0 = 0.36 + up0, T0 = interp(top, r), T1 = interp(top, f), N = Math.round((f - r) / 0.04);
  for (const y of [y0, 0.5, 0.64, T0 - 0.04]) st.push({ x: r - (y > y0 && y < T0 - 0.05 ? 0.014 : 0), top: y, e: 1 });
  for (let i = 0; i <= N; i++) {
    const x = r + ((f - r) * i) / N;
    st.push({ x, top: interp(top, x), e: 0 });
  }
  for (const y of [T1 - 0.04, 0.55, 0.45, y0]) st.push({ x: f + 0.01, top: Math.max(y, y0), e: 1 });
  const tp = o.med ? 0.07 : mod ? 0.17 : old ? 0.045 : 0.09,
    hw = (x) => W - tp * Math.pow(smooth(mod ? 1.2 : 1.5, Math.max(f, -r), Math.abs(x)), mod ? 1.6 : 1);
  const bot = (x) => {
    let b = 0.25 + up0 + 0.06 * smooth(1.6, 2, Math.abs(x));
    for (const c of wx) {
      const d = Math.abs(x - c);
      if (d < Ra) b = Math.max(b, R + Math.sqrt(Ra * Ra - d * d));
    }
    return b;
  };
  const xi0 = gh[0][0] + 0.12, xi1 = gh.at(-1)[0] - 0.05;
  const body = grid(st, (s) => {
    const w = hw(s.x), b = s.e ? 0.34 + up0 : bot(s.x), t = Math.max(s.top, b + 0.01), c = Math.min(rd, (t - b) / 2);
    const side = [0, 0.25, 0.5, 0.72, 0.9, 1].map((q) => {
      const y = lerp(b, t - c, q);
      return [
        y,
        w *
        (1 - 0.035 * Math.pow(clamp((0.62 - y) / 0.37, 0, 1), 2) - (mod ? 0.05 : 0.02) * smooth(0.72, belt + 0.03, y)),
      ];
    });
    const e = side[5][1],
      half = [
        ...side,
        ...[0.35, 0.7, 1].map((
          q,
        ) => [t - c + c * Math.sin((q * Math.PI) / 2), e - c + c * Math.cos((q * Math.PI) / 2)]),
      ];
    half.push(...[0.66, 0.33, 0].map((q) => [t + 0.012 * (1 - q * q), (e - c) * q]));
    return [...half, ...half.slice(0, -1).reverse().map(([y, z]) => [y, -z])];
  });
  const wb = belt + 0.045,
    wBelt = hw(0) * 0.965,
    roof = Math.max(...gh.map((q) => q[1])),
    wY = (y) => lerp(wBelt, wr, clamp((y - belt) / (roof - belt), 0, 1)),
    gs = [];
  for (let i = 0, n = Math.round((gh.at(-1)[0] - gh[0][0]) / 0.03); i <= n; i++) {
    const x = lerp(gh[0][0], gh.at(-1)[0], i / n);
    gs.push({ x, T: Math.max(interp(gh, x), belt - 0.01) });
  }
  const cabin = grid(gs, ({ T }) => {
    const c = Math.min(0.055, Math.max(0.002, (T - belt) / 2)),
      lo = Math.min(wb, T - 0.004),
      hi = Math.max(lo, Math.min(T - 0.075, roof - 0.085)),
      w = wY(Math.max(T - c, hi)),
      half = [[belt - 0.04, wY(belt)], [lo, wY(lo)], [hi, wY(hi)]];
    for (const q of [0.4, 0.75, 1]) {
      half.push([Math.max(hi, T - c + c * Math.sin((q * Math.PI) / 2)), w - c + c * Math.cos((q * Math.PI) / 2)]);
    }
    half.push([T, (w - c) * 0.93], [T + 0.004, (w - c) * 0.5], [T + 0.006, 0]);
    return [...half, ...half.slice(0, -1).reverse().map(([y, z]) => [y, -z])];
  });
  const pane = (x, k) => {
    const c = k <= 8 ? k : 17 - k, s = k <= 8 ? 'r' : 'l';
    if (c === 2) {
      const T = interp(gh, x);
      if (
        Math.min(T - 0.075, roof - 0.085) < wb + 0.03 || x < C || Math.abs(x - B) < 0.045 ||
        (DD && Math.abs(x - DD) < 0.045)
      ) return '';
      return (x > B ? 'f' : DD && x < DD ? 'q' : 'b') + s;
    }
    if (c >= 7) {
      if (x > ws[0] && x < ws[1]) return 'ws';
      if (x > rs[0] && x < rs[1]) return 'rs';
    }
    return '';
  };
  const panes = ['ws', 'rs', 'fl', 'fr', 'bl', 'br', ...(DD ? ['ql', 'qr'] : [])].map((id) => {
    const geo = cabin((x, k) => pane(x, k) === id);
    geo.computeBoundingBox();
    return {
      id,
      geo,
      c: geo.boundingBox.getCenter(new THREE.Vector3()),
      s: geo.boundingBox.getSize(new THREE.Vector3()),
    };
  });
  const hat = [];
  if (o.med) {
    const s = new THREE.Shape();
    s.moveTo(-2.5, 1.98);
    s.lineTo(-2.5, 2.36);
    s.quadraticCurveTo(-2.48, 2.48, -2.34, 2.48);
    s.lineTo(0.1, 2.48);
    s.quadraticCurveTo(0.62, 2.46, 0.98, 2.0);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, {
      depth: 1.6,
      bevelThickness: 0.07,
      bevelSize: 0.05,
      bevelSegments: 3,
      curveSegments: 8,
    }).translate(0, 0, -0.8);
    hat.push(paint(g, '#ffffff'));
  }
  const shell = merge([
    ...hat,
    body((x, k) => !((k >= 9 && k <= 14) && x > xi0 && x < xi1)),
    cabin((x, k) => !pane(x, k)),
  ]);

  const D = [], D0 = DD ?? C, cr = o.chrome ? '#9a9c9d' : '#2a2b2c', blk = '#121314', low = [];
  const X = f, Y = -r; // нос и корма
  D.push(
    box(wx[1] - wx[0] - 2 * R - 0.1, 0.14, W * 1.7, (wx[0] + wx[1]) / 2, 0.29, 0, '#060606'),
    box(X - 0.78 - 0.1, 0.36, W * 1.2, (X + 0.9) / 2 - 0.06, 0.5, 0, '#050505'),
    box(0.75, 0.36, W * 1.2, r + 0.5, 0.52, 0, '#050505'),
  );
  if (old) {
    D.push(
      box(0.12, 0.11, 1.62, X + 0.08, 0.45, 0, cr),
      box(0.12, 0.11, 1.62, r - 0.08, 0.47, 0, cr),
      box(0.06, 0.05, 1.5, X + 0.15, 0.45, 0, blk),
      box(0.06, 0.05, 1.5, r - 0.15, 0.47, 0, blk),
      box(0.05, 0.2, 0.66, X + 0.01, 0.69, 0, '#141516'),
      box(0.07, 0.25, 0.08, X + 0.02, 0.7, 0.33, cr),
      box(0.07, 0.25, 0.08, X + 0.02, 0.7, -0.33, cr),
      box(0.07, 0.03, 0.74, X + 0.02, 0.82, 0, cr),
    );
    for (let i = 0; i < 9; i++) D.push(box(0.06, 0.012, 0.64, X + 0.015, 0.61 + i * 0.02, 0, cr));
    for (const z of [1, -1]) {
      D.push(
        box(0.42, 0.11, 0.05, X - 0.1, 0.45, z * 0.8, cr),
        box(0.42, 0.11, 0.05, r + 0.1, 0.47, z * 0.8, cr),
        box(0.05, 0.2, 0.42, X + 0.01, 0.69, z * 0.54, '#6f7678'),
        box(0.06, 0.17, 0.17, X + 0.025, 0.69, z * 0.64, '#c9ced0'),
        box(0.06, 0.17, 0.17, X + 0.025, 0.69, z * 0.44, '#b9bec0'),
        box(0.05, 0.2, 0.1, X, 0.69, z * 0.76, '#8f5a24'),
        box(1.72, 0.03, 0.016, -0.02, 0.6, z * 0.8, cr),
      );
    }
  } else if (face === 'audi') {
    for (const [x, s] of [[X, 1], [r, -1]]) {
      D.push(
        box(0.14, 0.19, W * 1.86, x + s * 0.035, 0.47, 0, '#8f9294'),
        box(0.05, 0.055, W * 1.88, x + s * 0.105, 0.5, 0, '#17181a'),
        box(0.1, 0.07, W * 1.78, x + s * 0.02, 0.35, 0, '#141516'),
      );
    }
    D.push(
      box(0.05, 0.115, 0.62, X + 0.015, 0.638, 0, '#0c0d0e'),
      box(0.055, 0.012, 0.64, X + 0.018, 0.7, 0, '#8d9092'),
    );
    for (let i = 0; i < 5; i++) D.push(box(0.055, 0.008, 0.6, X + 0.018, 0.595 + i * 0.02, 0, '#3b3d3f'));
    for (let i = 0; i < 4; i++) {
      for (const [x, s] of [[X + 0.05, 1], [r - 0.03, 0.9]]) {
        D.push(
          paint(
            new THREE.TorusGeometry(0.03 * s, 0.0045, 6, 20).rotateY(Math.PI / 2).translate(
              x,
              x > 0 ? 0.645 : 0.83,
              (i - 1.5) * 0.045 * s,
            ),
            '#c3c6c8',
          ),
        );
      }
    }
    for (const z of [1, -1]) {
      D.push(
        box(0.06, 0.125, 0.33, X + 0.002, 0.638, z * 0.49, '#b8bfc2'),
        box(0.065, 0.1, 0.13, X + 0.008, 0.638, z * 0.42, '#dfe4e6'),
        box(0.065, 0.1, 0.13, X + 0.008, 0.638, z * 0.56, '#ccd2d4'),
        box(0.12, 0.12, 0.1, X - 0.05, 0.638, z * 0.7, '#a8622a'),
        box(2.9, 0.06, 0.02, 0.02, 0.56, z * (W + 0.002), '#1a1b1c'),
      );
      for (const x of [B + 0.22, B - 0.72]) D.push(box(0.17, 0.045, 0.02, x, 0.82, z * (W * 0.985), '#17181a'));
    }
    D.push(
      box(0.04, 0.17, W * 1.74, r - 0.005, 0.71, 0, '#3a0c0b'),
      box(0.045, 0.1, 0.5, r - 0.012, 0.7, 0, '#1b1c1d'),
    );
  } else if (o.med) {
    D.push(
      box(0.14, 0.2, W * 1.84, X, 0.42, 0, '#26282b'),
      box(0.05, 0.17, 0.86, X + 0.012, 0.64, 0, '#111214'),
      box(0.14, 0.2, W * 1.9, r, 0.42, 0, '#26282b'),
    );
    for (let i = 0; i < 4; i++) D.push(box(0.055, 0.012, 0.84, X + 0.018, 0.585 + i * 0.037, 0, '#83868a'));
    for (const z of [1, -1]) {
      D.push(
        box(0.07, 0.17, 0.32, X - 0.012, 0.655, z * 0.63, '#20242a'),
        box(0.075, 0.13, 0.17, X - 0.006, 0.66, z * 0.57, '#dfe5e8'),
        box(0.075, 0.09, 0.09, X - 0.006, 0.65, z * 0.72, '#b9742a'),
      );
      for (const c of wx) {
        D.push(
          paint(
            new THREE.TorusGeometry(Ra + 0.01, 0.02, 6, 24, Math.PI).translate(c, R, z * (hw(c) - 0.004)),
            '#17181a',
          ),
        );
      }
      D.push(box(wx[1] - wx[0] - 2 * Ra, 0.09, 0.03, 0.01, 0.31, z * (W - 0.02), '#17181a'));
    }
  } else {
    D.push(
      box(0.12, 0.13, W * 1.5, X - 0.01, 0.34, 0, '#17181a'),
      box(0.06, 0.09, W * 1.0, X + 0.012, 0.5, 0, '#0c0d0e'),
      box(0.05, 0.02, W * 1.0, X + 0.03, 0.56, 0, '#83868a'),
      box(0.14, 0.2, W * 1.6, r + 0.0, 0.42, 0, '#1a1b1c'),
    );
    for (const z of [1, -1]) {
      D.push(
        box(0.4, 0.13, 0.05, X - 0.24, T1 + 0.045, z * (hw(X - 0.24) - 0.012), '#a9b1b6', 0, z * -0.3),
        box(0.1, 0.11, 0.26, X - 0.045, T1 + 0.02, z * (hw(X) - 0.17), '#c4cbcf'),
      );
      for (const c of wx) {
        D.push(
          paint(
            new THREE.TorusGeometry(Ra + 0.01, 0.02, 6, 24, Math.PI).translate(c, R, z * (hw(c) - 0.004)),
            '#17181a',
          ),
        );
      }
      D.push(box(wx[1] - wx[0] - 2 * Ra, 0.09, 0.03, 0.01, 0.31, z * (W - 0.02), '#17181a'));
    }
  }
  for (const z of [1, -1]) {
    D.push(
      box(
        -C + ws[0] + 0.5,
        0.018,
        0.02,
        (C + ws[0]) / 2 + 0.22,
        belt + 0.012,
        z * (wBelt + 0.006),
        mod ? '#1a1b1c' : cr,
      ),
    );
    for (const x of [ws[1] - 0.04, B, C - 0.05]) {
      D.push(box(0.01, belt - 0.36, 0.012, x, (belt + 0.34) / 2, z * (hw(x) * 0.992), '#020202'));
    }
    if (face !== 'audi') {
      for (const x of [B + 0.2, C + 0.1]) {
        D.push(box(0.15, 0.03, 0.03, x, belt - 0.14, z * (hw(x) * 0.985 + 0.008), mod ? '#33363a' : cr));
      }
    }
    D.push(box(0.09, 0.11, 0.18, ws[1] - 0.2, belt + 0.09, z * (wBelt + 0.1), blk));
  }
  D.push(
    box(0.02, 0.11, 0.5, X + (old ? 0.165 : 0.13), 0.46, 0, '#8f8f8a'),
    box(0.02, 0.11, 0.5, r - (old ? 0.06 : 0.03), old ? 0.66 : mod ? 0.78 : 0.7, 0, '#8f8f8a'),
    rod([r + 0.12, 0.27, -0.5], [r - 0.14, 0.26, -0.5], 0.024, '#3a3a3a'),
  );
  const wsx = ws[1] + 0.03;
  D.push(
    rod([wsx, belt + 0.03, 0.1], [wsx - 0.25, belt + 0.19, 0.5], 0.007, blk),
    rod([wsx, belt + 0.03, -0.5], [wsx - 0.25, belt + 0.19, -0.1], 0.007, blk),
  );
  if (old) D.push(rod([0.55, 0.95, 0.76], [0.35, 1.9, 0.8], 0.004, '#333'));

  if (o.taxi) {
    D.push(box(0.16, 0.11, 0.5, -0.1, 1.52, 0, '#d8a413'), box(0.17, 0.05, 0.3, -0.1, 1.52, 0, '#1a1a1a'));
    for (const z of [1, -1]) {
      D.push(box(2.3, 0.13, 0.012, 0.0, 0.72, z * (W + 0.002), '#d8a413'));
      for (let i = 0; i < 22; i++) {
        D.push(box(0.05, 0.05, 0.016, -1.1 + i * 0.105, 0.72 + (i % 2 ? 0.03 : -0.03), z * (W + 0.003), '#141414'));
      }
    }
  }

  if (o.med) {
    const RD = '#c3201c',
      S7 = { 1: 'bc', 0: 'abcdef', 3: 'abgcd' },
      seg = {
        a: [0, 1, 1, 0],
        b: [1, 0.5, 0, 1],
        c: [1, -0.5, 0, 1],
        d: [0, -1, 1, 0],
        e: [-1, -0.5, 0, 1],
        f: [-1, 0.5, 0, 1],
        g: [0, 0, 1, 0],
      };
    for (const z of [1, -1]) {
      D.push(box(0.62, 0.62, 0.012, -2.29, 1.03, z * (W * 0.976), '#e9ecec'));
      D.push(
        box(3.0, 0.17, 0.012, -0.95, 0.86, z * (W * 0.984), RD),
        box(0.62, 0.17, 0.012, 1.26, 0.86, z * (W * 0.982), RD),
        box(2.2, 0.05, 0.012, -1.45, 1.36, z * (wY(1.36) + 0.004), '#1f4fa8'),
      );
      [1, 0, 3].forEach((n, i) => {
        for (const c of S7[n]) {
          const [x, y, h] = seg[c];
          D.push(
            box(
              h ? 0.17 : 0.045,
              h ? 0.045 : 0.2,
              0.012,
              z * ((i - 1) * 0.3 + x * 0.085) - 1.5,
              1.68 + y * 0.18,
              z * (wY(1.68) + 0.004),
              RD,
            ),
          );
        }
      });
      D.push(
        box(0.3, 0.09, 0.012, -2.15, 2.27, z * 0.872, RD),
        box(0.09, 0.3, 0.012, -2.15, 2.27, z * 0.873, RD),
        box(0.16, 0.13, 0.2, 0.5, 2.47, z * 0.42, '#1d45c8'),
        box(0.012, 1.0, 0.03, -2.625, 1.6, z * 0.02, '#1a1b1c'),
      );
    }
    D.push(
      box(0.2, 0.05, 1.2, 0.5, 2.42, 0, '#dfe2e4'),
      box(0.02, 0.84, 1.78, -2.612, 1.58, 0, '#e4e7e8'),
      box(0.012, 0.36, 0.56, -2.626, 1.7, 0.42, '#14171a'),
      box(0.012, 0.36, 0.56, -2.626, 1.7, -0.42, '#14171a'),
      box(0.012, 0.12, 1.7, -2.625, 0.86, 0, RD),
    );
  }

  // салон
  const I = [],
    up = mod ? '#26282b' : face === 'audi' ? '#2b2e33' : '#4a3a2c',
    hard = mod ? '#17181a' : face === 'audi' ? '#1a1c1f' : '#1c1916',
    dy = belt - 0.92,
    dx = Math.min(ws[1] - 0.8, 0.45),
    ex = B + 0.13,
    ey = o.ey ?? roof - 0.235,
    rf = o.ey ? o.ey + 0.235 : roof;
  I.push(box(xi1 - xi0, 0.03, W * 1.66, (xi0 + xi1) / 2, 0.375, 0, '#131211'));
  I.push(
    box(0.34, 0.2, W * 1.72, 0.72 + dx, 0.82 + dy, 0, hard, 0, 0, 0.1),
    box(0.2, 0.3, W * 1.68, 0.8 + dx, 0.62 + dy, 0, hard),
    box(0.16, 0.1, 0.42, 0.6 + dx, 0.945 + dy, -0.36, hard),
    box(0.012, 0.075, 0.36, 0.516 + dx, 0.94 + dy, -0.36, '#07080a'),
  );
  for (const z of [-0.45, -0.3]) {
    I.push(
      paint(
        new THREE.CylinderGeometry(0.034, 0.034, 0.01, 20).rotateZ(Math.PI / 2).translate(0.508 + dx, 0.942 + dy, z),
        '#c9c4b0',
      ),
      box(0.006, 0.026, 0.004, 0.5 + dx, 0.952 + dy, z, '#a02018', 0.5),
    );
  }
  I.push(
    box(0.03, 0.05, 0.2, 0.545 + dx, 0.79 + dy, 0.02, '#3c4a44'),
    box(0.03, 0.035, 0.2, 0.55 + dx, 0.72 + dy, 0.02, '#0a0a0a'),
    box(0.02, 0.1, 0.34, 0.545 + dx, 0.77 + dy, 0.4, '#0f0f10'),
  );
  for (const z of [-0.69, 0.02, 0.16, 0.66]) {
    I.push(box(0.012, 0.062, 0.12, 0.53 + dx, 0.872 + dy, z, '#050505'));
    for (let i = 0; i < 4; i++) I.push(box(0.016, 0.005, 0.114, 0.527 + dx, 0.85 + i * 0.015 + dy, z, '#3c3f42'));
  }
  for (let i = 0; i < 4; i++) {
    I.push(box(0.014, 0.02, 0.034, 0.53 + dx, 0.675 + dy, -0.05 + i * 0.048, i === 1 ? '#7a2018' : '#4a4d50'));
  }
  for (let i = 0; i < 3; i++) {
    I.push(
      paint(
        new THREE.CylinderGeometry(0.017, 0.019, 0.02, 14).rotateZ(Math.PI / 2).translate(
          0.525 + dx,
          0.735 + dy,
          -0.04 + i * 0.06,
        ),
        '#77797b',
      ),
    );
  }
  for (const z of [-0.45, -0.3]) {
    for (let i = 0; i < 9; i++) {
      const a = -2.2 + i * 0.55;
      I.push(
        box(0.004, 0.009, 0.003, 0.501 + dx, 0.942 + dy + Math.cos(a) * 0.027, z + Math.sin(a) * 0.027, '#15120e', -a),
      );
    }
  }
  I.push(
    rod([0.45 + dx, 0.9 + dy, -0.3], [0.44 + dx, 0.93 + dy, -0.17], 0.007, '#111'),
    rod([0.45 + dx, 0.9 + dy, -0.42], [0.44 + dx, 0.93 + dy, -0.56], 0.007, '#111'),
  );
  for (const z of [-0.36, 0.36]) {
    I.push(
      box(0.5, 0.13, 0.48, ex + 0.02, 0.475 + dy * 0.6, z, up),
      box(0.13, 0.56, 0.46, ex - 0.27, 0.77 + dy * 0.7, z, up, 0, 0, 0.22),
      box(0.08, 0.14, 0.25, ex - 0.375, 1.1 + dy * 0.8, z, up, 0, 0, 0.2),
    );
  }
  const bx = Math.max(ex - 1.08, xi0 + 0.34);
  I.push(
    box(0.48, 0.15, W * 1.55, bx + 0.06, 0.49 + dy * 0.6, 0, up),
    box(0.14, 0.52, W * 1.52, bx - 0.22, 0.76 + dy * 0.7, 0, up, 0, 0, 0.26),
    box(Math.max(0.1, bx - 0.28 - xi0), 0.03, W * 1.6, (bx - 0.28 + xi0) / 2, belt - 0.03, 0, hard),
  );
  for (const z of [1, -1]) {
    I.push(
      box(
        ws[1] - xi0 - 0.1,
        belt - 0.42,
        0.03,
        (ws[1] + xi0) / 2 - 0.05,
        (belt + 0.42) / 2 - 0.01,
        z * (wBelt - 0.035),
        up,
      ),
      box(0.36, 0.045, 0.06, ex + 0.16, belt - 0.2, z * (wBelt - 0.07), hard),
      box(0.1, 0.02, 0.02, ex + 0.36, belt - 0.12, z * (wBelt - 0.065), '#8d9092'),
    );
  }
  I.push(
    rod([0.24 + dx, 0.4, 0], [0.18 + dx, 0.66 + dy, 0], 0.009, '#7a7d80'),
    paint(new THREE.SphereGeometry(0.026, 12, 10).translate(0.18 + dx, 0.675 + dy, 0), '#111'),
    box(0.6, 0.12, 0.16, 0.12 + dx, 0.42, 0, hard),
    box(0.012, 0.012, W * 1.6, 0.53 + dx, 0.8 + dy, 0, '#5a5d60'),
    box(0.03, 0.055, 0.2, ws[0] + 0.09, rf - 0.13, 0, blk),
    rod([ws[0] + 0.09, rf - 0.1, 0], [ws[0] + 0.03, rf + (o.ey ? 0.3 : -0.05), 0], 0.006, blk),
  );
  if (old) {
    I.push(
      rod([ws[0] + 0.09, roof - 0.15, 0], [ws[0] + 0.09, roof - 0.25, 0], 0.0015, '#111'),
      box(0.004, 0.06, 0.045, ws[0] + 0.09, roof - 0.28, 0, '#3f5a35'),
    ); // ёлочка
  }
  const wheelL = [
    paint(new THREE.TorusGeometry(0.185, 0.013, 8, 36), '#131313'),
    paint(new THREE.CylinderGeometry(0.05, 0.06, 0.03, 18).rotateX(Math.PI / 2), '#1b1b1c'),
  ];
  for (const a of [0.1, Math.PI - 0.1, -Math.PI / 2]) {
    wheelL.push(box(0.15, 0.028, 0.012, 0.1, 0, 0, '#1b1b1c').rotateZ(a));
  }
  const steer = merge(wheelL).rotateY(-Math.PI / 2); // лицом к водителю
  const lh = old ? 0.19 : mod ? 0.2 : 0.13,
    ly = old ? 0.7 : mod ? belt - 0.12 : 0.71,
    lz = old ? 0.56 : W - (mod ? 0.2 : 0.29),
    lw = old ? 0.36 : mod ? 0.26 : 0.46;
  // Trim around the lenses catches broad, overcast highlights.
  for (const z of [-1, 1]) {
    const x = r - .018;
    D.push(box(.038, lh + .018, lw + .018, x, ly, z * lz, '#23201e'));
    D.push(box(.014, .007, lw + .014, x - .017, ly + lh * .5 + .006, z * lz, '#9b9993'));
    D.push(box(.012, .017, .127, x - .015, ly - lh * .5 - .028, z * lz, '#282627'));
    for (const h of [.33, .342]) D.push(box(.022, .007, .28, r - .048, h, z * W * .59, '#222121'));
    const ty = old ? .66 : mod ? .78 : .7;
    if (z > 0) D.push(box(.015, .125, .539, r - (old ? .061 : .032), ty, 0, '#1c1c1c'));
    if (z > 0) D.push(box(.045, .022, .27, r - .032, ty + .088, 0, '#1c1b19'));
    if (!old && !o.med) {
      const dx = X + .017, h = T1 + .02;
      D.push(box(.016, .148, .35, dx - .01, h, z * (W - .33), '#191a1c'));
    }
    const edge = W + .006;
    D.push(rod([B - .02, belt - .018, z * edge], [B - .018, .32, z * edge], .0035, '#141617'));
    const handleZ = z * (W + .009);
    if (face !== 'audi') {
      for (const hx of [B + .2, C + .12]) {
        D.push(box(.17, .032, .009, hx, belt - .146, handleZ, '#171715'));
        D.push(
          rod(
            [hx - .061, belt - .136, handleZ + z * .01],
            [hx + .061, belt - .136, handleZ + z * .01],
            .008,
            old ? '#aba99f' : '#585b5c',
          ),
        );
      }
    }
  }
  const lights = merge([
    box(0.05, lh, lw, r - (old ? 0.01 : 0.012), ly, lz, '#ffffff'),
    box(0.05, lh, lw, r - (old ? 0.01 : 0.012), ly, -lz, '#ffffff'),
  ]);
  const wheel = wheelGeo(R, face), at = [];
  for (const x of wx) for (const z of [1, -1]) at.push([x, R, z * (W - 0.095), z]);
  const whole = merge([
    ...D,
    ...at.map(([x, y, z, s]) => {
      const g = wheel.clone();
      if (s < 0) g.rotateY(Math.PI);
      return g.translate(x, y, z);
    }),
  ]);
  return {
    spec: o,
    paint: shell,
    panes,
    glass: merge(panes.map((q) => q.geo)),
    detail: merge(D),
    whole,
    lights,
    inside: merge(I),
    steer,
    steerAt: [0.42 + dx, 0.9 + dy, -0.36],
    wheel,
    wheelsAt: at,
    eye: [ex, ey, -0.36],
    roof,
  };
}

const NOISE = `float h3(vec3 p) { return fract(sin(dot(p, vec3(12.9, 78.2, 37.7))) * 43758.5); }
  float ns(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }`;
// грязь понизу, снег сверху, изнутри металл тёмный. dirt и snow от 0 до 1 у каждой машины свои
export function carPaint(color, { dirt = 0.7, snow = 0.7, wb = 0, ...o } = {}) {
  const m = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.24,
    metalness: 0.1,
    envMapIntensity: 1.35,
    side: THREE.DoubleSide,
    ...o,
  });
  m.userData.u = { uDirt: { value: dirt }, uSnow: { value: snow }, uChar: { value: 0 }, uWb: { value: wb } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, m.userData.u, { uWin: S.win });
    s.vertexShader = 'uniform float uSnow, uWin; varying vec3 vL; varying vec3 vLn;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        'vec3 transformed = position; vL = position; vLn = normal; transformed.y += smoothstep(.45, .9, normal.y) * step(.75, position.y) * smoothstep(.35, .7, uSnow) * .05 * uWin;',
      );
    s.fragmentShader =
      `uniform float uDirt, uSnow, uWin, uChar, uWb; varying vec3 vL; varying vec3 vLn;\n${NOISE}\nfloat dq;\n` +
      s.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        diffuseColor.rgb *= mix(vec3(1.), vec3(.98, 1.13, 1.42), uWb * (1. - uWin)); // чисто белый и под тёплым солнцем
        float frost=ns(vL*39.)*.30+ns(vL*181.)*.70;
        float a=ns(vL*5.)*.46+ns(vL*23.)*.32+frost*.22;
        float drain=ns(vL*vec3(70.,3.,70.));
        dq = (1.-smoothstep(.28,.72,vL.y + (a - .5) * .34)) * uDirt * mix(.45, 1., uWin) + smoothstep(.55, .8, a) * uDirt * .08;
        dq=clamp(dq*(.42+.59*drain),0.,1.);
        float salt=smoothstep(.45,.84,frost+drain*.2);
        diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.085,.074,.067),vec3(.27,.26,.245),salt),dq);
        diffuseColor.rgb*=mix(.36,1.,smoothstep(.12,.47,vL.y));
        float sn = smoothstep(1.12 - uSnow * .75, 1.3 - uSnow * .65, vLn.y + (a - .5) * .55) * step(.72, vL.y) * step(.01, uSnow) * uWin; diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.69,.72,.75)*(.74+.4*frost),sn); dq = max(dq, sn);
        if (uChar > 0.) { float cb = smoothstep(0., .35, uChar * 1.5 - .25 + (a - .5) * .7 + (vL.x - .3) * .22 * (1. - uChar)); vec3 ash = mix(vec3(.017, .015, .014), mix(vec3(.095, .042, .02), vec3(.085, .08, .075), smoothstep(.4, .6, ns(vL * 13.))), smoothstep(.5, .85, ns(vL * 5.3 + 7.) * .78 + ns(vL * 31.) * .22)); diffuseColor.rgb = mix(diffuseColor.rgb, ash, cb); dq = max(dq, cb); }
        if (!gl_FrontFacing) { diffuseColor.rgb = vec3(.045, .043, .04); dq = 1.; }`,
      )
        .replace(
          '#include <roughnessmap_fragment>',
          '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .95, dq);',
        );
  };
  m.customProgramCacheKey = () => 'carpaint';
  return m;
}
