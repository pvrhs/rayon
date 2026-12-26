import * as THREE from 'three';

// осколки: один набор треугольников на всё, падают, прыгают, лежат и тают
export function makeFx(scene, world) {
  const N = 260, g = new THREE.BufferGeometry();
  g.setAttribute(
    'position',
    new THREE.Float32BufferAttribute([
      -0.5,
      -0.35,
      0,
      0.55,
      -0.3,
      0,
      0.05,
      0.6,
      0,
      0.55,
      -0.3,
      0,
      -0.5,
      -0.35,
      0,
      0.05,
      0.6,
      0,
    ], 3),
  );
  g.computeVertexNormals();
  const im = new THREE.InstancedMesh(
    g,
    new THREE.MeshStandardMaterial({
      roughness: 0.08,
      metalness: 0.2,
      envMapIntensity: 2,
      transparent: true,
      opacity: 0.8,
    }),
    N,
  );
  im.frustumCulled = false;
  im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  im.userData.live = true;
  scene.add(im);
  const P = Array.from(
      { length: N },
      () => ({
        t: 1e9,
        p: new THREE.Vector3(),
        v: new THREE.Vector3(),
        r: new THREE.Euler(),
        w: new THREE.Vector3(),
        s: 0,
      }),
    ),
    m = new THREE.Matrix4(),
    q = new THREE.Quaternion(),
    S = new THREE.Vector3(),
    c = new THREE.Color(),
    R = (a) => (Math.random() - 0.5) * 2 * a;
  let k = 0, live = 0;
  for (let i = 0; i < N; i++) {
    im.setMatrixAt(i, m.makeScale(0, 0, 0));
    im.setColorAt(i, c.set('#cfd8d8'));
  }
  return {
    burst(at, n, { color = '#c4d2d2', spread = [0.2, 0.2, 0.2], vel = [0, 0, 0], kick = 1.4, size = 0.035 } = {}) {
      c.set(color);
      live = 8;
      for (let i = 0; i < n; i++) {
        const o = P[k];
        im.setColorAt(k, c);
        k = (k + 1) % N;
        o.t = 0;
        o.p.set(at.x + R(spread[0]), at.y + R(spread[1]), at.z + R(spread[2]));
        o.v.set(vel[0] + R(kick), vel[1] + R(kick) + kick * 0.5, vel[2] + R(kick));
        o.r.set(R(3), R(3), R(3));
        o.w.set(R(14), R(14), R(14));
        o.s = size * (0.35 + Math.random() * 1.1);
        o.y = world.height(o.p.x, o.p.z, at.y) + 0.008;
      }
      im.instanceColor.needsUpdate = true;
    },
    update(dt) {
      if (live <= 0) return;
      live -= dt;
      P.forEach((o, i) => {
        if (o.t > 9) return;
        o.t += dt;
        if (o.p.y > o.y || o.v.y > 0) {
          o.v.y -= 9.8 * dt;
          o.p.addScaledVector(o.v, dt);
          o.r.x += o.w.x * dt;
          o.r.y += o.w.y * dt;
          if (o.p.y < o.y) {
            o.p.y = o.y;
            o.v.multiplyScalar(0.3);
            o.v.y = Math.abs(o.v.y) > 0.5 ? Math.abs(o.v.y) : 0;
            o.w.multiplyScalar(0.3);
            if (!o.v.y) o.r.set(-Math.PI / 2, 0, o.r.z);
          }
        }
        const s = o.s * Math.min(1, Math.max(0, (8 - o.t) * 2));
        im.setMatrixAt(i, m.compose(o.p, q.setFromEuler(o.r), S.set(s, s, s)));
      });
      im.instanceMatrix.needsUpdate = true;
    },
  };
}
