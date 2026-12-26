// Картинки предметов для инвентаря: ставим вещь перед отдельной камерой и снимаем.
import * as THREE from 'three';
import { relief, rigid } from '../world/terrain.js';

export function makeSnap({ R, scene }) {
  const snapS = new THREE.Scene(), snapC = new THREE.PerspectiveCamera(24, 1, 0.01, 20);
  snapS.add(new THREE.HemisphereLight('#ffffff', '#5a5650', 2.6));
  {
    const l = new THREE.DirectionalLight('#fff4e2', 3.4);
    l.position.set(-1.5, 3, 2.5);
    snapS.add(l);
  }
  function snap(obj, id) {
    const N = 192,
      rt = new THREE.WebGLRenderTarget(N, N, { samples: 4 }),
      g = new THREE.Group(),
      turn = new THREE.Group();
    turn.add(obj);
    obj.rotation.set(0, 0, 0);
    if (id > 6) turn.rotation.set(0, Math.PI / 2 - 0.35, 0);
    else if (id === 0) turn.rotation.set(-0.35, 0.5, -0.5);
    else turn.rotation.set(0.12, id === 6 ? 0.5 : 0.3, -0.72);
    g.add(turn);
    snapS.add(rigid(g));
    snapS.environment = scene.environment;
    g.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(turn, true), c = b.getCenter(new THREE.Vector3());
    if (id === 0) {
      c.y = b.max.y - 0.075;
      c.x = b.max.x - 0.075;
    }
    const s = b.getSize(new THREE.Vector3()),
      k = Math.max(s.x, s.y) / 2 / Math.tan(12 * Math.PI / 180) * (id === 0 ? 0.62 : 1.04) + s.z * (id > 6 ? 0.2 : 0.5),
      e0 = relief.at(0, 0);
    snapC.position.set(c.x, c.y + e0, c.z + k);
    snapC.lookAt(c.x, c.y + e0, c.z);
    const a0 = R.getClearAlpha(), rt0 = R.getRenderTarget(), sh = R.shadowMap.autoUpdate;
    R.shadowMap.autoUpdate = false;
    R.setClearAlpha(0);
    R.setRenderTarget(rt);
    R.clear();
    R.render(snapS, snapC);
    const px = new Uint8Array(N * N * 4);
    R.readRenderTargetPixels(rt, 0, 0, N, N, px);
    R.setRenderTarget(rt0);
    R.setClearAlpha(a0);
    R.shadowMap.autoUpdate = sh;
    g.removeFromParent();
    rt.dispose();
    const cv = document.createElement('canvas');
    cv.width = cv.height = N;
    const x = cv.getContext('2d'), im = x.createImageData(N, N);
    for (let i = 0; i < N; i++) {
      for (let j = 0; j < N; j++) {
        const q = ((N - 1 - i) * N + j) * 4, w = (i * N + j) * 4, A = px[q + 3];
        for (let h = 0; h < 3; h++) {
          im.data[w + h] = A
            ? Math.min(255, 255 * Math.pow(Math.min(1, (px[q + h] / A) * (id > 6 ? 3.2 : 1.25)), 1 / 2.2))
            : 0;
        }
        im.data[w + 3] = A;
      }
    }
    x.putImageData(im, 0, 0);
    return cv.toDataURL();
  }
  return { snap };
}
