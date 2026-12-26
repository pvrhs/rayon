// Расставляем машины: у подъезда, на стоянках, у гаражей. Списки машин лежат в core/config.js.
import { EXTRA } from '../core/config.js';
import * as THREE from 'three';
import { canvas, rng, tex } from '../core/utils.js';
import { inside } from './collision.js';
import { makeAutos } from '../vehicles/cars.js';
import { makeFx } from '../gameplay/shards.js';
import { rigid } from './terrain.js';

export async function placeCars({ D, G, breath, cam, drive, len, mainAt, scene, touch, world }) {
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
    TYPES = ['sedan', 'sedan', 'sedan', 'hatch', 'hatch', 'hatch', 'suv', 'suv', 'van', 'wagon', 'lada'];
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
  if (mainAt && drive.length) { // Audi 80 у подъезда, дальше по тому же проезду
    const t = [
        mainAt.o.x + mainAt.n.x * 10 + mainAt.u.x * EXTRA.audi,
        mainAt.o.z + mainAt.n.z * 10 + mainAt.u.z * EXTRA.audi,
      ],
      q = drive.slice().sort((a, b) => Math.hypot(a.x - t[0], a.z - t[1]) - Math.hypot(b.x - t[0], b.z - t[1]))[0],
      k = 1.5 / q.f[0];
    put(
      q.x + (q.f[1] - q.x) * k,
      q.z + (q.f[2] - q.z) * k,
      q.a + (Math.sin(q.a) > 0 ? Math.PI : 0),
      'audi',
      EXTRA.audiColor,
      { tag: 'audi', open: true, dirt: 0.55, snow: 0.45 },
    );
  }
  for (const [x, z, a, k, c] of EXTRA.cars) put(x, z, (a * Math.PI) / 180, k, c, k === 'tractor' ? { open: true } : {});
  { // стоянка у гаражей: два ряда носами к проезду
    const E = [[lotG[3], lotG[2], EXTRA.lotNear], [lotG[1], lotG[0], EXTRA.lotFar]];
    for (const [a, b, L] of E) {
      const l = len(a, b), u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
      L.forEach((c, i) => {
        if (!c) return;
        const s = 2.4 + i * 2.75, x = a[0] + u[0] * s + u[1] * 2.7, z = a[1] + u[1] * s - u[0] * 2.7;
        if (s < l - 1) put(x, z, Math.atan2(u[0], u[1]) + r.range(-0.05, 0.05), c[0], c[1]);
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
  { // милицейский УАЗ на обочине у леса; что стояло на этом месте, убираем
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
  await breath(32);
  list.push({ x: 5000, z: 5000, a: 0, y: 0, type: 'med', color: '#f3f5f6', tag: 'med', dirt: 0.12, snow: 0.3 }); // скорая ждёт за картой
  // поток на большой улице; номера в списке у всех одинаковые, поэтому и на телефоне их столько же
  for (let i = 0; i < 9; i++) {
    const o = {
      type: ['sedan', 'hatch', 'van', 'suv', 'lada', 'sedan', 'wagon', 'hatch', 'audi'][i],
      color: HUES[(i * 5 + 1) % HUES.length],
    };
    list.push({ x: 5000 + i * 9, z: 5100, a: 0, y: 0, dirt: 0.6, snow: 0.3, flow: true, ...o });
  }
  const fx = makeFx(scene, world),
    autos = makeAutos({ scene, world, fx, list, thaw: (...a) => G.thaw(...a), near: touch ? 7 : 12 }),
    blackCar = autos.cars[0];
  autos.cars.forEach((o) => {
    if (o.tag === 'audi') o.name = 'Audi';
    if (o.type === 'tractor') o.name = 'трактор';
    if (o.tag === 'uaz') o.name = 'УАЗ К601';
    if (o.tag === 'med') o.name = 'скорую';
  });
  // маячки: два синих огня по очереди
  const beaconOf = (tag, ux, uy, uz) => {
      const o = autos.cars.find((q) => q.tag === tag),
        [c, g] = canvas(64),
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
      o.beam = tag === 'uaz' ? 1 : 0;
      return (t) => {
        const far = !o.beam || o.wreck || o.burning ||
            Math.hypot(cam.position.x - o.pos.x, cam.position.z - o.pos.z) > 150,
          k = (t * 2.2) % 1;
        for (const [i, s] of L.entries()) {
          const u = (k * 2) % 1;
          s.visible = !far && (k < 0.5) === !i && (u < 0.3 || (u > 0.45 && u < 0.75));
          if (s.visible) autos.W(o, ux, uy, s.userData.z, s.position);
        }
      };
    },
    beacons = [beaconOf('uaz', 0.3, 2.08, 0.4), beaconOf('med', 0.5, 2.5, 0.42)];
  return { autos, beacons, blackCar, carP, fx, lotG, r };
}
