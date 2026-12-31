// Земля большой карты лоскутами. Треугольники копятся в клетке отдельно по видам, а сетку шьём в конце, слоями
// снизу вверх. Вершина это массив [x, z, поперёк, вдоль, полширины, вид полос, насколько опущена].
import * as THREE from 'three';
import { indexed } from '../render/geometry.js';

// высота слоя каждого вида: 0 земля, 1 бордюр, 2 дорожка, 3 стоянка, 4 асфальт, 5 площадка, 6 вода, 7 песок,
// 8 зебра, 9 берег, 10 край площадки, 11 отмостка, 12 перекрёсток
const LAY = [0, 1, 2, 3, 4, 3, 0.7, 1.5, 4.6, 1.3, 3.05, 1.9, 4.25];
const ORDER = LAY.map((_, k) => k).sort((a, b) => LAY[a] - LAY[b]);
// где меряем, не вылезла ли земля поверх треугольника: углы, середины сторон, середина
export const DOTS = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [.5, .5, 0], [0, .5, .5], [.5, 0, .5], [.33, .33, .34]];

export const patch = () => LAY.map(() => []);

// сетка из лоскута или null, если он пустой. Все треугольники смотрят вверх
export function sewPatch(list) {
  let n = 0;
  for (const L of list) n += L.length;
  if (!n) return null;
  const P = new Float32Array(n * 3), K = new Float32Array(n), Q = new Float32Array(n * 4);
  let i = 0;
  const put = (v, kind, y) => {
    P[i * 3] = v[0];
    P[i * 3 + 1] = y - (v[6] || 0);
    P[i * 3 + 2] = v[1];
    K[i] = kind;
    Q[i * 4] = v[2];
    Q[i * 4 + 1] = v[3];
    Q[i * 4 + 2] = v[4];
    Q[i * 4 + 3] = v[5];
    i++;
  };
  for (const kind of ORDER) {
    const L = list[kind], y = LAY[kind] * 0.012;
    for (let k = 0; k < L.length; k += 3) {
      const a = L[k], b = L[k + 1], c = L[k + 2];
      const up = (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]) > 0;
      put(a, kind, y);
      put(up ? b : c, kind, y);
      put(up ? c : b, kind, y);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('aK', new THREE.BufferAttribute(K, 1));
  g.setAttribute('aQ', new THREE.BufferAttribute(Q, 4));
  return indexed(g);
}
