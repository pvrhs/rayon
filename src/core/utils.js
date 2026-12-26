import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function rng(seed) {
  let a = seed >>> 0;
  const f = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  f.range = (a0, b) => a0 + f() * (b - a0);
  f.pick = (arr) => arr[Math.floor(f() * arr.length)];
  f.sign = () => (f() < 0.5 ? -1 : 1);
  return f;
}

export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

// бесшовный fbm-шум, значения около 0..1
export function tileNoise(size, cells, octaves, seed, gain = 0.5) {
  const out = new Float32Array(size * size);
  let amp = 1, sum = 0;
  for (let o = 0; o < octaves; o++) {
    const n = cells << o;
    const r = rng(seed + o * 101);
    const grid = new Float32Array(n * n).map(() => r());
    for (let y = 0; y < size; y++) {
      const fy = (y / size) * n, y0 = Math.floor(fy), ty = fy - y0;
      const sy = ty * ty * (3 - 2 * ty), a = (y0 % n) * n, b = ((y0 + 1) % n) * n;
      for (let x = 0; x < size; x++) {
        const fx = (x / size) * n, x0 = Math.floor(fx), tx = fx - x0;
        const sx = tx * tx * (3 - 2 * tx), c = x0 % n, d = (x0 + 1) % n;
        const top = grid[a + c] + (grid[a + d] - grid[a + c]) * sx;
        const bot = grid[b + c] + (grid[b + d] - grid[b + c]) * sx;
        out[y * size + x] += (top + (bot - top) * sy) * amp;
      }
    }
    sum += amp;
    amp *= gain;
  }
  for (let i = 0; i < out.length; i++) out[i] /= sum;
  return out;
}

export function canvas(w, h = w) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d', { willReadFrequently: true })];
}

// картинка уже на видеокарте: копию в памяти отпускаем, иначе телефону не хватает места.
// Кто дорисовывает свой холст, держит его сам: по needsUpdate картинка возвращается на место.
export function thin(t) {
  let ref = null;
  t.onUpdate = () => {
    const im = t.source.data;
    if (!im || im.gone || !globalThis.WeakRef) return;
    ref = new WeakRef(im.data || im);
    if (t.once && im.getContext) {
      im.width = im.height = 0;
      ref = null;
    }
    t.source.data = { gone: true, arr: !!im.data, width: im.width, height: im.height, depth: im.depth };
  };
  Object.defineProperty(t, 'needsUpdate', {
    configurable: true,
    set(v) {
      if (v !== true) return;
      const q = t.source.data;
      if (q?.gone) {
        const c = ref?.deref();
        if (!c) return;
        t.source.data = q.arr ? { data: c, width: q.width, height: q.height, depth: q.depth } : c;
      }
      t.version++;
      t.source.needsUpdate = true;
    },
  });
  return t;
}
// на телефоне крупные картинки вдвое меньше: на таком экране разницы не видно, а памяти вчетверо меньше
export function halve(t, from = 1024) {
  const im = t.image;
  if (!im || im.gone || Math.min(im.width, im.height) < from / 2 || Math.max(im.width, im.height) < from) return t;
  const w = im.width >> 1, h = im.height >> 1;
  if (im.data) {
    const a = im.data, o = new Uint8Array(w * h * 4), W = im.width * 4;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        for (let k = 0; k < 4; k++) {
          const i = y * 2 * W + x * 8 + k;
          o[(y * w + x) * 4 + k] = (a[i] + a[i + 4] + a[i + W] + a[i + W + 4] + 2) >> 2;
        }
      }
    }
    t.source.data = { data: o, width: w, height: h };
  } else {
    const [c, g] = canvas(w, h);
    g.imageSmoothingQuality = 'high';
    g.drawImage(im, 0, 0, w, h);
    t.source.data = c;
    t.once = true;
    im.width = im.height = 0;
  }
  return t;
}

export function tex(src, { srgb = true, repeat = true, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(src);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.anisotropy = aniso;
  return thin(t);
}

// карта нормалей из бесшовной карты высот
export function normalTex(height, size, strength) {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const l = height[y * size + ((x + size - 1) % size)], r = height[y * size + ((x + 1) % size)];
      const u = height[((y + size - 1) % size) * size + x], d = height[((y + 1) % size) * size + x];
      const nx = (l - r) * strength, ny = (u - d) * strength, k = 1 / Math.hypot(nx, ny, 1), i = (y * size + x) * 4;
      data[i] = (nx * k * 0.5 + 0.5) * 255;
      data[i + 1] = (ny * k * 0.5 + 0.5) * 255;
      data[i + 2] = (k * 0.5 + 0.5) * 255;
      data[i + 3] = 255;
    }
  }
  return dataTex(data, size, size);
}

export function dataTex(data, w, h, repeat = true) {
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return thin(t);
}

// ── геометрия: всё сводится к position/normal/color, чтобы склеивать в один меш ──
const _c = new THREE.Color();
export function paint(geo, color = '#888') {
  const g = geo.index ? geo.toNonIndexed() : geo;
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  _c.set(color);
  const n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    a[i * 3] = _c.r;
    a[i * 3 + 1] = _c.g;
    a[i * 3 + 2] = _c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
export function box(w, h, d, x, y, z, color, rx = 0, ry = 0, rz = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (rx) g.rotateX(rx);
  if (ry) g.rotateY(ry);
  if (rz) g.rotateZ(rz);
  return paint(g.translate(x, y, z), color);
}
const _up = new THREE.Vector3(0, 1, 0);
export function rod(a, b, r0, color, r1 = r0, seg = 7) {
  const A = new THREE.Vector3(...a), D = new THREE.Vector3(...b).sub(A), len = D.length();
  const g = new THREE.CylinderGeometry(r1, r0, len, seg, 1);
  g.translate(0, len / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(_up, D.normalize()));
  return paint(g.translate(A.x, A.y, A.z), color);
}
export const merge = (list) => mergeGeometries(list, false);

// ── накопитель экземпляров: один тип детали = один вызов отрисовки ──
export class Batch {
  constructor() {
    this.kinds = new Map();
  }
  add(key, make, matrix, color = null, tile = 0) {
    let k = this.kinds.get(key);
    if (!k) this.kinds.set(key, k = { ...make(), m: [], c: [], t: [] });
    k.m.push(matrix.clone());
    k.c.push(color ? color.clone() : null);
    k.t.push(tile);
  }
  build(parent) {
    for (const k of this.kinds.values()) {
      const g = new THREE.BufferGeometry();
      for (const n in k.geo.attributes) g.setAttribute(n, k.geo.attributes[n]);
      g.setIndex(k.geo.index);
      g.setAttribute('aTile', new THREE.InstancedBufferAttribute(new Float32Array(k.t), 1));
      const mesh = new THREE.InstancedMesh(g, k.mat, k.m.length);
      const white = new THREE.Color(1, 1, 1);
      k.m.forEach((m, i) => {
        mesh.setMatrixAt(i, m);
        if (k.c.some(Boolean)) mesh.setColorAt(i, k.c[i] || white);
      });
      mesh.castShadow = !!k.cast;
      mesh.receiveShadow = !!k.receive;
      mesh.computeBoundingSphere();
      if (k.lod) mesh.userData.lod = [0, k.lod];
      parent.add(mesh);
    }
  }
}

// тело вращения с мятым сечением: [y, полуширина x, полуширина z, сдвиг x, сдвиг z]
export function loft(S, seg = 24, wr = 0, seed = 1, open = false) {
  const P = [], U = [], I = [], n = S.length, r = rng(seed), ph = [r() * 6, r() * 6, r() * 6];
  S.forEach(([y, a, b, cx = 0, cz = 0], i) => {
    for (let k = 0; k <= seg; k++) {
      const u = k / seg, t = (u - 0.5) * 6.28318, e = 2.15, c = Math.cos(t), s = Math.sin(t);
      const q = Math.pow(Math.pow(Math.abs(c), e) + Math.pow(Math.abs(s), e), -1 / e);
      const w = 1 +
        wr *
          (Math.sin(y * 46 + t * 2 + ph[0]) * 0.5 + Math.sin(y * 27 - t * 3 + ph[1]) * 0.6 +
            Math.sin(t * 5 + y * 13 + ph[2]) * 0.3);
      P.push(cx + s * q * a * w, y, cz + c * q * b * w);
      U.push(u, i / (n - 1));
      if (i && k) {
        const m = i * (seg + 1) + k;
        I.push(m - seg - 2, m - 1, m, m - seg - 2, m, m - seg - 1);
      }
    }
  });
  if (S[0][0] > S[n - 1][0]) { for (let i = 0; i < I.length; i += 3) [I[i + 1], I[i + 2]] = [I[i + 2], I[i + 1]]; }
  // I ориентирован для y вверх; при спуске вниз перевёрнут выше
  for (let i = 0; i < I.length; i += 3) [I[i + 1], I[i + 2]] = [I[i + 2], I[i + 1]];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setIndex(I);
  g.computeVertexNormals();
  return g;
}
