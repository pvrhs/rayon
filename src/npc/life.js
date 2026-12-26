import { detail, lodStep } from '../render/lod.js';
import * as THREE from 'three';
import { rigid } from '../world/terrain.js';
import { box, clamp, lerp, merge, paint, rng, rod } from '../core/utils.js';
import { loft } from '../core/utils.js';
import { tint } from '../characters/heads.js';
import { S as Se } from '../core/seasons.js';
import { PEOPLE } from '../characters/residents.js';
import { makePerson } from '../characters/figure.js';
import { makeHero } from '../characters/hero.js';
import { makeRagdoll } from '../characters/ragdoll.js';
import { kindOf, tough } from './talk.js';

const wheel = (R, t, c, spokes, hub) => {
  const L = [
    paint(new THREE.TorusGeometry(R - t, t, 8, 30).rotateY(Math.PI / 2), '#101011'),
    paint(new THREE.TorusGeometry(R - t * 2.2, t * 0.35, 6, 30).rotateY(Math.PI / 2), c),
    paint(new THREE.CylinderGeometry(hub, hub, 0.09, 12).rotateZ(Math.PI / 2), '#777a7c'),
  ];
  for (let k = 0; k < spokes; k++) {
    const a = (k / spokes) * Math.PI * 2;
    L.push(
      rod(
        [0.02 * (k % 2 ? 1 : -1), 0, 0],
        [0, Math.cos(a) * (R - t * 2), Math.sin(a) * (R - t * 2)],
        spokes > 8 ? 0.0018 : 0.016,
        spokes > 8 ? '#8d9092' : '#6d7072',
        undefined,
        4,
      ),
    );
  }
  return merge(L);
};

// ── транспорт: вперёд это +Z ──
function bike() {
  const c = '#7a2c22', L = [], fr = (a, b, r = 0.017) => L.push(rod(a, b, r, c));
  const bb = [0, 0.3, -0.05],
    seat = [0, 0.8, -0.2],
    head = [0, 0.86, 0.4],
    hl = [0, 0.72, 0.44],
    rear = [0, 0.33, -0.5];
  fr(bb, seat);
  fr(seat, head);
  fr(bb, hl, 0.02);
  fr(head, hl, 0.022);
  for (const s of [-0.055, 0.055]) {
    L.push(
      rod([s, ...rear.slice(1)], [s * 0.4, 0.3, -0.05], 0.009, c),
      rod([s, ...rear.slice(1)], [s * 0.4, 0.78, -0.2], 0.008, c),
    );
  }
  L.push(
    rod(seat, [0, 0.93, -0.235], 0.013, '#8d9092'),
    box(0.15, 0.05, 0.25, 0, 0.955, -0.22, '#17130f'),
    box(0.12, 0.02, 0.4, 0, 0.72, -0.52, '#3b3d3e'),
    rod([0, 0.45, -0.05], [0, 0.45, -0.05001], 0.01, c),
  );
  for (const s of [-1, 1]) {
    L.push(
      paint(
        new THREE.TorusGeometry(0.34, 0.022, 4, 14, 1.7).rotateY(Math.PI / 2).rotateX(0.2).translate(0, 0.33, -0.5),
        '#2a2c2d',
      ),
    );
  }
  const fork = [], F0 = [0, 0, 0]; // руль с вилкой: поворачивается отдельно
  for (const s of [-0.055, 0.055]) fork.push(rod([s, -0.53, 0.18], [s * 0.7, -0.12, 0.03], 0.011, c));
  fork.push(
    rod([0, -0.14, 0.04], [0, 0.17, -0.05], 0.014, '#8d9092'),
    rod([-0.3, 0.2, -0.12], [-0.08, 0.17, -0.03], 0.011, '#8d9092'),
    rod([0.3, 0.2, -0.12], [0.08, 0.17, -0.03], 0.011, '#8d9092'),
    rod([-0.08, 0.17, -0.03], [0.08, 0.17, -0.03], 0.011, '#8d9092'),
    rod([-0.32, 0.2, -0.24], [-0.3, 0.2, -0.12], 0.017, '#111'),
    rod([0.32, 0.2, -0.24], [0.3, 0.2, -0.12], 0.017, '#111'),
  );
  const crank = merge([
    rod([0.09, 0, 0], [0.09, 0.17, 0], 0.009, '#8d9092'),
    rod([-0.09, 0, 0], [-0.09, -0.17, 0], 0.009, '#8d9092'),
    box(0.1, 0.02, 0.07, 0.14, 0.17, 0, '#151515'),
    box(0.1, 0.02, 0.07, -0.14, -0.17, 0, '#151515'),
    paint(new THREE.CylinderGeometry(0.09, 0.09, 0.006, 22).rotateZ(Math.PI / 2).translate(0.045, 0, 0), '#5d6062'),
  ]);
  return {
    body: merge(L),
    fork: merge(fork),
    forkAt: [0, 0.86, 0.4],
    fw: [0, -0.53, 0.18],
    rw: rear,
    R: 0.33,
    wheel: wheel(0.33, 0.019, '#8d9092', 28, 0.02),
    crank,
    crankAt: bb,
  };
}
function moped() {
  const c = '#20465a', L = [];
  L.push(
    tint(
      loft([[0.3, 0.1, 0.42, 0, -0.42], [0.42, 0.17, 0.5, 0, -0.45], [0.58, 0.18, 0.52, 0, -0.47], [
        0.68,
        0.15,
        0.5,
        0,
        -0.44,
      ], [0.72, 0.1, 0.44, 0, -0.42]], 26),
      c,
    ),
  );
  L.push(
    tint(
      loft([[0.72, 0.13, 0.4, 0, -0.38], [0.77, 0.145, 0.42, 0, -0.38], [0.81, 0.13, 0.4, 0, -0.4], [
        0.825,
        0.06,
        0.3,
        0,
        -0.4,
      ]], 24),
      '#141312',
    ),
  );
  L.push(box(0.34, 0.06, 0.5, 0, 0.3, 0.14, '#1d1e1f'), box(0.38, 0.05, 0.5, 0, 0.26, 0.14, c));
  L.push(
    box(0.4, 0.56, 0.05, 0, 0.56, 0.42, c, -0.22),
    box(0.3, 0.5, 0.05, 0, 0.56, 0.37, '#1d1e1f', -0.22),
    box(0.1, 0.07, 0.04, 0, 0.6, -0.96, '#7a120e'),
    box(0.16, 0.11, 0.015, 0, 0.45, -0.94, '#c9c9c4'),
    rod([0.13, 0.27, -0.5], [0.15, 0.36, -0.95], 0.04, '#4b4d4e'),
    rod([-0.18, 0.72, -0.72], [0.18, 0.72, -0.72], 0.012, '#8d9092'),
    rod([-0.18, 0.72, -0.72], [-0.14, 0.74, -0.95], 0.012, '#8d9092'),
    rod([0.18, 0.72, -0.72], [0.14, 0.74, -0.95], 0.012, '#8d9092'),
  );
  const fork = [
    tint(loft([[-0.04, 0.1, 0.09, 0, 0.02], [0.06, 0.15, 0.12, 0, 0.03], [0.13, 0.12, 0.1, 0, 0]], 20), c),
    paint(new THREE.CylinderGeometry(0.065, 0.065, 0.03, 18).rotateX(Math.PI / 2).translate(0, 0.05, 0.14), '#d6d4c4'),
    rod([-0.34, 0.12, -0.08], [0.34, 0.12, -0.08], 0.014, '#8d9092'),
    rod([-0.36, 0.12, -0.085], [-0.25, 0.12, -0.08], 0.02, '#111'),
    rod([0.36, 0.12, -0.085], [0.25, 0.12, -0.08], 0.02, '#111'),
    box(0.16, 0.24, 0.34, 0, -0.42, 0.16, c, 0.2),
  ];
  for (const s of [-1, 1]) {
    fork.push(
      rod([s * 0.07, -0.66, 0.2], [s * 0.05, -0.05, 0.02], 0.018, '#3a3c3d'),
      rod([s * 0.24, 0.12, -0.06], [s * 0.3, 0.34, -0.02], 0.006, '#333'),
      box(0.1, 0.07, 0.02, s * 0.31, 0.37, -0.02, '#17181a'),
    );
  }
  return {
    body: merge(L),
    fork: merge(fork),
    forkAt: [0, 0.88, 0.4],
    fw: [0, -0.66, 0.2],
    rw: [0, 0.22, -0.62],
    R: 0.22,
    wheel: wheel(0.22, 0.05, '#6d7072', 5, 0.04),
  };
}
const KINDS = {
  bike: { make: bike, max: 6.5, fast: 9.5, acc: 3.2, seat: 0.0, back: -0.21, name: 'на велик' },
  moped: { make: moped, max: 11, fast: 15, acc: 5, seat: -0.17, back: -0.36, name: 'на скутер' },
};

// персонаж со своим набором вещей в роли прохожего
function dressed(look) {
  const h = makeHero(null, look), { rig } = h;
  return { g: h.obj, l: rig.l, arms: rig.arms, kn: rig.kn, el: rig.el, head: rig.head, body: rig.body, hold3: h.hold3 };
}
const satchel = (o) => {
  const g = merge([
    box(0.26, 0.32, 0.14, 0, 0.24, -0.2, o.pack),
    box(0.2, 0.15, 0.05, 0, 0.17, -0.29, o.pack),
    box(0.04, 0.3, 0.02, -0.09, 0.27, 0.12, '#1d1e20'),
    box(0.04, 0.3, 0.02, 0.09, 0.27, 0.12, '#1d1e20'),
    box(0.27, 0.02, 0.15, 0, 0.34, -0.2, '#d9d6cc'),
  ]);
  return new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }));
};

export function makeLife(
  {
    scene,
    world,
    G,
    stair,
    flat,
    hero,
    paths,
    rides,
    seats,
    stands = [],
    kids = [],
    api,
    autos,
    shops,
    boards = [],
    lite = false,
  },
) {
  const VEH = /^(сесть|угнать|разбить стекло|встать на скейт)/,
    r = rng(642),
    actEl = document.getElementById('act'),
    panel = document.getElementById('lift');
  const spots = [], dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const basisYaw = (x, z) => {
    const [ax, az] = stair.W(0, 0), [bx, bz] = stair.W(x, z);
    return Math.atan2(-(bx - ax), -(bz - az));
  }; // взгляд вдоль локального направления

  // ── лифт ──
  const cab = new THREE.Group(),
    basisQ = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(stair.g.matrixWorld));
  {
    const L = [], c = '#6a4f35', d = '#553e2a', W = 1.12, D = 1.0, H = 2.15;
    L.push(
      box(W, 0.05, D, 0, -0.025, 0, '#2b2a28'),
      box(W, 0.05, D, 0, H, 0, '#8d8a80'),
      box(0.04, H, D, W / 2, H / 2, 0, c),
      box(W, H, 0.04, 0, H / 2, -D / 2, d),
      box(W, H, 0.04, 0, H / 2, D / 2, d),
      box(0.5, 0.04, 0.3, 0, H - 0.04, 0, '#fff6dc'),
      box(0.03, 0.05, D, W / 2 - 0.04, 0.9, 0, '#8d9092'),
    );
    for (const y of [0.35, 1.3]) L.push(box(0.012, 0.012, D, W / 2 - 0.024, y, 0, '#2f2218'));
    L.push(
      box(0.2, 0.62, 0.02, -0.28, 1.25, -D / 2 + 0.03, '#8d9092'),
      box(0.14, 0.1, 0.03, -0.28, 1.47, -D / 2 + 0.035, '#1a1a1a'),
      box(0.3, 0.42, 0.012, 0.2, 1.45, -D / 2 + 0.026, '#c3bda9'),
      box(0.22, 0.3, 0.012, 0.28, 1.5, D / 2 - 0.026, '#a7b0b0'),
    );
    for (let k = 0; k < stair.floors; k++) {
      L.push(
        paint(
          new THREE.CylinderGeometry(0.018, 0.018, 0.02, 12).rotateX(Math.PI / 2).translate(
            -0.32 + (k % 2) * 0.08,
            1.05 + Math.floor(k / 2) * 0.085,
            -D / 2 + 0.045,
          ),
          '#2a1a14',
        ),
      );
    }
    const g = merge(L), n = g.attributes.normal, col = g.attributes.color;
    for (let i = 0; i < col.count; i++) {
      const k = col.getX(i) > 0.85 ? 1.6 : 0.62 + n.getY(i) * 0.16 + Math.abs(n.getX(i)) * 0.12;
      col.setXYZ(i, col.getX(i) * k, col.getY(i) * k * 0.92, col.getZ(i) * k * 0.78);
    }
    g.rotateY(Math.PI / 2);
    cab.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })));
    cab.quaternion.copy(basisQ);
    scene.add(cab);
  }
  const lift = { on: false, floor: 0, y: stair.F(0), to: 0, busy: false, k: 0, wait: 0, call: null };
  const place = () => {
    const [x, z] = stair.W(0, stair.cab);
    cab.position.set(x, lift.y, z);
  };
  place();
  const floorAt = (y) => {
    let b = 0;
    for (let i = 0; i < stair.floors; i++) if (Math.abs(stair.F(i) - y) < Math.abs(stair.F(b) - y)) b = i;
    return b;
  };
  const go = (i) => {
    if (!lift.on || lift.busy || i < 0 || i >= stair.floors) return;
    if (i === lift.floor) return;
    lift.to = i;
    lift.busy = true;
    lift.wait = 0;
    panel.classList.remove('on');
  };
  for (let i = 0; i < stair.floors; i++) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = i + 1;
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      go(i);
    });
    panel.append(b);
  }
  const boardLift = () => {
    const i = floorAt(api.p.y);
    if (lift.call !== null) return;
    if (lift.floor === i) {
      enterCab();
      return;
    }
    lift.call = i;
    lift.busy = true;
    lift.to = i;
    lift.wait = 0;
    api.say('лифт едет');
  };
  const enterCab = () => {
    const [x, z] = stair.W(0, stair.cab);
    lift.on = true;
    api.tp(x, lift.y, z, basisYaw(0, 1));
    panel.classList.add('on');
    api.say('нажми цифру этажа, чтобы выйти, иди вперёд');
  };
  const exitCab = () => {
    const [x, z] = stair.W(0, stair.ZL + 0.62);
    lift.on = false;
    panel.classList.remove('on');
    api.tp(x, stair.F(lift.floor), z, null);
  };
  function liftUpdate(dt) {
    stair.move(dt);
    if (lift.busy) {
      if (lift.k > 0 && lift.wait < 1) {
        lift.k = Math.max(0, lift.k - dt * 1.2);
        stair.openDoors(lift.floor, lift.k);
      } else {
        lift.wait = 1;
        const y = stair.F(lift.to),
          d = y - lift.y,
          v = Math.min(2.1, 0.35 + Math.abs(d) * 1.4, 0.35 + Math.abs(lift.y - stair.F(lift.floor)) * 1.4);
        if (Math.abs(d) < 0.02) {
          lift.y = y;
          lift.floor = lift.to;
          lift.busy = false;
          stair.sign(lift.floor + 1);
          lift.wait = 0;
          if (lift.on) {
            panel.classList.add('on');
            api.say(`${lift.floor + 1} этаж`);
          } else if (lift.call !== null) lift.call = null;
        } else lift.y += Math.sign(d) * Math.min(Math.abs(d), v * dt);
      }
      place();
      {
        const n = floorAt(lift.y);
        if (n !== lift.shown) {
          lift.shown = n;
          stair.sign(n + 1);
        }
      }
      if (lift.on) api.p.y = lift.y;
    } else {
      const near = lift.on ||
          (Math.abs(api.p.y - lift.y) < 0.6 && dist(stair.W(0, stair.ZL + 0.6), [api.p.x, api.p.z]) < 1.5),
        k = near ? 1 : 0;
      if (lift.k !== k) {
        lift.k = clamp(lift.k + Math.sign(k - lift.k) * dt * 1.2, 0, 1);
        stair.openDoors(lift.floor, lift.k);
      }
    }
  }
  const at = (x, z, y, rad, label, act, test) => spots.push({ x, z, y, rad, label, act, test });
  for (let i = 0; i < stair.floors; i++) {
    at(
      ...stair.W(0, stair.ZL + 0.62),
      () => stair.F(i),
      1.1,
      () => (lift.floor === i && !lift.busy ? 'зайти в лифт' : 'вызвать лифт'),
      boardLift,
      () => !lift.busy,
    );
  }

  for (const d of stair.doors) {
    at(
      ...stair.W(d.q * (stair.X - 0.1), stair.dz),
      () => stair.F(d.i),
      0.95,
      () => (d.on ? 'закрыть дверь' : 'открыть дверь'),
      () => {
        d.on = d.on ? 0 : 1;
        api.door?.(d.on);
      },
    );
  }

  // ── крыша ──
  const topF = stair.F(stair.floors - 1),
    roofY = stair.top + 1 - 0.12,
    B = [stair.W(0, -5.4), stair.W(0, -3.6)],
    face = basisYaw(0, 1);
  {
    const L = [
        box(2.4, 2.1, 2.2, 0, 1.05, 0, '#9b978e'),
        box(2.7, 0.1, 2.5, 0, 2.14, 0, '#4b4c4d'),
        box(0.82, 1.75, 0.05, 0, 0.9, 1.12, '#4f4338'),
        box(0.05, 0.14, 0.05, 0.3, 0.95, 1.16, '#999'),
      ],
      m = new THREE.Mesh(merge(L), api.M.concrete);
    m.position.set(B[0][0], roofY, B[0][1]);
    m.quaternion.copy(basisQ);
    m.castShadow = true;
    scene.add(m);
    for (
      const q of [[-1.2, -6.5, 1.2, -6.5], [1.2, -6.5, 1.2, -4.3], [1.2, -4.3, -1.2, -4.3], [-1.2, -4.3, -1.2, -6.5]]
    ) stair.s(...q, roofY - 0.5, roofY + 2);
  }
  at(...stair.W(-1.05, stair.ZL + 0.45), () => topF, 1.0, () => 'вылезти на крышу', () => {
    api.tp(...[B[1][0], roofY, B[1][1]], face);
    api.say('крыша');
  });
  at(...B[1], () => roofY, 1.2, () => 'спуститься в подъезд', () => {
    const [x, z] = stair.W(-0.4, -4.9);
    api.tp(x, topF, z, face);
  });

  for (const q of shops.portals) {
    at(q.a[0], q.a[2], () => q.a[1], 1.3, () => q.in, () => {
      api.tp(...q.b, q.yaw + Math.PI);
    });
    at(q.b[0], q.b[2], () => q.b[1], 1.2, () => q.out, () => {
      api.tp(...q.a, q.yaw);
    });
  }

  // ── велик и скутер ──
  const vm = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.42,
    metalness: 0.15,
    side: THREE.DoubleSide,
  });
  const veh = rides.map((q) => {
    const K = KINDS[q.kind],
      P = K.make(),
      g = new THREE.Group(),
      add = (geo, p = g) => {
        const m = new THREE.Mesh(geo, vm);
        m.castShadow = false;
        p.add(m);
        return m;
      };
    add(P.body);
    const f = new THREE.Group();
    f.position.set(...P.forkAt);
    add(P.fork, f);
    const fw = add(P.wheel, f);
    fw.position.set(...P.fw);
    const rw = add(P.wheel);
    rw.position.set(...P.rw);
    const cr = P.crank && add(P.crank);
    if (cr) cr.position.set(...P.crankAt);
    g.add(f);
    g.position.set(q.x, world.height(q.x, q.z, 1), q.z);
    g.rotation.set(0, q.a, 0.14);
    scene.add(g);
    const o = { K, kind: q.kind, g, f, fw, rw, cr, R: P.R, v: 0, a: q.a, st: 0 };
    spots.push({
      get x() {
        return g.position.x;
      },
      get z() {
        return g.position.z;
      },
      y: () => g.position.y,
      rad: 1.6,
      label: () => 'сесть ' + K.name,
      act: () => mount(o),
      test: () => !life.ride && !o.by,
    });
    return o;
  });
  // ── машины: закрытую сначала вскрыть ──
  const door = new THREE.Vector3();
  for (const o of autos.cars) {
    const at = () => autos.W(o, o.S.B + 0.35, 0, -o.S.W - 0.35, door); // водительская дверь
    spots.push({
      get x() {
        return at().x;
      },
      get z() {
        return at().z;
      },
      y: () => o.pos.y,
      rad: 1.25,
      label:
        () => (!o.open ? 'разбить стекло' : o.name ? 'сесть в ' + o.name : o.broken.size ? 'угнать' : 'сесть за руль'),
      test: () => !life.ride && !o.by && !o.wreck,
      act: () => {
        if (!o.open) {
          api.swing?.();
          autos.smash(o, 'fl');
          return;
        }
        autos.enter(o);
        life.ride = o;
        api.p.copy(o.pos);
        api.look(o.a + Math.PI);
        api.say(touchy ? 'слева газ и руль, справа тормоз' : 'W газ, S тормоз, Пробел ручник, F выйти');
      },
    });
  }
  const touchy = matchMedia('(pointer: coarse)').matches;
  // пассажиры: рядом с водителем и двое сзади. Место для чужих глаз едет в номере машины: сотни это сиденье
  const placeFor = (o, L) => L.find((k) => !o.pax?.[k]) || 0,
    sit = (o, k) => {
      autos.promote(o);
      if (!o.open) o.open = true;
      o.used = true;
      life.ride = o;
      life.seat = k;
      ridA = o.a;
      api.p.copy(o.pos);
      api.look(o.a + Math.PI);
      api.say(o.by || touchy ? 'ты пассажир, F выйти' : 'ты пассажир. Газ, чтобы пересесть за руль');
    };
  let ridA = 0;
  for (const o of autos.cars) {
    for (const [u, z, L] of [[0, 1, [1, 3, 2]], [-0.85, 1, [3, 1, 2]], [-0.85, -1, [2, 3, 1]], [0, -1, [2, 1, 3]]]) {
      if (o.type === 'tractor') {
        continue;
      }
      const q = new THREE.Vector3(), at = () => autos.W(o, o.S.B + 0.35 + u, 0, z * (o.S.W + 0.35), q);
      spots.push({
        get x() {
          return at().x;
        },
        get z() {
          return at().z;
        },
        y: () => o.pos.y,
        rad: 1.05,
        label: () => 'сесть пассажиром',
        test: () =>
          !life.ride && !o.wreck && (o.by ? !o.by.law && Math.abs(o.v || 0) < 4 : o.open && (z > 0 || u < 0)) &&
          !!placeFor(o, L),
        act: () => sit(o, placeFor(o, L)),
      });
    }
  }
  for (const o of boards) {
    spots.push({
      get x() {
        return o.g.position.x;
      },
      get z() {
        return o.g.position.z;
      },
      y: () => o.g.position.y,
      rad: 1.5,
      label: () => 'встать на скейт',
      act: () => mount(o),
      test: () => !life.ride && !o.by,
    });
  }
  const mount = (o) => {
    life.ride = o;
    o.start?.();
    o.v = 0;
    o.vy = 0;
    o.g.rotation.z = 0;
    api.p.set(o.g.position.x, o.g.position.y, o.g.position.z);
    api.look(o.a + Math.PI);
    api.say(
      o.drive
        ? (touchy
          ? 'прыжок: олли, ещё раз в воздухе: кикфлип, вбок: вращение'
          : 'Пробел олли, ещё раз кикфлип, A и D крутиться, C грэб, E слезть')
        : 'W газ, A и D руль, E слезть',
    );
  };
  const dismount = () => {
    const o = life.ride;
    if (!o) return;
    life.ride = null;
    if (o.car) {
      const k = life.seat;
      life.seat = 0;
      const q = autos.exit(o, k);
      api.tp(q.x, world.height(q.x, q.z, o.pos.y + 0.3), q.z, null);
      return;
    }
    o.v = 0;
    if (o.drop) o.drop();
    else o.g.rotation.z = 0.14;
    api.p.x += Math.cos(o.a) * 0.7;
    api.p.z -= Math.sin(o.a) * 0.7;
  };
  function drive(dt, f, s, run, p, brake, low = false) {
    if (life.ride.drive) return life.ride.drive(dt, f, s, run, p, brake, low);
    if (life.seat) {
      const o = life.ride;
      if (o.wreck) {
        dismount();
        return 0;
      }
      if (!o.by && f > 0.5 && Math.abs(o.v || 0) < 1) {
        life.seat = 0;
        autos.enter(o);
        api.say('ты за рулём');
      }
      return Math.abs(o.v || 0);
    }
    if (life.ride.car) {
      const [v, da] = autos.drive(life.ride, dt, clamp(f, -1, 1), clamp(s, -1, 1), run, p, brake);
      api.turn(da);
      return v;
    }
    const o = life.ride, K = o.K, max = run ? K.fast : K.max;
    if (f > 0) o.v = o.v < max ? Math.min(max, o.v + K.acc * f * dt) : o.v - dt * 3;
    else if (f < 0) o.v = Math.max(-1.6, o.v - 9 * dt);
    else o.v -= Math.sign(o.v) * Math.min(Math.abs(o.v), (0.5 + Math.abs(o.v) * 0.11) * dt);
    {
      const g = world.grad(p.x, p.z), k = g[0] * Math.sin(o.a) + g[1] * Math.cos(o.a);
      if (Math.abs(k) > 0.03) o.v = clamp(o.v - 9 * k * dt, -4, K.fast * 1.5);
    }
    o.st += (s - o.st) * Math.min(1, dt * 6);
    const da = -o.st * dt * clamp(o.v / 2.2, -1, 1) * lerp(2.1, 0.95, clamp(o.v / 12, 0, 1));
    o.a += da;
    api.turn(da);
    const N = Math.ceil((Math.abs(o.v) * dt) / 0.15) || 1, ox = p.x, oz = p.z;
    for (let i = 0; i < N; i++) {
      p.x += (Math.sin(o.a) * o.v * dt) / N;
      p.z += (Math.cos(o.a) * o.v * dt) / N;
      world.resolve(p, 0.4);
    }
    const real = Math.hypot(p.x - ox, p.z - oz) / Math.max(dt, 1e-4);
    if (real < Math.abs(o.v) * 0.7) o.v *= Math.exp(-dt * 9);
    const h = world.height(p.x, p.z, p.y);
    if (p.y > h + 0.05) {
      o.vy = (o.vy || 0) - 15 * dt;
      p.y = Math.max(h, p.y + o.vy * dt);
    } else {
      o.vy = 0;
      p.y += (h - p.y) * Math.min(1, dt * 16);
    }
    const q = (o.v * dt) / o.R;
    o.fw.rotation.x += q;
    o.rw.rotation.x += q;
    if (o.cr) o.cr.rotation.x += q * 0.42;
    o.f.rotation.y = -o.st * 0.42 * (1 - clamp(o.v / 18, 0, 0.7));
    o.g.position.copy(p);
    o.g.rotation.set(0, o.a, o.st * clamp(o.v / 9, 0, 1) * 0.3);
    return Math.abs(o.v);
  }

  // ── прохожие ──
  const folk = [],
    arcs = paths.map((P) => {
      const S = [0];
      for (let i = 1; i < P.length; i++) S.push(S[i - 1] + dist(P[i], P[i - 1]));
      return { P, S, L: S.at(-1) };
    }).filter((q) => q.L > 14);
  arcs.sort((a, b) => {
    const m = (q) => Math.min(...q.P.map((v) => dist(v, [api.p.x, api.p.z])));
    return m(a) - m(b);
  });
  const sitters = [],
    blob = (() => {
      const c = document.createElement('canvas');
      c.width = c.height = 64;
      const g = c.getContext('2d'), q = g.createRadialGradient(32, 32, 4, 32, 32, 31);
      q.addColorStop(0, 'rgba(0,0,0,.62)');
      q.addColorStop(0.5, 'rgba(0,0,0,.3)');
      q.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = q;
      g.fillRect(0, 0, 64, 64);
      return new THREE.MeshBasicMaterial({
        map: new THREE.CanvasTexture(c),
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -3,
      });
    })(),
    blobG = new THREE.PlaneGeometry(0.95, 0.8).rotateX(-Math.PI / 2);
  // одежда по сезону: летом легко, в остальное время тепло; второй набор шьётся, когда понадобится
  const things = {
      phone: () => merge([box(0.012, 0.13, 0.066, 0, 0, 0, '#0d0e10')]),
      smoke: () =>
        merge([rod([0, 0, 0], [0, 0, 0.055], 0.0036, '#e8e4da'), rod([0, 0, 0.055], [0, 0, 0.066], 0.0038, '#d8571c')]),
    },
    thingM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 });
  const lying = () => {
    let b = null;
    for (const f of folk) {
      if (!f.down || f.gone || f.o.safe || f.down.up >= 0 || f.down.t < 0.8 || f.task || life.busy(f)) continue;
      const q = f.down.p[3], d = Math.hypot(q.x - api.p.x, q.z - api.p.z);
      if (d < 1.5 && (!b || d < b.d)) b = { d, f, q };
    }
    return b;
  };
  spots.push({
    get x() {
      return lying()?.q.x ?? 1e6;
    },
    get z() {
      return lying()?.q.z ?? 1e6;
    },
    y: () => lying()?.q.y ?? -99,
    rad: 1.5,
    test: () => !life.load,
    label: () => 'поднять тело',
    act: () => {
      const b = lying();
      if (b) life.haul(b.f);
    },
  });
  const suit = (f) => {
    if (f.o.look && !f.ready) {
      f.gone = true; // оденем позже, по одному, чтобы вход не тормозил
      return;
    }
    if (f.gone) return;
    const light = (Se.k === 'summer' || !!f.stand?.y) && !f.o.own, key = light ? 'light' : 'warm';
    let q = f.suits[key];
    if (!q) {
      q = f.suits[key] = f.o.look ? dressed(f.o.look) : makePerson(f.o, { light, sit: f.sit, lite });
      f.g.add(q.g);
      if (f.o.pack) q.body?.add(satchel(f.o));
      if (things[f.job]) {
        const m = new THREE.Mesh(things[f.job](), thingM);
        m.position.set(0, -0.345, 0.04);
        q.el[0].add(m);
      }
    }
    for (const k in f.suits) f.suits[k].g.visible = f.suits[k] === q;
    f.l = q.l;
    f.arms = q.arms;
    f.kn = q.kn;
    f.el = q.el;
    f.head = q.head;
    f.body = q.body;
    f.grip = q.grip;
    f.hold3 = q.hold3;
  };
  const born = (o, extra) => {
    const f = {
      o,
      g: new THREE.Group(),
      suits: {},
      h: o.h,
      a: 0,
      hy: 0,
      hx: 0,
      ph: r() * 6,
      job: o.job || '',
      ...extra,
    };
    f.sh = new THREE.Mesh(blobG, blob);
    f.sh.position.y = 0.03;
    if (extra.stand?.y) f.g.position.y = extra.stand.y;
    if (o.riot || o.med) f.gone = true;
    f.g.add(f.sh);
    scene.add(rigid(f.g));
    return f;
  };
  const circle = () => {
    const c = [0, 0, 0.24];
    c.man = true;
    world.circles.push(c);
    return c;
  };
  if (arcs.length) {
    api.walkers.forEach((k, i) => {
      const o = PEOPLE[k], path = arcs[Math.floor(i * 1.5) % arcs.length];
      folk.push(
        born(o, {
          no: k,
          path,
          s: r() * path.L,
          d: r() < 0.5 ? 1 : -1,
          v: (o.v || 1.2) * r.range(0.92, 1.08),
          off: r.range(-0.55, 0.55),
          m: 0,
          c: circle(),
        }),
      );
    });
  }
  for (const s of (lite ? stands.filter((s) => s.y || s.k > 4) : stands)) {
    const o = PEOPLE[s.k], c = circle();
    c[0] = s.x;
    c[1] = s.z;
    folk.push(born(o, { no: s.k, stand: s, a: s.a, m: 0, c, v: 1, off: 0 }));
  }
  for (const q of kids) {
    const o = PEOPLE[q.k],
      P = Array.from({ length: 15 }, (_, i) => {
        const a = i / 14 * 6.283 + q.k, R = q.r * (0.65 + 0.35 * Math.sin(a * 3 + q.k * 2));
        return [q.x + Math.cos(a) * R, q.z + Math.sin(a) * R];
      }),
      S = [0];
    for (let i = 1; i < P.length; i++) S.push(S[i - 1] + dist(P[i], P[i - 1]));
    folk.push(
      born(o, {
        no: q.k,
        own: 1,
        path: { P, S, L: S.at(-1) },
        s: r() * S.at(-1),
        d: r() < 0.5 ? 1 : -1,
        v: r.range(0.9, 1.9),
        off: 0,
        m: 0,
        c: circle(),
      }),
    );
  }
  for (const b of seats) {
    const o = PEOPLE[b.k], f = born(o, { sit: true, a: b.a, no: b.k });
    f.sh.visible = false;
    f.g.position.set(b.x, G.height(b.x, b.z) + 0.55 - 0.9 * o.h, b.z);
    f.g.rotation.y = b.a;
    sitters.push(f);
  }
  const all = [...folk, ...sitters];
  Se.on(() => {
    for (const f of all) suit(f);
  });
  const late = folk.filter((f) => f.o.look);
  const dress = setInterval(() => {
    const f = late.shift();
    if (!f) return clearInterval(dress);
    f.ready = true;
    f.gone = false;
    suit(f);
  }, 1700);
  const FAR = lite ? 60 : 95;
  for (const f of all) {
    spots.push({
      f,
      get x() {
        return f.g.position.x;
      },
      get z() {
        return f.g.position.z;
      },
      y: () => f.g.position.y + (f.sit ? 0.35 : 0),
      rad: f.stand?.y ? 2.7 : f.sit ? 1.7 : 1.9,
      label: () =>
        (life.crew?.canRob(f) ? 'ограбить' : {
          alk: 'к алкашу',
          nar: 'к типу в капюшоне',
          gop: 'к пацанам',
          mama: 'к маме с коляской',
          vosp: 'к воспитательнице',
          baba: 'поговорить с бабкой',
          clerk: 'к прилавку',
          kid: 'поговорить с малым',
          ded: 'поговорить с дедом',
          cop: 'к милиционеру',
          tih: 'к мужику в маске',
          medic: 'подлечиться',
        })[kindOf(f)] || 'поговорить',
      test: () => !!api.talk && !f.gone && !f.down && !f.mood && f.g.visible && (!f.task || !!f.o.med),
      act: () => (life.crew?.canRob(f) ? life.crew.rob(f) : f.o.med ? api.heal?.(f) : api.talk.open(f)),
    });
  }
  function gaze(f, dt, dx, dz, D, same) {
    let y = 0, x = f.job === 'phone' && (f.stand || f.m > 0.5) ? 0.42 : 0;
    if (same && D < 5 && D > 0.3) {
      const a = Math.atan2(dx, dz) - f.a, w = Math.atan2(Math.sin(a), Math.cos(a));
      if (Math.abs(w) < 1.9) {
        y = clamp(w, -1.15, 1.15);
        x = clamp((f.g.position.y + 1.6 * f.h - api.p.y - 1.62) / Math.max(D, 0.8), -0.4, 0.5);
      }
    } else if (f.stand && !x) y = Math.sin(f.ph * 0.21) * 0.3;
    const k = Math.min(1, dt * 5);
    f.hy += (y - f.hy) * k;
    f.hx += (x - f.hx) * k;
    f.head.rotation.set(f.hx, f.hy, 0);
  }
  // по нескольку человек за кадр: кто далеко, тому грубую модель
  let turn = 0;
  function trim() {
    lodStep();
    const all = folk.length + sitters.length;
    for (let i = 0; i < 4; i++) {
      const k = turn++ % all, f = k < folk.length ? folk[k] : sitters[k - folk.length];
      if (f.gone || !f.g.visible) continue;
      const q = f.g.position, d = Math.hypot(api.cam.x - q.x, api.cam.z - q.z), far = d > (f.far ? 19 : 22);
      if (far === !!f.far && f.trim === f.body) continue;
      f.far = far;
      if (detail(f.g, far)) f.trim = f.body;
      else f.trim = null;
    }
  }
  function folkUpdate(dt, t) {
    trim();
    for (const f of sitters) {
      const p = f.g.position, dx = api.p.x - p.x, dz = api.p.z - p.z;
      f.g.visible = Math.hypot(api.cam.x - p.x, api.cam.z - p.z) < FAR;
      if (!f.g.visible) continue;
      f.ph += dt;
      const b = Math.sin(f.ph * 1.3) * 0.02;
      for (const i of [0, 1]) {
        f.l[i].rotation.set(-1.5, 0, (i ? 1 : -1) * 0.07);
        f.kn[i].rotation.x = 1.46;
        f.arms[i].rotation.set(-0.42 + b, 0, (i ? 1 : -1) * 0.1);
        f.el[i].rotation.set(-1.0 - b, 0, (i ? -1 : 1) * 0.55);
      }
      gaze(f, dt, dx, dz, Math.hypot(dx, dz), Math.abs(api.p.y - p.y) < 2.5);
    }
    for (const f of folk) {
      if (f.gone) {
        f.g.visible = false;
        continue;
      }
      const car = life.ride?.car && !life.seat ? life.ride : null;
      if (car && !f.down && Math.abs(car.v) > 2.5) {
        const dx = f.g.position.x - car.pos.x,
          dz = f.g.position.z - car.pos.z,
          s = Math.sin(car.a),
          c = Math.cos(car.a),
          u = dx * s + dz * c,
          w = -dx * c + dz * s;
        if (
          Math.abs(w) < car.S.W + 0.3 && u < car.S.f + 0.35 && u > car.S.r - 0.35 &&
          Math.abs(f.g.position.y - car.pos.y) < 1.5
        ) {
          if (knock(f, s * car.v * 0.95, c * car.v * 0.95, 'car')) {
            autos.api.sound('punch', car.pos, 6);
            api.crime?.('run', f.g.position, f);
          }
        }
      }
      f.sh.visible = !f.down;
      if (f.down) {
        fallen(f, dt);
        continue;
      }
      if (f.task) {
        f.g.visible = Math.hypot(api.cam.x - f.g.position.x, api.cam.z - f.g.position.z) < FAR;
        f.task(f, dt, t);
        continue;
      }
      if (f.mood) {
        roam(f, dt, t);
        continue;
      }
      if (f.gun?.visible) f.gun.visible = false;
      f.grip?.(false, false);
      let x0, z0, ux = 0, uz = 0;
      if (f.stand) {
        x0 = f.stand.x;
        z0 = f.stand.z;
      } else {
        const { P, S } = f.path;
        let i = 1;
        while (i < S.length - 1 && S[i] < f.s) i++;
        const k = clamp((f.s - S[i - 1]) / (S[i] - S[i - 1] || 1), 0, 1), A = P[i - 1], C = P[i], l = dist(A, C) || 1;
        ux = (C[0] - A[0]) / l;
        uz = (C[1] - A[1]) / l;
        x0 = lerp(A[0], C[0], k) - uz * f.off;
        z0 = lerp(A[1], C[1], k) + ux * f.off;
      }
      const was = f.back || 0;
      if (was > 0) f.back = Math.max(0, was - dt * 0.35);
      const x = lerp(x0, f.bx ?? x0, f.back || 0), z = lerp(z0, f.bz ?? z0, f.back || 0);
      const dx = api.p.x - x,
        dz = api.p.z - z,
        D = Math.hypot(dx, dz),
        same = Math.abs(api.p.y - f.g.position.y) < 2.5,
        block = same && D < 1.25;
      f.g.visible = Math.hypot(api.cam.x - x, api.cam.z - z) < FAR &&
        Math.abs(api.cam.y - (f.stand?.y ?? 0)) < (f.stand?.y ? 4 : 45);
      if (f.stand) f.m = was > 0 ? 1 : f.m * Math.exp(-dt * 6);
      else {
        const L = f.path.L;
        let hit = block || f.talking;
        for (const o of veh) {
          if (!hit && dist([o.g.position.x, o.g.position.z], [x + ux * f.d * 0.5, z + uz * f.d * 0.5]) < 0.6) {
            hit = life.ride === o;
          }
        }
        f.hit = hit;
        f.m += ((hit ? 0 : 1) - f.m) * Math.min(1, dt * 6);
        f.s += f.d * f.v * f.m * dt;
        if (f.s > L - 0.1) {
          f.s = L - 0.1;
          f.d = -1;
        }
        if (f.s < 0.1) {
          f.s = 0.1;
          f.d = 1;
        }
      }
      const want = f.stand
        ? (was > 0 ? Math.atan2(x0 - x, z0 - z) : f.talking && D > 0.1 ? Math.atan2(dx, dz) : f.stand.a)
        : f.hit && D > 0.1
        ? Math.atan2(dx, dz)
        : Math.atan2(ux * f.d, uz * f.d);
      let da = want - f.a;
      da = Math.atan2(Math.sin(da), Math.cos(da));
      f.a += da * Math.min(1, dt * 5);
      f.c[0] = x;
      f.c[1] = z;
      f.ph += dt * (f.stand && was <= 0 ? 1 : (f.v * f.m * 2.9) / Math.sqrt(f.h) + 0.3 * (1 - f.m));
      f.g.position.set(x, f.g.position.y, z);
      if (!f.g.visible) continue;
      const y = world.height(x, z, (f.stand?.y ?? 0.7) + 0.3), A = 0.44 * f.m;
      f.g.position.y = y + (Math.abs(Math.cos(f.ph)) * 0.025 - 0.02) * f.m;
      f.g.rotation.set(0, f.a, Math.sin(f.ph) * 0.018 * f.m);
      for (const i of [0, 1]) {
        const s = i ? 1 : -1, q = f.ph + (i ? 0 : Math.PI);
        f.l[i].rotation.set(-Math.sin(q) * A - 0.02, 0, 0);
        f.kn[i].rotation.x = Math.max(0, Math.sin(q - 1.9) * 0.5 + 0.42) * 0.85 * f.m;
        const bag = i && f.o.bag ? 0.25 : 1;
        f.arms[i].rotation.set(Math.sin(q) * A * 0.75 * bag + 0.03, 0, s * 0.05);
        f.el[i].rotation.set((-0.18 - 0.16 * f.m - Math.max(0, -Math.sin(q)) * 0.25 * f.m) * bag, 0, 0);
      }
      if (f.body) {
        f.body.rotation.set(0.025 + 0.025 * f.m, Math.sin(f.ph) * 0.085 * f.m, 0);
        f.body.scale.z = 1 + Math.sin(f.ph * (f.m > 0.5 ? 0.3 : 1.4)) * 0.006;
      }
      const calm = 1 - f.m * 0.999;
      if (f.job === 'phone') {
        f.arms[0].rotation.x = -0.5;
        f.el[0].rotation.set(-1.55, 0, 0.35);
      } else if (f.job === 'smoke' && f.stand) {
        const k = Math.max(0, Math.sin(t * 0.7 + f.stand.k)) ** 3;
        f.arms[0].rotation.x = -0.25 - k * 0.62;
        f.el[0].rotation.set(-0.75 - k * 1.42, 0, 0.25 + k * 0.22);
      }
      if (f.stand && f.stand.talk) {
        const k = Math.max(0, Math.sin(t * 0.43 + f.stand.k * 2.1)) * calm;
        f.arms[1].rotation.x -= k * (0.3 + Math.sin(t * 3.7) * 0.1);
        f.el[1].rotation.x -= k * (0.85 + Math.sin(t * 5.1) * 0.25);
        f.l[0].rotation.x -= 0.06;
        f.kn[0].rotation.x += 0.09;
      }
      gaze(f, dt, dx, dz, D, same);
    }
  }

  // ── сбили с ног: рэгдолл, потом встаёт и решает, бить в ответ или бежать ──
  const rag = makeRagdoll(world), all0 = () => [...folk, ...sitters];
  const rejoin = (f) => {
    const p = f.g.position;
    f.bx = p.x;
    f.bz = p.z;
    f.back = 1;
    f.c[2] = 0.24;
    if (f.stand) return;
    if (!f.own) {
      f.path = arcs.reduce((b, q1) => {
        const e = Math.min(...q1.P.map((v) => dist(v, [p.x, p.z])));
        return !b || e < b.e ? { e, q1 } : b;
      }, null).q1;
    }
    let bi = 0;
    f.path.P.forEach((v, i) => {
      if (dist(v, [p.x, p.z]) < dist(f.path.P[bi], [p.x, p.z])) bi = i;
    });
    f.s = f.path.S[bi];
  };
  const mood = (f, k, t) => {
    if (f.sit || f.down || (f.o.safe && k !== 'fear') || f.task || f.stand?.y !== undefined) return;
    if (f.mood?.k === 'mad' && k === 'fear') return;
    f.mood = { k, t, cd: 0.5, sw: 0, side: 1, w: 0, s: r() < 0.5 ? 1 : -1 };
    f.talking = false;
  };
  // свидетели рядом
  const crowd = (x, z, y, k, R0 = 11, not = null) => {
    let said = 0;
    for (const f of all0()) {
      const p = f.g.position, d = Math.hypot(p.x - x, p.z - z);
      if (f === not || f.down || d > R0 || Math.abs(p.y - y) > 3) continue;
      if (said < 2 && r() < 0.75) {
        const w = said++;
        setTimeout(() => api.talk?.bark(f, k), 350 + w * 1100);
      }
      if (f.o.gear) { if (k === 'see' || k === 'boom') mood(f, 'mad', 16); }
      else if (!tough(f) || k === 'boom') mood(f, 'fear', 4 + r() * 3);
    }
  };
  function knock(f, vx, vz, how = 'punch') {
    const v = Math.hypot(vx, vz) || 1, p = f.g.position;
    if (f.o.safe) {
      if (f.mood) return false;
      f.bx = p.x - (vz / v) * 1.6;
      f.bz = p.z + (vx / v) * 1.6;
      f.back = 1;
      if (!f.dodge || f.ph - f.dodge > 6) {
        f.dodge = f.ph;
        api.talk?.bark(f, 'car');
      }
      if (f.o.pram || f.o.sad || f.o.kind) {
        for (const e of folk) {
          if (e.o.safe && Math.hypot(e.g.position.x - p.x, e.g.position.z - p.z) < 12) {
            e.bx = 0;
            e.back = 0;
            mood(e, 'fear', 7);
          }
        }
      }
      return false;
    }
    if (f.sit) return false;
    const up = how === 'car' ? 1.2 + Math.min(4.5, v * 0.3) : how === 'boom' ? 4.2 : 1.1 + v * 0.22;
    if (f.down) {
      if (f.down.t < 0.25) return false;
      if (f.down.up < 0) {
        rag.kick(f.down, vx, up, vz, how);
        if (!f.dead) f.down.hold = f.down.t + 2.2;
        return true;
      }
    }
    const fresh = !f.down;
    f.mood = null;
    f.talking = false;
    f.g.rotation.order = 'YXZ';
    f.down = rag.begin({ g: f.g, head: f.head, arms: f.arms, el: f.el, l: f.l, kn: f.kn }, vx, up, vz, how);
    f.down.hold = 2.4 + Math.min(4, v * 0.28);
    f.hits = (f.hits || 0) + 1;
    if (how === 'boom' ? v > 3.2 : how === 'car' ? v > 7.5 : f.hits % 4 === 0) kill(f);
    f.c[0] = 1e6;
    f.c[2] = 0;
    if (fresh && f.o.kind === 'gop') {
      for (const e of folk) {
        if (e !== f && e.o.kind === 'gop' && Math.hypot(e.g.position.x - p.x, e.g.position.z - p.z) < 14) {
          mood(e, 'mad', 15);
        }
      }
    }
    if (fresh) {
      setTimeout(() => api.talk?.bark(f, how === 'boom' ? 'boom' : how === 'car' ? 'car' : 'hit'), 700);
      crowd(p.x, p.z, p.y, 'see', 11, f);
    }
    return true;
  }
  const kill = (f) => {
    if (!f.down || f.o.safe) return;
    f.dead = 1;
    life.kill1?.(f);
    f.down.hold = 1e9;
  }; // сам уже не встанет: мирного может откачать скорая, остальные так и лежат
  function fallen(f, dt) {
    const d = f.down;
    if (life.load?.f === f) {
      if (life.ride || api.flop()) life.toss(1);
      else {
        const y = api.yaw(),
          fx = -Math.sin(y),
          fz = -Math.cos(y),
          P = api.p,
          A = (u, w, h) => new THREE.Vector3(P.x + fx * u - fz * w, P.y + h, P.z + fz * u + fx * w);
        d.up = -1;
        d.pin = api.first()
          ? [[3, A(0.62, 0.2, 0.92)], [4, A(0.72, 0.2, 1.06)], [1, A(0.6, -0.28, 1.0)], [2, A(0.72, -0.28, 1.12)]]
          : [[3, A(0.2, 0.32, 1.47)], [4, A(0.2, 0.08, 1.47)], [1, A(-0.2, 0.36, 1.33)], [2, A(-0.2, 0.02, 1.33)]];
      }
    }
    if (f.thrown > 0) {
      f.thrown -= dt;
      for (const o of folk) {
        if (o === f || o.gone || o.down || o.o.kid) continue;
        const p = o.g.position, h = d.p[3], g = d.p[0];
        if (
          Math.min(Math.hypot(h.x - p.x, h.z - p.z), Math.hypot(g.x - p.x, g.z - p.z)) < 0.55 && h.y - p.y > -0.2 &&
          h.y - p.y < 1.9 && d.v > 1.5
        ) {
          knock(o, (p.x - h.x) * 5, (p.z - h.z) * 5);
          autos.api.sound('punch', p);
        }
      }
    }
    f.g.visible = Math.hypot(api.cam.x - f.g.position.x, api.cam.z - f.g.position.z) < FAR;
    if (f.dead && d.calm > 1.2 && !d.pin) {
      d.t += dt;
      d.hit = 0;
      return;
    }
    rag.step(d, dt);
    if (d.hit > 2.2 && d.t - (d.snd || -1) > 0.22) {
      d.snd = d.t;
      autos.api.sound('fall', f.g.position);
    }
    if (d.up < 0) {
      if (f.dead) return;
      if ((d.calm > 0.35 && d.t > d.hold) || d.t > d.hold + 5) rag.rise(d);
      return;
    }
    if (!d.done) return;
    f.a = d.yaw;
    f.down = null;
    f.g.rotation.set(0, f.a, 0);
    for (const o of [...f.l, ...f.arms, ...f.kn, ...f.el, f.head]) o.rotation.set(0, 0, 0);
    f.hx = f.hy = 0;
    f.m = 0;
    rejoin(f);
    f.dead = 0;
    if (f.task) {
      f.back = 0;
      return;
    }
    if (f.stand?.y) return;
    if (f.meek) {
      f.meek = 0;
      return;
    }
    mood(f, tough(f) ? 'mad' : 'fear', tough(f) ? 14 : 7);
    if (f.mood?.k === 'mad') api.talk?.bark(f, 'swear');
  }
  const gait = (f, A, run) => {
    f.body?.rotation.set(0.04 + 0.05 * run, Math.sin(f.ph) * 0.1 * f.m, 0);
    for (const i of [0, 1]) {
      const s = i ? 1 : -1, q = f.ph + (i ? 0 : Math.PI);
      f.l[i].rotation.set(-Math.sin(q) * A - run * 0.12, 0, 0);
      f.kn[i].rotation.set(
        Math.max(0, Math.sin(q - 1.9) * 0.5 + 0.42) * (0.8 + run * 0.75) * Math.min(1, A * 2.4),
        0,
        0,
      );
      f.arms[i].rotation.set(Math.sin(q) * A * 0.8, 0, s * 0.08);
      f.el[i].rotation.set(-0.25 - run * 1.1, 0, 0);
    }
  };
  // шаг с оружием в руках: лицом к цели, ноги идут куда надо
  const step = (f, vx, vz, dt) => {
    const p = f.g.position, q = { x: p.x + vx * dt, y: p.y, z: p.z + vz * dt };
    f.c[0] = 1e6;
    world.resolve(q, 0.26);
    const real = Math.hypot(q.x - p.x, q.z - p.z) / Math.max(dt, 1e-4);
    p.x = q.x;
    p.z = q.z;
    f.c[0] = p.x;
    f.c[1] = p.z;
    f.c[2] = 0.24;
    f.m += (Math.min(1, real / 2.4) - f.m) * Math.min(1, dt * 8);
    f.ph += dt * (real > 2.6 ? 9.4 : 6) * Math.max(0.1, f.m);
    const h = world.height(p.x, p.z, p.y + 0.4);
    p.y += (h - p.y) * Math.min(1, dt * 14);
    f.g.rotation.set(0.05 * f.m, f.a, 0);
    gait(f, 0.6 * f.m, 0);
    f.head.rotation.set(0, 0, 0);
    return real;
  };
  // дойти до точки, обходя углы: возвращает, сколько осталось
  function march(f, tx, tz, sp, dt, near = 0.5) {
    const p = f.g.position,
      dx = tx - p.x,
      dz = tz - p.z,
      D = Math.hypot(dx, dz),
      T = (f.go ||= { w: 0, s: 1 }),
      v = D > near ? Math.min(sp, 0.8 + D * 2.2) : 0;
    let da = Math.atan2(dx, dz) + T.w - f.a;
    da = Math.atan2(Math.sin(da), Math.cos(da));
    if (D > 0.1) f.a += da * Math.min(1, dt * 8);
    const q = { x: p.x + Math.sin(f.a) * v * dt, y: p.y, z: p.z + Math.cos(f.a) * v * dt };
    f.c[0] = 1e6;
    if (T.x !== tx && Math.hypot(T.x - tx, T.z - tz) > 3 || T.x === undefined) T.t = 0;
    T.x = tx;
    T.z = tz;
    T.t += dt;
    if (T.t < 11) world.resolve(q, 0.26);
    const real = Math.hypot(q.x - p.x, q.z - p.z) / Math.max(dt, 1e-4);
    if (v && real < v * 0.45) T.w = clamp(T.w + T.s * dt * 4, -2.2, 2.2);
    else T.w *= Math.exp(-dt * 1.2);
    p.x = q.x;
    p.z = q.z;
    f.c[0] = p.x;
    f.c[1] = p.z;
    f.c[2] = 0.24;
    f.m += (Math.min(1, real / 2.4) - f.m) * Math.min(1, dt * 8);
    f.ph += dt * (sp > 2 ? 9.4 : 5) * Math.max(0.1, f.m);
    const h = world.height(p.x, p.z, p.y + 0.4);
    p.y += (h + Math.abs(Math.cos(f.ph)) * 0.03 * f.m - p.y) * Math.min(1, dt * 14);
    const run = sp > 2.4 ? f.m : 0;
    f.g.rotation.set(0.1 * run, f.a, 0);
    gait(f, (sp > 2.4 ? 0.78 : 0.46) * f.m, run);
    f.head.rotation.set(0, 0, 0);
    return D;
  }
  // злой бежит драться, испуганный бежит прочь
  function roam(f, dt, t) {
    const m = f.mood,
      p = f.g.position,
      to = m.at || api.p,
      dx = to.x - p.x,
      dz = to.z - p.z,
      D = Math.hypot(dx, dz) || 1,
      mad = m.k === 'mad';
    if (!m.law) m.t -= dt;
    f.g.visible = Math.hypot(api.cam.x - p.x, api.cam.z - p.z) < FAR;
    if (m.law && api.fight?.(f, dt, t, step)) return;
    if (!m.law && (m.t <= 0 || D > (mad ? 24 : 30) || Math.abs(api.p.y - p.y) > 2.8 || (mad && life.ride))) {
      if (mad && D < 26) api.talk?.bark(f, 'calm');
      f.mood = null;
      rejoin(f);
      return;
    }
    const sp = m.law
        ? (D > (m.at ? 1.2 : life.ride ? 2.2 : 1.0) ? (m.fast ? 5.1 : 4.3) : 0)
        : mad
        ? (D > 1.0 ? 3.9 : 0)
        : D < 16
        ? 3.6
        : 1.5,
      want = (mad ? Math.atan2(dx, dz) : Math.atan2(-dx, -dz)) + m.w;
    let da = want - f.a;
    da = Math.atan2(Math.sin(da), Math.cos(da));
    f.a += da * Math.min(1, dt * 8);
    const q = { x: p.x + Math.sin(f.a) * sp * dt, y: p.y, z: p.z + Math.cos(f.a) * sp * dt };
    f.c[0] = 1e6;
    world.resolve(q, 0.26);
    const real = Math.hypot(q.x - p.x, q.z - p.z) / Math.max(dt, 1e-4);
    if (sp && real < sp * 0.45) m.w = clamp(m.w + m.s * dt * 4, -2.2, 2.2);
    else m.w *= Math.exp(-dt * 1.2);
    p.x = q.x;
    p.z = q.z;
    f.c[0] = p.x;
    f.c[1] = p.z;
    f.c[2] = 0.24;
    f.m += (Math.min(1, real / 2.4) - f.m) * Math.min(1, dt * 8);
    f.ph += dt * (sp > 2 ? 9.4 : 5) * Math.max(0.1, f.m);
    const h = world.height(p.x, p.z, p.y + 0.4);
    p.y += (h + Math.abs(Math.cos(f.ph)) * 0.03 * f.m - p.y) * Math.min(1, dt * 14);
    f.g.rotation.set(0.1 * f.m, f.a, 0);
    gait(f, 0.78 * f.m, f.m);
    f.head.rotation.set(0, 0, 0);
    f.grip?.(mad, mad);
    if (!mad) {
      if (D < 9) {
        for (const i of [0, 1]) {
          f.arms[i].rotation.set(-2.5 + Math.sin(f.ph * 1.3 + i) * 0.25, 0, (i ? 1 : -1) * 0.35);
          f.el[i].rotation.set(-0.7, 0, 0);
        }
      }
      return;
    }
    for (const i of [0, 1]) {
      f.arms[i].rotation.set(-0.95 + Math.sin(t * 9 + i * 3) * 0.05, 0, (i ? -1 : 1) * 0.18);
      f.el[i].rotation.set(-1.75, 0, 0);
    }
    if (m.at) return;
    if (m.law && life.ride) {
      if (D < 3 && Math.abs(life.ride.v) < 2.2 && Math.abs(api.p.y - p.y) < 2 && (m.cd -= dt) <= 0) {
        m.cd = 2;
        dismount();
        api.floor((dx / D) * 3, (dz / D) * 3, 'тебя вытащили из машины');
      }
      return;
    }
    if (m.law && Math.abs(api.p.y - p.y) > 2) return;
    if (m.sw > 0) {
      const was = m.sw;
      m.sw = Math.max(0, m.sw - dt * 3.2);
      const k = Math.sin(Math.min(1, (1 - m.sw) * 1.6) * Math.PI), i = m.side;
      f.arms[i].rotation.set(-0.95 - 0.62 * k, 0, (i ? -1 : 1) * 0.12);
      f.el[i].rotation.set(-1.75 + 1.65 * k, 0, 0);
      f.g.rotation.y += (i ? 1 : -1) * 0.3 * k;
      if (was > 0.68 && m.sw <= 0.68 && D < 1.55) {
        if (api.hurt(dx / D, dz / D)) {
          m.t = 1.4;
          api.talk?.bark(f, 'win');
          m.cd = 9;
        }
      }
    } else if (D < 1.45 && (m.cd -= dt) <= 0) {
      m.sw = 1;
      m.side ^= 1;
      m.cd = 0.55 + r() * 0.6;
      autos.api.sound('swing', p);
    }
  }

  let cur = null, n = 0;
  const life = {
    // лесная нечисть: тело как у прохожего, а ум свой
    extra(o, task) {
      const f = born(o, { stand: { x: 1e5, z: 1e5 }, no: -1, m: 0, c: circle(), v: 1, off: 0, task });
      f.gone = true;
      f.g.visible = false;
      f.c[0] = 1e6;
      folk.push(f);
      return f;
    },
    suit,
    talk: (f, k) => api.talk?.bark(f, k),
    granny(f) {
      api.talk?.close();
      const dx = api.p.x - f.g.position.x, dz = api.p.z - f.g.position.z, d = Math.hypot(dx, dz) || 1;
      api.talk?.bark(f, 'hit');
      autos.api.sound('punch', f.g.position);
      api.floor((dx / d) * 5, (dz / d) * 5, 'бабка приложила сумкой');
    },
    // поднятое тело: несём и швыряем
    toss(k = 9) {
      const L = life.load;
      if (!L) return;
      const d = api.dir();
      life.load = null;
      L.toss(d, k);
      autos.api.sound('swing', api.p);
    },
    haul(f) {
      life.load = {
        f,
        toss(d, k) {
          if (!f.down) return;
          rag.toss(f.down, new THREE.Vector3(d.x * k * 0.8, d.y * k * 0.8 + 1.8, d.z * k * 0.8));
          f.down.hold = f.down.t + 2.6;
          f.thrown = 1.3;
          if (f.dead) f.down.hold = 1e9;
        },
      };
      api.say?.('клик: швырнуть, E: положить');
    },
    knock,
    crowd,
    mood,
    rag,
    kill,
    march,
    gait,
    ride: null,
    seat: 0,
    follow() {
      const o = life.ride;
      if (!o || !life.seat) return;
      const d = o.a - ridA;
      ridA = o.a;
      api.turn(Math.atan2(Math.sin(d), Math.cos(d)));
      api.p.copy(o.pos);
    },
    lift,
    veh,
    folk,
    sitters,
    spots,
    vehAt: (
      i,
    ) => (i < 0 ? null : veh[i] || autos.cars[i - veh.length] || boards[i - veh.length - autos.cars.length] || null),
    rideNo:
      () => (!life.ride
        ? -1
        : life.ride.car
        ? veh.length + life.ride.id + (life.seat || 0) * 100
        : life.ride.drive
        ? veh.length + autos.cars.length + boards.indexOf(life.ride)
        : veh.indexOf(life.ride)),
    get locked() {
      return lift.on;
    },
    kindOf,
    crew: null,
    load: null,
    busy: () => false,
    inside: (x, z, y) =>
      lift.on || shops.inside(x, z, y) || (flat && flat.inside(x, z, y)) || world.insideStairs(x, z, y),
    // F: сесть в ближнюю машину или выйти
    getIn() {
      if (life.load || api.talk?.on || life.locked) return;
      if (life.ride) {
        dismount();
        return;
      }
      let b = null, m = 2.6;
      for (const s of spots) {
        const d = Math.hypot(s.x - api.p.x, s.z - api.p.z);
        if (
          d > m || Math.abs((typeof s.y === 'function' ? s.y() : s.y ?? api.p.y) - api.p.y) > 1.7 ||
          (s.test && !s.test())
        ) continue;
        const l = typeof s.label === 'function' ? s.label() : s.label;
        if (!VEH.test(l)) continue;
        const e = d + (/пассаж/.test(l) ? 0.9 : 0);
        if (e < m) {
          m = e;
          b = s;
        }
      }
      b?.act();
    },
    act() {
      if (life.load) {
        life.toss(3);
        return;
      }
      if (api.talk?.on) api.talk.close();
      else if (life.ride) dismount();
      else if (cur) cur.act();
    },
    key(c) {
      const m = /^(?:Digit|Numpad)(\d)$/.exec(c);
      if (m) go(+m[1] - 1);
    },
    leave() {
      if (life.ride) dismount();
      if (lift.on) {
        lift.on = false;
        panel.classList.remove('on');
      }
    },
    drive,
    walk(f, s) {
      if (lift.on && !lift.busy && lift.k > 0.9 && (f || s)) exitCab();
    },
    update(dt, t, playing, fly) {
      liftUpdate(dt);
      folkUpdate(dt, t);
      if (n++ % 5) return;
      cur = null;
      let b = 1e9;
      if (playing && !fly && !lift.on && !life.ride && !api.talk?.on) {
        for (const s of spots) {
          const d = Math.hypot(s.x - api.p.x, s.z - api.p.z);
          const q = d < 5 && s.f && life.crew?.canRob(s.f) ? d - 9 : d;
          if (d < (q < 0 ? 4.5 : s.rad) && q < b && Math.abs(s.y() - api.p.y) < 1 && (!s.test || s.test())) {
            b = q;
            cur = s;
          }
        }
      }
      const txt = playing && life.ride
        ? (life.ride.car
          ? 'выйти'
          : life.ride.drive && !touchy && performance.now() - life.ride.at > 5000
          ? ''
          : 'слезть')
        : cur
        ? cur.label()
        : '';
      if (actEl.dataset.t !== txt) {
        actEl.dataset.t = txt;
        actEl.firstElementChild.textContent = life.ride || VEH.test(txt) ? 'F' : 'E';
        actEl.lastElementChild.textContent = txt;
        actEl.classList.toggle('on', !!txt);
      }
    },
  };
  actEl.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    life.act();
  });
  return life;
}
