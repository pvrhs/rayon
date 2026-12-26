import * as THREE from 'three';
import { box, canvas, merge, paint, rng, rod, tex } from '../core/utils.js';
import { EXTRA } from '../core/config.js';
import { S } from '../core/seasons.js';

// То, что стоит во дворе на самом деле: сверено по панораме 2026 года, нарисовано заново от руки.
const RED = '#b23a22', ORG = '#d8622a', BLU = '#2c4f9a', YEL = '#d9b32e', GRN = '#3f7a4a';
export const REAL = {
  tko: [-9.6, -92.2, -1.4], // навес для мусора у проезда
  castle: [12.3, -67.6, 2.35],
  climb: [18.8, -65.7, 0.25], // горка-домик и рукоход напротив пятого подъезда
  lampsAt: [[8.6, -66.8], [-98.6, 110.4]],
  verandas: [[29.2, -43.4, 0.98], [32.4, -24.6, 1.85]],
  house: [36.5, -36, 0.6],
  frame: [-50, -33, 0.4], // деревянная горка за домом
  wall: [[-101.6, 104.4], [-107.5, 100.6], [-114, 97.6]], // подпорная стенка у лестницы к арке
};

export function buildReal({ scene, M, world, G, touch }) {
  const L = [],
    C = [],
    r = rng(2026),
    put = (A, parts, x, z, a = 0) => {
      const h = G.height(x, z);
      for (const p of parts) A.push(p.rotateY(a).translate(x, h, z));
    };

  // въезд в садик: бетонные кольца с землёй, розовые пластиковые блоки, жёлтый бордюр, бетонные блоки у забора
  {
    const [gx, gz] = [59.4, 11.6],
      u = [0.67, -0.74],
      n = [0.74, 0.67],
      at = (a, b) => [gx + u[0] * a + n[0] * b, gz + u[1] * a + n[1] * b],
      ang = Math.atan2(-n[1], n[0]);
    for (const b of [-4.3, 4.6]) {
      const [x, z] = at(0.6, b);
      put(
        C,
        [
          paint(new THREE.CylinderGeometry(0.95, 0.95, 0.62, 28, 1, true).translate(0, 0.3, 0), '#9b988f'),
          paint(
            new THREE.CylinderGeometry(0.8, 0.8, 0.62, 28, 1, true).scale(-1, 1, 1).translate(0, 0.3, 0),
            '#7e7b73',
          ),
          paint(new THREE.RingGeometry(0.8, 0.95, 28).rotateX(-Math.PI / 2).translate(0, 0.61, 0), '#aaa79d'),
          paint(new THREE.CircleGeometry(0.8, 20).rotateX(-Math.PI / 2).translate(0, 0.5, 0), '#3d3226'),
        ],
        x,
        z,
      );
      world.circle(x, z, 0.98);
    }
    for (const [a, b, t] of [[0.3, -2.3, 0.05], [-0.1, 2.6, -0.12]]) {
      const [x, z] = at(a, b), c = '#c4685c';
      put(
        L,
        [
          box(1.2, 0.34, 0.42, 0, 0.17, 0, c),
          box(1.2, 0.3, 0.24, 0, 0.47, 0, c),
          box(0.16, 0.12, 0.44, -0.35, 0.05, 0, '#5b2c27'),
          box(0.16, 0.12, 0.44, 0.35, 0.05, 0, '#5b2c27'),
          box(1.0, 0.03, 0.26, 0, 0.4, 0, '#a5524a'),
        ],
        x,
        z,
        ang + t,
      );
      const e = [n[0] * 0.6, n[1] * 0.6];
      world.seg([x - e[0], z - e[1]], [x + e[0], z + e[1]], -5, 0.7, false);
    }
    for (let k = 0; k < 8; k++) {
      const [x, z] = at(-0.6 - k * 1.05, 3.3);
      put(L, [box(1.0, 0.3, 0.16, 0, 0.02, 0, k % 3 === 2 ? '#a89a4a' : '#c2a62c')], x, z, Math.atan2(-u[1], u[0]));
    }
    for (const [x, z, t] of [[43.5, -3.6, -0.6], [41.2, -4.9, -0.5], [50.4, 2.2, -0.7]]) {
      put(C, [box(0.85, 0.42, 0.4, 0, 0.2, 0, '#a19e96')], x, z, t);
    }
  }

  // навес ТКО: тёмно-зелёный профлист, два отсека
  {
    const [x, z, a] = REAL.tko,
      g = '#1f4636',
      P = [
        box(4.0, 2.2, 0.06, 0, 1.1, -0.95, g),
        box(4.3, 0.42, 0.06, 0, 2.25, 0.98, g),
        box(4.3, 0.05, 2.1, 0, 2.46, 0, '#2b3532'),
      ];
    for (const X of [-2, 0, 2]) P.push(box(0.06, 2.3, 1.9, X, 1.15, 0, g));
    for (const X of [-1, 1]) P.push(box(1.9, 1.35, 0.05, X, 0.72, 0.97, '#23503e'));
    for (let i = 0; i < 26; i++) P.push(box(0.03, 1.33, 0.03, -1.9 + i * 0.152, 0.72, 1.0, '#1a3d2f'));
    P.push(box(1.6, 0.26, 0.02, 0, 2.25, 1.02, '#4b5450'));
    for (const X of [-1, 1]) P.push(box(1.2, 1.1, 1.0, X, 0.6, -0.2, '#1b1f20'));
    put(L, P, x, z, a);
    world.obb(x, z, 2.1, 1.05, a);
    const t = new THREE.Mesh(
      new THREE.PlaneGeometry(0.6, 0.24),
      new THREE.MeshStandardMaterial({
        roughness: 0.7,
        map: (() => {
          const [c, q] = canvas(256, 100);
          q.fillStyle = '#4b5450';
          q.fillRect(0, 0, 256, 100);
          q.fillStyle = '#dfe2dc';
          q.font = '800 70px Arial';
          q.textAlign = 'center';
          q.fillText('ТКО', 128, 76);
          return tex(c, { repeat: false });
        })(),
      }),
    );
    t.position.set(x + Math.sin(a) * 1.04, G.height(x, z) + 2.25, z + Math.cos(a) * 1.04);
    t.rotation.y = a;
    scene.add(t);
  }

  // площадка: горка-домик, качели с рукоходом
  {
    const [x, z, a] = REAL.castle, P = [];
    for (const X of [-0.6, 0.6]) for (const Z of [-0.55, 0.55]) P.push(box(0.1, 2.5, 0.1, X, 1.25, Z, RED));
    P.push(
      box(1.3, 0.08, 1.2, 0, 1.05, 0, '#6b4a34'),
      box(1.2, 0.75, 0.05, 0, 0.62, 0.6, BLU),
      box(1.2, 0.3, 0.05, 0, 0.16, 0.6, YEL),
      box(1.2, 0.12, 0.05, 0, 1.75, 0.6, RED),
      box(1.45, 0.05, 0.75, 0, 2.02, 0.75, '#5b7fc4', 0.35),
    );
    for (const Z of [-0.55, 0.55]) {
      for (let i = 0; i < 5; i++) {
        P.push(
          box(
            0.26,
            0.5 - Math.abs(i - 2) * 0.13,
            0.06,
            -0.52 + i * 0.26,
            2.6 + (2 - Math.abs(i - 2)) * 0.1,
            Z,
            i % 2 ? ORG : RED,
          ),
        );
      }
    }
    {
      const s = new THREE.CylinderGeometry(0.17, 0.17, 0.03, 8).rotateX(Math.PI / 2).translate(0, 0.68, 0.64);
      P.push(paint(s, YEL));
    }
    P.push(
      box(2.3, 0.05, 0.5, 1.6, 0.62, 0, ORG).applyMatrix4(
        new THREE.Matrix4().makeTranslation(0.62, 1.02, 0).multiply(new THREE.Matrix4().makeRotationZ(-0.42)).multiply(
          new THREE.Matrix4().makeTranslation(-0.62, -0.68, 0),
        ),
      ),
    );
    for (const Z of [-0.27, 0.27]) {
      P.push(
        box(2.3, 0.22, 0.04, 1.6, 0.72, Z, ORG).applyMatrix4(
          new THREE.Matrix4().makeTranslation(0.62, 1.02, 0).multiply(new THREE.Matrix4().makeRotationZ(-0.42))
            .multiply(new THREE.Matrix4().makeTranslation(-0.62, -0.68, 0)),
        ),
      );
    }
    for (let i = 0; i < 4; i++) {
      P.push(
        rod([-0.5, 0.25 + i * 0.24, -0.72 - (3 - i) * 0.1], [0.5, 0.25 + i * 0.24, -0.72 - (3 - i) * 0.1], 0.02, BLU),
      );
    }
    put(L, P, x, z, a);
    world.obb(x, z, 0.8, 0.75, a);
  }
  {
    const [x, z, a] = REAL.climb, P = [], H = 2.25;
    for (let i = 0; i < 4; i++) {
      for (const Z of [-0.55, 0.55]) {
        P.push(rod([-2.7 + i * 1.8, 0, Z], [-2.7 + i * 1.8, H, Z], 0.045, [RED, RED, BLU, GRN][i]));
      }
    }
    for (const Z of [-0.55, 0.55]) P.push(rod([-2.7, H, Z], [2.7, H, Z], 0.035, BLU));
    for (let i = 0; i < 13; i++) {
      P.push(rod([-2.6 + i * 0.43, H, -0.55], [-2.6 + i * 0.43, H, 0.55], 0.018, i % 2 ? YEL : BLU, 0.018, 5));
    }
    for (let i = 1; i < 7; i++) {
      P.push(rod([2.7, i * 0.32, -0.55], [2.7, i * 0.32, 0.55], 0.018, GRN, 0.018, 5));
      P.push(rod([-2.7, i * 0.32, -0.55], [-2.7, i * 0.32, 0.55], 0.018, RED, 0.018, 5));
    }
    put(L, P, x, z, a);
    for (let i = 0; i < 4; i++) {
      world.circle(x + Math.cos(a) * (-2.7 + i * 1.8), z - Math.sin(a) * (-2.7 + i * 1.8), 0.12);
    }
  }

  // веранды садика с разноцветной «ёлочкой» и домик
  const zig = (() => {
      const [c, g] = canvas(512, 256), K = ['#a5372c', '#d0a12c', '#2f5ea0', '#3f7f4d', '#6a3f7c', '#c8662c'];
      for (let y = -2; y < 20; y++) {
        for (let x = 0; x < 8; x++) {
          g.fillStyle = K[(y + 60) % 6];
          g.beginPath();
          const X = x * 64, s = x % 2 ? 1 : -1, Y = y * 16, d = 26 * s;
          g.moveTo(X, Y + (s < 0 ? 26 : 0));
          g.lineTo(X + 64, Y + (s < 0 ? 26 : 0) + d);
          g.lineTo(X + 64, Y + (s < 0 ? 26 : 0) + d + 13);
          g.lineTo(X, Y + (s < 0 ? 26 : 0) + 13);
          g.fill();
        }
      }
      return tex(c, { repeat: false });
    })(),
    zm = new THREE.MeshStandardMaterial({ map: zig, roughness: 0.8, side: THREE.DoubleSide });
  for (const [x, z, a] of REAL.verandas) {
    const P = [box(6.2, 0.12, 3.2, 0, 2.62, 0, '#4d3a30', 0.06), box(6.0, 0.14, 3.0, 0, 0.07, 0, '#7a6a58')];
    [-2.9, 0, 2.9].forEach((X, i) => {
      P.push(box(0.1, 2.6, 0.1, X, 1.3, 1.4, [YEL, BLU, RED][i]), box(0.1, 2.6, 0.1, X, 1.3, -1.4, [BLU, RED, GRN][i]));
    });
    put(L, P, x, z, a);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 1.75).translate(0, 1.05, -1.42), zm);
    m.position.set(x, G.height(x, z), z);
    m.rotation.y = a;
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
    for (const s of [-1.45, 1.45]) {
      const w = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 1.75).rotateY(Math.PI / 2).translate(s * 2, 1.05, 0), zm);
      w.position.copy(m.position);
      w.rotation.y = a;
      w.castShadow = w.receiveShadow = true;
      scene.add(w);
    }
    world.obb(x, z, 3.0, 1.5, a, 2.6);
  }
  {
    const [x, z, a] = REAL.house,
      P = [
        box(1.2, 1.3, 1.0, 0, 0.65, 0, YEL),
        box(0.5, 0.95, 0.03, 0, 0.5, 0.51, BLU),
        box(0.9, 0.08, 1.25, -0.36, 1.62, 0, RED),
        box(0.9, 0.08, 1.25, 0.36, 1.62, 0, RED),
      ];
    put(L, P, x, z, a);
    world.obb(x, z, 0.65, 0.55, a);
  }
  {
    const [x, z, a] = REAL.frame, P = [];
    for (const X of [-1, 1]) for (const Z of [-0.7, 0.7]) P.push(box(0.14, 3.0, 0.14, X, 1.5, Z, '#8a6a3c'));
    P.push(
      box(2.2, 0.1, 1.6, 0, 1.2, 0, '#7a5c36'),
      box(2.5, 0.08, 1.1, 0, 3.05, 0.48, YEL, 0.5),
      box(2.5, 0.08, 1.1, 0, 3.05, -0.48, YEL, -0.5),
      box(0.6, 0.05, 2.6, 0, 0.66, 1.95, '#9aa0a2', 0.46),
    );
    for (let i = 0; i < 4; i++) {
      P.push(rod([-0.9, 0.25 + i * 0.27, -0.8], [0.9, 0.25 + i * 0.27, -0.8], 0.03, '#7a5c36'));
    }
    put(L, P, x, z, a);
    world.obb(x, z, 1.1, 0.8, a);
  }

  // подпорная стенка из рваного камня
  // подпорная стенка: тёмный рваный камень на растворе, как на панораме
  REAL.wall.slice(1).forEach((b, i) => {
    const a = REAL.wall[i],
      l = Math.hypot(b[0] - a[0], b[1] - a[1]),
      an = -Math.atan2(b[1] - a[1], b[0] - a[0]),
      P = [box(l + 0.2, 1.5, 0.34, 0, 0.7, 0, '#4e473e')];
    for (let y = 0.02; y < 1.42;) {
      const h = r.range(0.1, 0.2);
      for (let u = -l / 2; u < l / 2;) {
        const w = r.range(0.14, 0.42),
          v = r(),
          k = box(
            w * 0.93,
            h * 0.9,
            0.44 + v * 0.14,
            u + w / 2,
            y + h / 2,
            0,
            r.pick(['#5a4a40', '#4b3f38', '#65564a', '#3f3833', '#6d5a4c', '#574b45', '#48423c', '#725f50']),
          );
        k.translate(-(u + w / 2), -(y + h / 2), 0);
        k.rotateZ(r.range(-0.09, 0.09));
        k.rotateY(r.range(-0.1, 0.1));
        k.translate(u + w / 2, y + h / 2, 0);
        P.push(k);
        u += w;
      }
      y += h;
    }
    const x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2;
    for (const p of P) C.push(p.rotateY(an).translate(x, 0, z));
    world.seg(a, b, -5, 1.4, false);
  });

  // бордюрные островки у торгового центра
  for (const [x, z] of EXTRA.islets) {
    put(
      C,
      [
        box(1.7, 0.2, 0.14, 0, 0.08, 0.78, '#a5a29a'),
        box(1.7, 0.2, 0.14, 0, 0.08, -0.78, '#a5a29a'),
        box(0.14, 0.2, 1.7, 0.78, 0.08, 0, '#a5a29a'),
        box(0.14, 0.2, 1.7, -0.78, 0.08, 0, '#a5a29a'),
        box(1.5, 0.08, 1.5, 0, 0.06, 0, '#54603a'),
      ],
      x,
      z,
      -0.555,
    );
  }

  // Вазоны у подъездов. Сухие стебли остаются зимой, листву объединяем для всех вазонов.
  const green = [];
  const pot = (x, z, a) => {
    const rim = '#a59c92',
      body = [box(0.62, 0.32, 0.42, 0, 0.16, 0, rim), box(0.54, 0.02, 0.34, 0, 0.326, 0, '#33291f')];
    for (const sign of [-1, 1]) {
      body.push(
        box(0.62, 0.065, 0.04, 0, 0.3525, sign * 0.19, rim),
        box(0.04, 0.065, 0.34, sign * 0.29, 0.3525, 0, rim),
      );
    }
    put(L, body, x, z, a);
    const dry = [], leaves = [];
    for (let i = 0; i < 16; i++) {
      const q = r() * 6.28, h = r.range(0.2, 0.42), d = r.range(0.05, 0.24);
      const tint = r.pick(['#4d6e33', '#789448', '#48592e']), c = Math.cos(q), s = Math.sin(q);
      const base = [c * d * 0.48, 0.33, s * d * 0.37], mid = [c * d * 0.69, 0.33 + h * 0.41, s * d * 0.62];
      const end = [c * d + s * 0.033, 0.33 + h * 0.74, s * d - c * 0.036];
      dry.push(rod(base, mid, 0.005, '#735133', 0.0036, 3), rod(mid, end, 0.0036, '#946c42', 0.0014, 3));
      if (i % 3 === 0) {
        dry.push(rod(mid, [c * d - s * 0.067, 0.33 + h * 0.61, s * d + c * 0.042], 0.003, '#826749', 0.0016, 3));
      }
      const g = new THREE.PlaneGeometry(1, 1, 1, 4), p = g.attributes.position;
      for (let j = 0; j < p.count; j++) {
        const t = p.getY(j) + 0.5, edge = p.getX(j) * (0.007 + 0.066 * Math.sin(t * Math.PI));
        const l = d * t * 1.14;
        p.setXYZ(
          j,
          base[0] + c * l - s * edge,
          base[1] + h * (1.45 * t - 0.66 * t ** 3) + edge * 0.3,
          base[2] + s * l + c * edge,
        );
      }
      g.computeVertexNormals();
      leaves.push(paint(g, tint));
    }
    put(C, dry, x, z, a);
    put(green, leaves, x, z, a);
    world.circle(x, z, 0.26);
  };
  const potLeaves = () => {
    if (!green.length) return;
    const m = new THREE.MeshStandardMaterial({ roughness: 0.88, vertexColors: true, side: THREE.DoubleSide });
    const leaves = new THREE.Mesh(merge(green), m);
    leaves.castShadow = leaves.receiveShadow = true;
    scene.add(leaves);
    S.on((q) => {
      leaves.visible = !q.win;
      m.color.set(q.fall ? '#ffae62' : '#ffffff');
    });
  };
  for (const [A, m] of [[L, M.prop], [C, M.bare]]) {
    A.flushTo = () => {
      if (!A.length) return;
      const q = new THREE.Mesh(merge(A), m);
      q.castShadow = q.receiveShadow = true;
      scene.add(q);
    };
  }
  // задняя сторона жёлтого дома: высокие крыльца магазинчиков и ограждение вдоль газона
  let shopNo = 0;
  const porchAt = [];
  const back = (w, p, q) => {
    const Ln = Math.hypot(q[0] - p[0], q[1] - p[1]),
      ux = (q[0] - p[0]) / Ln,
      uz = (q[1] - p[1]) / Ln,
      at = (s, n) => [p[0] + ux * s - uz * n, p[1] + uz * s + ux * n];
    // парапет: стойки и две трубы, с проходами там, где подходят дорожки
    const N = 7.6, steel = '#a7a9a8', n = Math.floor((Ln - 2) / 2);
    let a = null;
    for (let k = 0; k <= n; k++) {
      const [x, z] = at(1 + k * 2, N), free = G.roadAt(x, z) < 0.2 && G.walkAt(x, z) < 0.45;
      if (!free) {
        a = null;
        continue;
      }
      const h = G.height(x, z);
      L.push(rod([x, h - 0.1, z], [x, h + 0.95, z], 0.028, steel));
      if (a) {
        for (const y of [0.93, 0.5]) L.push(rod([a[0], a[2] + y, a[1]], [x, h + y, z], y > 0.6 ? 0.026 : 0.018, steel));
        world.seg([a[0], a[1]], [x, z], -5, 0.85, false);
      }
      a = [x, z, h];
    }
    const doors = w.bays.filter((b) => b.k === 'w2' && b.s > 8 && b.s < Ln - 8);
    doors.filter((_, i) => i % 2 === 0 || doors.length < 3).slice(0, 3).forEach((b) => {
      const c = b.s + 1.5 * b.sc,
        m = w.at(c, 0),
        H = 1.15,
        cream = '#b9ae97',
        blue = '#8398a6',
        P = [],
        Q = [],
        sg = shopNo++ % 3,
        S = (x0, z0, x1, z1, y0, y1, cam = false) => world.seg(at(c + x0, z0), at(c + x1, z1), y0, y1, cam);
      P.push(
        box(2.7, H, 2.2, 0.05, H / 2, 1.1, blue),
        box(2.76, 0.07, 2.26, 0.05, H, 1.13, '#8f8c84'),
        box(2.75, 2.62, 0.1, 0.05, H + 1.31, 0.07, cream),
      );
      Q.push(
        box(1.06, 2.12, 0.06, 0.1, H + 1.06, 0.14, '#2b2622'),
        box(0.94, 2.04, 0.05, 0.1, H + 1.02, 0.17, ['#221d1a', '#3b2f27', '#23282d'][sg]),
        box(0.03, 0.18, 0.07, 0.46, H + 1.0, 0.22, '#a9a7a0'),
        box(0.34, 0.62, 0.03, -0.78, H + 1.6, 0.14, ['#1f5b48', '#6b2f63', '#2d4f86'][sg]),
        box(0.28, 0.02, 0.035, -0.78, H + 1.72, 0.145, '#cfd3cc'),
      );
      for (let k = 0; k < 5; k++) Q.push(box(0.24, 0.012, 0.035, -0.78, H + 1.62 - k * 0.07, 0.145, '#aeb8b0'));
      // боковая стенка с квадратными дырками со стороны лоджии и столб
      const holes = [
          [0.5, 1.95, 0.34, 0.24],
          [1.15, 1.72, 0.3, 0.34],
          [0.55, 1.28, 0.3, 0.44],
          [1.25, 1.02, 0.36, 0.24],
          [0.6, 0.68, 0.42, 0.28],
          [1.35, 0.45, 0.26, 0.36],
        ],
        xs = -1.3,
        D0 = 0.12,
        D1 = 2.18; // [z, y, ширина, высота]
      {
        const zs = [...new Set([D0, D1, ...holes.flatMap(([z, , e]) => [z - e / 2 + 0.2, z + e / 2 + 0.2])])].sort((
            u,
            v,
          ) => u - v
          ),
          ys = [...new Set([0, 2.55, ...holes.flatMap(([, y, , e]) => [y - e / 2, y + e / 2])])].sort((u, v) => u - v);
        for (let i = 0; i < zs.length - 1; i++) {
          let y0 = null;
          for (let j = 0; j < ys.length; j++) {
            const zc = (zs[i] + zs[i + 1]) / 2,
              yc = j < ys.length - 1 ? (ys[j] + ys[j + 1]) / 2 : 99,
              hole = j === ys.length - 1 ||
                holes.some(([z, y, e, f]) => Math.abs(zc - z - 0.2) < e / 2 && Math.abs(yc - y) < f / 2);
            if (!hole && y0 === null) y0 = ys[j];
            if (hole && y0 !== null) {
              P.push(box(0.16, ys[j] - y0, zs[i + 1] - zs[i], xs + 0.05, H + (y0 + ys[j]) / 2, zc, cream));
              y0 = null;
            }
          }
        }
      }
      // козырёк с рёбрами
      P.push(box(3.0, 0.14, 2.6, 0.1, H + 2.66, 1.28, '#a59d8c'));
      for (let k = 0; k < 22; k++) P.push(box(0.075, 0.24, 0.05, -1.33 + k * 0.136, H + 2.64, 2.59, '#aba290'));
      for (let k = 0; k < 18; k++) P.push(box(0.05, 0.24, 0.075, 1.61, H + 2.64, 0.1 + k * 0.146, '#aba290'));
      Q.push(
        box(0.06, 0.34, 0.62, xs - 0.05, H + 2.1, 2.5, ['#1f7a5a', '#7a3f8c', '#2f5ea0'][sg]),
        box(0.066, 0.05, 0.5, xs - 0.05, H + 2.16, 2.5, '#d5dad6'),
        box(0.066, 0.035, 0.38, xs - 0.05, H + 2.04, 2.5, '#c3cac5'),
        box(0.16, 0.12, 0.2, 0.95, H + 2.35, 0.24, '#24302c'),
      );
      // ступени вдоль стены и зелёные перила
      const n1 = 7, gr = '#2f5a41', z0 = 0.3, z1 = 1.5;
      for (let k = 0; k < n1; k++) {
        const x = 1.4 + (k + 0.5) * 0.3, y = H * (1 - (k + 1) / (n1 + 1));
        P.push(box(0.34, 0.12, z1 - z0, x, y - 0.06, (z0 + z1) / 2, '#8d8a82'));
        world.surf([[x - 0.17, z0], [x + 0.17, z0], [x + 0.17, z1], [x - 0.17, z1]].map(([u, v]) => at(c + u, v)), y);
      }
      for (const z of [z0 + 0.06, z1 - 0.06]) {
        P.push(box(2.36, 0.2, 0.1, 2.44, H / 2 - 0.02, z, '#7d7a73', 0, 0, -Math.atan2(H * 0.86, 2.1)));
      }
      Q.push(
        rod([1.42, H + 0.92, z1], [3.5, 1.05, z1], 0.022, gr),
        rod([1.42, H + 0.92, z1], [1.42, H + 0.92, 2.12], 0.022, gr),
        rod([-1.2, H + 0.92, 2.12], [1.42, H + 0.92, 2.12], 0.022, gr),
      );
      for (let k = 0; k <= 11; k++) {
        const t = k / 11, x = 1.42 + 2.08 * t, y = H + (0.14 - H) * t;
        Q.push(rod([x, y, z1], [x, y + 0.92, z1], 0.012, gr, 0.012, 5));
      }
      for (let k = 0; k <= 15; k++) {
        const x = -1.12 + k * 0.169;
        Q.push(rod([x, H, 2.12], [x, H + 0.92, 2.12], 0.01, gr, 0.01, 5));
      }
      for (let k = 1; k <= 3; k++) {
        Q.push(rod([1.42, H, z1 + k * 0.155], [1.42, H + 0.92, z1 + k * 0.155], 0.01, gr, 0.01, 5));
      }
      for (const g of P) C.push(g.applyMatrix4(m));
      for (const g of Q) L.push(g.applyMatrix4(m));
      world.surf([[-1.32, 0], [1.42, 0], [1.42, 2.22], [-1.32, 2.22]].map(([u, v]) => at(c + u, v)), H + 0.035);
      porchAt.push([...at(c + 0.1, 1.0), H + 0.035]);
      S(-1.32, 0, -1.32, 2.2, -5, H + 2.4, true);
      S(-1.32, 2.2, 1.42, 2.2, -5, H + 0.9);
      S(1.42, z1, 1.42, 2.2, -5, H + 0.9);
      S(1.42, z1, 3.5, z1, -5, H + 0.6);
      S(1.42, z0, 3.5, z0, -5, H - 0.1);
      S(1.42, z0, 1.42, 0, -5, H + 0.9);
    });
  };
  return {
    pot,
    back,
    porchAt,
    done: () => {
      L.flushTo();
      C.flushTo();
      potLeaves();
    },
  };
}
