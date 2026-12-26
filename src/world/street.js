import * as THREE from 'three';
import { box, canvas, merge, paint, rng, rod, tex } from '../core/utils.js';
import { EXTRA } from '../core/config.js';
import { S } from '../core/seasons.js';

// Большая улица: разметка, зебры, остановка, столбы с проводами. И всё, что написано на стенах.
const len = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const pic = (w, h, bg, draw) => {
  const [c, g] = canvas(w, h);
  if (bg) {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
  }
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  draw(g, w, h);
  return tex(c, { repeat: false });
};

// ── баллончик: линия с мягким краем, подтёки, туман вокруг ──
function spray(g, r, pts, w, col, drip = 0.12) {
  g.lineCap = g.lineJoin = 'round';
  g.strokeStyle = col;
  for (const [k, a] of [[1.9, 0.07], [1.45, 0.13], [1, 0.9]]) {
    g.globalAlpha = a;
    g.lineWidth = w * k;
    g.beginPath();
    pts.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p)));
    g.stroke();
  }
  for (const p of pts) {
    if (r() < drip) {
      g.globalAlpha = 0.8;
      g.lineWidth = w * 0.24;
      g.beginPath();
      g.moveTo(...p);
      g.lineTo(p[0], p[1] + r.range(20, 90));
      g.stroke();
    }
  }
  g.globalAlpha = 1;
}
function words(g, r, t, x, y, size, col, o = {}) { // буквы руками: каждая чуть кривая
  g.save();
  g.translate(x, y);
  g.rotate(o.a || 0);
  g.font = `${o.w || 800} ${size}px ${o.f || '"Marker Felt", "Chalkboard SE", "Comic Sans MS", Arial'}`;
  g.textAlign = 'left';
  g.textBaseline = 'alphabetic';
  g.lineJoin = 'round';
  let W = 0;
  for (const c of t) W += g.measureText(c).width * 0.97;
  let q = -W / 2;
  for (const c of t) {
    const w = g.measureText(c).width;
    g.save();
    g.translate(q + w / 2, r.range(-0.05, 0.05) * size);
    g.rotate(r.range(-0.07, 0.07));
    if (o.out) {
      g.strokeStyle = o.out;
      g.lineWidth = size * 0.2;
      g.strokeText(c, -w / 2, 0);
    }
    g.globalAlpha = 0.14;
    g.strokeStyle = col;
    g.lineWidth = size * 0.12;
    g.strokeText(c, -w / 2, 0);
    g.globalAlpha = 1;
    g.fillStyle = col;
    g.fillText(c, -w / 2, 0);
    if (o.hi) {
      g.fillStyle = o.hi;
      g.globalAlpha = 0.45;
      g.fillText(c, -w / 2 - size * 0.02, -size * 0.03);
      g.globalAlpha = 1;
    }
    if (r() < (o.drip ?? 0.3)) {
      g.fillStyle = col;
      g.globalAlpha = 0.85;
      g.fillRect(r.range(-0.2, 0.2) * w, -2, size * 0.035, r.range(0.15, 0.6) * size);
    }
    g.restore();
    q += w * 0.97;
  }
  g.restore();
}
const heart = (g, r, x, y, s, col) => {
  const P = [];
  for (let i = 0; i <= 26; i++) {
    const t = (i / 26) * 6.283;
    P.push([
      x + s * 0.0625 * 16 * Math.sin(t) ** 3,
      y - s * 0.0625 * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)),
    ]);
  }
  spray(g, r, P, s * 0.13, col, 0.05);
};
const star = (g, r, x, y, s, col) =>
  spray(
    g,
    r,
    [0, 2, 4, 1, 3, 0].map((k) => [x + Math.sin(k * 1.2566) * s, y - Math.cos(k * 1.2566) * s]),
    s * 0.14,
    col,
    0.08,
  );
const TAGS = { // прозрачные надписи, их клеим на готовые стены
  tsoi: [1024, 300, (g, r) => {
    words(g, r, 'ЦОЙ ЖИВ', 470, 200, 170, '#15161a', { w: 900 });
    star(g, r, 910, 140, 62, '#8c1f1b');
  }],
  love: [900, 260, (g, r) => {
    words(g, r, 'СВЕТА + ДИМА', 350, 160, 92, '#7a2130');
    words(g, r, '=', 700, 160, 90, '#7a2130');
    heart(g, r, 790, 130, 62, '#a3202c');
  }],
  punk: [900, 260, (g, r) => {
    words(g, r, 'ПАНКИ ХОЙ!', 440, 170, 130, '#1d2c4a');
  }],
  rave: [900, 260, (g, r) => {
    words(g, r, 'RAVE 96', 440, 175, 150, '#2c6a3c', { f: '"Arial Black", Impact, Arial', out: 'rgba(12,16,14,.9)' });
  }],
  king: [700, 260, (g, r) => {
    words(g, r, 'тут был Вася', 350, 150, 96, '#1a1b1e');
    spray(g, r, [[150, 190], [380, 205], [560, 185]], 9, '#1a1b1e');
  }],
  kino: [700, 300, (g, r) => {
    words(g, r, 'КИНО', 340, 210, 190, '#e6e4de', { f: 'Impact, "Arial Black", Arial', out: '#17181b' });
  }],
  metal: [800, 260, (g, r) => {
    words(g, r, 'HEAVY METAL', 400, 165, 108, '#17181b', { f: 'Impact, "Arial Black", Arial' });
    spray(g, r, [[60, 200], [250, 215], [520, 205], [740, 222]], 8, '#17181b');
  }],
  tag1: [500, 300, (g, r) => {
    spray(
      g,
      r,
      [
        [60, 220],
        [90, 90],
        [140, 200],
        [190, 80],
        [215, 210],
        [270, 120],
        [330, 190],
        [310, 110],
        [390, 90],
        [440, 200],
        [60, 240],
        [450, 236],
      ],
      15,
      '#1c1d22',
      0.25,
    );
  }],
  tag2: [500, 300, (g, r) => {
    spray(
      g,
      r,
      [[70, 100], [160, 80], [120, 220], [200, 150], [260, 215], [255, 95], [340, 210], [360, 90], [430, 130], [
        350,
        160,
      ], [440, 225]],
      17,
      '#7b2130',
      0.25,
    );
    star(g, r, 440, 60, 28, '#7b2130');
  }],
};
const cache = {},
  decalM = (k) => (cache[k] ||= (() => {
    const [w, h, f] = TAGS[k], t = pic(w, h, null, (g) => f(g, rng(k.length * 77 + w)));
    return {
      w,
      h,
      m: new THREE.MeshStandardMaterial({
        map: t,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
        roughness: 0.7,
      }),
    };
  })());
// надпись на стене: точка, куда смотрит нормаль, ширина в метрах
export function tagOn(scene, k, x, y, z, nx, nz, W, a = 0) {
  const q = decalM(k), m = new THREE.Mesh(new THREE.PlaneGeometry(W, (W * q.h) / q.w).rotateZ(a), q.m);
  m.position.set(x + nx * 0.02, y, z + nz * 0.02);
  m.rotation.y = Math.atan2(nx, nz);
  m.receiveShadow = true;
  scene.add(m);
  return m;
}

// большая стена с граффити, четыре куска
function mural(k) {
  return pic(2048, 512, '#8f8c86', (g, W, H) => {
    const r = rng(900 + k);
    for (let i = 0; i < 500; i++) {
      g.fillStyle = `rgba(${r() < 0.5 ? '40,38,34' : '210,206,198'},${r.range(0.02, 0.1)})`;
      g.fillRect(r() * W, r() * H, r.range(4, 120), r.range(2, 40));
    }
    for (let x = 0; x <= W; x += 512) {
      g.fillStyle = 'rgba(30,28,26,.8)';
      g.fillRect(x - 3, 0, 6, H);
    }
    const big = (t, x, y, s, c0, c1, out) => {
      const q = g.createLinearGradient(0, -s * 0.8, 0, 0);
      q.addColorStop(0, c0);
      q.addColorStop(1, c1);
      for (const [dx, dy] of [[14, 14], [7, 7]]) {
        words(g, rng(5 + k), t, x + dx, y + dy, s, '#101114', {
          f: '"Arial Black", Impact, Arial',
          out: '#101114',
          drip: 0,
        });
      }
      words(g, rng(5 + k), t, x, y, s, q, {
        f: '"Arial Black", Impact, Arial',
        out,
        hi: 'rgba(255,255,255,.5)',
        drip: 0.2,
      });
    };
    const cloud = (c, x, y, w, h) => {
      g.fillStyle = c;
      for (let i = 0; i < 26; i++) {
        g.globalAlpha = 0.5;
        g.beginPath();
        g.arc(x + r.range(-w, w), y + r.range(-h, h), r.range(40, 95), 0, 7);
        g.fill();
      }
      g.globalAlpha = 1;
    };
    if (k === 0) {
      cloud('#3a5f8a', 620, 270, 460, 90);
      big('РАЙОН', 620, 370, 300, '#f0c33c', '#d2552a', '#f2efe6');
      star(g, r, 1180, 130, 70, '#f2efe6');
      words(g, r, 'ЦОЙ ЖИВ', 1610, 230, 150, '#17181b');
      words(g, r, 'мы ждём перемен', 1610, 350, 78, '#17181b');
    }
    if (k === 1) {
      cloud('#7d3560', 1300, 260, 500, 90);
      big('90-е', 1320, 380, 330, '#7fd0c8', '#2a6f96', '#f2efe6');
      words(g, r, 'ПАНКИ ХОЙ', 420, 220, 140, '#7a1f22');
      words(g, r, 'RAP это жизнь', 420, 380, 88, '#1d2c4a');
      heart(g, r, 1890, 170, 84, '#b3202c');
    }
    if (k === 2) {
      cloud('#3d6b3a', 560, 260, 420, 90);
      big('БРАТВА', 600, 370, 250, '#e8e6e0', '#8fa0ad', '#17181b');
      words(g, r, 'СВЕТА + ДИМА = ЛЮБОВЬ', 1530, 210, 84, '#8c2036');
      words(g, r, 'здесь был Витёк', 1560, 360, 92, '#26272b');
    }
    if (k === 3) {
      g.fillStyle = '#c9c6bd';
      for (const [x, y, w, h] of [[80, 120, 420, 260], [1500, 60, 460, 380]]) {
        g.globalAlpha = 0.85;
        g.fillRect(x, y, w, h);
      }
      g.globalAlpha = 1;
      big('HIP-HOP', 1010, 360, 230, '#e58ab0', '#7b3f96', '#f2efe6');
      words(g, r, 'НЕ СОРИТЬ', 290, 280, 74, '#8a2a22', { f: 'Arial' });
      const e = [1730, 240];
      g.fillStyle = '#e8c23a';
      g.beginPath();
      g.arc(...e, 130, 0, 7);
      g.fill();
      g.lineWidth = 12;
      g.strokeStyle = '#17181b';
      g.stroke();
      g.fillStyle = '#17181b';
      for (const s of [-46, 46]) {
        g.beginPath();
        g.ellipse(e[0] + s, e[1] - 34, 14, 26, 0, 0, 7);
        g.fill();
      }
      g.beginPath();
      g.arc(e[0], e[1] + 8, 76, 0.15, 2.99);
      g.stroke();
    }
    for (let i = 0; i < 40; i++) {
      const x = r() * W, q = g.createLinearGradient(0, 0, 0, H);
      q.addColorStop(0, 'rgba(30,28,26,.4)');
      q.addColorStop(1, 'rgba(30,28,26,0)');
      g.fillStyle = q;
      g.fillRect(x, 0, r.range(2, 12), r.range(80, H));
    }
    const q = g.createLinearGradient(0, H - 90, 0, H);
    q.addColorStop(0, 'rgba(38,36,30,0)');
    q.addColorStop(1, 'rgba(38,36,30,.75)');
    g.fillStyle = q;
    g.fillRect(0, H - 90, W, 90);
  });
}

export function buildStreet(scene, D, M, world, G, near) {
  const r = rng(4141), out = {};
  // ── разметка ──
  const Q = { w: [], y: [] },
    quad = (k, x, z, a, w, l) => {
      const c = Math.cos(a),
        s = Math.sin(a),
        P = [[-l / 2, -w / 2], [l / 2, -w / 2], [l / 2, w / 2], [-l / 2, w / 2]].map((
          [u, v],
        ) => [x + u * c - v * s, 0.022, z + u * s + v * c]);
      for (const i of [0, 2, 1, 0, 3, 2]) Q[k].push(...P[i]);
    }; // a: угол вдоль улицы
  const big = D.roads.filter((q) => q.k === 'secondary'),
    dirAt = (x, z) => {
      let b = [1e9];
      for (const q of big) {
        for (let i = 1; i < q.p.length; i++) {
          const A = q.p[i - 1],
            B = q.p[i],
            L = len(A, B),
            t = Math.max(0, Math.min(1, ((x - A[0]) * (B[0] - A[0]) + (z - A[1]) * (B[1] - A[1])) / L / L)),
            px = A[0] + (B[0] - A[0]) * t,
            pz = A[1] + (B[1] - A[1]) * t,
            d = Math.hypot(px - x, pz - z);
          if (d < b[0]) b = [d, px, pz, Math.atan2(B[1] - A[1], B[0] - A[0])];
        }
      }
      return b;
    };
  const Z = EXTRA.zebras.map(([x, z, h]) => {
      const [, px, pz, a] = dirAt(x, z);
      return { x: px, z: pz, a, h };
    }),
    clear = (x, z, d) =>
      !Z.some((q) =>
        Math.abs((x - q.x) * Math.cos(q.a) + (z - q.z) * Math.sin(q.a)) < d && Math.hypot(x - q.x, z - q.z) < 14
      );
  const along = (P, off, step, on, w, k = 'w', gap = 3.6) => {
    let s = 0;
    for (let i = 1; i < P.length; i++) {
      const A = P[i - 1],
        B = P[i],
        L = len(A, B),
        u = [(B[0] - A[0]) / L, (B[1] - A[1]) / L],
        a = Math.atan2(u[1], u[0]);
      while (s < L) {
        const x = A[0] + u[0] * s - u[1] * off, z = A[1] + u[1] * s + u[0] * off;
        if (Math.hypot(x, z) < 292 && clear(x, z, gap)) quad(k, x, z, a, w, on);
        s += step;
      }
      s -= L;
    }
  };
  const chain = big.slice().sort((a, b) => a.p[0][0] - b.p[0][0]).flatMap((q) => q.p).filter((p, i, L) =>
    !i || len(p, L[i - 1]) > 0.5
  );
  for (const o of [-0.16, 0.16]) along(chain, o, 1.98, 2.0, 0.13);
  for (const o of [-3.6, 3.6]) along(chain, o, 6, 2.4, 0.13);
  for (const o of [-6.75, 6.75]) along(chain, o, 1.98, 2.0, 0.1);
  for (const q of D.roads) if (q.k === 'residential') along(q.p, 0, 4.4, 1.3, 0.12);
  for (const q of Z) {
    const n = Math.floor((q.h * 2) / 0.62);
    for (let i = 0; i < n; i++) {
      const o = -q.h + 0.31 + i * 0.62;
      quad(i % 2 ? 'y' : 'w', q.x - Math.sin(q.a) * o, q.z + Math.cos(q.a) * o, q.a, 0.5, 4);
    }
    for (const s of [-1, 1]) {
      quad(
        'w',
        q.x + Math.cos(q.a) * 5.2 * s - Math.sin(q.a) * 3.6 * s,
        q.z + Math.sin(q.a) * 5.2 * s + Math.cos(q.a) * 3.6 * s,
        q.a,
        6.4,
        0.35,
      );
    }
  }
  // жёлтый зигзаг у остановок
  for (const [sx, sz] of [EXTRA.stop, EXTRA.stop2]) {
    const dz = dirAt(sx, sz),
      side = Math.sign((sx - dz[1]) * -Math.sin(dz[3]) + (sz - dz[2]) * Math.cos(dz[3])) || 1;
    let last = null;
    for (let i = 0; i <= 14; i++) {
      const u = -9 + i * 1.4,
        o = side * (i % 2 ? 4.3 : 6.2),
        p = [dz[1] + Math.cos(dz[3]) * u - Math.sin(dz[3]) * o, dz[2] + Math.sin(dz[3]) * u + Math.cos(dz[3]) * o];
      if (last) {
        quad(
          'y',
          (p[0] + last[0]) / 2,
          (p[1] + last[1]) / 2,
          Math.atan2(p[1] - last[1], p[0] - last[0]),
          0.13,
          len(p, last) + 0.1,
        );
      }
      last = p;
    }
  }
  for (const [k, c] of [['w', '#d9d9d4'], ['y', '#c9a236']]) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(Q[k], 3));
    g.computeVertexNormals();
    const m = new THREE.MeshStandardMaterial({
      color: c,
      roughness: 0.8,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -40,
    });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uWin: S.win });
      s.vertexShader = 'varying vec3 vR;\n' +
        s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvR = position;');
      s.fragmentShader =
        'varying vec3 vR; uniform float uWin; float hR(vec2 p) { return fract(sin(dot(p, vec2(12.98, 78.23))) * 4375.5); } float nR(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hR(i), hR(i + vec2(1, 0)), f.x), mix(hR(i + vec2(0, 1)), hR(i + 1.), f.x), f.y); }\n' +
        s.fragmentShader.replace(
          '#include <color_fragment>',
          '#include <color_fragment>\nfloat wr = nR(vR.xz * 9.) * .6 + nR(vR.xz * 31.) * .4, sw = nR(vR.xz * .5) * .6 + nR(vR.xz * 2.1) * .4; diffuseColor.a = mix(smoothstep(.18, .36, wr) * .92, smoothstep(.5, .68, sw) * .6 * smoothstep(.3, .5, wr), uWin); diffuseColor.rgb *= .8 + .25 * wr;',
        );
    };
    const e = new THREE.Mesh(g, m);
    e.receiveShadow = true;
    e.renderOrder = 1;
    scene.add(e);
  }

  // ── остановка: чёрная рама, тёмное стекло ──
  const L = [],
    put = (parts, x, z, a = 0, y = null) => {
      const h = y ?? G.height(x, z);
      for (const p of parts) L.push(p.rotateY(a).translate(x, h, z));
    };
  for (const [sx, sz, sa] of [EXTRA.stop, EXTRA.stop2]) {
    const k = '#1a1c1e',
      a = sa,
      w = 6,
      d = 1.7,
      P = [box(w + 0.5, 0.34, d + 0.3, 0, 2.62, 0, '#2f3336'), box(w + 0.2, 0.05, d, 0, 2.42, 0, '#5b6063')];
    for (const x of [-w / 2, -w / 6, w / 6, w / 2]) P.push(box(0.09, 2.45, 0.09, x, 1.22, -d / 2, k));
    for (const x of [-w / 2, w / 2]) {
      P.push(box(0.09, 2.45, 0.09, x, 1.22, d / 2 - 0.15, k), box(0.05, 0.06, d - 0.2, x, 0.3, -0.08, k));
    }
    P.push(box(w, 0.06, 0.06, 0, 0.3, -d / 2, k));
    for (let i = 0; i < 4; i++) P.push(box(3.6, 0.04, 0.09, -0.3, 0.48, -0.55 + i * 0.12, '#3a2f26'));
    for (const x of [-1.8, 0, 1.2]) P.push(box(0.06, 0.46, 0.4, x, 0.23, -0.38, k));
    P.push(
      box(0.42, 0.78, 0.42, -w / 2 - 0.7, 0.4, -0.2, '#4a3329'),
      box(0.46, 0.06, 0.46, -w / 2 - 0.7, 0.8, -0.2, k),
      box(w + 1.4, 0.14, d + 1.2, 0, 0.05, 0.2, '#8f8d86'),
    );
    put(P, sx, sz, a, 0.02);
    world.obb(sx - Math.sin(a) * d * 0.5, sz - Math.cos(a) * d * 0.5, w / 2, 0.08, a, 2.4);
    world.plats.push({ x: sx, z: sz, hx: w / 2 + 0.7, hz: d / 2 + 0.6, c: Math.cos(a), s: Math.sin(a), y: 0.14 });
    const gl = new THREE.MeshStandardMaterial({
        color: '#2b2a22',
        roughness: 0.08,
        metalness: 0.2,
        envMapIntensity: 1.3,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
      }),
      G0 = [
        new THREE.PlaneGeometry(w, 1.95).translate(0, 1.38, -d / 2),
        ...[-1, 1].map((s) =>
          new THREE.PlaneGeometry(d - 0.3, 1.95).rotateY(Math.PI / 2).translate((s * w) / 2, 1.38, -0.1)
        ),
      ];
    const e = new THREE.Mesh(merge(G0), gl);
    e.position.set(sx, 0.02, sz);
    e.rotation.y = a;
    e.renderOrder = 3;
    scene.add(e);
    const sign = new THREE.MeshBasicMaterial({
        color: '#c9c9c4',
        map: pic(1024, 60, '#2f3336', (g) => {
          g.fillStyle = '#e9e9e4';
          g.font = '700 40px "Helvetica Neue", Arial';
          g.fillText('Остановка', 240, 32);
          g.fillText('троллейбус 1, 2   автобус 35, 37', 740, 32);
        }),
      }),
      f = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.4, 0.3), sign);
    f.position.set(sx + Math.sin(a) * (d / 2 + 0.17), 2.64, sz + Math.cos(a) * (d / 2 + 0.17));
    f.rotation.y = a;
    scene.add(f);
    const ad = new THREE.Mesh(
      new THREE.PlaneGeometry(0.95, 1.35),
      new THREE.MeshStandardMaterial({
        roughness: 0.5,
        map: pic(380, 540, '#e4e2da', (g, W, H) => {
          g.fillStyle = '#23324a';
          g.fillRect(0, 0, W, 74);
          g.fillStyle = '#eee';
          g.font = '800 34px Arial';
          g.fillText('РАСПИСАНИЕ', W / 2, 38);
          g.fillStyle = '#333';
          g.font = '500 17px Arial';
          for (let y = 0; y < 17; y++) {
            g.fillText(String(5 + y).padStart(2, '0'), 40, 104 + y * 24);
            for (let x = 0; x < 6; x++) {
              g.fillText(String((x * 10 + y * 3) % 60).padStart(2, '0'), 95 + x * 46, 104 + y * 24);
            }
          }
        }),
      }),
    );
    ad.position.set(
      sx + Math.cos(a) * 2 - Math.sin(a) * (d / 2 - 0.05),
      1.5,
      sz - Math.sin(a) * 2 - Math.cos(a) * (d / 2 - 0.05),
    );
    ad.rotation.y = a;
    scene.add(ad);
  }

  // ── знаки перехода ──
  const walkT = pic(256, 256, '#c8d62e', (g) => {
      g.fillStyle = '#1f4e9c';
      g.fillRect(22, 22, 212, 212);
      g.fillStyle = '#eef0ee';
      g.beginPath();
      g.moveTo(128, 42);
      g.lineTo(222, 212);
      g.lineTo(34, 212);
      g.fill();
      g.strokeStyle = '#17181b';
      g.lineWidth = 13;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(134, 116);
      g.lineTo(124, 156);
      g.lineTo(150, 196);
      g.moveTo(124, 156);
      g.lineTo(100, 194);
      g.moveTo(134, 118);
      g.lineTo(160, 142);
      g.moveTo(132, 118);
      g.lineTo(104, 138);
      g.stroke();
      g.fillStyle = '#17181b';
      g.beginPath();
      g.arc(138, 94, 13, 0, 7);
      g.fill();
    }),
    walkM = new THREE.MeshStandardMaterial({ map: walkT, roughness: 0.4, side: THREE.DoubleSide });
  for (const q of Z) {
    for (const s of [-1, 1]) {
      const o = s * (q.h + 0.9),
        u = -s * 2.6,
        x = q.x - Math.sin(q.a) * o + Math.cos(q.a) * u,
        z = q.z + Math.cos(q.a) * o + Math.sin(q.a) * u;
      put([rod([0, 0, 0], [0, 2.9, 0], 0.035, '#8d9092')], x, z);
      world.circle(x, z, 0.08);
      const e = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.75), walkM);
      e.position.set(x, 2.6, z);
      e.rotation.y = Math.PI / 2 - q.a;
      e.translateZ(0.05);
      scene.add(e);
    }
  }

  // ── столбы с фонарями и троллейбусные провода ──
  {
    const P = [], wires = [];
    let s = 8;
    for (let i = 1; i < chain.length; i++) {
      const A = chain[i - 1], B = chain[i], Ln = len(A, B), u = [(B[0] - A[0]) / Ln, (B[1] - A[1]) / Ln];
      while (s < Ln) {
        const x = A[0] + u[0] * s, z = A[1] + u[1] * s;
        if (Math.hypot(x, z) < 294) P.push({ x, z, u });
        s += 27;
      }
      s -= Ln;
    }
    const H = 8.6, Y = 5.9;
    let prev = null;
    for (const p of P) {
      const pt = (o, y) => [p.x - p.u[1] * o, y, p.z + p.u[0] * o];
      for (const k of [-1, 1]) {
        const b = pt(8.1 * k, 0), t = pt(8.1 * k, H);
        if (near(b[0], b[2]) < 1) continue;
        L.push(
          rod(b, t, 0.15, '#8f8f8a', 0.1, 9),
          rod([t[0], H - 0.1, t[2]], pt(5.9 * k, H + 0.55), 0.045, '#8f8f8a'),
          box(0.62, 0.13, 0.26, 0, 0, 0, '#3a3d40', 0, -Math.atan2(p.u[0] * -k, p.u[1] * k)).translate(
            ...pt(5.7 * k, H + 0.56),
          ),
          rod(pt(8.1 * k, 6.7), pt(0, 6.35), 0.012, '#1c1d1f', 0.012, 4),
        );
        world.circle(b[0], b[2], 0.17);
      }
      if (prev) {
        for (const o of [-3.9, -3.3, 3.3, 3.9]) {
          wires.push(rod([prev.x - prev.u[1] * o, Y, prev.z + prev.u[0] * o], pt(o, Y), 0.014, '#17181a', 0.014, 4));
        }
      }
      prev = p;
    }
    L.push(...wires);
  }

  // ── контейнерная площадка под зелёным навесом ──
  {
    const x0 = -66.5,
      z0 = -8.5,
      a = 0.95,
      gn = '#3f7a4c',
      P = [box(6.4, 0.08, 2.4, 0, 0.04, 0, '#8f8d86'), box(6.8, 0.06, 2.9, 0, 2.15, 0, '#5d8f66', 0.09)];
    for (const [x, z] of [[-3.1, -1.1], [3.1, -1.1], [-3.1, 1.1], [3.1, 1.1], [0.6, 1.1]]) {
      P.push(box(0.07, 2.1, 0.07, x, 1.05, z, '#2d5a38'));
    }
    for (let i = 0; i < 40; i++) P.push(box(0.1, 1.5, 0.03, -3.05 + i * 0.157, 0.9, -1.12, i % 2 ? gn : '#376d43'));
    for (let i = 0; i < 16; i++) P.push(box(0.1, 1.5, 0.03, 0.65 + i * 0.157, 0.9, 1.12, i % 2 ? gn : '#376d43'));
    for (const s of [-1, 1]) {
      for (let i = 0; i < 14; i++) {
        P.push(box(0.03, 1.5, 0.1, s * 3.1, 0.9, -1.05 + i * 0.157, i % 2 ? gn : '#376d43'));
      }
    }
    for (const [i, c] of ['#35393c', '#35393c', '#b9a033', '#35393c'].entries()) {
      const x = -2.4 + i * 1.25;
      P.push(
        box(1.05, 0.95, 0.75, x, 0.68, -0.45, c),
        box(1.12, 0.12, 0.82, x, 1.2, -0.45, c, 0.08),
        box(1.1, 0.05, 0.06, x, 1.02, -0.04, '#1c1e20'),
      );
      for (const k of [-0.42, 0.42]) {
        P.push(
          paint(
            new THREE.CylinderGeometry(0.09, 0.09, 0.06, 12).rotateZ(Math.PI / 2).translate(x + k, 0.12, -0.18),
            '#151515',
          ),
        );
      }
    }
    P.push(
      box(1.05, 0.95, 0.75, -4.6, 0.7, 0.9, '#35393c', 0, 0.4),
      box(1.12, 0.12, 0.82, -4.6, 1.22, 0.9, '#2c3033', 0.05, 0.4),
      box(1.4, 0.7, 0.06, 1.8, 0.5, 0.95, '#a08a66', 0.25),
      box(0.9, 0.5, 0.5, 2.2, 0.3, 0.3, '#6a5a44'),
    );
    put(P, x0, z0, a);
    world.obb(x0, z0, 3.2, 0.9, a, 2);
  }

  // ── стена с граффити за магазином ──
  {
    const murals = [];
    let best = null;
    for (const [a, b] of [[[-60, 150], [4, 178]], [[-74, 146], [-14, 160]], [[-46, 148], [6, 176]]]) {
      for (let o = 2; o < 34; o += 1) {
        const l = len(a, b), n = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l];
        let bad = 0;
        for (let k = 0; k <= 20; k++) {
          const x = a[0] + ((b[0] - a[0]) * k) / 20 + n[0] * o, z = a[1] + ((b[1] - a[1]) * k) / 20 + n[1] * o;
          bad += (G.roadAt(x, z) > 0.05) + (G.walkAt(x, z) > 0.25) * 0.4 + (near(x, z) < 1.5) * 3;
        }
        bad += o * 0.03;
        if (!best || bad < best.bad) {
          best = { bad, a, b, n, o, l };
        }
      }
    }
    const { a, b, n, o, l } = best,
      u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l],
      N = Math.floor(l / 10),
      rot = -Math.atan2(u[1], u[0]);
    out.wall = { a: [a[0] + n[0] * o, a[1] + n[1] * o], u, n, l, N, bad: best.bad };
    for (let i = 0; i < N; i++) {
      const s = 5 + i * 10, x = a[0] + u[0] * s + n[0] * o, z = a[1] + u[1] * s + n[1] * o;
      if (
        G.roadAt(x, z) > 0.1 || G.roadAt(x - u[0] * 4, z - u[1] * 4) > 0.1 || G.roadAt(x + u[0] * 4, z + u[1] * 4) > 0.1
      ) continue;
      put(
        [
          box(9.96, 2.6, 0.22, 0, 1.25, 0, '#a09d96'),
          box(10, 0.12, 0.34, 0, 2.6, 0, '#8d8a84'),
          box(0.34, 2.8, 0.36, -5, 1.35, 0, '#8d8a84'),
        ],
        x,
        z,
        rot,
      );
      world.seg([x - u[0] * 5, z - u[1] * 5], [x + u[0] * 5, z + u[1] * 5], -5, 2.6);
      for (const s1 of [-1, 1]) {
        const k = (i + (s1 > 0 ? 2 : 0)) % 4,
          e = new THREE.Mesh(
            new THREE.PlaneGeometry(9.9, 2.48),
            murals[k] ||= new THREE.MeshStandardMaterial({ map: mural(k), roughness: 0.9 }),
          );
        e.position.set(x + n[0] * 0.125 * s1, G.height(x, z) + 1.27, z + n[1] * 0.125 * s1);
        e.rotation.y = Math.atan2(n[0] * s1, n[1] * s1);
        e.receiveShadow = true;
        scene.add(e);
      }
    }
  }
  const m = new THREE.Mesh(merge(L), M.prop);
  m.castShadow = m.receiveShadow = true;
  scene.add(m);
  return out;
}
