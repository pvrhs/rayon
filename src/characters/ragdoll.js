import * as THREE from 'three';

// Рэгдолл: тринадцать точек, связанных костями. Падает по физике, потом поза тела снимается с точек.
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), H = 1 / 90, DOWN = V(0, -1, 0), UP = V(0, 1, 0);
// 0 голова, 1-2 плечи, 3-4 бёдра, 5-6 локти, 7-8 кисти, 9-10 колени, 11-12 стопы
const RAD = [0.11, 0.1, 0.1, 0.12, 0.12, 0.05, 0.05, 0.045, 0.045, 0.07, 0.07, 0.06, 0.06],
  INV = [1, 0.7, 0.7, 0.6, 0.6, 1.3, 1.3, 1.7, 1.7, 1, 1, 1.4, 1.4];
const BONES = [
    [1, 2],
    [3, 4],
    [1, 3],
    [2, 4],
    [1, 4],
    [2, 3],
    [0, 1],
    [0, 2],
    [1, 5],
    [2, 6],
    [5, 7],
    [6, 8],
    [3, 9],
    [4, 10],
    [9, 11],
    [10, 12],
  ],
  PUSH = { // доля удара каждой точке: в лицо, машиной, взрывом
    punch: [1.9, 1.15, 1.15, 0.55, 0.55, 1.3, 1.3, 1.5, 1.5, 0.15, 0.15, -0.1, -0.1],
    car: [0.5, 0.7, 0.7, 1.05, 1.05, 0.8, 0.8, 0.9, 0.9, 1.25, 1.25, 1.1, 1.1],
    boom: [1.1, 1, 1, 1, 1, 1.3, 1.3, 1.5, 1.5, 1.2, 1.2, 1.4, 1.4],
  };
const a = V(),
  b = V(),
  c = V(),
  x = V(),
  y = V(),
  z = V(),
  m = new THREE.Matrix4(),
  q = new THREE.Quaternion(),
  q2 = new THREE.Quaternion(),
  e = new THREE.Euler();

export function makeRagdoll(world) {
  const kick = (d, vx, vy, vz, how = 'punch', first = false) => {
    const K = PUSH[how], side = (Math.random() - 0.5) * 1.6;
    d.p.forEach((p, i) => {
      const k = K[i],
        tw = i < 9 ? (i % 2 ? 1 : -1) * side * 0.35 : 0,
        wx = vx * k - vz * tw * 0.4 + (Math.random() - 0.5) * 0.9,
        wy = vy * (how === 'car' ? 1 : i < 3 ? 1.1 : 0.55),
        wz = vz * k + vx * tw * 0.4 + (Math.random() - 0.5) * 0.9;
      if (first) d.o[i].copy(p);
      d.o[i].x -= wx * H;
      d.o[i].y -= wy * H;
      d.o[i].z -= wz * H;
    });
    d.calm = 0;
  };
  function begin(rig, vx, vy, vz, how) {
    rig.g.updateMatrixWorld(true);
    const at = (g, X, Y, Z) => g.localToWorld(V(X, Y, Z)), p = [at(rig.head, 0, 0.1, 0.01)];
    for (const L of [rig.arms, rig.l]) for (const g of L) p.push(at(g, 0, 0, 0));
    for (const g of rig.el) p.push(at(g, 0, 0, 0));
    for (const g of rig.el) p.push(at(g, 0, -0.28, 0));
    for (const g of rig.kn) p.push(at(g, 0, 0, 0));
    for (const g of rig.kn) p.push(at(g, 0, -0.42, 0.02));
    const s = rig.g.getWorldScale(V()).y,
      hip = rig.l[0].position.y * s,
      d = {
        rig,
        p,
        o: p.map((v) => v.clone()),
        len: BONES.map(([i, j]) => p[i].distanceTo(p[j])),
        neck: [p[0].distanceTo(p[3]), p[0].distanceTo(p[4])],
        hip,
        s,
        t: 0,
        calm: 0,
        acc: 0,
        up: -1,
        h: p.map((v) => v.y - 2),
        hit: 0,
      };
    kick(d, vx, vy, vz, how, true);
    return d;
  }
  const link = (d, i, j, L, k = 1, mode = 0) => {
    const A = d.p[i], B = d.p[j];
    a.subVectors(B, A);
    const l = a.length() || 1e-6;
    if (mode === 1 && l > L) return;
    if (mode === 2 && l < L) return;
    const w = INV[i] + INV[j], f = ((l - L) / l / w) * k;
    A.addScaledVector(a, f * INV[i]);
    B.addScaledVector(a, -f * INV[j]);
  };
  // колено гнётся только вперёд, локоть только назад
  const hinge = (d, i, j, k, dir) => {
    a.addVectors(d.p[i], d.p[k]).multiplyScalar(0.5);
    b.subVectors(d.p[j], a);
    const t = b.dot(z) * dir;
    if (t < 0) {
      d.p[j].addScaledVector(z, -t * dir * 0.5);
      d.p[i].addScaledVector(z, t * dir * 0.2);
      d.p[k].addScaledVector(z, t * dir * 0.2);
    }
  };
  const axes = (d) => {
    const P = d.p;
    y.addVectors(P[1], P[2]).sub(P[3]).sub(P[4]).normalize();
    x.subVectors(P[2], P[1]).add(P[4]).sub(P[3]);
    x.addScaledVector(y, -x.dot(y)).normalize();
    z.crossVectors(x, y);
  };
  function solve(d) {
    d.p.forEach((p, i) => {
      const o = d.o[i];
      b.subVectors(p, o).multiplyScalar(0.9965);
      if (b.lengthSq() > 0.09) b.setLength(0.3);
      o.copy(p);
      p.add(b);
      p.y -= 9.8 * H * H;
    });
    const N = d.pin;
    for (let n = 0; n < 7; n++) {
      if (N) {
        for (const [i, v] of N) {
          d.p[i].copy(v);
          d.o[i].copy(v);
        }
      }
      BONES.forEach(([i, j], k) => link(d, i, j, d.len[k]));
      link(d, 0, 3, d.neck[0] * 0.9, 1, 1);
      link(d, 0, 4, d.neck[1] * 0.9, 1, 1);
      link(d, 7, 1, 0.2 * d.s, 1, 1);
      link(d, 8, 2, 0.2 * d.s, 1, 1);
      link(d, 11, 3, 0.36 * d.s, 1, 1);
      link(d, 12, 4, 0.36 * d.s, 1, 1);
      link(d, 9, 10, 0.13, 1, 1);
      link(d, 11, 12, 0.13, 1, 1);
      link(d, 5, 3, 0.2, 1, 1);
      link(d, 6, 4, 0.2, 1, 1);
      if (n % 3 === 0) {
        axes(d);
        for (const s of [0, 1]) {
          hinge(d, 3 + s, 9 + s, 11 + s, 1);
          hinge(d, 1 + s, 5 + s, 7 + s, -1);
        }
      }
      d.p.forEach((p, i) => {
        const f = d.h[i] + RAD[i];
        if (p.y < f) {
          const o = d.o[i], v = o.y - p.y;
          if (v > 0.03) d.hit = Math.max(d.hit, v / H);
          p.y = f;
          const gr = world.grad(p.x, p.z);
          if (gr[0] || gr[1]) {
            o.x += gr[0] * 9.8 * H * H * 0.62;
            o.z += gr[1] * 9.8 * H * H * 0.62;
          }
          o.x += (p.x - o.x) * 0.16;
          o.z += (p.z - o.z) * 0.16;
          o.y = Math.max(o.y, f - 0) + Math.min(0, -v * 0.12);
        }
      });
    }
  }
  // снять позу с точек
  function pose(d) {
    const { g, arms, el, l, kn, head } = d.rig, P = d.p;
    axes(d);
    q.setFromRotationMatrix(m.makeBasis(x, y, z));
    g.quaternion.copy(q);
    a.addVectors(P[3], P[4]).multiplyScalar(0.5);
    g.position.copy(a).addScaledVector(y, -d.hip);
    q2.copy(q).invert();
    d.rig.body?.rotation.set(0, 0, 0);
    const bend = (j, i, k, o) => {
      b.subVectors(P[k], P[i]).normalize().applyQuaternion(q2);
      j.quaternion.setFromUnitVectors(DOWN, b);
      c.subVectors(P[o], P[k]).normalize().applyQuaternion(q2).applyQuaternion(j.quaternion.clone().invert());
      return c;
    };
    for (const s of [0, 1]) {
      el[s].quaternion.setFromUnitVectors(DOWN, bend(arms[s], 1 + s, 5 + s, 7 + s));
      kn[s].quaternion.setFromUnitVectors(DOWN, bend(l[s], 3 + s, 9 + s, 11 + s));
    }
    a.addVectors(P[1], P[2]).multiplyScalar(0.5);
    b.subVectors(P[0], a).normalize().applyQuaternion(q2);
    head.quaternion.setFromUnitVectors(UP, b);
    head.quaternion.slerp(q.identity(), 0.25);
  }
  function rise(d) {
    pose(d);
    const { g, arms, el, l, kn, head } = d.rig, back = z.y > 0, dx = back ? -y.x : y.x, dz = back ? -y.z : y.z;
    d.up = 0;
    d.yaw = Math.atan2(dx, dz);
    d.from = {
      q: g.quaternion.clone(),
      h: V().addVectors(d.p[3], d.p[4]).multiplyScalar(0.5),
      L: [...arms, ...el, ...l, ...kn, head].map((o) => [o, o.quaternion.clone()]),
    };
  }
  const ease = (k) => (k < 0 ? 0 : k > 1 ? 1 : k * k * (3 - 2 * k));
  return {
    begin,
    kick,
    rise,
    toss(d, v) {
      d.pin = null;
      d.calm = 0;
      const s = (Math.random() - 0.5) * 3;
      d.p.forEach((p, i) => {
        const k = i < 3 ? 1.12 : i > 8 ? 0.88 : 1;
        d.o[i].set(p.x - (v.x * k + v.z * s * 0.06) * H, p.y - v.y * k * H, p.z - (v.z * k - v.x * s * 0.06) * H);
      });
    },
    step(d, dt) {
      d.t += dt;
      d.hit = 0;
      if (d.up < 0) {
        if (d.pin) d.hold = d.t + 2.4;
        d.p.forEach((p, i) => {
          if (!d.pin && (i < 5 || i > 10)) {
            const k = { x: p.x, y: p.y, z: p.z };
            world.resolve(k, RAD[i]);
            p.x = k.x;
            p.z = k.z;
          }
          d.h[i] = world.height(p.x, p.z, p.y + 0.15);
        });
        d.acc = Math.min(d.acc + dt, 0.07);
        while (d.acc >= H) {
          d.acc -= H;
          solve(d);
        }
        pose(d);
        let v = 0;
        for (let i = 0; i < 5; i++) v = Math.max(v, d.p[i].distanceTo(d.o[i]) / H);
        d.calm = v < 0.35 ? d.calm + dt : 0;
        d.v = v;
        return d;
      }
      // встаёт: сперва на корточки, потом в рост
      d.up = Math.min(1, d.up + dt / 1.7);
      const k = d.up,
        { g, l } = d.rig,
        f = d.from,
        cr = Math.sin(Math.PI * ease(k)) * (k < 0.5 ? 1 : 1),
        h = world.height(f.h.x, f.h.z, f.h.y + 0.4),
        hipY = h + d.hip * (1 - 0.52 * cr) * ease(k * 1.7) + (f.h.y - h) * (1 - ease(k * 1.7));
      q.setFromEuler(e.set(0.75 * cr, d.yaw, 0, 'YXZ'));
      g.quaternion.slerpQuaternions(f.q, q, ease(k * 1.6));
      y.set(0, 1, 0).applyQuaternion(g.quaternion);
      g.position.set(f.h.x, hipY, f.h.z).addScaledVector(y, -d.hip);
      f.L.forEach(([o, o0], i) => {
        const n = i < 2 ? -0.7 * cr : i < 4 ? -0.35 * cr - 0.12 : i < 6 ? -1.75 * cr : i < 8 ? 2.05 * cr : -0.2 * cr;
        o.quaternion.slerpQuaternions(
          o0,
          q2.setFromEuler(e.set(n, 0, i < 2 ? (i ? 1 : -1) * 0.12 * (1 + cr) : 0)),
          ease(k * 1.9),
        );
      });
      d.done = k >= 1;
      return d;
    },
  };
}
