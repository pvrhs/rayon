import * as THREE from 'three';
import { S } from '../core/seasons.js';
import { clamp, lerp as mix, rng, smooth, tileNoise } from '../core/utils.js';
import { ridge, tab } from './body.js';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const outfits = new Map();
let woolMaterial;

// Одежда сидящих на лавке. Сетка сразу огибает согнутые колени и локти.
// Подкладку, перчатки и обувь рисуем одним мешем вместе с пальто.
function makeWool() {
  const N = 512, r = rng(9197), data = new Uint8Array(N * N * 4);
  const nap = tileNoise(N, 35, 4, 713), dye = tileNoise(N, 7, 5, 815), frost = tileNoise(N, 90, 2, 426);
  for (let i = 0; i < N * N; i++) {
    const x = i % N, y = i >> 9, stitch = Math.sin(Math.PI * (x / 4 + Math.sin(y * Math.PI / 3) * 0.17));
    const thread = Math.cos((x + y) * Math.PI * 0.5), flake = Math.max(0, frost[i] - 0.67) * 2.95;
    data[i * 4] = clamp(126 + (nap[i] - 0.5) * 139 + (dye[i] - 0.5) * 108 + (r() - 0.5) * 145 + thread * 16, 0, 255);
    data[i * 4 + 1] = Math.min(255, 255 * (flake + (r() > 0.955 ? r() * 0.88 : 0)));
    data[i * 4 + 2] = clamp(
      128 + 59 * stitch + 29 * Math.sin(y * Math.PI / 3 + Math.abs(stitch) * 4) + (r() - 0.5) * 69,
      0,
      255,
    );
    data[i * 4 + 3] = 255 * dye[i];
  }
  const map = new THREE.DataTexture(data, N, N);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = map.needsUpdate = true;
  const m = new THREE.MeshStandardMaterial({
    map,
    vertexColors: true,
    roughness: 0.94,
    side: THREE.DoubleSide,
    envMapIntensity: 0.65,
  });
  m.onBeforeCompile = (s) => {
    s.uniforms.snowOnCloth = S.win;
    s.vertexShader = 'attribute vec2 finish; varying vec2 vFinish;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvFinish=vec2(finish.x, finish.y * smoothstep(-.06,.92,normal.y));',
      );
    s.fragmentShader = 'varying vec2 vFinish; uniform float snowOnCloth;\n' + s.fragmentShader
      .replace(
        '#include <map_fragment>',
        `
        vec4 nap = texture2D(map, vMapUv);
        float skin = step(vFinish.x,-1.5), leather = clamp(-vFinish.x,0.,1.)-.35*skin;
        float yarn = mix(nap.r,nap.b, vFinish.x > 1.5 ? 0. : max(vFinish.x,0.));
        vec4 lint = texture2D(map, vMapUv*.54+.13);
        float flakes = smoothstep(.146, .57, (nap.g + lint.g*.47) * (.41 + 1.17*lint.a) * vFinish.y) * snowOnCloth;
        float fibre = yarn * mix(.0014,.00023,leather) + flakes*.00065;
        diffuseColor.rgb *= 1. + (yarn-.5)*mix(1.51,.47,leather) + .13*(lint.r-.5);
      `,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        if (vFinish.x>1.5) {
          vec2 b = vMapUv*5., id = floor(b);
          float a = fract(sin(dot(id,vec2(12.37,35.9)))*976.3);
          vec2 p = fract(b)-.5 + .21*vec2(sin(29.*a),cos(31.*a));
          float r = length(p), petals=.15+.035*cos(5.*atan(p.y,p.x)+a*9.);
          vec3 pigment=mix(vec3(.39,.17,.13),vec3(.73,.65,.41),a);
          diffuseColor.rgb=mix(diffuseColor.rgb,pigment*(.73+.3*yarn),smoothstep(.0,.034,petals-r)*smoothstep(.017,.068,r));
        }
        diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.53,.55,.57),flakes*.76);
      `,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\nroughnessFactor -= leather * (.34+.21*nap.a);',
      )
      .replace(
        '#include <normal_fragment_maps>',
        `{
        vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition), a = cross(dy,normal), b = cross(normal,dx);
        float det = dot(dx,a)*faceDirection;
        normal = normalize(max(abs(det),1e-12)*normal - sign(det)*(a*dFdx(fibre)+b*dFdy(fibre)));
      }`,
      );
  };
  return m;
}
function seatedClothes(slim, h, lite, cardigan, floral, complexion) {
  const P = [], I = [], UV = [], C = [], F = [], joints = [], weights = [], joins = [], soles = [], tau = 2 * Math.PI;
  const sq = (x) => x * x, bell = (x) => Math.exp(-x * x);
  const size = (n) => lite ? Math.max(3, Math.round(0.6 * n)) : n;
  const light = !!cardigan, color = (x) => new THREE.Color(x), wool = color(cardigan || (slim ? '#505344' : '#513630'));
  const shadow = light ? color(cardigan).multiplyScalar(0.53) : color(slim ? '#303127' : '#35211f');
  const dress = light ? color(floral) : wool, knit = color(complexion || (slim ? '#302930' : '#23232a'));
  const trousers = color(light ? '#956f5c' : slim ? '#302d30' : '#312c2c');
  const foot = color(slim ? '#28221e' : '#211d1e'),
    rubber = color('#131313'),
    trim = color(slim ? '#777061' : '#856956');
  // Код материала в вершинах. -2 кожа рук, -1 кожа обуви, 0 шерсть, 1 резинка, 2 платье в цветочек.
  // Положительный вес ведёт к корпусу, отрицательный к стопе (6, 7) или кисти (10, 11).
  let kind = light ? 0.64 : 0, snow = 1, bone = 1;
  function put(p, c, ao, u, v, w = 0) {
    P.push(p.x, p.y, p.z);
    C.push(c.r * ao, c.g * ao, c.b * ao);
    F.push(kind, snow);
    UV.push(u * 4, v * 4);
    joints.push(0, w < 0 ? bone : 1, 0, 0);
    weights.push(1 - Math.abs(w), Math.abs(w), 0, 0);
  }
  function panel(n, m, fn, closed = false, flip = false) {
    for (let j = 0; j <= m; j++) {
      const row = P.length / 3;
      for (let i = 0; i <= n; i++) {
        fn(i / n, j / m, j);
        if (!i || !j) continue;
        const k = row + i, a = k - n - 2, b = a + 1, d = k - 1;
        if (flip) I.push(a, d, b, b, d, k);
        else I.push(a, b, d, b, k, d);
      }
      if (closed) joins.push([row, row + n]);
    }
  }
  // Вместе с точками кривой интерполируем оба радиуса сечения.
  function sample(path, t) {
    const n = path.length - 1, k = Math.min(n - 1, Math.floor(t * n)), f = t * n - k;
    const a = path[Math.max(0, k - 1)], b = path[k], c = path[k + 1], d = path[Math.min(n, k + 2)];
    return b.map((x, i) =>
      x + f * 0.5 * (c[i] - a[i] + f * (2 * a[i] - 5 * x + 4 * c[i] - d[i] + f * (3 * (x - c[i]) + d[i] - a[i])))
    );
  }
  function sweep(path, n, m, up, fn) {
    let T, X, Z = V3(...up), q, O, len = 0;
    panel(size(n), size(m), (u, t) => {
      if (!u) {
        q = sample(path, t);
        const p = V3(...q);
        T = V3(...sample(path, Math.min(1, t + 0.001))).sub(V3(...sample(path, Math.max(0, t - 0.001)))).normalize();
        X = V3().crossVectors(T, Z).normalize();
        Z = V3().crossVectors(X, T);
        if (O) len += p.distanceTo(O);
        O = p;
      }
      const a = u * tau, x = Math.sin(a), z = Math.cos(a);
      const radial = (w, d = w) => O.clone().addScaledVector(X, x * w).addScaledVector(Z, z * d);
      fn(radial, q[3], q[4] ?? q[3], a, t, len, x, z);
    }, true);
  }
  const spine = (y) => smooth(1.015, 1.255, y);
  function binding(points, radius, c, tone, w = 0, up = [0, 0, 1]) {
    const path = points.map((p) => [p.x, p.y, p.z, radius]);
    sweep(path, 6, points.length - 1, up, (at, r, d, a, t, l) => {
      const p = at(r);
      put(p, c, tone * (0.86 + 0.14 * Math.cos(a)), a * r, l, typeof w === 'function' ? w(p, t) : w);
    });
  }
  const chain = (steps, fn) => Array.from({ length: steps + 1 }, (_, i) => fn(i / steps));

  // Спинка, плечи и складки на талии, сжатые в сидячей позе.
  const profile = [
    [0.868, 0.179, 0.124, 0.002],
    [0.887, 0.245, 0.173, 0.006],
    [0.924, 0.263, 0.188, 0.009],
    [0.991, 0.247, 0.184, 0.023],
    [1.046, 0.23, 0.186, 0.024],
    [1.098, 0.214, 0.18, 0.018],
    [1.163, 0.223, 0.181, 0.017],
    [1.245, 0.23, 0.181, 0.015],
    [1.312, 0.226, 0.161, 0.004],
    [1.371, 0.219, 0.146, -0.007],
    [1.407, 0.202, 0.125, -0.009],
    [1.444, 0.157, 0.105, -0.01],
    [1.465, 0.112, 0.096, -0.012],
    [1.482, 0.086, 0.084, -0.014],
    [1.483, 0.052, 0.054, -0.014],
  ];
  const width = slim ? 0.84 : 1.035, depth = slim ? 0.83 : 1, phase = slim ? 1.71 : -0.42;
  function trunk(a, y) {
    const sn = Math.sin(a), cs = Math.cos(a), x = sn * tab(profile, y, 1) * width;
    const seam = x - (slim ? 0.057 : 0.077) + 0.008 * Math.sin(y * 12);
    const line = y + 0.024 * Math.sin(2 * a + phase) + 0.013 * Math.sin(5 * a + phase) + 0.09 * x;
    const pinch = bell((line - 1.071) / 0.015) + 0.82 * bell((line - 0.98) / 0.018) +
      0.71 * bell((line - 0.923) / 0.012);
    const princess = Math.abs(x) - (0.134 + 0.018 * Math.sin(y * 14)) * width;
    const ripple = 0.004 * ridge(x * 16 + 2, y * 32 + phase, cs * 3) +
      0.006 * Math.sin(13 * a + y * 9) * bell((y - 1.18) / 0.21);
    const placket = light ? 0 : smooth(0.2, 0.8, cs) * smooth(1.26, 1.19, y), crease = bell(princess / 0.006);
    const bulge = ripple - 0.021 * pinch + 0.012 * bell((line - 1.025) / 0.028) - 0.005 * crease +
      placket * (0.006 * smooth(0.002, -0.006, seam) - 0.005 * bell(seam / 0.005));
    const R = tab(profile, y, 2) * depth,
      z = tab(profile, y, 3) + cs * (R + bulge) +
        0.013 * cs * bell((y - 1.238) / 0.077) * bell((Math.abs(x) - 0.086) / 0.072);
    const ao = (0.99 - 0.43 * pinch - 0.25 * crease - 0.44 * placket * bell(seam / 0.008)) *
      (1 - 0.44 * bell((y - 1.04) / 0.065) * Math.max(0, cs)) *
      (1 - 0.56 * bell((y - 1.35) / 0.13) * Math.max(0, cs)) * (1 - 0.49 * bell((y - 1.226) / 0.143) * sq(sn));
    return [V3(x + sn * bulge, y, z), ao];
  }
  const face = (x, y, z = 0) => {
    const p = trunk(Math.asin(clamp(x / (width * tab(profile, y, 1)), -0.995, 0.995)), y)[0];
    return p.set(x, y, p.z + z);
  };
  panel(size(92), size(68), (u, v) => {
    const y = mix(0.868, 1.483, v), [p, ao] = trunk((u - 0.5) * tau, y);
    put(p, wool, ao, u, y, spine(y));
  }, true);
  // Застёжка внахлёст, рельефные швы и отвороты лацканов.
  if (light) {
    kind = 2;
    panel(size(18), size(44), (u, v) => {
      const y = mix(0.968, 1.46, v), x = (u - 0.5) * 0.136;
      put(face(x, y, 0.004), dress, 0.92 - 0.26 * Math.pow(2 * u - 1, 4), x, y, spine(y));
    });
    kind = 1;
  } else {
    binding(
      chain(29, (t) => {
        const y = mix(1.012, 1.231, t);
        return face((slim ? 0.057 : 0.077) - 0.008 * Math.sin(y * 12) - 0.004, y, 0.002);
      }),
      0.0022,
      wool,
      1.18,
      (p) => spine(p.y),
    );
  }
  for (const s of [-1, 1]) {
    if (light) {
      binding(chain(42, (t) => face(s * 0.067, mix(0.968, 1.46, t), 0.005)), 0.006, wool, 0.85, (p) => spine(p.y));
      continue;
    }
    binding(
      chain(42, (t) => {
        const y = mix(0.924, 1.39, t);
        return face(s * (0.138 + 0.018 * Math.sin(y * 14)) * width, y, 0.002);
      }),
      0.0016,
      wool,
      1.15,
      (p) => spine(p.y),
    );
    for (const collar of [false, true]) {
      const cut = collar
        ? [[0.016, 1.459, 0.082, 1.47], [0.029, 1.444, 0.135, 1.449], [0.041, 1.418, 0.149, 1.407], [
          0.064,
          1.383,
          0.169,
          1.349,
        ]]
        : s < 0
        ? [[0.014, 1.414, 0.058, 1.417], [-0.019, 1.35, 0.078, 1.363], [-0.056, 1.282, 0.101, 1.316], [
          -0.088,
          1.206,
          0.119,
          1.267,
        ]]
        : [[0.021, 1.41, 0.054, 1.411], [0.007, 1.362, 0.089, 1.356], [-0.011, 1.303, 0.117, 1.30], [
          -0.014,
          1.256,
          0.049,
          1.245,
        ]];
      const lapel = (u, v) => {
        const [xi, yi, xo, yo] = sample(cut, v);
        const x = s * mix(xi, xo, u) * width, y = mix(yi, yo, u);
        const roll = 0.008 * Math.sin(u * Math.PI) + 0.002 * Math.sin(v * Math.PI) - 0.0018 * bell((u - 0.93) / 0.035);
        // Лацкан лежит поверх складок, его верхний край уходит под кокетку.
        const rise = 0.201 - (y - 1.25) * 0.189 - sq(x) * 1.83 - 0.053 * smooth(1.31, 1.454, y);
        const z = depth * rise + (collar ? 0.031 : s < 0 ? 0.016 : 0.008) + roll - 0.025 * smooth(1.418, 1.478, y);
        if (collar) {
          const pinned = face(x, y, 0.012 + roll - 0.021 * smooth(1.414, 1.458, y));
          return pinned.setZ(mix(z, pinned.z, 0.78));
        }
        if (slim && !collar) return V3(x, y + 0.046 * v, z - 0.007 * v);
        return V3(x, y, z);
      };
      panel(
        size(16),
        size(26),
        (u, v) => {
          const p = lapel(u, v);
          put(
            p,
            wool,
            (0.76 + 0.18 * u + 0.12 * v - 0.24 * bell((u - 0.929) / 0.035)) * (collar ? 1.15 : 1),
            p.x,
            p.y,
            spine(p.y),
          );
        },
        false,
        s > 0,
      );
      for (const edge of [(t) => lapel(1, t), (t) => lapel(t, 1), (t) => lapel(0, 1 - t), (t) => lapel(t, 0)]) {
        panel(size(22), 4, (t, d) => {
          const p = edge(t);
          p.z -= (collar ? 0.018 : 0.032) * d;
          put(p, shadow, 0.92 - 0.67 * d, t * 0.153, d * 0.054, spine(p.y));
        });
        binding(chain(22, edge), 0.0037, wool, 0.85, (p) => spine(p.y));
      }
      binding(
        [...chain(22, (t) => lapel(0.948, t * 0.968)), ...chain(16, (t) => lapel(0.948 - t * 0.932, 0.968)).slice(1)],
        0.00125,
        wool,
        1.35,
        (p) => spine(p.y),
      );
    }
  }
  // Пуговицы с ободком, парой отверстий и ниткой.
  kind = -1;
  snow = 0.17;
  for (const y of (light ? [1.379, 1.285, 1.191, 1.097] : slim ? [1.217, 1.126, 1.024] : [1.163, 1.057])) {
    const origin = face(light ? 0.078 : slim ? 0.016 : 0.043, y, 0.008), r = light ? 0.008 : slim ? 0.017 : 0.018;
    const lip = [[1.24, -0.005, 0.35], [1.04, 0.002, 0.63], [0.91, 0.006, 1.65], [0.74, 0.005, 0.84], [
      0.65,
      0.002,
      0.55,
    ], [
      0.52,
      0.003,
      1.15,
    ], [0.001, 0.0035, 0.88]];
    const horn = color(light ? '#b6a79b' : slim ? '#302e27' : '#2f211c');
    panel(size(24), lip.length - 1, (u, v, i) => {
      const [a, z, k] = lip[i], x = Math.cos(u * tau) * a * r, dy = Math.sin(u * tau) * a * r;
      put(origin.clone().add(V3(x, dy, z - 0.17 * x)), horn, k, x, dy, spine(y));
    }, true);
    for (const s of [-1, 1]) {
      binding(
        [
          V3(origin.x + s * 0.004, y - 0.0017, origin.z + 0.003),
          V3(origin.x + s * 0.004, y + 0.0017, origin.z + 0.003),
        ],
        0.002,
        rubber,
        0.23,
        spine(y),
      );
    }
    binding(
      [V3(origin.x - 0.004, y, origin.z + 0.004), V3(origin.x + 0.004, y, origin.z + 0.005)],
      0.0011,
      trim,
      0.85,
      spine(y),
    );
  }

  // Полы пальто лежат друг на друге и свободно свисают с колен.
  // В каждой строке высота и вынос по центру, ширина, высота и вынос сбоку.
  const skirt = [
    [0.937, -0.103, 0.218, 0.886, -0.097],
    [1.029, 0.025, 0.267, 0.889, 0.013],
    [1.072, 0.154, 0.279, 0.879, 0.137],
    [1.079, 0.246, 0.276, 0.857, 0.202],
    [1.072, 0.345, 0.258, 0.798, 0.254],
    [1.046, 0.438, 0.25, 0.771, 0.305],
    [0.986, 0.499, 0.248, 0.746, 0.362],
    [0.916, 0.511, 0.256, 0.736, 0.412],
    [0.842, 0.525, 0.264, 0.726, 0.448],
    [0.799, 0.538, 0.27, 0.711, 0.478],
  ];
  const shift = slim ? 0.041 : -0.012;
  for (const s of [1, -1]) {
    kind = light ? 2 : 0;
    snow = slim ? 0.74 : 0.93;
    const drape = (u, v) => {
      const [y, z, w, ys, zs] = sample(skirt, v), turn = smooth(0.41, 0.78, v), fall = smooth(0.34, 1, v);
      const side = Math.sin(1.71 * u), down = 1 - Math.cos(1.71 * u), over = s < 0;
      const split = slim && !light ? smooth(0.475, 0.88, v) : 0;
      const centre = mix(over ? 0.049 : -0.035, s * 0.151, split);
      const x = mix(centre, s * w * (slim ? 0.833 : 1.027), side),
        roll = bell((u - 0.008) / 0.021) + bell((v - 0.995) / 0.011);
      const a = x * 28 + Math.sin(v * 4 + phase) * 1.15 + phase,
        gather = Math.sin(a * 1.6) + 0.48 * Math.sin(a * 2.7 + 0.3 * v) + 0.26 * Math.sin(a * 4.3);
      const pleat = bell((x - s * (0.136 + 0.023 * Math.sin(v * 7))) / 0.013),
        bunch = bell((v - 0.26 + 0.052 * Math.sin(6 * u + s)) / 0.044);
      const fold = (0.005 + 0.012 * fall + 0.009 * sq(u)) * gather + 0.005 * ridge(7 * x, 12 * v, s + 3) -
        0.014 * pleat -
        0.024 * bunch + 0.004 * roll -
        0.013 * bell((v - 0.449 + 0.095 * Math.sin(5 * u + s)) / 0.028) * sq(u);
      const lift = (over ? 0.011 : -0.004) * bell(u / 0.34);
      const X = x + shift * smooth(0.05, 0.46, v) + s * sq(side) * (fold * 0.72 + 0.008 * turn);
      const Z = mix(z, zs, Math.pow(down, 2.25)) + turn * (fold + lift) + s * (slim ? 0.019 : -0.013) * side;
      const pressure = slim ? 0.012 * bell((X - 0.084) / 0.058) * bell((Z - 0.415) / 0.06) : 0;
      const Y = mix(y - (slim ? 0.017 : 0), ys, Math.pow(down, 1.74)) +
        (1 - turn) * (fold + lift - 0.012 * bell(x / 0.04)) +
        fall * (0.016 * Math.sin(a + 0.7) + 0.006 * gather + (over ? -0.008 : 0.019)) - pressure;
      const contact = bell((Z - 0.344) / 0.14) * bell((X - 0.02) / 0.164);
      return [
        V3(X, Y, Z),
        (0.98 - 0.52 * contact - 0.25 * pleat - 0.34 * bunch - 0.27 * sq(u) - 0.16 * bell((u - 0.035) / 0.015) +
          0.07 * gather) *
        (0.62 + 0.38 * smooth(0.87, 1.02, Y) + 0.36 * turn),
      ];
    };
    panel(
      size(45),
      size(52),
      (u, v) => {
        const [p, ao] = drape(u, v);
        put(p, dress, ao, u * 0.36 + s * 0.05, v * 0.727);
      },
      false,
      s > 0,
    );
    // Заворачиваем край внутрь, чтобы снизу была видна подкладка.
    kind = 0;
    for (const hem of light ? [true] : [false, true]) {
      const edge = (t, k) => drape(hem ? t : k, hem ? 1 - k : t)[0];
      const pts = chain(50, (t) => edge(t, 0));
      binding(pts, 0.006, shadow, 1.02, 0, [1, 1, 0]);
      const stitching = chain(50, (t) => edge(t, 0.017));
      binding(stitching, 0.0017, dress, 1.33, 0, [1, 1, 0]);
      panel(size(50), 3, (t, k) => {
        const p = edge(t, 0.025 * k);
        p.y -= 0.014 * k * (hem ? 0.36 : 1);
        p.z -= 0.017 * k;
        put(p, shadow, 0.98 - 0.54 * k, t * 0.49, k * 0.02);
      });
    }
    const dart = chain(43, (t) => drape(0.586 + 0.025 * Math.sin(7 * t), t)[0]);
    binding(dart, 0.0021, shadow, 1.32, 0, [1, 0, 0]);

    // Штанины сгибаются в колене независимо от пол пальто.
    const knee = shift + s * (slim ? 0.074 : 0.095),
      ankle = knee + (slim ? -0.028 : 0.021 * s),
      z0 = 0.399 + (slim ? 0.019 : -0.016) * s;
    const floor = 0.95 - 0.55 / h - 0.006, bootZ = z0 + (s < 0 ? 0.034 : -0.049), f = slim ? 0.915 : 1;
    bone = s < 0 ? 6 : 7;
    soles[bone - 6] = V3(ankle, floor, bootZ + 0.044);
    const leg = [
      [s * 0.09, 0.955, -0.041, 0.081, 0.099],
      [s * 0.101, 0.958, 0.075, 0.084, 0.097],
      [knee, 0.951, 0.226, 0.087, 0.10],
      [knee, 0.937, z0 - 0.063, 0.09, 0.10],
      [knee, 0.909, z0, 0.091, 0.099],
      [knee, 0.842, z0 + 0.005, 0.095, 0.095],
      [mix(knee, ankle, 0.5), 0.737, mix(z0, bootZ, 0.41), 0.084, 0.092],
      [ankle, 0.653, bootZ, 0.08, 0.08],
      [ankle, 0.596, bootZ, 0.084, 0.074],
      [ankle, 0.562, bootZ, 0.073, 0.064],
      [ankle, 0.562, bootZ, 0.047, 0.045],
    ];
    if (light) {
      leg.splice(7, 4, [ankle, 0.616, bootZ, 0.061, 0.063], [ankle, 0.518, bootZ, 0.042, 0.044], [
        ankle,
        0.425,
        bootZ,
        0.04,
        0.043,
      ]);
    }
    kind = light ? -2 : 1;
    snow = 0.39;
    sweep(leg, 34, 41, [0, 1, 0], (at, r, d, a, t, l, x, z) => {
      const roll = light ? 0 : 0.006 * Math.sin(a * 6 + t * 7) + ridge(z * 3 + 7, x * 2, l * 30) * 0.014;
      const b = smooth(0.33, 0.9, t), seam = bell((z - 0.07) / 0.096);
      const hide = 1 - 0.18 * smooth(0.57, 0.33, t);
      const p = at(f * r * hide + roll * b, f * d * hide + 0.8 * roll * b);
      p.y -= 0.027 * smooth(0.56, 0.26, t);
      put(
        p,
        trousers,
        (0.53 + 0.47 * b) * (1 - 0.22 * seam - 0.25 * bell((p.y - 0.786) / 0.045)),
        a * 0.083,
        l,
        -smooth(0.45, 0.86, t),
      );
    });
    // Сапоги с рантом, складками у щиколотки и отворотом.
    const outward = slim ? (s < 0 ? -0.15 : 0.048) : (s < 0 ? -0.203 : 0.118);
    const bootRows = [
      [0, 0.054, 0.129, 0.048, 0.42],
      [0.005, 0.06, 0.139, 0.05, 0.8],
      [0.025, 0.06, 0.14, 0.05, 1],
      [0.03, 0.062, 0.141, 0.05, 1.5],
      [0.035, 0.06, 0.138, 0.05, 0.55],
      [0.044, 0.059, 0.136, 0.05, 1.1],
      [0.06, 0.058, 0.132, 0.049, 1],
      [0.074, 0.055, 0.121, 0.043, 1.09],
      [0.084, 0.054, 0.097, 0.023, 0.96],
      [0.102, 0.056, 0.079, 0.005, 1.05],
      [0.123, 0.059, 0.072, -0.002, 0.85],
      [0.136, 0.064, 0.076, -0.004, 1.19],
      [0.144, 0.059, 0.072, -0.004, 0.76],
      [0.149, 0.068, 0.08, -0.003, 1.04],
      [0.165, 0.068, 0.082, -0.004, 1.17],
      [0.17, 0.065, 0.078, -0.004, 0.64],
      [0.18, 0.065, 0.079, -0.004, 0.89],
      [0.205, 0.069, 0.081, -0.003, 1],
      [0.214, 0.069, 0.08, -0.003, 0.51],
      [0.22, 0.075, 0.084, -0.004, 1.13],
      [0.244, 0.076, 0.085, -0.004, 0.97],
      [0.25, 0.071, 0.081, -0.004, 0.6],
      [0.26, 0.058, 0.067, -0.004, 0.56],
    ];
    if (light) bootRows.splice(10, 13, [0.112, 0.055, 0.064, 0, 0.94], [0.116, 0.038, 0.049, 0, 0.48]);
    kind = -0.88;
    snow = 0.52;
    panel(size(41), bootRows.length - 1, (u, v, i) => {
      const [y, w, d, cz, ao] = bootRows[i], a = u * tau, sn = Math.sin(a), cs = Math.cos(a);
      const r = Math.pow(Math.abs(sn) ** 2.55 + Math.abs(cs) ** 2.55, -1 / 2.55);
      const x = w * r * sn, z = cz + d * r * cs, cuff = smooth(0.078, 0.132, y);
      const p = V3(
        ankle + x * Math.cos(outward) + z * Math.sin(outward),
        floor + y + 0.008 * smooth(0.129, 0.197, z) +
          cuff * (0.005 * Math.sin(a * 3 + v * 5) + 0.003 * ridge(x * 41, 7, z * 32)),
        bootZ + z * Math.cos(outward) - x * Math.sin(outward),
      );
      put(p, i < 4 ? rubber : foot, ao * (0.8 + 0.2 * cs), a * 0.09, y, -1);
    }, true);
  }

  // Рукав от плеча до манжеты. Ближе к кисти вес переходит на отдельную кость,
  // поэтому при вдохе ладонь остаётся на колене.
  for (const s of [-1, 1]) {
    const right = s > 0, pull = slim && right, reach = slim && !right;
    const A = slim ? 0.866 : 1,
      W = right
        ? (slim ? [0.122, 1.218, 0.302] : [0.105, 1.175, 0.327])
        : slim
        ? [-0.022, 1.108, 0.343]
        : [-0.058, 1.099, 0.345];
    const wrist = V3(...W);
    const arm = [
      [0.114 * s, 1.373, -0.016, 0.062],
      [0.175 * s * A, 1.362, -0.009, 0.090],
      [0.216 * s * A, 1.331, 0.012, 0.096],
      [0.233 * s * A, 1.279, 0.055, 0.092],
      [0.244 * s * A, 1.221, 0.105, 0.087],
      [0.243 * s * A, pull ? 1.179 : 1.156, pull ? 0.147 : 0.166, 0.091],
      [pull ? 0.206 : s * (reach ? 0.17 : 0.225), pull ? 1.178 : right ? 1.169 : 1.136, pull ? 0.185 : 0.228, 0.087],
      [
        ...(pull
          ? [0.169, 1.195, 0.221]
          : reach
          ? [-0.1, 1.112, 0.275]
          : right
          ? [0.172, 1.167, 0.279]
          : [-0.152, 1.117, 0.287]),
        0.079,
      ],
      [...W, 0.069],
    ];
    const axis = wrist.clone().sub(V3(...arm[7])).normalize();
    const weight = (t) => t < 0.51 ? smooth(0.51, 0.21, t) : -smooth(0.55, 0.965, t);
    kind = light ? 0.76 : 0;
    snow = 1.24;
    bone = right ? 11 : 10;
    const seam = [], cuff = [];
    sweep(arm, 44, 74, [0, 0, 1], (at, r, d, a, t, l, x, z) => {
      const wr = t + 0.061 * Math.sin(a + phase + s) - 0.032 * Math.sin(2 * a + t * 7 + s),
        axilla = bell((wr - 0.383) / 0.026);
      const bend = bell((wr - 0.552) / 0.034) + 0.89 * bell((wr - 0.712) / 0.022) + 0.64 * bell((wr - 0.815) / 0.027);
      const high = bell((wr - 0.495) / 0.052) + 0.76 * bell((wr - 0.655) / 0.044);
      const elbow = smooth(0.2, 0.48, t) * smooth(0.96, 0.75, t), crease = bell((t - 0.882) / 0.014);
      const dart = bell((t - 0.226 - 0.062 * z) / 0.014);
      const fold = 0.003 * high - 0.011 * bend - 0.007 * axilla - 0.0035 * dart - 0.004 * crease +
        0.004 * smooth(0.902, 0.997, t) +
        (0.002 + 0.006 * elbow) * ridge(l * 23 + z * 2, x * 2 + s + 5, z * 2 + 9) + 0.0027 * Math.sin(6 * a + 7 * t);
      const R = (A * r + fold) * (light ? 0.813 : 1), p = at(R, R * (1 + 0.055 * Math.sin(a * 2 + phase)));
      const ao = (0.95 - 0.38 * bend - 0.21 * axilla - 0.29 * crease - 0.26 * dart + 0.042 * Math.sin(4 * a + t * 8)) *
        (1 - 0.31 * bell((t - 0.07) / 0.1)) * (1 - 0.2 * smooth(1.13, 1.058, p.y));
      put(p, wool, ao, a * 0.082, l, weight(t));
      if (t === 1) cuff.push(p);
      if (!a) seam.push(p);
    });
    // Толщина манжеты и тёмная подкладка внутри.
    const n = cuff.length - 1;
    panel(n, 5, (u, v, i) => {
      const q = cuff[Math.round(n * u)],
        k = [1, 0.99, 0.915, 0.852, 0.758, 0.48][i],
        off = [0, 0.004, 0.006, 0.003, -0.012, -0.024][i];
      const p = q.clone().sub(wrist).multiplyScalar(k).add(wrist).addScaledVector(axis, off);
      put(p, i > 2 ? shadow : wool, [1, 1.17, 1.05, 0.64, 0.38, 0.16][i], u * 0.44, v * 0.042, -1);
    }, true);
    binding(cuff, 0.0019, wool, 1.37, -1, [0, 1, 0]);
    binding(seam, 0.0018, shadow, 1.27, (p, t) => weight(t), [1, 0, 0]);
    // Резинка в рубчик и рукав свитера, выглядывающий из-под манжеты.
    kind = 1;
    snow = 0.16;
    const at = (t, w, d) => [...wrist.clone().addScaledVector(axis, t).toArray(), w, d];
    const edge = reach ? 0.034 : 0.019;
    sweep(
      [
        at(-0.048, 0.047, 0.045),
        at(-0.003, reach ? 0.051 : 0.046, 0.043),
        at(edge - 0.004, 0.044, 0.038),
        at(edge, 0.04, 0.034),
        at(edge - 0.003, 0.031, 0.026),
      ],
      56,
      12,
      [0, 1, 0],
      (rad, r, d, a, t, l) => {
        const rib = Math.cos(24 * a);
        put(
          rad(r + 0.0013 * rib, d + 0.0013 * rib),
          light ? wool : reach ? trim : knit,
          (0.69 + 0.22 * rib) * (0.53 + 0.47 * t),
          a * 0.042,
          l,
          -1,
        );
      },
    );

    // Ладонь с пятью согнутыми пальцами. Ось +z направлена вдоль кисти,
    // ось +y выходит с тыльной стороны ладони.
    const forward = V3(
      ...(pull
        ? [-0.76, -0.38, 0.427]
        : reach
        ? [0.78, -0.232, 0.586]
        : right
        ? [-0.803, -0.3, 0.55]
        : [0.48, -0.188, 0.86]),
    ).normalize();
    const cross = V3().crossVectors(V3(right ? 0.11 : -0.09, 1, pull ? 0.67 : 0.24), forward).normalize(),
      up = V3().crossVectors(forward, cross);
    const root = wrist.clone().addScaledVector(axis, edge - 0.005);
    const handPt = (x, y, z) =>
      root.clone().addScaledVector(forward, z).addScaledVector(cross, x).addScaledVector(up, y);
    const joint = (x, y, z, r, d = r) => [...handPt(x, y, z).toArray(), r, d];
    const glove = (p, n, m, ao, band = false, frayed = false) => {
      sweep(p, n, m, up.toArray(), (rad, r, d, a, t, l, x, z) => {
        const stripe = !light && band &&
          ((l > 0.053 && l < 0.062) || (l > 0.073 && l < 0.084 && Math.sin(a * 18 + l * 440) > 0) ||
            (l > 0.09 && l < 0.095));
        const wr = (light ? 0.903 : 1) + 0.022 * Math.sin(a * 5 + l * 89) + 0.022 * Math.sin(l * 223 + z);
        const shade = ao * (0.68 + 0.32 * z) * (0.88 + 0.12 * Math.sin(t * 5.7)) * (1 - 0.21 * bell((t - 0.64) / 0.04));
        const tip = frayed && t > 0.57 + 0.04 * Math.sin(3 * a);
        put(rad(r * wr, d * wr), tip ? bareTip : stripe ? trim : knit, shade, a * p[1][3], l, -1);
      });
    };
    const bareTip = color('#ad7361');
    snow = 0.4;
    kind = light ? -2 : 1;
    glove(
      [
        joint(0, 0, -0.031, 0.029, 0.028),
        joint(0, 0, 0.001, 0.035, 0.027),
        joint(0, -0.001, 0.031, 0.042, 0.026),
        joint(0, -0.002, 0.059, 0.046, 0.023),
        joint(0, -0.005, 0.076, 0.044, 0.019),
        joint(0, -0.011, 0.086, 0.037, 0.012),
        joint(0, -0.016, 0.091, 0.011, 0.002),
      ],
      26,
      20,
      1.13,
      reach,
    );
    for (let i = 0; i < 4; i++) {
      const x = (i - 1.5) * 0.021 * s, r = [0.0125, 0.0129, 0.012, 0.0108][i], l = [0.98, 1, 0.95, 0.79][i];
      const drop = Math.abs(x) * 0.122, k = (pull ? 1.43 : right ? 0.81 : 1) + i * 0.065;
      glove(
        [
          joint(x * 0.92, -0.001, 0.053, r * 1.20),
          joint(x, 0.001 - drop, 0.08, r * 1.15),
          joint(x * 1.012, -0.011 * k - drop, 0.084 + 0.026 * l, r),
          joint(x * 0.98, -0.024 * k * l - drop, 0.083 + 0.047 * l, r * 0.95),
          joint(x * 0.916, -0.044 * k * l - drop, 0.083 + 0.059 * l, r * 0.88),
          joint(x * 0.881, -0.05 * k * l - drop, 0.081 + 0.06 * l, r * 0.61),
          joint(x * 0.865, -0.054 * k * l - drop, 0.079 + 0.059 * l, 0.0004),
        ],
        14,
        16,
        1.03,
        false,
        pull && !light && i === 0,
      );
    }
    glove(
      [
        joint(-s * 0.022, -0.005, 0.018, 0.019),
        joint(-s * 0.038, -0.007, 0.043, 0.0185),
        joint(-s * 0.048, -0.014, 0.061, 0.016),
        joint(-s * 0.052, -0.026, 0.082, 0.014),
        joint(-s * 0.047, -0.034, 0.095, 0.011),
        joint(-s * 0.042, -0.034, 0.099, 0.0006),
      ],
      15,
      14,
      1.09,
    );
  }
  const geo = new THREE.BufferGeometry();
  for (
    const [name, values, n] of [['position', P, 3], ['uv', UV, 2], ['color', C, 3], ['finish', F, 2], [
      'skinWeight',
      weights,
      4,
    ]]
  ) {
    geo.setAttribute(name, new THREE.Float32BufferAttribute(values, n));
  }
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(joints), 4));
  geo.setIndex(I);
  geo.computeVertexNormals();
  // Сглаживаем нормали на стыках колец, сохраняя разрыв текстурных координат.
  const N = geo.attributes.normal;
  for (const [i, j] of joins) {
    const a = V3(N.getX(i) + N.getX(j), N.getY(i) + N.getY(j), N.getZ(i) + N.getZ(j)).normalize();
    N.setXYZ(i, a.x, a.y, a.z);
    N.setXYZ(j, a.x, a.y, a.z);
  }
  return { geo, soles };
}

// У лавки ровное сиденье, но тротуар под ногами наклонён. Один раз ставим
// каждую подошву на землю. Влияние поправки плавно сходит на нет к колену.
function fitBoots(soles, legs, scale, p, a, G) {
  const sn = Math.sin(a),
    cs = Math.cos(a),
    ground = (x, z) =>
      G.height(
        p.x + x * scale.x * cs + z * scale.z * sn,
        p.z - x * scale.x * sn + z * scale.z * cs,
      ) / scale.y;
  const base = ground(0, 0);
  soles.forEach((sole, i) => {
    const { x, z } = sole,
      leg = legs[i],
      dz = ground(x, z + 0.09) - ground(x, z - 0.09),
      dx = ground(x + 0.06, z) - ground(x - 0.06, z);
    leg.position.copy(sole);
    leg.position.y += clamp(ground(x, z) - base, -0.12, 0.12);
    leg.rotation.set(-Math.atan2(dz, 0.18), 0, Math.atan2(dx, 0.12));
  });
}
function benchPose(body, wrists, slim, t) {
  const breath = Math.sin(t * (slim ? 1.61 : 1.34)) + 0.22 * Math.sin(2.94 * t + 0.3),
    settle = Math.sin(t * (slim ? 0.53 : 0.43));
  const tug = Math.max(0, Math.sin(0.79 * t + 0.7)) ** 8;
  body.rotation.set(
    (slim ? 0.18 : 0.188) + 0.0065 * breath + 0.005 * settle,
    (slim ? -0.16 : 0.053) + 0.012 * settle,
    (slim ? 0.053 : -0.021) + 0.0055 * settle,
  );
  body.position.y = 0.98 + 0.0029 * breath;
  body.scale.z = 1 + 0.012 * breath;
  if (slim) {
    wrists[0].position.set(-0.006 * tug, 0.005 * tug, 0.0015 * settle);
    wrists[1].position.set(-0.009 * tug, 0.003 + 0.008 * tug + 0.0016 * breath, -0.004 * tug);
  } else {
    wrists[0].position.set(0.0018 * settle, 0.001 * breath, 0);
    wrists[1].position.set(-0.005 * tug + 0.0017 * settle, 0.0023 * breath, 0.002 * tug);
  }
}

export function benchOutfit(o, light, lite, skin) {
  if (o.k !== 'wool' || (o.face !== 1 && o.face !== 5)) return null;
  const slim = o.face === 5;
  const args = [slim, o.h, lite, light && o.cardi, light && o.top, light && skin], key = args.join();
  if (!outfits.has(key)) outfits.set(key, seatedClothes(...args));
  const { geo, soles } = outfits.get(key);
  woolMaterial ??= makeWool();
  return {
    geo,
    soles,
    material: woolMaterial,
    bind(body, wrists, legs, scale) {
      // Сетка общая для прогрева и игры. Позу и опору стоп храним отдельно у каждого персонажа.
      let grounded = false;
      body.userData.benchPose = (t, p, a, G) => {
        if (!grounded) {
          fitBoots(soles, legs, scale, p, a, G);
          grounded = true;
        }
        benchPose(body, wrists, slim, t);
      };
      benchPose(body, wrists, slim, 0);
    },
  };
}
