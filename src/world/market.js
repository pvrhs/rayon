import * as THREE from 'three';
import { box, canvas, merge, paint, rng, rod, tex } from '../core/utils.js';
import { rigid } from './terrain.js';

// Рыночек у магазина: ряд палаток с овощами, цветами, одеждой и рассадой вдоль тротуара.
// Каждая палатка: каркас, тент, прилавок с настоящими ящиками, ценники от руки.
const ROW = { x: -34, z: 241, ux: 0.854, uz: 0.52, off: 13.4 };
const STALLS = [
  [-18.5, 'fruit', '#e6e2d6', '#3f7a45'],
  [-13.9, 'veg', '#d8d4c6', '#a03a2c'],
  [-9.3, 'socks', '#d9d6cc', '#2f5a8c'],
  [-4.7, 'flowers', '#e2ded0', '#7c3a78'],
  [7.5, 'melon', '#e6e2d6', '#c98a24'],
];
const TRAYS = {
  fruit: [['#b3261e', 0.045, 'яблоки 3.50'], ['#e08a1c', 0.045, 'апельсины 5'], ['#d9c02c', 0.05, 'лимоны 6'], [
    '#8fae2f',
    0.05,
    'груша 4.80',
  ], ['#5b1f3a', 0.03, 'слива 4']],
  veg: [['#a8733f', 0.05, 'бульба 1.20'], ['#c5521c', 0.04, 'морковь 1.60'], ['#c2281e', 0.045, 'помидор 5.90'], [
    '#3f6d2c',
    0.04,
    'огурцы 4.50',
  ], ['#d8d2c0', 0.05, 'лук 1.50']],
  melon: [['#2f5a2a', 0.15, 'арбуз 1.90'], ['#d8a83a', 0.12, 'дыня 4'], ['#b3261e', 0.028, 'клубника 9'], [
    '#26304f',
    0.022,
    'черника 14',
  ]],
};

function tag(text, seed) {
  const [c, g] = canvas(256, 128), r = rng(seed);
  g.fillStyle = r.pick(['#efe9c8', '#f0ede2', '#e9d98a']);
  g.fillRect(0, 0, 256, 128);
  g.fillStyle = '#1e2a5a';
  g.textAlign = 'center';
  const [name, price] = text.split(' ');
  g.font = '700 40px "Marker Felt", "Comic Sans MS", cursive';
  g.fillText(name, 128, 48);
  g.fillStyle = '#a3201c';
  g.font = '800 56px "Marker Felt", "Comic Sans MS", cursive';
  g.fillText(price + ' р', 128, 106);
  return tex(c, { repeat: false });
}

function tent(a, b) { // полосатый тент со свесом
  const [c, g] = canvas(256, 64);
  for (let x = 0; x < 8; x++) {
    g.fillStyle = x % 2 ? a : b;
    g.fillRect(x * 32, 0, 32, 64);
  }
  g.fillStyle = 'rgba(40,36,28,.14)';
  for (let x = 0; x < 256; x += 7) g.fillRect(x, (x * 13) % 50, 5, 14);
  return tex(c);
}

export function buildMarket(scene, world, G, lite) {
  const group = new THREE.Group(), solid = [], out = { spots: [] }, r = rng(4242), signs = [];
  const yaw = Math.atan2(-ROW.uz, ROW.ux); // ось x палатки вдоль тротуара
  const ball = new THREE.IcosahedronGeometry(1, lite ? 0 : 1), fruits = [];
  for (const [s, kind, light, dark] of STALLS) {
    const x = ROW.x + ROW.ux * s + ROW.uz * ROW.off, z = ROW.z + ROW.uz * s - ROW.ux * ROW.off, y = G.height(x, z);
    const M = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z);
    const add = (g) => solid.push(g.applyMatrix4(M));
    const post = '#9a9d9e', wood = '#7a5c3c';
    for (const [px, pz, h] of [[-1.9, 1.1, 2.15], [1.9, 1.1, 2.15], [-1.9, -1.1, 2.6], [1.9, -1.1, 2.6]]) {
      add(rod([px, 0, pz], [px, h, pz], 0.022, post));
    }
    add(rod([-1.9, 2.15, 1.1], [1.9, 2.15, 1.1], 0.018, post));
    add(rod([-1.9, 2.6, -1.1], [1.9, 2.6, -1.1], 0.018, post));
    // тент: скат, свес спереди, задняя стенка
    const cloth = new THREE.MeshStandardMaterial({ map: tent(light, dark), roughness: 0.9, side: THREE.DoubleSide });
    const roof = new THREE.PlaneGeometry(4.2, 2.6, 12, 4), P = roof.attributes.position;
    for (let i = 0; i < P.count; i++) {
      P.setZ(i, -Math.cos((P.getX(i) / 4.2) * Math.PI * 2) * 0.03 - (1 - (P.getY(i) / 1.3) ** 2) * 0.06);
    }
    roof.rotateX(-Math.PI / 2 + 0.2).translate(0, 2.41, 0.05);
    roof.computeVertexNormals();
    const fall = new THREE.PlaneGeometry(4.2, 0.3, 24, 1), Q = fall.attributes.position;
    for (let i = 0; i < Q.count; i++) if (Q.getY(i) < 0) Q.setY(i, -0.15 + Math.abs(Math.sin(Q.getX(i) * 6)) * 0.07);
    fall.translate(0, 1.99, 1.33);
    const e = new THREE.Mesh(merge([roof, fall]), cloth),
      wall = new THREE.Mesh(
        new THREE.PlaneGeometry(3.8, 1.9).translate(0, 1.55, -1.1),
        new THREE.MeshStandardMaterial({ color: light, roughness: 0.95, side: THREE.DoubleSide }),
      );
    for (const m of [e, wall]) {
      m.applyMatrix4(M);
      m.castShadow = !lite;
      m.receiveShadow = true;
      group.add(m);
    }
    // прилавок
    add(box(3.6, 0.05, 1.0, 0, 0.78, 0.55, wood, 0.16));
    add(box(3.5, 0.55, 0.04, 0, 0.42, 0.98, '#5d564a'));
    for (const px of [-1.7, 0, 1.7]) add(box(0.06, 0.76, 0.8, px, 0.38, 0.55, '#4f3d2a'));
    const label = (text, px, py, pz) => {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(0.26, 0.13).rotateX(-0.35).translate(px, py, pz),
        new THREE.MeshBasicMaterial({ map: tag(text, Math.round(px * 90 + s * 7)), color: '#c4c1b6' }),
      );
      m.applyMatrix4(M);
      signs.push(m);
    };
    if (TRAYS[kind]) {
      const T = TRAYS[kind], w = 3.5 / T.length;
      T.forEach(([color, size, text], i) => {
        const cx = -1.75 + w * (i + 0.5);
        for (
          const [sx, sz, bw, bd] of [[0, 0.45, w - 0.06, 0.02], [0, -0.45, w - 0.06, 0.02], [
            w / 2 - 0.04,
            0,
            0.02,
            0.9,
          ], [-w / 2 + 0.04, 0, 0.02, 0.9]]
        ) {
          add(box(bw, 0.13, bd, cx + sx, 0.87 - sz * 0.16, 0.55 + sz, '#b08a55'));
        }
        const step = size * 1.75;
        for (let a = -w / 2 + 0.07 + size; a < w / 2 - 0.05 - size * 0.5; a += step) {
          for (let b = -0.4 + size * 0.6; b < 0.42 - size * 0.4; b += step) {
            const hill = 0.05 * (1 - (b / 0.45) ** 2);
            fruits.push([
              M,
              cx + a + r.range(-0.2, 0.2) * size,
              0.84 + size * 0.8 - b * 0.16 + hill,
              0.55 + b,
              size * r.range(0.88, 1.1),
              color,
            ]);
          }
        }
        label(text, cx, 0.98, 1.03);
      });
      for (let i = 0; i < 4; i++) {
        add(box(0.52, 0.28, 0.36, -1.45 + i * 0.93, 0.14, 1.32, i % 2 ? '#b08a55' : '#8f6d42'));
      }
    } else if (kind === 'flowers') {
      for (let i = 0; i < 9; i++) {
        const cx = -1.55 + (i % 5) * 0.78, cz = i > 4 ? 1.35 : 0.5, cy = i > 4 ? 0 : 0.8;
        add(
          paint(
            new THREE.CylinderGeometry(0.15, 0.11, 0.3, 12).translate(cx, cy + 0.15, cz),
            r.pick(['#5a6d78', '#7a7d80', '#3c4a3a']),
          ),
        );
        const col = r.pick(['#b3202c', '#e6dfd2', '#d98aa8', '#e0a52a', '#7a4a9c']);
        for (let k = 0; k < 13; k++) {
          const a = k * 2.4, q = Math.sqrt(k) * 0.045, h = cy + 0.62 + r.range(-0.05, 0.08);
          add(rod([cx, cy + 0.2, cz], [cx + Math.cos(a) * q, h, cz + Math.sin(a) * q], 0.006, '#3f6a34', 0.005, 4));
          fruits.push([M, cx + Math.cos(a) * q, h + 0.02, cz + Math.sin(a) * q, 0.036, col]);
        }
      }
      label('розы 6', -0.9, 1.0, 1.0);
      label('букет 25', 0.9, 1.0, 1.0);
    } else { // носки, майки, тапки
      for (let i = 0; i < 22; i++) {
        const cx = -1.6 + (i % 11) * 0.32, cz = 0.32 + Math.floor(i / 11) * 0.42;
        add(
          box(
            0.26,
            r.range(0.05, 0.11),
            0.34,
            cx,
            0.87 - (cz - 0.55) * 0.16,
            cz,
            r.pick(['#23262b', '#e2dfd6', '#6b2a26', '#2f4a6c', '#5a6048', '#8a7a5c']),
            0.16,
          ),
        );
      }
      for (let i = 0; i < 9; i++) {
        const cx = -1.6 + i * 0.4;
        add(
          box(
            0.34,
            0.62,
            0.035,
            cx,
            1.86,
            -0.98,
            r.pick(['#1b1c1f', '#39434f', '#7a2a26', '#c9c4b4', '#44503a', '#24406b']),
          ),
        );
        add(box(0.46, 0.17, 0.034, cx, 2.09, -0.98, '#1f2226'));
      }
      label('носки 2.50', -1, 1.0, 1.03);
      label('майки 15', 0.9, 1.0, 1.03);
    }
    world.obb(x + Math.sin(yaw) * 0.55, z + Math.cos(yaw) * 0.55, 1.85, 0.5, yaw, 1);
    world.obb(x - Math.sin(yaw) * 1.1, z - Math.cos(yaw) * 1.1, 1.9, 0.05, yaw, 2.4);
    G.thaw(x, z, 3, 0.5);
    out.spots.push({ x: x - Math.sin(yaw) * 0.45, z: z - Math.cos(yaw) * 0.45, a: yaw, kind });
  }
  const m = new THREE.Mesh(merge(solid), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }));
  m.castShadow = m.receiveShadow = true;
  group.add(m, ...signs);
  const heap = new THREE.InstancedMesh(ball, new THREE.MeshStandardMaterial({ roughness: 0.5 }), fruits.length),
    t = new THREE.Matrix4(),
    c = new THREE.Color();
  fruits.forEach(([M, x, y, z, size, color], i) => {
    heap.setMatrixAt(i, t.makeScale(size, size, size).setPosition(x, y, z).premultiply(M));
    heap.setColorAt(i, c.set(color).multiplyScalar(r.range(0.78, 1.12)));
  });
  heap.computeBoundingSphere();
  group.add(heap);
  scene.add(group);
  return out;
}
