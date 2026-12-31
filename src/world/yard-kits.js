import * as THREE from 'three';
import { box, paint, rod } from '../core/utils.js';
import { scatter } from './catalog.js';
import { inside } from './collision.js';

// Дворы за пределами своего: настоящие площадки с карты больше не пустые, у домов сушилки, столы и мусорки.
// Рисует их city-details: один вызов на вид, белое красится в цвет экземпляра.
const WOOD = '#8a6a45', PIPE = '#5b6468', DARK = '#33383a', SAND = '#b59b6c', CONC = '#6c6a64';
const cyl = (r0, r1, h, x, y, z, c, seg = 12) =>
  paint(new THREE.CylinderGeometry(r1, r0, h, seg, 1).translate(x, y, z), c);
const cloth = (z, y, x, w, h, c) => box(0.02, h, w, x, y - h / 2, z, c);

// клумбы: свой счётчик случайного, чтобы у всех росло одинаково
const plants = (list, seed, tall = 1, dense = 6) => {
  let q = seed;
  const r = () => (q = (q * 16807) % 2147483647) / 2147483647, out = [];
  // листья: узкие изогнутые полоски веером, видны с обеих сторон
  const P = { '#3a5325': [], '#46602a': [], '#2f471f': [] }, greens = Object.keys(P);
  const blade = (x, z, a, len, rise, w, c) => {
    const s = Math.sin(a), k = Math.cos(a), at = (u, v, h) => [x + s * u + k * v, h, z + k * u - s * v];
    const m = len * 0.55, A = at(0.01, -w * 0.4, 0), B = at(0.01, w * 0.4, 0), C = at(m, w, rise), D = at(m, -w, rise);
    const E = at(len, 0, rise * 0.72);
    for (const t of [[A, B, C], [A, C, D], [D, C, E]]) P[c].push(...t.flat(), ...t[0], ...t[2], ...t[1]);
  };
  list.forEach(([x, z]) => {
    const h = (0.3 + r() * 0.26) * tall, turn = r() * 6.28, big = r() < 0.45;
    for (let i = 0; i < dense; i++) {
      const a = turn + i * 2.4 + r() * 0.5;
      blade(x, z, a, 0.13 + r() * 0.15, h * (0.35 + r() * 0.5), 0.022 + r() * 0.022, greens[Math.floor(r() * 3)]);
    }
    const head = ['#ffffff', '#ffffff', '#ffffff', '#e6e2d6', '#d9b02c'][Math.floor(r() * 5)];
    for (let i = 0; i < (big ? 2 : 3); i++) {
      const a = turn + i * 1.9,
        d = 0.05 + r() * 0.09,
        s = (big ? 0.062 : 0.038) * (0.85 + r() * 0.3),
        y = h * (0.86 + r() * 0.3);
      const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
      blade(x, z, Math.atan2(px - x, pz - z), d, y, 0.007, greens[0]);
      out.push(paint(new THREE.SphereGeometry(s, 5, 3).scale(1, 0.6, 1).translate(px, y, pz), head));
      if (big) out.push(paint(new THREE.SphereGeometry(s * 0.45, 4, 2).translate(px, y + s * 0.4, pz), '#a8791f'));
    }
  });
  for (const c of greens) {
    const g = new THREE.BufferGeometry(), n = P[c].length / 3;
    g.setAttribute('position', new THREE.Float32BufferAttribute(P[c], 3));
    g.setAttribute(
      'normal',
      new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => (i % 3 === 1 ? 1 : 0)), 3),
    );
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(n * 2).fill(0), 2));
    g.setIndex(Array.from({ length: n }, (_, i) => i));
    out.push(paint(g, c));
  }
  return out;
};
const bedBase = (soil, wood = '#dcded6') => [
  box(3.9, 0.3, 1.42, 0, -0.11, 0, soil),
  ...[-0.72].map((z) => box(4, 0.035, 0.03, 0, 0.36, -z, wood)),
  ...[-1.98, 1.98].map((x) => box(0.03, 0.035, 1.44, x, 0.36, 0, wood)),
  ...Array.from({ length: 21 }, (_, i) => box(0.05, 0.62, 0.022, -2 + i * 0.2, 0.18, 0.74, wood)),
  ...[-2, 2].flatMap((x) => [0, 1, 2, 3, 4, 5, 6].map((i) => box(0.022, 0.62, 0.05, x, 0.18, -0.7 + i * 0.2, wood))),
];
const BED = [
  [-1.6, 0.3],
  [-1.15, -0.2],
  [-0.8, 0.4],
  [-0.35, -0.35],
  [-0.1, 0.25],
  [0.4, -0.05],
  [0.75, 0.42],
  [1.05, -0.4],
  [
    1.35,
    0.12,
  ],
  [1.68, -0.25],
  [-1.7, -0.45],
  [1.7, 0.45],
];
const TYRE = [-1.3, 0, 1.3];
const tyre = (x, c) => [cyl(0.4, 0.44, 0.24, x, 0.12, 0, c, 14), cyl(0.27, 0.27, 0.02, x, 0.245, 0, '#4a3c2c', 12)];

export const KIT = {
  // палисадник под окнами: штакетник по колено и цветы; tyres: крашеные шины с цветами
  bed: () => [...bedBase('#4d3d2b'), ...plants([...BED, ...BED.map(([x, z]) => [x * 0.93 + 0.12, -z * 0.8])], 77)],
  bed2: () => [...bedBase('#4d3d2b', '#5d7f6a'), ...plants(BED.map(([x, z]) => [-x, z]), 4021, 1.6, 11)],
  bed2w: () => bedBase('#8c8f90', '#5d7f6a'),
  bedw: () => bedBase('#8c8f90'),
  tyres: () => [
    ...TYRE.flatMap((x, i) => tyre(x, ['#dfe0da', '#5f86a3', '#c6a53a'][i])),
    ...plants(TYRE.flatMap((x) => [[x - 0.1, 0.06], [x + 0.11, 0.08], [x, -0.12]]), 31, 0.9).map((g) =>
      g.translate(0, 0.2, 0)
    ),
  ],
  tyresw: () => TYRE.flatMap((x, i) => tyre(x, ['#dfe0da', '#5f86a3', '#c6a53a'][i])),
  swing: () => [
    ...[-1.75, 1.75].flatMap((x) => [-0.95, 0.95].map((z) => rod([x, 0, z], [x, 2.25, 0], 0.045, '#ffffff', 0.045, 6))),
    ...[-1.75, 1.75].map((x) => box(0.05, 0.05, 1.1, x, 1, 0, '#ffffff')),
    rod([-1.85, 2.25, 0], [1.85, 2.25, 0], 0.045, '#c9a227', 0.045, 6),
    ...[-0.8, 0.8].flatMap((x) => [
      ...[-0.24, 0.24].map((d) => box(0.018, 1.72, 0.018, x + d, 1.38, 0, DARK)),
      box(0.56, 0.045, 0.24, x, 0.52, 0, '#b3452e'),
    ]),
    ...[-0.8, 0.8].map((x) => box(0.8, 0.012, 1.1, x, 0.012, 0, '#6d5b42')), // вытоптано под ногами
  ],
  tower: () => [
    ...[-0.6, 0.6].flatMap((x) => [-0.6, 0.6].map((z) => box(0.1, 2.7, 0.1, x, 1.35, z, WOOD))),
    box(1.3, 0.08, 1.3, 0, 1.3, 0, '#7a5c3a'),
    ...[-0.62, 0.62].map((x) => box(0.05, 0.62, 1.12, x, 1.68, 0, '#ffffff')),
    box(1.5, 0.05, 1, 0, 2.86, 0.42, '#c0392b', 0.55),
    box(1.5, 0.05, 1, 0, 2.86, -0.42, '#c0392b', -0.55),
    // скат с бортами и лесенка с другой стороны
    box(0.56, 0.05, 2.9, 0, 0.72, 1.86, '#c4c9ca', 0.455),
    ...[-0.3, 0.3].map((x) => box(0.05, 0.2, 2.9, x, 0.8, 1.86, '#d9a520', 0.455)),
    ...[-0.3, 0.3].map((x) => box(0.06, 1.62, 0.07, x, 0.68, -0.96, '#2f6fa8', 0.43)),
    ...[0, 1, 2, 3].map((i) => box(0.6, 0.05, 0.12, 0, 0.24 + i * 0.3, -1.2 + i * 0.137, WOOD)),
  ],
  sandbox: () => [
    ...[-1.2, 1.2].flatMap((
      v,
    ) => [box(2.5, 0.28, 0.08, 0, 0.13, v, '#ffffff'), box(0.08, 0.28, 2.5, v, 0.13, 0, '#ffffff')]),
    ...[-1.08, 1.08].flatMap((x) => [-1.08, 1.08].map((z) => box(0.4, 0.05, 0.4, x, 0.29, z, '#c9a227'))),
    box(2.34, 0.16, 2.34, 0, 0.07, 0, SAND),
    // грибок: красная шляпа в белый горох
    cyl(0.07, 0.07, 2, 0, 1, 0, '#d8d4c8', 8),
    cyl(1.05, 0.12, 0.5, 0, 2.18, 0, '#b5312a', 14),
    ...[0, 1, 2, 3, 4].map((i) => {
      const a = i * 1.257;
      return cyl(0.09, 0.09, 0.03, Math.cos(a) * 0.62, 2.18, Math.sin(a) * 0.62, '#eceae2', 8);
    }),
  ],
  round: () => [
    cyl(0.95, 0.95, 0.07, 0, 0.3, 0, '#ffffff', 16),
    cyl(0.07, 0.07, 0.9, 0, 0.45, 0, PIPE, 8),
    cyl(0.3, 0.3, 0.04, 0, 0.9, 0, '#c9a227', 12),
    ...[0, 1, 2, 3].flatMap((i) => {
      const a = i * 1.571, c = Math.cos(a), s = Math.sin(a);
      return [
        rod([c * 0.86, 0.32, s * 0.86], [c * 0.86, 0.86, s * 0.86], 0.022, '#2f6fa8', 0.022, 5),
        rod([c * 0.86, 0.86, s * 0.86], [c * 0.1, 0.86, s * 0.1], 0.022, '#2f6fa8', 0.022, 5),
        box(0.42, 0.04, 0.26, c * 0.6, 0.52, s * 0.6, '#b3452e', 0, -a),
      ];
    }),
  ],
  seesaw: () => [
    box(0.12, 0.55, 0.3, 0, 0.27, 0, PIPE),
    box(3, 0.06, 0.24, 0, 0.6, 0, '#ffffff', 0, 0, 0.17),
    ...[-1, 1].map((s) => rod([s * 1.1, 0.6 + s * 0.19, -0.16], [s * 1.1, 0.92 + s * 0.19, 0.16], 0.02, DARK, 0.02, 5)),
  ],
  spring: () => [
    cyl(0.1, 0.1, 0.36, 0, 0.2, 0, DARK, 8),
    box(0.9, 0.34, 0.05, 0, 0.6, 0.12, '#ffffff'),
    box(0.9, 0.34, 0.05, 0, 0.6, -0.12, '#ffffff'),
    box(0.34, 0.4, 0.06, 0.42, 0.88, 0.12, '#ffffff', 0, 0, -0.3),
    box(0.34, 0.4, 0.06, 0.42, 0.88, -0.12, '#ffffff', 0, 0, -0.3),
    box(0.36, 0.05, 0.3, -0.1, 0.72, 0, WOOD),
    rod([0.2, 0.86, -0.26], [0.2, 0.86, 0.26], 0.018, DARK, 0.018, 5),
  ],
  arch: () => [
    ...[-0.45, 0.45].flatMap((z) =>
      [0, 1, 2, 3, 4, 5, 6].map((i) => {
        const p = (k) => [Math.cos((k * Math.PI) / 7) * 1.35, Math.sin((k * Math.PI) / 7) * 1.75, z];
        return rod(p(i), p(i + 1), 0.03, '#ffffff', 0.03, 5);
      })
    ),
    ...[1, 2, 3, 4, 5, 6].map((i) => {
      const a = (i * Math.PI) / 7, x = Math.cos(a) * 1.35, y = Math.sin(a) * 1.75;
      return rod([x, y, -0.45], [x, y, 0.45], 0.022, '#c9a227', 0.022, 5);
    }),
  ],
  seat: () => [
    ...[-0.12, 0.06].map((z) => box(1.6, 0.05, 0.15, 0, 0.45, z, '#ffffff')),
    ...[0.62, 0.82].map((y) => box(1.6, 0.13, 0.04, 0, y, -0.24, '#ffffff', -0.15)),
    ...[-0.62, 0.62].map((x) => box(0.07, 0.86, 0.4, x, 0.2, -0.06, PIPE)),
  ],
  // стол под домино: клеёнка, костяшки, две лавки
  table: () => [
    box(1.5, 0.06, 0.8, 0, 0.74, 0, WOOD),
    box(1.36, 0.012, 0.7, 0, 0.776, 0, '#ffffff'),
    ...[-0.55, 0.55].map((x) => box(0.09, 0.72, 0.5, x, 0.36, 0, '#5e4a33')),
    ...[-0.72, 0.72].flatMap((z) => [
      box(1.6, 0.05, 0.28, 0, 0.44, z, WOOD),
      ...[-0.6, 0.6].map((x) => box(0.09, 0.42, 0.2, x, 0.21, z, '#5e4a33')),
    ]),
    ...[0, 1, 2, 3, 4, 5].map((i) =>
      box(0.1, 0.02, 0.05, -0.28 + i * 0.105, 0.79, (i % 3) * 0.05 - 0.04, '#e8e4d8', 0, i * 0.2)
    ),
  ],
  // сушилка: две буквы Т, верёвки поперёк, простыни и футболки
  dry: () => [
    ...[-2.6, 2.6].flatMap((x) => [
      rod([x, -0.3, 0], [x, 2, 0], 0.045, PIPE, 0.045, 6),
      rod([x, 2, -0.8], [x, 2, 0.8], 0.035, PIPE, 0.035, 6),
    ]),
    ...[-0.72, -0.24, 0.24, 0.72].map((z) => box(5.2, 0.012, 0.012, 0, 1.97, z, '#d8d8d0')),
    ...[
      [-1.5, 0.72, 1.4, 1.25, '#e9e7df'],
      [0.35, 0.72, 1.3, 1.2, '#ffffff'],
      [1.6, 0.24, 0.6, 0.72, '#8c2f2a'],
      [-0.4, -0.24, 0.55, 0.7, '#2c4a6e'],
      [-1.4, -0.24, 0.35, 0.95, '#2b2d33'],
      [0.9, -0.72, 1.5, 1.3, '#d9cfa8'],
    ]
      .map(([x, z, w, h, c]) => cloth(0, 1.97, 0, w, h, c).rotateY(Math.PI / 2).translate(x, 0, z)),
  ],
  // выбивалка для ковров, на ней ковёр
  beat: () => [
    ...[-1.2, 1.2].map((x) => rod([x, -0.3, 0], [x, 1.7, 0], 0.045, PIPE, 0.045, 6)),
    rod([-1.2, 1.7, 0], [1.2, 1.7, 0], 0.045, PIPE, 0.045, 6),
    rod([-1.2, 1, 0], [1.2, 1, 0], 0.03, PIPE, 0.03, 6),
    ...[-0.06, 0.06].flatMap((z) => [
      box(1.5, 1.15, 0.02, 0, 1.17, z, '#7c1f22'),
      box(1.26, 0.9, 0.03, 0, 1.17, z, '#c8a45a'),
      box(1.1, 0.76, 0.04, 0, 1.17, z, '#5b1a2a'),
      box(0.42, 0.42, 0.05, 0, 1.17, z, '#c8a45a', 0, 0, 0.785),
    ]),
    box(1.5, 0.02, 0.14, 0, 1.75, 0, '#7c1f22'),
  ],
  // контейнерная площадка: плита, стенка из профлиста, три бака
  bins: () => [
    box(5.2, 0.6, 2.4, 0, -0.22, 0, CONC),
    box(5.2, 1.5, 0.05, 0, 0.98, -1.12, '#ffffff'),
    ...[-2.57, 2.57].map((x) => box(0.05, 1.5, 2.2, x, 0.98, -0.02, '#ffffff')),
    ...[-2.57, 0, 2.57].map((x) => box(0.08, 1.75, 0.08, x, 0.9, -1.12, PIPE)),
    ...[[-1.6, '#2f5238'], [0, '#2f5238'], [1.6, '#94762a']].flatMap(([x, c]) => [
      box(1.24, 1.06, 0.86, x, 0.72, -0.4, c),
      box(1.34, 0.07, 0.96, x, 1.28, -0.4, c),
      box(1.3, 0.1, 0.7, x, 1.35, -0.42, c === '#94762a' ? '#6f581c' : '#233f2b'),
      ...[-0.5, 0.5].map((d) => box(0.07, 0.16, 0.16, x + d, 0.16, 0, DARK)),
    ]),
    box(0.5, 0.3, 0.42, 2.3, 0.22, 0.75, '#23262b', 0.1, 0.5),
    box(0.62, 0.34, 0.4, -2.2, 0.24, 0.6, '#a5814f', 0, 0.3),
  ],
  // ворота с сеткой, лицом на поле
  goal: () => [
    ...[-1.5, 1.5].map((x) => box(0.09, 2.05, 0.09, x, 1, 0, '#e4e4de')),
    box(3.09, 0.09, 0.09, 0, 2.02, 0, '#e4e4de'),
    ...[-1.5, 1.5].map((x) => rod([x, 2, 0], [x, 0, -0.95], 0.03, '#b9bbb6', 0.03, 5)),
    box(3, 0.05, 0.05, 0, 0.03, -0.95, '#b9bbb6'),
    ...[-1.2, -0.9, -0.6, -0.3, 0, 0.3, 0.6, 0.9, 1.2].map((x) =>
      box(0.012, 2.2, 0.012, x, 1, -0.47, '#c9cbc6', 0.445)
    ),
    ...[0.3, 0.6, 0.9, 1.2, 1.5, 1.8].map((y) => box(3, 0.012, 0.012, 0, y, -0.95 + y * 0.475, '#c9cbc6')),
  ],
  hoop: () => [
    rod([0, -0.3, -0.7], [0, 3.1, -0.7], 0.07, PIPE, 0.07, 7),
    rod([0, 3.05, -0.7], [0, 3.05, 0], 0.045, PIPE, 0.045, 6),
    box(1.7, 1.05, 0.05, 0, 3.4, 0.02, '#e6e3da'),
    ...[-0.29, 0.29].map((x) => box(0.05, 0.45, 0.02, x, 3.3, 0.055, '#b3312a')),
    ...[3.09, 3.51].map((y) => box(0.62, 0.05, 0.02, 0, y, 0.055, '#b3312a')),
    ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
      const p = (k) => [Math.cos(k * 0.785) * 0.23, 3.05, 0.32 + Math.sin(k * 0.785) * 0.23];
      return rod(p(i), p(i + 1), 0.014, '#c4501f', 0.014, 4);
    }),
  ],
  // борт хоккейной коробки, ширина 1 растягивается на секцию
  board: () => [
    box(1, 1.1, 0.05, 0, 0.6, 0, '#ffffff'),
    box(1, 0.07, 0.12, 0, 1.17, 0, '#a83a2c'),
    box(1, 0.16, 0.06, 0, 0.12, 0, '#c9a227'),
    box(0.035, 1.2, 0.12, -0.48, 0.55, -0.06, '#6a5238'),
  ],
  // турник, брусья и шведская стенка в один ряд
  gym: () => [
    ...[-3, -1.6, -0.2].map((x) => rod([x, -0.3, 0], [x, 2.4, 0], 0.05, '#ffffff', 0.05, 6)),
    rod([-3, 2.35, 0], [-1.6, 2.35, 0], 0.022, '#c4c9ca', 0.022, 6),
    rod([-1.6, 1.95, 0], [-0.2, 1.95, 0], 0.022, '#c4c9ca', 0.022, 6),
    ...[0.7, 1.35].flatMap((x) => [
      ...[-0.8, 0.8].map((z) => rod([x, -0.3, z], [x, 1.35, z], 0.045, '#ffffff', 0.045, 6)),
      rod([x, 1.35, -1.05], [x, 1.35, 1.05], 0.03, '#c4c9ca', 0.03, 6),
    ]),
    ...[2.2, 3.2].map((x) => rod([x, -0.3, 0], [x, 2.4, 0], 0.05, '#ffffff', 0.05, 6)),
    ...[0, 1, 2, 3, 4, 5, 6].map((i) =>
      rod([2.2, 0.35 + i * 0.32, 0], [3.2, 0.35 + i * 0.32, 0], 0.02, '#c9a227', 0.02, 5)
    ),
  ],
};

const blooms = (x, n) => [
  ...[-0.45, -0.15, 0.15, 0.45].flatMap((d, i) => [
    paint(
      new THREE.IcosahedronGeometry(0.19, 0).scale(1, 0.85, 0.8).rotateY(i * 1.7 + n).translate(x + d, 0.62, 1.2),
      i % 2 ? '#35602f' : '#44753a',
    ),
    ...[0, 1, 2].map((k) =>
      paint(
        new THREE.OctahedronGeometry(0.045, 0).translate(
          x + d + Math.cos(k * 2.1 + i) * 0.1,
          0.76 - (k % 2) * 0.05,
          1.23 + Math.sin(k * 2.1 + i) * 0.1,
        ),
        ['#c2374b', '#e0b13c', '#d7d3e6'][(i + n) % 3],
      )
    ),
  ]),
];
// зимой в ящиках еловый лапник и снег сверху
const pine = (x, n) => [
  ...Array.from({ length: 11 }, (_, i) => {
    const a = i * 2.4 + n, h = 0.2 + ((i * 7 + n * 3) % 5) * 0.035, u = x - 0.55 + i * 0.11;
    return paint(
      new THREE.ConeGeometry(0.075, h, 5).rotateX(Math.sin(a) * 0.5).rotateZ(Math.cos(a) * 0.5).translate(
        u,
        0.54 + h * 0.4,
        1.2 + Math.sin(a) * 0.05,
      ),
      i % 3 ? '#23402b' : '#c9d0d3',
    );
  }),
  box(1.24, 0.03, 0.25, x, 0.545, 1.2, '#cfd5d8'),
];
// летняя терраса кафе: настил, столики под зонтами, ящики с цветами. Зимой зонты сложены, столы убраны
const deck = (cold) => [
  box(4.6, 0.7, 2.7, 0, -0.23, 0, '#6b4a2f'),
  ...[-1.2, -0.9, -0.6, -0.3, 0, 0.3, 0.6, 0.9, 1.2].map((z) => box(4.6, 0.006, 0.03, 0, 0.123, z, '#3c2919')),
  ...[-1.15, 1.15].map((x) => rod([x, 0.1, 0], [x, 2.5, 0], 0.03, '#d9d4c6', 0.03, 7)),
  ...[-1.15, 1.15].map((x) => cyl(0.27, 0.27, 0.08, x, 0.16, 0, '#2c2f31', 10)),
  ...[-1.5, 0, 1.5].flatMap((x, n) => [
    box(1.3, 0.42, 0.3, x, 0.33, 1.2, '#4a3524'),
    ...(cold ? pine(x, n) : blooms(x, n)),
  ]),
];
KIT.terrace = () => [
  ...deck(),
  ...[-1.15, 1.15].flatMap((x, n) => [
    cyl(1.22, 0.06, 0.42, x, 2.42, 0, '#ffffff', 8),
    cyl(1.24, 1.22, 0.14, x, 2.14, 0, '#ffffff', 8),
    cyl(0.4, 0.4, 0.035, x, 0.84, 0, '#e2ddd0', 14),
    cyl(0.03, 0.05, 0.05, x + 0.18, 0.88, 0.1, '#f2f0ea', 8),
    cyl(0.03, 0.05, 0.05, x - 0.16, 0.88, -0.14, '#f2f0ea', 8),
    ...[0, 1, 2].flatMap((i) => {
      const a = i * 2.094 + n * 0.6, c = Math.cos(a), q = Math.sin(a), cx = x + c * 0.72, cz = q * 0.72 - 0.08;
      return [
        cyl(0.2, 0.2, 0.04, cx, 0.57, cz, '#8f3b2a', 9),
        box(0.36, 0.34, 0.03, cx + c * 0.2, 0.82, cz + q * 0.2, '#8f3b2a', 0, Math.PI / 2 - a),
        ...[0.8, 2.4, 3.9, 5.5].map((b) =>
          rod(
            [cx + Math.cos(b) * 0.2, 0.1, cz + Math.sin(b) * 0.2],
            [cx + Math.cos(b) * 0.15, 0.57, cz + Math.sin(b) * 0.15],
            0.013,
            DARK,
            0.013,
            4,
          )
        ),
      ];
    }),
  ]),
];
KIT.terracew = () => [
  ...deck(true),
  ...[-1.15, 1.15].map((x) => cyl(0.17, 0.05, 1.35, x, 1.86, 0, '#ffffff', 8)),
];
// меловая доска раскладушкой у входа
KIT.menu = () => [
  ...[-1, 1].flatMap((s) => [
    box(0.62, 1.02, 0.035, 0, 0.5, s * 0.17, '#7b5631', -s * 0.3),
    box(0.52, 0.86, 0.04, 0, 0.52, s * 0.172, '#1c211f', -s * 0.3),
    ...[0, 1, 2, 3, 4].map((i) =>
      box(
        [0.34, 0.4, 0.26, 0.38, 0.3][i],
        0.03,
        0.005,
        0,
        0.82 - i * 0.14,
        s * (0.195 - (0.32 - i * 0.14) * 0.3 + 0.002),
        i ? '#cfcdc2' : '#d9a441',
        -s * 0.3,
      )
    ),
  ]),
];
// полосатая маркиза над витриной
KIT.awning = () => [
  ...Array.from({ length: 13 }, (_, i) => {
    const x = -2.7 + (i + 0.5) * 0.298, c = i % 2 ? '#e9e4d6' : '#ffffff';
    return [box(0.298, 0.03, 1.16, x, 2.36, 0.62, c, 0.32), box(0.298, 0.2, 0.02, x, 2.08, 1.17, c)];
  }).flat(),
  ...[-2.66, 1.13].map((x) => rod([x, 2.02, 0.05], [x, 2.18, 1.14], 0.018, '#c4c9ca', 0.018, 5)),
];

const HUE = ['#4f8fc4', '#d2553c', '#4f9a57', '#e0a92e', '#8a62a8', '#e6e2d6'];
// столбы, в которые упираешься: место внутри вещи и толщина
const POSTS = {
  tyres: [[-1.3, 0, 0.42], [0, 0, 0.42], [1.3, 0, 0.42]],
  terrace: [[-1.15, 0, 0.42], [1.15, 0, 0.42]],
  menu: [[0, 0, 0.3]],
  swing: [[-1.75, 0, 0.12], [1.75, 0, 0.12]],
  tower: [[0, 0, 0.75]],
  sandbox: [[0, 0, 0.08]],
  round: [[0, 0, 0.9]],
  seesaw: [[0, 0, 0.2]],
  spring: [[0, 0, 0.35]],
  arch: [[-1.3, 0, 0.3], [1.3, 0, 0.3]],
  seat: [[-0.5, 0, 0.3], [0.5, 0, 0.3]],
  table: [[-0.4, 0, 0.5], [0.4, 0, 0.5]],
  dry: [[-2.6, 0, 0.06], [2.6, 0, 0.06]],
  beat: [[-1.2, 0, 0.07], [0, 0, 0.12], [1.2, 0, 0.07]],
  bins: [],
  goal: [[-1.5, 0, 0.07], [1.5, 0, 0.07]],
  hoop: [[0, -0.7, 0.09]],
  gym: [[-3, 0, 0.07], [-1.6, 0, 0.07], [-0.2, 0, 0.07], [2.2, 0, 0.07], [3.2, 0, 0.07]],
};
// полуразмеры места под вещь: вдоль, поперёк
const SIZE = {
  bed: [2, 0.75],
  bed2: [2, 0.75],
  tyres: [1.8, 0.5],
  terrace: [2.4, 1.45],
  swing: [2.2, 1.6],
  tower: [1.2, 3],
  sandbox: [1.5, 1.5],
  round: [1.4, 1.4],
  seesaw: [1.8, 0.7],
  spring: [0.8, 0.6],
  arch: [1.7, 0.9],
  seat: [1, 0.6],
  table: [1.1, 1.2],
  dry: [3, 1.1],
  beat: [1.5, 0.7],
  bins: [2.9, 1.5],
  gym: [3.4, 1.3],
};
const PLAY = ['tower', 'swing', 'sandbox', 'round', 'seesaw', 'arch', 'spring', 'seat', 'seat', 'swing', 'spring'];

// add(вид, x, z, nx, nz, ширина, цвет), pin(x, z, r), wall(ax, az, bx, bz, высота), free(x, z) место пустое,
// lie(x, z) высота земли, mark(x, z) занять клетку, road(x, z) рядом проезд
export function placeKits({ yards, pitches, houses, cafes, shops, inn, add, pin, wall, free, lie, mark, road, fests }) {
  const count = {};
  const dice = (x, z, k = 0) => {
    let h =
      (Math.imul(Math.round(x * 4), 73856093) ^ Math.imul(Math.round(z * 4), 19349663) ^ Math.imul(k + 7, 83492791)) |
      0;
    return () => {
      h = (h + 0x6d2b79f5) | 0;
      let t = Math.imul(h ^ (h >>> 15), 1 | h);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  const spot = (x, z, nx, nz, u, v) => [x + nz * u + nx * v, z - nx * u + nz * v];
  const put = (kind, x, z, nx, nz, w, color) => {
    add(kind, x, z, nx, nz, w, color);
    for (const [u, v, r] of POSTS[kind] || []) pin(...spot(x, z, nx, nz, u, v), r);
    count[kind] = (count[kind] || 0) + 1;
  };
  const flat = (x, z, nx, nz, hu, hv, k = 0.22) => {
    const L = [[-hu, -hv], [hu, -hv], [hu, hv], [-hu, hv], [0, 0]].map(([u, v]) => lie(...spot(x, z, nx, nz, u, v)));
    return Math.max(...L) - Math.min(...L) < k;
  };
  const middle = (p) => p.reduce((s, q) => [s[0] + q[0] / p.length, s[1] + q[1] / p.length], [0, 0]);
  const longest = (p) => {
    let e = null;
    p.forEach((a, i) => {
      const b = p[(i + 1) % p.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (!e || l > e.l) e = { l, ux: (b[0] - a[0]) / l, uz: (b[1] - a[1]) / l };
    });
    return e;
  };
  // протяжённость многоугольника вдоль своей длинной стороны
  const frame = (p) => {
    const c = middle(p),
      { ux, uz } = longest(p),
      U = p.map((q) => (q[0] - c[0]) * ux + (q[1] - c[1]) * uz),
      V = p.map((q) => -(q[0] - c[0]) * uz + (q[1] - c[1]) * ux),
      u0 = Math.min(...U),
      u1 = Math.max(...U),
      v0 = Math.min(...V),
      v1 = Math.max(...V);
    return { ux, uz, u0, u1, v0, v1, at: (u, v) => [c[0] + ux * u - uz * v, c[1] + uz * u + ux * v] };
  };

  // детские площадки с карты: снаряды по сетке, крупные первыми
  for (const p of yards) {
    const f = frame(p), c = f.at((f.u0 + f.u1) / 2, (f.v0 + f.v1) / 2);
    if (inn(c[0], c[1], 6) || f.u1 - f.u0 < 4) continue;
    const r = dice(c[0], c[1]),
      taken = [],
      list = PLAY.slice(0, Math.max(2, Math.round(((f.u1 - f.u0) * (f.v1 - f.v0)) / 26)));
    if (r() < 0.4) list.reverse();
    for (const kind of list.sort((a, b) => SIZE[b][0] * SIZE[b][1] - SIZE[a][0] * SIZE[a][1])) {
      const R = Math.hypot(...SIZE[kind]) * 0.86;
      for (let t = 0; t < 26; t++) {
        const [x, z] = f.at(f.u0 + r() * (f.u1 - f.u0), f.v0 + r() * (f.v1 - f.v0)), turn = Math.floor(r() * 4);
        const n = [[f.ux, f.uz], [-f.uz, f.ux], [-f.ux, -f.uz], [f.uz, -f.ux]][turn], [hu, hv] = SIZE[kind];
        if (
          ![[-1, -1], [1, -1], [1, 1], [-1, 1]].every(([a, b]) =>
            inside(...spot(x, z, n[0], n[1], a * hu * 0.9, b * hv * 0.9), p)
          )
        ) {
          continue;
        }
        if (taken.some((q) => Math.hypot(q[0] - x, q[1] - z) < q[2] + R)) continue;
        if (!flat(x, z, n[0], n[1], hu, hv, 0.45)) continue;
        taken.push([x, z, R]);
        put(kind, x, z, n[0], n[1], 1, HUE[Math.floor(r() * 5)]);
        break;
      }
    }
  }
  // спортплощадки: маленькие с кольцами или турниками, средние коробкой, большие с воротами
  for (const p of pitches) {
    const f = frame(p), L = f.u1 - f.u0, W = f.v1 - f.v0, c = f.at((f.u0 + f.u1) / 2, (f.v0 + f.v1) / 2);
    if (inn(c[0], c[1], 14) || L < 7 || W < 4) continue;
    const r = dice(c[0], c[1], 3),
      full = Math.abs(p.reduce((s, q, i) => {
        const e = p[(i + 1) % p.length];
        return s + q[0] * e[1] - e[0] * q[1];
      }, 0)) / 2 / (L * W);
    const ends = (kind, gap) => {
      for (const s of [-1, 1]) {
        const [x, z] = f.at(s < 0 ? f.u0 + gap : f.u1 - gap, (f.v0 + f.v1) / 2);
        put(kind, x, z, -f.ux * s, -f.uz * s, 1, '#ffffff');
      }
    };
    if (L < 13 || W < 8) {
      if (flat(c[0], c[1], -f.uz, f.ux, 3.4, 1.3, 0.35)) {
        put('gym', c[0], c[1], -f.uz, f.ux, 1, HUE[Math.floor(r() * 5)]);
      }
      continue;
    }
    const rink = full > 0.86 && L < 64 && W < 34 && L > 20 && r() < 0.6;
    if (L < 32 && !rink && r() < 0.6) ends('hoop', 1.5);
    else ends('goal', rink ? 2.6 : 1.6);
    if (!rink) continue;
    const hue = HUE[[0, 2, 5, 5][Math.floor(r() * 4)]];
    const P = [[f.u0, f.v0], [f.u1, f.v0], [f.u1, f.v1], [f.u0, f.v1]].map(([u, v]) => f.at(u, v));
    P.forEach((a, i) => {
      const b = P[(i + 1) % 4], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(l / 3), w = l / n;
      const ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l, door = i % 2 ? -1 : Math.floor(n * (0.3 + r() * 0.4));
      const at = (s) => [a[0] + ux * s, a[1] + uz * s];
      for (let k = 0; k < n; k++) {
        if (k === door) continue; // калитка
        const [x, z] = at((k + 0.5) * w);
        // лицом внутрь: ось x секции идёт вдоль борта
        add('board', x, z, -uz, ux, w, hue);
        count.board = (count.board || 0) + 1;
      }
      if (door < 0) wall(...a, ...b, 1.2);
      else {
        wall(...a, ...at(door * w), 1.2);
        wall(...at((door + 1) * w), ...b, 1.2);
      }
    });
  }
  // кафе: терраса у витрины, доска с меню у двери, маркиза. Дверь справа, её не загораживаем
  const TENT = ['#a8322b', '#2f6b4a', '#c98a1f', '#2d5f86', '#7a3550'];
  for (const { x, z, nx, nz, y } of cafes) {
    const hue = TENT[Math.floor(dice(x, z, 9)() * TENT.length)];
    if (!y) add('awning', x, z, nx, nz, 1, hue);
    const [mx, mz] = spot(x, z, nx, nz, 3.1, 1.3);
    if (!road(mx, mz)) put('menu', mx, mz, nz * 0.8 + nx * 0.6, -nx * 0.8 + nz * 0.6, 1, '#ffffff');
    for (const [u, v] of [[-5.3, 1.9], [-3.4, 2.7], [-1.7, 3]]) {
      const [cx, cz] = spot(x, z, nx, nz, u, v);
      const ok = [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]].every(([a, b]) =>
        !road(...spot(cx, cz, nx, nz, a * 2.5, b * 1.6))
      );
      // чужую дверь и витрину не загораживаем
      if (shops.some((o) => o.x !== x && Math.hypot(o.x + o.nx * 2 - cx, o.z + o.nz * 2 - cz) < 5)) continue;
      if (!ok || !flat(cx, cz, nx, nz, ...SIZE.terrace, 0.75)) continue;
      put('terrace', cx, cz, nx, nz, 1, hue);
      for (let a = -3; a <= 3; a++) for (let b = -2; b <= 2; b++) mark(...spot(cx, cz, nx, nz, a, b));
      break;
    }
  }
  // у домов: контейнеры у проезда, сушилка, ковёр и стол во дворе
  const set = scatter(90); // дальше 90 м вещи друг другу не мешают
  const clear = (x, z, nx, nz, [hu, hv]) => {
    for (let u = -hu; u <= hu + 0.01; u += hu / 2) {
      for (let v = -hv; v <= hv + 0.01; v += hv / 2) if (!free(...spot(x, z, nx, nz, u, v))) return false;
    }
    return flat(x, z, nx, nz, hu, hv);
  };
  const claim = (kind, x, z, nx, nz, color, near) => {
    if (
      inn(x, z, 12) ||
      set.around(x, z).some((q) => Math.hypot(q[1] - x, q[2] - z) < (q[0] === kind ? near : 7))
    ) return false;
    if (!clear(x, z, nx, nz, SIZE[kind])) return false;
    set.add(x, z, [kind, x, z]);
    put(kind, x, z, nx, nz, 1, color);
    for (let u = -SIZE[kind][0]; u <= SIZE[kind][0]; u++) {
      for (let v = -SIZE[kind][1]; v <= SIZE[kind][1]; v++) mark(...spot(x, z, nx, nz, u, v));
    }
    if (kind === 'bins') {
      const q = (u, v) => spot(x, z, nx, nz, u, v);
      wall(...q(-2.6, -1.1), ...q(2.6, -1.1), 1.7);
      wall(...q(-2.6, -1.1), ...q(-2.6, 1.05), 1.7);
      wall(...q(2.6, -1.1), ...q(2.6, 1.05), 1.7);
      wall(...q(-2.6, 0.1), ...q(2.6, 0.1), 1.4);
    }
    return true;
  };
  for (const { doors } of houses) {
    const r = dice(doors[0][0], doors[0][1], 5);
    for (
      const [kind, odds, near, far] of [['bins', 0.8, 85, 64], ['dry', 0.75, 60, 34], ['table', 0.55, 70, 32], [
        'beat',
        0.5,
        90,
        34,
      ]]
    ) {
      if (r() > odds) continue;
      const hue = kind === 'bins' ? ['#7f8a8c', '#5f7f63', '#8a6b4c'][Math.floor(r() * 3)] : HUE[Math.floor(r() * 6)];
      for (let t = 0; t < (kind === 'bins' ? 160 : 24); t++) {
        const [x0, z0, nx, nz] = doors[Math.floor(r() * doors.length)],
          d = 9 + r() * (far - 9),
          s = (r() - 0.5) * (kind === 'bins' ? 70 : 30);
        const x = x0 + nx * d + nz * s, z = z0 + nz * d - nx * s;
        if (kind !== 'bins') {
          if (claim(kind, x, z, nx, nz, hue, near)) break;
          continue;
        }
        // бак стоит лицом к проезду и вплотную к нему
        const face = [[nx, nz], [-nx, -nz], [nz, -nx], [-nz, nx]].find(([a, b]) =>
          !road(x + a * 2, z + b * 2) && road(x + a * 4.4, z + b * 4.4)
        );
        if (face && claim(kind, x, z, face[0], face[1], hue, near)) break;
      }
    }
  }
  // место под новогоднюю ёлку у магазинов: одна на квартал. Пустое и ровное, деревья его потом обходят
  for (const o of shops) {
    if (inn(o.x, o.z, 40) || fests.some((q) => Math.hypot(q[0] - o.x, q[1] - o.z) < 260)) continue;
    for (const [u, v] of [[-5.5, 6], [6.5, 6], [0, 8.5], [-9, 7], [10, 7], [-4, 11], [5, 11]]) {
      const [x, z] = spot(o.x, o.z, o.nx, o.nz, u, v);
      let ok = free(x, z) && flat(x, z, o.nx, o.nz, 1.4, 1.4, 0.5);
      for (let a = 0; a < 8 && ok; a++) ok = free(x + Math.cos(a * 0.785) * 1.9, z + Math.sin(a * 0.785) * 1.9);
      if (!ok) continue;
      fests.push([x, z]);
      for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) mark(x + a, z + b);
      break;
    }
  }
  // под окнами между подъездами: палисадники и шины. Берём соседние двери одной стены, так под цветами точно стена
  for (const { doors } of houses) {
    const r = dice(doors[0][0], doors[0][1], 11), care = r();
    if (care < 0.3) continue; // тут ни у кого руки не дошли
    for (const [x, z, nx, nz] of doors) {
      let gap = 1e9;
      for (const o of doors) {
        const u = (o[0] - x) * nz - (o[1] - z) * nx, v = (o[0] - x) * nx + (o[1] - z) * nz;
        if (u > 1 && Math.abs(v) < 0.4 && o[2] * nx + o[3] * nz > 0.99) gap = Math.min(gap, u);
      }
      if (gap > 40) continue;
      for (let u = 5.4; u < gap - 5; u += 4.3) {
        if (r() > care * 0.85) continue;
        const kind = ['bed', 'bed', 'bed2', 'bed2', 'tyres'][Math.floor(r() * 5)],
          [bx, bz] = spot(x, z, nx, nz, u, 2.05),
          [hu, hv] = SIZE[kind];
        if (inn(bx, bz, 6)) continue;
        if (shops.some((o) => Math.hypot(o.x - bx, o.z - bz) < 6)) continue;
        let ok = flat(bx, bz, nx, nz, hu, hv, 0.13);
        for (let a = -1; a <= 1 && ok; a += 0.5) {
          for (const b of [-1, 0, 1, 1.8]) if (road(...spot(bx, bz, nx, nz, a * hu, b * hv))) ok = false;
        }
        if (!ok) continue;
        put(
          kind,
          bx,
          bz,
          nx,
          nz,
          1,
          ['#d9728f', '#e8e4da', '#b04a86', '#e08a2e', '#8f6fc0', '#d8453c'][Math.floor(r() * 6)],
        );
        for (let a = -hu; a <= hu; a++) for (const b of [-hv, 0, hv]) mark(...spot(bx, bz, nx, nz, a, b));
        if (kind !== 'tyres') wall(...spot(bx, bz, nx, nz, -2, 0.74), ...spot(bx, bz, nx, nz, 2, 0.74), 0.5);
      }
    }
  }
  return count;
}
