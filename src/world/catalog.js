// Каталоги большой карты: что вообще может задевать точку. В городе тысячи домов, дорог и озёр, а вопросов
// при сборке миллионы, и перебирать на каждый весь список нельзя: на этом страница замирала на несколько секунд.
// Каталог раскладывает список по клеткам и отдаёт только соседей В ТОМ ЖЕ ПОРЯДКЕ, что в списке. Ответы совпадают
// с полным перебором до бита: от них зависит, где встанут машины и деревья, а мир у всех игроков один.
import { distSeg } from './collision.js';

const none = [];
const key = (i, j) => i * 65536 + j;

// list: что раскладываем, box(o): рамка вещи [x0, z0, x1, z1] с запасом. at(x, z) отдаёт кандидатов
export function catalog(list, box, S = 32) {
  const cells = new Map();
  for (const o of list) {
    const [x0, z0, x1, z1] = box(o), i1 = Math.floor(x1 / S), j1 = Math.floor(z1 / S);
    for (let i = Math.floor(x0 / S); i <= i1; i++) {
      for (let j = Math.floor(z0 / S); j <= j1; j++) {
        const k = key(i, j), L = cells.get(k);
        if (L) L.push(o);
        else cells.set(k, [o]);
      }
    }
  }
  return (x, z) => cells.get(key(Math.floor(x / S), Math.floor(z / S))) || none;
}

// рамка контура. Запас в миллиметр: точка на самой границе не должна зависеть от округления
export const ringBox = (p) => {
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const q of p) {
    if (q[0] < x0) x0 = q[0];
    if (q[0] > x1) x1 = q[0];
    if (q[1] < z0) z0 = q[1];
    if (q[1] > z1) z1 = q[1];
  }
  return [x0 - 1e-3, z0 - 1e-3, x1 + 1e-3, z1 + 1e-3];
};

// То же, что inside(x, z, p) из collision.js, но для контура, о котором спрашивают много раз. У реки тысячи вершин,
// а ответ меняют только стороны, которые пересекают строку z: раскладываем стороны по строкам и смотрим одну строку.
export function ringTest(p) {
  const n = p.length, [x0, z0, x1, z1] = ringBox(p), H = Math.max(2, (z1 - z0) / Math.max(1, n / 4)), rows = [];
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const [xi, zi] = p[i], [xj, zj] = p[j];
    if (zi === zj) continue; // лежачая сторона строку не пересекает
    const b = Math.floor((Math.max(zi, zj) - z0) / H);
    for (let r = Math.floor((Math.min(zi, zj) - z0) / H); r <= b; r++) (rows[r] ||= []).push(xi, zi, xj, zj);
  }
  return (x, z) => {
    if (!(x >= x0 && x <= x1 && z >= z0 && z <= z1)) return false;
    const L = rows[Math.floor((z - z0) / H)];
    let c = false;
    if (L) {
      for (let k = 0; k < L.length; k += 4) {
        const xi = L[k], zi = L[k + 1], xj = L[k + 2], zj = L[k + 3];
        if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
      }
    }
    return c;
  };
}

// лежит ли точка хоть в одном из контуров: rings.some((p) => inside(x, z, p))
export function insideAny(rings, S = 32) {
  const at = catalog(rings.map((p) => ({ box: ringBox(p), has: ringTest(p) })), (o) => o.box, S);
  return (x, z) => {
    for (const o of at(x, z)) if (o.has(x, z)) return true;
    return false;
  };
}

// есть ли ближе R метров хоть одна из ломаных
export function besideAny(lines, R, S = 32) {
  const segs = [];
  for (const p of lines) for (let i = 1; i < p.length; i++) segs.push([p[i - 1], p[i]]);
  const at = catalog(segs, ([a, b]) => [
    Math.min(a[0], b[0]) - R,
    Math.min(a[1], b[1]) - R,
    Math.max(a[0], b[0]) + R,
    Math.max(a[1], b[1]) + R,
  ], S);
  return (x, z) => {
    for (const [a, b] of at(x, z)) if (distSeg(x, z, a, b) < R) return true;
    return false;
  };
}

// Точки, которые добавляются по ходу дела: around(x, z) отдаёт всё, что ближе S метров (и немного лишнего рядом)
export function scatter(S) {
  const cells = new Map(), out = [];
  return {
    add(x, z, o) {
      const k = key(Math.floor(x / S), Math.floor(z / S)), L = cells.get(k);
      if (L) L.push(o);
      else cells.set(k, [o]);
    },
    // список живёт до следующего вопроса
    around(x, z) {
      out.length = 0;
      const a = Math.floor(x / S), b = Math.floor(z / S);
      for (let i = a - 1; i <= a + 1; i++) {
        for (let j = b - 1; j <= b + 1; j++) {
          const L = cells.get(key(i, j));
          if (L) { for (const o of L) out.push(o); }
        }
      }
      return out;
    },
  };
}
