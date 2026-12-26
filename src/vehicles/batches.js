import * as THREE from 'three';
import { relief } from '../world/terrain.js';
import { carPaint } from './car-models.js';

// Машина рядом рисуется отдельно. Для остальных отправляем на GPU только видимые экземпляры.
// Индексы в игре и в сети постоянны, индекс в буфере кадра может меняться.
export function makeBatches({ scene, world, cars, geometry, glass, details, lights }) {
  const view = new THREE.Frustum(), vp = new THREE.Matrix4(), sphere = new THREE.Sphere();
  const up = new THREE.Vector3(0, 1, 0), tmp = new THREE.Vector3();
  const turn = new THREE.Quaternion(), tilt = new THREE.Quaternion();
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  const groups = [];

  function place(car) {
    const [gx, gz] = world.grad(car.pos.x, car.pos.z, 1.2);
    turn.setFromAxisAngle(up, car.a - Math.PI / 2);
    tilt.setFromUnitVectors(up, tmp.set(-gx, 1, -gz).normalize());
    car.parked.compose(car.pos, turn.premultiply(tilt), tmp.set(1, 1, 1));
    car.dirty = true;
  }

  for (const type of new Set(cars.map((c) => c.type))) {
    const list = cars.filter((c) => c.type === type), g = geometry(type);
    const paint = carPaint(
      '#fff',
      type === 'uaz' || type === 'med' ? { dirt: .1, snow: .35, wb: 1 } : { dirt: .75, snow: .75 },
    );
    const mats = [paint, glass, details, lights];
    const meshes = [g.paint, g.glass, g.whole, g.lights].map((geo, i) => {
      const mesh = new THREE.InstancedMesh(geo, mats[i], list.length);
      mesh.castShadow = i === 0;
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      scene.add(mesh);
      return mesh;
    });
    for (const car of list) {
      car.parked = new THREE.Matrix4();
      car.paintColor = new THREE.Color(car.color);
      place(car);
    }
    const spec = list[0].S;
    const radius = Math.hypot(Math.max(-spec.r, spec.f), spec.W, 2) + 1;
    groups.push({ list, meshes, radius, slots: [] });
  }

  function draw(cam, shadows) {
    view.setFromProjectionMatrix(vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    for (const { list, meshes, radius, slots } of groups) {
      sphere.radius = radius;
      let count = 0, changed = false;
      for (const car of list) {
        if (car.live) continue;
        const { x, y, z } = car.pos;
        if (car.flow && Math.hypot(x - cam.position.x, z - cam.position.z) > 330) continue;
        sphere.center.set(x, y + 1 + relief.at(x, z) - relief.e0, z);
        // В кадре обновления теней оставляем все кузова, в том числе за спиной.
        if (!shadows && !view.intersectsSphere(sphere)) continue;
        if (car.dirty || slots[count] !== car) {
          changed = true;
          slots[count] = car;
          car.dirty = false;
          meshes[0].setColorAt(count, car.paintColor);
          for (let i = 0; i < meshes.length; i++) {
            meshes[i].setMatrixAt(count, car.wreck && i === 1 ? zero : car.parked);
          }
        }
        count++;
      }
      for (const mesh of meshes) {
        mesh.count = count;
        mesh.visible = count > 0;
        if (changed) mesh.instanceMatrix.needsUpdate = true;
      }
      if (changed) meshes[0].instanceColor.needsUpdate = true;
    }
  }

  return {
    place,
    draw,
    environment(map) {
      for (const { meshes } of groups) meshes[0].material.envMap = map;
    },
    // Во время съёмки отражений камера находится внутри припаркованной машины.
    hide() {
      const hidden = [];
      for (const { meshes } of groups) for (const mesh of meshes) if (mesh.visible) hidden.push(mesh);
      for (const car of cars) if (car.live?.root.visible) hidden.push(car.live.root);
      for (const mesh of hidden) mesh.visible = false;
      return () => {
        for (const mesh of hidden) mesh.visible = true;
      };
    },
  };
}
