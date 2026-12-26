import * as THREE from 'three';
import { box, canvas, merge, paint, rng, tex } from '../core/utils.js';

// Гостиница у леса: белая гора в девять этажей, черепичные скаты по торцам, красные балконы.
// Своя система координат: u вдоль дома, y вверх, v поперёк.
const END_A = [568, 615.7], END_B = [588.4, 665.7];
const HALF = 27, WIDE = 9, FLOORS = 9, FLOOR = 3, BASE = 3.9, BAY = 3.3, TOP = 11;
const WHITE = '#dcdcd8', RAIL = '#5e1a20', DARK = '#23282d';
const EAVES = BASE + FLOORS * FLOOR;
// полуширина дома на высоте y: дом сужается кверху
const reach = (y) => HALF - ((HALF - TOP) * (y - BASE)) / (EAVES - BASE);

const flat = (points, uv) => {
  const g = new THREE.BufferGeometry(), p = [], t = [];
  for (const i of points.length === 4 ? [0, 1, 2, 0, 2, 3] : [0, 1, 2]) {
    p.push(...points[i]);
    t.push(...uv[i]);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(t, 2));
  g.computeVertexNormals();
  return g;
};

function tileTexture() {
  const [c, g] = canvas(256), r = rng(41);
  g.fillStyle = '#7c2f1e';
  g.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 16) {
    for (let x = -16; x < 256; x += 32) {
      const k = r.range(0.82, 1.15);
      g.fillStyle = `rgb(${138 * k},${54 * k},${34 * k})`;
      g.fillRect(x + ((y / 16) % 2) * 16, y, 31, 14);
    }
    g.fillStyle = 'rgba(20,6,4,.5)';
    g.fillRect(0, y + 13, 256, 3);
  }
  return tex(c);
}

function signTexture() {
  const [c, g] = canvas(512, 80);
  g.fillStyle = '#dfe0de';
  g.fillRect(0, 0, 512, 80);
  g.fillStyle = '#a8803a';
  g.font = '800 54px "Helvetica Neue", Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('ГОСТИНИЦА', 256, 42);
  return tex(c, { repeat: false });
}

export function buildHotel(scene) {
  const group = new THREE.Group(), walls = [], glass = [], tiles = [], r = rng(1988);
  const a = Math.atan2(END_B[0] - END_A[0], END_B[1] - END_A[1]);
  group.position.set((END_A[0] + END_B[0]) / 2, 0, (END_A[1] + END_B[1]) / 2);
  group.rotation.y = a - Math.PI / 2; // ось u дома смотрит вдоль длинной стороны

  // цоколь и сплошная белая стена с обеих сторон
  walls.push(box(HALF * 2, BASE + 0.1, WIDE * 2, 0, BASE / 2, 0, '#8d8c88'));
  for (const s of [-1, 1]) {
    const v = s * (WIDE - 1.3),
      side = [[-HALF, BASE, v], [HALF, BASE, v], [TOP, EAVES, v], [-TOP, EAVES, v]];
    walls.push(paint(flat(s > 0 ? side : side.reverse(), side.map(() => [0, 0])), WHITE));
    // глухая полоса посередине с тёмным швом
    walls.push(box(4.4, EAVES - BASE, 1.7, 0, (EAVES + BASE) / 2, s * (WIDE - 0.75), WHITE));
    walls.push(box(0.7, EAVES - BASE, 0.1, -1.4, (EAVES + BASE) / 2, s * (WIDE + 0.12), '#5d646b'));
    for (const e of [-1, 1]) {
      for (let k = 0; k < 8; k++) {
        const u = 2.2 + k * BAY;
        for (let f = 0; f < FLOORS; f++) {
          const y = BASE + f * FLOOR;
          if (u + BAY > reach(y + FLOOR) + 0.6) continue;
          const m = e * (u + BAY / 2);
          glass.push(box(1.5, 1.6, 0.08, m + 0.35, y + 1.75, s * (WIDE - 1.24), r() < 0.25 ? '#8f8a78' : DARK));
          walls.push(box(0.09, 1.6, 0.1, m + 0.4, y + 1.75, s * (WIDE - 1.2), '#e8e8e4'));
          walls.push(box(BAY - 0.3, 0.16, 1.4, m, y + 0.05, s * (WIDE - 0.6), WHITE));
          walls.push(box(BAY - 0.3, 0.95, 0.08, m, y + 0.62, s * (WIDE + 0.06), RAIL));
        }
        // ребро между балконами до самого ската и косой красный козырёк над ним
        const h = Math.min(EAVES, BASE + ((HALF - u) / (HALF - TOP)) * (EAVES - BASE)) - BASE;
        if (h > 1.5) {
          walls.push(box(0.3, h, 1.5, e * u, BASE + h / 2, s * (WIDE - 0.62), WHITE));
          if (h < EAVES - BASE - 1) {
            walls.push(box(1.5, 0.14, 1.5, e * (u + 0.3), BASE + h + 0.1, s * (WIDE - 0.6), RAIL, 0, 0, -e * 0.75));
          }
        }
      }
      // белая косая щека по краю ската
      const L = Math.hypot(HALF - TOP, EAVES - BASE), t = Math.atan2(EAVES - BASE, HALF - TOP);
      walls.push(
        box(L + 0.6, 0.75, 1.7, e * (HALF + TOP) / 2, (EAVES + BASE) / 2, s * (WIDE - 0.7), WHITE, 0, 0, -e * t),
      );
    }
  }

  // черепичные торцы с окошками
  for (const e of [-1, 1]) {
    const B = [e * (HALF + 0.55), BASE - 0.4], T = [e * (TOP + 0.45), EAVES], n = 30 / 4, w = (WIDE * 2) / 4;
    const p = [[...B, e * WIDE], [...B, -e * WIDE], [...T, -e * WIDE], [...T, e * WIDE]];
    tiles.push(flat(p, [[0, 0], [w, 0], [w, n], [0, n]]));
    const t = Math.atan2(T[1] - B[1], Math.abs(B[0] - T[0]));
    for (let f = 1; f < FLOORS - 1; f++) {
      const y = BASE + f * FLOOR + 1.2, u = e * (reach(y) + 0.6);
      walls.push(box(1.9, 0.25, 2.5, u, y, 0, WHITE, 0, 0, -e * t));
      glass.push(box(1.4, 0.3, 1.9, u, y, 0, DARK, 0, 0, -e * t));
    }
  }

  // верхняя шапка: черепица сходится к узкому коньку, сбоку белая будка с железным знаком
  const y0 = EAVES + 0.5, y1 = EAVES + 9, U = TOP + 1.4, V = WIDE + 0.7, u1 = 3.2, v1 = 2.6;
  walls.push(box(TOP * 2 - 0.6, 0.9, WIDE * 2 - 1.6, 0, EAVES + 0.2, 0, '#bdbdb8'));
  const ring = (u, v, y) => [[-u, y, v], [u, y, v], [u, y, -v], [-u, y, -v]],
    low = ring(U, V, y0),
    high = ring(u1, v1, y1);
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4, l = (i % 2 ? V : U) / 2, q = (i % 2 ? v1 : u1) / 2;
    tiles.push(flat([low[i], low[j], high[j], high[i]], [[-l, 0], [l, 0], [q, 2.8], [-q, 2.8]]));
  }
  walls.push(box(u1 * 2 + 0.6, 0.35, v1 * 2 + 0.6, 0, y1 + 0.1, 0, '#3a3634'));
  walls.push(box(6, 7.2, 7, -7.2, y0 + 3.6, 0, WHITE));
  for (let i = 0; i < 8; i++) {
    const q = (i / 8) * Math.PI * 2;
    walls.push(box(1.5, 1.9, 1.6, -7.2 + Math.cos(q) * 1.9, y0 + 9 + Math.sin(q) * 1.9, 0, '#2f332f', 0, 0, q));
  }
  walls.push(box(1.7, 1.7, 1.9, -7.2, y0 + 9, 0, '#4a4f49'));
  for (const u of [-5, -9]) walls.push(box(0.09, 7, 0.09, u, y0 + 11, 1.5, '#8a8d90'));

  // вход: крыльцо, козырёк с вывеской, стёкла
  const door = WIDE + 3.4;
  walls.push(box(13, 1.1, 5, 0, 4.2, door - 1.4, WHITE), box(12, 0.9, 6.6, 0, 0.45, door - 0.6, '#7f7e7a'));
  for (let i = 0; i < 5; i++) walls.push(box(9, 0.18, 0.4, 0, 0.8 - i * 0.18, door + 2.8 + i * 0.36, '#6b6a67'));
  for (const u of [-5.6, 5.6]) walls.push(box(0.6, 3.2, 0.6, u, 2.2, door + 0.6, '#c9c9c5'));
  glass.push(box(9.5, 2.7, 0.12, 0, 2.3, WIDE + 1, '#2c3a44'));

  const wallM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }),
    glassM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.12, metalness: 0.25 }),
    tileM = new THREE.MeshStandardMaterial({ map: tileTexture(), roughness: 0.72, side: THREE.DoubleSide }),
    sign = new THREE.Mesh(
      new THREE.PlaneGeometry(6.4, 1),
      new THREE.MeshStandardMaterial({ map: signTexture(), roughness: 0.6 }),
    );
  sign.position.set(0, 4.2, door + 1.12);
  group.add(
    new THREE.Mesh(merge(walls), wallM),
    new THREE.Mesh(merge(glass), glassM),
    new THREE.Mesh(merge(tiles), tileM),
    sign,
  );
  group.traverse((o) => {
    o.updateMatrix();
    o.matrixAutoUpdate = false;
  });
  scene.add(group);
  return group;
}
