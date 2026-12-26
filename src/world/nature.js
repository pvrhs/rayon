import * as THREE from 'three';
import { S } from '../core/seasons.js';
import { canvas, rng, tex } from '../core/utils.js';
import { cards, makeTreeShapes } from './tree-geometry.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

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

function winterWood(T, map, color, relief) {
  const m = new THREE.MeshStandardMaterial({ map, color, normalMap: T.bark.nrm, roughness: 0.96 });
  m.normalScale.set(relief, relief);
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uWinter: S.win, uBarkNoise: { value: T.noise } });
    const pass = 'varying vec3 vStemN, vStemP;\n';
    s.vertexShader = pass + s.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      vStemN = normal;
      vStemP = position;
      #ifdef USE_INSTANCING
        vStemP.xz += instanceMatrix[3].xz;
      #endif`,
    );
    s.fragmentShader = pass + 'uniform float uWinter; uniform sampler2D uBarkNoise;\n' +
      s.fragmentShader.replace(
        '#include <map_fragment>',
        `#include <map_fragment>
      vec2 barkUV = vStemP.xz + vStemP.y * vec2(.37, .82);
      vec3 frost = texture2D(uBarkNoise, barkUV * .91).rgb;
      float grain = texture2D(uBarkNoise, barkUV * 4.65).b;
      float fleck = dot(frost - .5, vec3(.32,.33,.31)) + (grain - .5) * .26;
      float up = normalize(vStemN).y;
      float ridge = smoothstep(.56, .89, up + fleck) * smoothstep(.11,.61, frost.r + fleck * .56);
      float rim = 1. - smoothstep(.01,.105, vStemP.y + fleck * .29);
      float speck = smoothstep(.29,.41,fleck) * .52;
      float depth = smoothstep(.02,1.35, vStemP.y + frost.x * .21);
      diffuseColor.rgb *= mix(.5, 1.08, depth) * (.79 + frost.g * .44);
      float snow = uWinter * max(rim, max(speck, ridge));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.58,.62,.68) * (.43 + .44 * grain), snow * .74);`,
      );
  };
  return m;
}

function treeMaterials(T) {
  const bark = winterWood(T, T.bark.birch, '#e8e4de', 0.24), dark = winterWood(T, T.bark.dark, '#fff8ee', 0.94);
  const pineBark = winterWood(T, T.bark.dark, '#ffc79e', 0.79), wood = winterWood(T, T.bark.dark, '#c6b8ae', 0.48);
  const bare = (alphaTest) =>
    new THREE.MeshStandardMaterial({
      map: T.twigs,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      roughness: 1,
      vertexColors: true,
      alphaTest,
    });
  const leaf = (map) =>
    new THREE.MeshStandardMaterial({
      map,
      envMapIntensity: 0.52,
      alphaTest: 0.41,
      alphaToCoverage: true,
      side: THREE.DoubleSide,
      roughness: 1,
      vertexColors: true,
    });
  const sp = leaf(T.spruce.dry),
    pn = leaf(T.pine.dry),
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
  const twig = bare(0.018), twigFar = bare(0.048);
  S.on((q) => {
    twigFar.color.set(q.twig);
    twig.color.set(q.twig);
    sp.color.set(q.spruce);
    pn.color.set(q.spruce);
    sp.map = q.win ? T.spruce.frost : T.spruce.dry;
    pn.map = q.win ? T.pine.frost : T.pine.dry;
  });

  const wind = { value: 0 };
  // Нормали карточек с изнанки не переворачиваем, иначе половина хвои чёрная.
  for (const m of [twig, twigFar, sp, pn]) {
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uBreeze: wind, uEvergreen: { value: m === sp || m === pn ? 1 : 0 } });
      s.vertexShader = 'uniform float uBreeze, uEvergreen;\n' +
        s.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
      float phase = dot(instanceMatrix[3].xz + position.xz, vec2(.37, .29)) + position.y * .38;
      float tip = mix(1. - uv.y, uv.x, uEvergreen);
      float wind = sin(phase + uBreeze * 1.27) * .018 + sin(phase * 2.21 + uBreeze * 2.87) * .006;
      transformed.xz += vec2(wind, wind * .53) * tip * tip * smoothstep(.0, 3.7, position.y);`,
        );
      s.fragmentShader = 'uniform float uEvergreen;\n' + s.fragmentShader
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
        diffuseColor.a = min(1., diffuseColor.a * mix(1.71, 1., uEvergreen));
        if (uEvergreen > .5) { ` + NEARCUT + ' } else if (length(vViewPosition) < .44) discard;',
        )
        .replace(
          '#include <normal_fragment_begin>',
          'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;',
        );
    };
  }
  const mats = {
    birch: [bark, wood, twig],
    linden: [dark, wood, twig],
    maple: [dark, wood, twig],
    bush: [wood, wood, twig],
    spruce: [dark, null, sp],
    thuja: [dark, null, sp],
    pine: [pineBark, dark, pn],
  };
  return { mats, twigFar, foliage, wind, dark, sp };
}

export function buildTrees(scene, T, list, small = false) {
  const { mats, twigFar, foliage, wind, dark, sp } = treeMaterials(T);
  const kinds = makeTreeShapes();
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
        add(K.trunk, 0, 0, N0);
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
  const cast = new Map(), shadowMaterials = new Map();
  function shadowOnly(source) {
    if (!shadowMaterials.has(source)) {
      // The directional shadow pass shares the view camera's layers.
      // Keep caster silhouettes out of the color and depth buffers.
      const material = new THREE.MeshBasicMaterial({
        colorWrite: false,
        depthWrite: false,
        side: source.side,
        alphaTest: source.alphaTest,
      });
      S.on(() => {
        material.map = source.map;
      });
      shadowMaterials.set(source, material);
    }
    return shadowMaterials.get(source);
  }
  for (const t of list) {
    const v = Math.floor(r() * kinds[t.k].length),
      s = r.range(0.82, 1.16) * (t.s || 1),
      a = r() * 6.28,
      m = put(t, v, a, s, s * r.range(0.93, 1.08));
    t.r = kinds[t.k][v].r * s;
    // Directional shadow camera spans 156 m around (8, -14), plus margins for tall trees.
    if (Math.hypot(t.x - 8, t.z + 14) > 150) continue;
    const k = t.k + v;
    (cast.get(k) || cast.set(k, []).get(k)).push(m);
  }
  // тени двора печём один раз: эти меши видно только в тот кадр, когда тени пересчитывают
  for (const [k, L] of cast) {
    const K = kinds[k.slice(0, -1)][+k.slice(-1)];
    for (const [geo, mat, leaf] of [[K.stub || K.trunk, dark, 0], [K.lush, foliage, 1], [K.low, sp, 0]]) {
      if (!geo) continue;
      const im = new THREE.InstancedMesh(geo, shadowOnly(mat), L.length);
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
  let lx = 1e9, lz = 1e9, la = 9, lp = 9, lf0 = -1, lk = 0, lastCulling = false, lastHalf = 0;
  const update = (x, z, yaw = null, pitch = 0, half = 0.9) => {
    wind.value = performance.now() * 0.001;
    const lf = S.leaf.value > 0 ? 1 : 0, cull = yaw !== null && Math.abs(pitch) < 0.75;
    let da = Math.abs(yaw - la) % 6.2832;
    if (da > 3.1416) da = 6.2832 - da;
    if (
      Math.hypot(x - lx, z - lz) < 4 && lastCulling === cull &&
      (!cull || (da < 0.22 && Math.abs(half - lastHalf) < 0.01)) && Math.abs(pitch - lp) < 0.35 && lf === lf0 &&
      lk === see.k
    ) return;
    lx = x;
    lz = z;
    lastCulling = cull;
    lastHalf = half;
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
  const [c, g] = canvas(256, 192), r = rng(61);
  // У основания сухие стебли сходятся в пучок.
  for (let i = 0; i < 39; i++) {
    const x = r.range(96, 160), lean = (x - 128) * r.range(0.85, 1.78) + r.range(-43, 43);
    const h = r.range(51, 178) * (1 - Math.abs(lean) * 0.004), head = i % 7 === 0;
    const curve = g.createLinearGradient(0, 192, 0, 192 - h);
    curve.addColorStop(0, '#4e3825');
    curve.addColorStop(0.77, r.pick(['#7b5839', '#ad834f', '#816038', '#604628', '#967145']));
    curve.addColorStop(1, r.pick(['#b9996b', '#a88756', '#c19e69']));
    const w = r.range(0.84, 1.95), X = x + lean, Y = 192 - h;
    g.fillStyle = curve;
    g.beginPath();
    g.moveTo(x - w, 192);
    g.quadraticCurveTo(x + lean * 0.21 - w, Y + h * 0.21, X, Y);
    g.quadraticCurveTo(x + lean * 0.21 + w, Y + h * 0.21, x + w, 192);
    g.fill();
    if (head) {
      g.fillStyle = '#79562f';
      for (let j = 0; j < 5; j++) {
        const d = j % 2 ? 0.39 : -0.39;
        g.beginPath();
        g.ellipse(X + d * 3 - j * lean * 0.042, Y + j * 2.2, 1.16, 3.6, lean * 0.013 + d, 0, 7);
        g.fill();
      }
    }
  }
  const mat = new THREE.MeshStandardMaterial({
    map: tex(c, { repeat: false }),
    alphaTest: 0.29,
    side: THREE.DoubleSide,
    roughness: 1,
  });
  const up = V(0, 1, 0),
    quad = (a, h) => {
      const s = Math.sin(a) * 0.5, k = Math.cos(a) * 0.5;
      return { p: [V(-k, 0, -s), V(k, 0, s), V(k, h, s), V(-k, h, -s)], n: up };
    };
  const geo = cards([quad(0.3, 1), quad(1.9, 0.81), quad(2.94, 0.67)]),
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
      const key = [Math.floor(x / 45), Math.floor(z / 45)].join(), s = r.range(0.31, 0.75);
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push(
        m.compose(
          V(x, G.height(x, z) - 0.03, z),
          q.setFromAxisAngle(up, r() * 6.28),
          V(s * 1.25, s * r.range(0.63, 1.04), s * 1.25),
        ).clone(),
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
