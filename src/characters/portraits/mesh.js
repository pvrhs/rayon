// Shared topology and 478 xyz/uv landmarks per actor. Mesh attribution in NOTICE.txt.
import * as T from 'three';
import { lerp, smooth } from '../../core/utils.js';
import { asset, bytes } from '../../core/assets.js';
let surface;
const profiles = [];
export async function loadProfiles() {
  const data = await bytes(asset('portraits/faces.bin'));
  const words = new Int16Array(data.buffer, data.byteOffset, data.byteLength / 2);
  const [indexCount, count] = words, stride = 478 * 5;
  if (count !== 18 || 2 + indexCount + count * stride !== words.length) throw Error('Повреждены данные лиц');
  surface = words.subarray(2, 2 + indexCount);
  for (let i = 0; i < count; i++) {
    const start = 2 + indexCount + i * stride;
    profiles.push(words.subarray(start, start + stride));
  }
}
const rim = [
  10,
  338,
  297,
  332,
  284,
  251,
  389,
  356,
  454,
  323,
  361,
  288,
  397,
  365,
  379,
  378,
  400,
  377,
  152,
  148,
  176,
  149,
  150,
  136,
  172,
  58,
  132,
  93,
  234,
  127,
  162,
  21,
  54,
  103,
  67,
  109,
];
const lids = [
  [[33, 246, 161, 160, 159, 158, 157, 173, 133], [33, 7, 163, 144, 145, 153, 154, 155, 133]],
  [[362, 398, 384, 385, 386, 387, 388, 466, 263], [362, 382, 381, 380, 374, 373, 390, 249, 263]],
];
const lipTop = [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308],
  lipBottom = [78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308];
const plus = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
export const gauss = (x, y, w, h) => Math.exp(-((x * x) / (w * w) + (y * y) / (h * h)));
export const att = (values, n) => new T.Float32BufferAttribute(values, n);
const headCache = new Map();
export function sculpt(id) {
  if (headCache.has(id)) return headCache.get(id);
  const raw = profiles[id], pts = [], ids = Array.from(surface);
  const clean = profiles[17], beard = profiles[10];
  for (let i = 0; i < 478; i++) {
    const [x, y, z, u, v] = raw.subarray(i * 5, i * 5 + 5);
    pts.push([x / 100, y / 100, z / 100, u / 32767, 1 - v / 32767]);
  }
  const eyeY = (pts[468][1] + pts[473][1]) / 2;
  const lipY = pts[13][1], edge = new Set(rim), lower = new Set(lipBottom);
  const vertices = [],
    vertex = (p, skin = 1, shade = 1) => {
      const [x, y, z, u, v] = p, ax = Math.abs(x);
      const jaw = smooth(lipY + 9, lipY - 9, y) * smooth(70, 23, ax) * smooth(20, 68, z);
      const corner = gauss(ax - 22, y - lipY, 15, 12);
      const brow = gauss(ax - 29, y - eyeY - 20, 25, 11);
      const speech = gauss(x, y - lipY, 28, 12);
      // xyz, UV, tint weights, blink, jaw, smile and brow deltas.
      vertices.push([
        x,
        y,
        z,
        u,
        v,
        skin,
        shade,
        0,
        0,
        0,
        0,
        0,
        -12 * jaw,
        -3 * jaw,
        Math.sign(x) * 2.8 * corner,
        corner * (x > 0 ? 5 : 3.3),
        -corner,
        0,
        4 * brow,
        0,
        -x * .23 * speech,
        0,
        4 * speech,
      ]);
      const k = vertices.length <= 468 ? vertices.length - 1 : 0;
      const a = k * 5;
      vertices[vertices.length - 1].push(
        clean[a + 3] / 32767,
        1 - clean[a + 4] / 32767,
        beard[a + 3] / 32767,
        1 - beard[a + 4] / 32767,
      );
      return vertices.length - 1;
    };
  for (let k = 0; k < 468; k++) {
    const p = pts[k], j = vertex(p, edge.has(k) ? .53 : 1), v = vertices[j];
    if (lower.has(k) || lipTop.includes(k)) {
      const a = 1 - Math.pow(Math.abs(lipBottom.concat(lipTop).indexOf(k) % 11 - 5) / 5, 2);
      v[12] = (lower.has(k) ? -11 : 2) * a;
      v[13] = -2.7 * a;
    } else if (p[1] > lipY - 3 && p[1] < lipY + 10 && Math.abs(p[0]) < 22) {
      v[12] = 1.7 * gauss(p[0], p[1] - lipY, 20, 7);
      v[13] = 0;
    }
  }
  for (const [upper, bottom] of lids) {
    for (let k = 1; k < 8; k++) {
      const a = vertices[upper[k]], b = vertices[bottom[k]], mid = plus(a, b, .80);
      // Keep the eye socket in relief as the lids meet.
      for (const v of [a, b]) {
        v[8] = mid[0] - v[0];
        v[9] = mid[1] - v[1];
        v[10] = mid[2] + .7 - v[2];
      }
    }
  }
  // Complete the measured mask with a curved cranium, temporal planes and underside of the jaw.
  let prev = rim;
  const width = (pts[454][0] - pts[234][0]) * .514;
  for (let i = 1; i <= 16; i++) {
    const row = [];
    for (let j = 0; j < rim.length; j++) {
      const [x, y, z, u, v] = pts[rim[j]], a = Math.atan2(x, (y - 103) * .76);
      const s = Math.sin(a), c = Math.cos(a), upper = Math.max(c, 0);
      const t = Math.min(1, i / 5), arc = Math.max(0, i - 5) * Math.PI / 22;
      const X = width * s * (c < 0 ? .94 : 1.04), Y = 110 + c * (c < 0 ? 100 : 121);
      const q = 1 - Math.pow(1 - t, 1.56), K = Math.cos(arc);
      const dx = lerp(x, X, q) * K, dy = lerp(y, Y, q) * K + 120 * (1 - K);
      const dz = lerp(z, -8, t) - Math.sin(arc) * 103;
      const k = vertex([dx, dy, dz, u, v + upper * .024 * t], i === 1 ? .22 : 0, .74 + .26 * smooth(0, 65, dy));
      for (let l = 23; l < 27; l++) vertices[k][l] = vertices[rim[j]][l];
      row.push(k);
    }
    for (let j = 0; j < rim.length; j++) {
      const k = (j + 1) % rim.length;
      ids.push(prev[j], prev[k], row[j], prev[k], row[k], row[j]);
    }
    prev = row;
  }
  // Curved edge subdivision. Keep measured lid and lip boundaries pin-compatible with inserts.
  const pairs = new Map(), midpoints = new Map(), indices = [];
  function mid(a, b, c) {
    const key = Math.min(a, b) * 8192 + Math.max(a, b);
    const here = midpoints.get(key);
    if (here !== undefined) {
      const d = pairs.get(key), m = vertices[here];
      for (let l = 0; l < 3; l++) m[l] = m[l] * .82 + .09 * (vertices[c][l] + vertices[d][l]);
      return here;
    }
    const k = vertices.length;
    vertices.push(plus(vertices[a], vertices[b], .5));
    pairs.set(key, c);
    midpoints.set(key, k);
    return k;
  }
  for (let i = 0; i < ids.length; i += 3) {
    const a = ids[i], b = ids[i + 1], c = ids[i + 2];
    const ab = mid(a, b, c), bc = mid(b, c, a), ca = mid(c, a, b);
    indices.push(a, ab, ca, ab, b, bc, bc, c, ca, ab, bc, ca);
  }

  // The tongue recess and articulating lips share the same jaw, smile and pucker shapes.
  // The two corneas follow the closed eyelid contours with an extra convex bulge.
  function insert(top, bottom, eye) {
    const n = top.length, rings = 6;
    for (let i = 0; i <= rings; i++) {
      for (let j = 0; j < n; j++) {
        const a = vertices[top[j]], b = vertices[bottom[j]], t = i / rings, k = vertices.length;
        const v = plus(a, b, t), curve = Math.sin(Math.PI * t) * Math.sin(Math.PI * j / (n - 1));
        v[2] += curve * (eye ? 1.32 : -3);
        if (eye) v[10] -= curve * 1.4;
        v[5] = eye ? 2 : 3;
        v[6] = t;
        v[7] = j / (n - 1);
        vertices.push(v);
        if (i && j) indices.push(k - n - 1, k - 1, k, k - n - 1, k, k - n);
      }
    }
  }
  const insertStart = indices.length;
  for (const l of lids) insert(...l, true);
  insert(lipTop, lipBottom, false);
  const geo = new T.BufferGeometry();
  function attribute(start, n, scale = 1) {
    const values = new Float32Array(vertices.length * n);
    for (let i = 0; i < vertices.length; i++) {
      for (let j = 0; j < n; j++) values[i * n + j] = vertices[i][j + start] * scale;
    }
    return att(values, n);
  }
  geo.setIndex(indices);
  geo.setAttribute('position', attribute(0, 3, .001));
  geo.setAttribute('uv', attribute(3, 2));
  geo.setAttribute('feature', attribute(5, 3));
  geo.setAttribute('altUv', attribute(23, 4));
  geo.morphTargetsRelative = true;
  geo.morphAttributes.position = [8, 11, 14, 17, 20].map((o) => attribute(o, 3, .001));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  // Far faces reuse the original triangulation, before subdivision. Eyes and lips still close the openings.
  const far = new T.BufferGeometry();
  for (const [name, attr] of Object.entries(geo.attributes)) far.setAttribute(name, attr);
  far.setIndex(ids.concat(indices.slice(insertStart)));
  far.boundingSphere = geo.boundingSphere;
  const res = { geo, far, ear: width };
  headCache.set(id, res);
  return res;
}
