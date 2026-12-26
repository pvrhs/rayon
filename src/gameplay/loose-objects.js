import * as THREE from 'three';
import { clamp } from '../core/utils.js';

// Предметы с настоящей физикой: баки, колёса, капоты, двери, мяч. Коробка из восьми углов, трение, вращение, сон.
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  r1 = V(),
  v1 = V(),
  n1 = V(),
  t1 = V(),
  im = V(),
  q1 = new THREE.Quaternion(),
  UP = V(0, 1, 0);
export function makeLoose({ scene, world, autos, life, audio, G }) {
  const all = [];
  // h: половины размеров, m: масса в «баках», round: катится
  function add(
    obj,
    { h, m = 1, round = false, mu = 0.6, e = 0.25, solid = false, burn = 0, snd = 'thump', ttl = 0, cy = 0 },
  ) {
    const b = {
      o: obj,
      p: obj.position.clone(),
      q: obj.quaternion.clone(),
      v: V(),
      w: V(),
      h,
      m,
      I: (m * (h[0] ** 2 + h[1] ** 2 + h[2] ** 2)) / 2.2,
      mu,
      e,
      round,
      burn,
      snd,
      ttl,
      cy,
      R: Math.hypot(h[0], h[2]) * 0.8,
      still: 9,
      sleep: true,
      t: 0,
      sn: 0,
      char: 0,
      c: null,
      home: obj.position.clone(),
      corners: round
        ? null
        : [-1, 1].flatMap((x) => [-1, 1].flatMap((y) => [-1, 1].map((z) => V(x * h[0], y * h[1], z * h[2])))),
    };
    if (solid) {
      b.c = [b.p.x, b.p.z, b.R * 0.85];
      b.c.loose = true;
      world.circles.push(b.c);
    }
    obj.userData.live = true;
    obj.matrixAutoUpdate = true;
    if (!obj.parent) scene.add(obj);
    all.push(b);
    if (all.length > 90) {
      const i = all.findIndex((x) => x.ttl);
      if (i >= 0) kill(all[i]);
    }
    return b;
  }
  const kill = (b) => {
    const i = all.indexOf(b);
    if (i < 0) return;
    all.splice(i, 1);
    b.o.removeFromParent();
    b.gone = true;
    if (b.c) {
      const k = world.circles.indexOf(b.c);
      if (k >= 0) world.circles.splice(k, 1);
    }
  };
  const wake = (b) => {
    b.sleep = false;
    b.still = 0;
  };
  // импульс в точке
  const push = (b, at, ix, iy, iz) => {
    wake(b);
    b.v.x += ix / b.m;
    b.v.y += iy / b.m;
    b.v.z += iz / b.m;
    r1.subVectors(at, b.p);
    im.set(ix, iy, iz);
    b.w.addScaledVector(r1.cross(im), 1 / b.I);
    if (b.w.length() > 22) b.w.setLength(22);
  };
  function contact(b, r, g) { // точка тела r ниже земли g
    v1.crossVectors(b.w, r).add(b.v);
    const pen = g - (b.p.y + r.y);
    b.p.y += pen * 0.45;
    if (v1.y >= 0) return;
    const rn = r.x * r.x + r.z * r.z, k = 1 / b.m + rn / b.I, vn = v1.y, j = (-(1 + (vn < -1.2 ? b.e : 0)) * vn) / k;
    if (vn < -2.2 && b.sn <= 0) {
      b.sn = 0.18;
      audio.hit(vn < -5 ? 'crash' : b.snd, b.p, Math.min(8, -vn));
    }
    t1.set(v1.x, 0, v1.z);
    const vt = t1.length();
    let jt = 0;
    if (vt > 1e-4) {
      t1.divideScalar(vt);
      jt = Math.min(b.mu * j, vt / (1 / b.m + (r.y * r.y + rn * 0.5) / b.I));
    }
    im.set(-t1.x * jt, j, -t1.z * jt);
    if (vt <= 1e-4) im.set(0, j, 0);
    b.v.addScaledVector(im, 1 / b.m);
    r1.crossVectors(r, im);
    b.w.addScaledVector(r1, 1 / b.I);
  }
  function step(b, dt) {
    const gr = world.grad(b.p.x, b.p.z), n = 3, h = dt / n;
    b.sn -= dt;
    for (let s = 0; s < n; s++) {
      b.v.y -= 9.8 * h;
      if (b.p.y - b.h[1] < world.height(b.p.x, b.p.z, b.p.y) + 0.12) {
        b.v.x -= gr[0] * 9.8 * h * (b.round ? 0.7 : 1);
        b.v.z -= gr[1] * 9.8 * h * (b.round ? 0.7 : 1);
      }
      b.p.addScaledVector(b.v, h);
      const w = b.w.length();
      if (w > 1e-4) {
        q1.setFromAxisAngle(r1.copy(b.w).divideScalar(w), w * h);
        b.q.premultiply(q1).normalize();
      }
      const g = world.height(b.p.x, b.p.z, b.p.y + 0.1);
      if (b.round) { // шар или колесо: одна точка снизу
        const R = b.wheel ? wheelR(b) : b.h[1];
        if (b.p.y - R < g) contact(b, n1.set(0, -R, 0), g);
        b.v.x *= 1 - 0.12 * h;
        b.v.z *= 1 - 0.12 * h;
        if (b.wheel && b.p.y - R < g + 0.03) {
          r1.set(0, 0, 1).applyQuaternion(b.q);
          const lean = r1.y;
          if (Math.abs(lean) < 0.97) {
            t1.crossVectors(r1, UP).multiplyScalar(
              Math.sign(lean || 1) * h * (0.6 + (3.4 - Math.min(3, Math.hypot(b.v.x, b.v.z))) * 1.6),
            );
            b.w.add(t1);
          }
          b.w.multiplyScalar(1 - 0.5 * h);
        }
      } else {for (const c of b.corners) {
          n1.copy(c).applyQuaternion(b.q);
          if (b.p.y + n1.y < g) contact(b, n1.clone(), g);
        }}
      b.w.multiplyScalar(1 - 0.35 * h);
    }
    // стены и столбы
    const k = { x: b.p.x, y: b.p.y, z: b.p.z }, was = b.c && b.c[2];
    if (b.c) b.c[2] = -99;
    world.resolve(k, Math.min(b.R, 0.5), true);
    if (b.c) b.c[2] = was;
    const cx = k.x - b.p.x, cz = k.z - b.p.z, l = Math.hypot(cx, cz);
    if (l > 1e-4) {
      b.p.x = k.x;
      b.p.z = k.z;
      const nx = cx / l, nz = cz / l, vn = b.v.x * nx + b.v.z * nz;
      if (vn < 0) {
        b.v.x -= nx * vn * (1.2 + b.e);
        b.v.z -= nz * vn * (1.2 + b.e);
        b.w.multiplyScalar(0.7);
        if (vn < -2.5 && b.sn <= 0) {
          b.sn = 0.2;
          audio.hit(b.snd, b.p, -vn);
        }
      }
    }
    if (b.p.y < world.height(b.p.x, b.p.z, 99) - 6) b.p.y = world.height(b.p.x, b.p.z, 99) + 1;
    if (b.v.length() < 0.16 && b.w.length() < 0.35) {
      b.still += dt;
      if (b.still > 0.5) {
        b.sleep = true;
        b.v.set(0, 0, 0);
        b.w.set(0, 0, 0);
      }
    } else b.still = 0;
  }
  const wheelR = (b) => {
    r1.set(0, 0, 1).applyQuaternion(b.q);
    return Math.sqrt(Math.max(0, 1 - r1.y * r1.y)) * b.h[1] + Math.abs(r1.y) * b.h[2];
  };
  const L = {
    all,
    add,
    kill,
    push,
    blast(at, R, F) {
      for (const b of all) {
        const d = b.p.distanceTo(at);
        if (d > R) continue;
        const k = F * (1 - d / R), l = Math.hypot(b.p.x - at.x, b.p.z - at.z) || 0.3;
        push(
          b,
          v1.copy(b.p).add(n1.set(Math.random() - 0.5, -b.h[1] * 0.8, Math.random() - 0.5)).clone(),
          ((b.p.x - at.x) / l) * k,
          k * 0.75,
          ((b.p.z - at.z) / l) * k,
        );
      }
    },
    // луч удара или летящей бутылки
    hit(from, dir, len, power) {
      for (let d = 0.15; d < len; d += 0.08) {
        for (const b of all) {
          if (b.ttl && b.t < 0.3) continue;
          r1.copy(from).addScaledVector(dir, d);
          v1.copy(r1).sub(b.p).applyQuaternion(q1.copy(b.q).invert());
          if (
            Math.abs(v1.x) > b.h[0] + 0.04 || Math.abs(v1.y) > b.h[1] + 0.04 || Math.abs(v1.z) > b.h[2] + 0.04
          ) continue;
          const at = r1.clone();
          push(b, at, dir.x * power, dir.y * power * 0.4 + power * 0.12, dir.z * power);
          audio.hit(b.snd, b.p, 3);
          return { b, at };
        }
      }
      return null;
    },
    update(dt, p, speed, cam) {
      dt = Math.min(dt, 0.04);
      for (let i = all.length - 1; i >= 0; i--) {
        const b = all[i];
        b.t += dt;
        if (b.ttl && b.t > b.ttl && Math.hypot(b.p.x - cam.x, b.p.z - cam.z) > 25) {
          kill(b);
          continue;
        }
        const px = b.p.x - p.x, pz = b.p.z - p.z, pd = Math.hypot(px, pz), near = pd < 60 || !b.sleep;
        if (!near) {
          b.o.visible = pd < 170;
          continue;
        }
        b.o.visible = true;
        // игрок толкает плечом, мяч пинает
        if (!life.ride && Math.abs(b.p.y - p.y - 0.4) < 1.3 && pd < b.R + 0.34 && pd > 0.01) {
          const f = b.round && !b.wheel ? 1.5 + speed * 1.25 : speed * 0.75, need = f - (b.v.x * px + b.v.z * pz) / pd;
          if (need > 0.05 && speed > 0.4) {
            const j = Math.min(need * b.m, b.round && !b.wheel ? 9 : 0.9 + speed * 0.35);
            push(
              b,
              v1.set(b.p.x - (px / pd) * b.R, b.p.y + (b.round ? -b.h[1] * 0.3 : 0.05), b.p.z - (pz / pd) * b.R)
                .clone(),
              (px / pd) * j,
              b.round && !b.wheel ? j * 0.35 : 0,
              (pz / pd) * j,
            );
            if (b.round && !b.wheel && b.sn <= 0) {
              b.sn = 0.25;
              audio.hit('punch', b.p);
            }
          }
        }
        // машины сносят
        for (const o of autos.cars) {
          const dx = b.p.x - o.pos.x, dz = b.p.z - o.pos.z;
          if (Math.abs(dx) > 5 || Math.abs(dz) > 5 || Math.abs(b.p.y - o.pos.y) > 1.6 || (b.from === o && b.t < 1.2)) {
            continue;
          }
          const s = Math.sin(o.a),
            c = Math.cos(o.a),
            u = dx * s + dz * c,
            w = -dx * c + dz * s,
            mr = b.R * 0.7,
            F = o.S.f + mr,
            B = o.S.r - mr,
            Wd = o.S.W + mr;
          if (u > F || u < B || Math.abs(w) > Wd) continue;
          const pen = [F - u, u - B, Wd - Math.abs(w)],
            k = pen.indexOf(Math.min(...pen)),
            nu = k === 0 ? 1 : k === 1 ? -1 : 0,
            nw = k === 2 ? Math.sign(w) : 0,
            nx = nu * s - nw * c,
            nz = nu * c + nw * s;
          b.p.x += nx * pen[k];
          b.p.z += nz * pen[k];
          const vn = (b.v.x - o.vx) * nx + (b.v.z - o.vz) * nz;
          if (vn < -0.05) {
            const j = -vn * b.m * 1.3;
            push(
              b,
              v1.set(b.p.x - nx * b.R, b.p.y - b.h[1] * 0.35, b.p.z - nz * b.R).clone(),
              nx * j,
              Math.min(j * 0.06, b.m * 0.8),
              nz * j,
            );
            const f = Math.min(0.12, b.m * 0.05);
            o.vx *= 1 - f;
            o.vz *= 1 - f;
            if (vn < -3 && b.m > 0.5) {
              autos.crash(o, clamp(u, o.S.r, o.S.f), clamp(w, -o.S.W, o.S.W), -nu, -nw, Math.min(7, -vn * 0.4));
            }
          }
        }
        if (b.sleep) {
          if (b.c && pd < 60) {
            const h = world.height(b.p.x, b.p.z, b.p.y);
            if (b.p.y - b.h[1] * 1.6 > h + 0.4) wake(b);
          }
        } else {
          step(b, dt);
          for (const e of all) {
            if (e === b) continue;
            const ex = b.p.x - e.p.x, ez = b.p.z - e.p.z, d = Math.hypot(ex, ez), R = (b.R + e.R) * 0.8;
            if (d > R || d < 1e-3 || Math.abs(b.p.y - e.p.y) > b.h[1] + e.h[1]) continue;
            const nx = ex / d, nz = ez / d, vn = (b.v.x - e.v.x) * nx + (b.v.z - e.v.z) * nz;
            b.p.x += nx * (R - d) * 0.5;
            b.p.z += nz * (R - d) * 0.5;
            if (vn < -0.1) {
              const j = (-1.25 * vn) / (1 / b.m + 1 / e.m);
              b.v.x += (nx * j) / b.m;
              b.v.z += (nz * j) / b.m;
              push(e, e.p, -nx * j, 0, -nz * j);
            }
          }
          if (b.c) {
            b.c[0] = b.p.x;
            b.c[1] = b.p.z;
          }
        }
        b.o.position.copy(b.p);
        b.o.quaternion.copy(b.q);
        if (b.cy) b.o.position.add(v1.set(0, -b.cy, 0).applyQuaternion(b.q));
      }
    },
  };
  return L;
}
