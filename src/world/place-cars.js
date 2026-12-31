// Расставляем машины: у подъезда, на стоянках, у гаражей. Списки машин лежат в core/config.js.
import { EXTRA, PLAYER } from '../core/config.js';
import { Q } from '../core/quality.js';
import * as THREE from 'three';
import { canvas, rng, tex } from '../core/utils.js';
import { AREA, TOWN } from './area.js';
import { catalog } from './catalog.js';
import { inside } from './collision.js';
import { makeAutos } from '../vehicles/cars.js';
import { parkPlan, stalls } from './parking.js';
import { makeFx } from '../gameplay/shards.js';
import { rigid } from './terrain.js';

export async function placeCars({ D, G, breath, cam, drive, len, mainAt, scene, lite, world }) {
  const r = rng(1234);
  let carP = { x: 14, z: -33, a: 1.2 };
  if (mainAt && drive.length) {
    const t = [mainAt.o.x + mainAt.n.x * 10 + mainAt.u.x * -4.5, mainAt.o.z + mainAt.n.z * 10 + mainAt.u.z * -4.5];
    const q = drive.slice().sort((a, b) => Math.hypot(a.x - t[0], a.z - t[1]) - Math.hypot(b.x - t[0], b.z - t[1]))[0];
    carP = {
      x: q.x + ((q.f[1] - q.x) / q.f[0]) * 1.5,
      z: q.z + ((q.f[2] - q.z) / q.f[0]) * 1.5,
      a: q.a + (Math.sin(q.a) > 0 ? Math.PI : 0),
    };
  }
  carP.y = G.height(carP.x, carP.z);
  const list = [],
    HUES = [
      '#8f9396',
      '#8f9396',
      '#c9cbca',
      '#c9cbca',
      '#1b1d1f',
      '#1b1d1f',
      '#3b3f43',
      '#3b3f43',
      '#2b3a4e',
      '#5b1a18',
      '#6b7075',
      '#4d5148',
      '#a08f70',
    ],
    TYPES = [
      'sedan',
      'sedan',
      'geely',
      'hatch',
      'hatch',
      'bmw',
      'suv',
      'geely',
      'van',
      'wagon',
      'lada',
      'pickup',
    ];
  const put = (x, z, a, type, color, o = {}) => {
    list.push({ x, z, a, y: G.height(x, z), type, color, dirt: r.range(0.55, 0.95), snow: r.range(0.35, 1), ...o });
  };
  put(carP.x, carP.z, carP.a, 'lada', '#08090a', { tag: 'black', open: true, dirt: 0.75, snow: 0.7 });
  const lotG = [[11, -115], [38, -96], [27, -81], [1, -99]],
    addCar = (x, z, a) => {
      if (
        (mainAt && Math.hypot(x - mainAt.o.x, z - mainAt.o.z) < 19) || inside(x, z, lotG) ||
        Math.hypot(x + 66.5, z + 8.5) < 6 || EXTRA.islets.some((q) => Math.hypot(q[0] - x, q[1] - z) < 2.5) ||
        list.some((p) =>
          Math.hypot(p.x - x, p.z - z) < (Math.abs(Math.sin(p.a - a)) > 0.5 || p.row !== undefined ? 3.1 : 2.6)
        )
      ) return;
      put(x, z, a + (r() < 0.5 ? Math.PI : 0) + r.range(-0.04, 0.04), r.pick(TYPES), r.pick(HUES));
    };
  const row = D.buildings.find((b) => b.id === EXTRA.garageId)?.p;
  if (row) { // «Октавия» бати у ворот родительского гаража, рядом Porsche: носом к стоянке
    const [b, a] = row, l = len(a, b), u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], n = [-u[1], u[0]];
    for (
      const [at, type, color, o] of [
        [EXTRA.dad, 'octavia', EXTRA.dadColor, { tag: 'dad', open: true, dirt: 0.25, snow: 0.45 }],
        [EXTRA.p911, 'p911', '#b3140f', { tag: 'p911', open: true, dirt: 0.08, snow: 0.3 }],
      ]
    ) {
      put(
        a[0] + u[0] * at[0] + n[0] * at[1],
        a[1] + u[1] * at[0] + n[1] * at[1],
        Math.atan2(n[0], n[1]) - Math.PI / 2,
        type,
        color,
        o,
      );
    }
  }
  for (const [x, z, a, k, c] of EXTRA.cars) {
    put(
      x,
      z,
      (a * Math.PI) / 180,
      k,
      c,
      k === 'tractor' ? { open: true } : k === 'audi' ? { tag: 'audi', open: true, dirt: 0.55, snow: 0.45 } : {},
    );
  }
  { // стоянка у гаражей: два ряда носами к проезду
    const E = [[lotG[3], lotG[2], EXTRA.lotNear], [lotG[1], lotG[0], EXTRA.lotFar]];
    for (const [a, b, L] of E) {
      const l = len(a, b), u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
      L.forEach((c, i) => {
        if (!c) return;
        const s = 2.4 + i * 2.75, x = a[0] + u[0] * s + u[1] * 2.7, z = a[1] + u[1] * s - u[0] * 2.7;
        if (s < l - 1) put(x, z, Math.atan2(u[0], u[1]) + r.range(-0.05, 0.05), c[0], c[1], c[2]);
      });
    }
  }
  drive.forEach((d, i) => {
    if (i % 4 || r() > EXTRA.parkedCars) return;
    const k = 2.05 / d.f[0];
    addCar(d.x - (d.f[1] - d.x) * k, d.z - (d.f[2] - d.z) * k, d.a);
  });
  for (const p of D.parking) { // ряды на стоянках
    let e = 0;
    p.forEach((a, i) => {
      if (len(a, p[(i + 1) % p.length]) > len(p[e], p[(e + 1) % p.length])) e = i;
    });
    const a = p[e],
      b = p[(e + 1) % p.length],
      L = len(a, b),
      u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L],
      c = p.reduce((s, q) => [s[0] + q[0] / p.length, s[1] + q[1] / p.length], [0, 0]),
      sg = Math.sign((c[0] - a[0]) * -u[1] + (c[1] - a[1]) * u[0]);
    for (let s = 1.6; s < L - 1; s += 2.7) {
      if (r() < EXTRA.parkedCars) {
        const x = a[0] + u[0] * s - u[1] * sg * 2.6, z = a[1] + u[1] * s + u[0] * sg * 2.6;
        addCar(x, z, Math.atan2(-u[0], -u[1]));
      }
    }
  }
  { // УАЗ патруля на обочине у леса; что стояло на этом месте, убираем
    const [x, z, a] = EXTRA.uaz;
    for (let i = list.length - 1; i > 0; i--) if (Math.hypot(list[i].x - x, list[i].z - z) < 5) list.splice(i, 1);
    list.push({
      x,
      z,
      a: (a * Math.PI) / 180,
      y: G.height(x, z),
      type: 'uaz',
      color: '#f1f5fb',
      tag: 'uaz',
      dirt: 0.1,
      snow: 0.35,
    });
  }
  { // Стоянки за двором, на большой карте. Счёт и порядок машин у всех игроков одинаковый: по сети они ходят номерами.
    const q = rng(4242), lots = [];
    for (const L of D.city?.a?.lot || []) {
      const p = [];
      for (let i = 0, x = 0, z = 0; i < L.length; i += 2) p.push([(x += L[i]) / 10, (z += L[i + 1]) / 10]);
      const c = p.reduce((s, e) => [s[0] + e[0] / p.length, s[1] + e[1] / p.length], [0, 0]);
      const d = Math.max(Math.abs(c[0]), Math.abs(c[1]));
      const e = Math.min(...EXTRA.hubs.map((h) => Math.max(0, Math.hypot(h[0] - c[0], h[1] - c[1]) - h[2])));
      if (d > 306 && d < 700) lots.push({ p, c, d });
      else if (!e) lots.push({ p, c, d, east: true }); // восточные стоянки: у метро и во дворах
    }
    const crowd = new Map(), block = ([x, z]) => Math.floor(x / 90) + ',' + Math.floor(z / 90);
    // проезжая часть: машина не должна стоять на ней ни носом, ни хвостом
    const way = [];
    for (const R of D.city?.r || []) {
      if (R[0] > 2) continue;
      for (let i = 3, x = 0, z = 0, o = null; i < R.length; i += 2) {
        const e = [(x += R[i]) / 10, (z += R[i + 1]) / 10];
        if (
          o && (Math.max(Math.abs(e[0]), Math.abs(e[1])) < 800 ||
            EXTRA.hubs.some((h) => Math.hypot(h[0] - e[0], h[1] - e[1]) < h[2] + 60))
        ) way.push([o, e, R[1] / 20]);
        o = e;
      }
    }
    // gap не больше GAP: с таким запасом отрезки разложены по клеткам
    const GAP = 2.2,
      wayAt = catalog(way, ([a, b, w]) => [
        Math.min(a[0], b[0]) - w - GAP,
        Math.min(a[1], b[1]) - w - GAP,
        Math.max(a[0], b[0]) + w + GAP,
        Math.max(a[1], b[1]) + w + GAP,
      ]);
    const onWay = (x, z, gap) =>
      wayAt(x, z).some(([a, b, w]) => {
        const dx = b[0] - a[0], dz = b[1] - a[1];
        const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
        return Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z) < w + gap;
      });
    // на востоке стоянок сотни: перемешиваем, чтобы машины разошлись по всем дворам
    const road = (x, z) => onWay(x, z, 0);
    for (const e of lots) {
      e.plan = parkPlan(e.p, road);
      // карманы у дороги видны всем, кто едет мимо: их занимаем раньше дальних стоянок
      e.k = e.east ? 1e4 + q() * 1e4 * (e.plan && e.plan.d < 7 && e.plan.w > 14 ? 0.35 : 1) : e.d;
    }
    lots.sort((a, b) => a.k - b.k);
    const EAST = 380;
    let all = 0, more = 0;
    for (const { p, c, east, plan: e } of lots) {
      if (east ? more >= EAST : all >= 170) continue;
      if (!e) continue;
      // места по порядку заняли бы один угол большой стоянки, поэтому перемешиваем
      const S = stalls(e), B = block(c), most = Math.min(12, Math.ceil(S.length * 0.5));
      for (let i = S.length - 1; i > 0; i--) {
        const k = Math.floor(q() * (i + 1));
        [S[i], S[k]] = [S[k], S[i]];
      }
      const gap = e.kind === 'along' ? 0.8 : e.kind === 'slant' ? 1.7 : 2.1;
      let n = 0;
      for (const { x, z, a } of S) {
        if (n >= most || (east ? more >= EAST || (crowd.get(B) || 0) >= 11 : all >= 170)) break;
        const type = q.pick(TYPES), color = q.pick(HUES), turn = e.kind !== 'slant' && q() < 0.4 ? Math.PI : 0;
        const dirt = q.range(0.55, 0.95), snow = q.range(0.35, 1), skew = q.range(-0.05, 0.05);
        const near = e.kind === 'along' ? 5.4 : 2.45;
        if (!inside(x, z, p) || onWay(x, z, gap) || list.some((o) => Math.hypot(o.x - x, o.z - z) < near)) continue;
        list.push({ x, z, y: 0, a: a + turn + skew, type, color, dirt, snow });
        if (east) {
          more++;
          crowd.set(B, (crowd.get(B) || 0) + 1);
        } else all++;
        n++;
      }
    }
  }
  await breath(32);
  list.push({ x: 5000, z: 5000, a: 0, y: 0, type: 'med', color: '#f3f5f6', tag: 'med', dirt: 0.12, snow: 0.3 }); // скорая ждёт за картой
  // поток на большой улице; номера в списке у всех одинаковые, поэтому и на телефоне их столько же
  for (let i = 0; i < 9; i++) {
    const o = {
      type: ['sedan', 'taxi', 'geely', lite ? 'van' : 'buhg', 'lada', 'taxi', 'pickup', 'hatch', 'cargo'][i],
      color: [1, 5].includes(i) ? '#f2b807' : HUES[(i * 5 + 1) % HUES.length],
    };
    list.push({ x: 5000 + i * 9, z: 5100, a: 0, y: 0, dirt: 0.6, snow: 0.3, flow: true, ...o });
  }
  // ещё наряды: ждут за картой, пока не позовут
  // по нарастающей: буханка, чёрная «семёрка», Отдел тишины, военная буханка, броневик и ещё один бобик.
  // Список одинаковый и на компе, и на телефоне: по сети машины ходят номерами, лишняя сдвинула бы все следующие
  const army = '#687049',
    LAW = [
      ['uaz', 'uaz', '#f1f5fb'],
      ['buh', 'buh', '#f1f5fb'],
      ['sev', 'lada', '#08090b'],
      ['quiet', 'sedan', '#08090b'],
      ['army', 'buhv', army],
      ['tigr', 'tigr', army],
      ['uaz', 'uaz', '#f1f5fb'],
    ];
  LAW.forEach(([kit, type, color], i) =>
    list.push({ x: 5000, z: 5030 + i * 9, a: 0, y: 0, type, color, tag: 'patrol', kit, dirt: 0.15, snow: 0.35 })
  );
  // Восток: машины вдоль дворовых проездов, прижаты к бордюру, проехать рядом можно.
  // Список в самом конце и от своего счётчика: номера остальных машин не сдвигаются, порядок у всех одинаковый
  const alongYards = (seed, left, zone) => {
    const q = rng(seed), S = 40, near = new Map(), key = (x, z) => Math.floor(x / S) + ',' + Math.floor(z / S);
    const line = (R, i0) => {
      const p = [];
      for (let i = i0, x = 0, z = 0; i + 1 < R.length; i += 2) p.push([(x += R[i]) / 10, (z += R[i + 1]) / 10]);
      return p;
    };
    const add = (kind, a, b, o) => { // отрезок во все клетки, до которых от него меньше 30 м
      const x0 = Math.min(a[0], b[0]) - 30, x1 = Math.max(a[0], b[0]) + 30;
      const z0 = Math.min(a[1], b[1]) - 30, z1 = Math.max(a[1], b[1]) + 30;
      for (let x = Math.floor(x0 / S); x <= Math.floor(x1 / S); x++) {
        for (let z = Math.floor(z0 / S); z <= Math.floor(z1 / S); z++) {
          const k = x + ',' + z;
          if (!near.has(k)) near.set(k, { way: [], wall: [] });
          near.get(k)[kind].push([a, b, o]);
        }
      }
    };
    const dist = (a, b, x, z) => {
      const dx = b[0] - a[0], dz = b[1] - a[1];
      const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
      return Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z);
    };
    const pads = (D.city?.a?.lot || []).map((L) => line(L, 0)).filter((e) => e.length && zone(e[0][0], e[0][1]));
    const yards = [];
    for (const R of D.city?.r || []) {
      const p = line(R, 3);
      if (R[0] > 3 || !p.some((e) => zone(e[0], e[1]))) continue;
      const o = { p, w: R[1] / 10, c: R[0] };
      for (let i = 1; i < p.length; i++) add('way', p[i - 1], p[i], o);
      if (o.c === 2 && o.w > 4.2 && o.w < (TOWN ? 6.4 : 5.8)) yards.push(o);
    }
    for (const b of D.city?.b || []) {
      const p = line(b, 2);
      if (!zone(p[0][0], p[0][1])) continue;
      for (let i = 0; i < p.length; i++) add('wall', p[i], p[(i + 1) % p.length]);
    }
    for (let i = yards.length - 1; i > 0; i--) { // по всем дворам понемногу, а не подряд
      const j = Math.floor(q() * (i + 1));
      [yards[i], yards[j]] = [yards[j], yards[i]];
    }
    for (const o of yards) {
      let mine = 0;
      for (let i = 1; i < o.p.length && left > 0 && mine < 5; i++) {
        const a = o.p[i - 1], b = o.p[i], L = len(a, b);
        if (L < 14) continue;
        const u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], side = q() < 0.5 ? 1 : -1, off = side * (o.w / 2 - 0.72);
        for (let s = 5 + q() * 5; s < L - 5 && left > 0 && mine < 5; s += 5.7 + q() * 0.9) {
          const go = q() < 0.62, type = q.pick(TYPES), color = q.pick(HUES), turn = q() < 0.14 ? Math.PI : 0;
          const dirt = q.range(0.55, 0.95), snow = q.range(0.35, 1), skew = q.range(-0.03, 0.03);
          const x = a[0] + u[0] * s - u[1] * off, z = a[1] + u[1] * s + u[0] * off, N = near.get(key(x, z));
          if (!go || !N || !zone(x, z)) continue;
          const wall = N.wall.reduce((m, e) => Math.min(m, dist(e[0], e[1], x, z)), 99);
          if (wall < 3 || wall > 28) continue; // не в арке, не под стеной и не вдали от домов
          // съезды и дорожки поперёк не загораживаем
          if (N.way.some(([c, d, e]) => e !== o && dist(c, d, x, z) < e.w / 2 + (e.c > 2 ? 2.3 : 4))) continue;
          if (list.some((e) => Math.hypot(e.x - x, e.z - z) < 5.3) || pads.some((e) => inside(x, z, e))) continue;
          const face = Math.atan2(-u[1], u[0]) + (side > 0 ? 0 : Math.PI) + turn + skew; // вдоль проезда, по правой стороне
          list.push({ x, z, y: 0, a: face, type, color, dirt, snow });
          mine++;
          left--;
        }
      }
    }
  };
  const east = (x, z) => (!TOWN || x > AREA.x0) && EXTRA.hubs.some((h) => Math.hypot(h[0] - x, h[1] - z) < h[2]);
  alongYards(9091, TOWN ? 300 : 170, east);
  // остальной город: запад, юг и середина. Тоже в хвосте списка, чтобы номера не сдвинулись
  alongYards(9173, 260, (x, z) => !east(x, z) && Math.max(Math.abs(x), Math.abs(z)) > 340 && z > -640);
  // на крутом склоне никто не паркуется. Из списка не выкидываем, а ставим за карту: номера машин не сдвигаются
  list.forEach((c, i) => {
    if (c.tag || c.open || Math.hypot(...world.grad(c.x, c.z, 1.2)) < 0.165) return;
    c.x = 5000 + (i % 40) * 8;
    c.z = 5060 + Math.floor(i / 40) * 8;
    c.y = 0;
  });
  const fx = makeFx(scene, world),
    autos = makeAutos({
      start: TOWN ? D.town.spawn : PLAYER.start,
      scene,
      world,
      fx,
      list,
      thaw: (...a) => G.thaw(...a),
      near: Q.by(12, 7, 6, 5),
    }),
    blackCar = autos.cars[0];
  autos.cars.forEach((o) => {
    if (o.tag === 'audi') o.name = 'Audi';
    if (o.tag === 'dad') o.name = 'Октавию';
    if (o.type === 'p911') o.name = 'Porsche 911';
    if (o.type === 'skyline') o.name = 'Скайлайн';
    if (o.type === 'rally') o.name = 'раллийную тачку';
    if (o.type === 'tractor') o.name = 'трактор';
    o.name ||= {
      silvia: 'Сильвию',
      bmw: 'бэху',
      lambo: 'Ламбу',
      gelik: 'Гелик',
      geely: 'Geely',
      taxi: 'Яндекс.Такси',
      pickup: 'пикап',
      uazik: 'уазик',
      buhg: 'буханку',
      cargo: 'фургон',
    }[o.type];
    if (o.tag === 'uaz') o.name = 'УАЗ патруля';
    if (o.kit) {
      o.name = {
        uaz: 'УАЗ патруля',
        buh: 'буханку',
        sev: 'чёрную семёрку',
        quiet: 'машину Отдела тишины',
        army: 'военную буханку',
        tigr: 'броневик',
      }[o.kit];
    }
    if (o.tag === 'med') o.name = 'скорую';
  });
  // маячки: два синих огня по очереди
  const beaconOf = (o, ux, uy, uz, solo) => {
      const [c, g] = canvas(64),
        q = g.createRadialGradient(32, 32, 1, 32, 32, 32);
      q.addColorStop(0, 'rgba(190,215,255,1)');
      q.addColorStop(0.18, 'rgba(60,110,255,.85)');
      q.addColorStop(1, 'rgba(10,40,255,0)');
      g.fillStyle = q;
      g.fillRect(0, 0, 64, 64);
      const L = [-uz, uz].map((z) => {
        const s = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: tex(c, { repeat: false }),
            transparent: true,
            depthWrite: false,
            fog: false,
            blending: THREE.AdditiveBlending,
          }),
        );
        s.scale.setScalar(1.1);
        s.userData.z = z;
        s.userData.live = true;
        scene.add(rigid(s));
        return s;
      });
      o.beam = o.tag === 'uaz' ? 1 : 0;
      return (t) => {
        const far = !o.beam || o.lampOut || o.wreck || o.burning ||
            Math.hypot(cam.position.x - o.pos.x, cam.position.z - o.pos.z) > 150,
          k = (t * 2.2) % 1;
        for (const [i, s] of L.entries()) {
          const u = (k * 2) % 1;
          s.visible = !far && (k < 0.5) === !i && (u < 0.3 || (u > 0.45 && u < 0.75));
          if (s.visible) autos.W(o, ux, uy, solo ? uz : s.userData.z, s.position);
        }
      };
    },
    beacons = autos.cars.filter((o) => {
      const own = ['uaz', 'patrol', 'med'].includes(o.tag);
      // у Отдела тишины один синий маячок на магните, у «семёрки» и военных ничего
      if (own) o.lamp = o.kit === 'quiet' ? [-0.1, 1.53, 0.34, 1] : o.S.lamp;
      return o.lamp;
    }).map((o) => beaconOf(o, ...o.lamp));
  return { autos, beacons, blackCar, carP, fx, lotG, r };
}
