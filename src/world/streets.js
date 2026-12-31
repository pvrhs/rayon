import * as THREE from 'three';
import { Q } from '../core/quality.js';
import { lean } from '../render/geometry.js';
import { box, canvas, halve, merge, still, tex } from '../core/utils.js';

// Улицы: из кусков дорог собираем цельные улицы, даём им имена, ставим указатели на перекрёстках и таблички на домах.
// Если рядом с картой лежит data/streets.json, названия берём оттуда. Если нет, придумываем сами.
const NAMES = [
  ['улица', 'Панельная'], // главная дорога двора
  ['проспект', 'Кассетный'], // большая улица у остановки
  ['улица', 'Гаражная'],
  ['улица', 'Кефирная'],
  ['улица', 'Семечковая'],
  ['улица', 'Лифтовая'],
  ['улица', 'Денди'],
  ['бульвар', 'Олимпиек'],
  ['улица', 'Чёрных Очков'],
  ['улица', 'Третьей Смены'],
  ['улица', 'Турбо'],
  ['улица', 'Мопедная'],
  ['улица', 'Голубятников'],
  ['улица', 'Арматурная'],
  ['улица', 'Подъездная'],
  ['улица', 'Балконная'],
  ['улица', 'Ковровая'],
  ['улица', 'Хрустальная'],
  ['улица', 'Стекловатная'],
  ['улица', 'Домофонная'],
  ['улица', 'Видеосалонная'],
  ['улица', 'Рубероидная'],
  ['улица', 'Карбидная'],
  ['улица', 'Троллейбусная'],
  ['улица', 'Мафона'],
  ['улица', 'Дяди Коли'],
  ['улица', 'Бабы Зины'],
  ['улица', 'Кота Васьки'],
  ['улица', 'Кооперативная'],
  ['улица', 'Ларёчная'],
  ['улица', 'Тополиного Пуха'],
  ['улица', 'Бетонная'],
  ['улица', 'Сушильная'],
  ['улица', 'Щебёночная'],
  ['улица', 'Самокатная'],
  ['улица', 'Дворовая'],
  ['улица', 'Чердачная'],
  ['улица', 'Подвальная'],
  ['улица', 'Шиферная'],
  ['улица', 'Рыночная'],
  ['улица', 'Футбольная'],
  ['улица', 'Дискотечная'],
  ['улица', 'Пейджерная'],
  ['улица', 'Варёнок'],
  ['улица', 'Мастерка'],
  ['улица', 'Лавочная'],
  ['улица', 'Пионерболная'],
  ['улица', 'Кипятильная'],
];
// длинные проезды между домами
const LANES = [
  'Гаражный',
  'Собачий',
  'Бельевой',
  'Мусорный',
  'Доминошный',
  'Песочный',
  'Кошачий',
  'Рыбацкий',
  'Голубиный',
  'Турниковый',
  'Качельный',
  'Подснежный',
  'Консервный',
  'Велосипедный',
  'Бутылочный',
  'Вахтёрский',
  'Скамеечный',
  'Сквозной',
  'Тупиковый',
  'Одуванчиковый',
  'Черёмуховый',
  'Радиаторный',
  'Коляскин',
  'Физруков',
  'Трудовиков',
  'Электриков',
  'Сантехников',
  'Дворницкий',
];
const SHORT = { улица: 'ул.', проспект: 'пр.', бульвар: 'бул.', проезд: 'пр-д' };
const MAX_NAMES = 190;
const NAMED = new Set(['residential', 'secondary', 'tertiary', 'trunk']), YARD = 300;
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const length = (p) => p.reduce((s, q, i) => (i ? s + dist(q, p[i - 1]) : 0), 0);

// ближайшая точка ломаной: [расстояние, x, z, направление, сколько пройдено от начала]
function project(p, x, z) {
  let best = [1e9, 0, 0, 0, 0], run = 0;
  for (let i = 1; i < p.length; i++) {
    const [ax, az] = p[i - 1], dx = p[i][0] - ax, dz = p[i][1] - az, l = Math.hypot(dx, dz);
    if (l < 0.01) continue;
    const k = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (l * l))),
      d = Math.hypot(ax + dx * k - x, az + dz * k - z);
    if (d < best[0]) best = [d, ax + dx * k, az + dz * k, Math.atan2(dz, dx), run + l * k];
    run += l;
  }
  return best;
}

// Быстрый отсев: улица заведомо дальше r, если дальше прямоугольник вокруг неё
const frames = new WeakMap();
function beyond(p, x, z, r) {
  let f = frames.get(p);
  if (!f) {
    f = [1e9, 1e9, -1e9, -1e9];
    for (const [a, b] of p) {
      f[0] = Math.min(f[0], a);
      f[1] = Math.min(f[1], b);
      f[2] = Math.max(f[2], a);
      f[3] = Math.max(f[3], b);
    }
    frames.set(p, f);
  }
  return x < f[0] - r || z < f[1] - r || x > f[2] + r || z > f[3] + r;
}

// Куски дорог, что продолжают друг друга почти по прямой, это одна улица
function chains(pieces) {
  const free = new Set(pieces), out = [];
  const turn = (a, b, c) => {
    const d = Math.atan2(b[1] - a[1], b[0] - a[0]) - Math.atan2(c[1] - b[1], c[0] - b[0]);
    return Math.abs(Math.atan2(Math.sin(d), Math.cos(d)));
  };
  const grow = (p, rank) => {
    for (;;) {
      const end = p.at(-1), prev = p.at(-2);
      let best = null, limit = 0.75;
      for (const q of free) {
        // почти у всех улиц ни один конец не подходит: их отсеиваем, не разворачивая линию
        if (q.rank !== rank || (dist(q.p[0], end) > 4 && dist(q.p[q.p.length - 1], end) > 4)) continue;
        for (const line of [q.p, [...q.p].reverse()]) {
          if (dist(line[0], end) > 4) continue;
          const t = turn(prev, end, line[1]);
          if (t < limit) {
            limit = t;
            best = [q, line];
          }
        }
      }
      if (!best) return p;
      free.delete(best[0]);
      p = [...p, ...best[1].slice(1)];
    }
  };
  for (const q of [...pieces].sort((a, b) => length(b.p) - length(a.p))) {
    if (!free.delete(q)) continue;
    const p = grow(grow([...q.p], q.rank).reverse(), q.rank);
    out.push({ p, w: q.w, rank: q.rank, big: q.rank === 2, len: length(p) });
  }
  return out;
}

const KIND = { улица: 'ул.', проспект: 'пр.', бульвар: 'бул.', проезд: 'пр-д', переулок: 'пер.' };
const brief = (t) => t.replace(/улица|проспект|бульвар|проезд|переулок/, (k) => KIND[k]);

// Названия с карты: куски одной улицы собираем вместе, подпись у неё одна
function realStreets(raw) {
  const groups = new Map(), list = [];
  for (const [ru, by, rank, w, ...q] of raw) {
    const p = [];
    for (let i = 0, x = 0, z = 0; i < q.length; i += 2) p.push([(x += q[i]) / 10, (z += q[i + 1]) / 10]);
    const g = groups.get(ru) || groups.set(ru, { ru, by, parts: [] }).get(ru);
    g.parts.push({ p, w: w / 10, rank });
  }
  let id = 0;
  for (const { ru, by, parts } of groups.values()) {
    const mine = [], big = parts.some((q) => q.rank === 2);
    for (const s of chains(parts).sort((a, b) => b.len - a.len)) {
      const marks = [0.1, 0.3, 0.5, 0.7, 0.9].map((k) => s.p[Math.floor(k * (s.p.length - 1))]);
      s.twin = mine.find((t) => marks.filter((m) => !beyond(t.p, ...m, 60) && project(t.p, ...m)[0] < 60).length > 2);
      mine.push(Object.assign(s, { id, big, name: brief(ru), kind: '', plate: by, label: brief(ru) }));
    }
    list.push(...mine);
    id++;
  }
  return list.sort((a, b) => b.rank - a.rank || b.len - a.len);
}

export function nameStreets({ D, city, home }) {
  if (D.streets) return finder(realStreets(D.streets), 90);
  const inYard = (p) => p.every((q) => Math.max(Math.abs(q[0]), Math.abs(q[1])) < YARD),
    pieces = [
      ...city.roads.filter((r) => r.c < 3 && r.p.length > 1 && !inYard(r.p)).map((r) => ({
        p: r.p,
        w: r.w,
        rank: 2 - r.c,
      })),
      ...D.roads.filter((r) => NAMED.has(r.k) || r.k === 'service').map((r) => ({
        p: r.p,
        w: { service: 6, residential: 8.4 }[r.k] || 14,
        rank: { service: 0, residential: 1 }[r.k] ?? 2,
      })),
    ]; // rank: 2 большая улица, 1 обычная, 0 проезд между домами
  const all = chains(pieces).sort((a, b) => b.rank - a.rank || b.len - a.len), list = [], own = [];
  for (const s of all) {
    // вторая половина дороги с разделителем идёт рядом: имя у неё то же. А одна и та же дорога бывает и в карте двора, и в карте города
    const marks = [0.1, 0.3, 0.5, 0.7, 0.9].map((k) => s.p[Math.floor(k * (s.p.length - 1))]);
    s.twin = list.find((t) => {
      const r = t.rank === s.rank && s.rank ? 32 : 7;
      return marks.filter((m) => !beyond(t.p, ...m, r) && project(t.p, ...m)[0] < r).length > 3;
    });
    if (s.twin || (s.len > [190, 110, 110][s.rank] && own.push(s) < MAX_NAMES)) list.push(s);
  }
  const far = (s) => project(s.p, ...home)[0];
  own.sort((a, b) => far(a) - far(b));
  // первые два имени за своими: дворовая дорога и большая улица у остановки
  const first = [own.find((s) => s.rank === 1), own.find((s) => s.big)].filter(Boolean), used = { street: 0, lane: 0 };
  [...first, ...own.filter((s) => !first.includes(s))].forEach((s, id) => {
    const lane = s.rank === 0,
      from = lane ? LANES : NAMES,
      i = lane ? used.lane++ : used.street++,
      again = Math.floor(i / from.length),
      [kind, name] = lane ? ['проезд', LANES[i % from.length]] : NAMES[i % from.length];
    s.id = id;
    s.name = again ? `${name} ${again + 1}-${lane ? 'й' : 'я'}` : name;
    s.kind = kind;
    s.label = `${SHORT[kind]} ${s.name}`;
  });
  for (const s of list) {
    if (s.twin) Object.assign(s, { id: s.twin.id, name: s.twin.name, kind: s.twin.kind, label: s.twin.label });
  }
  return finder(list, 45);
}

function finder(list, reach) {
  return {
    list,
    // на какой улице стоим: ближайшая не дальше max метров
    at(x, z, max = reach) {
      let best = null, d = max;
      for (const s of list) {
        if (beyond(s.p, x, z, d + s.w / 2)) continue;
        const q = project(s.p, x, z)[0] - s.w / 2;
        if (q < d) {
          d = q;
          best = s;
        }
      }
      return best;
    },
  };
}

// Подписи на большой карте: вдоль дороги, не вверх ногами и не друг на друге
export function drawStreetNames(g, streets, toScreen, scale, w, h) {
  const taken = [], size = Math.max(10, Math.min(15, 9 + scale * 3));
  g.save();
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  for (const s of streets.list) {
    if (s.twin || scale < [1.1, 0.42, 0][s.rank]) continue;
    g.font = `${s.big ? 650 : 550} ${s.big ? size + 1 : size}px system-ui, sans-serif`;
    const text = g.measureText(s.name).width + 14, every = Math.max(420, text * 2.2);
    let run = -every / 2;
    for (let i = 1; i < s.p.length; i++) {
      const a = toScreen(...s.p[i - 1]), b = toScreen(...s.p[i]), l = dist(a, b);
      run += l;
      if (l < text * 0.55 || run < 0) continue;
      const x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2;
      if (x < -60 || y < -20 || x > w + 60 || y > h + 20) continue;
      if (taken.some((q) => Math.abs(q[0] - x) < (q[2] + text) / 2 && Math.abs(q[1] - y) < 26)) continue;
      taken.push([x, y, text]);
      run = -every;
      let k = Math.atan2(b[1] - a[1], b[0] - a[0]);
      if (Math.abs(k) > Math.PI / 2) k += Math.PI;
      g.save();
      g.translate(x, y);
      g.rotate(k);
      g.lineWidth = 3.5;
      g.strokeStyle = 'rgba(12,14,14,.85)';
      g.strokeText(s.name, 0, 0);
      g.fillStyle = s.big ? '#fff3cf' : '#e6e8e3';
      g.fillText(s.name, 0, 0);
      g.restore();
    }
  }
  g.restore();
}

// ── указатели и таблички ──
const COLS = 4, CW = 512, CH = 64, NUMS = 16;
function atlas(streets, lite) {
  const names = [...new Map(streets.list.map((s) => [s.id, s])).values()].sort((a, b) => a.id - b.id),
    rows = Math.ceil(names.length / COLS),
    [c, g] = canvas(CW * COLS, (rows + 8) * CH);
  g.fillStyle = '#16478c';
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#f3f5f4';
  g.textBaseline = 'middle';
  g.textAlign = 'center';
  const cell = {};
  const uv = (x, y, w, h) => [x / c.width, 1 - (y + h) / c.height, (x + w) / c.width, 1 - y / c.height];
  names.forEach((s, i) => {
    const x = (i % COLS) * CW, y = Math.floor(i / COLS) * CH, full = s.plate || `${s.kind} ${s.name}`;
    let f = 40;
    do g.font = `600 ${f--}px "Helvetica Neue", Arial, sans-serif`; while (g.measureText(full).width > CW - 40);
    g.fillText(full, x + CW / 2, y + CH / 2 + 2);
    cell['s' + s.id] = uv(x, y, CW, CH);
  });
  // номера домов от 1 до 128
  const nw = c.width / NUMS;
  g.font = '700 44px "Helvetica Neue", Arial, sans-serif';
  for (let n = 1; n <= NUMS * 8; n++) {
    const x = ((n - 1) % NUMS) * nw, y = (rows + Math.floor((n - 1) / NUMS)) * CH;
    g.fillText(n, x + nw / 2, y + CH / 2 + 2);
    cell['n' + n] = uv(x, y, nw, CH);
  }
  const map = tex(c, { repeat: false });
  return { map: still(lite ? halve(map) : map), cell };
}

const plate = (w, h, [u0, v0, u1, v1]) => {
  const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) ? u1 : u0, uv.getY(i) ? v1 : v0);
  return g;
};

export function buildStreetSigns({ scene, D, city, streets, world, height, inside, lite }) {
  const { map, cell } = atlas(streets, lite), poles = [], plates = [], posts = [], spots = [], blocks = new Map();
  const near = (x, z) => Math.max(Math.abs(x), Math.abs(z)) < YARD;
  const put = (x, z, kind, geo) => {
    const k = Math.floor(x / 220) + ',' + Math.floor(z / 220);
    const b = blocks.get(k) || blocks.set(k, { x: 0, z: 0, poles: [], plates: [] }).get(k);
    b[kind].push(geo);
  };
  const houses = [...D.buildings.map((b) => b.p), ...city.B.map((b) => b.p)],
    blocked = (x, z) => houses.some((p) => dist(p[0], [x, z]) < 160 && inside(x, z, p));

  // перекрёстки: конец или излом одной улицы лежит на другой
  const own = streets.list;
  for (const a of own) {
    for (const [x, z] of a.p) {
      for (const b of own) {
        if (a.id === b.id || beyond(b.p, x, z, 7)) continue;
        const [d, , , dirB] = project(b.p, x, z);
        if (d > 7 || posts.some((q) => dist(q, [x, z]) < (near(x, z) ? 38 : 70))) continue;
        const dirA = project(a.p, x + 0.01, z)[3];
        // угол перекрёстка, где нет ни дороги, ни дома
        let spot = null;
        for (let k = 0; k < 8 && !spot; k++) {
          const sa = k & 1 ? 1 : -1, sb = k & 2 ? 1 : -1, r = k & 4 ? 4 : 1.6;
          const X = x + (-Math.sin(dirA) * sa) * (a.w / 2 + r) + (-Math.sin(dirB) * sb) * (b.w / 2 + r),
            Z = z + Math.cos(dirA) * sa * (a.w / 2 + r) + Math.cos(dirB) * sb * (b.w / 2 + r);
          const clear = own.every((s) => beyond(s.p, X, Z, s.w / 2 + 0.7) || project(s.p, X, Z)[0] > s.w / 2 + 0.7) &&
            D.roads.every((q) => beyond(q.p, X, Z, 3.4) || project(q.p, X, Z)[0] > (q.k === 'service' ? 3.4 : 1.2));
          if (clear && !blocked(X, Z) && (near(X, Z) || city.roadAt(X, Z) < 0.4)) spot = [X, Z];
        }
        if (!spot) continue;
        posts.push([x, z]);
        spots.push(spot);
        const [X, Z] = spot, y = near(X, Z) ? height(X, Z) : 0.02;
        put(
          X,
          Z,
          'poles',
          merge([
            box(0.07, 3.1, 0.07, 0, 1.55, 0, '#8d9294'),
            box(0.13, 0.1, 0.13, 0, 0.05, 0, '#6d7173'),
          ]).translate(X, y, Z),
        );
        for (const [s, dir, h] of [[a, dirA, 2.92], [b, dirB, 2.66]]) {
          for (const side of [0, Math.PI]) {
            put(
              X,
              Z,
              'plates',
              plate(1.76, 0.22, cell['s' + s.id]).translate(0.62 * (side ? -1 : 1), 0, 0.045)
                .rotateY(side - dir).translate(X, y + h, Z),
            );
          }
        }
        world.circle(X, Z, 0.08);
      }
    }
  }

  // таблички на домах: на стене, что смотрит на улицу
  const walls = [];
  const numbers = new Map();
  const address = (p, base) => {
    let area = 0, cx = 0, cz = 0;
    p.forEach((a, i) => {
      const b = p[(i + 1) % p.length];
      area += (a[0] * b[1] - b[0] * a[1]) / 2;
      cx += a[0] / p.length;
      cz += a[1] / p.length;
    });
    if (Math.abs(area) < 220) return;
    const s = streets.at(cx, cz, 95);
    if (!s) return;
    const q = project(s.p, cx, cz), side = Math.sin(q[3]) * (cx - q[1]) - Math.cos(q[3]) * (cz - q[2]) > 0 ? 1 : 0;
    let n = Math.floor(q[4] / 44) * 2 + 1 + side;
    const used = numbers.get(s.id) || numbers.set(s.id, new Set()).get(s.id);
    while (used.has(n)) n += 2;
    if (n > 128) return;
    used.add(n);
    // стена длиннее шести метров, ближе всех к улице
    let wall = null, d = 1e9;
    p.forEach((a, i) => {
      const b = p[(i + 1) % p.length], l = dist(a, b);
      if (l < 6) return;
      const e = project(s.p, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2)[0];
      if (e < d) {
        d = e;
        wall = [a, b, l];
      }
    });
    if (!wall) return;
    let [a, b, l] = wall;
    if (area < 0) [a, b] = [b, a]; // обходим дом так, чтобы наружу было вправо от направления
    const ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l, nx = uz, nz = -ux, turnY = Math.atan2(nx, nz);
    const x = a[0] + ux * 1.05 + nx * 0.09, z = a[1] + uz * 1.05 + nz * 0.09, y = base(x, z) + 3.6;
    put(x, z, 'plates', plate(1.92, 0.24, cell['s' + s.id]).rotateY(turnY).translate(x, y, z));
    put(x, z, 'plates', plate(0.62, 0.38, cell['n' + n]).rotateY(turnY).translate(x, y - 0.33, z));
    walls.push([x, z, turnY]);
  };
  for (const b of D.buildings) {
    if (b.kind === 'apartments' && near(...b.p[0])) address(b.p, height);
  }
  for (const b of city.B) if (b.surf && b.lv > 1 && !near(...b.p[0])) address(b.p, () => 0);

  const metal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.35 }),
    paint = new THREE.MeshStandardMaterial({ map, roughness: 0.42, polygonOffset: true, polygonOffsetFactor: -2 });
  for (const b of blocks.values()) {
    for (const [k, m, far] of [['poles', metal, 160], ['plates', paint, 150]]) {
      if (!b[k].length) continue;
      const e = new THREE.Mesh(lean(merge(b[k])), m);
      e.matrixAutoUpdate = false; // указатель стоит на месте
      const { center, radius } = e.geometry.boundingSphere;
      e.castShadow = k === 'poles' && (near(center.x, center.z) || !Q.weak);
      e.receiveShadow = true;
      scene.add(e);
      (k === 'poles' ? poles : plates).push({ e, center, reach: radius + far });
    }
  }
  const all = [...poles, ...plates];
  return {
    // где стоят указатели и сколько домов с табличкой: для проверки
    spots,
    walls,
    // далёкие указатели не рисуем
    update(cam) {
      for (const q of all) q.e.visible = Math.hypot(q.center.x - cam.x, q.center.z - cam.z) < q.reach;
    },
  };
}
