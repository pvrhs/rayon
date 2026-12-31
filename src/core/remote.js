// Фоновые потоки для тяжёлой лепки и рисования.
// Сетку тела, одежды, машины и картинку лица считает не страница, а соседний поток на другом ядре процессора:
// двор в это время собирается дальше, а в игре кадр не замирает, пока шьётся человек за углом.
// Считают те же самые функции из тех же файлов: их код уходит в поток целиком (см. tools/bundle.js).
// Функцию для потока объявляют через leaf('имя', fn) или slow(генератор, 'имя') из core/bits.js. Условия:
// аргументы это числа и строки, результат это сетки, массивы чисел и простые объекты, а сама функция
// не трогает ничего со страницы (сцену, настройки, время года): в потоке всего этого нет.
// Потоков нет (старый браузер, сбой): то же самое считается на месте, как раньше.
import * as THREE from 'three';
import { Q } from './quality.js';
import { thin } from './utils.js';

const inside = typeof document === 'undefined'; // мы сами в фоновом потоке
// что отдаёт генератор, пока ждёт поток: очередь лепки (core/bits.js) в этот кадр к нему больше не подходит
export const WAIT = { wait: true };

const leaves = new Map();
export const leaf = (name, fn) => {
  leaves.set(name, fn);
  return fn;
};

// ── пересылка: сетки и простые объекты туда и обратно; большие массивы едут без копирования ──
const TAG = [
  ['isVector3', 'V3', THREE.Vector3],
  ['isVector2', 'V2', THREE.Vector2],
  ['isVector4', 'V4', THREE.Vector4],
  ['isColor', 'C', THREE.Color],
  ['isQuaternion', 'Q', THREE.Quaternion],
  ['isMatrix4', 'M4', THREE.Matrix4],
  ['isMatrix3', 'M3', THREE.Matrix3],
];
const MAKE = Object.fromEntries(TAG.map(([, k, C]) => [k, C]));
// свойства картинки, которые едут вместе с точками
const TEX = [
  'name',
  'colorSpace',
  'wrapS',
  'wrapT',
  'magFilter',
  'minFilter',
  'anisotropy',
  'format',
  'type',
  'flipY',
  'generateMipmaps',
  'premultiplyAlpha',
  'unpackAlignment',
];
function pack(v, send, seen) {
  if (v === null || typeof v !== 'object') {
    if (typeof v === 'function') throw new Error('функцию в другой поток не переслать');
    return v;
  }
  if (seen.has(v)) return seen.get(v);
  let o;
  if (ArrayBuffer.isView(v)) {
    // копия: свой массив у потока мог остаться в запасе (заготовки одежды он помнит), а отправленный у него пропадает
    o = v.slice();
    send.push(o.buffer);
    seen.set(v, o);
    return o;
  }
  if (Array.isArray(v)) {
    seen.set(v, o = []);
    for (const q of v) o.push(pack(q, send, seen));
    return o;
  }
  // Атрибут отдельно от сетки: грубые копии модели (render/lod.js) делят вершины с полной,
  // и на той стороне это должен остаться один и тот же буфер, а не четыре копии на видеокарте.
  if (v.isBufferAttribute) {
    if (v.isInterleavedBufferAttribute) throw new Error('сетку с таким атрибутом не переслать');
    seen.set(
      v,
      o = { $: 'A', a: null, s: v.itemSize, n: v.normalized, p: v.isInstancedBufferAttribute ? v.meshPerAttribute : 0 },
    );
    o.a = pack(v.array, send, seen);
    return o;
  }
  if (v.isBufferGeometry) {
    seen.set(v, o = { $: 'G', a: {}, i: null, g: v.groups, n: v.name, d: [v.drawRange.start, v.drawRange.count] });
    for (const k in v.attributes) o.a[k] = pack(v.attributes[k], send, seen);
    if (v.index) o.i = pack(v.index, send, seen);
    if (Object.keys(v.morphAttributes).length) throw new Error('сетку с морфами не переслать');
    const b = v.boundingSphere;
    if (b) o.s = [b.center.x, b.center.y, b.center.z, b.radius];
    o.u = pack(v.userData, send, seen);
    return o;
  }
  // Картинка: её точки и свойства. С холста точки читаем обратно: на той стороне она становится картинкой из данных.
  if (v.isTexture) {
    const im = v.image;
    let data = im?.data;
    if (!data && im?.getContext) {
      const d = im.getContext('2d').getImageData(0, 0, im.width, im.height).data;
      data = new Uint8Array(d.buffer, d.byteOffset, d.byteLength);
    }
    if (!data) throw new Error('такую картинку в другой поток не переслать');
    seen.set(
      v,
      o = { $: 'X', w: im.width, h: im.height, d: null, p: {}, thin: !!v.isThin, mini: v.mini === 1 ? 1 : 0 },
    );
    for (const k of TEX) o.p[k] = v[k];
    o.rep = [v.repeat.x, v.repeat.y, v.offset.x, v.offset.y];
    send.push((o.d = data.slice()).buffer);
    return o;
  }
  for (const [is, k] of TAG) {
    if (v[is]) {
      seen.set(v, o = { $: k, v: v.toArray() });
      return o;
    }
  }
  const proto = Object.getPrototypeOf(v);
  if (proto !== Object.prototype && proto !== null) throw new Error('такой объект в другой поток не переслать');
  seen.set(v, o = {});
  for (const k in v) o[k] = pack(v[k], send, seen);
  return o;
}
function unpack(v, seen) {
  if (v === null || typeof v !== 'object' || ArrayBuffer.isView(v)) return v;
  if (seen.has(v)) return seen.get(v);
  if (Array.isArray(v)) {
    seen.set(v, v);
    for (let i = 0; i < v.length; i++) v[i] = unpack(v[i], seen);
    return v;
  }
  if (v.$ === 'A') {
    const a = v.p ? new THREE.InstancedBufferAttribute(v.a, v.s, v.n, v.p) : new THREE.BufferAttribute(v.a, v.s, v.n);
    seen.set(v, a);
    return a;
  }
  if (v.$ === 'G') {
    const g = new THREE.BufferGeometry();
    seen.set(v, g);
    for (const k in v.a) g.setAttribute(k, unpack(v.a[k], seen));
    if (v.i) g.setIndex(unpack(v.i, seen));
    for (const q of v.g) g.addGroup(q.start, q.count, q.materialIndex);
    g.name = v.n;
    g.setDrawRange(v.d[0], v.d[1]);
    if (v.s) g.boundingSphere = new THREE.Sphere(new THREE.Vector3(v.s[0], v.s[1], v.s[2]), v.s[3]);
    g.userData = unpack(v.u, seen);
    return g;
  }
  if (v.$ === 'X') {
    const t = new THREE.DataTexture(v.d, v.w, v.h);
    seen.set(v, t);
    Object.assign(t, v.p);
    t.repeat.set(v.rep[0], v.rep[1]);
    t.offset.set(v.rep[2], v.rep[3]);
    if (v.mini) t.mini = 1;
    t.needsUpdate = true;
    return v.thin ? thin(t) : t;
  }
  if (v.$ && MAKE[v.$]) {
    const o = new MAKE[v.$]().fromArray(v.v);
    seen.set(v, o);
    return o;
  }
  seen.set(v, v);
  for (const k in v) v[k] = unpack(v[k], seen);
  return v;
}

// ── сторона потока: получил задание, посчитал, отправил ──
if (inside) {
  globalThis.onmessage = (e) => {
    const { id, name, args } = e.data;
    try {
      const fn = leaves.get(name);
      if (!fn) throw new Error('в потоке нет функции ' + name);
      const send = [], data = pack(fn(...args), send, new Map());
      globalThis.postMessage({ id, data }, send);
    } catch (err) {
      globalThis.postMessage({ id, error: String(err?.stack || err) });
    }
  };
}

// ── сторона страницы: потоки, очередь заданий ──
const pool = [], open = new Map(), hot = [], cold = [];
let seq = 0, dead = 0;
const LONG = 25000; // задание считается дольше: поток завис, работу забираем обратно
export const remote = {
  on: false, // потоки есть и работают
  inside,
  jobs: 0, // сколько заданий посчитано в потоках
  local: 0, // сколько пришлось считать на месте (поток не справился)
  // сколько заданий сейчас в работе и в очереди
  get busy() {
    return open.size;
  },
  size: 0,
  leaves, // для проверок: те же функции можно позвать на месте и сравнить с ответом потока
};
const finish = (job, error, data) => {
  if (job.done) return;
  open.delete(job.key);
  job.error = error || null;
  if (!error) {
    job.value = unpack(data, new Map());
    remote.jobs++;
  }
  job.done = true;
  for (const f of job.then) f(job);
  job.then.length = 0;
};
const drop = (slot, why) => { // поток сломался: его задание и вся очередь считаются на месте
  if (slot.gone) return;
  slot.gone = true;
  dead++;
  try {
    slot.w.terminate();
  } catch { /* уже нет */ }
  if (slot.job) finish(slot.job, why);
  slot.job = null;
  if (dead >= pool.length) {
    remote.on = false;
    console.warn('фоновые потоки отключены:', why);
    for (const job of [...open.values()]) finish(job, why);
    hot.length = cold.length = 0;
  } else pump();
};
function pump() {
  for (const slot of pool) {
    if (slot.gone || slot.job) continue;
    const job = hot.shift() || cold.shift();
    if (!job) return;
    slot.job = job;
    job.at = performance.now();
    slot.w.postMessage({ id: job.id, name: job.name, args: job.args });
  }
}
// Попросить поток посчитать. Отдаёт задание { done, value, error } или null, если потоков нет.
// urgent: нужно прямо сейчас (человек у порога), такие идут без очереди.
// key: чем задание отличается от других. Для больших данных задаём сами: склеивать их в строку долго.
export function ask(name, args, urgent = false, key = name + '|' + args.join()) {
  if (!remote.on) return null;
  let job = open.get(key);
  if (job) {
    if (urgent && !job.urgent && !job.at) { // уже стоит в общей очереди: переставляем вперёд
      const i = cold.indexOf(job);
      if (i >= 0) {
        cold.splice(i, 1);
        hot.push(job);
      }
      job.urgent = true;
    }
    return job;
  }
  job = { id: ++seq, name, args, key, done: false, value: undefined, error: null, urgent, at: 0, then: [] };
  open.set(key, job);
  (urgent ? hot : cold).push(job);
  pump();
  return job;
}
// сделать что-то, когда задание посчитано (или сразу, если оно уже готово)
export const once = (job, fn) => (job.done ? fn(job) : job.then.push(fn));
// Заказать то, что понадобится позже: страница пока занимается другим. Возвращает функцию, её зовут, когда дошла
// очередь: она отдаёт обещание с ответом. Потоков нет или поток не справился: считаем здесь же и тогда же.
// Это единственный вид заданий, которому можно передать массивы и простые объекты, а не только числа и строки.
// urgent: понадобится скоро, такие идут вперёд картинок и людей. На слабом устройстве поток один, очередь там важна
export const ahead = (name, args, urgent = false) => {
  let job = ask(name, args, urgent, name);
  return () =>
    new Promise((done) => {
      const got = (j) => {
        const v = !j || j.error ? leaves.get(name)(...args) : j.value;
        job = args = null; // ответ бывает на десятки мегабайт: отдали и забыли
        done(v);
      };
      if (job) once(job, got);
      else got(null);
    });
};
// Дождаться всех заданий, что уже отправлены (при загрузке: всё, что нужно к первому кадру)
export const settled = () =>
  new Promise((done) => {
    const check = () => (open.size ? setTimeout(check, 4) : done());
    check();
  });

// Запуск потоков. Собранная игра отдаёт им свой же код (tools/bundle.js), при разработке это обычный модуль.
export function start() {
  if (inside || pool.length || typeof Worker === 'undefined' || !globalThis.OffscreenCanvas) return;
  // Оставляем ядро странице и ядро браузеру; больше четырёх потоков двору не нужно, а память у каждого своя
  // (код игры и запас заготовок, десятки мегабайт). Поэтому слабому устройству один поток, самому слабому ни одного.
  if (Q.low) return;
  const n = Math.max(1, Math.min(Q.by(4, 2, 1), (navigator.hardwareConcurrency || 4) - 2));
  const name = JSON.stringify({ ...Q.share, grade: Q.grade, touch: Q.touch, float: Q.probe.float });
  let url = null, type = 'classic';
  try {
    if (globalThis.RAYON_WORKER) {
      url = URL.createObjectURL(new Blob([globalThis.RAYON_WORKER()], { type: 'text/javascript' }));
    } else {
      url = new URL('src/core/sculptor.js', document.baseURI).href;
      type = 'module';
    }
    for (let i = 0; i < n; i++) {
      const slot = { w: new Worker(url, { type, name }), job: null, gone: false };
      slot.w.onmessage = (e) => {
        const job = slot.job;
        if (!job || job.id !== e.data.id) return;
        slot.job = null;
        if (e.data.error) {
          // сама функция в потоке упала (или её результат не переслать): считаем на месте, поток жив
          if (remote.local++ < 5) console.warn('поток не справился с', job.name, e.data.error);
          finish(job, e.data.error);
          // у потоков не выходит почти ничего (в этом браузере им чего-то не хватает): дальше обходимся без них
          if (remote.local > 12 && remote.local > remote.jobs) {
            for (const q of pool) drop(q, 'потоки не справляются');
            return;
          }
        } else finish(job, null, e.data.data);
        pump();
      };
      slot.w.onerror = (e) => drop(slot, e.message || 'ошибка потока');
      slot.w.onmessageerror = () => drop(slot, 'ответ потока не прочитать');
      pool.push(slot);
    }
    remote.size = n;
    remote.on = true;
    // Сторож. Задание не возвращается слишком долго: поток завис или его остановили. Чинить тут нечего,
    // поэтому отключаем все потоки разом, и всё начатое досчитывается на месте, как было до них.
    // Проверять по одному пришлось бы полминуты на каждый, а люди всё это время стояли бы неодетые.
    setInterval(() => {
      const now = performance.now(), stuck = pool.find((q) => !q.gone && q.job && now - q.job.at > LONG);
      if (!stuck) return;
      const why = 'поток завис на ' + stuck.job.name;
      for (const q of pool) drop(q, why);
    }, 3000);
    // вкладка была скрыта: браузер мог придержать потоки, это не зависание
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) { for (const q of pool) if (q.job) q.job.at = performance.now(); }
    });
  } catch (e) {
    console.warn('фоновые потоки не запустились:', e);
    remote.on = false;
  }
}
