// В ячейках храним номера в исходном массиве. Порядок важен: первая стена может
// вытолкнуть в соседнюю ячейку, где проверку надо продолжить со следующего номера.
const CELL = 16, MAX_CELLS = 64;
const cell = (x) => Math.floor(x / CELL);
const key = (i, j) => i * 65536 + j;
const order = (a, b) => a - b;
const tooLarge = (x0, x1, z0, z1, limit = MAX_CELLS) =>
  !Number.isSafeInteger(x0) || !Number.isSafeInteger(x1) || !Number.isSafeInteger(z0) || !Number.isSafeInteger(z1) ||
  (x1 - x0 + 1) * (z1 - z0 + 1) > limit;

// Высоту спрашиваем в одной точке. Крыльца и крыши неподвижны, поэтому
// содержимое ячейки можно читать напрямую в порядке добавления поверхностей.
const empty = [];
export class SurfaceGrid {
  constructor() {
    this.cells = new Map();
    this.count = 0;
  }
  at(list, x, z) {
    if (list !== this.list || list.length < this.count) {
      this.cells.clear();
      this.count = 0;
      this.list = list;
    }
    for (; this.count < list.length; this.count++) {
      const p = list[this.count];
      // Для повёрнутых плит оставляем запас на проверку травы по краям.
      const r = p.ring ? 0 : p.hx + p.hz + 1;
      const x0 = cell(p.x0 ?? p.x - r),
        x1 = cell(p.x1 ?? p.x + r),
        z0 = cell(p.z0 ?? p.z - r),
        z1 = cell(p.z1 ?? p.z + r);
      if (tooLarge(x0, x1, z0, z1, 1024)) return list;
      for (let i = x0; i <= x1; i++) {
        for (let j = z0; j <= z1; j++) {
          const k = key(i, j);
          let a = this.cells.get(k);
          if (!a) this.cells.set(k, a = []);
          a.push(p);
        }
      }
    }
    return this.cells.get(key(cell(x), cell(z))) || empty;
  }
}

export class ObstacleGrid {
  constructor(segments) {
    this.segments = segments;
    this.cells = new Map();
    this.parked = new Map(); // стенки машин на стоянках: их тысячи, а едут единицы
    this.onFoot = [];
    this.always = [];
    this.ids = [];
    this.seen = [];
    this.stamp = 0;
    this.count = 0;
  }
  reset() {
    this.cells.clear();
    this.parked.clear();
    this.onFoot.length = this.always.length = this.count = 0;
  }
  remove(list, o) {
    const i = list.indexOf(o);
    if (i < 0) return;
    list.splice(i, 1);
    if (i < this.count) this.reset();
  }
  // Стенка машины сдвинулась с места: из клеток она выпала, дальше её проверяем на каждый запрос.
  // Когда сетка соберётся заново, снова встанет в клетку, уже в новую
  astray(o) {
    if (o.astray || !(o.no < this.count) || this.list[o.no] !== o) return;
    o.astray = true;
    this.onFoot.push(o.no);
  }
  // При загрузке двора препятствия добавляются между запросами. Достраиваем только хвост.
  sync(list) {
    if (list !== this.list || list.length < this.count) this.reset();
    this.list = list;
    for (let i = this.count; i < list.length; i++) {
      const o = list[i];
      let cells = this.cells;
      this.seen[i] = 0;
      if (this.segments ? o.car || o.moving : o.man || o.loose) {
        // Подвижные проверяем по текущим координатам. Колёса и камера пропускают
        // машины, людей и предметы. Автобус то едет по маршруту, то получает car.
        if (this.segments && (o.moving || o.cam)) {
          this.always.push(i);
          continue;
        }
        if (!this.segments) {
          this.onFoot.push(i);
          continue;
        }
        o.no = i;
        o.astray = false;
        cells = this.parked;
      }
      const x0 = cell(this.segments ? Math.min(o.ax, o.bx) : o[0] - o[2]),
        x1 = cell(this.segments ? Math.max(o.ax, o.bx) : o[0] + o[2]),
        z0 = cell(this.segments ? Math.min(o.az, o.bz) : o[1] - o[2]),
        z1 = cell(this.segments ? Math.max(o.az, o.bz) : o[1] + o[2]);
      if (tooLarge(x0, x1, z0, z1)) {
        this.always.push(i);
        continue;
      }
      for (let x = x0; x <= x1; x++) {
        for (let z = z0; z <= z1; z++) {
          const k = key(x, z);
          let a = cells.get(k);
          if (!a) cells.set(k, a = []);
          a.push(i);
        }
      }
    }
    this.count = list.length;
  }
  collect(indices, x0, z0, x1, z1, after) {
    for (const i of indices) {
      if (i <= after || this.seen[i] === this.stamp) continue;
      const o = this.list[i];
      if (this.segments) {
        if (
          (o.ax < x0 && o.bx < x0) || (o.ax > x1 && o.bx > x1) ||
          (o.az < z0 && o.bz < z0) || (o.az > z1 && o.bz > z1)
        ) continue;
      } else if (o[0] < x0 - o[2] || o[0] > x1 + o[2] || o[1] < z0 - o[2] || o[1] > z1 + o[2]) continue;
      this.seen[i] = this.stamp;
      this.ids.push(i);
    }
  }
  query(list, x0, z0, x1, z1, onFoot = false, after = -1) {
    if (list !== this.list || list.length !== this.count) this.sync(list);
    // Учитываем погрешность проекции в концах отрезков и на границе ячеек.
    x0 -= 1e-9;
    z0 -= 1e-9;
    x1 += 1e-9;
    z1 += 1e-9;
    const a = cell(x0), b = cell(x1), c = cell(z0), d = cell(z1);
    this.ids.length = 0;
    if (tooLarge(a, b, c, d)) {
      for (let i = after + 1; i < list.length; i++) this.ids.push(i);
      return this.ids;
    }
    this.stamp++;
    for (let x = a; x <= b; x++) {
      for (let z = c; z <= d; z++) {
        const k = key(x, z), bucket = this.cells.get(k), cars = onFoot && this.parked.get(k);
        if (bucket) this.collect(bucket, x0, z0, x1, z1, after);
        if (cars) this.collect(cars, x0, z0, x1, z1, after);
      }
    }
    if (this.always.length) this.collect(this.always, x0, z0, x1, z1, after);
    if (onFoot && this.onFoot.length) this.collect(this.onFoot, x0, z0, x1, z1, after);
    if (this.ids.length > 1) this.ids.sort(order);
    return this.ids;
  }
  near(list, p, r, wheels, after) {
    return this.query(list, p.x - r, p.z - r, p.x + r, p.z + r, !wheels, after);
  }
}
