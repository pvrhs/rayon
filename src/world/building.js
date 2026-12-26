import * as THREE from 'three';
import { inside } from './collision.js';
import { HOME, LOOK } from '../core/config.js';
import { box, lerp, merge, paint, rng, rod } from '../core/utils.js';

const FH = LOOK.floorH, PL = LOOK.plinthH;
// тип секции: ширина и проёмы [x0,y0,x1,y1]
const mid = (w, ow, y, h) => [(w - ow) / 2, y, (w + ow) / 2, y + h];
const BAY = {
  w3: { w: 3.4, o: [mid(3.4, 2.05, 0.84, 1.46)], cols: 3 },
  w2: { w: 3.0, o: [mid(3.0, 1.38, 0.84, 1.46)], cols: 2 },
  w1: { w: 3.2, o: [mid(3.2, 0.86, 0.84, 1.46)], cols: 1 },
  blank: { w: 3.2, o: [] },
  stair: { w: 3.0, o: [mid(3.0, 1.56, 0.52, 0.56), mid(3.0, 1.56, 1.77, 0.56)], cols: 1 },
  log: { w: 3.4, o: [] },
};

// панель с проёмами и откосами
function panelGeo(w, h, opens, reveal = 0.17) {
  const P = [], N = [], A = [], R = [];
  const quad = (a, b, c, d, n, rev) => {
    for (const p of [a, b, c, a, c, d]) {
      P.push(...p);
      N.push(...n);
      A.push(p[0], p[1]);
      R.push(rev);
    }
  };
  const xs = [...new Set([0, w, ...opens.flatMap((o) => [o[0], o[2]])])].sort((a, b) => a - b);
  const ys = [...new Set([0, h, ...opens.flatMap((o) => [o[1], o[3]])])].sort((a, b) => a - b);
  for (let i = 0; i < xs.length - 1; i++) {
    for (let j = 0; j < ys.length - 1; j++) {
      const cx = (xs[i] + xs[i + 1]) / 2, cy = (ys[j] + ys[j + 1]) / 2;
      if (opens.some((o) => cx > o[0] && cx < o[2] && cy > o[1] && cy < o[3])) continue;
      quad([xs[i], ys[j], 0], [xs[i + 1], ys[j], 0], [xs[i + 1], ys[j + 1], 0], [xs[i], ys[j + 1], 0], [0, 0, 1], 0);
    }
  }
  for (const [a, b, c, d] of opens) {
    const z = -reveal;
    quad([a, b, z], [c, b, z], [c, b, 0], [a, b, 0], [0, 1, 0], 1);
    quad([a, d, 0], [c, d, 0], [c, d, z], [a, d, z], [0, -1, 0], 1);
    quad([a, b, 0], [a, d, 0], [a, d, z], [a, b, z], [1, 0, 0], 1);
    quad([c, b, z], [c, d, z], [c, d, 0], [c, b, 0], [-1, 0, 0], 1);
  }
  const g = new THREE.BufferGeometry(), n = R.length, S = [], O = [], o = opens[0] || [0, 0, 0, 0];
  for (let i = 0; i < n; i++) {
    S.push(w, h);
    O.push(...o);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('aP', new THREE.Float32BufferAttribute(A, 2));
  g.setAttribute('aRev', new THREE.Float32BufferAttribute(R, 1));
  g.setAttribute('aS', new THREE.Float32BufferAttribute(S, 2));
  g.setAttribute('aO', new THREE.Float32BufferAttribute(O, 4));
  return g;
}

function frameGeo([x0, y0, x1, y1], cols, old) {
  const w = x1 - x0, h = y1 - y0, z = -0.12, L = [], t = old ? 0.055 : 0.07, c = '#ffffff';
  L.push(box(w, t, 0.07, x0 + w / 2, y0 + t / 2, z, c), box(w, t, 0.07, x0 + w / 2, y1 - t / 2, z, c));
  for (let i = 0; i <= cols; i++) {
    L.push(
      box(
        i === 0 || i === cols ? t : t * 1.35,
        h,
        0.072,
        i === 0 ? x0 + t / 2 : i === cols ? x1 - t / 2 : x0 + (w * i) / cols,
        y0 + h / 2,
        z,
        c,
      ),
    );
  }
  if (old && cols > 1) L.push(box(w / cols, 0.05, 0.07, x0 + w / cols / 2, y0 + h * 0.68, z, c)); // форточка
  return merge(L);
}
function quadGeo([x0, y0, x1, y1], z) {
  const g = new THREE.PlaneGeometry(x1 - x0, y1 - y0);
  return g.translate((x0 + x1) / 2, (y0 + y1) / 2, z);
}
const sillGeo = (o) =>
  merge([box(o[2] - o[0] + 0.1, 0.025, 0.24, (o[0] + o[2]) / 2, o[1] - 0.005, 0.0, '#c9cbcc', 0.12)]);

// ── лоджия: плита, экран, остекление ──
const LW = 3.4, LD = 1.05;
// рёбра во всю высоту по бокам лестничных окон: фон, рёбра, боковины
const RX = [[0.1, 0.66], [2.34, 2.9]];
const ribGeo = (
  h,
) => [
  merge(RX.map(([a, b]) => box(b - a, h, 0.1, (a + b) / 2, h / 2, 0.05, '#ffffff'))),
  merge(
    RX.flatMap(([a, b]) =>
      [0, 1, 2].map((i) => box(0.085, h, 0.16, a + 0.07 + (i * (b - a - 0.14)) / 2, h / 2, 0.13, '#ffffff'))
    ),
  ),
  merge([box(0.12, h, 0.2, 0.02, h / 2, 0.1, '#ffffff'), box(0.12, h, 0.2, 2.98, h / 2, 0.1, '#ffffff')]),
];
function loggiaBase(ribbed) {
  const c = '#ffffff',
    L = [
      box(LW, 0.16, LD, LW / 2, 0.08, LD / 2, '#b7b4ae'),
      box(0.1, FH, LD, 0.05, FH / 2, LD / 2, '#b9b5ad'),
      box(0.1, FH, LD, LW - 0.05, FH / 2, LD / 2, '#b9b5ad'),
    ];
  L.push(box(LW - 0.1, 0.92, 0.07, LW / 2, 0.62, LD - 0.03, c));
  if (ribbed === 2) {
    for (let j = 0; j < 3; j++) {
      for (let i = 0; i < 11; i++) {
        const g = new THREE.ConeGeometry(0.21, 0.07, 4).rotateX(Math.PI / 2);
        g.translate(0.2 + i * 0.3, 0.32 + j * 0.3, LD + 0.04);
        L.push(paint(g, c));
      }
    }
    L.push(box(LW, 0.05, 0.12, LW / 2, 1.09, LD - 0.02, '#cfccc6'));
  } else if (ribbed) {
    for (let i = 0; i < 22; i++) {
      L.push(box(0.07, 0.86, 0.035, 0.12 + i * 0.15, 0.62, LD + 0.02, c));
    }
  } else L.push(box(LW, 0.06, 0.12, LW / 2, 1.09, LD - 0.02, '#cfccc6'));
  return merge(L);
}
function loggiaGlaze(kind) {
  const c = '#ffffff',
    z = LD - 0.05,
    L = [],
    y0 = 1.12,
    y1 = 2.76,
    n = kind === 0 ? 4 : kind === 1 ? 6 : 3,
    t = kind === 1 ? 0.06 : 0.07;
  for (let i = 0; i <= n; i++) L.push(box(t, y1 - y0, 0.07, 0.08 + ((LW - 0.16) * i) / n, (y0 + y1) / 2, z, c));
  L.push(box(LW - 0.1, t, 0.07, LW / 2, y0 + t / 2, z, c), box(LW - 0.1, t, 0.07, LW / 2, y1 - t / 2, z, c));
  if (kind === 1) L.push(box(LW - 0.1, 0.05, 0.06, LW / 2, y0 + 1.16, z, c));
  for (const x of [0.03, LW - 0.03]) {
    for (let i = 0; i < 2; i++) L.push(box(0.06, y1 - y0, t, x, (y0 + y1) / 2, 0.06 + i * (LD - 0.2), c));
  }
  return merge(L);
}

export function makeKit(M) {
  const kit = { panel: {}, frame: {}, frameOld: {}, glass: {}, sill: {} };
  for (const k in BAY) {
    const b = BAY[k];
    kit.panel[k] = panelGeo(b.w, FH, b.o);
    if (!b.o.length) continue;
    kit.frame[k] = merge(b.o.map((o) => frameGeo(o, b.cols, false)));
    kit.frameOld[k] = merge(b.o.map((o) => frameGeo(o, b.cols, true)));
    kit.sill[k] = merge(b.o.map(sillGeo));
    kit.glass[k] = quadGeo(b.o[0], -0.13);
    if (b.o[1]) kit.glass[k + 'b'] = quadGeo(b.o[1], -0.13);
  }
  kit.stairTop = panelGeo(3, 1.4, [[0.72, 0.65, 2.28, 1.21]]);
  kit.door = panelGeo(3, PL + 1.4, [[0.75, 0.16, 2.25, 2.34]], 0.3);
  kit.plinth = panelGeo(3.2, PL, []);
  kit.para = panelGeo(3.2, 1.0, []);
  kit.logBase = [0, 1, 2].map(loggiaBase);
  kit.ribs = ribGeo(FH);
  kit.ribsP = ribGeo(1.0);
  kit.ribsD = ribGeo(PL + 0.02);
  kit.logGlaze = [0, 1, 2].map(loggiaGlaze);
  const lg = [quadGeo([0.06, 1.1, LW - 0.06, 2.76], LD - 0.07)];
  for (const s of [0, 1]) {
    const q = new THREE.PlaneGeometry(LD, 1.66);
    q.rotateY(s ? Math.PI / 2 : -Math.PI / 2);
    q.translate(s ? LW - 0.02 : 0.02, 1.93, LD / 2);
    lg.push(q);
  }
  kit.logGlass = lg;
  kit.ac = merge([box(0.8, 0.55, 0.3, 0, 0, 0.2, '#c8c8c4'), box(0.42, 0.42, 0.02, -0.12, 0, 0.36, '#55585a')]);
  kit.dish = (() => {
    const g = paint(new THREE.SphereGeometry(0.42, 14, 6, 0, 6.3, 0, 0.75), '#c9c9c5');
    g.rotateX(Math.PI / 2 - 0.4);
    g.translate(0, 0.1, 0.0);
    return merge([g, rod([0, 0, 0], [0, 0, 0.42], 0.02, '#777')]);
  })();
  return { kit, M };
}

const WOOD = ['#6d5a48', '#8c8a80', '#a9a598', '#5c4a3b', '#7b8588'];
const SCREEN = ['#a9a7a1', '#b4b1a9', '#9b9c98', '#bdb9ae', '#8f979a', '#a89c8c'];

// Квадрат стены: a->b слева направо, если смотреть снаружи
export function wall(B, { kit, M }, a, b, opt) {
  const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L;
  const {
      floors,
      tint,
      r,
      far = false,
      kind = 'panel',
      stairs = [],
      shared = false,
      back = false,
      insulated = false,
      mainAt = -1,
      hero = -1,
      concaveA = false,
      concaveB = false,
      base = 0,
      fix = null,
      style: st = null,
    } = opt,
    low = st && !back && !shared ? st.low || 0 : 0;
  const PS = kind === 'panel' ? LOOK.panelSpread : 0.012,
    mat = kind === 'panel' ? M.facade : M.plaster,
    C = new THREE.Color(),
    base0 = new THREE.Color(tint);
  const basis = new THREE.Matrix4().makeBasis(
    new THREE.Vector3(ux, 0, uz),
    new THREE.Vector3(0, 1, 0),
    new THREE.Vector3(-uz, 0, ux),
  );
  const at = (s, y, z = 0, sx = 1, sy = 1) =>
    basis.clone().multiply(new THREE.Matrix4().makeScale(sx, sy, 1)).setPosition(
      a[0] + ux * s - uz * z,
      y,
      a[1] + uz * s + ux * z,
    );
  const vary = (col, k = PS) => {
    const v = 1 + r.range(-k, k);
    return C.set(col).multiplyScalar(v).multiply(
      new THREE.Color(1 + r.range(-0.015, 0.015), 1, 1 + r.range(-0.03, 0.02)),
    );
  };
  const F = '|' + kind + (far ? 'f' : '');

  // раскладка секций
  const bays = [];
  const fill = (s0, s1, leftStair, rightStair) => {
    const len = s1 - s0;
    if (len < 0.4) return;
    let n = Math.max(1, Math.round(len / 3.35)), t = [];
    for (let i = 0; i < n; i++) {
      let k;
      if (shared || (L < 16.5 && !stairs.length && kind === 'panel')) {
        k = shared ? 'blank' : n > 2 && i === n - 1 ? 'w1' : 'blank';
      } else if (kind !== 'panel') k = i % 4 === 3 ? 'w2' : 'w3';
      else if (back) k = ['w3', 'log', 'w2', 'w3', 'log', 'w3'][i % 6];
      else k = (i === 0 && leftStair) || (i === n - 1 && rightStair) ? 'w2' : 'w3';
      if (!back && kind === 'panel' && !shared && n > 1 && ((i === 0 && concaveA) || (i === n - 1 && concaveB))) {
        k = 'log';
      }
      if (
        st?.loggia && kind === 'panel' && !back && !shared && n >= 4 && L >= 16.5 &&
        (i === n >> 1 || (n > 6 && i === (n >> 1) - 1))
      ) k = 'log';
      if (len < 2) k = 'blank';
      t.push(k);
    }
    const sum = t.reduce((q, k) => q + BAY[k].w, 0), sc = len / sum;
    let s = s0;
    for (const k of t) {
      bays.push({ k, s, sc });
      s += BAY[k].w * sc;
    }
  };
  let cur = 0;
  stairs.forEach((st, i) => {
    const s0 = Math.max(cur, st.s - 1.5);
    fill(cur, s0, i > 0, true);
    bays.push({ k: 'stair', s: s0, sc: 1, st });
    cur = s0 + 3;
  });
  fill(cur, L, stairs.length > 0, false);

  // белые заплатки утепления: три секции подряд на случайном этаже
  const patches = new Set();
  if (insulated && !back && !shared) {
    const i0 = Math.floor(r() * Math.max(1, bays.length - 3)), f0 = 1 + Math.floor(r() * (floors - 2));
    for (let i = i0; i < i0 + 3; i++) patches.add(i + ':' + f0);
    if (r() < 0.6) {
      const j = Math.floor(r() * bays.length);
      patches.add(j + ':0');
      patches.add(j + 1 + ':0');
    }
  }

  const si = bays.findIndex((q) => q.k === 'stair'),
    fixed = (bi, f) => (fix || []).find((q) => q[0] === f && bi - si >= q[1] && bi - si <= q[2]); // заплатки, что видны на панораме
  bays.forEach((bay, bi) => {
    const { k, s, sc } = bay, def = BAY[k], w = def.w * sc;
    // цоколь
    if (k !== 'stair') {
      B.add(
        'plinth',
        () => ({ geo: kit.plinth, mat: M.plaster }),
        at(s, base, -0.05, w / 3.2),
        vary(st?.plinth || LOOK.plinth, 0.012),
      );
    }
    B.add(
      'para' + F,
      () => ({ geo: kit.para, mat }),
      at(s, base + PL + floors * FH, 0, w / 3.2),
      vary(opt.paraTint || tint),
    );
    const ribs = k === 'stair' && st?.ribs,
      rib = (key, geos, y) =>
        geos.forEach((geo, i) => B.add(key + i, () => ({ geo, mat: M.bare }), at(s, y), C.set(st.ribs[[1, 0, 2][i]])));
    if (ribs) {
      rib('ribP', kit.ribsP, base + PL + floors * FH);
      if (floors > 1) rib('ribD', kit.ribsD, base + PL + 1.62);
    }
    for (let f = 0; f < floors; f++) {
      const y = base + PL + f * FH, m = at(s, y, 0, sc);
      if (ribs && f) rib('rib', kit.ribs, y);
      if (k === 'stair' && f === 0) {
        B.add('door' + F, () => ({ geo: kit.door, mat }), at(s, base), vary(tint));
        B.add('stairTop' + F, () => ({ geo: kit.stairTop, mat }), at(s, base + PL + 1.4), vary(tint));
        if (!bay.st.main) B.add('glS1' + F, () => ({ geo: kit.glass.stairb, mat: M.glass }), m, null, 11);
        if (!far) {
          B.add('frS1', () => ({ geo: frameGeo(BAY.stair.o[1], 1, false), mat: M.bare, lod: 75 }), m, C.set('#8b8a85'));
        }
        continue;
      }
      if (k === 'log') {
        B.add('pblank' + F, () => ({ geo: kit.panel.blank, mat }), at(s, y, 0, w / 3.2), vary(tint));
        const rib = st ? st.rib : r() < 0.45 ? 1 : 0, gz = Math.floor(r() * 3);
        B.add(
          'lb' + rib,
          () => ({ geo: kit.logBase[rib], mat: M.concrete, lod: 260 }),
          m,
          vary(r.pick(st?.screen || SCREEN), st ? 0.025 : 0.06),
        );
        if (r() > 0.06) {
          const tile = 12 + Math.floor(r() * 4), wood = gz === 1 || r() < 0.25;
          kit.logGlass.forEach((g, i) => B.add('lgl' + i, () => ({ geo: g, mat: M.glass }), m, null, tile));
          if (!far) {
            B.add(
              'lg' + gz,
              () => ({ geo: kit.logGlaze[gz], mat: M.bare, lod: 75 }),
              m,
              vary(wood ? r.pick(WOOD) : '#c9cac8', 0.06),
            );
          }
        }
        continue;
      }
      const fx = k !== 'stair' && fixed(bi, f),
        render = fx ||
          (patches.has(bi + ':' + f) || (f < 2 && low && ((bi * 7919 + Math.round(L * 10)) % 100) / 100 < low)) &&
            k !== 'stair';
      if (render) {
        B.add(
          'ins' + k,
          () => ({ geo: kit.panel[k], mat: M.plaster }),
          at(s, y, 0.07, sc),
          vary(fx ? fx[3] : st ? new THREE.Color('#dcdcd8').multiplyScalar(1.35) : '#cfcfcd', 0.03),
        );
      }
      B.add('p' + k + F, () => ({ geo: kit.panel[k], mat }), m, vary(tint));
      if (!def.o.length) continue;
      const isHero = hero === f && bay.hero !== false && k === 'w2' && !B.heroDone;
      if (isHero) B.heroDone = true;
      const tile = k === 'stair' ? 11 : isHero ? 10 : r() < 0.035 ? 8 + Math.floor(r() * 2) : Math.floor(r() * 8);
      const skip = k === 'stair' && bay.st.main;
      if (!skip) {
        const fr = far && k !== 'stair';
        B.add('g' + k + (fr ? 'F' : ''), () => ({ geo: kit.glass[k], mat: fr ? M.glassFar : M.glass }), m, null, tile);
        if (k === 'stair') B.add('gsb', () => ({ geo: kit.glass.stairb, mat: M.glass }), m, null, 11);
      }
      if (far) continue;
      const old = r() < LOOK.oldWindowShare && !isHero;
      B.add(
        (old ? 'fo' : 'f') + k,
        () => ({ geo: old ? kit.frameOld[k] : kit.frame[k], mat: M.bare, lod: 75 }),
        m,
        k === 'stair'
          ? C.set('#7d7c78')
          : old
          ? vary(r.pick(['#a39d8e', '#8b7b68', '#b3afa4']), 0.05)
          : vary('#dcdedd', 0.03),
      );
      if (k !== 'stair') B.add('s' + k, () => ({ geo: kit.sill[k], mat: M.prop, lod: 60 }), m);
      if (k !== 'stair' && r() < 0.03) {
        B.add('ac', () => ({ geo: kit.ac, mat: M.prop, lod: 60 }), at(s + 0.35, y + 0.5));
      }
      if (k !== 'stair' && r() < 0.02) {
        B.add('dish', () => ({ geo: kit.dish, mat: M.prop, lod: 60 }), at(s + w - 0.3, y + 1.7, 0.2));
      }
    }
  });
  return { at, L, bays };
}

export const orient = (ring) => { // обход так, чтобы наружу смотрело вправо от взгляда
  let A = 0;
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length];
    A += p[0] * q[1] - q[0] * p[1];
  });
  return A < 0 ? ring.slice() : ring.slice().reverse();
};
export function simplify(ring) { // убрать точки на прямой
  return ring.filter((p, i) => {
    const a = ring[(i + ring.length - 1) % ring.length], b = ring[(i + 1) % ring.length];
    const c = (p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0]);
    return Math.abs(c) / (Math.hypot(p[0] - a[0], p[1] - a[1]) * Math.hypot(b[0] - p[0], b[1] - p[1]) + 1e-6) > 0.06;
  });
}

export function roof(ring, y, M, group, { vents = 0, r, edge = '#6e6f70' }) {
  const sh = new THREE.Shape(ring.map((p) => new THREE.Vector2(p[0], -p[1])));
  const top = paint(new THREE.ShapeGeometry(sh).rotateX(-Math.PI / 2).translate(0, y - 0.12, 0), '#77787a');
  const L = [top];
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    L.push(
      box(l + 0.12, 0.05, 0.42, 0, 0, 0, edge).rotateY(-Math.atan2(q[1] - p[1], q[0] - p[0])).translate(
        (p[0] + q[0]) / 2,
        y + 0.02,
        (p[1] + q[1]) / 2,
      ),
    );
  });
  const cx = ring.reduce((s, p) => s + p[0], 0) / ring.length, cz = ring.reduce((s, p) => s + p[1], 0) / ring.length;
  for (let i = 0; i < vents; i++) {
    const p = r.pick(ring), t = r.range(0.25, 0.7), x = lerp(cx, p[0], t), z = lerp(cz, p[1], t);
    if (!inside(x, z, ring)) continue;
    L.push(box(1.5, 1.0, 0.9, x, y + 0.4, z, '#a5a29a'), box(1.9, 0.07, 1.3, x, y + 1.05, z, '#4b4c4d'));
    if (r() < 0.5) {
      L.push(
        rod([x + 2, y, z], [x + 2, y + 3.6, z], 0.025, '#555'),
        ...[0, 1, 2, 3].map((j) =>
          rod([x + 1.4 + j * 0.08, y + 3.4 - j * 0.28, z], [x + 2.6 - j * 0.08, y + 3.4 - j * 0.28, z], 0.012, '#666')
        ),
      );
    }
  }
  const m = new THREE.Mesh(merge(L), M.concrete);
  m.castShadow = true;
  group.add(m);
}

// крыльцо: стены, козырёк из профлиста, ступени. Локально: x вдоль фасада, z наружу
export function porchGeo(mainOpen, col) {
  const pk = col || LOOK.canopy, wl = col ? '#a5a39e' : LOOK.porch, solid = [], W = 4.1, D = 2.3, y = 2.62;
  if (!col) { // слева мусорокамера со своей дверью, вход правее, за столбом
    const st = '#3c4146', x0 = -1.92, x1 = -0.72;
    solid.push(
      box(0.12, y, D, x0, y / 2, D / 2, wl),
      box(0.12, y, D - 0.3, x1, y / 2, D / 2 - 0.15, wl),
      box(0.34, y, 0.34, x1, y / 2, D - 0.17, wl),
      box(1.2, y - 2.24, 0.1, -1.32, 2.24 + (y - 2.24) / 2, D - 0.07, wl),
      box(1.1, 0.04, D - 0.1, -1.32, 0.18, D / 2, '#5d5852'),
      box(1.08, y, 0.05, -1.32, y / 2, 0.45, '#2b2421'),
    );
    solid.push(
      mainOpen
        ? box(0.05, 2.06, 0.95, -1.84, 1.21, 0.48, st).rotateY(-0.35).translate(0.75, 0, D - 0.6)
        : box(1.02, 2.06, 0.05, -1.32, 1.21, D - 0.04, st),
      box(0.06, 2.1, 0.08, -1.84, 1.23, D - 0.05, '#2c3034'),
      box(1.1, 0.06, 0.08, -1.32, 2.25, D - 0.05, '#2c3034'),
    );
    const gx = W / 2 - 0.12, g = '#17191b';
    for (let i = 0; i < 9; i++) solid.push(box(0.025, 2.5, 0.025, gx, 1.36, 0.12 + (i * (D - 0.4)) / 8, g));
    for (const h of [0.35, 0.95, 1.55, 2.15, 2.55]) {
      solid.push(box(0.025, 0.03, D - 0.36, gx, h, 0.1 + (D - 0.4) / 2, g)); // чёрная решётка справа
    }
  } else {solid.push(
      box(0.26, y, D, -W / 2 + 0.13, y / 2, D / 2, wl),
      box(0.3, y, 0.42, W / 2 - 0.75, y / 2, D - 0.25, wl),
    );}
  solid.push(box(W, 0.14, D + 0.1, 0, y + 0.05, D / 2, '#8d8a86'));
  const n = 40; // профлист по кромке
  for (let i = 0; i < n; i++) {
    solid.push(
      box(
        (W + 0.1) / n * 0.62,
        0.5,
        0.05,
        -W / 2 + ((W + 0.1) * (i + 0.5)) / n - 0.05,
        y + 0.22,
        D + 0.09 - (i % 2) * 0.035,
        pk,
      ),
    );
  }
  const sn = Math.round(n * D / W);
  for (const sx of [-1, 1]) {
    for (let i = 0; i < sn; i++) {
      solid.push(
        box(0.05, 0.5, (D / sn) * 0.62, sx * (W / 2 + 0.04 - (i % 2) * 0.035), y + 0.22, (D * (i + 0.5)) / sn, pk),
      );
    }
  }
  solid.push(box(W + 0.16, 0.04, D + 0.2, 0, y + 0.47, D / 2, pk));
  solid.push(
    box(W + 0.3, 0.16, D + 0.3, 0, 0.08, D / 2 + 0.1, '#9a9893'),
    box(2.6, 0.08, 0.5, 0.2, 0.04, D + 0.5, '#8f8d88'),
  );
  if (col) {
    for (const [x, z] of [[W / 2 - 0.1, D], [W / 2 - 0.1, 0.4]]) {
      solid.push(rod([x, 0.1, z], [x, 1.0, z], 0.022, '#4d5552'));
    }
  }
  if (col) {
    solid.push(
      rod([W / 2 - 0.1, 1.0, D], [W / 2 - 0.1, 1.0, 0.4], 0.022, '#4d5552'),
      rod([W / 2 - 0.1, 0.55, D], [W / 2 - 0.1, 0.55, 0.4], 0.016, '#4d5552'),
    );
  }
  const dk = '#4a4f54';
  if (mainOpen) solid.push(box(0.06, 2.1, 1.0, 0.78, 1.21, 0.32, dk, 0, 0.5)); // распахнутая дверь
  else {solid.push(
      box(1.5, 2.18, 0.06, 0, 1.25, -0.22, dk),
      box(0.03, 2.1, 0.08, 0.25, 1.25, -0.2, '#2c3034'),
      box(0.05, 0.3, 0.1, 0.1, 1.2, -0.16, '#b0b0ac'),
    );}
  solid.push(box(0.16, 0.24, 0.05, 1.0, 1.45, 0.03, '#7d8082'), box(0.3, 0.14, 0.16, 0, 2.48, 0.1, '#cfcab8')); // домофон, плафон
  return merge(solid);
}
