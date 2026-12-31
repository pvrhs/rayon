import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Q } from '../core/quality.js';

// Только для готовых неподвижных сеток. В разрушаемых предметах номера
// исходных вершин ещё нужны, чтобы извлекать обломки.
// У соседних треугольников часто общее ребро. Объединяем вершины только
// при полном совпадении всех атрибутов, сохраняя швы, цвет и жёсткие рёбра.
export function indexed(geo) {
  const pos = geo.attributes.position, attrs = Object.values(geo.attributes);
  if (
    geo.index || pos.count < 24 || !(pos.array instanceof Float32Array) ||
    attrs.some((a) => a.isInstancedBufferAttribute || a.isInterleavedBufferAttribute)
  ) {
    return geo;
  }
  const n = pos.count, ids = new Uint32Array(n), unique = new Uint32Array(n);
  const recent = new Int32Array(Math.min(4096, 2 ** Math.ceil(Math.log2(n)))).fill(-1);
  const xyz = new Uint32Array(pos.array.buffer, pos.array.byteOffset, pos.array.length);
  let count = 0;
  for (let i = 0; i < n; i++) {
    // Маленькая таблица последних вершин. Совпадение ключей лишь повод сравнить.
    const h = Math.imul(xyz[i * 3], 31) + Math.imul(xyz[i * 3 + 1], 17) + xyz[i * 3 + 2];
    const k = (h ^ h >>> 12 ^ h >>> 24) & (recent.length - 1), prev = recent[k];
    recent[k] = i;
    if (prev >= 0) {
      let same = true;
      for (const a of attrs) {
        const s = a.itemSize;
        for (let j = 0; j < s; j++) {
          if (a.array[i * s + j] !== a.array[prev * s + j]) {
            same = false;
            break;
          }
        }
        if (!same) break;
      }
      if (same) {
        ids[i] = ids[prev];
        continue;
      }
    }
    ids[i] = count;
    unique[count++] = i;
  }
  if (count > n * 0.9) return geo;
  for (const [name, a] of Object.entries(geo.attributes)) {
    const s = a.itemSize, src = a.array, data = new src.constructor(count * s);
    for (let i = 0; i < count; i++) {
      const start = unique[i] * s;
      for (let j = 0; j < s; j++) data[i * s + j] = src[start + j];
    }
    geo.setAttribute(name, new THREE.BufferAttribute(data, s, a.normalized));
  }
  return geo.setIndex(new THREE.BufferAttribute(count < 65535 ? new Uint16Array(ids) : ids, 1));
}

// То же, что indexed, но ищет двойника среди всех вершин, а не только среди недавних: таблица на всю сетку.
// Для крупных лепных моделей (машины): у них каждая вершина записана заново в каждом из шести соседних
// треугольников, и слияние сжимает сетку в несколько раз, ничего не меняя на вид.
// Не для того, что режут по номерам вершин (разрушаемые вещи).
export function weld(geo) {
  const pos = geo.attributes.position, attrs = Object.values(geo.attributes);
  if (
    geo.index || !pos || pos.count < 24 ||
    attrs.some((a) =>
      !(a.array instanceof Float32Array) || a.isInstancedBufferAttribute || a.isInterleavedBufferAttribute
    )
  ) return geo;
  const n = pos.count,
    bits = attrs.map((a) => new Uint32Array(a.array.buffer, a.array.byteOffset, a.array.length)),
    size = attrs.map((a) => a.itemSize),
    mask = 2 ** Math.ceil(Math.log2(n * 2)) - 1,
    table = new Int32Array(mask + 1).fill(-1),
    ids = new Uint32Array(n),
    unique = new Uint32Array(n);
  let count = 0;
  for (let i = 0; i < n; i++) {
    let h = 0;
    for (let a = 0; a < bits.length; a++) {
      const s = size[a], q = bits[a];
      for (let j = 0; j < s; j++) h = Math.imul(h ^ q[i * s + j], 0x9e3779b1) + 0x7f4a7c15 | 0;
    }
    h = (h ^ h >>> 15) & mask;
    for (;;) {
      const p = table[h];
      if (p < 0) {
        table[h] = i;
        ids[i] = count;
        unique[count++] = i;
        break;
      }
      let same = true;
      for (let a = 0; a < bits.length && same; a++) {
        const s = size[a], q = bits[a];
        for (let j = 0; j < s; j++) {
          if (q[i * s + j] !== q[p * s + j]) {
            same = false;
            break;
          }
        }
      }
      if (same) {
        ids[i] = ids[p];
        break;
      }
      h = (h + 1) & mask;
    }
  }
  if (count > n * 0.9) return geo;
  for (const [name, a] of Object.entries(geo.attributes)) {
    const s = a.itemSize, src = a.array, data = new Float32Array(count * s);
    for (let i = 0; i < count; i++) {
      const start = unique[i] * s;
      for (let j = 0; j < s; j++) data[i * s + j] = src[start + j];
    }
    geo.setAttribute(name, new THREE.BufferAttribute(data, s, a.normalized));
  }
  return geo.setIndex(new THREE.BufferAttribute(count <= 65535 ? new Uint16Array(ids) : ids, 1));
}

// Склейка на весь район не отсекается ничем: рисуется целиком, куда бы ни смотрел игрок.
// Режем её по клеткам местности. Кусок за кадром или вдали видеокарта не получает.
// glue[i]: с какой деталью i должна остаться в одном куске (разрушаемая вещь из нескольких деталей).
// Возвращает куски: geo и at (с какой вершины в куске начинается каждая деталь).
const mid = new THREE.Vector3();
export function chunks(parts, { cell = 64, glue = null } = {}) {
  const cells = new Map(), keys = [];
  parts.forEach((g, i) => {
    const lead = glue ? glue[i] : -1;
    if (lead >= 0 && lead < i) {
      keys.push(keys[lead]);
      return;
    }
    if (!g.boundingBox) g.computeBoundingBox();
    g.boundingBox.getCenter(mid);
    keys.push(Math.floor(mid.x / cell) * 4096 + Math.floor(mid.z / cell));
  });
  keys.forEach((k, i) => {
    let c = cells.get(k);
    if (!c) cells.set(k, c = []);
    c.push(i);
  });
  return [...cells.values()].map((list) => {
    const at = new Map();
    let n = 0;
    for (const i of list) {
      at.set(i, n);
      n += parts[i].attributes.position.count;
    }
    const geo = mergeGeometries(list.map((i) => parts[i]), false);
    geo.computeBoundingSphere();
    return { geo, at };
  });
}
// дальше скольких метров неподвижную сетку не рисуем; на слабом устройстве ближе
export function reach(mesh, far) {
  mesh.userData.lod = [0, far * Q.detail];
  if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
  mesh.boundingSphere = mesh.geometry.boundingSphere;
  // такая сетка стоит на месте: её матрицу считаем один раз
  mesh.updateMatrix();
  mesh.matrixAutoUpdate = false;
  return mesh;
}

// Неподвижной сетке копия в оперативной памяти не нужна: как только данные ушли на видеокарту, отпускаем её.
// Не годится для того, что читают позже: разрушаемые вещи, стены под лучи выстрелов, вмятины на машинах,
// фигуры людей (их грубые копии строятся на ходу). Потерю контекста игра лечит перезагрузкой страницы.
// Но если стену пробили, её вершины снова нужны: помним, в каком буфере видеокарты они лежат, и читаем оттуда.
export const gpu = { gl: null };
const keep = (a, target) => {
  if (gpu.gl && a.array) a.kept = { buffer: gpu.gl.getParameter(target), type: a.array.constructor, n: a.array.length };
  a.array = null;
};
function drop() {
  keep(this, 34964); // ARRAY_BUFFER_BINDING
}
function dropIndex() {
  keep(this, 34965); // ELEMENT_ARRAY_BUFFER_BINDING
}
export function raw(a) {
  if (a.array) return a.array;
  const { gl } = gpu, { buffer, type, n } = a.kept, d = new type(n);
  gl.bindBuffer(gl.COPY_READ_BUFFER, buffer);
  gl.getBufferSubData(gl.COPY_READ_BUFFER, 0, d);
  gl.bindBuffer(gl.COPY_READ_BUFFER, null);
  return d;
}
// Рамка и шар вокруг сетки. Числа те же, что у three.js, но вершины читаем прямо из массива: на больших сетках
// это в несколько раз быстрее, а сеток при загрузке тысячи
function bounds(geo) {
  if (geo.boundingSphere && geo.boundingBox) return;
  const a = geo.attributes.position, P = a?.array;
  if (!(P instanceof Float32Array) || a.itemSize !== 3 || a.isInterleavedBufferAttribute || !P.length) {
    if (!geo.boundingSphere) geo.computeBoundingSphere();
    if (!geo.boundingBox) geo.computeBoundingBox();
    return;
  }
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (let i = 0; i < P.length; i += 3) {
    const x = P[i], y = P[i + 1], z = P[i + 2];
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
    if (z < z0) z0 = z;
    if (z > z1) z1 = z;
  }
  if (!geo.boundingBox) {
    geo.boundingBox = new THREE.Box3(new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y1, z1));
  }
  if (geo.boundingSphere) return;
  const c = new THREE.Vector3((x0 + x1) * 0.5, (y0 + y1) * 0.5, (z0 + z1) * 0.5);
  let far = 0;
  for (let i = 0; i < P.length; i += 3) {
    const x = c.x - P[i], y = c.y - P[i + 1], z = c.z - P[i + 2], d = x * x + y * y + z * z;
    if (d > far) far = d;
  }
  geo.boundingSphere = new THREE.Sphere(c, Math.sqrt(far));
}
export function lean(geo) {
  bounds(geo);
  for (const k in geo.attributes) {
    const a = geo.attributes[k];
    // буферы экземпляров и всё, что переписывают на ходу, остаются
    if (a.isInstancedBufferAttribute || a.isInterleavedBufferAttribute || a.usage !== THREE.StaticDrawUsage) continue;
    a.onUpload(drop);
  }
  if (geo.index && geo.index.usage === THREE.StaticDrawUsage) geo.index.onUpload(dropIndex);
  return geo;
}
