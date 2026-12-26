// Мелочи двора: лавки, баки, фонари, заборчики.
import { buildReal, REAL } from './yard.js';
import * as THREE from 'three';
import { buildProps } from './props.js';

export async function placeSmall(
  { D, G, M, backs, benches, breath, drive, lowFences, porches, r, scene, shops, touch, world },
) {
  const lamps = [];
  drive.forEach((d, i) => {
    if (i % 19 === 6) {
      const k = 4.0 / d.f[0];
      const p = [d.x - (d.f[1] - d.x) * k, d.z - (d.f[2] - d.z) * k];
      if (G.roadAt(...p) < 0.2) lamps.push(p);
    }
  });
  for (const [x, z] of [[-52, -44], [-40, -18], [-28, 16], [-14, -30], [-70, -22], [20, 60]]) {
    if (G.roadAt(x, z) < 0.2) lamps.push([x, z]);
  }
  const play = [], kinds = ['swing', 'sand', 'slide', 'shroom', 'arcs', 'carpet'];
  D.play.filter((p) => Math.hypot(...p.p[0]) < 190).forEach((p, i) => {
    const c = p.p.slice(0, 4).reduce((s, q, _, a) => [s[0] + q[0] / a.length, s[1] + q[1] / a.length], [0, 0]);
    [[-4, -3], [3.6, 3], [3.4, -3.4], [-3.4, 3.6]].forEach((o, k) =>
      play.push({ k: kinds[(i * 2 + k) % 6], x: c[0] + o[0], z: c[1] + o[1], a: r() * 6 })
    );
  });
  for (const [x, z] of [[52, -34], [62, -46], [74, -58], [98, -50], [116, -34], [104, 6], [84, 2], [68, -12]]) {
    play.push({ k: kinds[Math.floor(r() * 5)], x, z, a: r() * 6 });
  }
  for (const b of D.benches) if (Math.hypot(...b) < 200) benches.push({ x: b[0], z: b[1], a: r() * 6 });
  const bins = D.bins.map((b) => [b[0], b[1], 0.4]);
  await breath(52);
  const real = buildReal({ scene, M, world, G, touch });
  porches.filter((p) => !p.col && new THREE.Vector3().setFromMatrixPosition(p.m).length() < 75).forEach((p) => {
    const v = new THREE.Vector3(-1.75, 0, 7.4).applyMatrix4(p.m),
      q = new THREE.Vector3(-0.78, 0, 2.72).applyMatrix4(p.m),
      f = Math.atan2(p.m.elements[8], p.m.elements[10]);
    bins.push([v.x, v.z, f + r.range(-0.2, 0.2), '#1b1e20']);
    real.pot(q.x, q.z, f);
  });
  for (const { w, p, q } of backs) real.back(w, p, q);
  for (const [x, z, y] of real.porchAt) {
    for (const q of shops.portals) if (Math.hypot(q.a[0] - x, q.a[2] - z) < 4) q.a = [x, y, z];
  }
  await breath(57);
  real.done();
  lamps.push(...REAL.lampsAt);
  await breath(58);
  const propInfo = { lowFences, lamps, benches, bins, play, loose: true };
  buildProps(scene, D, M, world, G, propInfo);
  return { bins, propInfo };
}
