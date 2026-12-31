import { makeRoadway } from './roadway.js';
import * as THREE from 'three';
import { Q } from '../core/quality.js';
import { MOOD } from '../core/config.js';
import { box, clamp, merge, rod, thin } from '../core/utils.js';
import { AREA } from './area.js';
import { catalog, ringBox } from './catalog.js';
import { distSeg, inside } from './collision.js';
import { relief } from './terrain.js';
import { setHaze } from '../render/haze.js';

// Сутки: солнце садится, загораются окна, фонари и фары.
// Игровые сутки длятся 144 минуты, минута в игре это 6 секунд. Время берётся с часов, поэтому у всех игроков оно одно и то же без всякой связи.
export const DAY = 144 * 60;
const GC = Math.max(
  Q.by(2, 2.5, 3, 4),
  Math.sqrt((AREA.x1 - AREA.x0) * (AREA.z1 - AREA.z0) / Q.by(5.7e6, 3.7e6, 2.6e6, 1.5e6)),
); // клетка карты света, метров
export const NH = Q.by(7, 4, 3, 2); // сколько живых огней светит разом
export const N = {
  n: { value: 0 }, // ночь 0..1
  dusk: { value: 0 }, // закат и рассвет 0..1
  win: { value: 0 }, // какая доля окон горит
  t: { value: 0 },
  map: { value: null }, // карта света от фонарей, вид сверху
  // Готовые буферы для шейдеров, без упаковки векторов при каждой смене материала.
  P: { value: new Float32Array(NH * 4) },
  D: { value: new Float32Array(NH * 4) },
  C: { value: new Float32Array(NH * 3) },
  sky: { value: new THREE.Color(MOOD.fogColor) }, // свет из окна внутри подъезда и квартиры
  west: { value: new THREE.Vector3(-1, 0.05, 0.25).normalize() },
};
// [x, z, высота, вид]: 0 уличный столб, 1 шар во дворе, 2 лампа над подъездом, 3 витрина
export const LAMPS = [];

// ── свет в шейдерах: одна картинка сверху на все фонари и несколько живых огней ──
const C = THREE.ShaderChunk, f1 = (v) => v.toFixed(1);
export const NIGHT = `
varying vec4 vNP; uniform float uNi; uniform sampler2D tLm; uniform vec4 uHP[${NH}], uHD[${NH}]; uniform vec3 uHC[${NH}];
vec3 nightLit(vec3 nv) {
  vec3 P = vNP.xyz, N = normalize((vec4(nv, 0.) * viewMatrix).xyz), c = vec3(0.);
  vec3 m = texture2D(tLm, (P.xz - vec2(${f1(AREA.x0)}, ${f1(AREA.z0)})) / vec2(${f1(AREA.x1 - AREA.x0)}, ${
  f1(AREA.z1 - AREA.z0)
})).rgb; m *= m;
  float up = .34 + .66 * clamp(N.y * .75 + .25, 0., 1.);
  c += vec3(1., .60, .27) * 1.15 * m.r * exp(-max(P.y - 6.5, 0.) * .5) + vec3(1., .84, .60) * m.g * exp(-max(P.y - 3.2, 0.) * .6) + vec3(.92, .96, 1.) * m.b * exp(-max(P.y - 2.6, 0.) * .9);
  c *= up * uNi;
  P.y += vNP.w;
  for (int i = 0; i < ${NH}; i++) {
    if (uHP[i].w <= 0.) continue;
    vec3 L = uHP[i].xyz - P; float d = length(L); if (d > 46.) continue; L /= max(d, .01);
    float a = uHP[i].w / (1. + d * d * .045) * smoothstep(46., 24., d) * mix(uHD[i].w > -1. ? .5 : .12, 1., max(dot(L, N), 0.));
    if (uHD[i].w > -1.) a *= smoothstep(uHD[i].w, mix(uHD[i].w, 1., .55), dot(-L, uHD[i].xyz));
    c += uHC[i] * a;
  }
  return c;
}
`;
C.lights_pars_begin = NIGHT + C.lights_pars_begin;
C.lights_fragment_end +=
  '\nif (uNi > .004) reflectedLight.directDiffuse += nightLit(normal) * material.diffuseColor;\n';
relief.light = (s) => {
  if (!/lights_pars_begin/.test(s.fragmentShader)) return;
  s.uniforms.uNi = N.n;
  s.uniforms.tLm = N.map;
  s.uniforms.uHP = N.P;
  s.uniforms.uHD = N.D;
  s.uniforms.uHC = N.C;
};

// ── который час и что он делает со светом ──
const SUN = { winter: [8.2, 17.2], spring: [6.3, 19.6], summer: [5, 21.6], autumn: [7, 18.6] };
export const PARTS = ['', 'утро', 'день', 'вечер', 'ночь'];
let part = '', fixed = null;
export const clockNow = (k) => {
  if (fixed !== null) return fixed;
  const [a, b] = SUN[k];
  if (part === 'утро') return a + 0.2;
  if (part === 'день') return 13;
  if (part === 'вечер') return b - 0.1;
  if (part === 'ночь') return 23.2;
  return ((Date.now() / 1000 % DAY) / DAY) * 24;
};
export const dayPart = {
  get now() {
    return part;
  },
  set now(v) {
    part = PARTS.includes(v) ? v : '';
  },
  set hour(v) {
    fixed = v;
  },
};
const ss = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const K = (c) => new THREE.Color(c),
  DUSK = { fog: K('#d08c66'), top: K('#54628c'), sun: K('#ff9048') },
  DARK = { fog: K('#10161f'), top: K('#060a14'), sun: K('#8ea8d8'), snow: K('#1c232e') };
export const air = { fog: K('#fff'), top: K('#fff'), sun: K('#fff'), sunI: 1, env: 1, exposure: 1, cloud: 1, hour: 12 };
// ins: внутри дома горит свет, там ночь почти не чувствуется
export function tellTime(q, k, ins = 0) {
  const h = air.hour = clockNow(k), [a, b] = SUN[k];
  const n = 1 - ss(a - 0.9, a + 0.5, h) * (1 - ss(b - 0.4, b + 1, h)),
    d = Math.max(ss(a - 1, a, h) * (1 - ss(a, a + 1.5, h)), ss(b - 1.7, b - 0.2, h) * (1 - ss(b, b + 1.1, h)));
  N.n.value = n;
  N.dusk.value = d;
  N.win.value = h > 12
    ? 0.62 * ss(b - 0.9, b + 0.8, h) * (1 - 0.62 * ss(22.6, 24, h))
    : 0.24 - 0.2 * ss(0, 2, h) + 0.42 * ss(5, 7, h) * (1 - ss(a, a + 1.4, h));
  N.west.value.set(h > 12 ? -1 : 1, 0.05, h > 12 ? 0.25 : -0.3).normalize();
  setHaze(N.west.value, d, n);
  const dk = d * (1 - n) * 0.62, w = q.win;
  const far = w ? DARK.snow : DARK.fog;
  air.fog.set(q.fog).lerp(DUSK.fog, dk).lerp(far, n);
  air.top.set(q.top).lerp(DUSK.top, dk).lerp(DARK.top, n);
  air.sun.set(q.sun).lerp(DUSK.sun, d * 0.85).lerp(DARK.sun, n);
  air.sunI = q.sunI * (1 - 0.35 * d) * (1 - n) + 0.52 * n;
  air.env = q.env * (1 - 0.18 * d) * (1 - n) + 0.15 * n * (1 + ins * 5);
  air.exposure = q.exposure * (1 + 0.22 * n);
  air.cloud = q.cloud;
  N.sky.value.set(MOOD.fogColor).lerp(DARK.fog, n);
  return n;
}

// ── картинка света и сами огоньки ──
const REACH = [21, 13, 7, 9, 8], POWER = [0.85, 0.8, 0.55, 0.6, 0.05], HIGH = [8.6, 4.2, 2.6, 3, 4];
const SPOT =
  `varying vec3 vC; varying float vA; void main() { vec2 q = gl_PointCoord - .5; float r = length(q) * 2.; if (r > 1.) discard;
  float a = exp(-r * r * 26.) * 1.5 + exp(-r * 5.2) * .42 * (1. - r); gl_FragColor = vec4(vC * a * vA, 1.); }`;
const spots = (n, live) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute('aC', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute('aR', new THREE.BufferAttribute(new Float32Array(n), 1));
  if (live) { for (const k in g.attributes) g.attributes[k].setUsage(THREE.DynamicDrawUsage); }
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uNi: N.n, uPx: { value: 700 }, uD: { value: 0.004 } },
    vertexShader: `attribute vec3 aC; attribute float aR; uniform float uNi, uPx, uD; varying vec3 vC; varying float vA;
      void main() { vC = aC; vec4 v = relV(vec4(position, 1.)); float d = -v.z; v.xyz *= 1. - min(.45 / max(d, .5), .5);
        vA = ${
      live ? 'smoothstep(-.1, .3, uNi)' : 'uNi'
    } * exp(-uD * uD * d * d * .45) * step(.3, d); float s = aR * uPx / max(d, .3); vA *= min(1., s / 2.5); gl_PointSize = clamp(s, 2.5, 420.); gl_Position = projectionMatrix * v; }`,
    fragmentShader: SPOT,
  });
  const o = new THREE.Points(g, m);
  o.frustumCulled = false;
  o.renderOrder = 7;
  o.userData.live = true;
  return o;
};
const TONE = [[1, 0.58, 0.24], [1, 0.84, 0.58], [1, 0.8, 0.52], [0.8, 0.86, 1]], SIZE = [2.6, 1.7, 0.8, 0];

export function buildNight({ scene, world, city, D, road, line, lite }) {
  // столбы вдоль городских улиц за пределами двора
  const poles = [];
  const own = D.roads.filter((r) => ['residential', 'tertiary', 'unclassified'].includes(r.k)).map((r) => ({
    c: 1,
    w: 6.2,
    p: r.p,
  }));
  const houseAt = catalog(city.B, (h) => ringBox(h.p));
  const home = (x, z) =>
    houseAt(x, z).some((h) => Math.abs(h.x - x) < 150 && Math.abs(h.z - z) < 150 && inside(x, z, h.p));
  const onRoad = makeRoadway(city.roads.filter((r) => r.c < 3), []); // столб на проезжей части не ставим
  for (const r of [...city.roads, ...own]) {
    if (r.door || r.sand) continue;
    if (r.c > 2 || (r.c === 2 && r.w < 6)) continue;
    let s = 14, side = 1;
    for (let i = 1; i < r.p.length; i++) {
      const a = r.p[i - 1], b = r.p[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l;
      for (; s < l; s += 34) {
        const o = (r.w / 2 + 1.3) * side, x = a[0] + ux * s - uz * o, z = a[1] + uz * s + ux * o;
        side = -side;
        if (Math.max(Math.abs(x), Math.abs(z)) < 300) { // у двора ставим только там, где столбов ещё нет
          if (LAMPS.some((q) => q[3] < 2 && Math.hypot(q[0] - x, q[1] - z) < 26)) continue;
          if (world.circles.some((q) => Math.hypot(q[0] - x, q[1] - z) < q[2] + 0.5)) continue;
          if (world.segs.some((e) => !e.car && distSeg(x, z, [e.ax, e.az], [e.bx, e.bz]) < 1.2)) continue;
          if (road(x, z) > 0.2 || onRoad(x, z)) continue;
          world.circle(x, z, 0.14);
        } else if (city.roadAt(x, z) > 0.4 || onRoad(x, z) || home(x, z) || (r.c === 0 && line?.covers(x, z))) continue;
        const k = Math.sign(o) || 1;
        poles.push([x, z, Math.atan2(uz * k, -ux * k), LAMPS.length]); // последнее: какая лампа на столбе
        LAMPS.push([x + uz * k * 1.9, z - ux * k * 1.9, 8.75, 0]);
      }
      s -= l;
    }
  }
  const pole = merge([
    rod([0, 0, 0], [0, 8.4, 0], 0.13, '#8f8f8a', 0.075, 7),
    rod([0, 8.3, 0], [0, 8.8, 1.7], 0.04, '#8f8f8a', 0.035, 5),
    box(0.26, 0.11, 0.6, 0, 8.8, 1.9, '#3a3d40'),
  ]);
  const MAX = lite ? 60 : 140,
    im = new THREE.InstancedMesh(pole, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }), MAX);
  im.frustumCulled = false;
  im.count = 0;
  scene.add(im);
  const M = new THREE.Matrix4();
  let lx = 1e9, lz = 1e9;
  const near = (x, z) => {
    if (Math.hypot(x - lx, z - lz) < 25) return;
    lx = x;
    lz = z;
    const L = poles.map((q) => [(q[0] - x) ** 2 + (q[1] - z) ** 2, q]).filter((q) => q[0] < 260 ** 2 && !q[1].down)
      .sort((a, b) => a[0] - b[0]).slice(0, MAX);
    L.forEach(([, q], i) => im.setMatrixAt(i, M.makeRotationY(q[2]).setPosition(q[0], 0, q[1])));
    im.count = L.length;
    im.instanceMatrix.needsUpdate = true;
  };

  // карта света: GC метров на точку, корень для ровных переходов
  const W = Math.round((AREA.x1 - AREA.x0) / GC),
    H = Math.round((AREA.z1 - AREA.z0) / GC),
    A = new Uint8Array(W * H * 4);
  // из окон первых этажей на траву падает немного света
  const spill = [];
  for (const b of D.buildings) {
    if (!(b.l > 1 || b.p.length > 4) || Math.hypot(...b.p[0]) > 330) continue;
    let area = 0;
    b.p.forEach((q, i) => {
      const e = b.p[(i + 1) % b.p.length];
      area += q[0] * e[1] - e[0] * q[1];
    });
    b.p.forEach((q, i) => {
      const e = b.p[(i + 1) % b.p.length], l = Math.hypot(e[0] - q[0], e[1] - q[1]), s = Math.sign(area) || 1;
      if (l < 7) return;
      const nx = ((e[1] - q[1]) / l) * s, nz = (-(e[0] - q[0]) / l) * s;
      for (let d = 2.5; d < l; d += 4) {
        spill.push([q[0] + ((e[0] - q[0]) * d) / l + nx * 2.2, q[1] + ((e[1] - q[1]) * d) / l + nz * 2.2, 2, 4]);
      }
    });
  }
  // B: сетка w на h точек с угла i0, j0 общей карты
  const pour = ([x, z, , k], B, w, h0, i0, j0) => {
    const R = REACH[k],
      h = HIGH[k],
      ch = k === 0 ? 0 : k === 3 ? 2 : 1,
      wall = Math.max(Math.abs(x), Math.abs(z)) < 295 && k < 2;
    const u = (x - AREA.x0) / GC - 0.5 - i0, v = (z - AREA.z0) / GC - 0.5 - j0, n = R / GC;
    for (let j = Math.max(0, Math.ceil(v - n)); j <= Math.min(h0 - 1, v + n); j++) {
      for (let i = Math.max(0, Math.ceil(u - n)); i <= Math.min(w - 1, u + n); i++) {
        const d = Math.hypot(i - u, j - v) * GC;
        if (d > R) continue;
        let e = POWER[k] * (1 + (d / h) ** 2) ** -1.5 * (1 - (d / R) ** 2);
        if (wall && d > 3) { // за домом темно
          const X = AREA.x0 + (i + i0 + 0.5) * GC, Z = AREA.z0 + (j + j0 + 0.5) * GC, q = world.ray(x, z, X, Z, 2.6);
          if (q < 0.97 && (1 - q) * d > 2.2) e *= 0.06;
        }
        const o = (j * w + i) * 4 + ch, was = B[o] / 255;
        B[o] = Math.min(255, Math.sqrt(was * was + e) * 255);
      }
    }
  };
  for (const l of [...LAMPS, ...spill]) pour(l, A, W, H, 0, 0);
  const t = new THREE.DataTexture(A, W, H, THREE.RGBAFormat);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  N.map.value = thin(t); // карта уже на видеокарте: 7 МБ в памяти отпускаем

  const still = spots(LAMPS.length), P = still.geometry.attributes;
  LAMPS.forEach(([x, z, y, k], i) => {
    P.position.setXYZ(i, x, y, z);
    P.aC.setXYZ(i, ...TONE[k]);
    P.aR.setX(i, SIZE[k]);
  });
  const LIVE = 220, move = spots(LIVE, true), Q = move.geometry.attributes;
  scene.add(still, move);
  let cnt = 0, fires = [];
  const night = {
    poles,
    pole,
    lamps: LAMPS,
    // столб упал или вернулся: пересобрать ближние
    recount() {
      lx = 1e9;
    },
    // лампу i разбили или поменяли: огонёк и пятно света под ней. Всю карту не трогаем, только кусок вокруг
    relight(renderer, i) {
      const l = LAMPS[i], k = l[3], c = l.off ? [0, 0, 0] : TONE[k];
      P.aC.setXYZ(i, ...c);
      P.aC.needsUpdate = true;
      const n = Math.ceil(REACH[k] / GC) + 1,
        i0 = Math.max(0, Math.floor((l[0] - AREA.x0) / GC) - n),
        j0 = Math.max(0, Math.floor((l[1] - AREA.z0) / GC) - n),
        w = Math.min(W - i0, 2 * n + 1),
        h = Math.min(H - j0, 2 * n + 1);
      if (w < 1 || h < 1) return;
      const B = new Uint8Array(w * h * 4), far = REACH[k] + n * GC;
      for (const q of [...LAMPS, ...spill]) {
        if (!q.off && Math.abs(q[0] - l[0]) < far + 8 && Math.abs(q[1] - l[1]) < far + 8) pour(q, B, w, h, i0, j0);
      }
      const bit = new THREE.DataTexture(B, w, h, THREE.RGBAFormat);
      bit.needsUpdate = true;
      renderer.copyTextureToTexture(bit, N.map.value, null, new THREE.Vector2(i0, j0));
      bit.dispose();
    },
    // огонёк, который видно: фара, габарит, мигалка
    dot(x, y, z, c, size, k = 1) {
      if (cnt >= LIVE || k <= 0.01) return;
      Q.position.setXYZ(cnt, x, y, z);
      Q.aC.setXYZ(cnt, c[0] * k, c[1] * k, c[2] * k);
      Q.aR.setX(cnt++, size);
    },
    // огонь, который светит вокруг: cone это косинус угла, без него светит во все стороны
    shine(x, y, z, c, power, dir = null, cone = -1, first = 0) {
      if (power > 0.01) fires.push([x, y, z, c, power, dir, cone, first]);
    },
    begin() {
      cnt = 0;
      fires.length = 0;
    },
    end(cam, px, fog) {
      near(cam.x, cam.z);
      const on = N.n.value > 0.01;
      still.visible = on;
      move.visible = cnt > 0;
      for (const o of [still, move]) {
        o.material.uniforms.uPx.value = px;
        o.material.uniforms.uD.value = fog;
      }
      move.geometry.setDrawRange(0, cnt);
      if (cnt) { for (const k in Q) Q[k].needsUpdate = true; }
      N.P.needsUpdate = N.C.needsUpdate = N.D.needsUpdate = on;
      if (!on) return;
      for (const f of fires) f[8] = f[7] ? -1 : Math.hypot(f[0] - cam.x, f[2] - cam.z) - f[4] * 3;
      fires.sort((a, b) => a[8] - b[8]);
      for (let i = 0; i < NH; i++) {
        const f = fires[i], j = 4 * i, p = N.P.value;
        if (!f || f[8] > 70) {
          p[j + 3] = 0;
          continue;
        }
        p[j] = f[0];
        p[j + 1] = f[1] + relief.at(f[0], f[2]) - relief.e0;
        p[j + 2] = f[2];
        p[j + 3] = f[4];
        N.C.value.set(f[3], 3 * i);
        const d = f[5], dir = N.D.value;
        dir[j] = d ? d[0] : 0;
        dir[j + 1] = d ? d[1] : -1;
        dir[j + 2] = d ? d[2] : 0;
        dir[j + 3] = d ? f[6] : -2;
      }
    },
  };
  return night;
}
