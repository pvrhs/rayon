import * as THREE from 'three';

// Дальним людям столько треугольников не нужно. Вершины остаются общими, меняется только список треугольников:
// всё, что попало в одну клетку сетки, сливается в одну точку, а схлопнувшиеся треугольники выбрасываются.
const done = new WeakMap(), queue = [];
const CELL = 0.034;

function coarse(geo) {
  const P = geo.attributes.position, n = P.count, src = geo.index?.array;
  const cell = new Map(), to = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    const k = (Math.round(P.getX(i) / CELL) + 512) * 1048576 + (Math.round(P.getY(i) / CELL) + 512) * 1024 +
      Math.round(P.getZ(i) / CELL) + 512;
    const first = cell.get(k);
    if (first === undefined) cell.set(k, i);
    to[i] = first ?? i;
  }
  const total = src ? src.length : n, out = [];
  for (let i = 0; i < total; i += 3) {
    const a = to[src ? src[i] : i], b = to[src ? src[i + 1] : i + 1], c = to[src ? src[i + 2] : i + 2];
    if (a !== b && b !== c && a !== c) out.push(a, b, c);
  }
  if (out.length > total * 0.7) return geo;
  const g = new THREE.BufferGeometry();
  for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]);
  g.setIndex(n > 65535 ? new THREE.Uint32BufferAttribute(out, 1) : new THREE.Uint16BufferAttribute(out, 1));
  g.boundingSphere = geo.boundingSphere;
  g.boundingBox = geo.boundingBox;
  return g;
}

// переключить фигуру: вблизи полная, вдали грубая. Грубая считается по одной детали за кадр
export function detail(group, far) {
  let ready = true;
  group.traverse((m) => {
    if (!m.isMesh || m.isInstancedMesh || m.geometry.groups.length || m.geometry.morphAttributes.position) return;
    const fine = m.userData.fine || m.geometry;
    if (!far) {
      m.geometry = fine;
      return;
    }
    if (fine.attributes.position.count < 900) return;
    m.userData.fine = fine;
    const g = done.get(fine);
    if (g) m.geometry = g;
    else {
      ready = false;
      if (!queue.includes(fine)) queue.push(fine);
    }
  });
  return ready;
}
export function lodStep() {
  const g = queue.shift();
  if (g && !done.has(g)) done.set(g, coarse(g));
}
