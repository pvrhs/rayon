import * as THREE from 'three';
import { PLAYER } from '../core/config.js';
import { relief } from '../world/terrain.js';
import { clamp } from '../core/utils.js';
export function makeCamera({ seat, cam, world, G, p, autos, life, dir, audio, editor, hands, controls, display }) {
  const { TW, TH } = display;
  const tmp = new THREE.Vector3();
  let camD = 3;
  // Один свободный участок у подъезда для примерки. Координаты игрока в мире остаются прежними.
  const [sx, sz] = PLAYER.start, [tx, tz] = PLAYER.look;
  const previewYaw = Math.atan2(sx - tx, sz - tz);
  const fx = -Math.sin(previewYaw), fz = -Math.cos(previewYaw);
  const x = sx + fx * 3.74, z = sz + fz * 3.74;
  const fittingRoom = { x, z, y: world.height(x, z, .6), fx, fz, yaw: previewYaw };

  // Live first-launch composition. Neither the simulation nor network position is teleported.
  const openingEye = new THREE.Vector3(), openingTarget = new THREE.Vector3();
  function frameBench() {
    const ratio = TW() / Math.max(1, TH()), narrow = ratio < .87;
    const a = seat.a - .21, d = narrow ? 2.12 : clamp(1.31 - .12 * (ratio - 1.42), 1.20, 1.53);
    const framing = narrow ? 0 : TH() < 535 ? .175 : -.13;
    const x = seat.x + framing * Math.cos(seat.a), z = seat.z - framing * Math.sin(seat.a);
    const y = G.height(seat.x, seat.z) + relief.at(seat.x, seat.z) - relief.at(p.x, p.z);
    openingTarget.set(x, y + (narrow ? 1.43 : ratio > 1.92 ? 1.075 : 1.034), z);
    openingEye.set(x + Math.sin(a) * d, y + 1.52, z + Math.cos(a) * d);
  }

  function update(
    { dt, t, tp, ins, ride, face, vel, speed, air, flop, fallV, low, eyeY, bob, dip, hero, startShow, intro, q, shake },
  ) {
    const { yaw, third, fly, playing } = controls;
    hero.obj.visible = (!fly && tp) || startShow;
    if (editor.on) { // примерочная: камера стоит перед персонажем
      const { x: X, y: Y, z: Z, fx, fz, yaw: angle } = fittingRoom;
      const port = TW() < 760 && TH() > TW();
      const hy = Y + relief.at(X, Z) - relief.at(p.x, p.z) + (editor.face ? 1.6 : .93) * hero.obj.scale.y;
      const d = editor.face ? 1.3 : port ? 4.4 : 3.4,
        need = editor.face ? (port ? 1 : 0.62) : port ? 5 : 2.35,
        w = TW(),
        h = TH(),
        pw = Math.min(430, w * 0.52);
      hero.obj.visible = true;
      hero.obj.position.set(X, Y, Z);
      hero.obj.rotation.set(0, angle + editor.rot, 0);
      hero.update(dt, 0, t, 0, false, null);
      cam.fov = 2 * Math.atan(need / 2 / d) * 180 / Math.PI;
      cam.setViewOffset(w, h, port ? 0 : pw / 2, port ? h * 0.275 : 0, w, h);
      cam.position.set(X - fx * d, hy, Z - fz * d);
      dir.set(fx, 0, fz);
    } else if (fly) cam.position.copy(p);
    else if (tp) {
      if (ride) face = ride.a;
      else if (((hero.gun && hero.aim) || hero.pee) && !flop) face = yaw + Math.PI;
      else if (speed > 0.3) {
        const a = Math.atan2(vel.x, vel.z);
        let d = a - face;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        face += d * Math.min(1, dt * 10);
      }
      hero.obj.position.set(p.x, eyeY, p.z);
      hero.obj.rotation.y = face;
      if (!hero.down) {
        hero.update(
          dt,
          speed,
          t,
          low,
          air,
          ride && life.seat ? { car: true, pas: life.seat, K: autos.seatK(ride, life.seat), a: ride.a, st: 0 } : ride,
        );
      }
      if (flop > 0) {
        if (!hero.down) {
          hero.obj.rotation.order = 'YXZ';
          hero.down = life.rag.begin(hero.rig, fallV[0], 1.2 + Math.hypot(...fallV) * 0.22, fallV[1], 'punch');
        }
        const d = hero.down;
        life.rag.step(d, dt);
        if (d.hit > 2.2 && d.t - (d.snd || -1) > 0.25) {
          d.snd = d.t;
          audio.hit('fall', p);
        }
        if (flop < 1.75 && d.up < 0) life.rag.rise(d);
        if (d.up < 0) {
          p.x = (d.p[3].x + d.p[4].x) / 2;
          p.z = (d.p[3].z + d.p[4].z) / 2;
        }
      } else if (hero.down) {
        face = hero.down.yaw;
        hero.down = null;
        for (
          const o of [...hero.rig.arms, ...hero.rig.el, ...hero.rig.l, ...hero.rig.kn, hero.rig.head, hero.rig.body]
        ) {
          o.rotation.set(0, 0, 0);
        }
        hero.obj.rotation.set(0, face, 0);
        hero.obj.position.set(p.x, eyeY, p.z);
        hero.update(dt, 0, t, 0, false, null);
      }
      const want = life.locked ? 0.45 : ins ? 1.7 : ride ? (ride.car ? 6.2 : 4) : 3.1,
        off = ins ? 0.2 : ride ? 0.42 : 0.66,
        tx = p.x + Math.cos(yaw) * off,
        tz = p.z - Math.sin(yaw) * off,
        ty = eyeY + (ride?.car ? 1.45 : 1.56) - low * 0.45;
      const bx = tx - dir.x * want,
        bz = tz - dir.z * want,
        k = world.ray(p.x, p.z, bx, bz, p.y + 1),
        dd = want * Math.max(0.16, k * 0.9);
      camD += (dd - camD) * Math.min(1, dt * (dd < camD ? 30 : 5));
      cam.position.set(tx - dir.x * camD, ty - dir.y * camD, tz - dir.z * camD);
      cam.position.y = Math.max(
        cam.position.y,
        (ins ? eyeY : G.height(cam.position.x, cam.position.z) + relief.at(cam.position.x, cam.position.z) -
          relief.at(p.x, p.z)) +
          0.25,
      );
      if (ins) cam.position.y = Math.min(cam.position.y, eyeY + 1.95);
    } else {
      const A = ride ? 0.004 : Math.min(1, speed / 2) * (speed > 3.6 ? 0.045 : 0.022);
      cam.position.set(
        p.x + Math.cos(yaw) * Math.sin(bob) * A * 0.6,
        eyeY + (ride ? 1.62 + ride.K.seat : PLAYER.eye) - low * 0.72 - dip -
          (flop > 0 ? Math.min(1, flop * 1.4) * 1.15 : 0) + Math.abs(Math.cos(bob)) * A + Math.sin(t * 1.4) * 0.004,
        p.z - Math.sin(yaw) * Math.sin(bob) * A * 0.6,
      );
      if (ride?.car) autos.W(ride, ...autos.seatK(ride, life.seat).eye, cam.position);
      if (ride) {
        hero.fp = true;
        hero.obj.visible = playing;
        hero.obj.position.set(p.x, eyeY, p.z);
        hero.obj.rotation.y = face = ride.a;
        hero.update(
          dt,
          speed,
          t,
          low,
          air,
          life.seat ? { car: true, pas: life.seat, K: autos.seatK(ride, life.seat), a: ride.a, st: 0 } : ride,
        );
        hero.fp = false;
      }
    }
    if (intro) {
      cam.position.copy(openingEye);
      dir.copy(openingTarget).sub(openingEye).normalize();
      const x = seat.x + 1.5, z = seat.z + 1.96;
      hero.obj.position.set(x, world.height(x, z, .60), z);
      hero.obj.rotation.y = seat.a + .18 + .11 * Math.sin(t * .47);
      hero.obj.visible = true;
      hero.update(dt, 0, t, 0, false, null);
    } else if (!editor.on && !playing && !fly && !third && !q) { // на стартовом экране твой чувак стоит перед камерой
      const fx = -Math.sin(yaw),
        fz = -Math.cos(yaw),
        k = world.ray(p.x, p.z, p.x + fx * 4.4, p.z + fz * 4.4, p.y + 1),
        d = 4.4 * k * 0.85,
        side = innerWidth > 900 ? 0.25 : 0,
        x = p.x + fx * d + Math.cos(yaw) * side,
        z = p.z + fz * d - Math.sin(yaw) * side;
      hero.obj.visible = d > 2.6 && !life.locked;
      hero.obj.position.set(x, world.height(x, z, p.y), z);
      hero.obj.rotation.y = yaw + Math.sin(t * 0.5) * 0.35;
      hero.update(dt, 0, t, 0, false, null);
    }
    autos.inside(ride?.car && !third && !fly ? ride : null);
    const handsAt = playing && !fly && !ride && !flop && !life.locked;
    if (shake > 0.01) {
      const k = shake * 0.07;
      cam.position.x += Math.sin(t * 91) * k;
      cam.position.y += Math.sin(t * 77) * k;
      cam.position.z += Math.sin(t * 83) * k;
      shake *= Math.exp(-dt * 7);
    }
    cam.lookAt(tmp.copy(cam.position).add(dir));
    const fov = PLAYER.fov + (ride?.car ? Math.min(12, speed * 0.5) : speed > 3.6 && !third ? 4 : 0) -
      hands.zoom * (hands.mode === 8 ? 26 : 18);
    if (!editor.on && Math.abs(cam.fov - fov) > 0.05) {
      cam.fov += (fov - cam.fov) * Math.min(1, dt * 6);
      cam.updateProjectionMatrix();
    }
    hero.rig.head.visible = !(ride && !tp && !fly && playing);
    cam.updateMatrixWorld();
    return { face, shake, handsAt };
  }
  return {
    openingEye,
    frameBench,
    update,
    get distance() {
      return camD;
    },
  };
}
