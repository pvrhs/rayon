import * as THREE from 'three';
import { box, canvas, loft, merge, paint, tex } from '../core/utils.js';
import { SEAT, seat } from '../characters/grip.js';

// Модели предметов в руках, в полёте и в инвентаре используют общую геометрию и материалы.
const bottleGeo = () =>
  new THREE.LatheGeometry(
    [[0, 0], [0.031, 0], [0.034, 0.01], [0.034, 0.13], [0.03, 0.155], [0.014, 0.19], [0.0125, 0.235], [0.015, 0.237], [
      0.015,
      0.25,
    ], [0, 0.25]].map((p) => new THREE.Vector2(...p)),
    14,
  );
export const GLASS_COLORS = ['#3f6b3a', '#6b3d18', '#5d7f86', '#6b3d18'];

export function makeHeldItems(bag) {
  const geo = bottleGeo(),
    glass = GLASS_COLORS.map((c) =>
      new THREE.MeshStandardMaterial({
        color: c,
        roughness: 0.08,
        metalness: 0.1,
        envMapIntensity: 1.8,
        transparent: true,
        opacity: 0.86,
      })
    );
  const label = new THREE.MeshStandardMaterial({ color: '#c9bd98', roughness: 0.8 }),
    bottle = (k) => {
      const m = new THREE.Mesh(geo, glass[k]),
        l = new THREE.Mesh(
          new THREE.CylinderGeometry(0.0347, 0.0347, 0.055, 14, 1, true).translate(0, 0.075, 0),
          label,
        );
      m.add(l);
      return m;
    };
  const flameT = (() => {
    const [c, g] = canvas(64, 128);
    for (
      const [w, h, k] of [[25, 108, 'rgba(255,120,20,.75)'], [17, 82, 'rgba(255,190,60,.95)'], [
        9,
        48,
        'rgba(255,250,215,1)',
      ]]
    ) {
      g.fillStyle = k;
      g.filter = 'blur(3px)';
      g.beginPath();
      g.moveTo(32, 124 - h);
      g.bezierCurveTo(32 + w, 124 - h * 0.45, 32 + w, 122, 32, 124);
      g.bezierCurveTo(32 - w, 122, 32 - w, 124 - h * 0.45, 32, 124 - h);
      g.fill();
    }
    return tex(c, { repeat: false });
  })();
  // бутылка с фитилём и бита
  const ragG = merge([
      paint(new THREE.CylinderGeometry(0.012, 0.014, 0.05, 8).translate(0, 0.262, 0), '#d5cbb4'),
      paint(loft([[0.28, 0.016, 0.012], [0.31, 0.022, 0.01], [0.345, 0.012, 0.006]], 8, 0.3, 3), '#c9bd9f'),
    ]),
    ragM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }),
    molotov = () => {
      const m = bottle(0), g = new THREE.Mesh(ragG, ragM), f = flame();
      f.position.y = 0.33;
      f.scale.set(0.09, 0.2, 1);
      m.add(g, f);
      m.userData.f = f;
      return m;
    };
  // нож: клинок со спуском и долом, деревянная ручка на заклёпках
  const knifeG = (() => {
    const q = new THREE.Shape();
    q.moveTo(-0.0125, 0);
    q.lineTo(-0.0125, 0.11);
    q.quadraticCurveTo(-0.0115, 0.146, 0.0085, 0.172);
    q.quadraticCurveTo(0.0085, 0.15, 0.0125, 0.128);
    q.lineTo(0.0125, 0);
    q.closePath();
    const b = new THREE.ExtrudeGeometry(q, {
      depth: 0.0008,
      bevelEnabled: true,
      bevelThickness: 0.0013,
      bevelSize: 0.0034,
      bevelOffset: -0.0034,
      bevelSegments: 2,
      curveSegments: 14,
    }).translate(0, 0.008, -0.0004);
    const w = new THREE.CapsuleGeometry(0.0125, 0.088, 5, 14).scale(1.05, 1, 0.72).translate(0, -0.058, 0),
      L = [
        paint(b, '#cfd3d6'),
        paint(w, '#4a2d1b'),
        box(0.03, 0.007, 0.016, 0, 0.004, 0, '#a08a4e'),
        box(0.0035, 0.092, 0.001, 0.0035, 0.066, 0.0019, '#8d9296'),
        box(0.0035, 0.092, 0.001, 0.0035, 0.066, -0.0019, '#8d9296'),
      ];
    for (const y of [-0.028, -0.058, -0.088]) {
      L.push(
        paint(
          new THREE.CylinderGeometry(0.0026, 0.0026, 0.0196, 10).rotateX(Math.PI / 2).translate(0, y, 0),
          '#b8a25c',
        ),
      );
    }
    return merge(L);
  })();
  const batG = merge([
    paint(
      new THREE.LatheGeometry(
        [
          [0, 0],
          [0.021, 0.004],
          [0.022, 0.02],
          [0.0135, 0.035],
          [0.0145, 0.2],
          [0.02, 0.36],
          [0.031, 0.56],
          [0.034, 0.74],
          [0.03, 0.8],
          [0.012, 0.822],
          [0, 0.824],
        ].map((p) => new THREE.Vector2(...p)),
        16,
      ),
      '#b08a56',
    ),
    paint(new THREE.CylinderGeometry(0.0165, 0.0155, 0.2, 12).translate(0, 0.13, 0), '#23201e'),
    paint(new THREE.CylinderGeometry(0.0345, 0.0338, 0.012, 16).translate(0, 0.66, 0), '#7d2a22'),
  ]);
  const nailG = merge(
      Array.from(
        { length: 13 },
        (_, i) =>
          new THREE.CylinderGeometry(0.0034, 0.0014, 0.062, 7).translate(0, 0.052, 0).rotateZ(
            Math.PI / 2 + Math.sin(i * 5) * 0.12,
          ).rotateY(i * 2.4).translate(0, 0.6 + i * 0.0145, 0),
      ),
    ),
    bigG = merge(
      [[0, 0], [0.023, 0], [-0.023, 0], [0.0115, 0.02], [-0.0115, 0.02], [0.0115, -0.02], [-0.0115, -0.02]].map((
        [x, z],
      ) => paint(new THREE.CylinderGeometry(0.011, 0.011, 0.07, 8).translate(x, 0, z), '#a5261f')).concat(
        paint(new THREE.CylinderGeometry(0.0355, 0.0355, 0.022, 14), '#23262a'),
        box(0.003, 0.03, 0.003, 0, 0.048, 0, '#8d8a80'),
      ),
    );
  const spitG = merge([
      paint(new THREE.SphereGeometry(0.02, 8, 6).scale(1, 0.8, 1.6), '#cfd6c4'),
      paint(new THREE.SphereGeometry(0.012, 7, 5).translate(0.012, 0.006, -0.036), '#dfe4d6'),
      paint(new THREE.SphereGeometry(0.009, 6, 5).translate(-0.012, -0.005, -0.055), '#dfe4d6'),
    ]),
    spitM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.1, transparent: true, opacity: 0.85 }),
    petG = merge([
      paint(new THREE.CylinderGeometry(0.011, 0.011, 0.07, 10), '#a5261f'),
      paint(new THREE.CylinderGeometry(0.0115, 0.0115, 0.016, 10).translate(0, 0.012, 0), '#d8c23a'),
      box(0.003, 0.03, 0.003, 0, 0.048, 0, '#8d8a80'),
    ]),
    propM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 });
  const flame = () => {
    const s = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: flameT,
        transparent: true,
        depthWrite: false,
        fog: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    s.scale.set(0.022, 0.05, 1);
    s.center.set(0.5, 0.05);
    return s;
  };
  const stickG = merge([
      box(0.0024, 0.044, 0.0024, 0, 0.022, 0, '#c9a870'),
      paint(new THREE.SphereGeometry(0.0028, 8, 6).scale(1, 1.4, 1).translate(0, 0.045, 0), '#3b1512'),
    ]),
    stickM = new THREE.MeshBasicMaterial({ vertexColors: true }),
    burntM = new THREE.MeshBasicMaterial({ color: '#0c0a09' });

  const held = bottle(0), match = new THREE.Mesh(stickG, stickM), mf = flame();
  const pet = new THREE.Mesh(petG, propM), pf = flame();
  pet.add(pf);
  pf.position.y = 0.062;
  pet.frustumCulled = false;
  const mol = molotov(),
    bat = new THREE.Mesh(batG, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }));
  bat.frustumCulled = false;
  const nails = new THREE.Mesh(
    nailG,
    new THREE.MeshStandardMaterial({ color: '#aab0b4', roughness: 0.32, metalness: 0.85 }),
  );
  nails.frustumCulled = false;
  bat.add(nails);
  const knife = new THREE.Mesh(
    knifeG,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.55, envMapIntensity: 1.5 }),
  );
  knife.frustumCulled = false;
  knife.visible = false;
  mol.traverse((o) => {
    o.frustumCulled = false;
  });
  held.visible =
    match.visible =
    pet.visible =
    mol.visible =
    bat.visible =
      false;
  match.scale.setScalar(1.6);
  match.add(mf);
  mf.position.y = 0.045;
  held.traverse((o) => {
    o.frustumCulled = false;
  });
  match.frustumCulled = false;

  const objects = [null, held, match, pet, mol, bat, knife];

  function projectile(kind, k) {
    return kind === 'bottle'
      ? bottle(k)
      : kind === 'molotov'
      ? molotov()
      : kind === 'spit'
      ? new THREE.Mesh(spitG, spitM)
      : kind === 'petard'
      ? new THREE.Mesh(k === 1 ? bigG : petG, propM)
      : new THREE.Mesh(stickG, stickM);
  }

  // Копия для снимка. Оригинал остаётся в руке и не участвует в поворотах камеры инвентаря.
  function preview(m) {
    const M = (g, a) => new THREE.Mesh(g, a);
    if (m === 1) return bottle(0);
    if (m === 2) return M(stickG, stickM);
    if (m === 3) return M(bag.bomb ? bigG : petG, propM);
    if (m === 4) {
      const q = molotov();
      q.userData.f.visible = false;
      return q;
    }
    if (m === 5) {
      const q = M(batG, bat.material);
      if (bag.nbat) q.add(M(nailG, nails.material));
      return q;
    }
    if (m === 6) return M(knifeG, knife.material);
  }

  function update(parent, { t, mode, on, hitAt, n, sw, lit, cool, glassIndex }) {
    held.material = glass[glassIndex];
    held.visible = on && mode === 1 && hitAt <= 0 && n > 0;
    pet.visible = on && mode === 3 && !(sw > 0 && hitAt <= 0);
    match.visible = on && mode === 2 && (lit > 0 || cool > -0.2) && !(sw > 0 && hitAt <= 0);
    mf.visible = lit > 0;
    pf.visible = lit > 0;
    if (lit > 0) pf.scale.set(0.02 * (0.8 + Math.sin(t * 43) * 0.3), 0.032 * (0.8 + Math.sin(t * 57) * 0.3), 1);
    if (mf.visible) mf.scale.set(0.022 * (0.9 + Math.sin(t * 31) * 0.12), 0.05 * (0.9 + Math.sin(t * 23) * 0.16), 1);
    mol.visible = on && mode === 4 && !(sw > 0 && hitAt <= 0);
    mol.userData.f.visible = lit > 0;
    if (lit > 0) {
      mol.userData.f.scale.set(0.075 * (0.85 + Math.sin(t * 29) * 0.15), 0.17 * (0.85 + Math.sin(t * 21) * 0.2), 1);
    }
    bat.visible = on && mode === 5;
    nails.visible = bag.nbat > 0;
    pet.geometry = bag.bomb ? bigG : petG;
    knife.visible = on && mode === 6;
    for (let i = 1; i < objects.length; i++) {
      const o = objects[i];
      if (o.parent !== parent) parent.add(o);
    }
    const o = objects[mode], q = SEAT[mode];
    if (o && q) seat(o, ...q);
  }

  return { bottle, projectile, preview, update, flame, burntM, burntStick: () => new THREE.Mesh(stickG, burntM) };
}
