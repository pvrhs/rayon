import * as THREE from 'three';
import { canvas, merge, rng, tex } from '../core/utils.js';
// Moulded lenses, plate wells and the front grille share one surface per vehicle type.
// The fittings travel with the suspended body, rather than the wheel transforms.
export function carriageDetails() {
  const N = 1024, [c, g] = canvas(N), r = rng(3117);
  const fill = (x, y, w, h, paint) => {
    g.fillStyle = paint;
    g.fillRect(x, y, w, h);
  };
  const raised = (x, y, w, h, edge, col) => {
    fill(x, y, w, h, edge);
    fill(x + 1.5, y + 1.5, w - 3, h - 3, col);
  };
  fill(0, 0, N, N, '#282421');
  function ribs(x, y, w, h, center, rim) {
    const glow = g.createRadialGradient(x + .5 * w, y + .49 * h, 6, x + .5 * w, y + .49 * h, .58 * Math.max(w, h));
    glow.addColorStop(0, center);
    glow.addColorStop(1, rim);
    raised(x, y, w, h, '#2c1e19', glow);
    for (let i = 4; i < w - 3; i += 4) fill(x + i, y, 1, h, 'rgba(255,235,207,.24)');
    for (let i = 3; i < h - 2; i += 5) fill(x, y + i, w, 1.3, 'rgba(0,0,0,.26)');
    for (let i = 0; i < 5; i++) {
      const px = x + r() * w;
      fill(px, y, 1, h, 'rgba(255,245,232,.19)');
    }
  }
  raised(0, 0, 512, 232, '#090905', '#aaa7a0');
  raised(7, 7, 498, 218, '#4a4b4d', '#121111');
  ribs(14, 14, 146, 101, '#e1d8cc', '#6e6e74');
  ribs(14, 116, 146, 102, '#ae2423', '#42090b');
  ribs(161, 14, 184, 204, '#ed271b', '#57080a');
  ribs(346, 14, 152, 102, '#ffb235', '#993510');
  ribs(346, 117, 152, 101, '#c91b14', '#4e0808');
  for (const x of [19, 487]) raised(x, 108, 8, 8, '#251c18', '#94826e');
  raised(512, 0, 512, 232, '#151616', '#1e2021');
  for (const x of [628, 825]) {
    const q = g.createRadialGradient(x, 114, 12, x, 116, 103);
    q.addColorStop(0, '#a4a39e');
    q.addColorStop(.28, '#d7cdb5');
    q.addColorStop(.57, '#797871');
    q.addColorStop(.80, '#f1e9d8');
    q.addColorStop(.88, '#454039');
    q.addColorStop(.92, '#afad9e');
    q.addColorStop(1, '#2d3132');
    fill(x - 98, 13, 195, 205, q);
  }
  ribs(931, 12, 79, 207, '#ffb537', '#7e3514');
  for (let i = 526; i < 924; i += 6) fill(i, 12, 2, 205, 'rgba(255,254,232,.35)');
  for (let i = 21; i < 215; i += 4) fill(524, i, 400, 1, 'rgba(20,25,31,.38)');
  for (let i = 0; i < 12; i++) {
    const x = (i % 2) * 512, y = 240 + (i >> 1) * 112;
    raised(x, y, 512, 110, '#090908', '#242322');
    raised(x + 7, y + 6, 498, 98, '#3e4140', '#ddd9cc');
    g.fillStyle = '#242627';
    g.font = 'bold 88px Arial';
    g.textAlign = 'center';
    g.fillText(
      String(1326 + (i * 1871 + 4805) % 8317) + '  ' +
        ['AT', 'HC', 'PK', 'ET', 'CX', 'MI', 'OA', 'TH', 'KE', 'HP', 'BE', 'BX'][i] + '-7',
      x + 275,
      y + 89,
      400,
    );
    fill(x + 26, y + 32, 36, 13, '#962f30');
    fill(x + 26, y + 45, 36, 7, '#29412a');
    g.font = 'bold 19px Arial';
    g.fillStyle = '#353336';
    g.fillText('BY', x + 44, y + 78);
    for (const a of [23, 485]) raised(x + a, y + 54, 6, 6, '#888780', '#343130');
  }
  for (let j = 0; j < 85000; j++) {
    const x = r() * N, y = r() * 916;
    fill(x, y, r() * 2.2, r() * 3.2, 'rgba(51,39,26,' + r() * .36 + ')');
  }
  const lens = new THREE.MeshStandardMaterial({
    map: tex(c, { repeat: false, aniso: 4 }),
    roughness: .37,
    metalness: .14,
  });
  const fittings = new Map();
  return (o) => {
    if (o.S.tractor || o.S.face === 'uaz' || o.S.med) return null;
    const k = o.type + ':' + (o.id % 12);
    if (fittings.has(k)) return fittings.get(k);
    const { W, face, belt, r: left, f: right } = o.S, old = face === 'lada', modern = face === 'modern';
    const list = [];
    function panel(x, y, z, w, h, tx, ty, tw, th, sign, flip, bend) {
      const q = new THREE.PlaneGeometry(w, h, 12, 6);
      const p = q.attributes.position, t = q.attributes.uv;
      for (let i = 0; i < p.count; i++) {
        const a = t.getX(i), b = t.getY(i);
        t.setXY(i, (tx + 1 + (flip ? 1 - a : a) * (tw - 2)) / N, 1 - (ty + 1 + (1 - b) * (th - 2)) / N);
        p.setZ(i, bend * (1. - (a * 2 - 1) ** 2) * (1. - (b * 2 - 1) ** 2));
      }
      q.computeVertexNormals();
      list.push(q.rotateY(sign * Math.PI / 2).translate(x, y, z));
    }
    const ph = old ? .66 : modern ? .78 : .7;
    for (const sign of [-1, 1]) {
      const tx = o.id % 2 * 512, ty = 240 + ((o.id % 12) >> 1) * 112;
      panel(
        sign > 0 ? right + (old ? .188 : .144) : left - (old ? .074 : .046),
        sign > 0 ? .46 : ph,
        0,
        .508,
        .113,
        tx,
        ty,
        512,
        110,
        sign,
        false,
        .001,
      );
      panel(
        left - .042,
        old ? .7 : modern ? belt - .12 : .71,
        sign * (old ? .56 : W - (modern ? .2 : .29)),
        old ? .367 : modern ? .264 : .46,
        old ? .193 : modern ? .202 : .134,
        0,
        0,
        512,
        232,
        -1,
        sign < 0,
        .008,
      );
      panel(
        right + (old ? .060 : modern ? .019 : .047),
        old ? .69 : modern ? o.S.top.at(-1)[1] + .016 : .638,
        sign * (old ? .552 : modern ? W - .33 : .5),
        old ? .422 : modern ? .33 : .36,
        old ? .192 : modern ? .128 : .135,
        512,
        0,
        512,
        232,
        1,
        sign > 0,
        .009,
      );
    }
    const geo = merge(list);
    const m = new THREE.Mesh(geo, lens);
    fittings.set(k, m);
    return m;
  };
}
