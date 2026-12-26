import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { box, clamp, lerp, merge, paint, rod, smooth } from '../core/utils.js';

// УАЗ Hunter по фото: белый, чёрные рамки дверей, окна с круглыми углами, штампованные диски, запаска на задней двери.
// Панели вырезаны по чертежу и мелко разбиты, чтобы железо мялось. x вперёд, y вверх, +z направо.
const V2 = THREE.Vector2, BELT = 1.27, RAD = 0.375, WX = [-1.2, 1.18], BK = '#141516', WH = '#eef1f3', BLUE = '#2338b8';
const line = (T, x) => {
  if (x <= T[0][0]) return T[0][1];
  for (let i = 1; i < T.length; i++) {
    if (x <= T[i][0]) return lerp(T[i - 1][1], T[i][1], (x - T[i - 1][0]) / (T[i][0] - T[i - 1][0]));
  }
  return T.at(-1)[1];
};
const TOP = [[0.84, 1.27], [1.05, 1.245], [1.6, 1.19], [1.93, 1.13]], topY = (x) => line(TOP, x);
const bodyZ = (x, y) =>
  0.848 - 0.045 * smooth(1.1, 1.95, x) - 0.012 * smooth(1.5, 2, -x) -
  0.03 * Math.pow(clamp((0.8 - y) / 0.25, 0, 1), 2) - Math.max(0, y - BELT + 0.05) * 0.135;
// многоугольник с круглыми углами: [x, y, радиус]
const poly = (P, to = new THREE.Shape()) => {
  const n = P.length;
  P.forEach((p, i) => {
    const a = P[(i + n - 1) % n],
      b = P[(i + 1) % n],
      r = p[2] || 0,
      la = Math.hypot(a[0] - p[0], a[1] - p[1]),
      lb = Math.hypot(b[0] - p[0], b[1] - p[1]),
      k = Math.min(r, la / 2.05, lb / 2.05),
      s = [p[0] + ((a[0] - p[0]) / la) * k, p[1] + ((a[1] - p[1]) / la) * k],
      e = [p[0] + ((b[0] - p[0]) / lb) * k, p[1] + ((b[1] - p[1]) / lb) * k];
    to[i ? 'lineTo' : 'moveTo'](...s);
    if (k) to.quadraticCurveTo(p[0], p[1], ...e);
  });
  to.closePath();
  return to;
};
const rect = (a, b, c, d, r) => [[a, c, r], [b, c, r], [b, d, r], [a, d, r]],
  hole = (s, ...L) => {
    for (const p of L) s.holes.push(poly(p, new THREE.Path()));
    return s;
  };
// режем длинные рёбра пополам: соседние треугольники режут общее ребро одинаково, щелей нет
function tess(g, L) {
  const q = g.index ? g.toNonIndexed() : g, A = q.attributes.position.array, out = [], S = [];
  for (let i = 0; i < A.length; i += 9) {
    S.push([[A[i], A[i + 1], A[i + 2]], [A[i + 3], A[i + 4], A[i + 5]], [A[i + 6], A[i + 7], A[i + 8]]]);
  }
  const d = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2, M = L * L;
  while (S.length) {
    const [a, b, c] = S.pop(),
      x = d(a, b),
      y = d(b, c),
      z = d(c, a),
      m = Math.max(x, y, z),
      mid = (p, r) => [(p[0] + r[0]) / 2, (p[1] + r[1]) / 2, (p[2] + r[2]) / 2];
    if (m <= M) {
      out.push(...a, ...b, ...c);
      continue;
    }
    if (m === x) {
      const k = mid(a, b);
      S.push([a, k, c], [k, b, c]);
    } else if (m === y) {
      const k = mid(b, c);
      S.push([a, b, k], [a, k, c]);
    } else {
      const k = mid(c, a);
      S.push([a, b, k], [k, b, c]);
    }
  }
  const r = new THREE.BufferGeometry();
  r.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
  return r;
}
// гнём: f(x, y, z) → точка кузова
function bend(g, f, c, crease = 0.7) {
  const P = g.attributes.position, A = P.array, B = A.slice(), e = 0.004;
  for (let i = 0; i < A.length; i += 3) {
    const v = f(A[i], A[i + 1], A[i + 2]);
    A[i] = v[0];
    A[i + 1] = v[1];
    A[i + 2] = v[2];
  }
  const o = toCreasedNormals(g, crease),
    N = o.attributes.normal.array,
    a = new THREE.Vector3(),
    b = new THREE.Vector3(); // на плоской стороне нормаль считаем по самой форме, без волн от треугольников
  for (let i = 0; i < B.length; i += 9) {
    if (Math.abs(B[i + 2] - B[i + 5]) > 1e-5 || Math.abs(B[i + 2] - B[i + 8]) > 1e-5) continue;
    const s = Math.sign((B[i + 3] - B[i]) * (B[i + 7] - B[i + 1]) - (B[i + 4] - B[i + 1]) * (B[i + 6] - B[i]));
    for (let k = i; k < i + 9; k += 3) {
      const [x, y, z] = [B[k], B[k + 1], B[k + 2]];
      a.fromArray(f(x + e, y, z)).sub(b.fromArray(f(x - e, y, z)));
      b.fromArray(f(x, y + e, z)).sub(new THREE.Vector3(...f(x, y - e, z)));
      a.cross(b).normalize().multiplyScalar(s);
      N[k] = a.x;
      N[k + 1] = a.y;
      N[k + 2] = a.z;
    }
  }
  return paint(o, c);
}
const slab = (s, depth, b, f, c, L = 0.13) =>
  bend(
    tess(
      new THREE.ExtrudeGeometry(s, {
        depth: Math.max(0.001, depth - b * 2),
        bevelEnabled: b > 0,
        bevelThickness: b,
        bevelSize: b,
        bevelOffset: -b,
        bevelSegments: 2,
        curveSegments: 8,
      }).translate(0, 0, b),
      L,
    ),
    f,
    c,
  );
const flip = (g) => {
  const o = g.clone();
  for (const n of ['position', 'normal']) {
    const A = o.attributes[n].array;
    for (let i = 0; i < A.length; i += 9) {
      for (let k = 2; k < 9; k += 3) A[i + k] *= -1;
      for (let k = 0; k < 3; k++) {
        const t = A[i + 3 + k];
        A[i + 3 + k] = A[i + 6 + k];
        A[i + 6 + k] = t;
      }
    }
  }
  return o;
};
const both = (g) => [g, flip(g)], side = (d) => (x, y, z) => [x, y, bodyZ(x, y) - d + z];
const rbox = (w, h, d, x, y, z, c, r = 0.02) =>
  slab(
    poly(rect(-w / 2, w / 2, -h / 2, h / 2, r)),
    d,
    Math.min(0.012, d / 4),
    (a, b, e) => [a + x, b + y, e - d / 2 + z],
    c,
    9,
  );

export function uazWheel(R = RAD) {
  const L = [],
    ring = (P, c, n = 40) =>
      L.push(paint(new THREE.LatheGeometry(P.map((p) => new V2(...p)), n).rotateX(Math.PI / 2), c)),
    k = R / 0.375;
  ring(
    [
      [0.236 * k, -0.095],
      [0.335 * k, -0.108],
      [0.364 * k, -0.088],
      [0.369 * k, 0],
      [0.364 * k, 0.088],
      [0.335 * k, 0.108],
      [0.29 * k, 0.107],
      [0.236 * k, 0.092],
    ],
    '#17181a',
    48,
  );
  for (let i = 0; i < 36; i++) {
    for (const s of [1, -1]) {
      L.push(
        box(0.043 * k, 0.016, 0.074, 0, 0.3695 * k, s * 0.052, '#111213', 0, s * 0.3, 0).rotateZ(
          ((i + (s > 0 ? 0 : 0.5)) / 36) * 6.2832,
        ),
      );
    }
  }
  ring(
    [
      [0.243 * k, 0.103],
      [0.232 * k, 0.108],
      [0.222 * k, 0.095],
      [0.214 * k, 0.05],
      [0.196 * k, 0.036],
      [0.165 * k, 0.052],
      [0.135 * k, 0.07],
      [0.105 * k, 0.066],
      [0.074 * k, 0.05],
      [0, 0.05],
    ],
    '#bcc0c2',
    44,
  );
  ring([[0.06, 0.05], [0.058, 0.1], [0.05, 0.118], [0, 0.12]], '#8e9294', 24);
  ring([[0.042, 0.119], [0.04, 0.128], [0, 0.129]], '#4d5153', 6);
  for (let i = 0; i < 16; i++) {
    L.push(
      paint(
        new THREE.CylinderGeometry(0.0145, 0.0145, 0.006, 10).scale(1, 1, 1.35).rotateX(Math.PI / 2).translate(
          0,
          0.182 * k,
          0.046,
        ),
        '#0c0d0e',
      ).rotateZ((i / 16) * 6.2832),
    );
  }
  for (let i = 0; i < 5; i++) {
    L.push(
      paint(
        new THREE.CylinderGeometry(0.0125, 0.014, 0.026, 6).rotateX(Math.PI / 2).translate(0, 0.088, 0.07),
        '#6f7476',
      ).rotateZ((i / 5) * 6.2832),
    );
  }
  return merge(L);
}

export function uazGeometry(o) {
  const P = [],
    D = [],
    panes = [],
    arch = (c, rx, ry, y = 0.42) => {
      const L = [];
      for (let i = 0; i <= 14; i++) {
        const a = (i / 14) * Math.PI;
        L.push([c + Math.cos(a) * rx, y + Math.pow(Math.sin(a), 0.82) * ry]);
      }
      return L;
    };
  const pane = (id, s, f, c = '#fff') => {
    const g = bend(tess(new THREE.ShapeGeometry(s, 8), 0.22), f, c);
    g.computeBoundingBox();
    panes.push({
      id,
      geo: g,
      c: g.boundingBox.getCenter(new THREE.Vector3()),
      s: g.boundingBox.getSize(new THREE.Vector3()),
    });
    return g;
  };
  const duo = (id, s, d) => {
    const g = pane(id + 'r', s, (x, y, z) => [x, y, bodyZ(x, y) - d + z]), l = flip(g);
    l.computeBoundingBox();
    panes.push({
      id: id + 'l',
      geo: l,
      c: l.boundingBox.getCenter(new THREE.Vector3()),
      s: l.boundingBox.getSize(new THREE.Vector3()),
    });
  };

  // ── борт снизу: крыло, двери, задний угол одним листом с вырезами под колёса ──
  const low = poly([
    [-1.985, 0.63, 0.03],
    [-1.985, BELT],
    [0.84, BELT, 0.05],
    [1.05, 1.245, 0.05],
    [1.6, 1.19, 0.1],
    [1.93, 1.13, 0.09],
    [1.945, 0.72, 0.04],
    [1.69, 0.6],
    ...arch(WX[1], 0.47, 0.5).slice(1, -1),
    [0.69, 0.55],
    [-0.71, 0.55],
    ...arch(WX[0], 0.47, 0.5).slice(1, -1),
    [-1.7, 0.63],
  ]);
  P.push(...both(slab(low, 0.05, 0.016, side(0.05), '#fff', 0.12)));
  // задняя часть крыши с окном, стойка между дверей
  const qw = rect(-1.83, -1.1, 1.37, 1.79, 0.085),
    qs = hole(poly([[-1.985, BELT - 0.03], [-0.965, BELT - 0.03], [-0.79, 1.9], [-1.96, 1.9]]), qw);
  P.push(
    ...both(slab(qs, 0.04, 0.008, side(0.045), '#fff')),
    ...both(slab(poly(rect(-0.2, -0.09, BELT - 0.04, 1.9, 0)), 0.03, 0.006, side(0.05), '#fff')),
  );
  // крыша: выпуклая, с козырьком, по краю водосток
  const crown = (x, z) =>
    0.05 * (1 - Math.pow(Math.abs(z) / 0.8, 2.4)) + 0.022 * (1 - Math.pow((x + 0.65) / 1.4, 2)) -
    0.03 * smooth(0.35, 0.74, x);
  P.push(
    slab(
      poly(rect(-2.025, 0.735, -0.782, 0.782, 0.1)),
      0.085,
      0.036,
      (x, y, z) => [x, 1.868 + z + (z > 0.03 ? crown(x, y) : 0), -y],
      '#fff',
      0.14,
    ),
  );
  for (const z of [1, -1]) P.push(rbox(2.66, 0.018, 0.03, -0.65, 1.88, z * 0.782, '#fff', 0.006));
  // капот: лист с ребром посередине, крылья ниже
  P.push(
    slab(
      poly([[0.85, -0.6, 0.02], [1.955, -0.555, 0.06], [1.955, 0.555, 0.06], [0.85, 0.6, 0.02]]),
      0.05,
      0.02,
      (
        x,
        y,
        z,
      ) => [
        x,
        topY(x) - 0.028 + z + 0.042 * (1 - Math.pow(Math.abs(y) / 0.62, 2.6)) - 0.05 * smooth(1.84, 1.98, x) +
        0.012 * smooth(0.3, 0.26, Math.abs(y)) * smooth(0.9, 1, x),
        -y,
      ],
      '#fff',
      0.1,
    ),
  );
  P.push(
    ...both(
      slab(
        poly([[0.85, 0.57], [1.93, 0.52, 0.03], [1.93, 0.79, 0.09], [0.85, 0.828]]),
        0.04,
        0.012,
        (x, y, z) => [x, topY(x) - 0.046 + z, -y],
        '#fff',
        0.14,
      ),
    ),
  );
  P.push(rbox(0.16, 0.05, 1.6, 0.85, BELT - 0.01, 0, '#fff', 0.015));
  // рамка лобового: стоит почти прямо
  const wsx = (v) => 0.885 - 0.19 * (v / 0.62),
    WS = (x, y, z) => [wsx(y) + z, BELT + y, -x],
    wh = [[-0.715, 0.075, 0.07], [0.715, 0.075, 0.07], [0.665, 0.535, 0.07], [-0.665, 0.535, 0.07]];
  P.push(
    slab(hole(poly([[-0.825, -0.02], [0.825, -0.02], [0.755, 0.63], [-0.755, 0.63]]), wh), 0.045, 0.01, WS, '#fff'),
  );
  const big = (H, k) => H.map(([x, y, r]) => [x + Math.sign(x) * k, y + (y > 0.3 ? k : -k), r + k]);
  D.push(slab(
    hole(poly(big(wh, 0.014)), big(wh, -0.012)),
    0.018,
    0.005,
    (x, y, z) => {
      const v = WS(x, y, z);
      v[0] += 0.036;
      return v;
    },
    BK,
    9,
  ));
  pane('ws', poly(wh), (x, y) => {
    const v = WS(x, y, 0);
    v[0] += 0.022;
    return v;
  });
  // зад: дверь с окном
  const BZ = (x, y, z) => [-1.982 - z, y, x], rw = rect(-0.53, 0.53, 1.37, 1.78, 0.085);
  P.push(
    slab(
      hole(poly([[-0.8, 0.63, 0.03], [0.8, 0.63, 0.03], [0.822, 1.2], [0.752, 1.9], [-0.752, 1.9], [-0.822, 1.2]]), rw),
      0.045,
      0.014,
      BZ,
      '#fff',
      0.12,
    ),
  );
  D.push(
    slab(
      hole(poly(rect(-0.548, 0.548, 1.352, 1.798, 0.1)), rect(-0.516, 0.516, 1.384, 1.766, 0.075)),
      0.016,
      0.004,
      (x, y, z) => BZ(x, y, z + 0.038),
      BK,
      9,
    ),
  );
  pane('rs', poly(rw), (x, y) => BZ(x, y, 0.024));
  // перед: круглые фары и решётка щелями
  const FZ = (x, y, z) => [1.9 + z, y, -x],
    fs = poly([[-0.8, 0.72, 0.05], [0.8, 0.72, 0.05], [0.79, 1.12, 0.08], [-0.79, 1.12, 0.08]]);
  for (const x of [-0.6, 0.6]) {
    const h = new THREE.Path();
    h.absarc(x, 0.955, 0.108, 0, Math.PI * 2, true);
    fs.holes.push(h);
  }
  for (let i = 0; i < 10; i++) {
    const x = -0.378 + i * 0.084;
    hole(fs, rect(x - 0.022, x + 0.022, 0.83, 1.05, 0.02));
  }
  P.push(slab(fs, 0.05, 0.012, FZ, '#fff', 0.13));

  // ── детали ──
  D.push(
    box(0.03, 0.32, 1.3, 1.9, 0.95, 0, '#070808'),
    box(1.0, 0.34, 1.12, 1.4, 0.95, 0, '#050505'),
    box(2.75, 0.05, 1.56, -0.56, 0.6, 0, '#080808'),
    box(1.0, 0.16, 0.9, 1.3, 0.62, 0, '#0a0a0a'),
    box(0.7, 0.2, 0.8, -1.55, 0.62, 0, '#0a0a0a'),
  );
  for (const c of WX) {
    D.push(
      box(0.12, 0.12, 1.36, c, RAD, 0, '#121212'),
      paint(new THREE.SphereGeometry(0.15, 14, 10).translate(c, RAD, c > 0 ? 0.16 : 0), '#131414'),
    );
  }
  for (const z of [0.42, -0.42]) D.push(box(3.7, 0.09, 0.07, -0.05, 0.5, z, '#0c0c0d'));
  // рамки дверей: чёрные, окно с круглыми углами, посередине направляющая
  const rear = [[-0.95, BELT - 0.015, 0.05], [-0.795, 1.865, 0.05], [-0.2, 1.865, 0.02], [-0.2, BELT - 0.015]],
    rh = [[-0.835, 1.37, 0.11], [-0.7, 1.79, 0.06], [-0.258, 1.79, 0.035], [-0.258, 1.37, 0.035]],
    frt = [[-0.12, BELT - 0.015], [-0.12, 1.865, 0.02], [0.665, 1.865, 0.04], [0.85, BELT - 0.015, 0.02]],
    fh = [[-0.062, 1.37, 0.035], [-0.062, 1.79, 0.035], [0.6, 1.79, 0.05], [0.725, 1.37, 0.05]];
  for (const [a, b, id, m] of [[rear, rh, 'b', -0.5], [frt, fh, 'f', 0.36]]) {
    D.push(
      ...both(slab(hole(poly(a), b), 0.035, 0.008, side(0.028), BK, 0.3)),
      ...both(slab(poly(rect(m - 0.009, m + 0.009, 1.36, 1.8, 0)), 0.014, 0.002, side(0.018), '#2a2c2e', 9)),
    );
    duo(id, poly(b), 0.012);
  }
  D.push(
    ...both(
      slab(
        hole(poly(rect(-1.85, -1.08, 1.35, 1.81, 0.1)), rect(-1.812, -1.118, 1.388, 1.772, 0.07)),
        0.014,
        0.004,
        side(0.005),
        BK,
        0.3,
      ),
    ),
  );
  duo('q', poly(qw), 0.02);
  // лента по борту: точки, ширина, цвет
  const flat = (T, f, n, c) => {
    const A = [], N = [];
    for (const t of T) {
      for (const v of t) {
        A.push(...f(...v));
        N.push(...n);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(A, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    return paint(g, c);
  };
  const quad = (a, b, c, d) => [[a, b, c], [a, c, d]],
    onSide = (T, c, off) => both(flat(T, (x, y) => [x, y, bodyZ(x, y) + off], [0, 0, 1], c));
  const band = (a, b, lo, hi) => {
    const T = [], n = Math.max(1, Math.round((b - a) / 0.09));
    for (let i = 0; i < n; i++) {
      const x = lerp(a, b, i / n), y = lerp(a, b, (i + 1) / n);
      T.push(...quad([x, lo(x)], [y, lo(y)], [y, hi(y)], [x, hi(x)]));
    }
    return T;
  };
  const seam = (Q, w = 0.007) =>
    Q.slice(1).flatMap((b, i) => {
      const a = Q[i],
        l = Math.hypot(b[0] - a[0], b[1] - a[1]),
        n = Math.max(1, Math.ceil(l / 0.1)),
        nx = (-(b[1] - a[1]) / l) * w * 0.5,
        ny = ((b[0] - a[0]) / l) * w * 0.5,
        T = [];
      for (let k = 0; k < n; k++) {
        const p = [lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n)],
          q = [lerp(a[0], b[0], (k + 1) / n), lerp(a[1], b[1], (k + 1) / n)];
        T.push(...quad([p[0] - nx, p[1] - ny], [q[0] - nx, q[1] - ny], [q[0] + nx, q[1] + ny], [p[0] + nx, p[1] + ny]));
      }
      return T;
    });
  const lo = (x) => 1.095 - 0.075 * smooth(0.7, 1.93, x), hi = (x) => 1.215 - 0.105 * smooth(0.7, 1.93, x);
  D.push(...onSide(band(-1.975, 1.915, lo, hi), BLUE, 0.0035));
  D.push(
    ...onSide(
      [
        ...seam([[-0.96, BELT], [-0.96, 1.02], [-0.9, 0.9], [-0.8, 0.79], [-0.735, 0.64], [-0.7, 0.59], [-0.16, 0.59], [
          -0.16,
          BELT,
        ]]),
        ...seam([[-0.115, BELT], [-0.115, 0.59], [0.7, 0.59], [0.79, 0.68], [0.835, 0.82], [0.835, BELT]]),
        ...seam([[-0.07, 0.69], [0.05, 0.69], [0.05, 0.86], [-0.07, 0.86], [-0.07, 0.69]], 0.005),
      ],
      '#0c0d0e',
      0.005,
    ),
  );
  // буквы: рисуем на листе, снимаем строками. s: 1 правый борт, -1 левый
  const word = (t, h, xc, yc, s) => {
    const c = document.createElement('canvas'), N = 56;
    c.width = 460;
    c.height = N;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.font = `600 ${N}px "Arial Narrow", Arial, sans-serif`;
    g.fillText(t, 2, N * 0.86);
    const d = g.getImageData(0, 0, 460, N).data, T = [], k = h / (N * 0.72), w = g.measureText(t).width;
    for (let j = 0; j < N; j++) {
      for (let i = 0, a = -1; i <= 460; i++) {
        const on = i < 460 && d[(j * 460 + i) * 4 + 3] > 120;
        if (on && a < 0) a = i;
        if (!on && a >= 0) {
          const u = [xc + s * (a - w / 2) * k, xc + s * (i - w / 2) * k].sort((p, q) => p - q),
            y = yc + (N * 0.5 - j) * k;
          T.push(...quad([u[0], y - k], [u[1], y - k], [u[1], y], [u[0], y]));
          a = -1;
        }
      }
    }
    return T;
  };
  for (const s of [1, -1]) {
    const pick = (T, c, off) => {
      const q = onSide(T, c, off);
      D.push(s > 0 ? q[0] : q[1]);
    };
    pick(word('МІЛІЦЫЯ', 0.075, -0.44, 1.156, s), '#f4f6f7', 0.0065);
    pick(word('К601', 0.22, -0.5, 0.95, s), BLUE, 0.005);
  }
  D.push(flat(word('К601', 0.085, -0.34, 1.69, 1), (x, y) => [-1.982 - 0.032, y, x], [-1, 0, 0], '#3f58e0'));
  for (const s of [1, -1]) {
    const Z = (x, y, d = 0) => s * (bodyZ(x, y) + d);
    for (const x of [-0.79, 0.0]) {
      D.push(
        rbox(0.17, 0.062, 0.014, x, 1.155, Z(x, 1.155, 0.004), BK, 0.018),
        rbox(0.12, 0.022, 0.026, x, 1.16, Z(x, 1.155, 0.012), '#2c2e30', 0.008),
      );
    }
    for (const [x, L] of [[0.845, [0.74, 1.05]], [-0.15, [0.74, 1.05]]]) {
      for (const y of L) D.push(rbox(0.035, 0.075, 0.022, x, y, Z(x, y, 0.008), WH, 0.008));
    }
    for (const c of WX) {
      const A = arch(c, 0.515, 0.545), B = arch(c, 0.455, 0.485).reverse();
      D.push(slab(poly([...A, ...B]), 0.06, 0.012, (x, y, z) => [x, y, s * (bodyZ(x, y) - 0.012 + z)], '#1a1b1d', 0.3));
      D.push(rbox(0.014, 0.27, 0.22, c - 0.54, 0.47, s * 0.72, '#101112', 0.004));
    }
    D.push(rbox(1.36, 0.07, 0.06, -0.01, 0.565, s * 0.79, '#17181a', 0.02));
    for (let i = 0; i < 4; i++) {
      D.push(
        slab(
          poly([[1.0 + i * 0.052, 1.125, 0.008], [1.03 + i * 0.052, 1.125, 0.008], [1.05 + i * 0.052, 1.205, 0.008], [
            1.02 + i * 0.052,
            1.205,
            0.008,
          ]]),
          0.016,
          0.004,
          (x, y, z) => [x, y - 0.008, s * (bodyZ(x, y) - 0.002 + z)],
          '#e3e6e8',
          9,
        ),
      );
    }
    // фары, поворотники, фонари, бамперы с углами
    const cy = (r, h, x, y, z, c, n = 28) =>
      paint(new THREE.CylinderGeometry(r, r, h, n).rotateZ(Math.PI / 2).translate(x, y, z), c);
    D.push(
      cy(0.108, 0.03, 1.925, 0.955, s * 0.6, '#5b6063'),
      paint(
        new THREE.SphereGeometry(0.098, 24, 10, 0, 6.2832, 0, 1.35).rotateZ(-Math.PI / 2).scale(0.34, 1, 1).translate(
          1.927,
          0.955,
          s * 0.6,
        ),
        '#dfe6e9',
      ),
      cy(0.04, 0.012, 1.958, 0.955, s * 0.6, '#f6f9fa', 16),
      rbox(0.05, 0.05, 0.13, 1.945, 0.79, s * 0.63, '#c56a1c', 0.012),
    );
    D.push(
      rbox(0.07, 0.12, 0.09, -2.045, 1.03, s * 0.765, '#d9771f', 0.012),
      rbox(0.05, 0.27, 0.105, -2.02, 0.96, s * 0.765, BK, 0.012),
      rbox(0.36, 0.15, 0.09, -1.93, 0.62, s * 0.845, '#1b1c1e', 0.03),
      rbox(0.3, 0.15, 0.09, 1.95, 0.62, s * 0.83, '#1b1c1e', 0.03),
      rbox(0.03, 0.075, 0.17, -2.135, 0.625, s * 0.6, '#dfe4e6', 0.012),
      box(0.016, 0.075, 0.05, -2.142, 0.625, s * 0.71, '#a3201a'),
    );
    D.push(
      rbox(0.06, 0.2, 0.13, 0.83, 1.42, s * 0.98, BK, 0.025),
      box(0.006, 0.17, 0.105, 0.797, 1.42, s * 0.98, '#8b979d'),
      rod([0.8, 1.32, s * 0.83], [0.83, 1.35, s * 0.97], 0.008, BK),
      rod([0.79, 1.5, s * 0.81], [0.83, 1.48, s * 0.96], 0.008, BK),
    );
  }
  D.push(
    rbox(0.16, 0.16, 1.7, -2.07, 0.62, 0, '#1b1c1e', 0.03),
    rbox(0.16, 0.16, 1.66, 2.03, 0.62, 0, '#1b1c1e', 0.03),
  );
  // номер: белая рамка, красное поле
  const plate = (x, z, d) => {
    D.push(
      rbox(0.012, 0.118, 0.45, x, 0.63, z, '#e8e8e6', 0.004),
      box(0.004, 0.096, 0.43, x + d * 0.008, 0.63, z, '#b8201c'),
    );
    D.push(flat(word('0601', 0.07, 0, 0.632, 1), (u, y) => [x + d * 0.012, y, z - d * u], [d, 0, 0], '#f2f2ef'));
  };
  plate(-2.156, -0.08, -1);
  plate(2.116, 0, 1);
  // задняя дверь: швы, петли, запаска
  for (const z of [0.665, -0.665]) D.push(box(0.006, 1.19, 0.008, -2.027, 1.24, z, '#0c0d0e'));
  D.push(box(0.006, 0.008, 1.33, -2.027, 0.7, 0, '#0c0d0e'));
  for (const y of [0.86, 1.2, 1.58]) D.push(rbox(0.04, 0.05, 0.1, -2.035, y, -0.69, WH, 0.01));
  D.push(
    uazWheel(RAD * 0.98).rotateY(-Math.PI / 2).translate(-2.16, 1.2, 0.2),
    box(0.1, 0.09, 0.6, -2.05, 1.2, 0.3, BK),
    box(0.06, 0.4, 0.07, -2.05, 1.12, 0.2, BK),
    rbox(0.03, 0.05, 0.13, -2.04, 1.0, 0.55, BK, 0.012),
  );
  D.push(
    rod([-1.7, 0.42, -0.35], [-2.0, 0.4, -0.37], 0.035, '#55585a'),
    rod([-2.0, 0.4, -0.37], [-2.12, 0.34, -0.39], 0.026, '#a9adaf'),
  );
  // балка: синие плафоны, посередине белый, на ножках
  const cap = (a, b, c, x = 1) =>
    paint(
      new THREE.CapsuleGeometry(0.07, b - a, 6, 20).rotateX(Math.PI / 2).scale(1.5 * x, 0.92 * x, 1).translate(
        0.3,
        2.1,
        (a + b) / 2,
      ),
      c,
    );
  D.push(
    cap(-0.56, -0.2, '#1f4fe6'),
    cap(0.2, 0.56, '#1f4fe6'),
    cap(-0.15, 0.15, '#dce6f2', 1.01),
    rbox(0.2, 0.026, 1.2, 0.3, 2.035, 0, '#b9bec1', 0.01),
  );
  for (const z of [-0.5, 0.5]) D.push(rbox(0.09, 0.09, 0.05, 0.3, 1.985, z, '#9da2a5', 0.012));
  for (const [x, z, h, c] of [[-0.42, 0.28, 0.66, '#1a1a1a'], [-0.5, -0.3, 0.72, '#2456d6']]) {
    D.push(
      rod([x, 1.95, z], [x - 0.05, 1.96 + h, z], 0.0055, c),
      paint(new THREE.CylinderGeometry(0.022, 0.034, 0.05, 14).translate(x, 1.975, z), BK),
    );
  }
  // дворники, замки капота
  for (const z of [0.1, -0.5]) D.push(rod([0.925, 1.34, z], [0.875, 1.46, z + 0.42], 0.007, BK));
  for (const s of [1, -1]) D.push(rbox(0.1, 0.035, 0.02, 1.72, 1.15, s * 0.6, BK, 0.008));

  // ── салон ──
  const I = [], sb = '#2b2d31', hd = '#1a1b1d';
  I.push(
    box(2.8, 0.02, 1.5, -0.55, 0.64, 0, '#161615'),
    box(0.2, 0.26, 1.5, 0.76, 1.16, 0, hd),
    box(0.14, 0.4, 1.5, 0.84, 0.92, 0, hd),
    box(0.1, 0.12, 0.4, 0.66, 1.25, -0.38, hd),
    box(0.5, 0.2, 0.2, 0.42, 0.72, 0, hd),
  );
  for (const z of [-0.47, -0.31]) {
    I.push(
      paint(
        new THREE.CylinderGeometry(0.042, 0.042, 0.012, 20).rotateZ(Math.PI / 2).translate(0.607, 1.25, z),
        '#cfcabb',
      ),
      box(0.006, 0.03, 0.005, 0.6, 1.262, z, '#a02018', 0.5),
    );
  }
  I.push(
    box(0.1, 0.09, 0.2, 0.64, 1.18, 0.05, '#101112'),
    box(0.012, 0.04, 0.12, 0.585, 1.19, 0.05, '#2f5a46'),
    rod([0.6, 1.2, -0.02], [0.57, 1.05, -0.06], 0.006, '#0b0b0b'),
    box(0.03, 0.09, 0.05, 0.57, 1.03, -0.06, '#0e0e0f'),
  ); // рация
  for (const z of [-0.38, 0.38]) {
    I.push(
      rbox(0.48, 0.14, 0.46, 0.12, 0.92, z, sb, 0.05),
      rbox(0.13, 0.56, 0.46, -0.15, 1.2, z, sb, 0.05),
      rbox(0.09, 0.17, 0.26, -0.19, 1.56, z, sb, 0.03),
      box(0.3, 0.2, 0.36, 0.1, 0.76, z, '#101011'),
    );
  }
  I.push(
    rbox(0.46, 0.14, 1.36, -0.74, 0.94, 0, sb, 0.05),
    rbox(0.13, 0.52, 1.36, -1.0, 1.2, 0, sb, 0.05),
    box(0.86, 0.03, 1.4, -1.5, 0.98, 0, hd),
  );
  for (const s of [1, -1]) {
    I.push(
      box(2.75, 0.56, 0.02, -0.55, 0.96, s * 0.785, '#34373a'),
      box(0.1, 0.03, 0.03, 0.45, 1.12, s * 0.765, '#8d9092'),
    );
  }
  I.push(
    rod([0.42, 0.8, 0], [0.36, 1.12, 0], 0.01, '#7a7d80'),
    paint(new THREE.SphereGeometry(0.03, 12, 10).translate(0.36, 1.13, 0), '#111'),
    box(0.03, 0.06, 0.2, 0.7, 1.78, 0, BK),
    box(2.6, 0.012, 1.42, -0.65, 1.862, 0, '#b9bab6'),
  );
  const W = [
    paint(new THREE.TorusGeometry(0.2, 0.013, 8, 36), '#131313'),
    paint(new THREE.CylinderGeometry(0.045, 0.055, 0.03, 18).rotateX(Math.PI / 2), '#1b1b1c'),
  ];
  for (const a of [0.1, Math.PI - 0.1, -Math.PI / 2]) W.push(box(0.16, 0.026, 0.012, 0.11, 0, 0, '#1b1b1c').rotateZ(a));
  const lights = merge([1, -1].map((s) => rbox(0.07, 0.12, 0.09, -2.045, 0.9, s * 0.765, '#ffffff', 0.012))),
    wheel = uazWheel(),
    at = [];
  for (const x of WX) for (const z of [1, -1]) at.push([x, RAD, z * 0.735, z]);
  const detail = merge(D),
    whole = merge([
      detail,
      ...at.map(([x, y, z, s]) => {
        const g = wheel.clone();
        if (s < 0) g.rotateY(Math.PI);
        return g.translate(x, y, z);
      }),
    ]);
  return {
    spec: o,
    paint: merge(P),
    panes,
    glass: merge(panes.map((q) => q.geo)),
    detail,
    whole,
    lights,
    inside: merge(I),
    steer: merge(W).rotateY(-Math.PI / 2),
    steerAt: [0.5, 1.2, -0.38],
    wheel,
    wheelsAt: at,
    eye: [0.08, 1.7, -0.38],
    roof: 1.98,
  };
}
