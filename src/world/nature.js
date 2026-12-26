import * as THREE from 'three';
import { S } from '../core/seasons.js';
import { canvas, lerp, merge, rng, rod, tex } from '../core/utils.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
function tube(pts, rad, seg, uvK = null) {
  const P = [], N = [], U = [], I = [];
  pts.forEach((p, i) => {
    const d = (pts[i + 1] || p).clone().sub(pts[i - 1] || p).normalize(),
      a = Math.abs(d.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0);
    const u = a.clone().cross(d).normalize(), v = d.clone().cross(u);
    for (let k = 0; k <= seg; k++) {
      const t = (k / seg) * Math.PI * 2, n = u.clone().multiplyScalar(Math.cos(t)).addScaledVector(v, Math.sin(t));
      P.push(p.x + n.x * rad[i], p.y + n.y * rad[i], p.z + n.z * rad[i]);
      N.push(n.x, n.y, n.z);
      U.push((k / seg) * 1, uvK ? p.y * uvK : 0);
      if (i && k) {
        const q = i * (seg + 1) + k;
        I.push(q, q - 1, q - seg - 2, q, q - seg - 2, q - seg - 1);
      }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setIndex(I);
  return g;
}
// карточка: 4 угла, нормаль вверх-наружу, чтобы свет был мягким
// вдали хватает трети веток, зато каждая крупнее
const thin = (list, n = 3, k = 1.6) =>
  cards(
    list.filter((_, i) => i % n === 0).map((c) => {
      const m = c.p.reduce((a, v) => a.add(v), V(0, 0, 0)).multiplyScalar(0.25);
      return { ...c, p: c.p.map((v) => v.clone().sub(m).multiplyScalar(k).add(m)) };
    }),
  );
const stub = (P, R, uv) => tube([P[0], P[P.length >> 1], P.at(-1)], [R[0], R[R.length >> 1], R.at(-1)], 4, uv);
function cards(list) {
  const P = [], N = [], U = [], C = [], I = [];
  for (const { p, n, c = 1, uv = [[0, 0], [1, 0], [1, 1], [0, 1]] } of list) {
    const b = P.length / 3;
    p.forEach((q, i) => {
      P.push(q.x, q.y, q.z);
      N.push(n.x, n.y, n.z);
      U.push(...uv[i]);
      const k = Array.isArray(c) ? c[i] : c;
      C.push(k, k, k);
    });
    I.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.setIndex(I);
  return g;
}

function leafless(seed, { H, r0, birch, first, spread, droop }) {
  const r = rng(seed), trunk = [], tr = [], lean = r.range(-0.05, 0.05), br = [], tw = [], seg = 9;
  let x = 0, z = 0;
  for (let i = 0; i <= seg; i++) {
    const t = i / seg;
    trunk.push(V(x, t * H - 0.15, z));
    tr.push(r0 * Math.pow(1 - t, 0.75) + 0.012 + (i === 0 ? r0 * 0.35 : 0));
    x += lean * 1.4 + r.range(-0.12, 0.12) * (t + 0.3);
    z += r.range(-0.13, 0.13) * (t + 0.3);
  }
  const at = (t) => {
    const f = Math.min(seg - 0.001, t * seg), i = f | 0;
    return trunk[i].clone().lerp(trunk[i + 1], f - i);
  };
  const hang = (p, s) => {
    for (let k = 0; k < 2; k++) {
      const a = r() * 6.28,
        w = s * r.range(0.42, 0.6),
        h = s * r.range(0.85, 1.2),
        dx = Math.cos(a) * w,
        dz = Math.sin(a) * w,
        up = birch ? 0.05 : 0.35;
      const tilt = birch ? 0 : r.range(-0.7, 0.7) * h;
      const A = V(p.x - dx, p.y + up * h, p.z - dz),
        B = V(p.x + dx, p.y + up * h, p.z + dz),
        D = V(-dz, 0, dx).normalize().multiplyScalar(tilt);
      const E = A.clone().add(D).setY(A.y - h * (birch ? 1 : 0.75)),
        F = B.clone().add(D).setY(B.y - h * (birch ? 1 : 0.75));
      tw.push({ p: birch ? [E, F, B, A] : [A, B, F, E], n: V(0.2, 0.9, 0.2).normalize() });
    }
  };
  const n = birch ? 24 : 17;
  for (let i = 0; i < n; i++) {
    const t = lerp(first, 0.97, i / n) + r.range(-0.015, 0.015),
      a = i * 2.4 + r.range(-0.5, 0.5),
      L = spread * (birch ? 1.05 - t * 0.85 : 1.1 - t * 0.7) * r.range(0.75, 1.15);
    let p = at(t), pit = birch ? r.range(0.75, 1.05) : r.range(0.35, 0.85);
    const pts = [p.clone()], rad = [Math.max(0.018, r0 * (birch ? 0.3 : 0.45) * (1 - t * 0.7))], S = 5;
    for (let s = 1; s <= S; s++) {
      p = p.clone().add(
        V(Math.cos(a) * Math.cos(pit), Math.sin(pit), Math.sin(a) * Math.cos(pit)).multiplyScalar(L / S),
      );
      pit -= droop + r.range(-0.1, 0.1);
      pts.push(p);
      rad.push(rad[0] * (1 - s / S) + 0.007);
      if (s > 1) hang(p, r.range(0.9, 1.5) * (birch ? 1.25 : 1.15) * Math.min(1, H / 13));
      if (s >= 1 && s < S) {
        const b = a + r.sign() * r.range(0.5, 1.1),
          l = L * r.range(0.25, 0.45),
          q = p.clone().add(V(Math.cos(b) * l, l * r.range(0.1, 0.7), Math.sin(b) * l));
        br.push(tube([p, p.clone().lerp(q, 0.5).add(V(0, l * 0.08, 0)), q], [rad[s] * 0.7, rad[s] * 0.5, 0.005], 3));
        hang(q, r.range(0.8, 1.35) * Math.min(1, H / 13));
      }
    }
    br.push(tube(pts, rad, 4));
  }
  const lush = tw.flatMap((c, i) => {
    const m0 = c.p.reduce((a, v) => a.add(v), V(0, 0, 0)).multiplyScalar(0.25),
      mid = V(0, H * (birch ? 0.6 : 0.62), 0),
      o = m0.clone().sub(mid).normalize(),
      k = H > 5
        ? Math.min(1, 0.42 + 0.62 * Math.hypot(m0.x, (m0.y - mid.y) * 0.8, m0.z) / spread) *
          (0.8 + 0.25 * Math.max(0, o.y))
        : 1,
      n = V(o.x * 0.7, o.y * 0.6 + 0.55, o.z * 0.7).normalize(),
      a = r() * 3.14,
      s = Math.hypot(c.p[0].x - c.p[1].x, c.p[0].z - c.p[1].z) * 0.52,
      h = Math.abs(c.p[0].y - c.p[2].y) * 0.5,
      j = V(r.range(-0.5, 0.5), r.range(-0.4, 0.5), r.range(-0.5, 0.5)).multiplyScalar(H > 5 ? 1 : 0.25),
      t = r.range(-0.8, 0.8) * h,
      q = m0.clone().add(j),
      dx = Math.cos(a) * s,
      dz = Math.sin(a) * s;
    return [{ p: c.p, uv: c.uv, n, c: k }, {
      p: [
        V(q.x - dx, q.y - h, q.z - dz),
        V(q.x + dx, q.y - h + t, q.z + dz),
        V(q.x + dx, q.y + h + t, q.z + dz),
        V(q.x - dx, q.y + h, q.z - dz),
      ],
      n,
      c: k * 0.92,
    }];
  });
  return {
    trunk: tube(trunk, tr, 8, birch ? 0.21 : 0.3),
    branch: merge(br),
    twig: cards(tw),
    far: thin(tw),
    lush: cards(lush),
    lushFar: thin(lush),
    far2: thin(tw, 8, 2.3),
    lush2: thin(lush, 9, 2.5),
    stub: stub(trunk, tr, birch ? 0.21 : 0.3),
    r: r0,
  };
}

function spruce(seed, H, lo = false, wide = 0.2, dens = 0) {
  const r = rng(seed), L = [], R0 = H * wide, n = dens || Math.round(H * (lo ? 1.05 : 1.75));
  for (let i = 0; i < n; i++) {
    const t = i / n,
      y = dens ? lerp(0.12, H - 0.15, t) : lerp(0.7, H - 0.5, t),
      R = R0 * Math.pow(1 - t, 0.82) * r.range(0.86, 1.12) + 0.22,
      k = t > 0.85 ? 4 : lo ? 5 : 7;
    for (let j = 0; j < k; j++) {
      const a = (j / k) * 6.283 + i * 0.9 + r.range(-0.3, 0.3),
        rr = R * r.range(0.62, 1.2),
        ca = Math.cos(a),
        sa = Math.sin(a),
        dr = (lerp(0.55, -0.2, t) + r.range(-0.16, 0.16)) * rr,
        yj = r.range(-0.3, 0.3) * (dens ? 0.3 : 1);
      const w = (rr * 0.46 + 0.1) * (lo ? 1.35 : 1),
        S = lo ? 1 : 2,
        pt = (u, side, dy) =>
          V(
            ca * rr * u - sa * w * side,
            y + yj - dr * Math.pow(u, 1.1) + dr * 0.35 * u * u * u + dy,
            sa * rr * u + ca * w * side,
          );
      const nrm = V(ca * 0.55, 0.8, sa * 0.55).normalize();
      for (let s = 0; s < S; s++) {
        const u0 = s / S,
          u1 = (s + 1) / S,
          c = [0.35 + u0 * 0.75, 0.35 + u1 * 0.75, 0.35 + u1 * 0.75, 0.35 + u0 * 0.75];
        L.push({
          p: [pt(u0, -1, -w * 0.3), pt(u1, -1, -w * 0.3), pt(u1, 0, 0), pt(u0, 0, 0)],
          n: nrm,
          c,
          uv: [[u0, 0], [u1, 0], [u1, 0.5], [u0, 0.5]],
        });
        L.push({
          p: [pt(u0, 0, 0), pt(u1, 0, 0), pt(u1, 1, -w * 0.3), pt(u0, 1, -w * 0.3)],
          n: nrm,
          c,
          uv: [[u0, 0.5], [u1, 0.5], [u1, 1], [u0, 1]],
        });
        L.push({
          p: [pt(u0, 0, -w * 0.85), pt(u1, 0, -w * 0.85), pt(u1, 0, 0.02), pt(u0, 0, 0.02)],
          n: V(ca, 0.3, sa).normalize(),
          c: c.map((q) => q * 0.8),
          uv: [[u0, 0.04], [u1, 0.04], [u1, 0.52], [u0, 0.52]],
        });
      }
    }
  }
  return {
    trunk: tube([V(0, -0.2, 0), V(0, H * 0.5, 0), V(0, H - 0.1, 0)], [0.17, 0.1, 0.012], 7, 0.3),
    leaf: cards(L),
    r: 0.2,
  };
}

function pine(seed, H) {
  const r = rng(seed), L = [], tr = [], rd = [], br = [];
  let x = 0, z = 0;
  for (let i = 0; i <= 7; i++) {
    const t = i / 7;
    tr.push(V(x, t * H - 0.2, z));
    rd.push(0.19 * (1 - t * 0.75));
    x += r.range(-0.14, 0.14);
    z += r.range(-0.14, 0.14);
  }
  for (let i = 0; i < 26; i++) {
    const t = lerp(0.56, 1.02, i / 26),
      a = i * 2.4 + r(),
      R = (1.12 - t) * H * 0.36 * r.range(0.5, 1.1) + 0.2,
      y = t * H,
      p = V(x * t + Math.cos(a) * R, y + R * 0.12, z * t + Math.sin(a) * R),
      s = r.range(0.95, 1.5) * H / 17;
    br.push(tube([V(x * t, y - R * 0.2, z * t), p], [0.05, 0.015], 3));
    for (let k = 0; k < 3; k++) {
      const b = r() * 6.28,
        dx = Math.cos(b) * s,
        dz = Math.sin(b) * s,
        h = s * 0.62,
        q = r.range(-0.4, 0.4) * h,
        n = V(Math.cos(a) * 0.4, 0.85, Math.sin(a) * 0.4).normalize();
      L.push({
        p: [
          V(p.x - dx, p.y - h, p.z - dz),
          V(p.x + dx, p.y - h + q, p.z + dz),
          V(p.x + dx, p.y + h + q, p.z + dz),
          V(p.x - dx, p.y + h, p.z - dz),
        ],
        n,
        c: [0.55, 0.55, 1.1, 1.1],
      });
    }
  }
  return {
    trunk: tube(tr, rd, 7, 0.3),
    branch: merge(br),
    leaf: cards(L),
    far: thin(L),
    stub: stub(tr, rd, 0.3),
    r: 0.22,
  };
}

// гроздь листьев на той же карточке, что и голые ветки
const leaves = () => {
  const [c, g] = canvas(512), r = rng(808);
  for (let i = 0; i < 620; i++) {
    const x = 256 + (r() - 0.5 + r() - 0.5) * 250,
      y = 256 + (r() - 0.5 + r() - 0.5) * 250,
      s = r.range(8, 17),
      a = r() * 6.28,
      k = Math.round(r.range(150, 255));
    g.save();
    g.translate(x, y);
    g.rotate(a);
    g.fillStyle = `rgb(${k},${k},${k})`;
    g.beginPath();
    g.moveTo(0, -s);
    g.quadraticCurveTo(s * 0.85, -s * 0.1, 0, s);
    g.quadraticCurveTo(-s * 0.85, -s * 0.1, 0, -s);
    g.fill();
    g.strokeStyle = 'rgba(60,60,60,.35)';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(0, -s);
    g.lineTo(0, s);
    g.stroke();
    g.restore();
  }
  return tex(c, { repeat: false });
};
// ветки у самой камеры прячем, чтобы не закрывали обзор
const NEARCUT =
  'if (length(vViewPosition) < 1.15 + .9 * fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453)) discard;\n';
export function buildTrees(scene, T, list, small = false) {
  const bark = new THREE.MeshStandardMaterial({ map: T.bark, roughness: 1 });
  const dark = new THREE.MeshStandardMaterial({ map: T.concrete.map, color: '#5a5049', roughness: 1 });
  const pineBark = new THREE.MeshStandardMaterial({ map: T.concrete.map, color: '#76594a', roughness: 1 });
  const wood = new THREE.MeshStandardMaterial({ color: '#3b322e', roughness: 1 });
  const twig = new THREE.MeshStandardMaterial({
    map: T.twigs,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    roughness: 1,
    vertexColors: true,
    alphaTest: 0.02,
  });
  const leaf = (map) =>
    new THREE.MeshStandardMaterial({
      map,
      alphaTest: 0.42,
      alphaToCoverage: true,
      side: THREE.DoubleSide,
      roughness: 1,
      vertexColors: true,
    });
  const sp = leaf(T.spruce),
    pn = leaf(T.pine),
    foliage = new THREE.MeshStandardMaterial({
      map: leaves(),
      alphaTest: 0.4,
      alphaToCoverage: true,
      side: THREE.DoubleSide,
      roughness: 0.9,
      vertexColors: true,
    });
  foliage.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uA: S.a, uB: S.b, uLeaf: S.leaf });
    s.vertexShader = 'varying float vH; varying vec3 vQ;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvH = fract(sin(dot(instanceMatrix[3].xz, vec2(12.98, 78.23))) * 4375.5); vQ = position;',
      );
    s.fragmentShader = 'varying float vH; varying vec3 vQ; uniform vec3 uA, uB; uniform float uLeaf;\n' +
      s.fragmentShader.replace(
        '#include <map_fragment>',
        '#include <map_fragment>\n' + NEARCUT +
          'float ho = fract(sin(dot(floor(vQ * 1.7), vec3(7.1, 31.7, 17.3))) * 951.13); if (ho > uLeaf + .2) discard; diffuseColor.rgb *= mix(uA, uB, clamp(vH * 1.3 + (ho - .5) * .5, 0., 1.)) * mix(.78, 1.2, ho) * 1.55;',
      ).replace(
        '#include <normal_fragment_begin>',
        'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;',
      );
  };
  const twigFar = new THREE.MeshStandardMaterial({
    map: T.twigs,
    alphaTest: 0.22,
    alphaToCoverage: true,
    side: THREE.DoubleSide,
    roughness: 1,
    vertexColors: true,
  });
  S.on((q) => {
    twigFar.color.set(q.twig);
    sp.color.set(q.spruce);
    pn.color.set(q.spruce);
    twig.color.set(q.twig);
  });
  // нормаль карточек не переворачиваем с изнанки, иначе половина хвои чёрная
  for (const m of [twig, twigFar, sp, pn]) {
    m.onBeforeCompile = (s) => {
      s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n' + NEARCUT)
        .replace(
          '#include <normal_fragment_begin>',
          'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;',
        );
    };
  }
  const kinds = {
    birch: [0, 1, 2].map((i) =>
      leafless(200 + i, {
        H: [15.5, 18, 13][i],
        r0: [0.15, 0.18, 0.12][i],
        birch: true,
        first: 0.22,
        spread: 4.4,
        droop: 0.2,
      })
    ),
    linden: [0, 1, 2].map((i) =>
      leafless(300 + i, {
        H: [11, 13.5, 8][i],
        r0: [0.17, 0.2, 0.12][i],
        birch: false,
        first: 0.2,
        spread: [5.2, 6, 3.8][i],
        droop: -0.02,
      })
    ),
    maple: [0, 1, 2].map((i) =>
      leafless(350 + i, {
        H: [9.5, 11.5, 7.5][i],
        r0: [0.16, 0.19, 0.12][i],
        birch: false,
        first: 0.24,
        spread: [4.6, 5.4, 3.5][i],
        droop: 0.05,
      })
    ),
    bush: [0, 1].map((i) =>
      leafless(400 + i, { H: 1.9 + i * 0.6, r0: 0.02, birch: false, first: 0.03, spread: 1.3, droop: -0.05 })
    ),
    spruce: [0, 1, 2].map((i) => ({
      ...spruce(500 + i, [15, 11, 18][i]),
      low: spruce(500 + i, [15, 11, 18][i], true).leaf,
      low2: spruce(500 + i, [15, 11, 18][i], true, 0.23, [9, 7, 10][i]).leaf,
    })),
    thuja: [0, 1, 2].map((i) => ({
      ...spruce(700 + i, [2.6, 3.4, 1.0][i], false, [0.17, 0.15, 0.62][i], [15, 19, 7][i]),
      r: [0.3, 0.32, 0.45][i],
    })),
    pine: [0, 1, 2].map((i) => pine(600 + i, [17, 20, 15][i])),
  };
  const mats = {
    birch: [bark, wood, twig],
    linden: [dark, wood, twig],
    maple: [dark, wood, twig],
    bush: [wood, wood, twig],
    spruce: [dark, null, sp],
    thuja: [dark, null, sp],
    pine: [pineBark, dark, pn],
  };
  // каждое дерево само по себе: насколько оно подробное, решает расстояние именно до него; за спиной не рисуем вовсе
  const r = rng(9),
    up = V(0, 1, 0),
    qt = new THREE.Quaternion(),
    H = new Map(),
    C = 40,
    put = (t, v, a, s, sy) => {
      const m = new THREE.Matrix4().compose(V(t.x, t.y || 0, t.z), qt.setFromAxisAngle(up, a), V(s, sy, s)),
        k = Math.floor(t.x / C) + ',' + Math.floor(t.z / C);
      let L = H.get(k);
      if (!L) H.set(k, L = []);
      L.push({ x: t.x, z: t.z, m, b: bags[t.k + v] });
      return m;
    };
  const N0 = small ? 17 : 26,
    N1 = small ? 55 : 85,
    SEE = small ? 165 : 270,
    bags = {},
    P = [],
    cap0 = small ? 60 : 160,
    cap1 = small ? 110 : 420;
  for (const k of Object.keys(kinds)) {
    kinds[k].forEach((K, v) => {
      const L = (bags[k + v] = []),
        bush = k === 'bush',
        th = k === 'thuja',
        add = (geo, i, lo, hi, on = 0) => {
          if (!geo) return;
          const cap = lo === 0 && hi <= N0 ? cap0 : cap1,
            im = new THREE.InstancedMesh(geo, i === 3 ? foliage : i === 4 ? twigFar : mats[k][i], cap);
          im.count = 0;
          im.frustumCulled = false;
          im.userData.live = true;
          im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
          if (i === 2 && K.twig) im.renderOrder = 2;
          scene.add(im);
          const o = { im, lo, hi, cap, n: 0, on };
          L.push(o);
          P.push(o);
        };
      // on: 1 только с листвой, −1 только голое, 0 всегда
      if (bush) {
        add(K.trunk, 0, 0, N1);
        add(K.branch, 1, 0, N0);
        add(K.twig, 2, 0, N0, -1);
        add(K.far, 4, N0, N1, -1);
        add(K.lush, 3, 0, 12, 1);
        add(K.lushFar, 3, 12, N1 * 1.3, 1);
        return;
      }
      if (th) {
        add(K.trunk, 0, 0, 40);
        add(K.leaf, 2, 0, N1);
        return;
      }
      add(K.trunk, 0, 0, N1 * 0.7);
      add(K.stub, 0, K.stub ? N1 * 0.7 : 1e9, SEE);
      if (!K.stub) L[0].hi = SEE;
      add(K.branch, 1, 0, K.twig ? N0 : N1);
      if (K.low) {
        add(K.leaf, 2, 0, N0);
        add(K.low, 2, N0, N1);
        add(K.low2, 2, N1, SEE);
        return;
      }
      if (!K.twig) {
        add(K.leaf, 2, 0, N1);
        add(K.far, 2, N1, SEE);
        return;
      }
      add(K.twig, 2, 0, N0, -1);
      add(K.far, 4, N0, N1, -1);
      add(K.far2, 4, N1, SEE, -1);
      add(K.lush, 3, 0, N0, 1);
      add(K.lushFar, 3, N0, N1, 1);
      add(K.lush2, 3, N1, SEE, 1);
    });
  }
  const cast = new Map();
  for (const t of list) {
    const v = Math.floor(r() * kinds[t.k].length),
      s = r.range(0.82, 1.16) * (t.s || 1),
      a = r() * 6.28,
      m = put(t, v, a, s, s * r.range(0.93, 1.08));
    t.r = kinds[t.k][v].r * s;
    const k = t.k + v;
    (cast.get(k) || cast.set(k, []).get(k)).push(m);
  }
  // тени двора печём один раз: эти меши видно только в тот кадр, когда тени пересчитывают
  for (const [k, L] of cast) {
    const K = kinds[k.slice(0, -1)][+k.slice(-1)];
    for (const [geo, mat, leaf] of [[K.trunk, dark, 0], [K.lush, foliage, 1], [K.low, sp, 0]]) {
      if (!geo) continue;
      const im = new THREE.InstancedMesh(geo, mat, L.length);
      L.forEach((m, i) => im.setMatrixAt(i, m));
      im.computeBoundingSphere();
      im.castShadow = true;
      im.userData.lod = [0, -1e9];
      im.userData.leaf = !!leaf;
      im.visible = false;
      scene.add(im);
    }
  }
  const it = [], see = { k: 1 };
  let lx = 1e9, lz = 1e9, la = 9, lp = 9, lf0 = -1, lk = 0;
  const update = (x, z, yaw = null, pitch = 0, half = 0.9) => {
    const lf = S.leaf.value > 0 ? 1 : 0, cull = yaw !== null && Math.abs(pitch) < 0.75;
    let da = Math.abs(yaw - la) % 6.2832;
    if (da > 3.1416) da = 6.2832 - da;
    if (
      Math.hypot(x - lx, z - lz) < 4 && (!cull || da < 0.22) && Math.abs(pitch - lp) < 0.35 && lf === lf0 &&
      lk === see.k
    ) return;
    lx = x;
    lz = z;
    la = yaw;
    lp = pitch;
    lf0 = lf;
    lk = see.k;
    for (const o of P) o.n = 0;
    const R = SEE * see.k,
      vx = -Math.sin(yaw),
      vz = -Math.cos(yaw),
      lim = Math.cos(Math.min(3.1, half + 0.34)),
      cl = Math.min(3.1, half + 0.34) > 1.45;
    let n = 0;
    for (let i = Math.floor((x - R) / C); i <= Math.floor((x + R) / C); i++) {
      for (let j = Math.floor((z - R) / C); j <= Math.floor((z + R) / C); j++) {
        const cx = (i + 0.5) * C - x, cz = (j + 0.5) * C - z, cd = Math.hypot(cx, cz);
        if (cd > R + C || (cull && !cl && cd > 70 && (cx * vx + cz * vz) / cd < lim - 0.5)) {
          continue;
        }
        const L = H.get(i + ',' + j);
        if (!L) continue;
        for (const t of L) {
          const dx = t.x - x, dz = t.z - z, d = Math.hypot(dx, dz);
          if (d > R || (cull && d > 16 && dx * vx + dz * vz < lim * d)) continue;
          const q = (it[n++] ||= {});
          q.d = d;
          q.t = t;
        }
      }
    }
    const V2 = it.slice(0, n).sort((a, b) => a.d - b.d);
    for (const { d, t } of V2) {
      for (const o of t.b) {
        if (d >= o.lo && d < o.hi && o.n < o.cap && (!o.on || (o.on > 0) === !!lf)) o.im.setMatrixAt(o.n++, t.m);
      }
    }
    for (const o of P) {
      o.im.count = o.n;
      o.im.visible = o.n > 0;
      if (!o.n) continue;
      const A = o.im.instanceMatrix;
      A.clearUpdateRanges();
      A.addUpdateRange(0, o.n * 16);
      A.needsUpdate = true;
    }
  };
  return {
    see,
    update,
    stream(all) {
      for (const t of all) put({ ...t, y: 0 }, t.n, t.a, t.s, t.s);
      lx = 1e9;
      return { update() {} };
    },
  };
}

// сухая трава и бурьян, что торчат из снега
export function buildGrass(scene, G, blocked) {
  const [c, g] = canvas(128, 128), r = rng(61);
  for (let i = 0; i < 46; i++) {
    const x = r.range(8, 120), h = r.range(30, 118), l = r.range(-18, 18);
    g.strokeStyle = r.pick(['#8d7a50', '#a08c5f', '#6f6242', '#5d5a38', '#b09b6d']);
    g.lineWidth = r.range(1, 2.6);
    g.beginPath();
    g.moveTo(x, 128);
    g.quadraticCurveTo(x + l * 0.2, 128 - h * 0.6, x + l, 128 - h);
    g.stroke();
    if (r() < 0.3) {
      g.fillStyle = '#7d6a45';
      g.beginPath();
      g.ellipse(x + l, 128 - h, 2.2, 6, l * 0.02, 0, 7);
      g.fill();
    }
  }
  const mat = new THREE.MeshStandardMaterial({
      map: tex(c, { repeat: false }),
      alphaTest: 0.3,
      side: THREE.DoubleSide,
      roughness: 1,
    }),
    up = V(0, 1, 0),
    quad = (a) => {
      const s = Math.sin(a) * 0.5, k = Math.cos(a) * 0.5;
      return { p: [V(-k, 0, -s), V(k, 0, s), V(k, 1, s), V(-k, 1, -s)], n: up };
    },
    geo = cards([quad(0.3), quad(1.9)]),
    cells = new Map(),
    m = new THREE.Matrix4(),
    q = new THREE.Quaternion();
  S.on((q) => {
    mat.color.set(q.grass);
  });
  mat.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;',
    );
  };
  for (let i = 0; i < 1500; i++) {
    const R = 12 + Math.sqrt(r()) * 190, a = r() * 6.28, x0 = Math.cos(a) * R, z0 = Math.sin(a) * R;
    for (let k = 0, n = 2 + Math.floor(r() * 7); k < n; k++) {
      const x = x0 + r.range(-1.3, 1.3), z = z0 + r.range(-1.3, 1.3);
      if (G.roadAt(x, z) > 0.04 || G.walkAt(x, z) > 0.12 || blocked(x, z)) continue;
      const key = [Math.floor(x / 45), Math.floor(z / 45)].join(), s = r.range(0.3, 0.85);
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push(
        m.compose(V(x, G.height(x, z) - 0.03, z), q.setFromAxisAngle(up, r() * 6.28), V(s, s * r.range(0.55, 1.1), s))
          .clone(),
      );
    }
  }
  for (const L of cells.values()) {
    const im = new THREE.InstancedMesh(geo, mat, L.length);
    L.forEach((a, i) => im.setMatrixAt(i, a));
    im.computeBoundingSphere();
    im.userData.lod = [0, 42];
    scene.add(im);
  }
}

// живой газон вокруг игрока: пучки травы, одуванчики, клевер; переставляются, когда отойдёшь
export function makeLawn(scene, G, blocked, small = false) {
  const [c, g] = canvas(256, 128), r = rng(77);
  for (let i = 0; i < 90; i++) {
    const x = r.range(6, 250),
      h = r.range(26, 112),
      l = r.range(-26, 26),
      w = r.range(2.2, 5),
      k = Math.round(r.range(120, 235)),
      q = g.createLinearGradient(0, 128, 0, 128 - h);
    q.addColorStop(0, `rgb(${k * 0.55 | 0},${k * 0.6 | 0},${k * 0.5 | 0})`);
    q.addColorStop(1, `rgb(${k},${k},${k * 0.86 | 0})`);
    g.fillStyle = q;
    g.beginPath();
    g.moveTo(x - w / 2, 128);
    g.quadraticCurveTo(x - w / 2 + l * 0.2, 128 - h * 0.6, x + l, 128 - h);
    g.quadraticCurveTo(x + w / 2 + l * 0.2, 128 - h * 0.55, x + w / 2, 128);
    g.fill();
  }
  const up = V(0, 1, 0),
    quad = (a) => {
      const s = Math.sin(a) * 0.5, k = Math.cos(a) * 0.5;
      return { p: [V(-k, 0, -s), V(k, 0, s), V(k, 1, s), V(-k, 1, -s)], n: up };
    },
    geo = cards([quad(0.2), quad(1.25), quad(2.3)]),
    N = small ? 1500 : 6400,
    R = small ? 10 : 18,
    step = small ? 0.5 : 0.4;
  const mat = new THREE.MeshStandardMaterial({
      map: tex(c, { repeat: false }),
      alphaTest: 0.35,
      side: THREE.DoubleSide,
      roughness: 1,
    }),
    im = new THREE.InstancedMesh(geo, mat, N);
  im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  im.frustumCulled = false;
  im.userData.live = true;
  im.receiveShadow = true;
  im.count = 0;
  scene.add(im);
  const time = { value: 0 };
  mat.onBeforeCompile = (s) => {
    s.uniforms.uT = time;
    s.vertexShader = 'uniform float uT;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nfloat wv = position.y * position.y * (sin(uT * 1.7 + instanceMatrix[3].x * .9 + instanceMatrix[3].z * .6) * .1 + sin(uT * 4.1 + instanceMatrix[3].x * 3.) * .03); transformed.x += wv; transformed.z += wv * .6;',
      );
    s.fragmentShader = s.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;',
    );
  };
  let on = false, ax = 1e9, az = 1e9;
  S.on((q) => {
    on = q.win === 0;
    mat.color.set(q.lawn);
    im.visible = on;
    ax = 1e9;
  });
  const m = new THREE.Matrix4(),
    q = new THREE.Quaternion(),
    col = new THREE.Color(),
    h2 = (a, b) => {
      const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
      return s - Math.floor(s);
    };
  let want = true;
  const tick = (p, t) => {
    time.value = t;
    im.visible = on && want;
    if (!on || !want || Math.hypot(p.x - ax, p.z - az) < 2.5) return;
    ax = p.x;
    az = p.z;
    let n = 0;
    const i0 = Math.round(p.x / step), j0 = Math.round(p.z / step), K = Math.ceil(R / step);
    for (let i = -K; i <= K; i++) {
      for (let j = -K; j <= K && n < N; j++) {
        const I = i0 + i,
          J = j0 + j,
          a = h2(I, J),
          b = h2(J + 7.3, I - 3.1),
          x = (I + a - 0.5) * step,
          z = (J + b - 0.5) * step,
          d = Math.hypot(x - p.x, z - p.z);
        if (d > R || a * b > 0.72 || G.roadAt(x, z) > 0.04 || G.walkAt(x, z) > 0.1 || blocked(x, z)) continue;
        const f = Math.min(1, (R - d) / 5),
          s = (0.3 + b * 0.26) * (0.5 + 0.5 * f),
          pt = Math.sin(x * 0.55 + Math.sin(z * 0.4) * 1.7) * Math.sin(z * 0.47 + 1.3) * 0.5 + 0.5,
          dry = Math.max(0, h2(I * 0.23 | 0, J * 0.23 | 0) - 0.55) * 1.5 + (b > 0.93 ? 0.8 : 0),
          k = 0.62 + pt * 0.34 + a * 0.2,
          tall = 0.6 + pt * 0.75;
        im.setMatrixAt(
          n,
          m.compose(
            V(x, G.height(x, z) - 0.02, z),
            q.setFromAxisAngle(up, a * 6.28),
            V(s * 1.5, (0.17 + a * 0.17) * tall * (0.35 + 0.65 * f), s * 1.5),
          ),
        );
        im.setColorAt(n, col.setRGB(k * (1 + dry * 0.45), k * (1 + dry * 0.06), k * (0.86 - dry * 0.1)));
        n++;
      }
    }
    im.count = n;
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
  };
  tick.show = (v) => {
    want = v;
    im.visible = on && v;
  };
  return tick;
}
