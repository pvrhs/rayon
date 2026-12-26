import * as THREE from 'three';
import { HOME, LOOK, MOOD } from '../core/config.js';
import { box, canvas, merge, paint, rng, rod, tex } from '../core/utils.js';

const FH = LOOK.floorH;
// ковёр: красный, с медальоном
function rug() {
  const [c, g] = canvas(512, 320), r = rng(5);
  g.fillStyle = '#5a1c1a';
  g.fillRect(0, 0, 512, 320);
  for (const [k, col] of [[10, '#c2a070'], [16, '#231a24'], [44, '#8d6a48'], [50, '#6d211d']]) {
    g.fillStyle = col;
    g.fillRect(k, k, 512 - 2 * k, 320 - 2 * k);
  }
  for (let i = 0; i < 40; i++) {
    for (const y of [30, 290]) {
      g.fillStyle = i % 2 ? '#a98455' : '#8a2e27';
      g.beginPath();
      g.arc(24 + i * 12, y, 5, 0, 7);
      g.fill();
    }
  }
  for (let i = 0; i < 24; i++) {
    for (const x of [30, 482]) {
      g.fillStyle = i % 2 ? '#a98455' : '#8a2e27';
      g.beginPath();
      g.arc(x, 24 + i * 12, 5, 0, 7);
      g.fill();
    }
  }
  for (
    const [w, h, col] of [[170, 88, '#231a24'], [158, 80, '#b08a58'], [146, 72, '#7c2620'], [90, 46, '#231a24'], [
      80,
      40,
      '#a98455',
    ], [44, 24, '#5a1c1a']]
  ) {
    g.fillStyle = col;
    g.beginPath();
    for (let a = 0; a <= 64; a++) {
      const t = (a / 64) * 6.283, q = 1 + 0.08 * Math.cos(t * 16);
      g.lineTo(256 + Math.cos(t) * w * q, 160 + Math.sin(t) * h * q);
    }
    g.fill();
  }
  for (let i = 0; i < 420; i++) {
    const x = r.range(56, 456), y = r.range(56, 264);
    if (Math.hypot((x - 256) / 175, (y - 160) / 92) < 1) continue;
    g.fillStyle = r.pick(['#b08a58', '#231a24', '#8f6a4a', '#39433a']);
    g.fillRect(x, y, 4, 4);
  }
  for (let y = 0; y < 320; y += 2) {
    g.fillStyle = 'rgba(0,0,0,.09)';
    g.fillRect(0, y, 512, 1);
  }
  return tex(c, { repeat: false });
}

// Квартира. Те же локальные оси, что у подъезда; bays: окна фасада правее лестницы.
export function buildFlat(st, world, T, basis, bays) {
  const f = st.F(HOME.flatFloor - 1),
    x0 = st.X + 0.12,
    [A, B] = bays,
    x1 = A.e,
    x2 = B.e,
    Zf = -0.3,
    Zb = st.Z1,
    Zc = -5.75,
    Zk = -3.6,
    px = x1 - 1.05;
  const L = [], b = (w, h, d, x, y, z, c, rx, ry, rz) => L.push(box(w, h, d, x, f + y, z, c, rx, ry, rz));
  const H = 2.62,
    room = '#a39781',
    kit = '#9ea69a',
    hall = '#94866f',
    white = '#b9b6ac',
    wood = '#5b3d28',
    dark = '#3a2719';
  const wz = (xa, xb, z, c, y0 = 0, y1 = H) => b(xb - xa, y1 - y0, 0.08, (xa + xb) / 2, (y0 + y1) / 2, z, c),
    wx = (x, za, zb, c, y0 = 0, y1 = H) => b(0.08, y1 - y0, Math.abs(zb - za), x, (y0 + y1) / 2, (za + zb) / 2, c);
  // пол и потолок
  b(x2 - x0, 0.1, -Zb, (x0 + x2) / 2, -0.05, Zb / 2, '#6f4f34');
  b(x2 - x0, 0.06, -Zb, (x0 + x2) / 2, H + 0.03, Zb / 2, white);
  for (let x = x1 + 0.2; x < x2; x += 0.22) b(0.006, 0.004, 5.3, x, 0.002, -3.05, '#3f2b1c');
  // стены
  const win = [];
  for (const [q, xa, xb, c] of [[A, x0, x1, kit], [B, x1, x2, room]]) {
    const [wa, y0, wb, y1] = q.o;
    win.push([(wa + wb) / 2, f + (y0 + y1) / 2, -0.25]);
    wz(xa, wa, Zf, c);
    wz(wb, xb, Zf, c);
    wz(wa, wb, Zf, c, 0, y0);
    wz(wa, wb, Zf, c, y1, H);
    b(wb - wa + 0.16, 0.04, 0.34, (wa + wb) / 2, y0, Zf - 0.1, '#cfcdc6');
    for (const s of [wa, wb]) b(0.05, y1 - y0, 0.3, s, (y0 + y1) / 2, -0.16, '#c4c2ba');
    b(wb - wa, 0.05, 0.3, (wa + wb) / 2, y1, -0.16, '#c4c2ba');
    b(wb - wa, 0.52, 0.09, (wa + wb) / 2, 0.42, Zf - 0.12, '#c9c6bd');
    for (let k = 0; k < 11; k++) b(0.03, 0.5, 0.11, wa + ((k + 0.5) * (wb - wa)) / 11, 0.42, Zf - 0.13, '#aeaba2');
  }
  wx(x2, Zb, Zf, room);
  wx(x1, Zc, Zf, room);
  wz(px, x2, Zb, hall);
  wx(x0 - 0.04, L0(), Zf, kit);
  function L0() {
    return Zk;
  }
  wz(x0, px, Zk, kit);
  wx(px, Zc, st.D0, hall);
  wx(px, st.D1, Zk, hall);
  wx(px, st.D0, st.D1, hall, 2.1);
  wx(px, Zb, Zc, hall);
  wz(px, x1, Zc, hall, 2.1);
  wz(x1, x1 + 0.35, Zc, hall);
  wz(x1 + 0.35, x1 + 1.3, Zc, hall, 2.1);
  wz(x1 + 1.3, x2, Zc, hall);
  for (const [xa, xb] of [[px, x1], [x1 + 0.35, x1 + 1.3]]) {
    for (const s of [xa, xb]) b(0.07, 2.12, 0.12, s, 1.06, Zc, '#c2beb2');
  }
  b(0.86, 2.0, 0.05, x1 + 1.36, 1.0, Zc + 0.46, '#c2beb2', 0, Math.PI / 2);
  for (const x of [x1 + 0.6, x2 - 0.9]) {
    b(0.92, 2.08, 0.04, x, 1.04, Zb + 0.06, '#6b4a30');
    b(0.8, 1.98, 0.05, x, 0.99, Zb + 0.07, '#b7b2a4');
    b(0.03, 0.12, 0.05, x + 0.32, 1.0, Zb + 0.12, '#a08a50');
  }
  // коридор: вешалка, полка, зеркало, обувь
  b(0.06, 0.12, 1.1, px + 0.08, 1.72, -6.35, wood);
  for (const [k, c] of [[0, '#23261f'], [1, '#4a4a34'], [2, '#161617']]) {
    b(0.18, 0.95, 0.32, px + 0.16, 1.25, -6.7 + k * 0.35, c);
  }
  b(0.9, 0.4, 0.32, x1 + 2.1, 0.2, Zc - 0.22, wood);
  b(0.5, 0.9, 0.02, x1 + 2.1, 1.45, Zc - 0.06, '#7f8b90');
  for (let k = 0; k < 4; k++) {
    b(0.1, 0.1, 0.28, x1 + 1.75 + k * 0.2, 0.46, Zc - 0.22, ['#111', '#3a2a1c', '#6d6d68', '#1c1f16'][k]);
  }
  // кухня
  b(0.6, 0.86, 1.9, x0 + 0.34, 0.43, -1.55, '#8f8468');
  b(0.64, 0.04, 1.95, x0 + 0.34, 0.88, -1.55, '#4a4540');
  b(0.34, 0.68, 1.9, x0 + 0.2, 1.75, -1.55, '#8f8468');
  for (const z of [-0.95, -1.55, -2.15]) {
    b(0.01, 0.7, 0.012, x0 + 0.65, 0.43, z - 0.3, '#443d2e');
    b(0.02, 0.1, 0.02, x0 + 0.66, 0.62, z, '#b3aea0');
    b(0.02, 0.1, 0.02, x0 + 0.38, 1.5, z, '#b3aea0');
  }
  b(0.46, 0.02, 0.4, x0 + 0.34, 0.905, -1.3, '#8d9294');
  b(0.6, 0.88, 0.55, x0 + 0.34, 0.44, -2.8, '#cfcdc6');
  for (const [x, z] of [[-0.14, -0.13], [0.14, -0.13], [-0.14, 0.13], [0.14, 0.13]]) {
    L.push(
      paint(new THREE.CylinderGeometry(0.075, 0.075, 0.02, 12).translate(x0 + 0.34 + x, f + 0.9, -2.8 + z), '#1a1a1a'),
    );
  }
  b(0.02, 0.4, 0.42, x0 + 0.65, 0.4, -2.8, '#23221f');
  L.push(
    paint(new THREE.SphereGeometry(0.11, 14, 10).scale(1, 0.85, 1).translate(x0 + 0.48, f + 1.0, -2.66), '#8b2f26'),
  );
  b(0.6, 1.62, 0.6, px - 0.36, 0.81, Zk + 0.36, '#d0cec7');
  b(0.61, 0.012, 0.61, px - 0.36, 1.12, Zk + 0.36, '#77756f');
  b(0.03, 0.3, 0.02, px - 0.58, 1.32, Zk + 0.67, '#8a8881');
  b(0.95, 0.04, 0.66, x1 - 0.58, 0.74, -1.1, '#a89a7c');
  for (const [x, z] of [[-0.4, -0.27], [0.4, -0.27], [-0.4, 0.27], [0.4, 0.27]]) {
    b(0.04, 0.74, 0.04, x1 - 0.58 + x, 0.37, -1.1 + z, '#777');
  }
  for (const [x, z] of [[-1.25, -1.1], [-0.6, -1.85]]) {
    b(0.34, 0.05, 0.34, x1 + x, 0.45, z, '#7a3328');
    for (const s of [-0.13, 0.13]) {
      for (const q of [-0.13, 0.13]) b(0.025, 0.44, 0.025, x1 + x + s, 0.22, z + q, '#777');
    }
  }
  L.push(
    paint(new THREE.CylinderGeometry(0.04, 0.035, 0.09, 12).translate(x1 - 0.8, f + 0.81, -1.05), '#c9c4b4'),
    paint(new THREE.CylinderGeometry(0.1, 0.07, 0.03, 14).translate(x1 - 0.5, f + 0.775, -1.2), '#c9c4b4'),
  );
  // комната: диван под ковром, стенка с телевизором, стол, рейл с шмотками
  const sx = x1 + 0.5;
  b(0.85, 0.24, 2.05, sx, 0.28, -3.2, '#4d4436');
  b(0.24, 0.55, 2.05, sx - 0.32, 0.6, -3.2, '#574d3d');
  for (const z of [-4.18, -2.22]) b(0.8, 0.34, 0.14, sx, 0.5, z, '#463d30');
  b(0.42, 0.14, 0.5, sx + 0.05, 0.47, -3.85, '#6f6a58', 0, 0, 0.25);
  b(0.7, 0.05, 1.0, sx + 0.08, 0.42, -2.9, '#2f3a34');
  const ux = x2 - 0.3;
  b(0.5, 0.62, 3.2, ux, 0.31, -3.7, wood);
  b(0.46, 1.55, 0.95, ux, 1.4, -4.83, wood);
  b(0.46, 1.55, 0.8, ux, 1.4, -2.5, wood);
  b(0.46, 0.4, 1.45, ux, 1.98, -3.63, wood);
  for (const z of [-5.0, -4.3, -3.6, -2.9]) b(0.012, 0.56, 0.01, ux - 0.255, 0.31, z + 0.35, dark);
  for (const y of [1.02, 1.42, 1.8]) b(0.012, 0.012, 0.95, ux - 0.235, y, -4.83, dark);
  b(0.5, 0.52, 0.66, ux - 0.02, 0.9, -3.63, '#1c1b1a');
  b(0.02, 0.4, 0.5, ux - 0.28, 0.92, -3.66, '#2d3a3c');
  b(0.02, 0.36, 0.03, ux - 0.28, 0.92, -3.34, '#777');
  const r = rng(135);
  for (let k = 0; k < 16; k++) {
    b(
      0.16,
      r.range(0.2, 0.28),
      0.035,
      ux - 0.12,
      0.78 + 0.02,
      -2.84 + k * 0.042,
      r.pick(['#6d2a24', '#2c3a4a', '#7a6a48', '#3d4a35', '#8a857a', '#1d1d1f']),
    );
  }
  b(1.25, 0.04, 0.6, x2 - 0.95, 0.74, -0.75, '#6d5238');
  b(0.04, 0.74, 0.55, x2 - 1.54, 0.37, -0.75, '#6d5238');
  b(0.04, 0.74, 0.55, x2 - 0.36, 0.37, -0.75, '#6d5238');
  b(0.36, 0.02, 0.25, x2 - 1.0, 0.77, -0.78, '#8d9092');
  b(0.36, 0.24, 0.015, x2 - 1.0, 0.89, -0.63, '#15181b', 0.2);
  b(0.42, 0.05, 0.42, x2 - 1.0, 0.46, -1.35, '#24262a');
  b(0.42, 0.5, 0.05, x2 - 1.0, 0.76, -1.56, '#24262a');
  L.push(
    rod([x1 + 0.35, f, -1.0], [x1 + 0.35, f + 1.6, -1.0], 0.015, '#777'),
    rod([x1 + 0.35, f, -1.95], [x1 + 0.35, f + 1.6, -1.95], 0.015, '#777'),
    rod([x1 + 0.35, f + 1.6, -1.0], [x1 + 0.35, f + 1.6, -1.95], 0.015, '#777'),
  );
  ['#5b5a3c', '#7b3b2f', '#2d3b48', '#8f8468', '#1d1d1d', '#4b5a4c', '#6c5a80', '#77705f'].forEach((c, k) =>
    b(
      0.44,
      0.72 + (k % 3) * 0.08,
      0.06,
      x1 + 0.36,
      1.18 - (k % 3) * 0.04,
      -1.08 - k * 0.11,
      c,
      0,
      0.06 * (k % 2 ? 1 : -1),
    )
  );
  // шторы и ролета
  const [wa, y0, wb, y1] = B.o;
  for (const s of [wa - 0.2, wb + 0.2]) {
    for (let k = 0; k < 6; k++) {
      b(0.075, 2.3, 0.05, s - 0.18 + k * 0.07, 1.32, Zf - 0.2 - (k % 2) * 0.035, k % 2 ? '#5a5342' : '#6c644f');
    }
  }
  L.push(rod([wa - 0.5, f + 2.48, Zf - 0.2], [wb + 0.5, f + 2.48, Zf - 0.2], 0.014, '#6d5238'));
  b(wb - wa, 0.42, 0.02, (wa + wb) / 2, y1 - 0.21, -0.2, '#0d0d0e');
  b(0.16, 0.12, 0.16, (px + x1) / 2 + 0.3, H - 0.08, -6.3, '#fff2cf');

  const lamp = [(px + x1) / 2 + 0.3, f + 2.4, -6.3], v3 = (a) => `vec3(${a.map((q) => q.toFixed(3)).join(',')})`;
  const mat = new THREE.ShaderMaterial({
    vertexColors: true,
    uniforms: {
      tA: { value: T.concrete.map },
      tN: { value: T.noise },
      uSky: { value: new THREE.Color(MOOD.fogColor) },
    },
    vertexShader:
      'varying vec3 p, n, c; void main() { p = position; n = normal; c = color; gl_Position = projectionMatrix * relV(modelMatrix * vec4(position, 1.)); }',
    fragmentShader: `varying vec3 p, n, c; uniform sampler2D tA, tN; uniform vec3 uSky;
      void main() {
        if (c.r > .85) { gl_FragColor = vec4(1.5, 1.25, .82, 1.); return; }
        vec3 a = abs(n); vec2 uv = a.y > .6 ? p.xz : a.x > a.z ? p.zy : p.xy;
        vec3 k = c * mix(.78, 1.1, texture2D(tN, uv * .5).g * .5 + texture2D(tN, uv * 2.3).b * .5) * mix(vec3(1.), texture2D(tA, uv * .9).rgb * 1.5, .25);
        float w = p.x < ${x1.toFixed(2)} && p.z > ${Zk.toFixed(2)} ? 1. : 0.;
        vec3 l = mix(${v3(win[1])}, ${v3(win[0])}, w) - p; float d = dot(l, l); vec3 u = normalize(l);
        float see = p.z > ${Zc.toFixed(2)} ? 1. : .12;
        vec3 day = uSky * (.13 + (max(dot(u, n), 0.) * .9 + .22) * max(-u.z * -1. + .25, .15) * 3.4 / (1.4 + d * .62)) * see + uSky * .035;
        vec3 q = ${v3(lamp)} - p; vec3 warm = vec3(1., .72, .4) * (max(dot(normalize(q), n), 0.) + .16) * (p.z < ${
      Zc.toFixed(2)
    } ? 1.1 : .16) / (.9 + dot(q, q) * .7);
        gl_FragColor = vec4(k * (day + warm) * 1.35, 1.); }`,
  });
  const g = new THREE.Group();
  g.add(new THREE.Mesh(merge(L), mat));
  const rt = rug(), rugM = (k) => new THREE.MeshBasicMaterial({ map: rt, color: new THREE.Color(k, k, k), fog: false });
  const wallRug = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 1.45), rugM(0.34));
  wallRug.rotation.y = Math.PI / 2;
  wallRug.position.set(x1 + 0.05, f + 1.62, -3.2);
  g.add(wallRug);
  const floorRug = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 1.7), rugM(0.3));
  floorRug.rotation.set(-Math.PI / 2, 0, Math.PI / 2);
  floorRug.position.set((x1 + x2) / 2 + 0.1, f + 0.008, -2.6);
  g.add(floorRug);
  for (const q of [A, B]) {
    const [a, c, d, e] = q.o,
      m = new THREE.Mesh(
        new THREE.PlaneGeometry(d - a, e - c),
        new THREE.MeshBasicMaterial({
          color: '#8e9698',
          transparent: true,
          opacity: 0.12,
          depthWrite: false,
          side: THREE.DoubleSide,
          fog: false,
        }),
      );
    m.position.set((a + d) / 2, f + (c + e) / 2, -0.15);
    g.add(m);
    for (let k = 0; k <= q.cols; k++) {
      const x = a + ((d - a) * k) / q.cols,
        bar = new THREE.Mesh(
          new THREE.BoxGeometry(0.07, e - c, 0.05),
          new THREE.MeshBasicMaterial({ color: '#7f8384', fog: false }),
        );
      bar.position.set(x, f + (c + e) / 2, -0.17);
      g.add(bar);
    }
  }
  g.applyMatrix4(basis);

  // физика: стены и крупная мебель
  const s = (xa, za, xb, zb) => st.s(xa, za, xb, zb, f - 0.5, f + 2, true),
    rect = (xa, xb, za, zb) => {
      for (const q of [[xa, za, xb, za], [xb, za, xb, zb], [xb, zb, xa, zb], [xa, zb, xa, za]]) {
        st.s(
          ...q,
          f - 0.5,
          f + 1,
          false,
        );
      }
    };
  s(x0, Zf, x2, Zf);
  s(x2, Zf, x2, Zb);
  s(x0, Zb, x2, Zb);
  s(x1, Zf, x1, Zc);
  s(x0, Zk, px, Zk);
  s(px, Zk, px, st.D1);
  s(px, st.D0, px, Zb);
  s(x1, Zc, x1 + 0.35, Zc);
  s(x1 + 1.3, Zc, x2, Zc);
  s(x0, Zf, x0, Zk);
  rect(sx - 0.4, sx + 0.4, -4.2, -2.2);
  rect(ux - 0.25, ux + 0.25, -5.3, -2.1);
  rect(x0, x0 + 0.6, -3.05, -0.6);
  rect(px - 0.66, px - 0.06, Zk, Zk + 0.66);
  rect(x1 - 1.05, x1 - 0.1, -1.4, -0.8);
  rect(x2 - 1.55, x2 - 0.3, -1.05, -0.45);
  world.surf([[x0 - 0.12, 0], [x2, 0], [x2, Zb], [x0 - 0.12, Zb]].map((q) => st.W(...q)), f);
  return {
    g,
    f,
    inside: (x, z, y) => {
      if (y < f - 0.6 || y > f + 2.4) return false;
      const [a, c] = st.local(x, z);
      return a > st.X - 0.1 && a < x2 && c < 0 && c > Zb;
    },
  };
}
