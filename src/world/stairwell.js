import * as THREE from 'three';
import { HOME, LOOK, MOOD } from '../core/config.js';
import { box, canvas, merge, rng, rod, tex } from '../core/utils.js';

const FH = LOOK.floorH,
  PL = LOOK.plinthH,
  G0 = 0.16,
  X = 1.42,
  Z0 = -0.3,
  ZA = -1.55,
  ZB = -3.75,
  Z1 = -7,
  ZL = -5.6,
  D0 = -5.36,
  D1 = -4.46,
  Q0 = -5.66,
  Q1 = -4.2,
  LW = 0.52; // ZL стена лифта, D дверь в тамбур, Q тамбур

// Подъезд изнутри. Локальные оси: x вдоль фасада, z наружу, внутрь дома z отрицательный.
export function buildStairwell(scene, world, T, basis, floors, TX = 3.66) {
  const L = [], GL = [], r = rng(42), F = (i) => PL + i * FH, H = (i) => F(i) + 1.4, top = F(floors - 1) + FH;
  const white = '#8fae98',
    green = '#44775a',
    conc = '#625f59',
    step = '#6b6761',
    rail = '#17171a',
    iron = '#23262a',
    em = '#0f7a5c',
    ivory = '#c6c4c4',
    chalk = '#b9b8b0';
  const slab = (x0, x1, y, z0, z1, h = 0.15) =>
    L.push(box(x1 - x0, h, z1 - z0, (x0 + x1) / 2, y - h / 2, (z0 + z1) / 2, conc));
  const wallX = (x, y0, y1, z0, z1, c) =>
    L.push(box(0.06, y1 - y0, z1 - z0, x + Math.sign(x) * 0.03, (y0 + y1) / 2, (z0 + z1) / 2, c));
  const wallZ = (z, y0, y1, x0, x1, c, s = -1) =>
    L.push(box(x1 - x0, y1 - y0, 0.06, (x0 + x1) / 2, (y0 + y1) / 2, z + s * 0.03, c));
  for (const x of [-X, X]) wallX(x, 0, PL, ZL, Z0, green);
  wallZ(ZL, 0, PL, -X, X, green);
  for (let i = 0; i < floors; i++) {
    const f = F(i);
    const home = i === HOME.flatFloor - 1;
    for (const q of [-1, 1]) { // боковые стены с проёмом в тамбур
      for (const [z0, z1] of [[ZL, D0], [D1, Z0]]) {
        wallX(q * X, f, f + 1.5, z0, z1, green);
        wallX(q * X, f + 1.5, f + FH, z0, z1, white);
        L.push(box(0.012, 0.03, z1 - z0, q * (X - 0.006), f + 1.5, (z0 + z1) / 2, em));
      }
      wallX(q * X, f + 2.1, f + FH, D0, D1, white);
    }
    // стена с лифтом: мята, по бокам портала изумрудные полосы
    for (const [a, b] of [[-X, -LW], [LW, X]]) wallZ(ZL, f, f + FH, a, b, white);
    wallZ(ZL, f + 2.1, f + FH, -LW, LW, white);
    for (const [a, w] of [[-0.83, 0.2], [0.83, 0.2]]) {
      L.push(box(w, FH - 0.24, 0.012, a, f + (FH - 0.24) / 2, ZL + 0.004, em));
    }
    L.push(box(2 * X, 0.2, 0.012, 0, f + FH - 0.29, ZL + 0.005, em));
    // стена с окнами
    const S = 0.78, a = [f + 0.52, f + 1.08, f + 1.77, f + 2.33];
    wallZ(Z0, f, f + FH, -X, -S, green, 1);
    wallZ(Z0, f, f + FH, S, X, green, 1);
    if (i > 0) {
      wallZ(Z0, f, a[0], -S, S, white, 1);
      wallZ(Z0, a[1], a[2], -S, S, green, 1);
    } else wallZ(Z0, 2.34, a[2], -S, S, white, 1);
    wallZ(Z0, a[3], f + FH, -S, S, white, 1);
    // площадки и марши
    slab(-X, X, f, ZL, ZB);
    if (i < floors - 1) {
      slab(-X, X, H(i), ZA, Z0);
      for (let k = 0; k < 9; k++) {
        const t = (k + 0.5) / 9, zz = ZB + (ZA - ZB) * t, y = f + (1.4 * (k + 1)) / 9;
        L.push(
          box(1.28, 0.3, 0.26, -0.78, y - 0.15, zz, step),
          box(1.28, 0.3, 0.26, 0.78, y + 1.4 - 0.15, ZA + ZB - zz, step),
        );
      }
      for (const [x, y0, y1] of [[-0.1, f, H(i)], [0.1, F(i + 1), H(i)]]) { // перила
        L.push(rod([x, y0 + 0.92, ZB], [x, y1 + 0.92, ZA], 0.026, rail));
        for (let k = 0; k <= 9; k++) {
          const t = k / 9, zz = ZB + (ZA - ZB) * t, y = y0 + (y1 - y0) * t;
          L.push(rod([x, y, zz], [x, y + 0.92, zz], 0.009, iron, 0.009, 4));
        }
      }
      for (const [y, z, d] of [[H(i) + 0.92, ZA, 1], [F(i + 1) + 0.92, ZB, -1]]) {
        if (d > 0 || i < floors - 2) {
          let q = [-0.1, y, z];
          for (let k = 1; k <= 6; k++) {
            const a = (k / 6) * Math.PI, w = [-0.1 * Math.cos(a), y, z + d * 0.13 * Math.sin(a)];
            L.push(rod(q, w, 0.026, rail));
            q = w;
          }
        }
      }
      if (i % 2 === 0) {
        for (let k = 0; k < 7; k++) {
          L.push(box(0.055, 0.5, 0.12, -0.24 + k * 0.08, H(i) + 0.33, Z0 - 0.12, '#8f8d84')); // батарея
        }
      }
    } else {
      L.push(rod([-X, f + 0.92, ZB], [-0.1, f + 0.92, ZB], 0.026, rail));
      for (let k = 0; k < 9; k++) {
        L.push(rod([-X + k * 0.16, f, ZB], [-X + k * 0.16, f + 0.92, ZB], 0.009, iron, 0.009, 4));
      }
    }
    // двери квартир
    const door = (x, z, ry, c) => {
      const p = [
        box(0.96, 2.08, 0.05, 0, 1.04, 0.02, '#3d342c'),
        box(0.84, 2.0, 0.06, 0, 1.0, 0.035, c),
        box(0.03, 0.14, 0.05, 0.33, 1.02, 0.08, '#a99f86'),
        box(0.04, 0.04, 0.02, 0, 1.5, 0.07, '#15130f'),
        box(0.12, 0.09, 0.02, 0, 1.68, 0.07, '#a99f86'),
      ];
      if (r() < 0.6) {
        for (let k = 0; k < 12; k++) {
          p.push(box(0.03, 0.03, 0.015, -0.3 + (k % 3) * 0.3, 0.3 + Math.floor(k / 3) * 0.45, 0.07, '#1c1712'));
        }
      }
      for (const g of p) L.push(g.rotateY(ry).translate(x, f, z));
      L.push(
        box(0.55, 0.015, 0.36, 0, 0.012, 0.3, r.pick(['#3a3330', '#4a3b34', '#2d3134'])).rotateY(ry).translate(x, f, z),
      );
    };
    const D = ['#3d2a20', '#2f3338', '#4a3324', '#27231f', '#54473a', '#3a4540'];
    for (const q of [-1, 1]) { // тамбур на две квартиры: одна прямо, одна сбоку
      const own = home && q > 0,
        a = Math.min(q * X, q * TX),
        b = Math.max(q * X, q * TX),
        wal = q < 0 ? '#7d8a86' : '#8a8371',
        low = q < 0 ? '#3f6a78' : '#5b4a38',
        m = (a + b) / 2;
      slab(a, b, f + 0.004, Q0, Q1);
      slab(a, b, f + 2.66, Q0, Q1, 0.05);
      wallZ(Q0, f, f + 1.4, a, b, low);
      wallZ(Q0, f + 1.4, f + 2.62, a, b, wal);
      wallZ(Q1, f, f + 1.4, a, b, low, 1);
      wallZ(Q1, f + 1.4, f + 2.62, a, b, wal, 1);
      for (const [z0, z1, y0] of own ? [[Q0, D0, 0], [D1, Q1, 0], [D0, D1, 2.1]] : [[Q0, Q1, 0]]) {
        wallX(q * TX, f + y0, f + 2.62, z0, z1, wal);
      }
      door(m + q * 0.12, Q0, 0, r.pick(D));
      if (!own) door(q * TX, (D0 + D1) / 2, (-q * Math.PI) / 2, r.pick(D));
      else {L.push(
          box(0.14, 2.12, 0.07, TX + 0.03, f + 1.06, D0 - 0.02, '#3d342c'),
          box(0.14, 2.12, 0.07, TX + 0.03, f + 1.06, D1 + 0.02, '#3d342c'),
          box(0.14, 0.07, 0.98, TX + 0.03, f + 2.1, (D0 + D1) / 2, '#3d342c'),
          box(0.86, 2.02, 0.06, TX + 0.56, f + 1.02, D0 + 0.02, '#2f3338'),
          box(0.55, 0.015, 0.36, TX - 0.35, f + 0.016, (D0 + D1) / 2, '#4a3b34', 0, Math.PI / 2),
        );}
      // что стоит в тамбуре
      if (r() < 0.6) {
        L.push(box(0.5, 0.95, 0.24, m - q * 0.45, f + 0.48, Q1 - 0.14, r.pick(['#5a4632', '#4c4a45', '#6b5b43'])));
      }
      if (r() < 0.6) {
        for (let k = 0; k < 3; k++) {
          L.push(
            box(0.09, 0.08, 0.26, m + 0.2 + k * 0.13, f + 0.045, Q1 - 0.18, r.pick(['#1a1a1c', '#33261c', '#4a4c50'])),
          );
        }
      }
      L.push(box(0.1, 0.12, 0.1, m, f + 2.54, (Q0 + Q1) / 2, '#fff2cf'));
      // коробка двери в тамбур и щиток рядом с ней
      const fr = q < 0 ? '#2b566b' : '#1b1c1d';
      for (const z of [D0 - 0.035, D1 + 0.035]) L.push(box(0.12, 2.14, 0.08, q * (X + 0.02), f + 1.07, z, fr));
      L.push(box(0.12, 0.09, D1 - D0 + 0.15, q * (X + 0.02), f + 2.11, (D0 + D1) / 2, fr));
      const Pz = -4.02, pc = q > 0 ? '#2f6a4c' : '#4d7f68';
      L.push(box(0.07, 1.25, 0.62, q * (X - 0.03), f + 1.5, Pz, pc));
      for (let j = 0; j < 2; j++) {
        for (let k = 0; k < 2; k++) {
          L.push(
            box(0.02, 0.56, 0.27, q * (X - 0.075), f + 1.2 + j * 0.6, Pz - 0.15 + k * 0.3, r() < 0.15 ? '#8a8a80' : pc),
            box(0.014, 0.05, 0.03, q * (X - 0.09), f + 1.2 + j * 0.6, Pz - 0.06 + k * 0.3, '#15181a'),
          );
        }
      }
      L.push(
        rod([q * (X - 0.05), f + 0.05, -3.64], [q * (X - 0.05), f + 1.62, -3.64], 0.022, '#c4c3bd'),
        rod([q * (X - 0.05), f + 1.62, -3.64], [q * (X - 0.12), f + FH - 0.16, -3.62], 0.012, '#1a1a1c'),
      );
    }
    // портал лифта, кнопка, табло
    for (const x of [-LW - 0.09, LW + 0.09]) L.push(box(0.2, 2.2, 0.1, x, f + 1.1, ZL + 0.03, ivory));
    L.push(
      box(2 * LW + 0.38, 0.2, 0.1, 0, f + 2.17, ZL + 0.03, ivory),
      box(2 * LW, 0.012, 0.16, 0, f + 0.007, ZL - 0.02, '#77797b'),
      box(0.3, 0.13, 0.03, 0, f + 2.18, ZL + 0.09, '#0b0b0c'),
      box(0.09, 0.3, 0.03, 0.83, f + 1.15, ZL + 0.03, '#a9abad'),
      box(0.035, 0.035, 0.02, 0.83, f + 1.18, ZL + 0.05, '#ff2a20'),
    );
    L.push(box(0.2, 0.09, 0.2, 0, f + 2.6, -4.6, '#fff2cf'), box(0.26, 0.05, 0.26, 0, f + 2.655, -4.6, '#8d8f8c'));
    if (r() < 0.7) {
      for (let k = 0; k < 3; k++) {
        L.push(
          box(
            r.range(0.14, 0.2),
            r.range(0.16, 0.26),
            0.006,
            -1.24 + k * 0.03 + (k % 2) * 0.2,
            f + 1.35 + k * 0.2,
            ZL + 0.008,
            r.pick(['#31418c', '#b9b7ac', '#a7a48e']),
          ),
        );
      }
    }
  }
  slab(-X, X, top, ZL, Z0, 0.2);
  // лестница и люк на крышу
  {
    const f = F(floors - 1), z = ZL + 0.14;
    for (const x of [-1.3, -0.96]) L.push(rod([x, f, z], [x, f + FH, z], 0.02, iron));
    for (let k = 1; k < 10; k++) L.push(rod([-1.3, f + k * 0.28, z], [-0.96, f + k * 0.28, z], 0.012, iron));
    L.push(box(0.75, 0.03, 0.75, -1.03, top - 0.17, ZL + 0.42, '#3a2f28'));
  }
  // вход: пол, ступени до первого этажа, почтовые ящики
  slab(-X, X, G0, ZL, Z0, 0.2);
  for (let k = 0; k < 7; k++) {
    L.push(box(1.28, 0.3, 0.33, 0.78, G0 + (0.99 * (k + 1)) / 7 - 0.15, ZA - ((k + 0.5) / 7) * 2.2, step));
  }
  L.push(box(0.1, 1.0, 2.2, 0.05, 0.6, (ZA + ZB) / 2, green), box(X, 2.2, 0.08, -X / 2, G0 + 1.1, ZA, green));
  for (let y = 0; y < 4; y++) {
    for (let k = 0; k < 4; k++) {
      L.push(
        box(0.29, 0.2, 0.12, -1.2 + k * 0.31, 1.05 + y * 0.22, ZA + 0.1, r.pick(['#7f8486', '#747a7d', '#898d8e'])),
        box(0.12, 0.012, 0.13, -1.2 + k * 0.31, 1.11 + y * 0.22, ZA + 0.102, '#16191b'),
      );
    }
  }
  L.push(
    box(0.62, 0.42, 0.015, 1.41, 1.75, -0.95, '#b9b5a4', 0, -Math.PI / 2),
    box(0.2, 0.28, 0.02, 1.4, 1.78, -0.8, '#d6d2c2', 0, -Math.PI / 2),
  );

  const mat = new THREE.ShaderMaterial({
    vertexColors: true,
    uniforms: {
      tA: { value: T.concrete.map },
      tN: { value: T.noise },
      uSky: { value: new THREE.Color(MOOD.fogColor) },
    },
    vertexShader: `varying vec3 p, n, c, e; void main() { vec4 q = vec4(position, 1.);
      #ifdef USE_INSTANCING
        q = instanceMatrix * q;
      #endif
      p = q.xyz; n = normal; c = color;
      #ifdef USE_INSTANCING
        n = mat3(instanceMatrix) * n;
      #endif
       vec4 mv = relV(modelMatrix * q); e = transpose(mat3(viewMatrix * modelMatrix)) * -mv.xyz; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `
      varying vec3 p, n, c, e; uniform sampler2D tA, tN; uniform vec3 uSky;
      void main() {
        vec3 a = abs(n); vec2 uv = a.y > .6 ? p.xz : a.x > a.z ? p.zy : p.xy;
        float g = texture2D(tN, uv * .3).g, h = texture2D(tN, uv * 1.6).b;
        vec3 k = c * mix(vec3(1.), texture2D(tA, uv * .7).rgb * 1.5, .5) * mix(.62, 1.12, g * .6 + h * .4);
        if (c.r > .85) { gl_FragColor = vec4(c.g < .3 ? vec3(1.5, .12, .08) : vec3(1.5, 1.25, .82), 1.); return; }
        float oil = step(c.r * 1.18, c.g) * step(a.y, .6) * step(.05, c.g) * (a.x > .6 ? step(abs(abs(p.x) - 1.42), .008) : 1.), mt = step(abs(p.x), .735) * step(p.z, ${
      (ZL + 0.09).toFixed(2)
    }) * step(a.y, .6) * step(1.17, p.y), wear = texture2D(tN, uv * .42 + 3.1).r * .55 + texture2D(tN, uv * 1.9).g * .3 + texture2D(tN, uv * 7.).b * .15, hh = fract((p.y - ${
      PL.toFixed(2)
    }) / ${FH.toFixed(1)}) * ${FH.toFixed(1)};
        float lim = .66 - .1 * smoothstep(.9, .0, hh) - .07 * smoothstep(-3.6, -2.4, p.z) + .05 * step(p.z, -4.4), peel = oil * smoothstep(lim, lim + .012, wear), rim = oil * smoothstep(lim - .03, lim, wear) * (1. - peel);
        k = mix(k, vec3(.5, .49, .45) * mix(.55, 1.15, h), peel); k *= 1. - rim * .45; k = mix(k, c * (.86 + .16 * texture2D(tN, vec2(p.x * 14., p.y * .25)).r + .1 * h) * (1. - .3 * smoothstep(.5, .0, hh) * g), mt); oil = max(oil, mt * 1.3); if (a.y > .6 && n.y > 0.) k *= mix(.55, 1.2, texture2D(tN, uv * 9.).r) * .8;
        float f = (p.y - ${PL.toFixed(2)}) / ${FH.toFixed(1)}, lf = fract(f) * ${FH.toFixed(1)};
        vec3 day = uSky * (.05 + .62 * exp((p.z - ${Z0}) * .62)) * (.6 + .4 * max(n.z * -1., 0.) + .45 * max(n.y, 0.));
        if (n.z < -.5) day *= .55;
        float tb = step(1.47, abs(p.x)); vec3 lp = vec3(tb * sign(p.x) * 2.54, (floor(f) + .885) * ${FH.toFixed(1)} + ${
      PL.toFixed(2)
    }, -4.6 - tb * .33) - p; float d2 = dot(lp, lp); day *= 1. - tb * .85;
        vec3 lamp = vec3(1., .74, .42) * (.18 + max(dot(normalize(lp), n), 0.)) * (.95 - tb * .35) / (.8 + d2); vec3 rf = reflect(-normalize(e), n); lamp += vec3(1., .78, .5) * oil * (1. - peel) * pow(max(dot(rf, normalize(lp)), 0.), 22.) * .35 / (.8 + d2);
        if (p.y < ${PL.toFixed(2)}) { day *= .9; lamp *= .4; }
        float ao = mix(.62, 1., smoothstep(0., .35, abs(1.42 - abs(p.x)) + step(.5, a.x)));
        gl_FragColor = vec4(k * (day + lamp) * ao * 1.25, 1.);
      }`,
  });
  const g = new THREE.Group();
  const mesh = new THREE.Mesh(merge(L), mat);
  g.add(mesh);
  // двери лифта на этажах: по две створки
  const leaf = new THREE.InstancedMesh(box(0.53, 2.08, 0.035, 0, 1.04, 0, '#8b8d90'), mat, floors * 2),
    lm = new THREE.Matrix4();
  leaf.frustumCulled = false;
  const openDoors = (i, k) => {
    for (const q of [0, 1]) {
      leaf.setMatrixAt(i * 2 + q, lm.makeTranslation((q ? 1 : -1) * (0.262 + k * 0.47), F(i), ZL - 0.045 - q * 0.02));
    }
    leaf.instanceMatrix.needsUpdate = true;
  };
  for (let i = 0; i < floors; i++) openDoors(i, 0);
  g.add(leaf);
  // двери в тамбуры: слева синяя деревянная со стеклом, справа чёрная железная
  const wd = '#336a83',
    wd2 = '#28566c',
    glazed = merge([
      box(0.04, 2.08, 0.12, 0, 1.04, -0.06, wd),
      box(0.04, 2.08, 0.12, 0, 1.04, -0.83, wd),
      box(0.04, 0.75, 0.66, 0, 0.4, -0.445, wd2),
      box(0.05, 0.1, 0.66, 0, 0.8, -0.445, wd),
      box(0.05, 0.12, 0.66, 0, 2.02, -0.445, wd),
      box(0.05, 0.05, 0.66, 0, 1.42, -0.445, wd),
      box(0.012, 1.14, 0.66, 0, 1.4, -0.445, '#56767c'),
      box(0.09, 0.14, 0.03, 0, 1.0, -0.82, '#9a978d'),
    ]);
  const irond = merge([
    box(0.05, 2.08, 0.89, 0, 1.04, -0.445, '#1f2021'),
    ...[-0.12, -0.445, -0.77].map((z) => box(0.062, 2.0, 0.03, 0, 1.03, z, '#2b2d2e')),
    box(0.062, 0.03, 0.8, 0, 1.45, -0.445, '#2b2d2e'),
    box(0.062, 0.03, 0.8, 0, 0.62, -0.445, '#2b2d2e'),
    box(0.1, 0.18, 0.05, 0, 1.0, -0.8, '#8d8f8c'),
    box(0.066, 0.05, 0.03, 0, 1.16, -0.8, '#a99f86'),
  ]);
  const dm = new THREE.Matrix4(),
    dq = [glazed, irond].map((geo) => {
      const m = new THREE.InstancedMesh(geo, mat, floors);
      m.frustumCulled = false;
      g.add(m);
      return m;
    }),
    doors = [];
  const setDoor = (d) => {
    const a = d.k * 1.5 * (d.q < 0 ? -1 : 1);
    dq[d.q < 0 ? 0 : 1].setMatrixAt(d.i, dm.makeRotationY(-a).setPosition(d.q * (X + 0.03), F(d.i), D1));
    dq[d.q < 0 ? 0 : 1].instanceMatrix.needsUpdate = true;
    if (d.seg) d.seg.y1 = d.k > 0.3 ? -99 : F(d.i) + 2.24;
  };
  // табло над лифтом и номера этажей краской по трафарету
  const [sc, sg] = canvas(64, 32),
    sign3 = tex(sc, { repeat: false }),
    sm = new THREE.MeshBasicMaterial({ map: sign3, fog: false });
  const sign = (n) => {
    sg.fillStyle = '#0b0b0c';
    sg.fillRect(0, 0, 64, 32);
    sg.fillStyle = '#ff3b2c';
    sg.font = '700 26px monospace';
    sg.textAlign = 'center';
    sg.fillText(n, 32, 25);
    sign3.needsUpdate = true;
  };
  sign(1);
  const [nc, ng] = canvas(1024, 128), nt = tex(nc, { repeat: false }), nr = rng(9);
  ng.fillStyle = 'rgba(150,34,30,.86)';
  ng.textAlign = 'center';
  for (let i = 0; i < floors; i++) {
    ng.font = '700 92px Arial, sans-serif';
    ng.fillText(i + 1, 64 + i * 128, 82);
    ng.font = '700 24px Arial, sans-serif';
    ng.fillText('этаж', 64 + i * 128, 112);
  }
  ng.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 1500; i++) {
    ng.globalAlpha = nr.range(0.1, 0.7);
    ng.fillRect(nr() * 1024, nr() * 128, nr.range(1, 4), nr.range(1, 3));
  }
  const nm = new THREE.MeshBasicMaterial({
    map: nt,
    transparent: true,
    depthWrite: false,
    fog: false,
    color: '#8f7d68',
  });
  for (let i = 0; i < floors; i++) {
    const q = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.13), sm);
    q.position.set(0, F(i) + 2.18, ZL + 0.108);
    g.add(q);
    const e = new THREE.PlaneGeometry(0.44, 0.44), u = e.attributes.uv;
    for (let k = 0; k < 4; k++) u.setX(k, (i + u.getX(k)) / 8);
    const w = new THREE.Mesh(e, nm);
    w.position.set(1.17, F(i) + 1.78, ZL + 0.012);
    g.add(w);
  }
  // стёкла: изнутри видно двор
  const pane = new THREE.MeshBasicMaterial({
    color: '#8e9698',
    transparent: true,
    opacity: 0.24,
    side: THREE.DoubleSide,
    depthWrite: false,
    fog: false,
  });
  for (let i = 0; i < floors; i++) {
    for (const y of i ? [0.8, 2.05] : [2.05]) {
      const q = new THREE.Mesh(new THREE.PlaneGeometry(1.56, 0.56), pane);
      q.position.set(0, F(i) + y, -0.14);
      g.add(q);
    }
  }
  g.applyMatrix4(basis);
  scene.add(g);

  // ── физика ──
  const inv = basis.clone().invert(), v = new THREE.Vector3();
  const W = (x, z) => {
    v.set(x, 0, z).applyMatrix4(basis);
    return [v.x, v.z];
  };
  const s = (x0, z0, x1, z1, y0 = -5, y1 = 99, cam = true) => world.seg(W(x0, z0), W(x1, z1), y0, y1, cam);
  const f7 = F(HOME.flatFloor - 1);
  for (const q of [-1, 1]) {
    const x = q * X, tx = q * TX;
    s(x, 0, x, D1, -5, top);
    s(x, D0, x, ZL, -5, top);
    s(x, D1, x, D0, -5, F(0) - 0.6);
    s(x, D1, x, D0, F(floors - 1) + 2.24, top);
    s(x, Q1, tx, Q1, -5, top);
    s(x, Q0, tx, Q0, -5, top);
    s(tx, Q0, tx, D0, -5, top);
    s(tx, D1, tx, Q1, -5, top);
    if (q < 0) s(tx, D0, tx, D1, -5, top);
    else {
      s(tx, D0, tx, D1, -5, f7 - 0.5);
      s(tx, D0, tx, D1, f7 + 2, top);
    }
    for (let i = 0; i < floors; i++) {
      s(x, D1, x, D0, F(i) - 0.55, F(i) + 2.24);
      const open = q > 0 && i === HOME.flatFloor - 1 ? 1 : 0,
        d = { q, i, k: open, on: open, seg: world.segs[world.segs.length - 1] };
      doors.push(d);
      setDoor(d);
    }
  }
  s(-X, ZL, X, ZL, -5, top);
  s(-X, 0, -0.72, 0, -5, top);
  s(0.72, 0, X, 0, -5, top);
  s(-0.72, 0, 0.72, 0, 1.0, top);
  s(-0.72, 0, -0.72, Z0, -5, top);
  s(0.72, 0, 0.72, Z0, -5, top);
  s(-X, Z0, -0.72, Z0, -5, top);
  s(0.72, Z0, X, Z0, -5, top);
  s(-0.72, Z0, 0.72, Z0, 1.0, top);
  s(0, ZA, 0, ZB, -5, top - 0.5, false);
  s(-X, ZA, 0, ZA, -5, 0.9);
  s(-X, ZB, 0, ZB, F(floors - 1) - 0.5, top, false);
  world.stairs = (x, z, y) => {
    if (y > top) return null;
    v.set(x, 0, z).applyMatrix4(inv);
    const a = v.x, b = v.z;
    if (Math.abs(a) > X + 0.05) {
      if (Math.abs(a) > TX + 0.05 || b < Q0 - 0.05 || b > Q1 + 0.05) return null;
      let h = F(0);
      for (let i = 1; i < floors; i++) if (F(i) <= y + 0.62) h = F(i);
      return h;
    }
    if (b > -0.02 || b < Z1 - 0.05) return null;
    const c = [];
    if (b >= ZA) {
      c.push(G0);
      for (let i = 0; i < floors - 1; i++) c.push(H(i));
    } else if (b <= ZB) { for (let i = 0; i < floors; i++) c.push(F(i)); }
    else {
      const t = (ZA - b) / (ZA - ZB);
      if (a < 0) { for (let i = 0; i < floors - 1; i++) c.push(H(i) - 1.4 * t); }
      else {
        c.push(G0 + (PL - G0) * t);
        for (let i = 0; i < floors - 1; i++) c.push(H(i) + 1.4 * t);
      }
    }
    let best = c[0];
    for (const h of c) if (h <= y + 0.62 && Math.abs(h - y) < Math.abs(best - y)) best = h;
    return best;
  };
  world.insideStairs = (x, z, y = 0) => {
    v.set(x, 0, z).applyMatrix4(inv);
    return y < top && v.z < -0.1 && v.z > Z1 &&
      (Math.abs(v.x) < X + 0.1 || (Math.abs(v.x) < TX + 0.05 && v.z < Q1 && v.z > Q0));
  };
  // двери в тамбур: ходят плавно
  const move = (dt) => {
    for (const d of doors) {
      if (d.k !== d.on) {
        d.k += Math.sign(d.on - d.k) * Math.min(Math.abs(d.on - d.k), dt * 1.9);
        setDoor(d);
      }
    }
  };
  return {
    g,
    W,
    F,
    X,
    TX,
    top,
    floors,
    openDoors,
    s,
    inv,
    Z1,
    ZL,
    D0,
    D1,
    Q0,
    doors,
    move,
    sign,
    dz: (D0 + D1) / 2,
    cab: ZL - 0.72,
    local: (x, z) => {
      v.set(x, 0, z).applyMatrix4(inv);
      return [v.x, v.z];
    },
  };
}
