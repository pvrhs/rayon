import * as THREE from 'three';
import { canvas, clamp, lerp, tex } from '../core/utils.js';
import { carGeometry, carPaint, SPECS } from './car-models.js';

// Все машины двора. Далёкие рисуются пачкой, ближние становятся настоящими: салон, стёкла, колёса, вмятины, езда.
const V3 = THREE.Vector3;
export function makeAutos({ scene, world, fx, list, thaw, near: NEAR = 12 }) {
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
    G = (t) => (geo[t] ||= carGeometry(SPECS[t]));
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
  let seen = null; // изнутри стекло почти не видно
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
    zero = new THREE.Matrix4().makeScale(0, 0, 0),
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
        K: null,
        segs: [],
      };
    for (let i = 0; i < 4; i++) {
      const s = { ax: 0, az: 0, bx: 0, bz: 0, y0: -5, y1: 0, cam: false, car: o };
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
  for (const t of new Set(list.map((c) => c.type))) {
    const mine = cars.filter((o) => o.type === t),
      g = G(t),
      mats = [
        carPaint('#fff', t === 'uaz' || t === 'med' ? { dirt: 0.1, snow: 0.35, wb: 1 } : { dirt: 0.75, snow: 0.75 }),
        glassFar,
        det,
        lamp.off,
      ];
    batch[t] = [g.paint, g.glass, g.whole, g.lights].map((q, i) => {
      const im = new THREE.InstancedMesh(q, mats[i], mine.length);
      im.userData.live = true;
      im.castShadow = i === 0;
      scene.add(im);
      return im;
    });
    mine.forEach((o, i) => {
      o.slot = i;
      batch[t][0].setColorAt(i, col.set(o.color));
      place(o);
    });
    for (const im of batch[t]) {
      im.computeBoundingSphere();
      im.frustumCulled = !mine.some((o) => o.flow);
    }
  }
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
    for (const [i, im] of batch[o.type].entries()) {
      im.setMatrixAt(o.slot, hide || (o.wreck && i === 1) ? zero : m4);
      im.instanceMatrix.needsUpdate = true;
      if (!hide && !o.flow && im.boundingSphere) im.computeBoundingSphere();
    }
  }

  function promote(o) {
    if (o.live) return;
    const g = G(o.type),
      root = new THREE.Group(),
      body = new THREE.Group(),
      mat = o.mat ||= carPaint(o.color, {
        dirt: o.dirt,
        snow: o.snow,
        ...(o.tag === 'black' ? { roughness: 0.16 } : o.tag === 'uaz' || o.tag === 'med' ? { wb: 1 } : {}),
      });
    if (env.value) mat.envMap = env.value;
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
    for (const q of g.panes) {
      const e = add(q.geo, glass);
      e.renderOrder = 2;
      e.visible = !o.broken.has(q.id);
      l.panes[q.id] = e;
    }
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
      h.userData = { front: x > 0, s, e, R: o.S.R * big };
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
    o.K ||= {
      name: 'за руль',
      seat: g.eye[1] - 1.76,
      back: g.eye[0] - 0.13,
      side: -g.eye[2],
      eye: g.eye,
      max: o.S.max || (o.type === 'lada' || o.type === 'wagon' ? 17 : 21),
      fast: o.S.fast || (o.type === 'audi' ? 29 : 25),
    };
    place(o, true);
    pose(o, 1);
    scene.add(root);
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
    o.live.body.rotation.set(o.lean + tx, 0, o.dive + tz);
    o.live.body.position.y = o.lost.size ? -0.05 - o.lost.size * 0.03 : 0;
    for (const w of o.live.wheels) {
      const u = w.userData;
      u.e.rotation.z -= ((o.v * dt) / u.R) * (u.s < 0 ? -1 : 1) * (dt < 0.2 ? 1 : 0);
      w.rotation.y = u.front ? -o.st * 0.5 : 0;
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
        const d = Math.hypot(A[i] - u, (A[i + 1] - y) * 0.8, A[i + 2] - z);
        if (d > rad) continue;
        const e = 1 - d / rad,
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
    if (o.broken.has(id)) return false;
    promote(o);
    const q = G(o.type).panes.find((e) => e.id === id);
    if (!q) return false;
    o.broken.add(id);
    o.used = true;
    o.live.panes[id].visible = false;
    if (id !== 'ws' && id !== 'rs') o.open = true;
    const c = Math.abs(Math.sin(o.a)), s = Math.abs(Math.cos(o.a)), at = W(o, q.c.x, q.c.y, q.c.z);
    fx.burst(at, 46, { spread: [(q.s.x * c + q.s.z * s) / 2, q.s.y / 2, (q.s.x * s + q.s.z * c) / 2], vel, kick: 1.2 });
    api.hurt(o, 2);
    api.sound('glass', at);
    return true;
  }
  const api = { sound: () => {}, shake: () => {}, mine: () => null, hurt: () => {}, shadows: () => {} };
  function crash(o, u, z, nx, nz, imp) { // удар: местная точка и направление внутрь
    if (imp < 1.6) return;
    dent(o, u, 0.62, z, nx, nz, 0.5 + Math.min(0.6, imp * 0.045), Math.min(0.3, 0.02 + imp * 0.018));
    api.hurt(o, imp > 3 ? (imp - 2) * 1.7 : 0);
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
  function step(o, dt, f, st, run, brake) {
    if (o.hp < 30) f *= 0.55;
    const mine = api.mine() === o || !!o.by?.law, K = o.K, s = Math.sin(o.a), c = Math.cos(o.a);
    let vf = o.vx * s + o.vz * c, vl = o.vx * c - o.vz * s;
    const v0 = vf;
    if (mine && !brake) {
      const g = world.grad(o.pos.x, o.pos.z, 1.2), k = g[0] * s + g[1] * c;
      if (Math.abs(k) > 0.03) vf -= 8 * k * dt;
    }
    if (mine) {
      const max = run ? K.fast : K.max;
      if (f > 0) vf += (vf < 0 ? 9 : vf < max ? 6.2 * (1 - 0.6 * (vf / max) ** 2) : -1.5) * f * dt;
      else if (f < 0) vf = vf > 0.3 ? Math.max(0, vf + 10 * f * dt) : Math.max(-6, vf + 3.4 * f * dt);
      else vf -= Math.sign(vf) * Math.min(Math.abs(vf), (0.7 + Math.abs(vf) * 0.09) * dt);
      if (brake) vf -= Math.sign(vf) * Math.min(Math.abs(vf), 5.5 * dt);
      o.st += (st - o.st) * Math.min(1, dt * (st ? 4.5 : 7));
      const yaw = (-vf / 2.5) * Math.tan(o.st * lerp(0.6, 0.13, clamp(Math.abs(vf) / 24, 0, 1))) * (brake ? 1.35 : 1);
      o.w += (yaw - o.w) * Math.min(1, dt * 9);
    } else {
      const d = Math.hypot(vf, vl), k = d ? Math.max(0, d - 4.2 * dt) / d : 0;
      vf *= k;
      vl *= k;
      o.w *= Math.exp(-dt * 3);
      if (Math.abs(o.w) < 0.02) o.w = 0;
    }
    vl *= Math.exp(-dt * (mine ? (brake ? 0.8 : 4.6) : 1.2));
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
      batch[o.type][0].setColorAt(o.slot, col.set('#120f0d'));
      batch[o.type][0].instanceColor.needsUpdate = true;
      if (o.live) {
        o.mat.userData.u.uChar.value = 1;
        o.live.detail.material = charD;
        o.live.salon.material = o.live.lights.material = charI;
        for (const w of o.live.wheels) w.userData.e.material = charD;
      }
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
      if (o.mat) o.mat.userData.u.uChar.value = 0;
      o.pos.copy(o.home);
      o.a = o.a0;
      o.pos.y = world.height(o.pos.x, o.pos.z, o.pos.y + 1);
      batch[o.type][0].setColorAt(o.slot, col.set(o.color));
      batch[o.type][0].instanceColor.needsUpdate = true;
      place(o);
      seat(o);
    },
    rest(o) {
      seat(o);
      if (o.live) pose(o, 1);
    },
    set env(e) {
      env.value = e;
      for (const o of cars) if (o.mat) o.mat.envMap = e;
      glass.envMap = e;
    },
    // руль: возвращает скорость для камеры и звука
    drive(o, dt, f, st, run, p, brake) {
      const da = step(o, dt, f, st, run, brake);
      p.copy(o.pos);
      return [Math.abs(o.v), da];
    },
    inside(o) {
      if (seen === o) return;
      if (seen?.live) { for (const e of Object.values(seen.live.panes)) e.material = glass; }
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
      for (const L of Object.values(batch)) for (const m of L) m.visible = v;
    },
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
    exit(o, k = 0) {
      if (!k) o.st = 0;
      o.live.paint.castShadow = true;
      api.shadows();
      const w = o.S.W + 0.5, sd = [[0.1, -w], [0.1, w], [-0.7, -w], [-0.7, w]];
      for (const [u, z] of [sd[k], sd[k ^ 1], [o.S.r - 0.6, 0]]) {
        const q = W(o, u, 0, z), k = q.clone();
        world.resolve(k, 0.32);
        if (k.distanceTo(q) < 0.25) return k;
      }
      return W(o, o.S.r - 0.6, 0, 0);
    },
    ghost(o, x, y, z, a, st, dt, sp) {
      promote(o);
      if (!o.open) smash(o, 'fl');
      o.used = true;
      o.pos.set(x, y, z);
      o.a = a;
      o.st = st;
      o.vx = o.vz = 0;
      o.v = sp;
      pose(o, dt);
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
    hit(from, dir, len, power = 1) {
      for (let d = 0.2; d < len; d += 0.07) {
        const x = from.x + dir.x * d, y = from.y + dir.y * d, z = from.z + dir.z * d;
        for (const o of cars) {
          if (Math.abs(o.pos.x - x) > 3 || Math.abs(o.pos.z - z) > 3) continue;
          if (!o.live) promote(o);
          const [u, w] = L(o, x, z), h = y - o.pos.y, S = o.S, g = G(o.type);
          if (u < S.r - 0.03 || u > S.f + 0.05 || Math.abs(w) > S.W + 0.02 || h < 0.25 || h > g.roof) continue;
          const s = Math.sin(o.a), c = Math.cos(o.a), nu = dir.x * s + dir.z * c, nw = -dir.x * c + dir.z * s;
          if (h > S.belt) {
            const b = g.panes.filter((q) =>
              !o.broken.has(q.id) && Math.abs(q.c.x - u) < q.s.x / 2 + 0.1 && Math.abs(q.c.z - w) < q.s.z / 2 + 0.16
            ).sort((p, q) =>
              Math.hypot(p.c.x - u, p.c.z - w) - Math.hypot(q.c.x - u, q.c.z - w)
            )[0];
            if (b) {
              smash(o, b.id, [dir.x * 1.5, 0.3, dir.z * 1.5]);
              return { o, glass: true, at: new V3(x, y, z) };
            }
            if (Math.abs(w) < S.wr) continue;
          }
          dent(o, u, h, w, nu, nw, 0.24 + 0.08 * power, 0.028 * power);
          api.hurt(o, 1.8 * power);
          o.vx += dir.x * 0.12 * power;
          o.vz += dir.z * 0.12 * power;
          api.sound('thump', o.pos);
          return { o, at: new V3(x, y, z) };
        }
      }
      return null;
    },
    update(dt, cam) {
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
      for (const o of cars) {
        const d = Math.hypot(o.pos.x - cam.x, o.pos.z - cam.z);
        const far = o.tag ? 50 : 0;
        if (d < NEAR + far) promote(o);
        else if (d > FAR + far && !o.by && o !== api.mine()) demote(o);
        if (o.live) o.live.root.visible = d < 170;
      }
    },
  };
}
