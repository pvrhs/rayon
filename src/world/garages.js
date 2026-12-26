import * as THREE from 'three';
import { box, canvas, merge, paint, rng, rod, tex } from '../core/utils.js';

// Гаражи у стоянки и синий забор с картинками: как на панораме 2026 года.
const spots = (g, r, n, w, h, c, a0 = 0.05, a1 = 0.25, s0 = 1, s1 = 14) => {
  for (let i = 0; i < n; i++) {
    g.globalAlpha = r.range(a0, a1);
    g.fillStyle = Array.isArray(c) ? r.pick(c) : c;
    g.beginPath();
    g.ellipse(r() * w, r() * h, r.range(s0, s1), r.range(s0, s1) * r.range(0.4, 1.6), r() * 3, 0, 7);
    g.fill();
  }
  g.globalAlpha = 1;
};
const drips = (g, r, n, w, y0, h, c) => {
  for (let i = 0; i < n; i++) {
    const x = r() * w, y = y0 + r() * h * 0.5, l = r.range(12, h * 0.6), q = g.createLinearGradient(0, y, 0, y + l);
    q.addColorStop(0, c);
    q.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = q;
    g.globalAlpha = r.range(0.15, 0.5);
    g.fillRect(x, y, r.range(1, 5), l);
  }
  g.globalAlpha = 1;
};
function leaves(base, draw, seed) { // ворота: две створки
  const W = 512, H = 400, [c, g] = canvas(W, H), r = rng(seed);
  g.fillStyle = base;
  g.fillRect(0, 0, W, H);
  spots(g, r, 240, W, H, ['#ffffff', '#000000'], 0.01, 0.05, 6, 60);
  draw(g, r, W, H);
  drips(g, r, 26, W, 0, H, 'rgba(60,34,20,.7)');
  spots(g, r, 60, W, H, ['#4d2a18', '#6b3b20'], 0.08, 0.4, 0.6, 3);
  const q = g.createLinearGradient(0, H * 0.78, 0, H);
  q.addColorStop(0, 'rgba(40,36,30,0)');
  q.addColorStop(1, 'rgba(40,36,30,.6)');
  g.fillStyle = q;
  g.fillRect(0, 0, W, H);
  g.fillStyle = 'rgba(10,10,10,.85)';
  g.fillRect(W / 2 - 1.5, 0, 3, H);
  g.strokeStyle = 'rgba(10,10,10,.6)';
  g.lineWidth = 5;
  g.strokeRect(0, 0, W, H);
  for (const x of [6, W - 16]) {
    for (const y of [50, 200, 345]) {
      g.fillStyle = 'rgba(20,20,20,.8)';
      g.fillRect(x, y, 10, 26);
    }
  }
  return tex(c, { repeat: false });
}
const door1 = () =>
  leaves('#565d66', (g, r, W, H) => {
    g.fillStyle = '#17181a';
    g.fillRect(W * 0.52, H * 0.42, 16, 20);
    g.strokeStyle = '#8b8e90';
    g.lineWidth = 4;
    g.beginPath();
    g.arc(W * 0.52 + 8, H * 0.42, 7, Math.PI, 0);
    g.stroke();
    g.fillStyle = '#a89b80';
    g.fillRect(W * 0.54, H * 0.665, 86, 9);
    g.fillStyle = '#2a2b2d';
    g.fillRect(W * 0.52, H * 0.65, 18, 20);
    g.fillStyle = '#d9a81c';
    g.beginPath();
    g.moveTo(8, H * 0.55);
    g.lineTo(56, H * 0.48);
    g.lineTo(52, H * 0.55);
    g.lineTo(14, H * 0.63);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,.35)';
    g.fillRect(16, H * 0.56, 18, 3);
  }, 11);
const door2 = () =>
  leaves('#a8a69c', (g, r, W, H) => {
    spots(g, r, 260, W, H * 0.6, ['#c9c7bd', '#7d6a58', '#8d8a80'], 0.08, 0.4, 3, 26);
    drips(g, r, 40, W, 0, H * 0.6, 'rgba(110,55,25,.9)');
    g.fillStyle = '#7d2a22';
    g.fillRect(W * 0.17, H * 0.52, W * 0.66, H * 0.48);
    const q = g.createLinearGradient(W * 0.5, 0, W * 0.83, 0);
    q.addColorStop(0, 'rgba(120,78,48,.9)');
    q.addColorStop(1, 'rgba(150,128,100,.95)');
    g.fillStyle = q;
    g.fillRect(W * 0.5, H * 0.55, W * 0.33, H * 0.45);
    spots(g, r, 1, 1, 1, '#000');
    for (let i = 0; i < 190; i++) {
      g.globalAlpha = r.range(0.1, 0.55);
      g.fillStyle = r.pick(['#5a2f1c', '#8a5a35', '#3c2016', '#a08a6c']);
      g.beginPath();
      g.ellipse(r.range(W * 0.18, W * 0.82), r.range(H * 0.5, H), r.range(2, 14), r.range(3, 24), 0, 0, 7);
      g.fill();
    }
    g.globalAlpha = 1;
    g.fillStyle = '#b3b4ae';
    g.fillRect(0, H * 0.54, W * 0.17, H * 0.46);
    g.fillRect(W * 0.83, H * 0.54, W * 0.17, H * 0.46);
  }, 12);
const door3 = () =>
  leaves('#535c65', (g, r, W, H) => {
    g.fillStyle = 'rgba(130,132,124,.35)';
    g.fillRect(W * 0.52, H * 0.55, W * 0.46, H * 0.43);
    g.fillStyle = 'rgba(30,36,44,.35)';
    g.fillRect(8, 8, W * 0.46, H * 0.5);
    g.fillStyle = '#6b4a2c';
    g.fillRect(W * 0.535, H * 0.42, 12, 16);
  }, 13);
const door4 = () =>
  leaves('#7b8589', (g, r, W, H) => {
    g.fillStyle = 'rgba(120,136,132,.55)';
    g.fillRect(8, H * 0.52, W - 16, H * 0.46);
    const x = 52, y = 34, s = 78;
    g.save();
    g.translate(x, y);
    g.rotate(0.03);
    g.fillStyle = '#c9ccc8';
    g.fillRect(0, 0, s, s * 1.15);
    g.strokeStyle = '#3b4146';
    g.lineWidth = 4;
    g.strokeRect(8, 8, s - 16, s * 1.15 - 16);
    g.lineWidth = 3.5;
    g.beginPath();
    g.arc(s / 2, 32, 12, 0, 7);
    g.moveTo(s / 2, 44);
    g.lineTo(s / 2, 66);
    g.moveTo(24, 52);
    g.lineTo(54, 50);
    g.moveTo(s / 2, 66);
    g.lineTo(28, 80);
    g.moveTo(s / 2, 66);
    g.lineTo(52, 80);
    g.stroke();
    g.fillStyle = '#3b4146';
    g.fillRect(33, 29, 4, 4);
    g.fillRect(42, 29, 4, 4);
    g.restore();
  }, 14);
function brick() {
  const [c, g] = canvas(256, 256), r = rng(21);
  g.fillStyle = '#4d483c';
  g.fillRect(0, 0, 256, 256);
  for (let j = 0; j < 4; j++) {
    for (let i = 0; i < 2; i++) {
      const x = i * 128 + 2, y = j * 64 + 2;
      g.fillStyle = r.pick(['#c2b184', '#b7a679', '#cbbb8f', '#ad9d74']);
      g.fillRect(x, y, 124, 59);
      for (let k = 0; k < 11; k++) {
        g.fillStyle = 'rgba(60,48,28,.4)';
        g.fillRect(x + 4 + k * 11.2, y, 4, 59);
        g.fillStyle = 'rgba(255,250,225,.16)';
        g.fillRect(x + 9 + k * 11.2, y, 3, 59);
      }
    }
  }
  spots(g, r, 60, 256, 256, ['#3c3526', '#5b523c'], 0.03, 0.14, 4, 26);
  return tex(c);
}
function pictures() { // синяя сетка с фотографиями города: виды придуманы
  const W = 2048, H = 384, [c, g] = canvas(W, H), r = rng(77);
  g.fillStyle = '#27508c';
  g.fillRect(0, 0, W, H);
  g.fillStyle = 'rgba(255,255,255,.05)';
  for (let x = 0; x < W; x += 6) g.fillRect(x, 0, 2, H);
  spots(g, r, 70, W, H, ['#7fa3d1', '#122c55'], 0.04, 0.18, 14, 80);
  for (let k = 0; k < 6; k++) {
    const w = r.range(210, 270), h = r.range(170, 220), x = 40 + k * 335 + r.range(-10, 20), y = r.range(60, 120);
    g.fillStyle = '#d5d9da';
    g.fillRect(x - 8, y - 8, w + 16, h + 16);
    const s = g.createLinearGradient(0, y, 0, y + h * 0.6);
    s.addColorStop(0, r.pick(['#5f8fc4', '#8aa9c4', '#c9a37c']));
    s.addColorStop(1, '#d8dcd6');
    g.fillStyle = s;
    g.fillRect(x, y, w, h);
    g.save();
    g.beginPath();
    g.rect(x, y, w, h);
    g.clip();
    const by = y + h * 0.62;
    for (let i = 0; i < 9; i++) {
      const bw = r.range(18, 46), bh = r.range(20, h * 0.42), bx = x + r() * w - 10;
      g.fillStyle = r.pick(['#b9a58a', '#8f8578', '#c7bda9', '#7b5a48', '#6e7a80']);
      g.fillRect(bx, by - bh, bw, bh);
      if (r() < 0.35) {
        g.fillStyle = r.pick(['#5a7f62', '#7d3b2e']);
        g.beginPath();
        g.moveTo(bx - 3, by - bh);
        g.lineTo(bx + bw / 2, by - bh - r.range(14, 34));
        g.lineTo(bx + bw + 3, by - bh);
        g.fill();
      }
      g.fillStyle = 'rgba(30,34,40,.5)';
      for (let u = 4; u < bw - 5; u += 8) for (let v = 6; v < bh - 6; v += 11) g.fillRect(bx + u, by - bh + v, 4, 6);
    }
    if (k % 2) {
      g.fillStyle = '#5f7f94';
      g.fillRect(x, by, w, h);
      g.fillStyle = 'rgba(255,255,255,.2)';
      for (let i = 0; i < 26; i++) g.fillRect(x + r() * w, by + r() * h * 0.38, r.range(8, 40), 1.5);
    } else {
      g.fillStyle = '#4e6a3a';
      g.fillRect(x, by, w, h);
      spots(g, rng(k + 5), 40, 1, 1, '#000');
      for (let i = 0; i < 40; i++) {
        g.fillStyle = r.pick(['#3f5a2f', '#66824a', '#53702f']);
        g.beginPath();
        g.arc(x + r() * w, by + r.range(-8, 40), r.range(6, 18), 0, 7);
        g.fill();
      }
    }
    g.restore();
  }
  return tex(c);
}
export function buildGarages(scene, ring, M, world) {
  const [b, a] = ring,
    L = Math.hypot(b[0] - a[0], b[1] - a[1]),
    u = new THREE.Vector3((b[0] - a[0]) / L, 0, (b[1] - a[1]) / L),
    n = new THREE.Vector3(-u.z, 0, u.x),
    D = 4.4,
    g = new THREE.Group(); // x вдоль ряда от улицы, z к стоянке
  g.matrixAutoUpdate = false;
  g.matrix.makeBasis(u, new THREE.Vector3(0, 1, 0), n).setPosition(a[0], 0, a[1]);
  scene.add(g);
  const P = (x, z) => [a[0] + u.x * x + n.x * z, a[1] + u.z * x + n.z * z],
    seg = (x0, z0, x1, z1) => world.seg(P(x0, z0), P(x1, z1), -5, 3);
  const mesh = (q, m, sh = true) => {
      const e = new THREE.Mesh(q, m);
      e.castShadow = sh;
      e.receiveShadow = true;
      g.add(e);
      return e;
    },
    bm = new THREE.MeshStandardMaterial({ map: brick(), roughness: 0.9 });
  const plane = (w, h, x, y, z, ry = 0, S = 1.6) => {
    const q = new THREE.PlaneGeometry(w, h), U = q.attributes.uv;
    for (let i = 0; i < U.count; i++) U.setXY(i, (U.getX(i) * w) / S + x, (U.getY(i) * h) / S);
    return q.rotateY(ry).translate(x, y, z);
  };
  const x0 = 3.9,
    doors = [[5.0, 8.0, door1], [9.1, 11.3, door2], [12.0, 14.9, door3], [15.5, 18.5, door4]],
    H = 2.8,
    dh = 2.3,
    W = [];
  let x = x0;
  for (const [p, q] of [...doors, [L, L]]) {
    if (p > x) W.push(plane(p - x, H, (p + x) / 2, H / 2, 0));
    if (q > p) W.push(plane(q - p, H - dh, (p + q) / 2, (H + dh) / 2, 0));
    x = q;
  }
  W.push(
    plane(D, H, x0, H / 2, -D / 2, -Math.PI / 2),
    plane(D, H, L, H / 2, -D / 2, Math.PI / 2),
    plane(L - x0, H, (x0 + L) / 2, H / 2, -D, Math.PI),
  );
  for (const q of W) mesh(q.index ? q.toNonIndexed() : q, bm);
  for (const [p, q, f] of doors) {
    mesh(
      new THREE.PlaneGeometry(q - p, dh).translate((p + q) / 2, dh / 2, -0.06),
      new THREE.MeshStandardMaterial({ map: f(), roughness: 0.6, metalness: 0.25 }),
    );
  }
  const G = [
    box(L - x0 + 0.35, 0.16, D + 0.5, (L + x0) / 2, H + 0.08, -D / 2 + 0.02, '#2d2c2b'),
    box(L - x0 + 0.4, 0.05, 0.1, (L + x0) / 2, H + 0.17, 0.24, '#8b8d8e'),
    box(0.95, 0.86, 0.02, 8.55, 1.75, 0.012, '#80868b'),
  ];
  for (let y = 1.42; y < 2.1; y += 0.21) G.push(box(0.95, 0.012, 0.026, 8.55, y, 0.012, '#555b60'));
  for (const [p, q] of doors) {
    G.push(
      box(q - p + 0.1, 0.07, 0.1, (p + q) / 2, dh + 0.02, -0.02, '#3a3d40'),
      box(q - p + 0.3, 0.08, 0.7, (p + q) / 2, 0.03, 0.2, '#8f8d86'),
    );
  }
  // железный гараж с краю, открыт: туда можно зайти
  const k = '#1c1f23',
    h = 2.3,
    sheet = (w, X, y, Z, ry, hh = h) => {
      G.push(box(ry ? 0.03 : w, hh, ry ? w : 0.03, X, y, Z, k));
      const N = Math.max(1, Math.round(w / 1.1));
      for (let i = 0; i <= N; i++) {
        const o = -w / 2 + (i * w) / N;
        G.push(box(0.05, hh, 0.05, ry ? X : X + o, y, ry ? Z + o : Z, '#2a2e33'));
      }
      G.push(box(ry ? 0.045 : w, 0.05, ry ? w : 0.045, X, y - hh * 0.02, Z, '#272b30'));
    };
  sheet(4.9, 0, h / 2, -2.15, 1);
  sheet(3.8, 1.9, h / 2, -4.6, 0);
  sheet(4.6, 3.78, h / 2, -2.3, 1);
  sheet(0.45, 0.22, h / 2, 0.3, 0);
  sheet(1.0, 3.3, h / 2, 0.3, 0);
  sheet(2.36, 1.63, h - 0.1, 0.3, 0, 0.2);
  G.push(
    box(4.1, 0.05, 5.2, 1.9, h + 0.04, -2.15, '#26282a', 0, 0, 0.02),
    box(0.035, 2.05, 1.16, 0.46, 1.04, 0.9, k),
    box(0.05, 0.05, 1.16, 0.46, 1.1, 0.9, '#2a2e33'),
    box(3.7, 0.03, 4.8, 1.9, 0.02, -2.15, '#3b3834'),
  );
  G.push(box(2.6, 0.05, 0.55, 2.1, 0.86, -4.25, '#6a5236'));
  for (const X of [0.9, 3.3]) G.push(box(0.06, 0.86, 0.5, X, 0.43, -4.25, '#4a3a28'));
  G.push(
    box(2.8, 0.04, 0.3, 2.1, 1.55, -4.4, '#5b4630'),
    box(0.4, 0.22, 0.24, 1.3, 1.0, -4.25, '#8a2a20'),
    box(0.3, 0.3, 0.2, 2.3, 1.72, -4.4, '#3e5a6a'),
    box(0.2, 0.24, 0.2, 2.75, 1.69, -4.4, '#7a6a3a'),
    rod([1.8, 0.95, -4.3], [2.4, 0.92, -4.2], 0.018, '#8d9092'),
  );
  for (let i = 0; i < 4; i++) {
    G.push(
      paint(
        new THREE.TorusGeometry(0.24, 0.09, 10, 24).rotateX(Math.PI / 2).translate(3.3, 0.12 + i * 0.18, -2.6),
        '#151515',
      ),
    );
  }
  for (const X of [0.35, 0.62]) {
    G.push(
      paint(new THREE.CylinderGeometry(0.11, 0.11, 0.42, 14).translate(X, 0.24, -3.4), X < 0.5 ? '#45583c' : '#7a2c22'),
    );
  }
  // за последними воротами: ржавый железный ящик и белая труба
  for (let i = 0; i < 9; i++) {
    G.push(
      box(0.27, 2.25, 0.05, L + 0.45 + i * 0.27, 1.13, -0.5 + (i % 2) * 0.03, i % 3 ? '#7c7a72' : '#6d6257'),
      box(0.27, 2.25, 0.05, L + 0.45 + i * 0.27, 1.13, -3.2, '#6d6a62'),
    );
  }
  for (const X of [L + 0.32, L + 2.75]) G.push(box(0.05, 2.25, 2.75, X, 1.13, -1.85, '#77746b'));
  G.push(
    box(2.6, 0.06, 2.9, L + 1.53, 2.28, -1.85, '#4b4640', 0, 0, 0.02),
    box(0.9, 0.5, 0.02, L + 0.9, 0.35, -0.44, '#5a3322'),
    box(0.5, 0.34, 0.02, L + 2.0, 1.75, -0.44, '#6b3f28'),
    rod([L + 0.15, 0, 0.1], [L + 0.15, 2.9, 0.1], 0.05, '#c9c9c4'),
  );
  mesh(merge(G), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.15 }));
  {
    const q = new THREE.SphereGeometry(1, 22, 12), A = q.attributes.position, r = rng(5);
    for (let i = 0; i < A.count; i++) {
      const f = 0.86 + Math.sin(A.getX(i) * 9) * 0.05 + Math.cos(A.getZ(i) * 11) * 0.06;
      A.setXYZ(i, A.getX(i) * 1.5 * f, A.getY(i) * 0.42 * f, A.getZ(i) * 3.1 * f);
    }
    q.computeVertexNormals();
    mesh(paint(q.translate(-1.9, -0.05, -2.6), '#3a2f26'), M.prop);
  }
  seg(L + 0.3, -0.45, L + 2.8, -0.45);
  seg(L + 2.8, -0.45, L + 2.8, -3.2);
  seg(0, 0.3, 0, -4.6);
  seg(0, -4.6, L, -4.5);
  seg(3.78, 0.3, 3.78, -4.6);
  seg(0, 0.3, 0.45, 0.3);
  seg(2.8, 0.3, 3.8, 0.3);
  seg(x0, 0, L, 0);
  seg(L, 0, L, -4.5);
  seg(0.46, 0.35, 0.46, 1.45);
}
export function buildBlueFence(scene, a, b, world) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]),
    m = new THREE.MeshStandardMaterial({ map: pictures(), roughness: 0.85, side: THREE.DoubleSide }),
    q = new THREE.PlaneGeometry(L, 2.1, Math.ceil(L / 0.6), 1),
    U = q.attributes.uv,
    P = q.attributes.position;
  for (let i = 0; i < U.count; i++) {
    U.setX(i, (U.getX(i) * L) / 13);
    P.setZ(i, Math.sin(P.getX(i) * 2.5) * 0.02);
  }
  q.computeVertexNormals();
  const g = new THREE.Group(), e = new THREE.Mesh(q.translate(0, 1.2, 0), m), S = [];
  for (let x = -L / 2; x <= L / 2 + 0.1; x += L / Math.round(L / 2.6)) {
    S.push(box(0.05, 2.35, 0.05, x, 1.17, -0.05, '#3b4a5e'));
  }
  S.push(box(L, 0.04, 0.04, 0, 2.24, -0.05, '#3b4a5e'), box(L, 0.04, 0.04, 0, 0.18, -0.05, '#3b4a5e'));
  const s = new THREE.Mesh(merge(S), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }));
  for (const o of [e, s]) {
    o.castShadow = o.receiveShadow = true;
    g.add(o);
  }
  g.position.set((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2);
  g.rotation.y = -Math.atan2(b[1] - a[1], b[0] - a[0]);
  scene.add(g);
  world.seg(a, b, -5, 2.4);
}
