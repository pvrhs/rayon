import * as THREE from 'three';
import { clamp } from '../core/utils.js';
import { rigid } from '../world/terrain.js';
import { fistQ } from '../characters/grip.js';
import { fpArm } from '../characters/hero.js';
import { GUN } from './guns.js';

// Вид из глаз. Координаты заданы в метрах относительно камеры, у оружия свои точки хвата.
export function makeArmView({ scene, cam, sleeve }) {
  const rig = new THREE.Group(), arms = [];
  scene.add(rigid(rig));
  rig.visible = false;
  let rest = 9, gait = 0, swap = 0, lastM = -1, sprint = 0;

  function dress() {
    for (const a of arms.splice(0)) a.removeFromParent();
    const look = sleeve();
    for (const s of [-1, 1]) {
      const g = fpArm(s, ...look);
      g.userData.s = s;
      g.userData.wide('idle');
      rig.add(g);
      arms.push(g);
    }
  }
  dress();

  // Точка хвата, направление предплечья и направление большого пальца.
  const hG = new THREE.Vector3(), hA = new THREE.Vector3(), hU = new THREE.Vector3(), offset = new THREE.Vector3();
  function place(arm, wide, gun = null) {
    if (gun) {
      hG.applyQuaternion(gun.quaternion).add(gun.position);
      hA.applyQuaternion(gun.quaternion);
      hU.applyQuaternion(gun.quaternion);
    }
    const grip = arm.userData.wide(wide);
    fistQ(arm.quaternion, arm.userData.s, hA, hU);
    arm.position.copy(hG).sub(offset.copy(grip.position).applyQuaternion(arm.quaternion));
  }

  // Правая кисть на рукоятке, левая поддерживает пистолет или держит цевьё.
  function gunArms(t, { vm, mode, zoom, loadT, rec, trig, speed }) {
    if (!vm) return;
    const rifle = mode === 8,
      dn = loadT > 0 ? Math.sin(Math.min(1, (1 - loadT / GUN[mode].load) * 1.02) * Math.PI) : 0,
      sway = Math.sin(t * 1.7) * 0.003 * (1 - zoom),
      run = speed > 3.6 && !trig && rec <= 0 ? 1 : 0;
    sprint += (run - sprint) * 0.12;
    const q = sprint * (1 - zoom);
    vm.position.set(
      (rifle ? 0.12 : 0.125) * (1 - zoom),
      (rifle ? -0.135 : -0.115) * (1 - zoom) - (rifle ? 0.099 : 0.0635) * zoom + sway - dn * 0.09 - q * 0.04,
      (rifle ? -0.34 : -0.4) + rec * (rifle ? 0.035 : 0.03),
    );
    vm.rotation.set(rec * (rifle ? 0.03 : 0.11) - dn * 0.45 - q * 0.35, q * 0.5, dn * 0.5);
    hG.set(rifle ? -0.006 : -0.003, rifle ? -0.029 : -0.021, 0.011);
    hA.set(-0.16, 0.34, -1);
    hU.set(0, 1, 0.45);
    place(arms[1], false, vm);
    if (rifle) {
      hG.set(-0.004, 0.024 - dn * 0.1, -0.235 + dn * 0.13);
      hA.set(0.66, 0.62, -0.3);
      hU.set(0, 0.05, -1);
    } else {
      hG.set(-0.02, -0.033 - dn * 0.11, 0.002);
      hA.set(0.36, 0.36, -0.95);
      hU.set(0.08, 1, 0.4);
    }
    place(arms[0], !rifle, vm);
  }

  // Бита, нож и расходники. Весь замах движется вместе с точкой хвата.
  function holdItem(t, { mode, side, sw }, travel, run) {
    const act = side > 0 && sw > 0,
      e = act ? 1 - sw : 0,
      k = act ? Math.sin(Math.min(1, e * 1.7) * Math.PI) : 0,
      st = Math.sin(gait + Math.PI),
      bob = Math.sin(t * 1.7) * 0.004 + Math.abs(st) * 0.012 * travel + st * run * 0.04;
    if (mode === 5) {
      const w = act
          ? (e < 0.3 ? (-e / 0.3) * 0.5 : -0.5 + Math.min(1, (e - 0.3) / 0.25) * 2.1 - Math.max(0, e - 0.6) * 4)
          : 0,
        q = Math.max(0, w);
      hG.set(0.17 - q * 0.1, -0.19 + bob + q * 0.03, -0.46 - q * 0.12);
      hA.set(-0.2 - q * 0.2, 0.42 - q * 0.2, -0.86);
      hU.set(0.16 - w * 0.9, 0.95 - q * 0.42, 0.12 - q * 0.75);
    } else if (mode === 6) {
      hG.set(0.2 - k * 0.12, -0.2 + bob + k * 0.09, -0.42 - k * 0.28);
      hA.set(-0.2, 0.3 + k * 0.25, -0.9);
      hU.set(-0.14, 0.95 - k * 0.15, 0.1 - k * 0.6);
    } else {
      hG.set(0.19 - k * 0.1, -0.2 + bob + k * 0.16, -0.43 - k * 0.2);
      hA.set(-0.2, 0.3 + k * 0.15, -0.9);
      hU.set(-0.1, 1, 0.12 + k * 0.4 - k * k * 0.9);
    }

    place(arms[1], mode === 1 || mode === 4);
  }

  // Свободные руки дышат вразнобой. В ударе кисть сжимается, после него возвращается в стойку.
  function freeArms(t, { mode, side, sw, carrying }, travel, run) {
    const guard = 1 - clamp((rest - 0.6) / 0.95, 0, 1), frame = Math.tan(cam.fov * Math.PI / 360) / 0.6494;
    const stride = Math.sin(gait), spread = Math.min(1.05, cam.aspect / 1.5);
    for (const a of arms) {
      const s = a.userData.s;
      if (mode && s > 0) continue;
      if (carrying) {
        a.userData.wide(false);
        a.position.set(s * 0.2, -0.33, -0.36);
        a.rotation.set(-1.22, s * 0.05, s * 0.1);
        continue;
      }
      const hit = s === side && sw > 0 ? Math.sin(Math.min(1, (1 - sw) * 1.7) * Math.PI) : 0;
      const step = -s * stride, sway = step * travel * (1 - hit), ready = guard * (1 - hit);
      const phase = t * 1.71 + s * 0.14, breath = (Math.sin(phase) + 0.19 * Math.sin(2 * phase - 0.42)) * (1 - hit);
      const reach = 0.379 + 0.007 * s + 0.41 * hit + 0.011 * ready + sway * (0.024 + run * 0.06);

      const x = (0.255 - s * 0.005 + 0.0018 * breath - 0.018 * ready + sway * 0.014) * Math.min(frame, 1.17) * spread;
      const y = -(0.274 + s * 0.004) * frame + breath * 0.0028 + Math.abs(sway) * 0.014 + sway * 0.035 * run +
        ready * 0.029;
      a.userData.wide(hit > 0.26 ? false : 'idle');
      a.position.set(s * (x * (1 - hit) + 0.06 * hit), y * (1 - hit) - 0.14 * hit, -reach);
      a.rotation.set(
        -1.298 + hit * 0.228 + 0.012 * breath + 0.16 * sway + 0.07 * ready,
        s * (0.418 + 0.013 * s + 0.011 * Math.cos(phase) - hit * 0.211),
        s * (-0.048 + hit * 0.408 + ready * 0.09 + 0.019 * sway),
      );
    }
  }

  function update(dt, t, state) {
    const { mode, first, speed, sw, lit, carrying } = state;
    rig.visible = first;
    rest = sw > 0 || lit > 0 ? 0 : rest + dt;
    gait += dt * speed * 2.1;
    if (mode !== lastM) {
      if (lastM >= 0) swap = 1;
      lastM = mode;
    }
    swap = Math.max(0, swap - dt * 4.2);

    if (!first) return;
    rig.position.copy(cam.position);
    rig.quaternion.copy(cam.quaternion);
    if (swap > 0) rig.translateY(-0.26 * swap * swap);
    if (mode >= 7) return gunArms(t, state);
    const travel = Math.min(1, speed / 5.8), run = clamp((speed - 3.2) / 2, 0, 1);
    freeArms(t, state, travel, run);
    if (mode > 0 && !carrying) holdItem(t, state, travel, run);
  }

  return {
    rig,
    dress,
    update,
    get grip() {
      return arms[1].userData.grip;
    },
  };
}
