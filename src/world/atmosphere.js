import * as THREE from 'three';
import { S } from '../core/seasons.js';
import { crows, steam, weather } from './sky.js';
export function makeAtmosphere({ scene, carP, T, G, near, blackCar, autos, sky, sun, touch }) {
  // ── пар, вороны, чувак ──
  const fwd = new THREE.Vector3(Math.cos(carP.a), 0, -Math.sin(carP.a)),
    side = new THREE.Vector3(Math.sin(carP.a), 0, Math.cos(carP.a));
  const ex = new THREE.Vector3(carP.x, carP.y + 0.27, carP.z).addScaledVector(fwd, -2.18).addScaledVector(side, -0.5);
  const steams = [
    steam(scene, T, {
      pos: ex,
      dir: fwd.clone().multiplyScalar(-1.15),
      n: 26,
      size: 1.6,
      rise: 1.7,
      alpha: 0.8,
      life: 3.8,
    }),
    steam(scene, T, {
      pos: new THREE.Vector3(-56, 0.6, 5),
      dir: new THREE.Vector3(0.2, 0.1, 0.2),
      n: 16,
      size: 2.4,
      rise: 2.4,
      alpha: 0.5,
      life: 6,
    }),
  ];
  const spots = [[20, -40], [22, -37], [18.5, -46], [30, 2], [27, -12], [40, 8], [-20, -28], [-26, -20], [-22, -8], [
    55,
    -50,
  ], [13, -62]].filter((p) => near(...p) > 2);
  const air0 = weather(scene), birds = crows(scene, spots, G.height);
  function exhaust(audio) {
    const o = blackCar;
    autos.W(o, o.S.r - 0.16, o.wreck ? -40 : 0.27, -0.5, ex);
    fwd.set(Math.sin(o.a), 0, Math.cos(o.a));
    steams[0].uniforms.uD.value.copy(fwd).multiplyScalar(-1.15);
    audio.motorAt(o.pos.x, o.wreck ? -900 : o.pos.y + 0.6, o.pos.z);
  }
  function updateWeather({ t, dt, ins, audio, pixels }) {
    air0.tick(t, dt, ins);
    audio.rain(air0.wet);
    air0.o.visible = !ins;
    air0.u.uT.value = t;
    air0.u.uPx.value = pixels * 0.8;
    sky.uniforms.uT.value = t;
    for (const s of steams) s.uniforms.uT.value = t;
  }
  const GLOOM = new THREE.Color('#18211f'), gloomed = new THREE.Color();
  let lastDread = 0;
  function spook(woods, dt, t) {
    woods.update(dt, t);
    const k = woods.dread;
    if (!k && !lastDread) return;
    lastDread = k;
    gloomed.set(S.q.fog).lerp(GLOOM, k * 0.86);
    scene.fog.color.copy(gloomed);
    scene.fog.density = S.q.dens * (touch ? 0.9 : 0.74) * (1 + 2.6 * k);
    sky.uniforms.uF.value.copy(gloomed);
    sky.uniforms.uTop.value.set(S.q.top).lerp(GLOOM, k * 0.8);
    sky.uniforms.uCl.value = S.q.cloud + (1 - S.q.cloud) * k;
    sun.intensity = S.q.sunI * (1 - 0.72 * k);
    scene.environmentIntensity = S.q.env * (1 - 0.4 * k);
  }
  return { air0, birds, exhaust, updateWeather, spook };
}
