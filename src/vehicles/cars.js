import * as THREE from 'three';
import { canvas, clamp, lerp, merge, paint as colored, tex } from '../core/utils.js';
import { coarse, compact } from '../render/lod.js';
import { lean, weld } from '../render/geometry.js';
import { Q } from '../core/quality.js';
import { flavor, relief } from '../world/terrain.js';
import { carPaint, SPECS } from './car-models.js';
import { CELL, shape } from './car-shapes.js';
import { ask } from '../core/remote.js';
import { bodyKit, CAMB, hold, HUE, NEON, POWER, read, RISE, tunedWheel, write } from './tuning.js';

// Все машины двора. Далёкие рисуются пачкой, ближние становятся настоящими: салон, стёкла, колёса, вмятины, езда.
const V3 = THREE.Vector3;
// Сетки, которые после сборки никто не читает, держим лишь на видеокарте;
// кузов и детали остаются в памяти, по ним лепятся вмятины. Колесо тоже остаётся: настоящей машине вдали
// его упрощают на ходу (thinner).
const ready = (g) => {
  // Грубые копии делят вершины с полной сеткой. Размеры берём с неё сейчас: когда вершины уйдут
  // на видеокарту, посчитать их будет уже не из чего, и отрисовка упадёт.
  for (const L of g.lods) {
    L.forEach((q, i) => {
      const full = g.lods[0][i];
      if (!full.boundingSphere) full.computeBoundingSphere();
      q.boundingSphere ||= full.boundingSphere;
    });
  }
  for (const q of [g.glass, g.whole, g.lights, g.inside, g.steer, ...g.panes.map((q) => q.geo)]) {
    if (q) lean(q);
  }
  return g;
};
// клетка упрощения каждого набора и до скольких метров (в квадрате) он годится
const SIGHT = Q.by(700, 700, 450, 320); // с какого расстояния машину видно вообще
const STEP = Q.by([30, 85, 170], [22, 60, 120], [14, 40, 80], [9, 25, 55]).map((d) => d * d);
export function makeAutos({ scene, world, fx, list, thaw, near: NEAR = 12, start: START }) {
  const FAR = NEAR + 6,
    shadeM = (() => {
      const [c, g] = canvas(128, 64), q = g.createRadialGradient(32, 32, 8, 32, 32, 32);
      q.addColorStop(0, 'rgba(6,7,8,.85)');
      q.addColorStop(0.55, 'rgba(6,7,8,.6)');
      q.addColorStop(1, 'rgba(6,7,8,0)');
      g.fillStyle = q;
      g.setTransform(2, 0, 0, 1, 0, 0);
      g.fillRect(0, 0, 64, 64);
      return new THREE.MeshBasicMaterial({
        map: tex(c, { repeat: false }),
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      });
    })(),
    shadeG = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const geo = {},
    env = { value: null },
    det = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.45,
      metalness: 0.25,
      side: THREE.DoubleSide,
    }),
    inMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, envMapIntensity: 0.9 });
  const lamp = {
      off: new THREE.MeshStandardMaterial({ color: '#5a0d0b', roughness: 0.3 }),
      on: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.75, 0.02, 0.012) }),
    },
    // Модель типа считает фоновый поток (car-shapes.js). order(t) заказывает её заранее, G(t) отдаёт готовую,
    // а если ответа ещё нет, лепит на месте: физике и стёклам сетка нужна сразу.
    jobs = {},
    order = (t, urgent = false) => {
      if (geo[t]) return;
      const job = ask('car', [t], urgent);
      if (!job || jobs[t]) return;
      jobs[t] = job;
      job.then.push(() => {
        delete jobs[t];
        if (!job.error && !geo[t]) geo[t] = ready(job.value);
      });
    },
    G = (t) => (geo[t] ||= ready(shape(t)));
  const glass = new THREE.MeshStandardMaterial({
      color: '#0b0e10',
      roughness: 0.05,
      metalness: 0,
      transparent: true,
      opacity: 0.42,
      envMapIntensity: 1.7,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    glassFar = carPaint('#0a0c0e', { dirt: 0.5, snow: 0.55, roughness: 0.07 });
  const clear = glass.clone();
  clear.opacity = 0.07;
  clear.envMapIntensity = 0.5;
  const thin = glass.clone(); // в машине люди: стекло светлее, чтобы их было видно
  thin.opacity = 0.17;
  const dark = glass.clone(); // тонировка в круг, лобовое полегче
  dark.opacity = 0.86;
  const pane = (o, id, on) => (o.tint && (id !== 'ws' || o.tint > 1) ? dark : on ? thin : glass);
  let dimK = 1;
  let seen = null; // изнутри стекло почти не видно
  const stale = new Set(); // чьи стёкла надо пересобрать перед кадром
  const charD = new THREE.MeshStandardMaterial({
      vertexColors: true,
      color: '#4a423c',
      roughness: 1,
      side: THREE.DoubleSide,
    }),
    charI = new THREE.MeshStandardMaterial({ color: '#0d0b0a', roughness: 1, side: THREE.DoubleSide });
  const m4 = new THREE.Matrix4(),
    qt = new THREE.Quaternion(),
    Yax = new V3(0, 1, 0),
    col = new THREE.Color(),
    tmp = new V3();
  const cars = list.map((c, id) => {
    const S = SPECS[c.type],
      o = {
        id,
        car: true,
        kind: 'car',
        type: c.type,
        color: c.color,
        open: !!c.open,
        flow: !!c.flow, // едет сама, ведёт её vehicles/traffic.js
        tag: c.tag || '',
        kit: c.kit || '', // чья машина в погоне
        color0: c.color,
        tint: +(c.kit === 'sev' || c.kit === 'quiet'), // тонировка: 1 в круг, 2 с лобовым
        tint0: +(c.kit === 'sev' || c.kit === 'quiet'),
        tune: null, // что поставили в мастерской, см. tuning.js
        dirt: c.dirt ?? 0.75,
        snow: c.snow ?? 0.75,
        S,
        pos: new V3(c.x, c.y, c.z),
        a: c.a + Math.PI / 2,
        vx: 0,
        vz: 0,
        w: 0,
        v: 0,
        st: 0,
        pit: 0,
        rol: 0,
        lean: 0,
        dive: 0,
        broken: new Set(),
        live: null,
        used: false,
        hp: 100,
        lost: new Set(),
        flat: new Set(), // пробитые колёса
        K: null,
        segs: [],
      };
    for (let i = 0; i < 4; i++) {
      const s = { ax: 0, az: 0, bx: 0, bz: 0, y0: -5, y1: 0, cam: false, car: o, low: 0.55 };
      o.segs.push(s);
      world.segs.push(s);
    }
    o.home = o.pos.clone();
    o.a0 = o.a;
    seat(o);
    thaw(o.pos.x, o.pos.z, 2.2, 0.3);
    return o;
  });
  function seat(o) { // где стенки машины и на какой высоте она стоит
    const c = Math.sin(o.a),
      s = Math.cos(o.a),
      P = [[o.S.r, -o.S.W], [o.S.f, -o.S.W], [o.S.f, o.S.W], [o.S.r, o.S.W]].map((
        [u, v],
      ) => [o.pos.x + u * c - v * s, o.pos.z + u * s + v * c]);
    P.forEach((p, i) => {
      const q = P[(i + 1) % 4], g = o.segs[i];
      if (g.ax !== p[0] || g.az !== p[1] || g.bx !== q[0] || g.bz !== q[1]) world.wallGrid.astray(g);
      g.ax = p[0];
      g.az = p[1];
      g.bx = q[0];
      g.bz = q[1];
      g.y1 = o.pos.y + 1.1;
    });
  }
  // мировая точка по местной: u вперёд, v вверх, z направо
  const W = (o, u, y, z, out = new V3()) =>
    out.set(
      o.pos.x + u * Math.sin(o.a) - z * Math.cos(o.a),
      o.pos.y + y,
      o.pos.z + u * Math.cos(o.a) + z * Math.sin(o.a),
    );
  const L = (o, x, z) => {
    const dx = x - o.pos.x, dz = z - o.pos.z, s = Math.sin(o.a), c = Math.cos(o.a);
    return [dx * s + dz * c, -dx * c + dz * s];
  };

  // пачки
  const tilt = new THREE.Quaternion(), batch = {};
  // Модель типа лепим не при загрузке, а когда первая такая машина попала в кадр (не больше одной за кадр),
  // остальные дошиваем по одной в фоне. Лепка всего парка сразу была самой долгой частью загрузки,
  // а патрульные и армейские машины до погони вообще стоят за картой.
  const build = (b) => {
    const t = b.t,
      g = G(t),
      mats = [
        carPaint('#fff', SPECS[t].wb ? { dirt: 0.1, snow: 0.35, wb: 1 } : { dirt: 0.75, snow: 0.75 }),
        glassFar,
        flavor(det, 'i'), // у пачки своя копия: тот же материал носят и настоящие машины вблизи
        flavor(lamp.off, 'i'),
      ];
    // четыре набора: вблизи полная модель, дальше грубее. Клетка упрощения везде около одной точки экрана
    const n = b.mine.length;
    b.sets = g.lods.map((src) => {
      const at = () =>
          new THREE.InstancedBufferAttribute(new Float32Array(n * 16), 16).setUsage(THREE.DynamicDrawUsage),
        body = at(),
        win = at(),
        tone = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage);
      const L = src.map((q, i) => {
        const im = new THREE.InstancedMesh(q, mats[i], 1);
        im.instanceMatrix = i === 1 ? win : body;
        if (!i) im.instanceColor = tone;
        im.count = 0;
        im.visible = false;
        im.frustumCulled = false; // кого рисовать, решает cull
        im.matrixAutoUpdate = false; // сама пачка стоит на месте, двигаются экземпляры
        im.userData.live = true;
        im.castShadow = i === 0;
        scene.add(im);
        return im;
      });
      return { L, body, win, tone, n: 0 };
    });
    g.paint.computeBoundingSphere();
    b.r = g.paint.boundingSphere.radius * 1.3 + g.paint.boundingSphere.center.length();
    b.was.fill(-2);
    b.dirty = true;
  };
  for (const t of new Set(list.map((c) => c.type))) {
    const mine = cars.filter((o) => o.type === t), n = mine.length, S = SPECS[t];
    batch[t] = {
      t,
      sets: null, // модели пока нет
      M: new Float32Array(n * 16),
      C: new Float32Array(n * 3),
      off: new Uint8Array(n), // едет или стоит рядом настоящая машина, в пачке её нет
      bare: new Uint8Array(n), // сгорела, стёкол нет
      was: new Int8Array(n).fill(-2),
      // пока модели нет, границы прикидываем по размерам из описания, с запасом
      r: (Math.hypot(S.f - S.r, 2 * S.W) / 2 + 1.5) * 1.3 + 1,
      dirty: true,
      mine,
    };
    mine.forEach((o, i) => {
      o.slot = i;
      paint(o, o.color);
      place(o);
    });
  }
  function paint(o, c) {
    const b = batch[o.type];
    col.set(c).toArray(b.C, o.slot * 3);
    b.dirty = true;
  }
  // Для теней дополнительно нужны только машины в области солнца.
  const ball = new THREE.Sphere();
  let revision = -1;
  function cull(view) {
    const eye = view?.eye, shadow = view?.shadow;
    // стёкла, которые с прошлого кадра разбили или сменили вид
    if (stale.size) {
      for (const f of stale) f();
      stale.clear();
    }
    // дальше этого машин не видно: на слабом устройстве даль короче, и модели дальних типов не лепятся вовсе
    const far2 = eye ? (SIGHT * api.range()) ** 2 : 0;
    let built = false, waiting = 0;
    // Повторно проверяем стоянки только при смене ракурса, преград или теней.
    // Перестановка, покраска, выбитые стёкла и новые модели помечают пачку dirty.
    const reuse = eye && Q.advanced && revision === view.revision;
    revision = view?.revision;
    for (const b of Object.values(batch)) {
      if (reuse && !b.dirty && !b.mine.some((o) => o.flow)) continue;
      let same = !b.dirty;
      b.mine.forEach((o, i) => {
        let k = -1;
        if (!b.off[i]) {
          if (!eye) k = 0;
          else {
            const p = o.pos, d2 = (p.x - eye.x) ** 2 + (p.z - eye.z) ** 2;
            if (d2 > far2 && !shadow) {
              if (b.was[i] !== -1) same = (b.was[i] = -1, false);
              return;
            }
            ball.center.set(p.x, p.y + relief.at(p.x, p.z), p.z);
            ball.radius = b.r;
            if (shadow && shadow.intersectsSphere(ball)) k = 0;
            else if (d2 < far2 && view.frustum.intersectsSphere(ball) && !view.occluded?.(ball)) {
              k = d2 < STEP[0] ? 0 : d2 < STEP[1] ? 1 : d2 < STEP[2] ? 2 : 3;
            }
          }
        }
        if (b.was[i] !== k) {
          b.was[i] = k;
          same = false;
        }
      });
      if (!b.sets) {
        // модели этого типа ещё нет: лепим, если такая машина в кадре, но не больше одной модели за кадр
        b.dirty = true;
        if (!eye || !b.was.some((k) => k >= 0)) continue;
        waiting++;
        if (!geo[b.t]) {
          // модель считает фоновый поток: кадр его не ждёт, машина появится, как только придёт ответ.
          // Потоков нет: лепим сами, как раньше, по одной за кадр
          order(b.t, true);
          if (jobs[b.t] || built) continue;
        }
        build(b);
        built = true;
        waiting--;
        continue; // расставим на следующем кадре: was сброшен
      }
      if (same) continue;
      b.dirty = false;
      for (const s of b.sets) s.n = 0;
      b.mine.forEach((o, i) => {
        const s = b.sets[b.was[i]];
        if (!s) return;
        const m = b.M.subarray(i * 16, i * 16 + 16);
        s.body.array.set(m, s.n * 16);
        if (b.bare[i]) s.win.array.fill(0, s.n * 16, s.n * 16 + 16);
        else s.win.array.set(m, s.n * 16);
        s.tone.array.set(b.C.subarray(i * 3, i * 3 + 3), s.n * 3);
        s.n++;
      });
      for (const s of b.sets) {
        for (const im of s.L) {
          im.count = s.n;
          im.visible = s.n > 0;
        }
        if (s.n) s.body.needsUpdate = s.win.needsUpdate = s.tone.needsUpdate = true;
      }
    }
    // все нужные в кадре модели на месте: один раз перепекаем тени, в первый проход этих машин ещё не было
    if (built || late) late = waiting > 0 || (api.shadows?.(), false);
  }
  // В фоне: по одной модели за раз, сначала тех машин, что ближе к игроку. Пока человек на стартовом экране,
  // лепим подряд, кадр за кадром: рывков там не видно. В игре не чаще раза в секунду, чтобы не дёргало.
  // Заранее лепим только то, что стоит рядом: модель занимает от двух до десяти мегабайт,
  // а патруль и армия до погони стоят за картой и могут не понадобиться вовсе. Подъедут: слепятся по ходу.
  let late = false, spare = 0;
  const AHEAD = Q.by(260, 260, 220, 170) ** 2;
  const prebuild = (dt, eye) => {
    if ((spare -= dt) > 0) return;
    spare = api.idle() ? 0 : 1;
    let best = null, near = AHEAD;
    for (const b of Object.values(batch)) {
      if (b.sets) continue;
      for (const o of b.mine) {
        const d = (o.pos.x - eye.x) ** 2 + (o.pos.z - eye.z) ** 2;
        if (d < near) [near, best] = [d, b];
      }
    }
    if (!best) return;
    if (!geo[best.t]) {
      order(best.t);
      if (jobs[best.t]) { // поток считает: заглянем через кадр
        spare = 0;
        return;
      }
    }
    build(best);
  };
  // На обычном устройстве всё, что стоит рядом с началом, заказываем потокам сразу: к первому кадру модели готовы.
  // Остальной парк лепится, когда к нему подъехали: сотня мегабайт на машины за три квартала никому не нужна.
  if (!Q.weak) {
    for (const [t, b] of Object.entries(batch)) {
      if (b.mine.some((o) => (o.pos.x - START[0]) ** 2 + (o.pos.z - START[1]) ** 2 < AHEAD)) order(t);
    }
  }
  cull(null);
  function place(o, hide) {
    {
      const [gx, gz] = world.grad(o.pos.x, o.pos.z, 1.2);
      m4.compose(
        o.pos,
        qt.setFromAxisAngle(Yax, o.a - Math.PI / 2).premultiply(
          tilt.setFromUnitVectors(Yax, tmp.set(-gx, 1, -gz).normalize()),
        ),
        tmp.set(1, 1, 1),
      );
    }
    const b = batch[o.type];
    m4.toArray(b.M, o.slot * 16);
    b.off[o.slot] = hide ? 1 : 0;
    b.bare[o.slot] = o.wreck ? 1 : 0;
    b.dirty = true;
  }

  function promote(o) {
    if (o.live || o.big) return;
    const g = G(o.type),
      root = new THREE.Group(),
      body = new THREE.Group(),
      mat = o.mat ||= carPaint(o.color, {
        dirt: o.dirt,
        snow: o.snow,
        ...(o.tag === 'black' ? { roughness: 0.16 } : o.S.wb ? { wb: 1 } : {}),
      });
    if (env.value) {
      mat.envMap = env.value;
      mat.envMapIntensity = dimK;
    }
    root.rotation.order = 'YZX';
    root.add(body);
    if (o.wreck) mat.userData.u.uChar.value = 1;
    const dm = o.wreck ? charD : det,
      add = (q, m, p = body) => {
        const e = new THREE.Mesh(q, m);
        p.add(e);
        return e;
      };
    const l = {
      root,
      body,
      paint: add(o.dent?.paint || g.paint, mat),
      detail: add(o.dent?.detail || g.detail, dm),
      panes: {},
    };
    l.salon = add(g.inside, o.wreck ? charI : inMat);
    if (o.dent) l.salon.scale.z = 0.9;
    l.lights = add(g.lights, o.wreck ? charI : o.tag === 'black' ? lamp.on : lamp.off);
    l.panes = panesOf(o, g, add);
    l.steer = new THREE.Group();
    l.steer.position.set(...g.steerAt);
    l.steer.rotation.z = 0.42;
    l.wheel = add(g.steer, inMat, l.steer);
    body.add(l.steer);
    l.wheels = g.wheelsAt.map(([x, y, z, s, big = 1], i) => {
      const h = new THREE.Group(), e = add(g.wheel, dm, h);
      h.visible = !o.lost.has(i);
      e.scale.setScalar(big);
      h.position.set(x, y, z);
      if (s < 0) e.rotation.y = Math.PI;
      h.userData = { front: x > 0, s, e, y, z, R: o.S.R * big };
      root.add(h);
      return h;
    });
    {
      const e = add(shadeG, shadeM, root);
      e.scale.set((o.S.f - o.S.r) * 1.12, 1, o.S.W * 2.7);
      e.position.set((o.S.f + o.S.r) / 2, 0.035, 0);
      e.renderOrder = 1;
    }
    l.paint.castShadow = true;
    o.live = l;
    o.K0 ||= {
      name: 'за руль',
      seat: g.eye[1] - 1.76,
      back: g.eye[0] - 0.13,
      side: -g.eye[2],
      eye: g.eye,
      max: o.S.max || (o.type === 'lada' || o.type === 'wagon' ? 17 : 21),
      fast: o.S.fast || (o.type === 'audi' ? 29 : 25),
    };
    o.K ||= { ...o.K0 };
    if (o.tune) dress(o);
    place(o, true);
    pose(o, 1);
    scene.add(root);
  }
  // ── живая машина издалека: сетка грубее, салон и людей за тонированным стеклом не рисуем ──
  const lows = new WeakMap(),
    CELLS = [0, 0.034, 0.09],
    REACH = matchMedia('(pointer: coarse)').matches ? [15, 38] : [24, 58];
  let made = 0;
  const thinner = (e, k) => {
    const u = e.userData, full = e.geometry === u.low ? u.full : e.geometry;
    if (!k) {
      e.geometry = full;
      return;
    }
    let q = lows.get(full);
    if (!q) lows.set(full, q = []);
    if (!q[k]) {
      if (made > 0) return; // одна деталь за раз, чтобы картинка не дёргалась
      made++;
      q[k] = coarse(full, CELLS[k]);
    }
    u.full = full;
    e.geometry = u.low = q[k];
  };
  function ease(o, d) {
    const l = o.live, k = o === api.mine() || o === seen ? 0 : d < REACH[0] ? 0 : d < REACH[1] ? 1 : 2;
    if (!k && !l.lv) return;
    l.lv = k;
    thinner(l.paint, k);
    thinner(l.detail, k);
    for (const e of l.kit || []) if (e.material === o.mat || e.material === det) thinner(e, k);
    for (const h of l.wheels) thinner(h.userData.e, k);
    const shut = k === 2 && !o.wreck && !o.broken.size;
    l.shut = shut;
    l.salon.visible = l.steer.visible = !shut;
    if (shut && !l.far) {
      l.far = new THREE.Mesh(G(o.type).glass, glassFar);
      l.body.add(l.far);
    }
    if (l.far) l.far.visible = shut;
    l.panes.hide(shut);
  }
  // ── что поставили в мастерской ──
  const glowT = (() => {
    const [c, g] = canvas(128, 128), q = g.createRadialGradient(64, 64, 14, 64, 64, 64);
    q.addColorStop(0, 'rgba(255,255,255,1)');
    q.addColorStop(0.55, 'rgba(255,255,255,.55)');
    q.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = q;
    g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  })();
  const kits = new Map();
  function dress(o) {
    const t = o.tune || read(''), l = o.live, S = o.S, dm = o.wreck ? charD : det;
    o.color = t[0] ? HUE[t[0] - 1][1] : o.color0;
    o.sus = RISE[t[2]];
    o.camb = CAMB[t[7]];
    o.tint = t[13] || o.tint0;
    [o.boost] = POWER[t[15]];
    o.hold = hold(t);
    if (!o.wreck) paint(o, o.color);
    if (!l) return;
    o.K.max = o.K0.max * POWER[t[15]][1];
    o.K.fast = o.K0.fast * POWER[t[15]][1];
    if (!o.wreck) o.mat.color.set(o.color);
    o.mat.roughness = [o.tag === 'black' ? 0.16 : 0.24, 0.82, 0.3, 0.04][t[1]];
    o.mat.metalness = [0.1, 0.05, 0.72, 1][t[1]];
    if (t[1] === 3 || (t[1] && !o.mat.userData.clean)) o.mat.userData.u.uDirt.value = Math.min(o.dirt, 0.12);
    for (const m of l.kit || []) m.removeFromParent();
    l.kit = [];
    const put = (g, m, p = l.body) => {
      const e = new THREE.Mesh(g, m);
      p.add(e);
      l.kit.push(e);
      return e;
    };
    const kk = [o.type, ...t.slice(8, 13)].join();
    if (!kits.has(kk)) kits.set(kk, bodyKit(S, t));
    const kit = kits.get(kk);
    if (kit.body) put(kit.body, o.mat).castShadow = true;
    if (kit.detail) put(kit.detail, dm).castShadow = true;
    if (t[14] && !o.wreck) { // неон под днищем
      const m = new THREE.MeshBasicMaterial({
          map: glowT,
          color: NEON[t[14] - 1],
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          fog: false,
        }),
        e = put(shadeG, m, l.root);
      e.scale.set((S.f - S.r) * 1.3, 1, S.W * 3.6);
      e.position.set((S.f + S.r) / 2, 0.045, 0);
      e.renderOrder = 2;
      l.neon = m;
      m.opacity = 0.3 + 0.7 * (1 - dimK);
    } else l.neon = null;
    const own = t[3] || t[4] || t[5] || t[6];
    for (const h of l.wheels) {
      const u = h.userData;
      u.e.geometry = own ? tunedWheel(S.R, t) : G(o.type).wheel;
      u.wide = own ? [0, 0, 0.008, 0.02][t[3]] : 0; // широкие стоят чуть наружу
    }
    for (const [id, e] of Object.entries(l.panes)) if (seen !== o) e.material = pane(o, id, o.manned);
  }
  // У машины с десяток стёкол, и каждое было своим мешем: шесть машин рядом давали шестьдесят вызовов отрисовки
  // ради пары тысяч треугольников. Пока все стёкла целы и одного вида, рисуем их одним общим мешем (он же у пачки).
  // Разбили стекло или часть затонирована: эта машина возвращается к отдельным стёклам.
  // Наружу отдаём то же, что и раньше: у каждого стекла есть visible и material.
  function panesOf(o, g, add) {
    const P = {}, st = {}, each = {}, all = g.glass && g.panes.length > 1 ? add(g.glass, glass) : null;
    let off = false; // издали стёкла заменяет одно тёмное (см. выше): тогда наши прячем слоем
    if (all) all.renderOrder = 2;
    const sync = () => {
      const m0 = st[g.panes[0].id].mat, one = !!all && g.panes.every((q) => st[q.id].vis && st[q.id].mat === m0);
      if (all) {
        all.visible = one;
        if (one) all.material = m0;
      }
      for (const q of g.panes) {
        const s = st[q.id];
        if (one) {
          if (each[q.id]) each[q.id].visible = false;
          continue;
        }
        const e = each[q.id] ||= Object.assign(add(q.geo, s.mat), { renderOrder: 2 });
        e.visible = s.vis;
        e.material = s.mat;
      }
      for (const e of [all, ...Object.values(each)]) if (e) e.layers.mask = off ? 0 : 1;
    };
    Object.defineProperty(P, 'hide', {
      value: (v) => {
        off = v;
        sync();
      },
    });
    for (const q of g.panes) {
      const s = st[q.id] = { vis: !o.broken.has(q.id), mat: pane(o, q.id) };
      P[q.id] = {
        get visible() {
          return s.vis;
        },
        set visible(v) {
          s.vis = v;
          stale.add(sync);
        },
        get material() {
          return s.mat;
        },
        set material(m) {
          s.mat = m;
          stale.add(sync);
        },
      };
    }
    if (g.panes.length) sync();
    return P;
  }
  function demote(o) {
    if (!o.live || o.used) return;
    scene.remove(o.live.root);
    o.live = null;
    place(o);
  }
  function pose(o, dt) {
    const s = Math.sin(o.a),
      c = Math.cos(o.a),
      h = (u, z) => world.height(o.pos.x + u * s - z * c, o.pos.z + u * c + z * s, o.pos.y + 0.1),
      hf = h(1.25, 0),
      hb = h(-1.25, 0),
      hl = h(0, -0.7),
      hr = h(0, 0.7),
      k = Math.min(1, dt * 12),
      y = (hf + hb + hl + hr) / 4;
    if (o.pos.y > y + 0.25) {
      o.vy = (o.vy || 0) - 14 * Math.min(dt, 0.05);
      o.pos.y = Math.max(y, o.pos.y + o.vy * Math.min(dt, 0.05));
    } else {
      o.vy = 0;
      o.pos.y += (y - o.pos.y) * k;
    }
    o.pit += (Math.atan2(hf - hb, 2.5) - o.pit) * k;
    o.rol += (Math.atan2(hr - hl, 1.4) - o.rol) * k;
    const R = o.live.root;
    R.position.copy(o.pos);
    let hx = 0, hz = 0;
    if (o.hop) {
      o.hop.t += Math.min(dt, 0.05);
      const k = Math.min(1, o.hop.t / o.hop.d), e = Math.sin(k * Math.PI);
      hx = o.hop.x * e;
      hz = o.hop.z * e;
      if (k >= 1) o.hop = null;
    }
    R.rotation.set(-o.rol + hx, o.a - Math.PI / 2, o.pit + hz);
    let tx = 0, tz = 0;
    for (const i of o.lost) {
      const [x, , z] = G(o.type).wheelsAt[i];
      tz += x > 0 ? -0.045 : 0.045;
      tx += z > 0 ? 0.07 : -0.07;
    }
    for (const i of o.flat) {
      if (o.lost.has(i)) continue;
      const [x, , z] = G(o.type).wheelsAt[i];
      tz += x > 0 ? -0.018 : 0.018;
      tx += z > 0 ? 0.028 : -0.028;
    }
    o.live.body.rotation.set(o.lean + tx, 0, o.dive + tz);
    o.live.body.position.y = (o.sus || 0) + (o.lost.size ? -0.05 - o.lost.size * 0.03 : 0) - o.flat.size * 0.012;
    for (const [i, w] of o.live.wheels.entries()) {
      const u = w.userData;
      w.position.y = u.y - (o.flat.has(i) ? u.R * 0.17 : 0); // сел на обод
      u.e.rotation.z -= ((o.v * dt) / u.R) * (u.s < 0 ? -1 : 1) * (dt < 0.2 ? 1 : 0);
      w.rotation.y = u.front ? -o.st * 0.5 : 0;
      w.rotation.x = -u.s * (o.camb || 0);
      w.position.z = u.z + u.s * (u.wide || 0);
    }
    o.live.wheel.rotation.x = o.st * 2.2;
  }

  // вмятина: продавить железо и детали вокруг точки
  function dent(o, u, y, z, nx, nz, rad, deep) {
    if (!o.live) return;
    o.used = true;
    const g = G(o.type);
    if (!o.dent) {
      o.dent = { paint: g.paint.clone(), detail: g.detail.clone() };
      o.live.paint.geometry = o.dent.paint;
      o.live.detail.geometry = o.dent.detail;
    }
    o.live.salon.scale.z = 0.9;
    for (const q of [o.dent.paint, o.dent.detail]) {
      const P = q.attributes.position, N = q.attributes.normal, A = P.array;
      for (let i = 0; i < A.length; i += 3) {
        const dx = A[i] - u;
        if (Math.abs(dx) > rad) continue;
        const d2 = dx * dx + ((A[i + 1] - y) * 0.8) ** 2 + (A[i + 2] - z) ** 2;
        if (d2 > rad * rad) continue;
        const e = 1 - Math.sqrt(d2) / rad,
          j = Math.sin(A[i] * 31 + A[i + 1] * 47) * Math.cos(A[i + 2] * 39 + A[i + 1] * 23),
          f = e * e * (3 - 2 * e) * deep * (0.85 + j * 0.45);
        A[i] += nx * f;
        const lim = Math.abs(A[i]) < 1.15 ? 0.07 : 0.3,
          z0 = q.userData.z0 ||= Float32Array.from({ length: A.length / 3 }, (_, k) => A[k * 3 + 2]);
        A[i + 2] = clamp(A[i + 2] + nz * f, z0[i / 3] - lim, z0[i / 3] + lim);
        A[i + 1] -= f * 0.12;
        N.array[i] += j * e * 0.55;
        N.array[i + 1] += j * e * 0.35;
        N.array[i + 2] -= j * e * 0.55;
      }
      P.needsUpdate = N.needsUpdate = true;
    }
  }
  function smash(o, id, vel = [0, 0, 0]) {
    if (o.big || o.broken.has(id)) return false;
    promote(o);
    const q = G(o.type).panes.find((e) => e.id === id);
    if (!q) return false;
    o.broken.add(id);
    o.used = true;
    o.live.panes[id].visible = false;
    if (id !== 'ws' && id !== 'rs') o.open = true;
    const c = Math.abs(Math.sin(o.a)), s = Math.abs(Math.cos(o.a)), at = W(o, q.c.x, q.c.y, q.c.z);
    fx.burst(at, 46, { spread: [(q.s.x * c + q.s.z * s) / 2, q.s.y / 2, (q.s.x * s + q.s.z * c) / 2], vel, kick: 1.2 });
    api.hurt(o, 0.5, true);
    api.sound('glass', at);
    return true;
  }
  function puncture(o, i) {
    promote(o);
    o.flat.add(i);
    o.used = true;
    const [x, y, z] = G(o.type).wheelsAt[i], at = W(o, x, y, z * 1.1);
    fx.burst(at, 12, { color: '#15161a', spread: [0.08, 0.08, 0.08], vel: [0, 0.8, 0], kick: 1.2, size: 0.014 });
    api.sound('tyre', at);
    if (o !== api.mine()) pose(o, 0.3);
  }
  // мигалку разбили: гаснет, колпаки осыпались, осталась полоса
  function unlamp(o, dir) {
    o.lampOut = true;
    o.used = true;
    const [lx, ly, lz, solo] = o.lamp, g = G(o.type);
    if (!o.dent) {
      o.dent = { paint: g.paint.clone(), detail: g.detail.clone() };
      o.live.paint.geometry = o.dent.paint;
      o.live.detail.geometry = o.dent.detail;
    }
    if (!solo) {
      for (const q of [o.dent.paint, o.dent.detail]) {
        const A = q.attributes.position.array, y0 = ly - 0.07;
        for (let i = 0; i < A.length; i += 3) {
          if (A[i + 1] > y0 && Math.abs(A[i] - lx) < 0.22) {
            A[i + 1] = y0 + (A[i + 1] - y0) * (0.12 + 0.3 * Math.abs(Math.sin(A[i + 2] * 41 + A[i] * 67)));
          }
        }
        q.attributes.position.needsUpdate = true;
      }
    }
    for (const z of solo ? [lz] : [lz, -lz]) {
      fx.burst(W(o, lx, ly, z), 26, {
        color: '#3f6cff',
        spread: [0.08, 0.05, 0.16],
        vel: [dir.x * 1.6, 1.2, dir.z * 1.6],
        kick: 1.3,
      });
    }
    api.sound('glass', W(o, lx, ly, 0));
  }
  const api = {
    plow: () => 1,
    sound: () => {},
    shake: () => {},
    mine: () => null,
    hurt: () => {},
    shadows: () => {},
    idle: () => false, // игрок ещё на стартовом экране
    range: () => 1, // доля дальности прорисовки, её задаёт игра
  };
  function crash(o, u, z, nx, nz, imp) { // удар: местная точка и направление внутрь
    if (imp < 1.6) return;
    if (o.big) { // автобусу всё нипочём: гремит и трясётся
      api.sound('crash', o.pos, imp);
      if (o === api.mine()) api.shake(Math.min(0.8, imp / 18));
      return;
    }
    dent(o, u, 0.62, z, nx, nz, 0.5 + Math.min(0.6, imp * 0.045), Math.min(0.3, 0.02 + imp * 0.018));
    // от аварий машина мнётся и дымит, но не горит: горит она от огня, пуль и взрывов
    api.hurt(o, imp > 5 ? (imp - 4) * 0.7 : 0, true);
    api.sound('crash', o.pos, imp);
    if (o === api.mine()) api.shake(Math.min(1, imp / 14));
    if (imp > 6.5) {
      const g = G(o.type);
      let b = null;
      for (const q of g.panes) {
        const d = Math.hypot(q.c.x - u, q.c.z - z);
        if (!o.broken.has(q.id) && (!b || d < b.d)) b = { d, id: q.id };
      }
      if (b) smash(o, b.id, [o.vx * 0.4, 1, o.vz * 0.4]);
    }
  }
  function collide(o) {
    const s = Math.sin(o.a), c = Math.cos(o.a), R = o.S.W + 0.04, D = (o.S.f - o.S.r) / 2 - R;
    const keep = api.plow(o);
    if (keep < 1) {
      o.vx *= keep;
      o.vz *= keep;
      if (keep < 0.9) crash(o, o.v < 0 ? o.S.r : o.S.f, 0, o.v < 0 ? 1 : -1, 0, 2.2);
    }
    for (const d of [D, 0, -D]) {
      const x = o.pos.x + s * d, z = o.pos.z + c * d, q = { x, y: o.pos.y + 0.35, z };
      world.resolve(q, R, true);
      const cx = q.x - x, cz = q.z - z, k = Math.hypot(cx, cz);
      if (k > 1e-5) {
        const nx = cx / k, nz = cz / k, imp = -(o.vx * nx + o.vz * nz);
        o.pos.x += cx;
        o.pos.z += cz;
        if (d) o.a += clamp(((cx * c - cz * s) / d) * 0.6, -0.08, 0.08);
        if (imp > 0) {
          o.vx += nx * imp * 1.18;
          o.vz += nz * imp * 1.18;
          const [u, w] = L(o, x - nx * R, z - nz * R);
          crash(o, clamp(u, o.S.r, o.S.f), w, nx * s + nz * c, -nx * c + nz * s, imp);
        }
      }
    }
    for (const e of cars) { // железо о железо
      if (
        e === o || Math.abs(e.pos.x - o.pos.x) > 5 || Math.abs(e.pos.z - o.pos.z) > 5 || Math.abs(e.pos.y - o.pos.y) > 2
      ) continue;
      const es = Math.sin(e.a), ec = Math.cos(e.a), eR = e.S.W + 0.04, eD = (e.S.f - e.S.r) / 2 - eR;
      for (const d of [D, 0, -D]) {
        for (const b of [eD, 0, -eD]) {
          const ax = o.pos.x + s * d,
            az = o.pos.z + c * d,
            bx = e.pos.x + es * b,
            bz = e.pos.z + ec * b,
            k = Math.hypot(ax - bx, az - bz);
          if (k >= R + eR || k < 1e-4) continue;
          promote(e);
          e.used = true;
          const nx = (ax - bx) / k, nz = (az - bz) / k, p = R + eR - k;
          o.pos.x += nx * p * 0.55;
          o.pos.z += nz * p * 0.55;
          e.pos.x -= nx * p * 0.45;
          e.pos.z -= nz * p * 0.45;
          const imp = -((o.vx - e.vx) * nx + (o.vz - e.vz) * nz);
          if (imp <= 0) continue;
          const j = imp * 0.62;
          o.vx += nx * j;
          o.vz += nz * j;
          e.vx -= nx * j;
          e.vz -= nz * j;
          e.w += clamp(((-nx * ec + nz * es) * j * b) / 2.2, -2.5, 2.5);
          o.w += clamp(((nx * c - nz * s) * j * d) / 5, -1, 1);
          let [u, w] = L(o, ax - nx * R, az - nz * R);
          crash(o, u, w, nx * s + nz * c, -nx * c + nz * s, imp * 0.8);
          [u, w] = L(e, bx + nx * eR, bz + nz * eR);
          crash(e, u, w, -(nx * es + nz * ec), nx * ec - nz * es, imp * 0.9);
        }
      }
    }
  }
  const pull = (o) => { // куда уводит: в сторону пробитого, передние сильнее
    let k = 0;
    for (const i of o.flat) {
      const [x, , z] = G(o.type).wheelsAt[i];
      k -= Math.sign(z) * (x > 0 ? 0.16 : 0.08);
    }
    return k ? k + Math.sin(performance.now() * 0.011) * 0.05 : 0;
  };
  const rims = (o) => {
    const i = [...o.flat][Math.floor(Math.random() * o.flat.size)], [x, , z] = G(o.type).wheelsAt[i];
    fx.burst(W(o, x, 0.03, z), 4, {
      color: '#ffce7a',
      spread: [0.03, 0.01, 0.03],
      vel: [-o.vx * 0.2, 1.1, -o.vz * 0.2],
      kick: 1.1,
      size: 0.008,
    });
  };
  // водяная пыль от колеса: летит вбок от машины и падает
  const drop = new V3();
  const spray = (o, u, side, d, v) => {
    W(o, u, d + 0.05, side, drop);
    const q = 0.3 + Math.random() * 0.5, out = Math.sign(side) * v * q * 0.5, s = 0.12 + v * 0.016;
    api.spray?.(
      drop.x,
      drop.y,
      drop.z,
      o.vx * 0.45 - Math.cos(o.a) * out,
      0.7 + v * q * 0.32,
      o.vz * 0.45 + Math.sin(o.a) * out,
      s,
      s * 5,
      0.5 + q * 0.6,
    );
  };
  // вода: по ступицу вязнет, глубже глохнет и садится на дно
  const soak = (o, dt) => {
    const d = relief.depth(o.pos.x, o.pos.z), v = Math.hypot(o.vx, o.vz);
    if (d > 0.12) {
      const k = Math.exp(-dt * (0.5 + d * 3.4));
      if (!o.wade && v > 2) {
        api.sound?.('splash', o.pos, Math.min(1.4, v * 0.12));
        for (const z of [-0.8, 0.8]) for (let i = 0; i < 7; i++) spray(o, o.S.f * (1 - i * 0.12), z, d, v * 1.25);
      } else if (v > 1.2) { // пока едет: веера из-под колёс и след за кормой
        o.wet = (o.wet || 0) - dt * Math.min(v, 9);
        if (o.wet < 0) {
          o.wet = 0.55;
          const z = Math.random() < 0.5 ? -0.8 : 0.8;
          spray(o, o.S.f * 0.75, z, d, v);
          spray(o, -o.S.f * 0.8, -z * 0.7, d, v * 0.45);
        }
      }
      o.vx *= k;
      o.vz *= k;
    }
    o.wade = d > 0.12 ? d : 0;
    if (d > 0.55 && !o.drowned) {
      o.drowned = true;
      api.drown?.(o);
    } else if (d < 0.4) o.drowned = false; // вытащили на берег, мотор обсох
    return o.drowned ? 0 : 1 - Math.min(0.75, d * 0.9);
  };
  function step(o, dt, f, st, run, brake) {
    if (o.hp < 30) f *= 0.55;
    f *= soak(o, dt);
    const mine = api.mine() === o || !!o.by?.law, K = o.K, s = Math.sin(o.a), c = Math.cos(o.a);
    let vf = o.vx * s + o.vz * c, vl = o.vx * c - o.vz * s;
    const v0 = vf;
    if (mine && !brake) {
      const g = world.grad(o.pos.x, o.pos.z, 1.2), k = g[0] * s + g[1] * c;
      if (Math.abs(k) > 0.03) vf -= 8 * k * dt;
    }
    if (mine) {
      const n = o.flat.size, J = o.jet || 0, max = (run || J ? K.fast : K.max) * (1 - 0.13 * n) * (1 + 0.38 * J);
      if (n) { // на спущенных тянет вбок и вязнет
        vf -= Math.sign(vf) * Math.min(Math.abs(vf), 0.55 * n * dt);
        if (Math.abs(vf) > 9 && Math.random() < dt * 9) rims(o);
      }
      if (f > 0) {
        vf += (vf < 0
          ? 9
          : vf < max
          ? 6.2 * (o.S.acc || 1) * (o.boost || 1) * (1 + 1.7 * J) * (1 - 0.6 * (vf / max) ** 2)
          : -1.5) *
          f *
          dt;
      } else if (f < 0) vf = vf > 0.3 ? Math.max(0, vf + 10 * f * dt) : Math.max(-6, vf + 3.4 * f * dt);
      else vf -= Math.sign(vf) * Math.min(Math.abs(vf), (0.7 + Math.abs(vf) * 0.09) * dt);
      if (brake) vf -= Math.sign(vf) * Math.min(Math.abs(vf), 5.5 * dt);
      o.st += (st - o.st) * Math.min(1, dt * (st ? 4.5 : 7));
      const yaw = (-vf / (o.S.base || 2.5)) * Math.tan(o.st * lerp(0.6, 0.13, clamp(Math.abs(vf) / 24, 0, 1))) *
          (brake ? 1.35 : 1) + pull(o) * clamp(vf / 8, -1, 1);
      o.w += (yaw - o.w) * Math.min(1, dt * 9);
    } else {
      const d = Math.hypot(vf, vl), k = d ? Math.max(0, d - 4.2 * dt) / d : 0;
      vf *= k;
      vl *= k;
      o.w *= Math.exp(-dt * 3);
      if (Math.abs(o.w) < 0.02) o.w = 0;
    }
    vl *= Math.exp(-dt * (mine ? (brake ? 0.8 : (o.S.grip || 4.6) * (o.hold || 1)) : 1.2));
    o.vx = s * vf + c * vl;
    o.vz = c * vf - s * vl;
    const a0 = o.a;
    o.a += o.w * dt;
    const n = Math.ceil((Math.hypot(o.vx, o.vz) * dt) / 0.3) || 1;
    for (let i = 0; i < n; i++) {
      o.pos.x += (o.vx * dt) / n;
      o.pos.z += (o.vz * dt) / n;
      collide(o);
    }
    o.v = o.vx * Math.sin(o.a) + o.vz * Math.cos(o.a);
    o.dive += (clamp((o.v - v0) / Math.max(dt, 0.004), -9, 9) * 0.0045 - o.dive) * Math.min(1, dt * 6);
    o.lean += (clamp(o.w * o.v, -9, 9) * 0.006 - o.lean) * Math.min(1, dt * 6);
    if (o.live) pose(o, dt);
    seat(o);
    return o.a - a0;
  }

  let n = 0;
  return {
    cars,
    api,
    W,
    L,
    G,
    promote,
    smash,
    lamp,
    dent,
    crash,
    // обгорает: краска чернеет, потом остаётся голый остов
    char(o, k) {
      if (o.mat) o.mat.userData.u.uChar.value = Math.max(o.mat.userData.u.uChar.value, k);
    },
    wreck(o) {
      const g = G(o.type);
      for (const q of g.panes) {
        o.broken.add(q.id);
        if (o.live) o.live.panes[q.id].visible = false;
      }
      o.open = true;
      o.st = 0;
      paint(o, '#120f0d');
      if (o.live) {
        o.mat.userData.u.uChar.value = 1;
        o.live.detail.material = charD;
        o.live.salon.material = o.live.lights.material = charI;
        for (const w of o.live.wheels) w.userData.e.material = charD;
      }
    },
    // t: строка из tuning.js. Машину с тюнингом всегда рисуем настоящей
    tune(o, s) {
      const t = read(s), k = write(t);
      if (o.big || k === (o.tune ? write(o.tune) : '')) return;
      o.tune = k ? t : null;
      promote(o);
      o.used = true;
      dress(o);
      pose(o, 1);
    },
    tuned: (o) => (o.tune ? write(o.tune) : ''),
    // починить как новую, на том же месте
    mend(o) {
      if (o.live) scene.remove(o.live.root);
      o.live = null;
      o.dent = null;
      o.hp = 100;
      o.said = 0;
      o.lost.clear();
      o.broken.clear();
      o.flat.clear();
      o.lampOut = false;
      if (o.mat) o.mat.userData.u.uChar.value = 0;
      promote(o);
    },
    renew(o) {
      if (o.live) {
        scene.remove(o.live.root);
        o.live = null;
      }
      Object.assign(o, {
        wreck: false,
        burning: false,
        hp: 100,
        used: false,
        dent: null,
        open: false,
        said: 0,
        hop: null,
        vx: 0,
        vz: 0,
        w: 0,
        lean: 0,
        dive: 0,
      });
      o.lost.clear();
      o.broken.clear();
      o.flat.clear();
      o.lampOut = false;
      o.slump = null;
      if (o.mat) o.mat.userData.u.uChar.value = 0;
      o.pos.copy(o.home);
      o.a = o.a0;
      o.pos.y = world.height(o.pos.x, o.pos.z, o.pos.y + 1);
      paint(o, o.color);
      place(o);
      seat(o);
      if (o.tune) {
        promote(o);
        o.used = true;
      }
    },
    rest(o) {
      seat(o);
      if (o.live) pose(o, 1);
    },
    // ночью отражения гаснут вместе с небом
    set dim(k) {
      dimK = k;
      for (const o of cars) if (o.live?.neon) o.live.neon.opacity = 0.3 + 0.7 * (1 - k);
      for (const o of cars) if (o.mat) o.mat.envMapIntensity = o.mat.envMap ? k : 1;
      glass.envMapIntensity = thin.envMapIntensity = 1.7 * k;
    },
    set env(e) {
      env.value = e;
      for (const o of cars) if (o.mat) o.mat.envMap = e;
      glass.envMap = thin.envMap = dark.envMap = e;
    },
    // руль: возвращает скорость для камеры и звука
    drive(o, dt, f, st, run, p, brake) {
      const da = step(o, dt, f, st, run, brake);
      p.copy(o.pos);
      return [Math.abs(o.v), da];
    },
    manned(o, on) {
      if (!o.live || (o.manned === on && o.mannedAt === o.live)) return;
      o.manned = on;
      o.mannedAt = o.live;
      if (seen !== o) { for (const [id, e] of Object.entries(o.live.panes)) e.material = pane(o, id, on); }
    },
    inside(o) {
      if (seen === o) return;
      if (seen?.live) {
        for (const [id, e] of Object.entries(seen.live.panes)) {
          e.material = pane(seen, id, seen.manned);
        }
      }
      if (o?.live) { for (const e of Object.values(o.live.panes)) e.material = clear; }
      seen = o;
    },
    enter(o) {
      promote(o);
      o.used = true;
      o.live.paint.castShadow = false;
      api.shadows();
    },
    show(v) {
      for (const b of Object.values(batch)) {
        for (const s of b.sets || []) for (const im of s.L) im.visible = v && s.n > 0;
      }
    },
    cull,
    // место в салоне: водитель, рядом, сзади слева и справа
    seatK(o, k) {
      if (!k) return o.K;
      const L = (o.seats ||= []);
      if (!L[k]) {
        const s = Math.abs(o.K.side), z = k === 2 ? -s : s, b = k > 1 ? 0.84 : 0, e = o.K.eye;
        L[k] = {
          ...o.K,
          back: o.K.back - b,
          side: k === 2 ? o.K.side : -o.K.side,
          eye: [e[0] - b, e[1], k === 2 ? e[2] : -e[2]],
        };
      }
      return L[k];
    },
    // автобус без водителя докатывается сам
    coast(o, dt) {
      step(o, dt, 0, 0, false, false);
    },
    exit(o, k = 0) {
      if (!k) o.st = 0;
      if (!o.big) {
        o.live.paint.castShadow = true;
        api.shadows();
      }
      const w = o.S.W + 0.5,
        d = o.S.B0 || 0,
        sd = o.big ? [[d, w + 0.3], [d, -w - 0.3]] : [[0.1, -w], [0.1, w], [-0.7, -w], [-0.7, w]];
      for (const [u, z] of [sd[k], sd[k ^ 1], [o.S.r - 0.6, 0]]) {
        const q = W(o, u, 0, z), k = q.clone();
        world.resolve(k, 0.32);
        if (k.distanceTo(q) < 0.25) return k;
      }
      return W(o, o.S.r - 0.6, 0, 0);
    },
    ghost(o, x, y, z, a, st, dt, sp) {
      promote(o);
      if (!o.big && !o.open) smash(o, 'fl');
      o.used = true;
      o.pos.set(x, y, z);
      o.a = a;
      o.st = st;
      o.vx = o.vz = 0;
      o.v = sp;
      api.plow(o);
      if (!o.big) pose(o, dt);
      seat(o);
    }, // едет кто-то другой
    glide(o, x, z, a, v, dt, seen) {
      o.pos.x = x;
      o.pos.z = z;
      o.a = a;
      o.v = v;
      o.vx = o.vz = 0;
      if (o.live) pose(o, dt);
      else if (seen) {
        o.pos.y = world.height(x, z, 1);
        place(o);
      }
      seat(o);
    }, // едет в потоке
    door(o, x, z) {
      const [u, w] = L(o, x, z);
      return `${u > o.S.B - 0.1 ? 'f' : 'b'}${w < 0 ? 'l' : 'r'}`;
    },
    // кулак или бутылка: луч из точки, что задело
    // pierce: пуля или нож, протыкает шину
    hit(from, dir, len, power = 1, pierce = false) {
      for (let d = 0.2; d < len; d += 0.07) {
        const x = from.x + dir.x * d, y = from.y + dir.y * d, z = from.z + dir.z * d;
        for (const o of cars) {
          if (Math.abs(o.pos.x - x) > 3 || Math.abs(o.pos.z - z) > 3) continue;
          if (!o.live) promote(o);
          const [u, w] = L(o, x, z), h = y - o.pos.y, S = o.S, g = G(o.type);
          if (o.lamp && !o.lampOut && Math.abs(u - o.lamp[0]) < 0.2 && Math.abs(h - o.lamp[1]) < 0.17) {
            if (Math.abs(Math.abs(w) - (o.lamp[3] ? Math.abs(o.lamp[2]) : 0.32)) < (o.lamp[3] ? 0.16 : 0.42)) {
              unlamp(o, dir);
              return { o, glass: true, lamp: true, at: new V3(x, y, z) };
            }
          }
          if (pierce && h < S.R * 2.4) {
            const i = g.wheelsAt.findIndex(([X, Y, Z, , k = 1], j) =>
              !o.lost.has(j) && !o.flat.has(j) && Math.abs(w - Z) < 0.17 && Math.hypot(u - X, h - Y) < S.R * k * 0.98
            );
            if (i >= 0) {
              puncture(o, i);
              return { o, tyre: i, at: new V3(x, y, z) };
            }
          }
          if (u < S.r - 0.03 || u > S.f + 0.05 || Math.abs(w) > S.W + 0.02 || h < 0.25 || h > g.roof) continue;
          const s = Math.sin(o.a), c = Math.cos(o.a), nu = dir.x * s + dir.z * c, nw = -dir.x * c + dir.z * s;
          if (h > S.belt) {
            const b = g.panes.filter((q) =>
              Math.abs(q.c.x - u) < q.s.x / 2 + 0.1 && Math.abs(q.c.z - w) < q.s.z / 2 + 0.16
            ).sort((p, q) => Math.hypot(p.c.x - u, p.c.z - w) - Math.hypot(q.c.x - u, q.c.z - w))[0];
            if (b && o.broken.has(b.id)) continue; // стекла уже нет, летит дальше
            if (b) {
              smash(o, b.id, [dir.x * 1.5, 0.3, dir.z * 1.5]);
              return { o, glass: true, at: new V3(x, y, z) };
            }
            if (Math.abs(w) < S.wr) continue;
          }
          dent(o, u, h, w, nu, nw, 0.24 + 0.08 * power, 0.028 * power);
          api.hurt(o, 0.8 * power, true);
          o.vx += dir.x * 0.12 * power;
          o.vz += dir.z * 0.12 * power;
          api.sound('thump', o.pos);
          return { o, at: new V3(x, y, z) };
        }
      }
      return null;
    },
    // Перед входом в игру: слепить ещё одну модель из тех, что стоят рядом, сначала тяжёлые (уазик, «гелик»).
    // В игре каждая лепка это замерший кадр, на телефоне до полусекунды, а при загрузке её не видно.
    // Возвращает false, когда рядом всё готово или набрано left моделей.
    soon(eye, left) {
      if (left <= 0) return 0;
      let best = null, top = -1;
      for (const b of Object.values(batch)) {
        if (b.sets) continue;
        let d = Infinity;
        for (const o of b.mine) d = Math.min(d, Math.hypot(o.pos.x - eye.x, o.pos.z - eye.z));
        // дальние подождут: когда машина покажется, её модель посчитает фоновый поток, кадр от этого не замирает
        const heavy = /uaz|buh|tigr/.test(SPECS[b.t].face || '');
        if (d > 130) continue;
        const k = (heavy ? 1e5 : 0) - d;
        if (k > top) [top, best] = [k, b];
      }
      if (!best) return 0;
      if (!geo[best.t]) {
        order(best.t, true);
        if (jobs[best.t]) return 2; // считает фоновый поток: спросите ещё раз чуть позже
      }
      build(best);
      return 1;
    },
    update(dt, cam) {
      prebuild(dt, cam);
      for (const o of cars) {
        if (o.live && o !== api.mine() && !o.by && (o.w || o.hop || o.vy || Math.abs(o.vx) + Math.abs(o.vz) > 0.01)) {
          step(o, dt, 0, 0, false, false);
        } else if (o.live && !o.by && o !== api.mine() && Math.abs(o.dive) + Math.abs(o.lean) > 1e-4) {
          o.dive *= 0.9;
          o.lean *= 0.9;
          pose(o, dt);
        }
      }
      if (n++ % 6) return;
      made = 0;
      for (const o of cars) {
        const d = Math.hypot(o.pos.x - cam.x, o.pos.z - cam.z);
        const far = o.tag ? 50 : 0;
        if (d < NEAR + far) promote(o);
        else if (d > FAR + far && !o.by && o !== api.mine()) demote(o);
        if (!o.live) continue;
        o.live.root.visible = d < 170;
        if (d < 170) ease(o, d);
      }
    },
  };
}
