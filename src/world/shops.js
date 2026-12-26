import * as THREE from 'three';
import { S } from '../core/seasons.js';
import { box, canvas, merge, paint, rng, rod, tex } from '../core/utils.js';
import { inside } from './collision.js';
import { frame, goods } from './landmarks.js';

// Магазины района: где дверь, что внутри. Фасады приметных домов рисует world/landmarks.js, остальным ставим простую витрину.
const FRONT = [[-25.5, 210.8], [-88.8, 171.5]];
const SHOPS = [ // дом, стена (номер или две точки), метры слева, подпись, товар, зал, [ширина витрины, цвет] если витрины ещё нет
  [118, 17, 7.4, 'соседи', 'food', [15, 12]],
  [118, FRONT, 36.8, 'евроопт', 'food', [13, 10]],
  [118, FRONT, 21.4, 'мила', 'cosmetics', [9, 8]],
  [118, FRONT, 10.6, 'секонд хенд', 'clothes', [10, 9]],
  [118, FRONT, 46.6, 'кофе чай специи', 'coffee', [6, 6]],
  [118, 25, 1.7, 'фламинго', 'hair', [7, 6]],
  [118, 27, 3.4, 'S5 зоотовары', 'pets', [7, 7]],
  [118, 16, 7.4, 'цветы', 'flowers', [6, 6]],
  [118, 13, 20, 'спортзал', 'gym', [13, 10]],
  [131, [[-170.2, 91.4], [-189.1, 77]], 9.6, 'почта', 'post', [9, 7]],
  [131, [[-170.2, 91.4], [-189.1, 77]], 17.4, 'ветеринария', 'pets', [7, 6]],
  [119, 3, 8.4, 'мебель', 'mebel', [13, 10]],
  [105, [[18.8, 216.7], [22.6, 229.8]], 6.9, 'банк', 'bank', [10, 8], [9.6, '#1f7f41', 'БАНК']],
  [106, 5, 69, 'пункт выдачи', 'boxes', [7, 6], [6, '#2c4a8c', 'ПУНКТ ВЫДАЧИ']],
];
const signTex = (text, bg) => {
  const [c, g] = canvas(1024, 144);
  g.fillStyle = bg;
  g.fillRect(0, 0, 1024, 144);
  g.fillStyle = 'rgba(255,255,255,.07)';
  g.fillRect(0, 0, 1024, 40);
  g.fillStyle = '#f0ece0';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  let s = 104;
  do {
    g.font = `800 ${s}px "Helvetica Neue", Arial, sans-serif`;
    s -= 4;
  } while (g.measureText(text).width > 960);
  g.fillText(text, 512, 78);
  return tex(c, { repeat: false });
};
const lit = (g) => {
  const n = g.attributes.normal, c = g.attributes.color;
  for (let i = 0; i < c.count; i++) {
    const k = 0.66 + n.getY(i) * 0.2 + Math.abs(n.getX(i)) * 0.14;
    c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k * 0.94);
  }
  return g;
};

export function buildShops(scene, D, M, world, G) {
  const out = { portals: [], rooms: [], bottles: [], clerks: [] },
    solid = [],
    glassM = new THREE.MeshStandardMaterial({
      color: '#0d1012',
      roughness: 0.04,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    }),
    T = {},
    goodsM = (
      k,
      s,
    ) => (T[k + s] ||= new THREE.MeshBasicMaterial({ map: tex(goods(k, s), { repeat: false }), color: '#8d8a80' })),
    inM = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
  SHOPS.forEach(([id, edge, s, name, kind, hall, face], no) => {
    const b = D.buildings.find((q) => q.id === id);
    if (!b) return;
    const P = b.p,
      Q = Array.isArray(edge) ? frame(edge[0], edge[1], P) : frame(P[edge], P[(edge + 1) % P.length], P),
      { nx, nz } = Q,
      O = Q.at(s),
      x = O[0],
      z = O[1],
      F = Q.m.clone().setPosition(x, 0, z);
    const at = (a, c) => Q.at(s + a, c),
      add = (g) => solid.push(g.applyMatrix4(F)),
      mesh = (g, m) => {
        const e = new THREE.Mesh(g.applyMatrix4(F), m);
        scene.add(e);
        return e;
      };
    let door = 0;
    if (face) {
      const [w, bg, title] = face;
      const dx = w / 2 - 0.95, ww = w - 2.2, wx = -w / 2 + 0.2 + ww / 2, fr = '#2b2e30';
      door = dx;
      add(box(w, 3.05, 0.14, 0, 1.52, 0.06, '#6d6a63'));
      add(box(w + 0.1, 0.42, 0.2, 0, 0.21, 0.1, '#4a4844'));
      add(box(w + 0.5, 0.1, 1.15, 0, 3.95, 0.6, '#3a3d3f'));
      add(box(1.9, 0.14, 1.3, dx, 0.07, 0.75, '#8f8d86'));
      add(box(ww + 0.14, 2.0, 0.06, wx, 1.6, 0.14, fr));
      mesh(new THREE.PlaneGeometry(ww, 1.86).translate(wx, 1.6, 0.18), goodsM(kind, no % 3));
      for (let k = 0; k <= Math.round(ww / 1.6); k++) {
        add(box(0.06, 1.95, 0.07, wx - ww / 2 + (ww * k) / Math.round(ww / 1.6), 1.6, 0.22, fr));
      }
      mesh(new THREE.PlaneGeometry(ww, 1.86).translate(wx, 1.6, 0.235), glassM).renderOrder = 2;
      add(box(1.15, 2.3, 0.08, dx, 1.29, 0.16, fr));
      mesh(
        new THREE.PlaneGeometry(0.9, 1.9).translate(dx, 1.38, 0.205),
        new THREE.MeshBasicMaterial({ color: '#6b6248' }),
      );
      mesh(new THREE.PlaneGeometry(0.9, 1.9).translate(dx, 1.38, 0.212), glassM).renderOrder = 2;
      add(rod([dx - 0.36, 1.0, 0.26], [dx - 0.36, 1.6, 0.26], 0.014, '#b5b8ba'));
      add(box(0.3, 0.42, 0.012, dx + 0.2, 1.62, 0.222, '#d9d5c6'));
      add(box(Math.min(w * 0.94, 8.4) + 0.12, 0.86, 0.16, 0, 3.42, 0.2, '#1c1e1f'));
      mesh(
        new THREE.PlaneGeometry(Math.min(w * 0.94, 8.4), Math.min(0.78, (Math.min(w * 0.94, 8.4) / 1024) * 144))
          .translate(0, 3.42, 0.29),
        new THREE.MeshBasicMaterial({ map: signTex(title, bg), color: '#b8b6ae' }),
      );
      if (kind === 'bank') { // зелёные пилоны по краям и козырёк
        for (const e of [-1, 1]) add(box(0.5, 4.0, 2.4, e * (w / 2 + 0.2), 2, -0.8, '#1f7f41'));
        add(box(w + 1, 0.34, 3, 0, 4.08, -0.1, '#1f7f41'));
      }
      add(box(0.42, 0.6, 0.42, -w / 2 - 0.4, 0.3, 0.6, '#77746c'));
      world.circle(...at(-w / 2 - 0.4, 0.6), 0.28);
      G.thaw(...at(dx, 1.4), 1.6, 0.4);
    }
    // зал висит над крышей и виден только изнутри
    const [W, L] = hall,
      Y = 58 + no * 5,
      H = 3.1,
      g = new THREE.Group(),
      I = [],
      y = (v) => v,
      put = (...a) => I.push(box(...a)),
      seg = (a, c, e, f) => world.seg(at(a, c), at(e, f), Y - 1, Y + 3, true),
      block = (cx, cz, hx, hz) => {
        seg(cx - hx, cz - hz, cx + hx, cz - hz);
        seg(cx + hx, cz - hz, cx + hx, cz + hz);
        seg(cx + hx, cz + hz, cx - hx, cz + hz);
        seg(cx - hx, cz + hz, cx - hx, cz - hz);
      };
    g.applyMatrix4(F);
    g.position.y = Y;
    g.visible = false;
    scene.add(g);
    const tx = (geo, m) => g.add(new THREE.Mesh(geo, m)),
      shelfM = [0, 1, 2].map((k) => {
        const m = goodsM(kind, k).clone();
        m.color.set('#d2cec2');
        m.fog = false;
        return m;
      });
    put(W, 0.1, L, 0, -0.05, -L / 2, '#8a877d');
    for (let a = -W / 2; a < W / 2; a += 0.6) put(0.012, 0.004, L, a, 0.002, -L / 2, '#6d6a62');
    for (let c = 0; c < L; c += 0.6) put(W, 0.004, 0.012, 0, 0.002, -c, '#6d6a62');
    put(W, 0.1, L, 0, H, -L / 2, '#a5a398');
    put(0.1, H, L, -W / 2, H / 2, -L / 2, '#a9a594');
    put(0.1, H, L, W / 2, H / 2, -L / 2, '#a9a594');
    put(W, H, 0.1, 0, H / 2, -L, '#a9a594');
    put(W, H, 0.1, 0, H / 2, 0, '#a9a594');
    for (const X of [-W / 4, W / 4]) for (let c = 1.6; c < L; c += 2.6) put(0.2, 0.05, 1.7, X, H - 0.08, -c, '#ffffff');
    put(1.3, 2.3, 0.06, 0, 1.15, -0.07, '#2b2e30');
    put(1.0, 2.0, 0.07, 0, 1.15, -0.075, '#b9c3c8');
    put(0.5, 0.2, 0.05, 0, 2.5, -0.08, '#2f7a48');
    seg(-W / 2, 0, W / 2, 0);
    seg(W / 2, 0, W / 2, -L);
    seg(W / 2, -L, -W / 2, -L);
    seg(-W / 2, -L, -W / 2, 0);
    const rack = (cx, cz, len, two = true) => {
      put(len, 2.0, two ? 0.5 : 0.3, cx, 1.0, cz, '#3a3833');
      for (const s of two ? [1, -1] : [1]) {
        for (let k = 0, n = Math.max(1, Math.round(len / 3)); k < n; k++) {
          const e = new THREE.PlaneGeometry(len / n - 0.04, 1.86);
          if (s < 0) e.rotateY(Math.PI);
          tx(
            e.translate(cx - len / 2 + ((k + 0.5) * len) / n, 1.02, cz + s * (two ? 0.27 : 0.17)),
            shelfM[(k + (s > 0 ? 0 : 1)) % 3],
          );
        }
      }
      block(cx, cz, len / 2, two ? 0.27 : 0.17);
    };
    const side = (X, s, c0, len) => {
      put(0.3, 2.0, len, X, 1.0, -c0 - len / 2, '#3a3833');
      for (let k = 0, n = Math.max(1, Math.round(len / 3)); k < n; k++) {
        tx(
          new THREE.PlaneGeometry(len / n - 0.04, 1.86).rotateY((s * Math.PI) / 2).translate(
            X + s * 0.17,
            1.02,
            -c0 - ((k + 0.5) * len) / n,
          ),
          shelfM[k % 3],
        );
      }
      block(X, -c0 - len / 2, 0.17, len / 2);
    };
    const sofa = (cx, cz, c) => {
      put(1.9, 0.42, 0.85, cx, 0.25, cz, c);
      put(1.9, 0.5, 0.22, cx, 0.62, cz - 0.34, c);
      for (const e of [-0.9, 0.9]) put(0.2, 0.62, 0.85, cx + e, 0.31, cz, c);
      block(cx, cz, 0.97, 0.45);
    };
    if (kind === 'hair') {
      for (let k = 0; k < 3; k++) {
        const X = -W / 2 + 1.4 + k * 1.9;
        put(1.1, 1.3, 0.05, X, 1.6, -L + 0.12, '#dfe8ea');
        put(1.2, 0.08, 0.4, X, 0.85, -L + 0.3, '#5a4a3c');
        put(0.55, 0.12, 0.5, X, 0.55, -L + 1.3, '#1d1d1f');
        put(0.55, 0.62, 0.1, X, 0.9, -L + 1.55, '#1d1d1f');
        put(0.1, 0.5, 0.1, X, 0.25, -L + 1.3, '#a5a8aa');
        put(0.5, 0.04, 0.5, X, 0.03, -L + 1.3, '#a5a8aa');
        block(X, -L + 1.35, 0.32, 0.36);
      }
    } else if (kind === 'gym') {
      for (let k = 0; k < 4; k++) {
        const X = -W / 2 + 1.5 + k * 1.7;
        put(0.8, 0.18, 1.8, X, 0.12, -L + 1.6, '#1b1c1e');
        put(0.06, 1.2, 0.06, X - 0.36, 0.7, -L + 0.9, '#8d9092');
        put(0.06, 1.2, 0.06, X + 0.36, 0.7, -L + 0.9, '#8d9092');
        put(0.8, 0.3, 0.08, X, 1.35, -L + 0.88, '#26303a');
        block(X, -L + 1.5, 0.42, 0.95);
      }
      for (let k = 0; k < 3; k++) {
        const X = -W / 2 + 2 + k * 2.6, c = -3.6;
        put(0.35, 0.1, 1.3, X, 0.5, c, '#7a2a22');
        put(0.1, 0.5, 0.9, X, 0.25, c, '#33363a');
        for (const e of [-0.55, 0.55]) put(0.06, 1.2, 0.06, X + e, 0.6, c - 0.6, '#8d9092');
        put(1.9, 0.04, 0.04, X, 1.15, c - 0.6, '#c5c8ca');
        for (const e of [-0.85, 0.85]) put(0.1, 0.46, 0.46, X + e, 1.15, c - 0.6, '#1a1a1b');
        block(X, c, 0.6, 0.75);
      }
      put(W - 0.4, 1.9, 0.04, 0, 1.4, -L + 0.08, '#aebcc2');
    } else if (kind === 'bank') {
      put(W - 0.3, 0.9, 0.06, 0, 2.55, -L + 0.12, '#1f7f41');
      for (let k = 0; k < 3; k++) { // окошки кассиров
        const X = -W / 2 + 1.7 + k * 2.7;
        put(2.3, 1.05, 0.7, X, 0.52, -L + 1.5, '#d5d3c8');
        put(2.34, 0.05, 0.76, X, 1.07, -L + 1.5, '#1f7f41');
        for (const e of [-1.15, 1.15]) put(0.05, 1.2, 0.7, X + e, 1.65, -L + 1.5, '#b9bdbf');
        put(2.3, 0.05, 0.05, X, 2.2, -L + 1.84, '#b9bdbf');
        put(0.5, 0.34, 0.04, X + 0.5, 1.32, -L + 1.3, '#23282c');
        put(0.5, 0.18, 0.03, X, 2.34, -L + 1.86, '#e9e5da');
        block(X, -L + 1.5, 1.17, 0.38);
      }
      for (const [X, c] of [[-1.2, -2.6], [0.4, -2.6], [-1.2, -4.2], [0.4, -4.2]]) {
        put(0.05, 0.95, 0.05, X, 0.47, c, '#b5a15a');
        put(0.3, 0.03, 0.3, X, 0.02, c, '#b5a15a');
      }
      for (const c of [-2.6, -4.2]) put(1.6, 0.05, 0.02, -0.4, 0.88, c, '#7a1f22');
      for (let k = 0; k < 2; k++) { // банкоматы
        const c = -2.4 - k * 1.3;
        put(0.7, 1.75, 0.85, -W / 2 + 0.42, 0.87, c, '#2f8a4a');
        put(0.02, 0.36, 0.42, -W / 2 + 0.78, 1.36, c, '#9fd0e6');
        put(0.1, 0.05, 0.42, -W / 2 + 0.8, 1.0, c, '#1b1d1f');
        block(-W / 2 + 0.42, c, 0.38, 0.44);
      }
    } else if (kind === 'mebel') {
      sofa(-W / 2 + 1.6, -L + 1.2, '#6a4a3a');
      sofa(-W / 2 + 4.4, -L + 1.2, '#46525c');
      sofa(-W / 2 + 7.4, -L + 1.2, '#7a7466');
      for (const [X, c] of [[-3, -4.6], [0.4, -5.2]]) {
        put(1.5, 0.06, 0.9, X, 0.75, c, '#7b5a3a');
        for (const e of [-0.65, 0.65]) {
          for (const f of [-0.35, 0.35]) put(0.07, 0.72, 0.07, X + e, 0.36, c + f, '#5a4028');
        }
        for (const e of [-1, 1]) {
          put(0.42, 0.05, 0.42, X + e * 0.4, 0.45, c + 0.75, '#4a3626');
          put(0.42, 0.5, 0.05, X + e * 0.4, 0.72, c + 0.95, '#4a3626');
        }
        block(X, c + 0.2, 0.8, 0.8);
      }
      for (let k = 0; k < 3; k++) {
        put(1.3, 2.1, 0.55, W / 2 - 0.9, 1.05, -4 - k * 1.7, ['#5a4028', '#8d8478', '#3b2b1e'][k]);
        put(0.02, 2.0, 0.03, W / 2 - 1.56, 1.05, -4 - k * 1.7, '#1c1612');
        block(W / 2 - 0.9, -4 - k * 1.7, 0.66, 0.29);
      }
    } else {
      rack(0, -L + 0.25, W - 0.5, false);
      side(-W / 2 + 0.22, 1, 2.6, L - 3.3);
      if (kind === 'food' || kind === 'clothes' || kind === 'cosmetics') {
        for (let c = 3.6; c < L - 1.8; c += 2.1) rack(-0.4, -c, W - 4.2, true);
      }
    }
    if (kind === 'food') {
      for (let k = 0; k < 3; k++) {
        const c = 3.4 + k * 1.25;
        if (c > L - 1) break;
        put(0.75, 2.1, 1.15, W / 2 - 0.45, 1.05, -c, '#b9bdbf');
        const m = shelfM[k % 3].clone();
        m.color.set('#e9f1f4');
        tx(new THREE.PlaneGeometry(1.02, 1.7).rotateY(-Math.PI / 2).translate(W / 2 - 0.84, 1.1, -c), m);
        put(0.02, 0.05, 1.1, W / 2 - 0.85, 2.02, -c, '#eef6ff');
        block(W / 2 - 0.45, -c, 0.38, 0.58);
      }
    } else {
      put(1.2, 0.03, 0.03, W / 2 - 1.2, 1.7, -3.6, '#8d9092');
      put(0.9, 1.9, 0.05, W / 2 - 0.7, 1.05, -L + 1.2, '#c5d0d4');
    }
    const kx = W / 2 - 1.7;
    put(1.9, 0.95, 0.7, kx, 0.47, -1.7, '#5a5147');
    put(1.9, 0.03, 0.72, kx, 0.96, -1.7, '#1c1c1d');
    put(0.4, 0.3, 0.3, kx + 0.5, 1.13, -1.7, '#33363a');
    put(0.34, 0.2, 0.02, kx + 0.5, 1.36, -1.56, '#7fa5b8', -0.3);
    put(0.34, 0.14, 0.03, kx - 0.7, 1.05, -1.95, '#b03a2a');
    block(kx, -1.7, 0.97, 0.38);
    {
      const c = at(kx + 0.05, -2.55), q = at(kx - 0.25, -1.5);
      out.clerks.push({ shop: kind, x: c[0], y: Y, z: c[1], a: Math.atan2(q[0] - c[0], q[1] - c[1]) });
    }
    tx(lit(merge(I)), inM);
    world.surf([at(-W / 2, 0.2), at(W / 2, 0.2), at(W / 2, -L), at(-W / 2, -L)], Y);
    const yaw = Math.atan2(-nx, -nz), A = at(door, 1.3), B = at(0, -0.95);
    out.rooms.push({ g, Y, x, z });
    if (kind === 'food') { for (const k of [-0.5, -0.25, 0]) out.bottles.push([...at(kx + k, -1.6), Y + 0.98]); }
    out.portals.push({
      a: [A[0], G.height(...A), A[1]],
      b: [B[0], Y, B[1]],
      yaw,
      in: 'зайти: ' + name,
      out: 'выйти на улицу',
    });
  });
  const m = new THREE.Mesh(merge(solid), M.bare);
  m.castShadow = m.receiveShadow = true;
  scene.add(m);
  out.inside = (x, z, y) => y > 55 && out.rooms.some((q) => Math.abs(y - q.Y) < 3 && Math.hypot(x - q.x, z - q.z) < 16);
  out.near = (p) => (p.y > 55 ? out.rooms.filter((q) => q.g.visible).map((q) => q.g) : []);
  out.update = (p) => {
    for (const q of out.rooms) q.g.visible = Math.abs(p.y - q.Y) < 4 && Math.hypot(p.x - q.x, p.z - q.z) < 18;
  };
  return out;
}

// ── мелочи двора: площадка с кольцами и воротами, знаки ──
export function buildExtras(scene, D, M, world, G) {
  const r = rng(515),
    L = [],
    put = (parts, x, z, a = 0) => {
      const h = G.height(x, z);
      for (const p of parts) L.push(p.rotateY(a).translate(x, h, z));
    },
    ok = (x, z) => G.roadAt(x, z) < 0.15 && G.walkAt(x, z) < 0.3 && !D.buildings.some((b) => inside(x, z, b.p)),
    tint = ['#7a2f28', '#33506a', '#8a7a34', '#3f5f49', '#b9b6aa'];
  // баскетбольная площадка и ворота
  const hoop = (x, z, a) => {
    put(
      [
        rod([0, 0, 0], [0, 3.3, 0], 0.07, '#4a5a4c'),
        rod([0, 3.2, 0], [0, 3.35, 0.9], 0.04, '#4a5a4c'),
        box(1.6, 1.0, 0.05, 0, 3.4, 0.95, '#a9a79b'),
        box(0.55, 0.04, 0.06, 0, 3.4, 0.98, '#8a2a22'),
        box(0.55, 0.04, 0.06, 0, 3.02, 0.98, '#8a2a22'),
        paint(new THREE.TorusGeometry(0.23, 0.014, 6, 20).rotateX(Math.PI / 2).translate(0, 3.05, 1.24), '#b04a22'),
      ],
      x,
      z,
      a,
    );
    world.circle(x, z, 0.12);
  };
  hoop(-46.8, 19.35, 0.93);
  hoop(-30.9, 31.25, 0.93 + Math.PI);
  const box4 = [[-42.9, 14.2], [-50.7, 24.5], [-34.8, 36.4], [-27.0, 26.1]];
  box4.forEach((p, i) => {
    const q = box4[(i + 1) % 4],
      l = Math.hypot(q[0] - p[0], q[1] - p[1]),
      n = Math.round(l / 2.4),
      a = -Math.atan2(q[1] - p[1], q[0] - p[0]);
    for (let k = 0; k < n; k++) {
      if (i === 1 && (k === 3 || k === 4)) continue;
      const t = (k + 0.5) / n, x = p[0] + (q[0] - p[0]) * t, z = p[1] + (q[1] - p[1]) * t, w = l / n;
      put(
        [
          box(w - 0.04, 1.0, 0.05, 0, 0.55, 0, k % 2 ? '#5b7284' : '#8d9296'),
          box(w, 0.06, 0.09, 0, 1.08, 0, '#3f4b55'),
          box(0.09, 1.2, 0.09, -w / 2, 0.6, 0, '#3f4b55'),
        ],
        x,
        z,
        a,
      );
      const e = [(q[0] - p[0]) / l, (q[1] - p[1]) / l];
      world.seg([x - (e[0] * w) / 2, z - (e[1] * w) / 2], [x + (e[0] * w) / 2, z + (e[1] * w) / 2], -5, 0.95, false);
    }
  });
  const goal = (x, z, a) => {
    const c = '#b3b5b2';
    put(
      [
        rod([-2.6, 0, 0], [-2.6, 2.1, 0], 0.05, c),
        rod([2.6, 0, 0], [2.6, 2.1, 0], 0.05, c),
        rod([-2.6, 2.1, 0], [2.6, 2.1, 0], 0.05, c),
        rod([-2.6, 2.1, 0], [-2.6, 0, -1.3], 0.03, c),
        rod([2.6, 2.1, 0], [2.6, 0, -1.3], 0.03, c),
      ],
      x,
      z,
      a,
    );
    for (const s of [-2.6, 2.6]) world.circle(x + Math.cos(a) * s, z - Math.sin(a) * s, 0.08);
  };
  goal(-230.8, -152.7, 0);
  goal(-243.8, -144.8, Math.PI);
  // почтовые ящики на столбике и дорожные знаки
  const sign = (x, z, a, parts) => {
      put([rod([0, 0, 0], [0, 2.7, 0], 0.03, '#8d9092'), ...parts], x, z, a);
      world.circle(x, z, 0.08);
    },
    disk = (R, y, z, c, n = 28) =>
      paint(new THREE.CylinderGeometry(R, R, 0.02, n).rotateX(Math.PI / 2).translate(0, y, z), c);
  sign(6.4, -66.5, 0.6, [
    disk(0.3, 2.45, 0.03, '#a5261f'),
    disk(0.24, 2.45, 0.045, '#c9cbc6'),
    box(0.12, 0.2, 0.01, 0, 2.45, 0.06, '#17181a'),
  ]);
  sign(-9.8, -118, 0.5, [
    box(0.6, 0.6, 0.02, 0, 2.4, 0.03, '#2a4c86'),
    box(0.1, 0.36, 0.024, -0.08, 2.4, 0.035, '#dfe2e2'),
    box(0.22, 0.08, 0.024, 0.02, 2.54, 0.035, '#dfe2e2'),
    box(0.08, 0.2, 0.024, 0.12, 2.48, 0.035, '#dfe2e2'),
    box(0.22, 0.08, 0.024, 0.02, 2.4, 0.035, '#dfe2e2'),
  ]);
  sign(48.3, -100.5, -2.5, [
    paint(new THREE.CylinderGeometry(0.38, 0.38, 0.02, 3).rotateX(Math.PI / 2).translate(0, 2.4, 0.03), '#a5261f'),
    paint(new THREE.CylinderGeometry(0.27, 0.27, 0.02, 3).rotateX(Math.PI / 2).translate(0, 2.4, 0.045), '#c9cbc6'),
  ]);
  const m = new THREE.Mesh(merge(L), M.prop);
  m.castShadow = m.receiveShadow = true;
  scene.add(m);
}
