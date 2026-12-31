import { lean } from '../render/geometry.js';
import { Q } from '../core/quality.js';
import * as THREE from 'three';
import { canvas, clamp, rng, thin } from '../core/utils.js';
import { relief } from './terrain.js';
import { cityDetails } from './city-details.js';
import { dec, GC, gh, gw } from './city-maps.js';
import { placeKits } from './yard-kits.js';
import { placeFarm } from './homestead.js';
import { AREA, PLACE, PLACES, TOWN } from './area.js';
import { GROVE, openGround, PLOTS, special, TILED } from './town-landmarks.js';
import { houseRoof, WALLS } from './town.js';
import { LANES, planted, ROWS, sandy, SOIL, WOODS } from './town-street.js';
import { HERE as BYRIVER, LIFE, PLOT_LANES, PLOT_TREES, SANDS } from './village-plot.js';
import { EXTRA } from '../core/config.js';
import { N } from './daytime.js';
import { S } from '../core/seasons.js';
import { makeRoadway } from './roadway.js';
import { onPlan, parkPlan } from './parking.js';
import { DOTS, patch, sewPatch } from './patches.js';
import { besideAny, catalog, insideAny, ringBox } from './catalog.js';
import { distSeg, inside } from './collision.js';
import { findArches, underArch } from './arches.js';
import { buildReeds, canalRuns, pondRing, ring, shoreLines } from './shore.js';
import { buildSigns, CAFE, markHuts, shopSpots } from './city-shops.js';

// Большая карта вокруг двора: дома, улицы, вода, зелень. Двор внутри квадрата ±300 построен отдельно и подробно.
export { AREA };
export const IN = 299.6;
// городские дома, которые заходят на землю двора: им нужны и место без деревьев, и тень у стен
export const cityRings = (D) =>
  D.city.b.map((q) => dec(q, 2)).filter((P) => P.some((p) => Math.max(Math.abs(p[0]), Math.abs(p[1])) < 306));
const THIN = Q.by(0, 0.25, 0.25, 0.55); // какую долю деревьев в лесу и на пустырях пропускаем, чтобы слабому было легче
const LEAFY = PLACES[PLACE].of === 'gomel'; // здесь в парке и у реки липы, клёны и берёзы, а не сосны
const FH = 2.8, CELL = 260, SEE = 640;

// ── листы фасадов: 4 окна в ширину, 4 этажа в высоту, нижний ряд это первый этаж ──
function facades(size) {
  const r = rng(515), Q = size / 4, out = new Uint8Array(size * size * 4 * 6), k = Q / 256;
  const noise = (g, a, n = 2600) => {
    for (let i = 0; i < n; i++) {
      g.fillStyle = r() < 0.5 ? `rgba(255,255,255,${a * r()})` : `rgba(0,0,0,${a * r()})`;
      const s = r.range(1, 5) * k;
      g.fillRect(r() * size, r() * size, s, s);
    }
    for (let i = 0; i < 70; i++) {
      const x = r() * size,
        h = r.range(0.1, 0.5) * size,
        w = r.range(4, 26) * k,
        y = r() * size,
        q = g.createLinearGradient(0, y, 0, y + h);
      q.addColorStop(0, `rgba(30,26,22,${a * 1.1})`);
      q.addColorStop(1, 'rgba(30,26,22,0)');
      g.fillStyle = q;
      g.fillRect(x, y, w, h);
    }
  };
  const win = (g, x, y, w, h, n, frame = '#dfe0dd') => {
    g.fillStyle = 'rgba(0,0,0,.35)';
    g.fillRect(x - 4 * k, y - 4 * k, w + 8 * k, h + 10 * k);
    g.fillStyle = r() < 0.72 ? frame : ['#8d8578', '#6f5b48', '#b9b3a6'][Math.floor(r() * 3)];
    g.fillRect(x, y, w, h);
    const m = 6 * k;
    for (let i = 0; i < n; i++) {
      const X = x + m + (i * (w - m)) / n, W = (w - m) / n - m, q = g.createLinearGradient(0, y, 0, y + h), d = r();
      q.addColorStop(0, d < 0.5 ? '#3b444c' : '#2a3036');
      q.addColorStop(0.6, '#1a1d20');
      q.addColorStop(1, '#14161a');
      g.fillStyle = q;
      g.fillRect(X, y + m, W, h - m * 2);
      if (r() < 0.7) {
        g.fillStyle = [
          'rgba(210,205,195,.5)',
          'rgba(170,150,130,.45)',
          'rgba(150,165,175,.4)',
          'rgba(190,120,100,.35)',
        ][Math.floor(r() * 4)];
        g.fillRect(X, y + m, W * r.range(0.25, 1), (h - m * 2) * r.range(0.5, 1));
      }
      g.fillStyle = 'rgba(190,210,225,.13)';
      g.beginPath();
      g.moveTo(X, y + m);
      g.lineTo(X + W * 0.6, y + m);
      g.lineTo(X, y + h * 0.7);
      g.fill();
    }
    g.fillStyle = '#9a9b98';
    g.fillRect(x - 6 * k, y + h, w + 12 * k, 5 * k);
  };
  const loggia = {}; // какой балкон нарисован в клетке: по нему ставим объёмный
  let spot = '';
  const balc = (g, x, y, c, glazed) => {
    loggia[spot] = [c, glazed];
    const w = 200 * k, X = x + 28 * k;
    if (glazed) win(g, X, y + 46 * k, w, 112 * k, 4);
    else {
      g.fillStyle = '#23272a';
      g.fillRect(X, y + 40 * k, w, 126 * k);
      win(g, X + 14 * k, y + 54 * k, 78 * k, 96 * k, 1);
      g.fillStyle = '#c8c5bc';
      g.fillRect(X + 104 * k, y + 54 * k, 62 * k, 112 * k);
      g.fillStyle = '#23282c';
      g.fillRect(X + 112 * k, y + 62 * k, 46 * k, 60 * k);
    }
    g.fillStyle = c;
    g.fillRect(X - 4 * k, y + 158 * k, w + 8 * k, 74 * k);
    g.fillStyle = 'rgba(0,0,0,.25)';
    for (let i = 0; i < 11; i++) g.fillRect(X + i * 19 * k, y + 160 * k, 2.4 * k, 70 * k);
    g.fillStyle = '#6f6f6c';
    g.fillRect(X - 8 * k, y + 232 * k, w + 16 * k, 10 * k);
    g.fillStyle = 'rgba(0,0,0,.35)';
    g.fillRect(X - 6 * k, y + 242 * k, w + 12 * k, 9 * k);
  };
  const door = (g, x, y) => {
    g.fillStyle = '#8f8f8b';
    g.fillRect(x + 36 * k, y + 28 * k, 184 * k, 20 * k);
    g.fillStyle = '#17191b';
    g.fillRect(x + 62 * k, y + 48 * k, 132 * k, 208 * k);
    g.fillStyle = ['#3f4a55', '#5a3b2e', '#4a5648'][Math.floor(r() * 3)];
    g.fillRect(x + 84 * k, y + 70 * k, 84 * k, 186 * k);
    g.fillStyle = 'rgba(255,255,255,.18)';
    g.fillRect(x + 90 * k, y + 78 * k, 3 * k, 170 * k);
  };
  for (let L = 0; L < 6; L++) {
    const [c, g] = canvas(size, size, true);
    g.fillStyle = ['#c9c6bf', '#c8bfae', '#cfc8b8', '#b9bdbf', '#cdc3b2', '#a5a6a4'][L];
    g.fillRect(0, 0, size, size);
    if (L === 1 || L === 4) {
      for (let y = 0; y < size; y += 9 * k) {
        for (let x = -((y / (9 * k)) % 2) * 15 * k; x < size; x += 30 * k) {
          const v = r.range(-14, 12);
          g.fillStyle = v > 0 ? `rgba(255,250,235,${v / 90})` : `rgba(70,45,25,${-v / 70})`;
          g.fillRect(x, y, 28 * k, 7.4 * k);
        }
        g.fillStyle = 'rgba(90,82,70,.3)';
        g.fillRect(0, y + 7.6 * k, size, 1.4 * k);
      }
    }
    if (L === 5) {
      for (let x = 0; x < size; x += 14 * k) {
        g.fillStyle = 'rgba(0,0,0,.16)';
        g.fillRect(x, 0, 4 * k, size);
        g.fillStyle = 'rgba(255,255,255,.12)';
        g.fillRect(x + 7 * k, 0, 3 * k, size);
      }
    }
    noise(g, L === 5 ? 0.22 : 0.13);
    // ряд row: 0 внизу листа
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 4; col++) {
        const x = col * Q, y = (3 - row) * Q;
        spot = [L, row, col].join();
        if (L === 0) {
          if (row === 0) {
            g.fillStyle = 'rgba(60,58,55,.55)';
            g.fillRect(x, y + 214 * k, Q, 42 * k);
            col === 2 ? door(g, x, y) : win(g, x + 62 * k, y + 60 * k, 132 * k, 118 * k, 2);
          } else if (col === 1 || col === 3) {
            balc(g, x, y, ['#b9b4a8', '#8fa0a8', '#c2ab8a', '#a7b096'][Math.floor(r() * 4)], r() < 0.55);
          } else win(g, x + 58 * k, y + 62 * k, 140 * k, 124 * k, col ? 3 : 2);
          g.fillStyle = 'rgba(55,52,48,.75)';
          g.fillRect(x, y, Q, 4 * k);
          g.fillRect(x, y, 4 * k, Q);
          g.fillStyle = 'rgba(255,255,255,.18)';
          g.fillRect(x + 4 * k, y + 4 * k, Q, 3 * k);
        }
        if (L === 1) {
          if (row === 0) {
            g.fillStyle = 'rgba(70,66,62,.6)';
            g.fillRect(x, y + 208 * k, Q, 48 * k);
            col === 2 ? door(g, x, y) : win(g, x + 66 * k, y + 56 * k, 124 * k, 120 * k, 2);
          } else if (col === 0) {
            balc(g, x, y, ['#a8a59c', '#93a3a0', '#b59f84'][Math.floor(r() * 3)], r() < 0.5);
          } else win(g, x + 66 * k, y + 60 * k, 124 * k, 122 * k, 2);
          g.fillStyle = 'rgba(90,84,74,.4)';
          g.fillRect(x, y, Q, 3 * k);
        }
        if (L === 2) {
          if (row === 0 && col === 3) {
            door(g, x, y);
          } else win(g, x + 34 * k, y + 50 * k, 188 * k, 140 * k, 3);
          if (row === 0) {
            g.fillStyle = 'rgba(80,72,64,.5)';
            g.fillRect(x, y + 212 * k, Q, 44 * k);
          }
        }
        if (L === 3) {
          if (row === 0) {
            win(g, x + 6 * k, y + 26 * k, 244 * k, 222 * k, 3, '#4a4f52');
          } else win(g, x + 10 * k, y + 74 * k, 236 * k, 108 * k, 4, '#6d7376');
          g.fillStyle = 'rgba(0,0,0,.2)';
          g.fillRect(x, y, Q, 3 * k);
        }
        if (L === 4) {
          if (col === 3 && row === 0) {
            door(g, x, y);
          } else if (col !== 2) win(g, x + 76 * k, y + 70 * k, 104 * k, 112 * k, 2);
          if (row === 0) {
            g.fillStyle = 'rgba(80,75,70,.7)';
            g.fillRect(x, y + 222 * k, Q, 34 * k);
          }
        }
        if (L === 5 && row === 0) {
          g.fillStyle = ['#5c6b62', '#6b5648', '#6d7074', '#596473'][col];
          g.fillRect(x + 22 * k, y + 40 * k, 212 * k, 216 * k);
          g.strokeStyle = 'rgba(0,0,0,.5)';
          g.lineWidth = 4 * k;
          g.strokeRect(x + 22 * k, y + 40 * k, 212 * k, 216 * k);
          g.beginPath();
          g.moveTo(x + 128 * k, y + 40 * k);
          g.lineTo(x + 128 * k, y + 256 * k);
          g.stroke();
        }
      }
    }
    // У текстуры v растёт вверх. Пишем сразу на место, без копии всего атласа.
    const data = g.getImageData(0, 0, size, size).data, w = size * 4;
    for (let y = 0; y < size; y++) out.set(data.subarray(y * w, (y + 1) * w), ((L + 1) * size - 1 - y) * w);
    c.width = c.height = 0;
  }
  const t = new THREE.DataArrayTexture(out, size, size, 6);
  t.format = THREE.RGBAFormat;
  t.type = THREE.UnsignedByteType;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = Math.min(8, Q.aniso);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  t.needsUpdate = true;
  t.userData.loggia = loggia;
  return thin(t);
}

export async function buildCity({ scene, D, T, world, trees, lite, breath, maps }) {
  // Город строится секунду, на слабой машине и пять. Одним куском страница на это время висела бы, поэтому
  // между делами и внутри длинных перечней отдыхаем. На порядок работы паузы не влияют
  let since = performance.now();
  const tired = () => performance.now() - since > 40;
  const rest = async (part) => { // part: какая доля города готова
    if (!tired()) return;
    await breath(42 + Math.round(part * 5));
    since = performance.now();
  };
  const C = D.city, r = rng(2027);
  const B = C.b.map((q) => ({ st: q[0], lv: q[1], p: dec(q, 2) })),
    roads = C.r.map((q) => ({ c: q[0], w: q[1] / 10, ln: q[2], p: dec(q, 3) })),
    A = {};
  if (TOWN) {
    for (const q of roads) if (sandy(q)) q.sand = true;
    for (const q of [...LANES, ...PLOT_LANES]) roads.push(q);
  }
  for (const k in C.a) A[k] = C.a[k].map((q) => dec(q));
  const canal = A.canal || [], inWater = insideAny(A.water);
  // ── что где лежит ── посчитал фоновый поток, пока собирался двор: см. city-maps.js
  let { m1, m2, m3 } = maps;
  await rest(0.1);
  const at = (m, x, z, ch) => {
    const i = Math.floor((x - AREA.x0) / GC), j = Math.floor((z - AREA.z0) / GC);
    return i < 0 || j < 0 || i >= gw || j >= gh ? 0 : m[(j * gw + i) * 4 + ch];
  };

  // ── земля, дороги, вода одним материалом. k: 0 земля, 1 бордюр, 2 дорожка, 3 стоянка, 4 асфальт, 5 площадка, 6 вода, 7 песок, 8 зебра, 9 берег, 10 край площадки, 11 отмостка ──
  const cells = new Map(),
    cell = (x, z) => {
      const k = Math.floor((x - AREA.x0) / CELL) * 100 + Math.floor((z - AREA.z0) / CELL);
      let c = cells.get(k);
      if (!c) cells.set(k, c = { g: patch(), b: { P: [], N: [], U: [], S: [], C: [], I: [] } });
      return c;
    };
  let press = null, sag = () => 0; // sag: насколько нарисованная земля ниже (минус) настоящей
  const tri = (kind, a, b, c) => {
      if (kind && press) {
        const low = (p) => relief.at(p[0], p[1]) - (kind === 9 ? p[6] || 0 : 0), h0 = low(a), h1 = low(b), h2 = low(c);
        for (const [i, j, k] of DOTS) {
          press(a[0] * i + b[0] * j + c[0] * k, a[1] * i + b[1] * j + c[1] * k, h0 * i + h1 * j + h2 * k);
        }
      }
      cell((a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3).g[kind].push(a, b, c);
    },
    zone = (p) => Math.max(Math.abs(p[0]), Math.abs(p[1])) < 450,
    town = (p) => p[0] > AREA.x0 && p[0] < AREA.x1 && p[1] > AREA.z0 && p[1] < AREA.z1,
    mid = (a, b) => a.map((v, i) => (v + b[i]) / 2);
  // рядом с двором рельеф неровный: там режем мельче, чтобы дорога легла по земле
  const tess = (kind, a, b, c, d = 0) => {
    const l = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]),
      ab = l(a, b),
      bc = l(b, c),
      ca = l(c, a),
      M = Math.max(ab, bc, ca);
    if (d < 9 && M > 9 && (M > 15 || zone(a) || zone(b) || zone(c))) {
      if (M === ab) {
        const m = mid(a, b);
        tess(kind, a, m, c, d + 1);
        tess(kind, m, b, c, d + 1);
      } else if (M === bc) {
        const m = mid(b, c);
        tess(kind, a, b, m, d + 1);
        tess(kind, a, m, c, d + 1);
      } else {
        const m = mid(c, a);
        tess(kind, a, b, m, d + 1);
        tess(kind, m, b, c, d + 1);
      }
      return;
    }
    tri(kind, a, b, c);
  };
  // поверх земли двора: сетка там мелкая, режем так же мелко и чуть приподнимаем
  const fine = (kind, a, b, c) => {
    const l = [[a, b, c], [b, c, a], [c, a, b]].map((t) => [Math.hypot(t[0][0] - t[1][0], t[0][1] - t[1][1]), t]);
    const [M, [p, q, o]] = l.sort((x, y) => y[0] - x[0])[0];
    if (M < 2.6) {
      return tri(
        kind,
        ...[a, b, c].map((
          v,
        ) => [...v.slice(0, 6), -clamp((303 - Math.max(Math.abs(v[0]), Math.abs(v[1]))) / 6, 0, 1) * 0.035]),
      );
    }
    const m = p.slice(0, 6).map((v, k) => (v + q[k]) / 2);
    fine(kind, p, m, o);
    fine(kind, m, q, o);
  };
  // Двор рисует землю сам, но проспект срезает его угол: там кладём городскую дорогу с разметкой
  const out = (p, kind) =>
    Math.max(Math.abs(p[0]), Math.abs(p[1])) > 297 || ((kind === 1 || kind === 4) && Math.hypot(p[0], p[1]) > 291);
  // огромная стоянка идёт по земле с её буграми: режем чаще, чтобы машины не висели и не тонули
  const knead = (kind, a, b, c, d = 0) => {
    const l = [[a, b, c], [b, c, a], [c, a, b]].map((t) => [Math.hypot(t[0][0] - t[1][0], t[0][1] - t[1][1]), t]);
    const [M, [p, q, o]] = l.sort((x, y) => y[0] - x[0])[0];
    if (M < 5.5 || d > 12) return tri(kind, a, b, c);
    const m = mid(p, q);
    knead(kind, p, m, o, d + 1);
    knead(kind, m, q, o, d + 1);
  };
  const poly = (kind, p, ln = 0, plan = null) => {
    const X = p.map((q) => q[0]), Z = p.map((q) => q[1]);
    const rough = kind === 3 && Math.max(Math.max(...X) - Math.min(...X), Math.max(...Z) - Math.min(...Z)) > 130;
    const V = p.map((q) => new THREE.Vector2(q[0], q[1]));
    for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(V, [])) {
      const f = [p[i], p[j], p[k]].map((q) => [q[0], q[1], ...(plan ? onPlan(plan, q[0], q[1]) : [0, 0]), 0, ln]);
      (rough ? knead : tess)(kind, ...f);
    }
  };
  // Проспект на карте это две линии, туда и обратно. Ищем у каждой вторую половину: тогда двойная сплошная
  // одна, посередине, а не по одной на каждой половине, и полосы половин не наезжают друг на друга
  {
    const big = roads.filter((q) => q.c === 0), sides = [];
    for (const o of big) for (let j = 1; j < o.p.length; j++) sides.push([o.p[j - 1], o.p[j], o]);
    const sideAt = catalog(sides, ([c, e]) => [
      Math.min(c[0], e[0]) - 25,
      Math.min(c[1], e[1]) - 25,
      Math.max(c[0], e[0]) + 25,
      Math.max(c[1], e[1]) + 25,
    ]);
    for (const q of big) {
      let got = 0, n = 0, sum = 0;
      for (let i = 1; i < q.p.length; i++) {
        const a = q.p[i - 1], b = q.p[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        const ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l;
        for (let s = Math.min(6, l / 2); s < l; s += 24) {
          const x = a[0] + ux * s, z = a[1] + uz * s;
          let best = 24;
          for (const [c, e, o] of sideAt(x, z)) {
            if (o === q) continue;
            const vx = e[0] - c[0], vz = e[1] - c[1], L = Math.hypot(vx, vz) || 1;
            if ((vx * ux + vz * uz) / L > -0.94) continue;
            const t = ((x - c[0]) * vx + (z - c[1]) * vz) / L;
            if (t < -4 || t > L + 4) continue;
            best = Math.min(best, Math.abs((x - c[0]) * vz - (z - c[1]) * vx) / L);
          }
          n++;
          if (best > 5 && best < 24) got++, sum += best;
        }
      }
      if (got > n * 0.6) q.twin = sum / got;
    }
  }
  await rest(0.15);
  const halfW = (q) => q.twin && q.twin < q.w && q.twin > q.w - 4 ? q.twin : q.w;
  // Карта режет улицу на куски разной ширины. Кусок, который её продолжает, даёт стыку общий угол и общую ширину,
  // иначе на дороге ступенька и клин травы
  const nodes = new Map();
  for (const q of roads) {
    if (q.c > 2) continue;
    for (const [p, to] of [[q.p[0], q.p[1]], [q.p.at(-1), q.p.at(-2)]]) {
      const l = Math.hypot(to[0] - p[0], to[1] - p[1]) || 1, k = p.join();
      if (!nodes.has(k)) nodes.set(k, []);
      nodes.get(k).push({ q, w: halfW(q), x: (to[0] - p[0]) / l, z: (to[1] - p[1]) / l });
    }
  }
  const next = (q, p) => {
    const L = nodes.get(p.join()), me = L.find((o) => o.q === q);
    let best = null, c = -0.8;
    for (const o of L) {
      if (o.q === q || (o.q.c < 2) !== (q.c < 2)) continue;
      const d = o.x * me.x + o.z * me.z;
      if (d < c) c = d, best = o;
    }
    return best;
  };
  for (const q of roads) if (q.c < 3) q.join = [next(q, q.p[0]), next(q, q.p.at(-1))];
  // шаг нарезки ленты: на бугре чаще, чтобы полотно лежало ровно там, где едут колёса
  const pace = (a, b, l) => {
    const y = (t) => relief.at(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t);
    let n = Math.ceil(l / (zone(a) || zone(b) ? 7 : 11));
    for (; l / n > 3; n = Math.ceil(n * 1.5)) {
      let e = 0;
      for (let k = 0; k < n && e < 0.05; k++) {
        const p = y(k / n), q = y((k + 1) / n);
        for (const t of [0.25, 0.5, 0.75]) e = Math.max(e, Math.abs(y((k + t) / n) - p - (q - p) * t));
      }
      if (e < 0.05) break;
    }
    return n;
  };
  const ribbon = (kind, P, w0, ln = 0, join = [], dip = null) => { // лента с аккуратными поворотами
    const Q = [], Y = Array.isArray(ln) ? ln : null, H = []; // у канала свой уровень в каждой точке
    for (let i = 0; i < P.length; i++) {
      if (i) {
        const a = P[i - 1],
          b = P[i],
          l = Math.hypot(b[0] - a[0], b[1] - a[1]),
          n = pace(a, b, l);
        for (let k = 1; k < n; k++) {
          Q.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
          if (Y) H.push(Y[i - 1] + ((Y[i] - Y[i - 1]) * k) / n);
        }
      }
      Q.push(P[i]);
      if (Y) H.push(Y[i]);
    }
    let L = null, s = 0;
    const [J0, J1] = join, end = Q.length - 1;
    for (let i = 0; i < Q.length; i++) {
      const J = i ? i === end && J1 : J0, w = J ? Math.max(w0, J.w + w0 - join.w) : w0;
      const a = Q[Math.max(0, i - 1)],
        b = Q[Math.min(Q.length - 1, i + 1)],
        p = Q[i],
        d1 = i ? [p[0] - a[0], p[1] - a[1]] : J0 ? [-J0.x, -J0.z] : [b[0] - p[0], b[1] - p[1]],
        d2 = i < end ? [b[0] - p[0], b[1] - p[1]] : J1 ? [J1.x, J1.z] : d1,
        l1 = Math.hypot(...d1) || 1,
        l2 = Math.hypot(...d2) || 1,
        u1 = [d1[0] / l1, d1[1] / l1],
        u2 = [d2[0] / l2, d2[1] / l2];
      let nx = -(u1[1] + u2[1]), nz = u1[0] + u2[0];
      const n = Math.hypot(nx, nz) || 1;
      nx /= n;
      nz /= n;
      const k = 1 / Math.max(0.45, -u1[1] * nx + u1[0] * nz);
      if (i) s += l1;
      const h = (w / 2) * k,
        g = Y ? H[i] : ln,
        E = [[p[0] - nx * h, p[1] - nz * h, -w / 2, s, w / 2, g], [p[0] + nx * h, p[1] + nz * h, w / 2, s, w / 2, g]];
      if (kind === 9) E[0][6] = 0.14, E[1][6] = 0;
      if (dip && (i ? i === end && dip[1] : dip[0])) E[0][6] = E[1][6] = 0.16; // конец уходит под асфальт
      if (L && (out(E[0], kind) || out(L[0], kind))) {
        const inn = [...E, ...L].filter((v) => Math.max(Math.abs(v[0]), Math.abs(v[1])) < 300).length;
        // на границе двора кладём оба: крупный кусок закрывает щель между мелкой и крупной нарезкой
        for (const put of [inn && fine, inn < 4 && tri]) {
          if (!put) continue;
          if (kind === 9) { // сухой край берега опущен под дорожки, сама кромка воды на месте
            const m = (F) => F[0].map((v, k) => k === 6 ? 0 : v + (F[1][k] - v) * 0.3), a = m(L), b = m(E);
            put(kind, L[0], E[0], b);
            put(kind, L[0], b, a);
            put(kind, a, b, E[1]);
            put(kind, a, E[1], L[1]);
            continue;
          }
          put(kind, L[0], E[0], E[1]);
          put(kind, L[0], E[1], L[1]);
        }
      }
      L = E;
    }
  };
  {
    const ax = (a, b, big = 1e9, lo = a + 500, hi = b - 500) => {
        const L = [a];
        while (L.at(-1) < b) {
          const v = L.at(-1), s = v >= -460 && v < 460 ? 5 : v < lo || v >= hi ? 52 : v > big ? 15.6 : 10.4;
          let n = v + s;
          if (v < -460 && n > -460) n = -460;
          if (v < -300 && n > -300) n = -300;
          if (v < 300 && n > 300) n = 300;
          if (v < 460 && v >= 300 && n > 460) n = 460;
          L.push(Math.min(b, n));
        }
        return L;
      },
      X = ax(AREA.x0 - 500, AREA.x1 + 500, lite ? 1050 : 1e9),
      Z = ax(AREA.z0 - 500, AREA.z1 + 500);
    const W = X.length, V = [];
    for (const z of Z) {
      for (const x of X) {
        V.push([x, z, 0, 0, 0, 0, Math.max(Math.abs(x), Math.abs(z)) < 299 ? 0.3 : 0, relief.at(x, z)]);
      }
    }
    for (let j = 1; j < Z.length; j++) {
      for (let i = 1; i < W; i++) {
        if (X[i - 1] >= -295 && X[i] <= 295 && Z[j - 1] >= -295 && Z[j] <= 295) continue; // край заходит под двор: без щели
        const a = V[(j - 1) * W + i - 1], b = V[j * W + i - 1], c = V[j * W + i], d = V[(j - 1) * W + i];
        tri(0, a, b, c);
        tri(0, a, c, d);
      }
    }
    // земля крупнее дороги и на буграх вылезала бы поверх асфальта: такие места чуть опускаем
    const table = (L) => {
        const t = new Uint16Array(Math.ceil(L.at(-1) - L[0]) + 2);
        for (let i = 0, k = 0; i < t.length; i++) {
          while (k < L.length - 2 && L[k + 1] <= L[0] + i) k++;
          t[i] = k;
        }
        return (v) => {
          let k = t[Math.max(0, Math.min(t.length - 1, Math.floor(v - L[0])))];
          if (k < L.length - 2 && v >= L[k + 1]) k++;
          return k;
        };
      },
      ix = table(X),
      iz = table(Z);
    press = (x, z, h) => {
      const i = ix(x),
        j = iz(z),
        u = (x - X[i]) / (X[i + 1] - X[i]),
        v = (z - Z[j]) / (Z[j + 1] - Z[j]),
        a = V[j * W + i],
        c = V[(j + 1) * W + i + 1],
        m = v > u ? V[(j + 1) * W + i] : V[j * W + i + 1],
        g = v > u ? a[7] * (1 - v) + m[7] * (v - u) + c[7] * u : a[7] * (1 - u) + m[7] * (u - v) + c[7] * v,
        e = g - h + 0.015;
      if (e > 0.02) { for (const q of [a, m, c]) q[6] = Math.max(q[6], e); }
    };
    sag = (x, z) => {
      if (Math.max(Math.abs(x), Math.abs(z)) < 296) return 0;
      const i = ix(x),
        j = iz(z),
        u = (x - X[i]) / (X[i + 1] - X[i]),
        v = (z - Z[j]) / (Z[j + 1] - Z[j]),
        y = (q) => q[7] - q[6],
        a = y(V[j * W + i]),
        c = y(V[(j + 1) * W + i + 1]),
        m = y(v > u ? V[(j + 1) * W + i] : V[j * W + i + 1]);
      return (v > u ? a * (1 - v) + m * (v - u) + c * u : a * (1 - u) + m * (u - v) + c * v) - relief.at(x, z);
    };
  }
  // в маленьком городе улица среди частных домов без бордюра: по краям асфальта пыльная обочина
  const soft = new Set();
  if (TOWN && !D.town.big) {
    const own = new Map(), key = (x, z) => Math.floor(x / 40) * 4096 + Math.floor(z / 40);
    for (const b of D.town.b) {
      const k = key(b[2] / 10, b[3] / 10), e = own.get(k) || [0, 0];
      e[b[0] === 4 ? 0 : 1] += b[0] === 5 ? 0 : 1;
      own.set(k, e);
    }
    for (const q of roads) {
      if (q.c !== 2 || q.w > 6.5 || q.p[0][0] < AREA.x0) continue;
      let a = 0, b = 0;
      for (const p of q.p) {
        for (const i of [-40, 0, 40]) {
          for (const j of [-40, 0, 40]) {
            const e = own.get(key(p[0] + i, p[1] + j));
            if (e) a += e[0], b += e[1] * 2;
          }
        }
      }
      if (a > b) soft.add(q);
    }
  }
  for (const q of roads) {
    if (tired()) await rest(0.2);
    if (q.c > 2) continue;
    Object.assign(q.join, { w: halfW(q) });
    if (q.sand) continue;
    if (!soft.has(q)) {
      ribbon(1, q.p, halfW(q) + 0.34, 0, q.join);
      continue;
    }
    for (const e of [-1, 1]) {
      const o = e * (halfW(q) / 2 + 0.42);
      const P = q.p.map((p, i) => {
        const a = q.p[Math.max(0, i - 1)], b = q.p[Math.min(q.p.length - 1, i + 1)];
        const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        return [p[0] - ((b[1] - a[1]) / l) * o, p[1] + ((b[0] - a[0]) / l) * o];
      });
      ribbon(7, P, 1.5);
    }
  }
  // дорожки: вдоль больших улиц плитка с бордюром, во дворах старый асфальт, кое-где бетонные плиты
  {
    const big = new Map(), key = (x, z) => Math.round(x / 24) + ',' + Math.round(z / 24);
    for (const q of roads) {
      if (q.c > 1) continue;
      for (let i = 1; i < q.p.length; i++) {
        const [a, b] = [q.p[i - 1], q.p[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, n = Math.ceil(l / 12);
        const o = { x: (b[0] - a[0]) / l, z: (b[1] - a[1]) / l };
        for (let k = 0; k <= n; k++) big.set(key(a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n), o);
      }
    }
    const kind = (q) => {
      if (q.ln) return 1; // на карте отмечено: плитка
      const a = q.p[0], b = q.p.at(-1), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, m = q.p[q.p.length >> 1];
      for (const [i, j] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const o = big.get(key(m[0] + i * 24, m[1] + j * 24));
        if (o && l > 14 && Math.abs(o.x * (b[0] - a[0]) + o.z * (b[1] - a[1])) / l > 0.93) return 1;
      }
      const h = Math.abs(Math.sin(a[0] * 12.98 + a[1] * 78.23) * 4375.5) % 1;
      return h < 0.13 && q.w < 2.6 ? 2 : 0;
    };
    // Проезд и стоянка лежат сверху: дорожку обрываем у края асфальта. Иначе на уклоне она вылезала поверх него
    const under = makeRoadway(roads.filter((q) => q.c < 3), A.lot);
    const cutOff = (q) => {
      const D = [], out = [];
      let any = false;
      q.p.forEach((p, i) => {
        const a = q.p[i - 1], n = i ? Math.ceil(Math.hypot(p[0] - a[0], p[1] - a[1]) / 0.5) || 1 : 1;
        for (let k = i ? 1 : n; k <= n; k++) {
          const v = i && k < n ? [a[0] + ((p[0] - a[0]) * k) / n, a[1] + ((p[1] - a[1]) * k) / n] : p;
          const on = under(v[0], v[1]);
          any ||= on;
          D.push({ v, node: k === n, on });
        }
      });
      if (!any) return [[q.p, null]];
      for (let i = 0; i < D.length;) {
        if (D[i].on) {
          i++;
          continue;
        }
        let j = i;
        while (j + 1 < D.length && !D[j + 1].on) j++;
        const a = Math.max(0, i - 2), b = Math.min(D.length - 1, j + 2); // метр внахлёст: косой стык без щели
        if (j - i > 1) {
          const P = D.slice(a, b + 1).filter((o, k) => o.node || !k || k === b - a || a + k === i || a + k === j).map((
            o,
          ) => o.v);
          out.push([P, [a < i, b > j]]);
        }
        i = j + 1;
      }
      return out;
    };
    for (const q of roads) {
      if (tired()) await rest(0.25);
      if (q.c < 3) continue;
      const foot = q.c === 3, k = foot ? kind(q) : 0;
      for (const [P, dip] of cutOff(q)) ribbon(foot ? 2 : 7, P, foot ? q.w + 0.3 : q.w, k, [], dip);
    }
  }
  const asphalt = makeRoadway(roads.filter((q) => q.c < 3), []);
  const paved = makeRoadway(roads.filter((q) => q.c < 3), A.lot);
  // отмостка: метровая полоса вдоль стен, где плитами, где старым асфальтом. Полполосы прячется под домом
  for (const h of B) {
    if (tired()) await rest(0.3);
    if (h.lv < 2 && h.st !== 3) continue;
    const P = ring(h.p), a = P[0], b = P[1], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    ribbon(11, [m, ...P.slice(1), m], 2.1, Math.abs(Math.round(a[0] * 7 + a[1] * 3)) % 5 < 2 ? 2 : 0);
  }
  // бордюр стоянки: узкая полоса снаружи по краю, на въезде и у соседней стоянки разрыв
  for (const p of A.lot) {
    if (tired()) await rest(0.3);
    const R = ring(p), n = R.length - 1;
    for (let i = 0; i < n; i++) {
      const a = R[i], b = R[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (l < 0.4) continue;
      const ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l, m = Math.ceil(l / 0.7);
      const at = (s, o) => [a[0] + ux * s + uz * o, a[1] + uz * s - ux * o]; // o: сколько метров наружу
      let from = null;
      for (let k = 0; k <= m; k++) {
        const free = k < m && !paved(...at((l * (k + 0.5)) / m, 0.5));
        if (free && from === null) from = k;
        if (free || from === null) continue;
        ribbon(1, [at(from ? (l * from) / m : -0.3, 0.16), at(k === m ? l + 0.3 : (l * k) / m, 0.16)], 0.36);
        from = null;
      }
    }
  }
  for (const p of A.lot) {
    if (tired()) await rest(0.35);
    const plan = parkPlan(p, asphalt);
    poly(3, p, plan ? plan.code : 0, plan);
  }
  for (const q of roads) {
    if (tired()) await rest(0.4);
    if (q.c < 3) {
      if (q.sand) ribbon(4, q.p, halfW(q) + 3.4, -7, q.join);
      else ribbon(4, q.p, halfW(q), q.c === 0 ? Math.max(2, q.ln) + (q.twin ? 0.25 : 0) : q.c === 1 ? 2 : 0, q.join);
    }
  }
  for (const p of A.pitch) poly(5, p);
  for (const p of A.yard) poly(7, p);
  for (const p of SOIL) poly(7, p, 3);
  for (const p of SANDS) poly(7, p, -2), ribbon(10, ring(p), 1.7, 7.4);
  for (const p of A.pitch) ribbon(10, ring(p), 1.7, 5); // неровный край: трава наползает на песок
  for (const p of A.yard) ribbon(10, ring(p), 1.7, 7);
  for (const p of A.water) poly(6, pondRing(p), relief.level(p));
  for (const q of canalRuns(A.water, canal)) ribbon(6, q.p, 8.2, q.y);
  const shore = shoreLines(A.water, canal);
  for (const q of shore) ribbon(9, q.p, 6, q.level);
  await rest(0.45);
  // ближайшая точка на дорогах класса не ниже top
  const beside = (x, z, top) => {
    let e = null;
    for (const q of roads) {
      if (q.c > top) continue;
      for (let i = 1; i < q.p.length; i++) {
        const a = q.p[i - 1], b = q.p[i], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
        if (e && Math.max(Math.abs(x - a[0]), Math.abs(z - a[1])) - l > e.d) continue;
        const t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (l * l), 0, 1), X = a[0] + dx * t, Z = a[1] + dz * t;
        const d = Math.hypot(x - X, z - Z);
        if (!e || d < e.d) e = { d, x: X, z: Z, ux: dx / l, uz: dz / l, w: q.w };
      }
    }
    return e;
  };
  // ── зебры: там, где тротуар пересекает улицу. У каждой два синих знака ──
  const zebras = [];
  {
    const at = new Map(), key = (x, z) => Math.floor(x / 60) + ',' + Math.floor(z / 60);
    for (const q of roads) {
      if (q.sand || (q.c !== 1 && (q.c !== 2 || q.w < 6))) continue;
      for (let i = 1; i < q.p.length; i++) {
        const a = q.p[i - 1], b = q.p[i], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 30), seen = new Set();
        for (let k = 0; k <= n; k++) {
          const c = key(a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n);
          if (!seen.has(c)) (at.get(c) || at.set(c, []).get(c)).push([a, b, q]);
          seen.add(c);
        }
      }
    }
    for (const f of roads) {
      if (f.c < 3) continue;
      for (let i = 1; i < f.p.length; i++) {
        const a = f.p[i - 1], b = f.p[i], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz);
        for (const [c, d, q] of at.get(key((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)) || []) {
          const ex = d[0] - c[0], ez = d[1] - c[1], m = Math.hypot(ex, ez), D = dx * ez - dz * ex;
          if (Math.abs(D) < 0.6 * l * m) continue;
          const t = ((c[0] - a[0]) * ez - (c[1] - a[1]) * ex) / D, u = ((c[0] - a[0]) * dz - (c[1] - a[1]) * dx) / D;
          if (t < 0 || t > 1 || u < 0 || u > 1) continue;
          const x = a[0] + dx * t, z = a[1] + dz * t;
          if (Math.max(Math.abs(x), Math.abs(z)) < 312 || relief.depth(x, z) > 0) continue;
          if (zebras.some((o) => Math.hypot(o.x - x, o.z - z) < 24)) continue;
          zebras.push({ x, z, ux: ex / m, uz: ez / m, w: q.w, c: q.c });
        }
      }
    }
    // в остальном городе переходы и светофоры стоят там, где они есть на карте
    if (TOWN) {
      const grid = new Map(), C0 = 40;
      for (const q of roads) {
        if (q.c > 2 || q.w < 5.4) continue;
        for (let i = 1; i < q.p.length; i++) {
          const a = q.p[i - 1], b = q.p[i];
          for (let u = Math.floor((Math.min(a[0], b[0]) - 4) / C0); u <= (Math.max(a[0], b[0]) + 4) / C0; u++) {
            for (let v = Math.floor((Math.min(a[1], b[1]) - 4) / C0); v <= (Math.max(a[1], b[1]) + 4) / C0; v++) {
              const k = u * 4096 + v;
              (grid.get(k) || grid.set(k, []).get(k)).push([a, b, q]);
            }
          }
        }
      }
      const real = [];
      for (const [x, z, sig] of D.town.x.cross || []) {
        let e = null;
        for (const [a, b, q] of grid.get(Math.floor(x / C0) * 4096 + Math.floor(z / C0)) || []) {
          const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
          const t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (l * l), 0, 1);
          const X = a[0] + dx * t, Z = a[1] + dz * t, d = Math.hypot(x - X, z - Z);
          if (d < 3 && (!e || d < e.d - 0.2)) e = { d, x: X, z: Z, ux: dx / l, uz: dz / l, q };
        }
        if (!e || relief.depth(x, z) > 0 || !(x > AREA.x0)) continue;
        if (real.some((o) => Math.hypot(o.x - e.x, o.z - e.z) < 5 && Math.abs(o.ux * e.ux + o.uz * e.uz) > 0.7)) {
          continue;
        }
        real.push({ x: e.x, z: e.z, ux: e.ux, uz: e.uz, w: halfW(e.q), c: 1, sig, twin: !!e.q.twin });
      }
      const kept = zebras.filter((o) => real.every((e) => Math.hypot(o.x - e.x, o.z - e.z) > 40));
      zebras.length = 0;
      zebras.push(...real, ...kept);
    }
    for (const [x, z] of EXTRA.wideZebras) {
      const e = beside(x, z, 0);
      zebras.push({ x: e.x, z: e.z, ux: e.ux, uz: e.uz, w: e.w, c: 0 });
    }
    for (const o of zebras) {
      const h = o.w / 2 - 0.15;
      // полоса поперёк дороги: d метров вдоль улицы от середины, m сдвиг рисунка
      const band = (d, w, c, m = 0) => {
        const x = o.x + o.ux * d, z = o.z + o.uz * d;
        ribbon(8, [[x + o.uz * (h - m), z - o.ux * (h - m)], [x - o.uz * h, z + o.ux * h]], w, c);
      };
      band(0, o.c ? 4 : 5, o.sig ? -1 : o.c);
      if (o.sig) { // стоп-линия: на односторонней половине во всю ширину, на обычной улице по своей полосе
        for (const s of o.twin ? [-1] : [-1, 1]) {
          const x = o.x + o.ux * s * 3.6, z = o.z + o.uz * s * 3.6, k = o.twin ? h : 0.15;
          // правая сторона по ходу движения
          const at = (v) => [x + o.uz * v * s, z - o.ux * v * s];
          ribbon(8, [at(h), at(-k + (o.twin ? 0 : 0.3))], 0.4, -3);
        }
      }
      if (o.c) continue;
      for (const s of [-1, 1]) { // перед широким переходом жёлтый пунктир и белые шашечки
        band(s * 3.5, 0.6, 2);
        band(s * 5.2, 0.4, -1);
        band(s * 5.6, 0.4, -1, 0.475);
      }
    }
  }
  await rest(0.45);
  // ── перекрёстки: полосы и линия края через пересечение не идут ──
  if (TOWN) {
    const at = new Map(), key = (p) => Math.round(p[0] * 5) * 1e6 + Math.round(p[1] * 5);
    for (const q of roads) {
      if (q.c > 2 || q.w < 4.5) continue;
      q.p.forEach((p, i) => {
        const k = key(p), a = q.p[Math.max(0, i - 1)], b = q.p[Math.min(q.p.length - 1, i + 1)];
        const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        (at.get(k) || at.set(k, []).get(k)).push({
          q,
          p,
          ux: (b[0] - a[0]) / l,
          uz: (b[1] - a[1]) / l,
          end: i === 0 ? 1 : i === q.p.length - 1 ? -1 : 0, // куда от узла уходит дорога
        });
      });
    }
    for (const L of at.values()) {
      if (L.length < 2) continue;
      const m = L.reduce((a, b) => (b.q.c - a.q.c || a.q.w - b.q.w) < 0 ? b : a);
      if (m.q.c > 1 || !(m.p[0] > AREA.x0)) continue;
      const side = [0, 0], w = halfW(m.q); // насколько широко раскрыта каждая сторона
      for (const o of L) {
        const sin = m.ux * o.uz - m.uz * o.ux;
        if (o === m || Math.abs(sin) < 0.5) continue;
        const h = halfW(o.q) / 2 / Math.abs(sin) + 0.4;
        for (const s of o.end ? [Math.sign(sin * o.end)] : [-1, 1]) {
          side[s > 0 ? 1 : 0] = Math.max(side[s > 0 ? 1 : 0], h);
        }
      }
      const [x, z] = m.p,
        put = (h, u0, u1) => { // u: поперёк улицы, плюс в сторону (-uz, ux)
          const c = (u0 + u1) / 2, X = x - m.uz * c, Z = z + m.ux * c;
          ribbon(12, [[X - m.ux * h, Z - m.uz * h], [X + m.ux * h, Z + m.uz * h]], u1 - u0, 1);
        };
      const both = Math.min(side[0], side[1]);
      if (both) put(both, -w / 2, w / 2);
      // боковой проезд: открываем только край, а с улицы пошире и половину до осевой
      side.forEach((h, i) => {
        if (h <= both + 0.5) return;
        const k = h > 3.2 && !m.q.twin ? 0.35 : w / 2 - 0.9;
        if (i) put(h, k, w / 2);
        else put(h, -w / 2, -k);
      });
    }
  }
  const flow = { value: 0 },
    zenith = { value: new THREE.Vector3(1, 1, 1) },
    gm = new THREE.MeshStandardMaterial({ roughness: 1 });
  S.on((q) => { // во сколько раз небо над головой темнее и синее, чем у горизонта
    const a = new THREE.Color(q.top), b = new THREE.Color(q.fog);
    zenith.value.set(a.r / b.r, a.g / b.g, a.b / b.b);
  });
  gm.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      tN: { value: T.noise },
      tS: { value: T.snow.map },
      tG: { value: T.grass.map },
      tL: { value: T.lawn },
      tAs: { value: T.asphalt.map },
      tD: { value: T.wear },
      tP: { value: T.paver },
      uT: flow,
      uZen: zenith,
      uWin: S.win,
      uGreen: S.green,
      uTint: S.tint,
      uFall: S.fall,
    });
    s.vertexShader =
      'attribute float aK; attribute vec4 aQ; varying float vK, vE; varying vec4 vQ; varying vec3 vP;\n' +
      s.vertexShader.replace(
        '#include <beginnormal_vertex>',
        'vec3 objectNormal = normalize(vec3(eAt(position.xz - vec2(1., 0.)) - eAt(position.xz + vec2(1., 0.)), 2., eAt(position.xz - vec2(0., 1.)) - eAt(position.xz + vec2(0., 1.))));',
      ).replace(
        '#include <fog_vertex>',
        '#include <fog_vertex>\nvK = aK; vQ = aQ; vP = position; vE = eAt(position.xz); gl_Position.z -= position.y * 6e-5 * gl_Position.w;',
      );
    s.fragmentShader =
      'varying float vK, vE; varying vec4 vQ; varying vec3 vP; uniform sampler2D tN, tS, tG, tL, tAs, tD, tP; uniform float uWin, uGreen, uFall, uT; uniform vec3 uTint, uZen; float gR, gW = 0., gRip = 0.;\n' +
      s.fragmentShader.replace(
        '#include <color_fragment>',
        `
      if (max(abs(vP.x), abs(vP.z)) < ${
          IN.toFixed(1)
        } && ((abs(vK - 4.) > .5 && abs(vK - 1.) > .5) || dot(vP.xz, vP.xz) < 84681.) && (vK > .5 || max(abs(vP.x), abs(vP.z)) < 295.)) discard;
      vec2 w = vP.xz; float n0 = texture2D(tN, w * .011).r, n1 = texture2D(tN, w * .06).g, n2 = texture2D(tN, w * .31).b, n3 = texture2D(tN, w * 1.7).a; mat2 ro = mat2(.8, .6, -.6, .8);
      vec3 snow = mix(texture2D(tS, w / 4.1).rgb, texture2D(tS, ro * w / 6.7).rgb, smoothstep(.4, .6, n1)) * mix(.80, 1.04, n0) * mix(.9, 1.05, n1);
      vec3 gr = texture2D(tG, w / 2.3).rgb * mix(.7, 1.25, n1);
      vec3 lv = mix(texture2D(tL, w / 1.9).rgb, texture2D(tL, ro * w / 3.7).rgb, smoothstep(.35, .65, n2)) * uTint * 1.62 * mix(.72, 1.16, n0) * mix(.8, 1.12, n1); // трава как во дворе: иначе на стыке видна граница
      lv = mix(vec3(dot(lv, vec3(.3, .55, .15))) * vec3(1.06, 1., .72), lv, .7); lv = mix(lv, lv * vec3(1.32, 1.1, .8), smoothstep(.5, .72, n0 * .45 + n2 * .55) * .6);
      lv = mix(lv, gr * vec3(1.15, 1.02, .85), smoothstep(.60, .74, n1 * .6 + n2 * .4) * .55); gr = mix(gr, lv, uGreen * smoothstep(.10, .32, n1 * .55 + n2 * .45));
      vec2 lw = w * 9. + n2 * 2., lc = floor(lw); float lh = fract(sin(dot(lc, vec2(41.3, 17.9))) * 9631.7), lea = step(1. - uFall * (.16 + .25 * smoothstep(.55, .75, n1)), lh) * step(length((fract(lw) - .5) * vec2(1., 1.5)), .46);
      vec3 leafC = mix(vec3(.50, .29, .05), vec3(.36, .12, .03), fract(lh * 13.)) * mix(.6, 1.1, fract(lh * 31.));
      vec2 pq = vQ.xy / 2.4, pdx = dFdx(pq), pdy = dFdy(pq); float px2 = fwidth(vQ.y), pxx = max(fwidth(vQ.x), 1e-4); float bare = mix(1., smoothstep(.0, .10, n0 * .3 + n1 * .5 + n2 * .28 + n3 * .10 - .72), uWin); vec3 land = mix(mix(snow, gr, bare), leafC, lea * (1. - uWin));
      vec3 as = mix(texture2D(tAs, w / 2.4).rgb, texture2D(tAs, ro * w / 2.9).rgb, smoothstep(.4, .6, n2)), dm = texture2D(tD, mat2(.93, .37, -.37, .93) * w / 22.).rgb;
      vec3 rd = mix(vec3(.098, .093, .087), as, .4) * mix(1.02, 1.3, step(vQ.w, .5)) * mix(.88, 1.1, n0) * mix(.93, 1.05, n1); rd *= 1. - .6 * smoothstep(.12, .6, dm.r) * mix(1., .4, step(.5, vQ.w)); rd = mix(rd, rd * vec3(.72, .74, .78), smoothstep(.1, .3, dm.g) * .6);
      float edge = vQ.z > 0. ? smoothstep(vQ.z, vQ.z - 1.1, abs(vQ.x)) : 1.; vec3 slush = mix(snow * vec3(.55, .52, .48), rd * .8, smoothstep(.35, .6, n1 * .5 + n2 * .3 + edge * .2)); vec3 c = land; gR = .95; float k = floor(vK + .5), soft = 1.; if (k == 11.) k = 2.; if (k == 12.) k = 3.;
      if (k == 10.) { k = floor(vQ.w + .5); soft = smoothstep(-.12, .16, vQ.x + (n2 - .5) * 1.1 + (n3 - .5) * .6); if (vQ.x < 0. && soft < .4) discard; }
      if (k == 1.) { c = mix(vec3(.21, .205, .195) * mix(.7, 1.1, n2), snow * .8, uWin * .7); }
      else if (k == 2.) { float e = vQ.z - .15 - abs(vQ.x), ty = floor(vQ.w + .5), gap = 0.; vec3 dust = vec3(.170, .150, .120) * mix(.75, 1.1, n3), pth; // e: сколько до края дорожки
        if (ty == 1.) { pth = textureGrad(tP, pq, pdx, pdy).rgb * mix(.46, .62, n0) * mix(.84, 1.08, n1) * vec3(1.05, 1., .93); pth = mix(pth, vec3(.31, .30, .285) * mix(.75, 1.08, n2), clamp((.1 - e) / pxx + .5, 0., 1.) * min(1., .12 / pxx)); pth *= 1. - .45 * smoothstep(.035, .0, abs(e - .1)) * min(1., .04 / pxx); }
        else { pth = mix(vec3(.098, .093, .087), as, .42) * vec3(1.62, 1.53, 1.40) * mix(.84, 1.12, n0) * mix(.88, 1.08, n1);
          pth = mix(pth, pth * mix(vec3(.62, .64, .68), vec3(.86, .87, .9), dm.g), smoothstep(.1, .3, dm.g)); pth *= 1. - .3 * dm.b;
          if (ty == 2.) { vec2 sl = vec2(vQ.x + vQ.z - .15, vQ.y) / vec2(max(.5, vQ.z - .15), 1.5), sf = abs(fract(sl + .5) - .5) * vec2(vQ.z, 1.5), si = floor(sl); float sh = fract(sin(dot(si, vec2(12.98, 78.23))) * 4375.5); gap = 1. - smoothstep(.02, .04 + px2 * .6, min(sf.x + .015, sf.y)); pth = vec3(.225, .218, .203) * mix(.78, 1.1, sh) * mix(.82, 1.1, n2) * mix(.9, 1.06, n3); }
          pth = mix(pth, dust, smoothstep(.55, .0, e) * .55 + .35 * smoothstep(.55, .75, n1 * .6 + n2 * .4)); pth *= 1. - .62 * smoothstep(.12, .6, dm.r) * step(ty, 1.5); }
        vec3 wn = mix(snow * .74, as, smoothstep(.5, .62, n2)); c = mix(pth, wn, uWin); c = mix(c, leafC, lea * .5 * (1. - uWin));
        float gone = ty == 1. ? 0. : 1. - smoothstep(-.06, .10, e + (n2 - .5) * .34 + (n3 - .5) * .26); c = mix(c, mix(dust, land, smoothstep(.35, .8, gone)), max(gone, gap * .8 * smoothstep(.35, .6, n1 + n3 * .3)) * mix(1., .5, uWin)); c *= 1. - gap * .35 * (1. - uWin); gR = .9; }
      else if (k == 7. && (vK > 9.5 ? vQ.w > 7.2 : vQ.w < -1.5)) { // речной песок: светлый, в мелких ямках, местами сырой и с хвоей
        c = mix(vec3(.27, .205, .13), vec3(.355, .28, .185), n2) * mix(.74, 1.12, n1) * mix(.86, 1.08, n3); float pit = smoothstep(.5, .66, texture2D(tN, w * .23).g * .6 + n3 * .4); c *= 1. - .22 * pit;
        c = mix(c, vec3(.15, .115, .08), smoothstep(.62, .78, n0 * .4 + n2 * .6) * .55); c = mix(c, snow * .86, uWin); }
      else if (k == 7. && vQ.w > 2.5 && vK < 9.5) { float fr = dot(w, vec2(.564, -.826)) / .7, fa = 1. - smoothstep(.2, .6, fwidth(fr)), rg = mix(.5, abs(fract(fr + (n3 - .5) * .35) - .5) * 2., fa); // пашня: борозды вглубь участка
        c = mix(vec3(.105, .082, .060), vec3(.165, .130, .094), n2) * mix(.62, 1.2, rg) * mix(.8, 1.12, n1); c = mix(c, gr * .8, smoothstep(.62, .8, n1 * .55 + n3 * .45) * .5); c = mix(c, snow * mix(.7, .9, rg), uWin * smoothstep(.05, .5, rg + n2 * .5)); }
      else if (k == 7.) { c = mix(mix(vec3(.21, .17, .12), vec3(.27, .23, .17), n2) * mix(.8, 1.1, n1), snow * .82, uWin); c = mix(c, land, vQ.z > 0. && vK < 9.5 ? smoothstep(.25, .75, n2 * .7 + n3 * .3) * .55 : .12); }
      else if (k == 4. && vQ.w < -6.) { // песчаная улица: две накатанные колеи, грива между ними, рваный край в траве
        float ax = vQ.x + (n0 - .5) * 1.1, tr = abs(abs(ax) - .82), rut = 1. - smoothstep(.12, .42, tr + (n3 - .5) * .22), e = vQ.z - abs(vQ.x) + (n2 - .5) * 1.7 + (n3 - .5) * .7;
        vec3 sd = mix(vec3(.205, .163, .112), vec3(.285, .232, .165), n2) * mix(.82, 1.1, n1) * mix(.9, 1.07, n3); sd = mix(sd, vec3(.165, .130, .092) * mix(.8, 1.1, n3), rut * .55);
        sd *= mix(.93, 1.06, texture2D(tN, w * 3.1).b); sd = mix(sd, sd * .72, smoothstep(.62, .75, n1 * .5 + n2 * .5) * .6);
        float gs = smoothstep(.56, .74, n1 * .45 + n3 * .55 + .16 * (1. - smoothstep(.0, .5, abs(ax)))) * (1. - rut) * .6; sd = mix(sd, land, gs);
        c = mix(sd, mix(snow * .86, sd * .62 + snow * .2, rut * .75 + .12 * n3), uWin); c = mix(land, c, smoothstep(.15, 1.25, e)); gR = .97; }
      else if (k == 3. || k == 4. || k == 8.) { c = mix(rd, slush, uWin); gR = .8;
        if (k == 8.) { float px = fwidth(vQ.y), f = abs(fract(vQ.y / .95) - .5) * .95, on = vQ.w < -2.5 ? 1. : 1. - smoothstep(.24 - px * .5, .24 + px * .5, f), ye = vQ.w > 1.5 ? 1. : vQ.w < -.5 ? 0. : mod(floor(vQ.y / .95), 2.);
          c = mix(c, mix(vec3(.50), vec3(.50, .36, .08), ye), mix(on, .5, smoothstep(.4, .9, px)) * mix(.9, .25, uWin) * smoothstep(.16, .42, n2 + .2)); }
        else if (k == 3. && vQ.w < -.5) { // стоянка: полосы мест, см. world/parking.js
          float M = -vQ.w - 10., t = vQ.y, md = M > 0. ? mod(t, M) : t, dep = M > 0. ? min(md, M - md) : t, way = floor(.5 - vQ.w);
          float stp = way == 2. ? 3.17 : way == 3. ? 6.2 : 2.7, x = way == 2. ? vQ.x + t * .7 : vQ.x, px = fwidth(x);
          float li = abs(fract(x / stp + .5) - .5) * stp, ln = (1. - smoothstep(.05, .05 + px, li)) * step(dep, 5.);
          if (M > 0.) ln = max(ln, (1. - smoothstep(.05, .05 + px, dep)) * step(2., t));
          ln *= min(1., .2 / max(px, .001)); float oil = (1. - smoothstep(.2, .75, length(vec2((fract(x / stp) - .5) * stp, (dep - 3.1) * .8)))) * smoothstep(.45, .62, n1 * .6 + n2 * .4) * step(way, 2.);
          c = mix(c * (1. - .35 * oil * (1. - uWin)), vec3(.36), ln * mix(.75, .15, uWin) * smoothstep(.3, .56, n2 * .7 + n1 * .3 + .08)); }
        else if (vQ.w > .5 && vK < 11.5) { float NL = floor(vQ.w + .1), W = vQ.z * 2., lw2 = W / NL, x = vQ.x + vQ.z, li = abs(fract(x / lw2 + .5) - .5) * lw2, id = floor(x / lw2 + .5), side = step(.5, id) * step(id, NL - .5), cen = NL > 3.5 && vQ.w - NL < .1 ? step(abs(id - floor(NL * .5 + .5)), .1) : 0., px = fwidth(x); float dash = mix(step(fract(vQ.y / 9.), .36), 1., cen); li = mix(li, abs(li - .15), cen); float ln = (1. - smoothstep(.055, .055 + px, li)) * side * dash; if (vQ.w > 2.5) ln = max(ln, 1. - smoothstep(.05, .05 + px, abs(abs(vQ.x) - vQ.z + .45))); ln *= min(1., .22 / max(px, .001)); c = mix(c, vec3(.42), ln * mix(.85, .2, uWin) * smoothstep(.2, .45, n2 + .2)); } }
      else if (k == 5.) { float bald = smoothstep(.40, .62, n0 * .35 + n1 * .4 + n2 * .25); c = mix(land * vec3(.94, .98, .86), mix(vec3(.23, .185, .125), vec3(.29, .245, .18), n2) * mix(.8, 1.1, n1), bald * .85 * (1. - uWin)); }
else if (k == 6. || k == 9.) { // вода: глубина, муть у берега, тина и мокрая полоса. Насыпь через воду остаётся землёй
        float dp = vE - vQ.w, wob = (n1 - .5) * 2.4 + (n2 - .5) * 1.5 + (n3 - .5) * .5, sh = 6.; // sh: сколько метров от кромки
        if (k == 9.) sh = mix(vQ.x + wob, 6., smoothstep(1.6, 3., vQ.x)) - smoothstep(-1.8, -3., vQ.x);
        else if (vQ.z > 0.) sh = (vQ.z - .9 - abs(vQ.x)) * 1.6 + wob * .4;
        sh = min(sh, (.35 + (n2 - .5) * .24 - dp) * 9.);
        float alg = smoothstep(.6, .72, n0 * .5 + texture2D(tN, ro * w * .0173 + n0 * .3).g * .5) * uGreen * ${
          BYRIVER ? '0.' : '1.'
        }, wet = smoothstep(-.03, .05, sh);
        vec3 wt = mix(vec3(.012, .021, .020) * mix(.8, 1.2, n1), vec3(.036, .050, .018) * mix(.7, 1.2, n3), alg * .6);
        wt = mix(mix(vec3(.105, .088, .056) * mix(.75, 1.15, n2), vec3(.034, .036, .022), smoothstep(0., .8, sh)), wt, smoothstep(.5, 2.4, sh));
        ${
          BYRIVER
            ? 'wt = mix(mix(vec3(.25, .205, .13), vec3(.105, .10, .062), smoothstep(.1, 1.6, sh + (n1 - .5) * .7)) * mix(.8, 1.1, n3), vec3(.022, .036, .028) * mix(.8, 1.2, n1), smoothstep(.7, 2.9, sh + (n1 - .5) * .7));'
            : ''
        }
        vec3 mud = mix(vec3(.085, .066, .044), vec3(.15, .125, .09), smoothstep(-.1, -.9, sh)) * mix(.75, 1.15, n3);
        vec3 bank = mix(land, mix(mud, snow * .8, uWin * .85), smoothstep(-1.15, -.45, sh + (n3 - .5) * .5));
        c = mix(bank, mix(wt, snow * .92, uWin * .92), wet); gW = wet * (1. - uWin); gR = mix(mix(.95, .6, smoothstep(-.6, -.05, sh)), mix(.1 + alg * .3, .8, uWin), wet); }
      if (k == 4. && vQ.w > -6.) { // люки посреди проезда и решётки стока у бордюра
        float ci = floor(vQ.y / 43.), mh = fract(sin(ci * 12.9898 + vQ.z * 78.23) * 4375.5), px = fwidth(vQ.y) + fwidth(vQ.x);
        vec2 mp = vec2(vQ.x - (mh - .5) * vQ.z, (fract(vQ.y / 43.) - .5) * 43. + (mh - .5) * 26.); float mr = length(mp);
        if (mr < 1. && px < .5) { float lid = 1. - smoothstep(.33, .33 + px, mr), rim = 1. - smoothstep(.03, .03 + px, abs(mr - .345)), cell = step(.32, abs(fract(mp.x * 13.) - .5)) + step(.32, abs(fract(mp.y * 13.) - .5));
          vec3 iron = vec3(.085, .078, .072) * mix(.7, 1.25, n3) * (1. + .35 * min(cell, 1.)); c = mix(c, c * .8, (1. - smoothstep(.55, .62, max(abs(mp.x), abs(mp.y)))) * .7);
          c = mix(c, iron, lid); c = mix(c, vec3(.03), rim * .8); gR = mix(gR, .5, lid); }
        vec2 gp = vec2(abs(vQ.x) - vQ.z + .36, (fract(vQ.y / 43.) - .5) * 43. - (mh - .5) * 26.);
        if (abs(gp.x) < .24 && abs(gp.y) < .34 && px < .5) { float bar = abs(gp.x) > .2 || abs(gp.y) > .3 ? 1. : smoothstep(.2, .3, abs(fract(gp.y * 11.) - .5)); c = mix(vec3(.012), vec3(.10, .095, .09) * mix(.7, 1.2, n3), bar); } }
      c = mix(land, c, soft);
      diffuseColor.rgb = c;`,
      ).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = gR;').replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
      if (gW > .01) { vec2 q = vP.xz; float far = 1. / (1. + length(vViewPosition) * .012);
        vec2 a = mix(texture2D(tN, q * .21 + uT * vec2(.021, .013)).rg, texture2D(tN, ro * q * .0437 + uT * vec2(.006, .004)).gr, smoothstep(18., 70., length(vViewPosition)) * .8) - .5, b = texture2D(tN, ro * q * .57 - uT * vec2(.017, .033)).gb - .5, e = texture2D(tN, ro * ro * q * 1.83 + uT * vec2(-.05, .06)).ba - .5;
        vec2 g = (a * .10 + b * .09 + e * .05) * far * ${
          BYRIVER ? '.45' : '1.'
        } * mix(.35, 1.2, smoothstep(.35, .65, texture2D(tN, q * .013 + uT * .002).r)) * mix(1., .45 + texture2D(tN, ro * q * .037).b, smoothstep(40., 140., length(vViewPosition))); // полосы ветра
        gRip = (a.x + b.y * .8 + e.x * .5) * mix(.11, .022, smoothstep(25., 110., length(vViewPosition))) + (texture2D(tN, ro * q * .031).g - .5) * .07;${
          BYRIVER ? ' gRip *= .6;' : ''
        } // лесная речка спокойная
        normal = normalize(mix(normal, normalize((viewMatrix * vec4(g.x, 1., g.y, 0.)).xyz), gW)); }`,
      ).replace(
        '#include <opaque_fragment>',
        `if (gW > .01) { // отражение: тёмный берег с деревьями у горизонта, выше небо
        vec3 V = normalize(vViewPosition), R = inverseTransformDirection(reflect(-V, normal), viewMatrix); float el = abs(R.y), az = atan(R.x, R.z);
        float th = ${
          BYRIVER ? '.24' : '.05'
        } + .10 * textureLod(tN, vec2(az * .9, .37), 2.).r + .05 * textureLod(tN, vec2(az * 3.1, .71), 2.).g, F = .03 + .97 * pow(1. - clamp(dot(normal, V), 0., 1.), 4.);
        vec3 air = mix(fogColor, fogColor * uZen, smoothstep(.02, .55, el)); if (uLow.w > .01) air = hazeC(air, dot(normalize(R.xz + 1e-4), uLow.xz), el);
        vec3 wood = fogColor * mix(vec3(.13, .12, .10), vec3(.050, .078, .030), uGreen);
        vec3 re = mix(air, mix(wood, fogColor, .07), smoothstep(th + .07, th - .09, el + gRip));
        outgoingLight = mix(outgoingLight, outgoingLight - reflectedLight.indirectSpecular + mix(-reflectedLight.indirectDiffuse * .4, re, F), gW); }
      #include <opaque_fragment>`,
      );
  };

  // ── дома ──
  const TINT = [
      ['#e4ded2', '#d9d6cf', '#d8c9ae', '#cfd4d6', '#e2cfc0', '#c9c4b8'],
      ['#e6ddca', '#d9c9ae', '#e9e4da', '#cdb79a', '#d6cfc2'],
      ['#e8dcb8', '#d8c3a0', '#e6e2d6', '#c9d2c4'],
      ['#dfe3e6', '#c3cad0', '#e4ddcf'],
      ['#e3d2b4', '#c78f6b', '#d9d2c4', '#a98a6a', '#b5c0a5', '#dcc79a'],
      ['#cfcfcb', '#b1b5b0', '#c2b19b', '#a9b2ba'],
    ],
    ROOF = ['#57585a', '#5f5c57', '#5a5b5c', '#626466', '', '#66686a'],
    RED = ['#6d3a2a', '#4d5a4c', '#5b4a40', '#7a4a34', '#3f4a55'];
  // Наряд дома: узор, цвет узора, этажи, сдвиг. По панорамам: сетка белых панелей с цветными вставками,
  // цветные столбцы, тёмный низ со светлым верхом, пояса по этажам, цветные ленты между окнами, шахматка
  const ACCENT = ['#d8a650', '#b5654a', '#8d7a6b', '#7d93a6', '#91a487', '#c9957f', '#a84f38', '#e4cf9f'],
    DRESS = [[[1, 2, 3, 5, 6, 1, 2], [0, 1, 2, 3, 4, 5]], [[3, 4, 4, 2, 3, 0], [6, 7, 2, 1]]],
    PLAIN = [0, 0, 0],
    REAR = [0, 0, 5], // метка глухой стены магазина
    PLANK = [0, 1, 3]; // дощатый дом
  let dress = PLAIN;
  const col = new THREE.Color(),
    quad = (b, p, n, u, st, c) => {
      const i = b.P.length / 3;
      for (const q of p) b.P.push(q[0], q[1], q[2]);
      for (let j = 0; j < p.length; j++) {
        b.N.push(n[0], n[1], n[2]);
        b.U.push(u[j][0], u[j][1]);
        b.S.push(st, dress[0], dress[1], dress[2]);
        b.C.push(...[c.r, c.g, c.b].map((v) => Math.min(255, Math.round(v * 255))), 255);
      }
      for (let j = 2; j < p.length; j++) b.I.push(i, i + j - 1, i + j);
    };
  // листы рисуем сразу: по ним видно, где балконы застеклены
  const facadeMap = facades(lite ? Q.by(512, 512, 512, 256) : 1024),
    loggia = facadeMap.userData.loggia,
    extra = cityDetails(scene, lite),
    doors = [];
  const mix = new THREE.Color();
  const trim = (h, p, q, l, nx, nz, u0, w, cut = []) => { // cut: пролёты, занятые аркой [с какого, по какой, этажей]
    for (let m = Math.ceil(u0 - 0.001); m + 1 <= u0 + l / w + 0.001; m++) {
      const s = (m + 0.5 - u0) * w, x = p[0] + ((q[0] - p[0]) * s) / l, z = p[1] + ((q[1] - p[1]) * s) / l, col = m % 4;
      if (h.st < 2) {
        const free = cut.reduce((v, k) => (m + 1 > k[0] && m < k[1] ? Math.max(v, k[2]) : v), 1);
        for (let f = free; f < h.lv; f++) {
          const b = loggia[[h.st, 1 + (f - 1) % 3, col].join()];
          if (b) {
            extra.add(
              b[1] ? 'glazed' : 'open',
              x,
              f * FH,
              z,
              nx,
              nz,
              w * 0.8,
              mix.set(b[0]).lerp(h.tone, 0.35 + ((m * 7 + f * 3) % 5) * 0.13),
            );
          }
        }
      }
      if (col !== (h.st < 2 ? 2 : 3) || h.st > 2 || cut.some((k) => m + 1 > k[0] && m < k[1])) continue;
      const paint = ['#5b7a68', '#7c6a4e', '#566f86', '#8a5a48'][(m + h.p.length) % 4];
      extra.add('porch', x, 0, z, nx, nz, 1, paint);
      // лавка стоит на своей земле, а не на проезде: дом бывает вплотную к асфальту
      const sx = x + nz * 1.8 + nx * 2.9, sz = z - nx * 1.8 + nz * 2.9, k = 0.9;
      const seat = ![[0, 0], [k, 0.35], [k, -0.35], [-k, 0.35], [-k, -0.35]].some(([u, v]) =>
        paved(sx + nz * u + nx * v, sz - nx * u + nz * v)
      );
      if (seat) seats.push([sx, sz, nx, nz, paint]);
      // плиты от крыльца: на асфальт не ложатся
      for (let i = 0; i < 4; i++) {
        const v = 0.72 + i * 1.345;
        if ([-0.95, 0.95].some((u) => [v, v + 0.7].some((d) => paved(x + nz * u + nx * d, z - nx * u + nz * d)))) break;
        slabs.push([x + nx * v, z + nz * v, nx, nz]);
      }
      doors.push([x, z, nx, nz, 0, h, seat]);
    }
  };
  await rest(0.5);
  const slabs = [], seats = [], hard = [], mouths = []; // mouths: у арок ни лавок, ни кустов
  const arches = findArches(B, roads);
  let made = 0;
  if (!TOWN) markHuts(B, asphalt); // в другом городе магазины отмечены на карте
  else for (const [i, k] of D.town.shops) B[D.town.first + i].shop = k;
  for (const h of B) {
    if (tired()) await rest(0.55);
    const P = h.p, n = P.length, cx = P.reduce((s, p) => s + p[0], 0) / n, cz = P.reduce((s, p) => s + p[1], 0) / n;
    h.x = cx;
    h.z = cz;
    if (Math.max(Math.abs(cx), Math.abs(cz)) < 298 && Math.hypot(cx, cz) < 330) continue;
    const look = h.st < 2 && h.lv > 3 && EXTRA.paint.find((q) => Math.hypot(q[0] - cx, q[1] - cz) < q[2]);
    if (look) h.st = look[3];
    made++;
    const b = cell(cx, cz).b,
      small = h.st === 5 && h.lv === 1,
      top = small ? 2.7 : h.st === 4 ? h.lv * FH + 0.3 : h.st === 3 ? h.lv * 3.4 + 0.9 : h.lv * FH + 1.3,
      c = new THREE.Color(look && r() < 0.8 ? look[4] : r.pick(TINT[h.st])).multiplyScalar(r.range(0.92, 1.05)),
      seed = Math.floor(r() * 4),
      fh = h.st === 3 ? 3.4 : small ? 2.7 : FH;
    h.top = top;
    h.tone = c;
    const mine = TOWN && special(P);
    if (mine) { // такое здание одно: рисует его town-landmarks.js, здесь только стены, чтобы упираться
      h.own = mine;
      h.top = mine.top;
      h.tone = c.set(mine.tone);
      P.forEach((p, i) => {
        const q = P[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]);
        const [x, z] = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
        if (l > 0.05 && !mine.open) {
          hard.push({ ax: p[0], az: p[1], bx: q[0], bz: q[1], y0: -5, y1: h.top, cam: true, x, z, l });
        }
      });
      const X = P.map((p) => p[0]), Z = P.map((p) => p[1]);
      h.surf = {
        ring: P,
        y: mine.roof || h.top,
        x0: Math.min(...X),
        x1: Math.max(...X),
        z0: Math.min(...Z),
        z1: Math.max(...Z),
      };
      continue;
    }
    dress = PLAIN;
    const own = TOWN && h.st > 3 && rng(Math.abs(Math.round(cx * 13 + cz * 7)) + 5); // свой счётчик случайного
    if (own && h.st === 4) {
      const wood = own() < 0.58;
      c.set(own.pick(wood ? WALLS.wood : WALLS.brick)).multiplyScalar(own.range(0.88, 1.06));
      if (wood) dress = PLANK;
    }
    if (h.st < 2 && h.lv > 3 && cx > 1500) { // свой счётчик случайного: остальной город не меняется
      const q = rng(Math.abs(Math.round(cx * 13 + cz * 7)) + 5),
        [kind, hue] = DRESS[h.st],
        a = q.pick(kind),
        e = q.pick(hue);
      dress = [a * 16 + e, h.lv, Math.floor(q() * 2)];
      if (a === 2 || a === 5) h.tone = c.clone().lerp(new THREE.Color(ACCENT[e]), 0.75);
    }
    const E = P.map((p, i) => {
        const q = P[(i + 1) % n];
        return Math.hypot(q[0] - p[0], q[1] - p[1]);
      }),
      long = Math.max(...E);
    // изогнутый дом это много коротких стен: считаем их одной, иначе окна пропадут
    const turn = (i) => {
      const p = P[(i + n - 1) % n],
        q = P[i],
        e = P[(i + 1) % n],
        v = Math.atan2(e[1] - q[1], e[0] - q[0]) - Math.atan2(q[1] - p[1], q[0] - p[0]);
      return Math.abs(Math.atan2(Math.sin(v), Math.cos(v))) > 0.5;
    };
    let s0 = P.findIndex((_, i) => turn(i));
    if (s0 < 0) s0 = 0;
    const run = new Array(n), off = new Array(n);
    for (let k = 0; k < n;) {
      let L = 0, m = k;
      do {
        off[(s0 + m) % n] = L;
        L += E[(s0 + m) % n];
        m++;
      } while (m < n && !turn((s0 + m) % n));
      for (; k < m; k++) run[(s0 + k) % n] = L;
    }
    const longest = Math.max(...run), wallTop = h.st === 4 || small ? top : h.lv * fh;
    // у магазина витрины только к дороге и стоянке, остальные стены хозяйственные
    let open = null;
    if (h.st === 3 && h.lv < 5) {
      const D = P.map((p, i) => {
        const q = P[(i + 1) % n], l = E[i] || 1, nx = (q[1] - p[1]) / l, nz = -(q[0] - p[0]) / l;
        for (let d = 2; l > 3 && d < 24; d += 1.5) {
          if (paved((p[0] + q[0]) / 2 + nx * d, (p[1] + q[1]) / 2 + nz * d)) return d;
        }
        return 99;
      });
      open = new Set(D.map((d, i) => i).filter((i) => D[i] < 24));
      if (!open.size) open.add(E.indexOf(long));
      h.open = open;
    }
    const pass = arches.get(h) || [], gates = pass.map(() => [null, null]);
    P.forEach((p, i) => {
      const q = P[(i + 1) % n], l = E[i], L = run[i];
      if (l < 0.05) return;
      const nx = (q[1] - p[1]) / l,
        nz = -(q[0] - p[0]) / l,
        bays = Math.max(L < 1.6 ? 0.25 : 1, Math.round(L / (h.st === 5 ? 3.4 : 3.2))),
        blind = h.st < 2 && L < 15 && L < longest * 0.45 && h.lv > 3 && n < 13,
        u0 = (blind ? 0 : seed) + (bays * off[i]) / L,
        u1 = u0 + (bays * l) / L,
        st = h.st + (blind ? 10 : 0);
      const rear = open && !open.has(i);
      const pt = (s) => [p[0] + ((q[0] - p[0]) * s) / l, p[1] + ((q[1] - p[1]) * s) / l], bay = L / bays;
      // кусок стены: от s0 до s1 вдоль, от y0 до y1 вверх; bare: без окон
      const sheet = (s0, s1, y0, y1, bare) => {
        if (s1 - s0 < 0.02 || y1 - y0 < 0.02) return;
        if (rear && !bare && y0 < 0) { // хозяйственная сторона магазина: внизу глухая стена, выше обычные окна
          if (y1 > fh) sheet(s0, s1, fh, y1);
          dress = REAR;
          sheet(s0, s1, y0, Math.min(fh, y1), 'rear');
          dress = PLAIN;
          return;
        }
        const [a, e] = [pt(s0), pt(s1)], v0 = u0 + s0 / bay, v1 = u0 + s1 / bay;
        quad(
          b,
          [[e[0], y0, e[1]], [a[0], y0, a[1]], [a[0], y1, a[1]], [e[0], y1, e[1]]],
          [nx, 0, nz],
          [[v1, y0 / fh], [v0, y0 / fh], [v0, y1 / fh], [v1, y1 / fh]],
          bare && bare !== 'rear' && st < 10 ? st + 10 : st,
          c,
        );
        hard.push({
          ax: a[0],
          az: a[1],
          bx: e[0],
          bz: e[1],
          y0: y0 < 0 ? -5 : y0,
          y1: y1 === wallTop ? top : y1,
          cam: true,
          x: (a[0] + e[0]) / 2,
          z: (a[1] + e[1]) / 2,
          l: s1 - s0,
          win: bare || blind || st > 5 ? null : [v0, v1, fh, h.st === 4 || small ? 1 : h.lv, st], // сетка окон, см. world/glass.js
        });
      };
      const holes = [];
      pass.forEach((o, k) => [o.a, o.b].forEach((t, m) => t.i === i && holes.push({ s: t.s, w: o.w, H: o.H, k, m })));
      holes.sort((x, y) => x.s - y.s);
      let from = 0;
      const cut = [];
      for (const o of holes) { // арка: проём, вокруг него глухие плиты до конца пролёта, выше снова окна
        const a = o.s - o.w / 2, e = o.s + o.w / 2, rows = Math.ceil(o.H / fh), up = Math.min(wallTop, rows * fh);
        const m0 = Math.floor(u0 + a / bay), m1 = Math.ceil(u0 + e / bay);
        const s0 = clamp((m0 - u0) * bay, from, a), s1 = clamp((m1 - u0) * bay, e, l);
        sheet(from, s0, -1.2, wallTop);
        sheet(s0, a, -1.2, up, true);
        sheet(e, s1, -1.2, up, true);
        sheet(a, e, o.H, up, true);
        sheet(s0, s1, up, wallTop);
        cut.push([m0, m1, rows]);
        from = s1;
        gates[o.k][o.m] = [pt(a), pt(e)];
        mouths.push([...pt(o.s), nx, nz]);
        // бетонная рама проёма
        const rim = (x0, x1, y0, y1) => {
          const [f, g] = [pt(x0), pt(x1)].map((v) => [v[0] + nx * 0.05, v[1] + nz * 0.05]);
          quad(
            b,
            [[g[0], y0, g[1]], [f[0], y0, f[1]], [f[0], y1, f[1]], [g[0], y1, g[1]]],
            [nx, 0, nz],
            [[0, 0], [0, 0], [0, 0], [0, 0]],
            6,
            col.set('#8f8b83'),
          );
        };
        rim(a - 0.3, a, -0.2, o.H + 0.3);
        rim(e, e + 0.3, -0.2, o.H + 0.3);
        rim(a, e, o.H, o.H + 0.3);
      }
      sheet(from, l, -1.2, wallTop);
      if (!blind && h.st < 3) trim(h, p, q, l, nx, nz, u0, bay, cut);
      if (top > wallTop) {
        quad(
          b,
          [[q[0], wallTop, q[1]], [p[0], wallTop, p[1]], [p[0], top, p[1]], [q[0], top, q[1]]],
          [nx, 0, nz],
          [[0.5, 1.5], [0.5, 1.5], [0.5, 1.5], [0.5, 1.5]],
          h.st + 10,
          c,
        );
      }
    });
    // своды: две стенки и потолок от торца до торца
    gates.forEach(([g, f], k) => {
      if (!g || !f) return;
      const H = pass[k].H, dim = c.clone().multiplyScalar(0.72);
      const side = (a, e) => {
        const l = Math.hypot(e[0] - a[0], e[1] - a[1]) || 1, u = Math.max(1, Math.round(l / 3.2)), v = H / fh;
        quad(
          b,
          [[a[0], -1.2, a[1]], [e[0], -1.2, e[1]], [e[0], H, e[1]], [a[0], H, a[1]]],
          [(a[1] - e[1]) / l, 0, (e[0] - a[0]) / l],
          [[0, 0.02], [u, 0.02], [u, v], [0, v]],
          10,
          dim,
        );
        hard.push({
          ax: a[0],
          az: a[1],
          bx: e[0],
          bz: e[1],
          y0: -5,
          y1: H,
          cam: true,
          x: (a[0] + e[0]) / 2,
          z: (a[1] + e[1]) / 2,
          l,
          arch: [(g[0][0] + g[1][0] + f[0][0] + f[1][0]) / 4, (g[0][1] + g[1][1] + f[0][1] + f[1][1]) / 4],
        });
      };
      side(g[1], f[0]);
      side(f[1], g[0]);
      quad(
        b,
        [g[0], g[1], f[0], f[1]].map((q) => [q[0], H, q[1]]),
        [0, -1, 0],
        [[0, 0], [0, 0], [0, 0], [0, 0]],
        6,
        col.set('#77736b'),
      );
      (h.arch ||= []).push([g[0], g[1], f[0], f[1]]);
    });
    if (
      own && (h.st === 4 || (small && Math.max(...E) < 16)) &&
      houseRoof(P, top, (V, N, U, k, q) => quad(b, V, N, U, k, q), c, own)
    ) {
      // скаты уже стоят
    } else if (h.st === 4 && n === 4) { // частный дом: скатная крыша со свесами
      const s = E[0] + E[2] > E[1] + E[3] ? 0 : 1,
        g = (i) => P[(i + s) % 4],
        w = Math.min(E[0], E[1]),
        rh = w * 0.42,
        m1 = mid(g(1), g(2)),
        m2 = mid(g(3), g(0)),
        rc = new THREE.Color(r.pick(RED)),
        k = 0.42,
        ov = (p) => {
          const dx = p[0] - cx, dz = p[1] - cz, l = Math.hypot(dx, dz) || 1;
          return [p[0] + (dx / l) * k, top - 0.2, p[1] + (dz / l) * k];
        },
        R1 = [m1[0], top + rh, m1[1]],
        R2 = [m2[0], top + rh, m2[1]],
        slope = (a, c2, e, f) => {
          const v1 = new THREE.Vector3(c2[0] - a[0], c2[1] - a[1], c2[2] - a[2]),
            v2 = new THREE.Vector3(f[0] - a[0], f[1] - a[1], f[2] - a[2]),
            N = v1.cross(v2).normalize();
          if (N.y < 0) N.negate();
          quad(b, [a, c2, e, f], [N.x, N.y, N.z], [[0, 0], [0, 0], [0, 0], [0, 0]], 6, rc);
        };
      slope(ov(g(0)), ov(g(1)), R1, R2);
      slope(ov(g(2)), ov(g(3)), R2, R1);
      for (const [a, e, R0] of [[g(1), g(2), R1], [g(3), g(0), R2]]) {
        const l = Math.hypot(e[0] - a[0], e[1] - a[1]) || 1;
        quad(
          b,
          [[e[0], top, e[1]], [a[0], top, a[1]], R0],
          [(e[1] - a[1]) / l, 0, -(e[0] - a[0]) / l],
          [[2, 0.4], [2, 0.4], [2, 0.4]],
          14,
          c,
        );
      }
    } else {
      const V = P.map((p) => new THREE.Vector2(p[0], p[1]));
      col.set(h.st === 4 ? r.pick(RED) : ROOF[h.st]);
      const y = top - (h.lv > 1 ? 0.45 : 0.02), wear = dress;
      for (const t of THREE.ShapeUtils.triangulateShape(V, [])) {
        quad(b, t.map((i) => [P[i][0], y, P[i][1]]), [0, 1, 0], [[0, 0], [0, 0], [0, 0]], 6, col);
      }
      // надстройки: верх дома ступенями, а не ровной линейкой
      let steps = 0;
      if (wear !== PLAIN && h.lv > 6 && long > 14) {
        const j = E.indexOf(long), a = P[j], e = P[(j + 1) % n], f = P[(j + 2) % n], w = E[(j + 1) % n];
        const ux = (e[0] - a[0]) / long, uz = (e[1] - a[1]) / long, vx = (f[0] - e[0]) / w, vz = (f[1] - e[1]) / w;
        const m = Math.max(1, Math.round(long / 30)), lay = Math.min(w - 1.2, 11), len = Math.min(9.6, long * 0.6);
        for (let i = 0; i < m; i++) {
          const s = ((i + 0.5) * long) / m - len / 2, up = y + (h.lv > 11 && i % 2 === 0 ? 2 : 1) * FH;
          const R = [[0, 0], [len, 0], [len, lay], [0, lay]].map(([k, v]) => [
            a[0] + ux * (s + k) + vx * (v + 0.6),
            a[1] + uz * (s + k) + vz * (v + 0.6),
          ]);
          if (lay < 5 || !R.every((q) => inside(q[0], q[1], P))) continue;
          steps++;
          R.forEach((p, k) => {
            const q = R[(k + 1) % 4], l = Math.hypot(q[0] - p[0], q[1] - p[1]);
            const nx = (q[1] - p[1]) / l, nz = -(q[0] - p[0]) / l, k1 = Math.round(l / 3.2), v1 = h.lv + (up - y) / FH;
            quad(
              b,
              [[q[0], y, q[1]], [p[0], y, p[1]], [p[0], up, p[1]], [q[0], up, q[1]]],
              [nx, 0, nz],
              [[k1, h.lv], [0, h.lv], [0, v1], [k1, v1]],
              h.st + (k % 2 ? 10 : 0),
              c,
            );
            hard.push({
              ax: p[0],
              az: p[1],
              bx: q[0],
              bz: q[1],
              y0: y,
              y1: up,
              cam: true,
              x: (p[0] + q[0]) / 2,
              z: (p[1] + q[1]) / 2,
              l,
            });
          });
          quad(b, R.map((q) => [q[0], up, q[1]]), [0, 1, 0], [[0, 0], [0, 0], [0, 0], [0, 0]], 6, col);
        }
      }
      if (h.lv > 4 && !steps) {
        for (let i = 0; i < Math.max(1, Math.round(long / 28)); i++) {
          const k = (i + 0.5) / Math.max(1, Math.round(long / 28)),
            j = E.indexOf(long),
            a = P[j],
            e = P[(j + 1) % n],
            f = P[(j + 2) % n],
            l2 = Math.min(6, E[(j + 1) % n] / 2) / (E[(j + 1) % n] || 1),
            x = a[0] + (e[0] - a[0]) * k + (f[0] - e[0]) * l2,
            z = a[1] + (e[1] - a[1]) * k + (f[1] - e[1]) * l2;
          if (!inside(x, z, P)) continue;
          const s = 1.7, Y = y + 2.5;
          for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const px = -dz, pz = dx;
            quad(
              b,
              [[x + dx * s + px * s, y, z + dz * s + pz * s], [x + dx * s - px * s, y, z + dz * s - pz * s], [
                x + dx * s - px * s,
                Y,
                z + dz * s - pz * s,
              ], [x + dx * s + px * s, Y, z + dz * s + pz * s]],
              [dx, 0, dz],
              [[0, 0], [0, 0], [0, 0], [0, 0]],
              6,
              new THREE.Color('#8b877f'),
            );
          }
          quad(
            b,
            [[x - s, Y, z - s], [x - s, Y, z + s], [x + s, Y, z + s], [x + s, Y, z - s]],
            [0, 1, 0],
            [[0, 0], [0, 0], [0, 0], [0, 0]],
            6,
            col,
          );
        }
      }
    }
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (const p of P) {
      x0 = Math.min(x0, p[0]);
      x1 = Math.max(x1, p[0]);
      z0 = Math.min(z0, p[1]);
      z1 = Math.max(z1, p[1]);
    }
    h.surf = { ring: P, y: top, x0, x1, z0, z1 };
  }
  const bm = new THREE.MeshStandardMaterial({ roughness: 0.92, side: THREE.DoubleSide });
  bm.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      tF: { value: facadeMap },
      tN: { value: T.noise },
      uWin: S.win,
      uWk: N.win,
      uAc: { value: ACCENT.map((q) => new THREE.Color(q)) },
    });
    s.vertexShader =
      'attribute vec2 aU; attribute vec4 aS; attribute vec4 aC; varying vec2 vU; varying float vS; varying vec3 vV; varying vec3 vC; varying vec3 vP;\n' +
      s.vertexShader.replace(
        '#include <fog_vertex>',
        '#include <fog_vertex>\nvU = aU; vS = aS.x; vV = aS.yzw; vC = aC.rgb; vP = position;',
      );
    s.fragmentShader =
      'precision highp sampler2DArray; uniform sampler2DArray tF; uniform sampler2D tN; uniform float uWin, uWk; uniform vec3 uAc[8]; varying vec2 vU; varying float vS; varying vec3 vV; varying vec3 vC; varying vec3 vP; float gR, gW = 1.; vec3 gLit = vec3(0.);\n' +
      s.fragmentShader.replace(
        '#include <color_fragment>',
        `
      float st = floor(vS + .5); float n1 = texture2D(tN, vP.xz * .05 + vP.y * .03).r, n2 = texture2D(tN, vec2(vP.x + vP.z, vP.y) * .21).g; vec3 c; gR = .92;
      if (st == 6.) { c = vC * mix(.8, 1.15, n1) * mix(.9, 1.1, n2);
        if (vU.y > .5) { float px = fwidth(vU.x) * 7., wv = abs(fract(vU.x * 7.) - .5) * 2., ro = fract(vU.y / 1.1); c *= mix(.92, .62 + .5 * wv, 1. - smoothstep(.25, .8, px)); c *= 1. - .4 * (1. - smoothstep(.0, .05 + fwidth(vU.y), ro)); } c = mix(c, vec3(.78, .80, .83) * mix(.85, 1.05, n1), uWin * step(.35, abs(normalize(vNormal).y) + .0) * smoothstep(.2, .45, n2 + .15)); }
      else { bool blind = st > 9.; if (blind) st -= 10.; float fl = floor(vU.y), row = fl < 1. ? 0. : 1. + mod(fl - 1., 3.); vec2 dx = dFdx(vec2(vU.x, vU.y)) * .25, dy = dFdy(vec2(vU.x, vU.y)) * .25; vec2 q = vec2(vU.x * .25, (row + fract(vU.y)) * .25); vec4 t = textureGrad(tF, vec3(q, st), dx, dy); vec3 a = pow(t.rgb, vec3(2.2));
        if (blind) { vec2 f = fract(vU), e = min(f, 1. - f), pw = fwidth(vU), id = floor(vU); float h = fract(sin(dot(id, vec2(41.3, 17.9)) + vC.r * 57.) * 9631.7), h2 = fract(h * 91.7), sx = vP.x + vP.z, nf = 1. - smoothstep(.02, .10, pw.y); // глухой торец: плиты разного тона, шов с мастикой, потёки, заплаты утепления
          float seam = 1. - min(smoothstep(.006, .014 + pw.x, e.x), smoothstep(.006, .014 + pw.y, e.y)), tar = (1. - min(smoothstep(.012, .035, e.x + (n2 - .5) * .02), smoothstep(.012, .035, e.y + (n2 - .5) * .02))) * step(.45, h2) * nf;
          float grain = texture2D(tN, vec2(sx, vP.y) * 1.9).a, run = texture2D(tN, vec2(sx * .55, vP.y * .035)).g, drip = smoothstep(.52, .78, run) * smoothstep(.0, .9, f.y);
          a = vec3(.52, .51, .48) * mix(.90, 1.07, h) * mix(1., mix(.86, 1.12, grain), nf); a *= 1. - .30 * drip; a = mix(a, a * vec3(.80, .74, .64), smoothstep(.6, .8, texture2D(tN, vec2(sx, vP.y) * .09).b) * .55);
          if (h2 < .10 && vU.y > 1.) a = mix(a, vec3(.60, .60, .575) * mix(.94, 1.04, grain), .85); // утеплили одну квартиру
          a = mix(a, vec3(.24, .235, .23), tar * .55); a *= 1. - .55 * seam; }
        float rear = st == 3. && vV.z > 4.5 && vU.y >= 0. ? 1. : 0., pane = 0.;
        if (rear > .5) { vec2 f = vec2(fract(vU.x), vU.y); float px = fwidth(vU.x), id = floor(vU.x), h = fract(sin(id * 41.3 + vC.r * 97.) * 9631.7), kindB = fract(vC.g * 57.3), sx = vP.x + vP.z; // хозяйственная стена: штукатурка или профлист
          float wave = abs(fract(vU.x * 13.) - .5), nf2 = 1. - smoothstep(.15, .5, px * 13.), sm = 1. - smoothstep(.004, .010 + px, min(f.x, 1. - f.x));
          a = kindB < .45 ? vec3(.44, .45, .46) * mix(.93, mix(.72, 1.08, smoothstep(.12, .3, wave)), nf2) : vec3(.50, .485, .45) * mix(.88, 1.08, texture2D(tN, vec2(sx, vP.y) * 1.3).a) * (1. - .4 * sm);
          a *= 1. - .34 * smoothstep(.5, .78, texture2D(tN, vec2(sx * .5, vP.y * .04)).g) * smoothstep(0., .8, f.y);
          a = mix(a, vec3(.2, .195, .185), smoothstep(.15, .14, f.y));
          #define BOX(x0, x1, y0, y1) (step(x0, f.x) * step(f.x, x1) * step(y0, f.y) * step(f.y, y1))
          if (h < .34) { a = mix(a, vec3(.62, .62, .6), BOX(.24, .76, .56, .83)); pane = BOX(.26, .74, .585, .805) * step(.012, abs(f.x - .5)); a = mix(a, vec3(.022, .026, .032), pane); a = mix(a, vec3(.2), pane * step(abs(fract(f.x * 24.) - .5), .09) * nf2); }
          else if (h < .43) { a = mix(a, vec3(.12), BOX(.27, .73, 0., .69)); float dr = BOX(.29, .71, .0, .67); a = mix(a, mix(vec3(.15, .19, .18), vec3(.23, .15, .11), step(.5, kindB)) * mix(.8, 1.1, n2), dr); a *= 1. - .6 * dr * step(abs(f.x - .5), .006); a = mix(a, vec3(.45), BOX(.515, .53, .28, .36)); a = mix(a, vec3(.3, .3, .29), BOX(.2, .8, .74, .78)); }
          else if (h < .55) { float gr = BOX(.42, .58, .66, .82); a = mix(a, vec3(.17) * mix(.6, 1.5, step(.5, fract(f.y * 60.))), gr); a *= 1. - .3 * BOX(.44, .56, .2, .66) * n2; } }
        if (st == 4. && vV.z > 2.5 && vU.y >= 0.) { // доска: всё, кроме окна, двери и цоколя
          vec2 f = fract(vU); float cc = mod(floor(vU.x), 4.); bool dr = cc > 2.5 && fl < 1., op = dr ? f.x > .13 && f.x < .87 && f.y < .9 : cc != 2. && f.x > .27 && f.x < .74 && f.y > .245 && f.y < .75;
          if (!op && !(fl < 1. && f.y < .13)) { float y = vP.y / .15, py = fwidth(y), id = floor(y), h = fract(sin(id * 41.3 + vC.r * 57.) * 9631.7); a = vec3(.80, .79, .77) * mix(1., mix(.84, 1.08, h), 1. - smoothstep(.3, 1., py)) * mix(.8, 1.12, texture2D(tN, vec2((vP.x + vP.z) * .3, vP.y * 5.)).r);
            a *= 1. - .5 * (1. - smoothstep(.04, .12 + py, fract(y))) * (1. - smoothstep(.4, 1.2, py)); } }
        if (vU.y < 0.) a = vec3(.16, .155, .15); float lum = dot(a, vec3(.33)); gW = 1. - smoothstep(.07, .2, lum); if (rear > .5) gW = pane; vec3 tn = vC;
        float cd = floor(vV.x + .5), pt = floor(cd / 16.), lv = floor(vV.y + .5), fw = 1. - smoothstep(.05, .2, fwidth(vU.y));
        if (pt > .5 && vU.y > 0.) { vec2 f = fract(vU); vec3 ac = uAc[int(mod(cd, 16.) + .5)], wt = vec3(.86, .85, .80); float cl = mod(floor(vU.x), 4.), sc = mod(floor(vU.x * .25) + floor(vV.z + .5), 2.), on = 0., wh = 0., lo = 0., cr = step(lv - 1., vU.y);
          if (pt == 1.) { wh = .7; on = blind ? 0. : step(sc, .5) * step(mod(cl, 2.), .5) * step(1., vU.y) * step(.09, f.x) * step(f.x, .93) * mix(1., step(.1, f.y) * step(f.y, .94), fw); }
          else if (pt == 2.) { on = blind ? step(.5, sc) : step(sc, .5) * step(cl, 1.5) * step(1., vU.y); wh = cr * (1. - on); }
          else if (pt == 3.) { lo = step(vU.y, blind ? 1. : 2.) * (blind ? .6 : 1.); on = cr; wh = step(lv - 1.12, vU.y) * (1. - cr) + step(2., vU.y) * step(vU.y, 2.12); }
          else if (pt == 4.) { lo = step(vU.y, 1.) * (blind ? .6 : 1.); wh = max(step(f.y, .1) * fw, step(mod(fl, 4.), .5) * step(f.y, .24)) * step(1., vU.y); on = blind ? 0. : step(.5, sc) * step(2.5, cl); }
          else if (pt == 5.) { on = blind ? cr : step(.24, f.y) * step(f.y, .76) * step(1., vU.y); wh = .4 * (1. - on); }
          else { on = step(.5, mod(floor(vU.x * .5) + floor((vU.y - 1.) / 3.), 2.)) * step(1., vU.y); wh = .45 * (1. - on); }
          tn = mix(mix(mix(tn, wt, wh), ac, on), ac * .3 + .02, lo); }
        c = a * mix(vec3(1.), tn, smoothstep(.12, .35, lum)) * mix(.82, 1.1, n1) * mix(.92, 1.06, n2); gR = rear > .5 ? mix(.88, .15, pane) : mix(.12, .92, smoothstep(.02, .09, lum)); c *= mix(.72, 1., smoothstep(-.2, 1.2, vU.y)); }
      diffuseColor.rgb = c;
      bool way = vU.y < 1. && st != 3. && st < 5. && mod(floor(vU.x), 4.) == (st < 2. ? 2. : 3.); // дверь ночью не светится
      if (uNi > .01 && st < 6. && vS < 9. && vU.y > 0. && !way) { vec2 id = floor(vU); float h = fract(sin(dot(vec3(id, vC.r * 31. + st), vec3(127.1, 311.7, 74.7))) * 43758.5453), w = (1. - smoothstep(.03, .16, dot(c, vec3(.33)))) * gW; // темный кирпич не окно
        vec2 f = fract(vU); w *= step(.16, f.x) * step(f.x, .84) * step(.2, f.y) * step(f.y, .84); gLit = mix(vec3(1., .62, .28), vec3(1., .86, .62), fract(h * 57.3)) * step(h, uWk * .95) * w * mix(.45, 1., fract(h * 91.7)) * uNi * .62; }`,
      ).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = gR;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += gLit;');
  };
  await rest(0.6);
  const reeds = (() => { // камыш не лезет на дороги и дорожки
    const near = new Map(), key = (x, z) => Math.floor(x / 20) * 65536 + Math.floor(z / 20);
    for (const q of roads) {
      for (let i = 1; i < q.p.length; i++) {
        const a = q.p[i - 1], b = q.p[i], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 8), seen = new Set();
        for (let k = 0; k <= n; k++) {
          const x = a[0] + ((b[0] - a[0]) * k) / n, z = a[1] + ((b[1] - a[1]) * k) / n;
          for (const [u, v] of [[-8, -8], [8, -8], [-8, 8], [8, 8]]) {
            const c = key(x + u, z + v);
            if (!seen.has(c)) (near.get(c) || near.set(c, []).get(c)).push([a, b, q.w / 2 + 0.9]);
            seen.add(c);
          }
        }
      }
    }
    return buildReeds(
      scene,
      shore,
      (x, z) => (near.get(key(x, z)) || []).some((s) => distSeg(x, z, s[0], s[1]) < s[2]),
    );
  })();
  await rest(0.6);
  // ── от каждого подъезда дорожка до ближайшего асфальта или тропинки ──
  {
    const feet = makeRoadway(roads.filter((q) => q.c > 2).map((q) => ({ p: q.p, w: q.w + 0.3 })), []),
      byCanal = besideAny(canal, 6),
      wet = (x, z) => inWater(x, z) || byCanal(x, z),
      onSand = insideAny([...A.pitch, ...A.yard]),
      made = [],
      own = new Map();
    for (const o of doors) {
      if (tired()) await rest(0.65);
      if (o[4]) continue;
      const [x, z, nx, nz, , h] = o;
      let d = 0;
      for (let v = 2; v < 34; v += 0.5) {
        const X = x + nx * v, Z = z + nz * v;
        if (paved(X, Z) || feet(X, Z)) {
          d = v;
          break;
        }
        // своя отмостка кончается в пяти метрах, дальше это уже чужой дом
        if ((v > 5.5 && at(m1, X, Z, 0) > 60) || onSand(X, Z) || (v % 2 === 0 && wet(X, Z))) break;
      }
      (own.get(h) || own.set(h, []).get(h)).push({ x, z, nx, nz, d });
    }
    for (const [h, L] of own) {
      const flag = Math.abs(Math.round(h.p[0][0] * 3 + h.p[0][1] * 5)) % 3 === 0 ? 2 : 0; // где плиты, где старый асфальт
      const add = (p, w) => {
        ribbon(2, p, w, flag);
        made.push({ c: 3, w, ln: 0, p, door: true });
      };
      for (const e of L) {
        if (e.d > 3) {
          add([[e.x + e.nx * 0.5, e.z + e.nz * 0.5], [e.x + e.nx * (e.d + 0.4), e.z + e.nz * (e.d + 0.4)]], 1.7);
        }
        if (e.d) continue;
        // прямо не пройти: вдоль дома к соседнему подъезду
        const q = L.filter((q) =>
          q !== e && q.nx * e.nx + q.nz * e.nz > 0.8 && q.d > 6
        ).map((q) => ({ q, l: Math.hypot(q.x - e.x, q.z - e.z) }))
          .sort((a, b) =>
            a.l - b.l
          )[0];
        if (!q || q.l > 60) continue;
        const out = (o) => [o.x + o.nx * 5.6, o.z + o.nz * 5.6], a = out(e), b = out(q.q), n = Math.ceil(q.l / 2);
        let ok = true;
        for (let i = 0; i <= n && ok; i++) {
          const X = a[0] + ((b[0] - a[0]) * i) / n, Z = a[1] + ((b[1] - a[1]) * i) / n;
          ok = !inside(X, Z, h.p) && !wet(X, Z) && !onSand(X, Z);
        }
        if (ok) add([[e.x + e.nx * 0.5, e.z + e.nz * 0.5], a, b], 1.7);
      }
    }
    for (const q of made) {
      for (let i = 1; i < q.p.length; i++) {
        const [a, b] = [q.p[i - 1], q.p[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(l);
        const ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l;
        for (let k = 0; k <= n; k++) {
          for (const u of [-0.7, 0, 0.7]) {
            const I = Math.floor((a[0] + (ux * l * k) / n + uz * u - AREA.x0) / GC),
              J = Math.floor((a[1] + (uz * l * k) / n - ux * u - AREA.z0) / GC);
            if (I >= 0 && J >= 0 && I < gw && J < gh) m1[(J * gw + I) * 4 + 2] = 255;
          }
        }
      }
    }
    roads.push(...made);
  }
  // ── сборка кусками ──
  const shaded = Q.advanced && !Q.weak; // тени ходят за игроком: render/roaming-shade.js
  const parts = [];
  // мелочи кладём на землю, какой она нарисована: вдали сетка крупная и у дорог опущена
  for (const [x, z, nx, nz] of slabs) {
    extra.add('slab', x, sag(x, z) + (Math.abs(Math.sin(x * 12.9 + z * 78.2)) * 0.015), z, nx, nz, 1, '#ffffff');
  }
  for (const [x, z, nx, nz, shop] of doors) {
    if (shop) continue;
    const u = x - nz * 1.7 + nx * 2.1, v = z + nx * 1.7 + nz * 2.1;
    extra.add('urn', u, Math.min(0.1, sag(u, v)), v, nx, nz, 1, '#ffffff');
  }
  for (const [x, z, nx, nz, c] of seats) extra.add('seat', x, Math.min(0.1, sag(x, z)), z, nx, nz, 1, c);
  for (const [k, c] of cells) {
    if (tired()) await rest(0.7);
    const x = AREA.x0 + (Math.floor(k / 100) + 0.5) * CELL,
      z = AREA.z0 + ((k % 100) + 0.5) * CELL,
      one = (g, m) => {
        const o = new THREE.Mesh(lean(g), m);
        g.computeBoundingSphere();
        o.matrixAutoUpdate = false;
        o.updateMatrix();
        o.receiveShadow = shaded;
        o.castShadow = shaded && m === bm;
        o.userData.wreck = m === bm ? 'house' : 'ground';
        scene.add(o);
        parts.push({ o, x: g.boundingSphere.center.x, z: g.boundingSphere.center.z, r: g.boundingSphere.radius });
        return o;
      };
    const g = sewPatch(c.g);
    if (g) one(g, gm);
    c.g = null;
    if (c.b.I.length) {
      const b = c.b, g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(b.P, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(b.N, 3));
      g.setAttribute('aU', new THREE.Float32BufferAttribute(b.U, 2));
      g.setAttribute('aS', new THREE.Uint8BufferAttribute(b.S, 4));
      g.setAttribute('aC', new THREE.Uint8BufferAttribute(b.C, 4, true));
      g.setIndex(b.I);
      one(g, bm);
      c.b = null;
    }
  }

  await rest(0.75);
  // ── магазины: витрины с вывесками, пилястры у двухэтажных ──
  const probe = (x, z, nx, nz) => { // сколько метров от стены до дороги или стоянки
    for (let d = 3; d < 34; d += 1.5) if (paved(x + nx * d, z + nz * d)) return d;
    return 99;
  };
  const shut = (x, z, nx, nz, own) => {
    if (asphalt(x + nx * 1.6, z + nz * 1.6)) return true;
    for (const h of B) {
      if (h === own || Math.abs(h.x - x) > 120 || Math.abs(h.z - z) > 120) continue;
      for (const d of [1, 2.5, 4]) if (inside(x + nx * d, z + nz * d, h.p)) return true;
    }
    return false;
  };
  const stores = shopSpots(B, [...doors, ...mouths], probe, shut);
  for (const o of stores) {
    extra.add('shop', o.x, o.y, o.z, o.nx, o.nz, 1, o.color);
    doors.push([o.x + o.nz * 1.95, o.z - o.nx * 1.95, o.nx, o.nz, 1]);
  }
  for (const h of B) {
    if (h.st !== 3 || h.lv !== 2 || !h.surf) continue;
    const mine = stores.filter((o) =>
      o.x > h.surf.x0 - 5 && o.x < h.surf.x1 + 5 && o.z > h.surf.z0 - 5 && o.z < h.surf.z1 + 5
    );
    h.p.forEach((p, i) => {
      if (h.open && !h.open.has(i)) return; // пилястры только на лицевой стороне
      const q = h.p[(i + 1) % h.p.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.round(l / 6.4);
      const nx = (q[1] - p[1]) / l, nz = -(q[0] - p[0]) / l;
      for (let k = 0; k <= n && l > 6; k++) {
        const x = p[0] + ((q[0] - p[0]) * k) / n, z = p[1] + ((q[1] - p[1]) * k) / n;
        if (mine.some((o) => Math.hypot(o.x - x, o.z - z) < 3.2)) continue;
        extra.add('rib', x, 0, z, nx, nz, 1, mix.set('#d9d6cf').lerp(h.tone, 0.45));
      }
    });
  }
  const signs = buildSigns(scene, stores, lite);

  await rest(0.75);
  // ── деревья: лес густо, парки реже, дворы вразнобой, вдоль улиц рядами ──
  const trunks = new Map();
  let treeCount = 0;
  const pin = (x, z, R) => {
    const key = Math.floor(x / 60) + ',' + Math.floor(z / 60);
    if (!trunks.has(key)) trunks.set(key, { n: [], c: null });
    trunks.get(key).n.push(x, z, R);
  };
  for (const [x, z, nx, nz, shop, , seat] of doors) { // перед подъездом ни травы, ни деревьев, в лавку упираешься
    for (let s = 0.5; s < 6; s += 1) {
      const i = Math.floor((x + nx * s - AREA.x0) / GC), j = Math.floor((z + nz * s - AREA.z0) / GC);
      if (i >= 0 && j >= 0 && i < gw && j < gh) m1[(j * gw + i) * 4 + 2] = 255;
    }
    if (shop) continue; // у магазина лавки и столбиков нет
    if (seat) { for (const s of [1.4, 2.2]) pin(x + nz * s + nx * 2.9, z - nx * s + nz * 2.9, 0.35); }
    for (const s of [-1.3, 1.3]) pin(x + nz * s + nx * 1.72, z - nx * s + nz * 1.72, 0.06);
  }
  for (const o of zebras) {
    if (o.sig) { // светофор справа по ходу, у стоп-линии
      for (const s of o.twin ? [1] : [1, -1]) {
        const e = o.w / 2 + 0.8, x = o.x - o.uz * e * s - o.ux * s * 2.7, z = o.z + o.ux * e * s - o.uz * s * 2.7;
        if (paved(x, z)) continue;
        extra.add('signal', x, 0, z, -o.ux * s, -o.uz * s, 1, '#ffffff');
        pin(x, z, 0.1);
      }
      continue;
    }
    for (const s of [1, -1]) {
      const e = s * (o.w / 2 + 0.9), x = o.x - o.uz * e - o.ux * s * 2.6, z = o.z + o.ux * e - o.uz * s * 2.6;
      extra.add('sign', x, 0, z, -o.ux * s, -o.uz * s, 1, '#ffffff');
      pin(x, z, 0.06);
    }
  }
  // ── остановки и «лежачие»: место настоящее, поворот берём у ближайшей дороги ──
  for (const [x0, z0, roof] of [...EXTRA.shelters, ...C.stops]) {
    const e = beside(x0, z0, 1), s = Math.sign((x0 - e.x) * -e.uz + (z0 - e.z) * e.ux) || 1;
    // nx nz смотрят от остановки на дорогу; ближе двух метров к бордюру не ставим
    const nx = e.uz * s,
      nz = -e.ux * s,
      d = Math.max(e.d, e.w / 2 + 2.2) + (roof ? 2.5 : 0),
      x = e.x - nx * d,
      z = e.z - nz * d;
    extra.add(roof ? 'stop' : 'pole', x, 0, z, nx, nz, 1, '#ffffff');
    for (let u = -4; u <= 4; u += 1) {
      for (const v of [-1.5, 0, 1.5]) {
        const i = Math.floor((x + nz * u + nx * v - AREA.x0) / GC),
          j = Math.floor((z - nx * u + nz * v - AREA.z0) / GC);
        if (i >= 0 && j >= 0 && i < gw && j < gh) m1[(j * gw + i) * 4 + 2] = 255;
      }
    }
    if (!roof) {
      pin(x, z, 0.06);
      continue;
    }
    pin(x + nz * 3.9 + nx * 0.9, z - nx * 3.9 + nz * 0.9, 0.06);
    pin(x - nz * 3.7 - nx * 0.2, z + nx * 3.7 - nz * 0.2, 0.28);
    const wall = (u0, v0, u1, v1) => {
      const [ax, az] = [x + nz * u0 + nx * v0, z - nx * u0 + nz * v0];
      const [bx, bz] = [x + nz * u1 + nx * v1, z - nx * u1 + nz * v1];
      hard.push({ ax, az, bx, bz, y0: -5, y1: 2.7, cam: true, x: (ax + bx) / 2, z: (az + bz) / 2, l: 6, stop: true });
    };
    wall(-3, -0.85, 3, -0.85);
    wall(-3, -0.85, -3, 0.5);
    wall(3, -0.85, 3, 0.5);
  }
  // ── входы в метро: лестница вниз вдоль улицы, спиной к середине станции ──
  const metro = C.metro.map((L) => {
    const cx = L.reduce((s, q) => s + q[0], 0) / L.length, cz = L.reduce((s, q) => s + q[1], 0) / L.length;
    return L.map(([x, z]) => {
      const e = beside(x, z, 1), s = (x - cx) * e.ux + (z - cz) * e.uz < 0 ? -1 : 1, nx = e.ux * s, nz = e.uz * s;
      extra.add('metro', x, 0, z, nx, nz, 1, '#ffffff');
      for (let u = -4; u <= 4; u += 1) {
        for (let v = -5; v <= 7; v += 1) {
          const i = Math.floor((x + nz * u + nx * v - AREA.x0) / GC),
            j = Math.floor((z - nx * u + nz * v - AREA.z0) / GC);
          if (i >= 0 && j >= 0 && i < gw && j < gh) m1[(j * gw + i) * 4 + 2] = 255;
        }
      }
      const wall = (u0, v0, u1, v1) => {
        const [ax, az] = [x + nz * u0 + nx * v0, z - nx * u0 + nz * v0];
        const [bx, bz] = [x + nz * u1 + nx * v1, z - nx * u1 + nz * v1];
        hard.push({ ax, az, bx, bz, y0: -5, y1: 3, cam: true, x: (ax + bx) / 2, z: (az + bz) / 2, l: 9, metro: true });
      };
      wall(-2.4, -4, 2.4, -4);
      wall(-2.4, -4, -2.4, 3.6);
      wall(2.4, -4, 2.4, 3.6);
      wall(-2.4, 2.4, 2.4, 2.4);
      return { x: x + nx * 4.6, z: z + nz * 4.6, nx, nz };
    });
  });
  for (const [x, z] of EXTRA.humps) {
    const e = beside(x, z, 2);
    extra.add('hump', e.x, 0, e.z, e.ux, e.uz, e.w - 0.3, '#ffffff');
    // небольшой уступ: машина на нём подпрыгивает
    world.plats.push({ x: e.x, z: e.z, hx: e.w / 2, hz: 0.42, c: e.ux, s: -e.uz, y: 0.075 });
  }
  // ── во дворах: площадки, коробки, сушилки, мусорки. До деревьев: деревья их обходят ──
  const by = new Map();
  for (const o of doors) {
    if (o[4]) continue;
    const h = o[5];
    (by.get(h) || by.set(h, { doors: [] }).get(h)).doors.push(o);
  }
  // место проверяем по линиям карты, а не по клеткам: клетки на телефоне крупнее, и вещи встали бы иначе
  const wide = (q, k) => ({ p: q.p, w: q.w + k }), dot = (x, z, w) => ({ p: [[x, z], [x, z]], w });
  const busy = makeRoadway([
    ...roads.map((q) => wide(q, 0.8)),
    ...B.map((h) => ({ p: [...h.p, h.p[0]], w: 4.4 })),
    ...canal.map((p) => ({ p, w: 10 })),
    ...doors.map(([x, z, nx, nz]) => ({ p: [[x, z], [x + nx * 6.5, z + nz * 6.5]], w: 4.4 })),
    ...[...EXTRA.shelters, ...C.stops].map(([x, z]) => dot(x, z, 16)),
    ...C.metro.flat().map(([x, z]) => dot(x, z, 18)),
  ], [...A.lot, ...A.pitch, ...A.yard, ...A.track, ...A.water]);
  // на вытоптанной площадке и на поле высокая трава не растёт
  for (const p of [...A.yard, ...A.pitch, ...SANDS]) {
    const X = p.map((q) => q[0]), Z = p.map((q) => q[1]);
    for (let x = Math.min(...X); x < Math.max(...X); x += GC) {
      for (let z = Math.min(...Z); z < Math.max(...Z); z += GC) {
        const i = Math.floor((x - AREA.x0) / GC), j = Math.floor((z - AREA.z0) / GC), k = (j * gw + i) * 4 + 2;
        if (i >= 0 && j >= 0 && i < gw && j < gh && m1[k] < 60 && inside(x, z, p)) m1[k] = 60;
      }
    }
  }
  for (const [cx, cz, R] of TOWN ? TILED : []) {
    for (let x = cx - R; x < cx + R; x += GC) {
      for (let z = cz - R; z < cz + R; z += GC) {
        const i = Math.floor((x - AREA.x0) / GC), j = Math.floor((z - AREA.z0) / GC), k = (j * gw + i) * 4 + 2;
        if (i >= 0 && j >= 0 && i < gw && j < gh && m1[k] < 60 && Math.hypot(x - cx, z - cz) < R) m1[k] = 60;
      }
    }
  }
  await rest(0.8);
  const fests = [];
  const yards = placeKits({
    fests,
    yards: A.yard,
    pitches: A.pitch,
    houses: [...by.values()],
    cafes: stores.filter((o) => o.k === CAFE),
    shops: stores,
    inn: (x, z, m) => Math.max(Math.abs(x), Math.abs(z)) < 303 + m,
    add: (kind, x, z, nx, nz, w, c) => extra.add(kind, x, Math.min(0.1, sag(x, z)), z, nx, nz, w, c),
    pin,
    wall: (ax, az, bx, bz, y1) =>
      hard.push({ ax, az, bx, bz, y0: -5, y1, x: (ax + bx) / 2, z: (az + bz) / 2, l: Math.hypot(bx - ax, bz - az) }),
    free: (x, z) => !openGround(x, z) && !busy(x, z) && relief.depth(x, z) < 0.05,
    lie: (x, z) => relief.at(x, z),
    mark: (x, z) => {
      const i = Math.floor((x - AREA.x0) / GC), j = Math.floor((z - AREA.z0) / GC);
      if (i >= 0 && j >= 0 && i < gw && j < gh) m1[(j * gw + i) * 4 + 2] = 255;
    },
    road: paved,
  });
  await rest(0.85);
  // частные дома в других городах: за каждым огород, сарай, теплица
  const orchard = [];
  const farm = TOWN
    ? (() => {
      const own = B.filter((h) => h.st === 4 && h.x > AREA.x0 && !h.own?.open), C1 = 30;
      // дома из своей клетки и восьми соседних
      const houseAt = catalog(B.filter((h) => !(h.x < AREA.x0 - 60)), (h) => {
        const x = (Math.floor(h.x / C1) + 0.5) * C1, z = (Math.floor(h.z / C1) + 0.5) * C1;
        return [x - C1, z - C1, x + C1, z + C1];
      }, C1);
      const near = (x, z) => {
        let best = null, d = 1e9;
        for (const h of houseAt(x, z)) {
          const e = (h.x - x) ** 2 + (h.z - z) ** 2;
          if (e < d) d = e, best = h;
        }
        return best;
      };
      for (const [kind, x, z, paint] of PLOTS) {
        extra.add(
          kind,
          x,
          Math.min(0.1, sag(x, z)),
          z,
          -0.546,
          0.838,
          1,
          paint || '#e9e6dc',
        );
      }
      for (const [kind, x, z, nx, nz] of ROWS) extra.add(kind, x, Math.min(0.1, sag(x, z)), z, nx, nz, 1, '#e9e6dc');
      return placeFarm({
        houses: own,
        near,
        add: (kind, x, z, nx, nz, w, c) => extra.add(kind, x, Math.min(0.1, sag(x, z)), z, nx, nz, w, c),
        pin,
        wall: (ax, az, bx, bz, y1) =>
          hard.push({
            ax,
            az,
            bx,
            bz,
            y0: -5,
            y1,
            x: (ax + bx) / 2,
            z: (az + bz) / 2,
            l: Math.hypot(bx - ax, bz - az),
          }),
        free: (x, z) => !busy(x, z) && relief.depth(x, z) < 0.05,
        lie: (x, z) => relief.at(x, z),
        mark: (x, z) => {
          const i = Math.floor((x - AREA.x0) / GC), j = Math.floor((z - AREA.z0) / GC);
          if (i >= 0 && j >= 0 && i < gw && j < gh) m1[(j * gw + i) * 4 + 2] = 255;
        },
        road: paved,
        tree: (x, z, s) => orchard.push([x, z, s]),
      });
    })()
    : null;
  if (LIFE) { for (const k in farm.spots) farm.spots[k].push(...(LIFE[k] || [])); }
  await rest(0.9);
  // Карты леса и дворов нужны только для расстановки. После неё оставляем
  // в памяти карту дорог, координаты для столкновений и готовые матрицы.
  {
    await rest(0.92);
    // У каждого места свой случай, считаем его из номера места. Деревья у всех стоят одинаково,
    // и если на одном устройстве дерево не влезло, соседние от этого не сдвинутся
    let dice = 0;
    const at0 = (a, b, c) => {
      dice = (Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ Math.imul(c, 83492791)) >>> 0;
    };
    const r = () => {
      dice = (dice + 0x6d2b79f5) | 0;
      let t = Math.imul(dice ^ (dice >>> 15), 1 | dice);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    r.range = (a, b) => a + (b - a) * r();
    // широкая ель у самой дорожки закрывала бы проход: там вместо неё берёза
    const pass = makeRoadway(roads.map((q) => ({ p: q.p, w: q.w + 5.6 })), []);
    // ствол не стоит в бордюре: сдвигаем его от асфальта, а если некуда, не сажаем
    const lane = makeRoadway(roads.filter((q) => q.c > 2).map((q) => ({ p: q.p, w: q.w + 1.6 })), []);
    const tight = (x, z) => {
      if (lane(x, z)) return true;
      for (let i = 0; i < 9; i++) {
        const a = i * 0.785, q = i ? 1.3 : 0;
        if (paved(x + Math.cos(a) * q, z + Math.sin(a) * q)) return true;
      }
      return false;
    };
    const put = (x0, z0, want, s = 1, firm = false) => { // firm: место проверено, у самого бордюра
      let x = x0, z = z0;
      for (let i = 0; !firm && tight(x, z); i++) {
        if (i === 16) return;
        const a = (i % 8) * 0.785, q = i < 8 ? 1.4 : 2.6;
        x = x0 + Math.cos(a) * q;
        z = z0 + Math.sin(a) * q;
        if (!free(x, z)) x = x0, z = z0;
      }
      const k = want === 'spruce' && pass(x, z) ? 'birch' : want;
      const key = Math.floor(x / 60) + ',' + Math.floor(z / 60);
      if (!trunks.has(key)) trunks.set(key, { n: [], c: null });
      trunks.get(key).n.push(x, z, 0.2);
      at0(Math.round(x * 4), Math.round(z * 4), 9);
      trees.addCity(+x.toFixed(2), +z.toFixed(2), k, s, Math.floor(r() * 3), r() * 6.28);
      treeCount++;
    };
    const free = (x, z) => {
      const i = Math.floor((x - AREA.x0) / GC), j = Math.floor((z - AREA.z0) / GC), k = (j * gw + i) * 4;
      return (i < 0 || j < 0 || i >= gw || j >= gh ||
        (m1[k] < 60 && m1[k + 1] < 60 && m1[k + 2] < 90 && m2[k + 2] < 60)) &&
        !(TOWN && (openGround(x, z) || planted(x, z)));
    };
    const st = 9.5, small = TOWN && !D.town.big; // в маленьком городе вокруг домов огороды, а не аллеи
    for (let z = AREA.z0 + 5, i = 0; z < AREA.z1; z += st, i++) {
      if (tired()) await rest(0.95);
      for (let x = AREA.x0 + 5, j = 0; x < AREA.x1; x += st, j++) {
        at0(i, j, 1);
        const X = x + r.range(-4, 4), Z = z + r.range(-4, 4);
        if (Math.max(Math.abs(X), Math.abs(Z)) < 303 || !free(X, Z)) continue;
        const a = r(), b = r(), thin = r(), big = r.range(0.8, 1.1);
        const wood = at(m2, X, Z, 0) > 128,
          park = at(m2, X, Z, 1) > 128,
          yard = at(m3, X, Z, 0) > 128,
          road = at(m3, X, Z, 1) > 128,
          wild = !yard && !road;
        if ((wood || wild) && thin < THIN) continue; // во дворах и у дорог деревья у всех одни и те же
        if (
          wood
            ? a < 0.92
            : park
            ? a < 0.5
            : wild
            ? a < (small ? 0.05 : TOWN ? 0.2 : 0.46)
            : yard
            ? a < (small ? 0.2 : TOWN ? 0.36 : 0.52)
            : a < (small ? 0.07 : 0.16)
        ) {
          put(
            X,
            Z,
            wood
              ? (LEAFY
                ? (b < 0.42 ? 'linden' : b < 0.7 ? 'maple' : b < 0.95 ? 'birch' : 'spruce')
                : X > -350 && Z < 500
                ? (b < 0.55 ? 'pine' : b < 0.8 ? 'spruce' : 'birch')
                : b < 0.4
                ? 'birch'
                : b < 0.7
                ? 'linden'
                : 'pine')
              : b < 0.38
              ? 'linden'
              : b < 0.66
              ? 'maple'
              : b < 0.92
              ? 'birch'
              : 'spruce',
            big,
          );
        }
      }
    }
    for (const [x, z, s] of orchard) if (free(x, z)) put(x, z, 'apple', s);
    if (TOWN) { for (const [x, z, kind, s, firm] of [...GROVE, ...WOODS, ...PLOT_TREES]) put(x, z, kind, s, firm); }
    // аллеи вдоль улиц: ряд лип или клёнов с каждой стороны, местами второй
    const zeb = new Map(), zk = (x, z) => Math.floor(x / 20) * 4096 + Math.floor(z / 20);
    for (const o of zebras) {
      for (const i of [-20, 0, 20]) {
        for (const j of [-20, 0, 20]) {
          const k = zk(o.x + i, o.z + j);
          (zeb.get(k) || zeb.set(k, []).get(k)).push(o);
        }
      }
    }
    const clear = (x, z) => (zeb.get(zk(x, z)) || []).every((o) => Math.hypot(o.x - x, o.z - z) > o.w / 2 + 5);
    for (const [n, q] of roads.entries()) {
      if (tired()) await rest(0.97);
      if (q.c !== 1 && (q.c !== 2 || q.w < 6)) continue;
      at0(n, 0, 2);
      const main = r() < 0.6 ? 'linden' : 'maple', second = r() < 0.5;
      let left = 0, step = 0;
      for (let i = 1; i < q.p.length; i++) {
        const a = q.p[i - 1], b = q.p[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l;
        let s = left;
        for (; s < l; s += 8.5) {
          for (const [side, off, p] of [[1, 3.4, 0.85], [-1, 3.4, 0.85], [1, 9, 0.5], [-1, 9, 0.5]]) {
            at0(n, ++step, 3);
            const miss = r() > p, e = r.range(-0.8, 0.8), k = r();
            if (miss || (off > 4 && !second)) continue;
            const d = side * (q.w / 2 + off), x = a[0] + ux * (s + e) - uz * d, z = a[1] + uz * (s + e) + ux * d;
            if (Math.max(Math.abs(x), Math.abs(z)) < 306 || !free(x, z) || !clear(x, z)) continue;
            put(x, z, k < 0.8 ? main : 'birch', 0.88 + k * 0.25);
            // под деревьями у дороги растут кусты
            if (off < 4 && k < 0.34 && free(x + ux * 4.2, z + uz * 4.2)) {
              put(x + ux * 4.2, z + uz * 4.2, 'bush', 0.55 + k);
            }
          }
        }
        left = s - l;
      }
    }
    if (TOWN) { for (const [x, z] of D.town.x.tree) if (free(x, z)) put(x, z, 'linden', 1); }
    for (const q of C.rows) {
      const p = dec(q);
      for (let i = 1; i < p.length; i++) {
        const a = p[i - 1], b = p[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
        for (let s = 0; s < l; s += 6) {
          const x = a[0] + ((b[0] - a[0]) * s) / l, z = a[1] + ((b[1] - a[1]) * s) / l;
          if (Math.max(Math.abs(x), Math.abs(z)) > 303 && at(m1, x, z, 0) < 60) put(x, z, 'linden', 0.9);
        }
      }
    }
  }

  // ── во что упираешься: держим только то, что рядом, иначе всё встанет ──
  const near = { segs: [], circles: [], surfs: [] },
    blocks = new Map(),
    push = (x, z, k, v) => {
      const c = Math.floor(x / 100) + ',' + Math.floor(z / 100);
      (blocks.get(c) || blocks.set(c, { segs: [], surfs: [] }).get(c))[k].push(v);
    };
  for (const s of hard) {
    const n = Math.ceil(s.l / 100), seen = new Set();
    for (let i = 0; i <= n; i++) {
      const x = s.ax + ((s.bx - s.ax) * i) / n,
        z = s.az + ((s.bz - s.az) * i) / n,
        c = Math.floor(x / 100) + ',' + Math.floor(z / 100);
      if (!seen.has(c)) {
        seen.add(c);
        push(x, z, 'segs', s);
      }
    }
  }
  for (const h of B) if (h.surf) push(h.x, h.z, 'surfs', h.surf);
  const mine = new Set();
  let lx = 1e9, lz = 1e9;
  function solid(x, z) {
    if (Math.hypot(x - lx, z - lz) < 22) return;
    lx = x;
    lz = z;
    const R = 190;
    if (near.segs.length) world.segs = world.segs.filter((s) => !mine.has(s));
    if (near.surfs.length) world.surfs = world.surfs.filter((s) => !mine.has(s));
    if (near.circles.length) {
      const keep = world.circles.filter((s) => !mine.has(s));
      world.circleGrid.reset();
      world.circles.length = 0;
      world.circles.push(...keep);
    }
    mine.clear();
    near.segs = [];
    near.surfs = [];
    near.circles = [];
    for (let i = Math.floor((x - R) / 100); i <= Math.floor((x + R) / 100); i++) {
      for (let j = Math.floor((z - R) / 100); j <= Math.floor((z + R) / 100); j++) {
        const b = blocks.get(i + ',' + j);
        if (!b) {
          continue;
        }
        for (const s of b.segs) {
          if (!mine.has(s)) {
            mine.add(s);
            near.segs.push(s);
          }
        }
        for (const s of b.surfs) {
          mine.add(s);
          near.surfs.push(s);
        }
      }
    }
    for (let i = Math.floor((x - 70) / 60); i <= Math.floor((x + 70) / 60); i++) {
      for (let j = Math.floor((z - 70) / 60); j <= Math.floor((z + 70) / 60); j++) {
        const T = trunks.get(i + ',' + j);
        if (!T) continue;
        if (!T.c) { // список раскладываем, только когда игрок рядом
          T.c = [];
          for (let k = 0; k < T.n.length; k += 3) T.c.push([T.n[k], T.n[k + 1], T.n[k + 2]]);
          T.n = null;
        }
        for (const c of T.c) {
          if (c.off) continue; // знак снесли
          mine.add(c);
          near.circles.push(c);
        }
      }
    }
    world.segs.push(...near.segs);
    world.surfs.push(...near.surfs);
    world.circles.push(...near.circles);
  }
  // после расстановки от карты нужны только дороги и тротуары: два числа на клетку вместо четырёх, 7 МБ → 3.7
  const ways = new Uint8Array(gw * gh * 2);
  {
    // клетка целиком одним числом: зелёный и синий лежат в его середине, это и есть дорога и тротуар
    const from = new Uint32Array(m1.buffer), to = new Uint16Array(ways.buffer);
    for (let i = 0; i < to.length; i++) to[i] = from[i] >>> 8;
  }
  m1 = m2 = m3 = null; // функции города живут, пока идёт игра, и держали бы карты целиком: каждая до 36 МБ
  const way = (x, z, ch) => {
    const i = Math.floor((x - AREA.x0) / GC), j = Math.floor((z - AREA.z0) / GC);
    return i < 0 || j < 0 || i >= gw || j >= gh ? 0 : ways[(j * gw + i) * 2 + ch] / 255;
  };
  const solidAt = catalog(B.filter((h) => h.surf), (h) => ringBox(h.p));
  let n = 0, ex = 1e9, ez = 1e9; // после прыжка на другой край карты дома нужны сразу, а не через шесть кадров
  return {
    area: AREA,
    wall: bm,
    B,
    hard,
    roads,
    A,
    canal,
    zebras,
    stores,
    fests,
    metro,
    stops: C.stops,
    made,
    yards,
    farm,
    seats, // лавки у подъездов: [x, z, куда лицом, цвет]
    doors,
    trees: treeCount,
    extra,
    parts,
    inn: (x, z) => Math.max(Math.abs(x), Math.abs(z)) < 300,
    sag,
    // то, что строят после города: забор, столб, платформа
    block(a, b, h, low = -5) {
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(l / 100), seen = new Set();
      const s = {
        ax: a[0],
        az: a[1],
        bx: b[0],
        bz: b[1],
        y0: low,
        y1: h,
        cam: h > 1.9 && low < 0,
        x: (a[0] + b[0]) / 2,
        z: (a[1] + b[1]) / 2,
        l,
      };
      for (let i = 0; i <= n; i++) {
        const x = a[0] + ((b[0] - a[0]) * i) / (n || 1),
          z = a[1] + ((b[1] - a[1]) * i) / (n || 1),
          k = Math.floor(x / 100) + ',' + Math.floor(z / 100);
        if (!seen.has(k)) seen.add(k), push(x, z, 'segs', s);
      }
      return s;
    },
    post(x, z, r) {
      const k = Math.floor(x / 60) + ',' + Math.floor(z / 60);
      if (!trunks.has(k)) trunks.set(k, { n: [], c: null });
      const t = trunks.get(k);
      if (t.c) t.c.push([x, z, r]);
      else t.n.push(x, z, r);
    },
    floor(ring, y, at) {
      const X = ring.map((p) => p[0]), Z = ring.map((p) => p[1]);
      const s = {
        ring,
        y,
        at,
        keep: true,
        x0: Math.min(...X),
        x1: Math.max(...X),
        z0: Math.min(...Z),
        z1: Math.max(...Z),
      };
      for (let x = Math.floor(s.x0 / 100); x <= Math.floor(s.x1 / 100); x++) {
        for (let z = Math.floor(s.z0 / 100); z <= Math.floor(s.z1 / 100); z++) {
          push(x * 100 + 1, z * 100 + 1, 'surfs', s);
        }
      }
    },
    roadAt: (x, z) => way(x, z, 0),
    walkAt: (x, z) => way(x, z, 1),
    // можно ли пройти по дорожке: она не режет дом и не идёт по воде
    clear: (P) => {
      const X = P.map((q) => q[0]), Z = P.map((q) => q[1]);
      const x0 = Math.min(...X), x1 = Math.max(...X), z0 = Math.min(...Z), z1 = Math.max(...Z);
      // дорожка, которая только упирается в стену, дом не режет
      const meets = ({ surf: s }) => s.x1 > x0 && s.x0 < x1 && s.z1 > z0 && s.z0 < z1;
      return P.every((v, i) => {
        const a = P[Math.max(0, i - 1)], n = Math.ceil(Math.hypot(v[0] - a[0], v[1] - a[1]) / 2) || 1;
        for (let k = 1; k <= n; k++) {
          const x = a[0] + ((v[0] - a[0]) * k) / n, z = a[1] + ((v[1] - a[1]) * k) / n;
          if (relief.depth(x, z) > 0.2) return false;
          if (solidAt(x, z).some((h) => meets(h) && inside(x, z, h.p) && !underArch(h, x, z))) return false;
        }
        return true;
      });
    },
    reeds,
    wet: inWater,
    clamp(p) {
      p.x = clamp(p.x, AREA.x0 + 40, AREA.x1 - 40);
      p.z = clamp(p.z, AREA.z0 + 40, AREA.z1 - 40);
    },
    update(p, cam, fog, eye) {
      flow.value = (performance.now() / 1000) % 3600;
      reeds.update(eye, flow.value);
      solid(p.x, p.z);
      extra.update(p);
      signs?.update();
      if (n++ % 6 && Math.abs(cam.x - ex) + Math.abs(cam.z - ez) < 40) return;
      ex = cam.x;
      ez = cam.z;
      const see = Math.min(SEE, 2.1 / Math.max(fog, 0.0034));
      for (const q of parts) q.o.visible = (q.x - cam.x) ** 2 + (q.z - cam.z) ** 2 < (see + q.r) ** 2;
    },
  };
}
