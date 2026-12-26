import * as THREE from 'three';
import { clamp } from '../core/utils.js';
import { S } from '../core/seasons.js';
export function makeVisibility({ scene, cam, R, forest, display }) {
  const lods = [];
  let lodN = 0;
  scene.updateMatrixWorld(true);
  scene.traverse((o) => {
    if (o.userData.lod) lods.push(o);
    if (o.isInstancedMesh && !o.userData.live && o.instanceMatrix.usage === THREE.StaticDrawUsage) {
      o.matrixAutoUpdate = false;
    }
  });
  const treeV = new THREE.Vector3();
  const lodUpdate = () => {
    for (const o of lods) {
      const b = o.boundingSphere, d = Math.hypot(b.center.x - cam.position.x, b.center.z - cam.position.z) - b.radius;
      const far = o.userData.lod[0];
      o.visible = (S.leaf.value > 0 ? !o.userData.bare : !o.userData.leaf) &&
        d < o.userData.lod[1] * (o.userData.lod[1] > 100 ? (display.distance) : 1) &&
        (far === 0 || d >= far);
    }
  };

  return () => {
    if (R.shadowMap.needsUpdate) {
      for (const o of lods) {
        o.visible = o.userData.lod[0] === 0 && (S.leaf.value > 0 ? !o.userData.bare : !o.userData.leaf);
      }
      lodN = 0;
    } else if (lodN++ % 8 === 0) lodUpdate();

    {
      cam.getWorldDirection(treeV);
      forest.see.k = Math.min(1, display.distance);
      forest.update(
        cam.position.x,
        cam.position.z,
        Math.atan2(-treeV.x, -treeV.z),
        Math.asin(clamp(treeV.y, -1, 1)),
        Math.atan(Math.tan((cam.fov * Math.PI) / 360) * cam.aspect),
      );
    }
  };
}
