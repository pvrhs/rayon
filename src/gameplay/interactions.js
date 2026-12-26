import * as THREE from 'three';
import { rng } from '../core/utils.js';

export function findBottles({ near, benches, bins, stair, shops }) {
  const bottles = [];
  {
    const rb = rng(314), ok = (x, z) => near(x, z) > 0.4;
    for (const b of benches.slice(0, 26)) {
      if (rb() < 0.6) {
        const x = b.x + rb.range(-1.2, 1.2), z = b.z + rb.range(-1.2, 1.2);
        if (ok(x, z)) bottles.push([x, z]);
      }
    }
    for (const b of bins) {
      const x = b[0] + rb.range(-1.3, 1.3), z = b[1] + rb.range(-1.3, 1.3);
      if (ok(x, z)) bottles.push([x, z]);
    }
    for (
      const [x, z] of [
        [24, -84],
        [27.5, -79.5],
        [33, -80],
        [18, -30.5],
        [20.6, -36],
        [-44, 22],
        [-36, 30],
        [-231, 65.4],
        [-20, -13],
        [4, 118],
        [12, -50],
      ]
    ) if (ok(x, z)) bottles.push([x, z]);
    for (const f of [0, 1, 3, 5]) bottles.push([...stair.W(-1.05, -0.6), stair.F(f), true]);
    for (const [x, z, y] of shops.bottles) bottles.push([x, z, y, true]);
  }
  return bottles;
}
export function birdPickup({ birds, life, p }) {
  const near = () => {
    let b = null;
    for (const o of [...birds.all, ...birds.loop]) {
      if (o.state === 2 && o.rest && !o.held) {
        const d = Math.hypot(o.p.x - p.x, o.p.z - p.z);
        if (d < 1.2 && (!b || d < b.d)) b = { d, o };
      }
    }
    return b?.o;
  };
  life.spots.push({
    get x() {
      return near()?.p.x ?? 1e6;
    },
    get z() {
      return near()?.p.z ?? 1e6;
    },
    y: () => p.y,
    rad: 1.2,
    test: () => !life.load,
    label: () => 'поднять ворону',
    act: () => {
      const o = near();
      if (!o) return;
      o.held = true;
      life.load = {
        bird: o,
        toss(d, k) {
          o.held = o.rest = false;
          o.v.set(d.x * k, d.y * k + 2, d.z * k);
          o.sp = 11;
          o.ro = 0;
          life.load = null;
        },
      };
    },
  });
}

export function weaponPickup({ life, autos, hands, law, p, time }) {
  // автомат лежит в милицейском УАЗе
  {
    const o = autos.cars.find((c) => c.tag === 'uaz'),
      at = new THREE.Vector3(),
      g = () => autos.W(o, o.S.r - 0.55, 0, 0, at);
    let back = -999;
    life.spots.push({
      get x() {
        return g().x;
      },
      get z() {
        return g().z;
      },
      y: () => o.pos.y,
      rad: 1.05,
      label: () => 'взять автомат из УАЗа',
      test: () => !life.ride && !o.by && !o.wreck && !o.burning && time() - back > 60,
      act: () => {
        back = time();
        hands.give2(8, 120);
        hands.give2(7, 16);
        law.crime('steal', p, null);
      },
    });
  }
}
export function placeInteractions(
  { bins, propInfo, M, G, world, pack, loose, autos, blackCar, life, hands, yard, talk, audio, p, say },
) {
  {
    const gc = {};
    for (const b of bins) {
      const c = b[3] || ['#23282a', '#26352b', '#2a2d2f'][bins.indexOf(b) % 3],
        m = new THREE.Mesh(gc[c] ||= propInfo.binGeo(c), M.prop),
        y = G.height(b[0], b[1]);
      m.position.set(b[0], y + 0.64, b[1]);
      m.rotation.y = b[2] || 0;
      m.castShadow = true;
      m.receiveShadow = true;
      {
        const at = {};
        pack.bin(() => {
          at.x = m.position.x;
          at.y = m.position.y - 0.64;
          at.z = m.position.z;
          return at;
        });
      }
      loose.add(m, { h: [0.6, 0.64, 0.43], m: 3.2, solid: true, burn: 2.2, cy: 0.64, mu: 0.42, snd: 'thump' });
    }
    const bg = new THREE.IcosahedronGeometry(0.115, 4),
      A = bg.attributes.position,
      C = new Float32Array(A.count * 3),
      f5 = new THREE.IcosahedronGeometry(1, 0).attributes.position,
      u = new THREE.Vector3(),
      w = new THREE.Vector3();
    for (let i = 0; i < A.count; i++) {
      u.fromBufferAttribute(A, i).normalize();
      let d = 0;
      for (let k = 0; k < f5.count; k++) d = Math.max(d, u.dot(w.fromBufferAttribute(f5, k).normalize()));
      C.fill(d > 0.945 ? 0.035 : 0.62, i * 3, i * 3 + 3);
    }
    bg.setAttribute('color', new THREE.BufferAttribute(C, 3));
    const ball = new THREE.Mesh(bg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 })),
      q0 = { x: 15.5, y: 0, z: -60.5 };
    world.resolve(q0, 0.5);
    ball.position.set(q0.x, G.height(q0.x, q0.z) + 0.115, q0.z);
    loose.add(ball, { h: [0.115, 0.115, 0.115], m: 0.12, round: true, e: 0.62, mu: 0.5, snd: 'punch' });
  }
  // канистра: в багажнике чёрной машины и у Audi
  for (const o of autos.cars.filter((c) => c === blackCar || c.tag === 'audi')) {
    const at = new THREE.Vector3(), g = () => autos.W(o, o.S.r - 0.55, 0, 0, at);
    life.spots.push({
      get x() {
        return g().x;
      },
      get z() {
        return g().z;
      },
      y: () => o.pos.y,
      rad: 0.95,
      label: () => 'бензин из багажника: сделать молотов',
      test: () => !life.ride && !o.by && !o.wreck && !o.burning,
      act: () => hands.brew(),
    });
  }
  for (const s of yard.spots) {
    let k = 0;
    life.spots.push({
      ...s,
      act: () => {
        if (s.talk) {
          talk.open(s.talk);
          return;
        }
        if (s.snd) audio.hit(s.snd, p);
        say(s.say[k++ % s.say.length]);
      },
    });
  }
}
