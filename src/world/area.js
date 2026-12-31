// Какое место на карте открыто и где его границы. Отдельным файлом: его читают свет, земля и город, друг от друга они не зависят.
// Двор стоит в начале координат всегда. Другой город лежит восточнее, за туманом, и грузится своим файлом data/places/<имя>.json.
import { Q } from '../core/quality.js';

export const PLACES = {
  home: { title: 'мой район', area: [-1950, 5600, -700, 2300] },
  hoiniki: {
    title: 'Хойники',
    area: [2000, 8539, -3727, 3727],
    lively: { lines: [[[5380, -602], false], [[4380, 124], false, 1]] }, // откуда начинаются улицы с движением
  },
  stolbtsy: { title: 'Столбцы', area: [2000, 7901, -3063, 3063] },
  // большой город лежит в одном файле, в игре он режется на части. Координаты у частей общие
  gomel: { title: 'Гомель', area: [3600, 7000, -2700, 700], of: 'gomel' },
  gomel2: { title: 'Гомель, юг', area: [2040, 5440, -400, 2990], of: 'gomel', spawn: [3712, 2032] },
  buhalovka: { title: 'Старая Бухаловка', near: 'gomel', area: [2000, 3900, -950, 950], lively: { lines: [] } },
  brest: { title: 'Брест', area: [2000, 4300, -1150, 1150] },
  grodno: { title: 'Гродно', area: [2000, 4300, -1150, 1150] },
};
// Куда можно приехать сразу: улица, точка, куда смотреть
export const SPOTS = [
  { k: 'hoiniki', title: 'улица Колесника', at: [6316, -915], to: [6339, -949] },
  { k: 'hoiniki', title: 'Новая улица', at: [7776, -1752], to: [7755, -1769] },
  { k: 'hoiniki', title: 'дом на углу Новой', at: [7559, -1575], to: [7571, -1597] },
  { k: 'gomel', title: 'дворец и парк', at: [6086, -168], to: [6131, -142] },
  { k: 'gomel', title: 'набережная Сожа', at: [6266, -262], to: [6330, -420] },
  { k: 'gomel', title: 'ресторан у Сожа', at: [6393, -664], to: [6358, -690] },
  { k: 'gomel', title: 'проспект Победы', at: [4688, -1238], to: [4709, -1200] },
  { k: 'gomel', title: 'проспект Ленина', at: [5586, -510], to: [5553, -445] },
  { k: 'gomel', title: 'улица Билецкого', at: [6129, -621], to: [6160, -655] },
  { k: 'gomel', title: 'Подгорная улица', at: [6303, -2318], to: [6320, -2288] },
  { k: 'gomel2', title: 'улица Хмельницкого', at: [3697, 2053], to: [3738, 2020] },
  { k: 'buhalovka', title: 'Старая Бухаловка', at: [2926, -266], to: [2937, -282] },
];
// Весь остальной город вокруг района: 5 на 4 куска, у каждого свой файл, а в игре он режется ещё на четыре участка,
// чтобы тянул и телефон. Участки заходят друг на друга на over метров. Ключ m213: кусок 2 1, участок 3
export const GRID = {
  x: -16647,
  z: -2877,
  size: 4400,
  over: 600,
  nx: 5,
  nz: 4,
  main: '11220333321100211001', // в каком участке середина каждого куска: туда ведёт кнопка
  names: [
    'Парковая улица',
    'проспект Победителей',
    'Долгиновский тракт',
    'Логойский тракт',
    'Городецкая улица',
    'улица Притыцкого',
    'улица Тимирязева',
    'проспект Машерова',
    'улица Сурганова',
    'улица Скорины',
    'улица Шаранговича',
    'проспект Дзержинского',
    'улица Маяковского',
    'Партизанский проспект',
    'Ангарская улица',
    'Слободская улица',
    'улица Казинца',
    'улица Кижеватова',
    'улица Уборевича',
    'улица Машиностроителей',
  ],
};
for (let j = 0; j < GRID.nz; j++) {
  for (let i = 0; i < GRID.nx; i++) {
    const { over, size } = GRID, H = size / 2, n = j * GRID.nx + i;
    for (let q = 0; q < 4; q++) {
      const x = 2000 + (q & 1) * H, z = (q >> 1) * H - H - over;
      PLACES[`m${i}${j}${q}`] = {
        title: GRID.names[n],
        area: [x, x + H + 2 * over, z, z + H + 2 * over],
        file: `m${i}${j}`,
        main: +GRID.main[n] === q,
        // на сколько сдвинут кусок относительно двора
        off: [2000 + over - GRID.x - i * size, -GRID.z - (j + 0.5) * size],
      };
    }
  }
}
const SRC = (k) => PLACES[k].file || PLACES[k].of || k; // из какого файла карта
const mapOf = (k) => `./data/places/${SRC(k)}.json`;
const wanted = () => {
  if (typeof document === 'undefined') return Q.given?.place || 'home'; // фоновый поток: место сообщила страница
  let k = new URLSearchParams(location.search).get('town');
  try {
    k ||= sessionStorage.getItem('rayon.place');
  } catch { /* хранилища нет */ }
  return Object.hasOwn(PLACES, k || '') ? k : 'home';
};
export const PLACE = wanted();
Q.share.place = PLACE;
export const TOWN = PLACE !== 'home';
export const LIVELY = PLACES[PLACE].lively || null; // в этом городе живут люди и ходят машины
const [x0, x1, z0, z1] = PLACES[PLACE].area;
export const AREA = { x0, x1, z0, z1 };

// Дошёл до края: где продолжение. Возвращает место и точку в нём или null
const OFF = PLACES[PLACE].off || [0, 0], HOME = PLACES.home.area;
export function beyond(x, z) {
  if (PLACES[PLACE].of) { // соседняя часть того же города: точка та же самая
    if (x > x0 + 46 && x < x1 - 46 && z > z0 + 46 && z < z1 - 46) return null;
    for (const [k, q] of Object.entries(PLACES)) {
      const [a, b, c, d] = q.area;
      if (q.of !== PLACES[PLACE].of || k === PLACE) continue;
      if (x > a + 120 && x < b - 120 && z > c + 120 && z < d - 120) return { k, at: [x, z] };
    }
    return null;
  }
  if (TOWN && !PLACES[PLACE].file) return null; // вокруг других городов поля
  const gx = x - OFF[0],
    gz = z - OFF[1],
    deep = (m) => gx > HOME[0] + m && gx < HOME[1] - m && gz > HOME[2] + m && gz < HOME[3] - m;
  if (TOWN ? deep(130) : deep(46)) return TOWN ? { k: 'home', at: [gx, gz] } : null;
  let X = gx, Z = gz;
  if (!TOWN) { // из района выходим чуть дальше его края, чтобы сразу не вернуло обратно
    if (gx < HOME[0] + 46) X = HOME[0] - 40;
    if (gx > HOME[1] - 46) X = HOME[1] + 40;
    if (gz < HOME[2] + 46) Z = HOME[2] - 40;
    if (gz > HOME[3] - 46) Z = HOME[3] + 40;
  } else {
    if (x > x0 + GRID.over - 60 && x < x1 - GRID.over + 60 && z > z0 + GRID.over - 60 && z < z1 - GRID.over + 60) {
      return null;
    }
  }
  const H = GRID.size / 2, i = Math.floor((X - GRID.x) / H), j = Math.floor((Z - GRID.z) / H);
  const k = `m${i >> 1}${j >> 1}${(i & 1) + 2 * (j & 1)}`, q = Object.hasOwn(PLACES, k) && PLACES[k];
  return q && k !== PLACE ? { k, at: [X + q.off[0], Z + q.off[1]] } : null;
}
// куда ставить после перехода пешком: точка и взгляд. Читаем один раз
export const ARRIVE = (() => {
  try {
    const q = JSON.parse(sessionStorage.getItem('rayon.at') || 'null');
    sessionStorage.removeItem('rayon.at');
    return q && q.k === PLACE && [...q.at, q.yaw].every(Number.isFinite) ? q : null;
  } catch {
    return null;
  }
})();

// Быстрое перемещение: запоминаем место на этот заход и собираем игру заново уже там
export function travel(k, at = null, yaw = 0, car = null) {
  try {
    sessionStorage.setItem('rayon.place', k);
    sessionStorage.setItem('rayon.map', k === 'home' ? '' : mapOf(k)); // какой файл просить сразу: см. src/index.html
    if (at) sessionStorage.setItem('rayon.at', JSON.stringify({ k, at, yaw, car }));
  } catch { /* хранилища нет: уедем через адрес */ }
  const u = new URL(location.href);
  u.searchParams.delete('town');
  let kept = false;
  try {
    kept = sessionStorage.getItem('rayon.place') === k;
  } catch { /* хранилища нет */ }
  if (!kept) u.searchParams.set('town', k);
  if (u.href === location.href) location.reload();
  else location.href = u.href;
}

// Подходим к краю: карту соседнего куска качаем заранее, браузер запомнит её на десять минут и при переходе не будет
// ждать сеть. Каждый файл один раз
const asked = new Set([SRC(PLACE)]);
export function lookAhead(x, z, R = 260) {
  for (const [i, j] of [[R, 0], [-R, 0], [0, R], [0, -R]]) {
    const q = beyond(x + i, z + j), file = q && q.k !== 'home' && SRC(q.k);
    if (!file || asked.has(file)) continue;
    asked.add(file);
    fetch(mapOf(q.k), { priority: 'low' }).then((r) => r.blob()).catch(() => {}); // не вышло: скачает сам переход
  }
}

// Из файла куска берём только свой участок
function cut(T) {
  if (!PLACES[PLACE].file && !PLACES[PLACE].of) return T;
  const inside = (x, z) => x > x0 && x < x1 && z > z0 && z < z1;
  const line = (s) => (q) => { // задевает ли участок рамка вокруг всей линии: у длинной дороги точки бывают редко
    let a = 1e9, b = -1e9, c = 1e9, d = -1e9;
    for (let i = s, x = 0, z = 0; i < q.length; i += 2) {
      x += q[i], z += q[i + 1];
      a = Math.min(a, x), b = Math.max(b, x), c = Math.min(c, z), d = Math.max(d, z);
    }
    return b > x0 * 10 && a < x1 * 10 && d > z0 * 10 && c < z1 * 10;
  };
  const near = (s) => (q) => inside(q[s], q[s + 1]);
  const to = new Map(), b = T.b.filter((q, i) => line(2)(q) && to.set(i, to.size)), water = [], canal = [];
  const keep = (list, y, out) => list.filter((q, i) => line(0)(q) && out.push(y[i]));
  const a = Object.fromEntries(Object.entries(T.a).map(([k, l]) => [k, l.filter(line(0))]));
  a.water = keep(T.a.water, T.relief.water, water);
  if (T.a.canal) a.canal = keep(T.a.canal, T.relief.canal, canal);
  const X = T.x, x = { ...X };
  for (const k of ['rail', 'grave']) x[k] = X[k].filter(line(0));
  for (const k of ['church', 'fence', 'bridge', 'wire']) x[k] = X[k].filter(line(1));
  for (const k of ['tower', 'pipe', 'memo', 'tree', 'lights', 'cross']) x[k] = (X[k] || []).filter(near(0));
  x.gate = (X.gate || []).map((g) => g.filter(near(0))).filter((g) => g.length);
  x.stand = X.stand.filter((q) => (q[0] < 2 ? near(1) : line(1))(q));
  return {
    ...T,
    area: AREA,
    spawn: PLACES[PLACE].spawn || inside(...T.spawn) && T.spawn || [(x0 + x1) / 2, (z0 + z1) / 2],
    b,
    r: T.r.filter(line(3)),
    a,
    x,
    rows: T.rows.filter(line(0)),
    stops: T.stops.filter(near(0)),
    shops: T.shops.filter((q) => to.has(q[0])).map(([i, k]) => [to.get(i), k]),
    streets: T.streets.filter(line(4)),
    relief: { ...T.relief, water, canal },
  };
}

// Карта города. От своей карты остаётся только то, что вплотную к двору: сам двор стоит всегда, на нём держится вся игра
const NEAR = 700;
export async function loadPlace(D, C, title) {
  // страница могла попросить карту раньше, чем скачалась сама игра
  const url = mapOf(PLACE), early = globalThis.RAYON_MAP;
  let raw = early?.url === url ? await early.data : null;
  if (!raw) {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`не скачался город «${title}»`);
    raw = await r.json();
  }
  globalThis.RAYON_MAP = null;
  const T = cut(raw), by = (q, s) => Math.max(Math.abs(q[s]), Math.abs(q[s + 1])) < NEAR * 10;
  const far = D.relief.far, a = {}, keep = {};
  for (const k of new Set([...Object.keys(C.a), ...Object.keys(T.a)])) {
    keep[k] = (C.a[k] || []).map((_, i) => i).filter((i) => by(C.a[k][i], 0));
    a[k] = [...keep[k].map((i) => C.a[k][i]), ...(T.a[k] || [])];
  }
  // высоты: если у города нет своей карты, он стоит на ровном, вода чуть ниже берега
  const w = Math.ceil((x1 - x0) / 200) + 6, h = Math.ceil((z1 - z0) / 200) + 6;
  D.relief.far = T.relief || {
    x0: x0 - 500,
    z0: z0 - 500,
    cell: 200,
    w,
    h,
    r: new Array(w).fill(0),
    c: new Array(h - 1).fill(0),
    d: btoa('\0'.repeat((w - 1) * (h - 1))),
    water: T.a.water.map(() => -1.7),
    canal: (T.a.canal || []).map((q) => new Array(q.length / 2).fill(-1.3)),
  };
  D.relief.far.water = [...keep.water.map((i) => far.water[i]), ...D.relief.far.water];
  D.relief.far.canal = [...keep.canal.map((i) => far.canal[i]), ...D.relief.far.canal];
  D.streets = T.streets;
  D.town = T;
  const b = C.b.filter((q) => by(q, 2));
  T.first = b.length; // с какого номера в общем списке идут дома города
  return {
    b: [...b, ...T.b],
    r: [...C.r.filter((q) => by(q, 3)), ...T.r],
    a,
    rows: T.rows,
    stops: T.stops,
    metro: T.x.gate || [],
  };
}
