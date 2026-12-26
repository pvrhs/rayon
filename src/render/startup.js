import * as THREE from 'three';
import { relief } from '../world/terrain.js';
import { breath, touch, weak } from '../core/boot.js';

export function makeReflection({ R, scene, carP, autos, forest, G, player }) {
  // Capture all six directions with this season's trees, then restore camera culling on the next frame.
  let reflection = null;
  const probeFilter = weak ? null : new THREE.PMREMGenerator(R);
  return () => {
    const hero = player();
    if (!probeFilter) return;
    const rt = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true });
    const camera = new THREE.CubeCamera(.3, 260, rt), elevation = relief.e0, show = hero.obj.visible;
    camera.position.set(carP.x, carP.y + 1, carP.z);
    const showCars = autos.hide();
    hero.obj.visible = false;
    scene.add(camera);
    try {
      relief.e0 = relief.at(carP.x, carP.z);
      forest.update(carP.x, carP.z, null);
      R.shadowMap.needsUpdate = true;
      camera.update(R, scene);
      const previous = reflection;
      reflection = probeFilter.fromCubemap(rt.texture);
      autos.env = reflection.texture;
      G.reflection(reflection.texture, camera.position);
      previous?.dispose();
    } finally {
      scene.remove(camera);
      rt.dispose();
      relief.e0 = elevation;
      showCars();
      hero.obj.visible = show;
    }
  };
}

export function prepareRenderer({ R, scene, cam }) {
  const tryReady = (q) => {
    try {
      return q.isReady();
    } catch {
      return true;
    }
  };
  const warm = async (a, b) => {
    if (touch) return;
    const t0 = performance.now(), q0 = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
    let done = false;
    R.setRenderTarget(q0);
    R.compileAsync(scene, cam).catch(() => {}).then(() => {
      done = true;
    });
    R.setRenderTarget(null);
    const L = R.info.programs || [], n = L.length || 1;
    while (!done && performance.now() - t0 < 60000) {
      await breath(a + Math.round(((b - a) * L.filter(tryReady).length) / n));
      await new Promise((q) => setTimeout(q, 40));
    }
    q0.dispose();
  };
  return warm;
}

export async function uploadTextures({ R, scene, cam, p }) {
  if (!touch) return;
  const L = new Set();
  scene.traverseVisible((o) => {
    for (const m of [].concat(o.material || [])) {
      for (const k in m) if (m[k]?.isTexture) L.add(m[k]);
      for (const k in m.uniforms || {}) if (m.uniforms[k].value?.isTexture) L.add(m.uniforms[k].value);
    }
  });
  let sum = 0;
  for (const q of L) {
    const im = q.source.data;
    if (q.isRenderTargetTexture || !q.version || !im || im.gone) continue;
    R.initTexture(q);
    sum += (im.width || 0) * (im.height || 0) * (im.depth || 1) * 4;
    if (sum > 9e6) {
      sum = 0;
      await breath(99, 70);
    }
  }
  await breath(99, 250);
  // и двор показываем видеокарте кусками
  const C = scene.children.filter((o) => o.visible && !o.isLight), N = Math.ceil(C.length / (weak ? 14 : 7));
  relief.e0 = relief.at(p.x, p.z);
  const preview = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType });
  R.shadowMap.needsUpdate = true;
  for (const o of C) o.visible = false;
  for (let i = 0; i < C.length; i += N) {
    const B = C.slice(i, i + N);
    for (const o of B) o.visible = true;
    R.setRenderTarget(preview);
    R.render(scene, cam);
    R.setRenderTarget(null);
    for (const o of B) o.visible = false;
    await breath(99, 80);
  }
  preview.dispose();
  for (const o of C) o.visible = true;
  R.shadowMap.needsUpdate = true;
}
