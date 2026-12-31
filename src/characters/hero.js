import { CHOP, GUN } from '../gameplay/arsenal.js';
import { Q } from '../core/quality.js';
import { slow } from '../core/bits.js';
import * as THREE from 'three';
import { box, canvas, clamp, lerp, loft, merge, normalTex, paint, rng, smooth, tex, tileNoise } from '../core/utils.js';
import { headParts } from './heads.js';
import { dropMaterial, faceFor, FACES, headForm, headGeometry, personMaterial } from './residents.js';
import {
  cleanLook,
  FACE,
  FACES2,
  GLOVES,
  HAIR,
  HATC,
  HATS,
  HEADS,
  HOODS,
  NECKS,
  PANTS,
  SACKS,
  SHOES,
  SKIN,
  TEES,
} from './appearance.js';
import {
  boot,
  cloth,
  cuff,
  fist,
  hand,
  HIP,
  hoodie,
  hoodieTex,
  hoodieW,
  hoodUp,
  pants,
  pantsTex,
  pantsW,
  SH,
  skinOf,
  sneaker,
  sneakerPart,
  TH,
  TL,
  weigh,
} from './body.js';
import {
  armFp,
  armGeo,
  badge,
  coatGeo,
  gear,
  legGeo,
  shoeOf,
  shoeRough,
  shortTee,
  wearOff,
  wearOn,
} from './clothes.js';
import { gloveOf, HATBASE, putOn } from './accessories.js';
import { asset } from '../core/assets.js';
import { fine } from '../render/lod.js';
import { fit, joints } from './physique.js';
import { grab, holdGun, holdThing, restFist, swingBat } from './grip.js';
export { loft } from '../core/utils.js';

// Чувак: бритая голова, крашеное худи AJ, карго в пятнах, берцы, зелёная лаковая маска.
// Лицом в +Z. Сечения: [y, полуширина x, полуширина z, сдвиг x, сдвиг z]
const memo = (f, m = new Map()) => (...a) => {
  const k = a.join();
  if (!m.has(k)) m.set(k, f(...a));
  return m.get(k);
};
const LITE = Q.lite,
  V3 = (x, y, z) => new THREE.Vector3(x, y, z),
  BALD = FACES.findIndex((f) => f.seed === 31);
const AO = {
  r: [[0.016, 0.3], [0.045, 0.34], [0.1, 0.36]],
  f: (x, y, z) =>
    Math.min(y > 0.8 ? hoodie(x, y, z) : 1, y < 1.05 ? pants(x, y, z) : 1, Math.hypot(x, (y - 1.72) * 0.75, z) - 0.088),
};
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3();
// форма лепится один раз и потом общая для всех персонажей; лепить её может фоновый поток (core/remote.js)
export const parts = slow(() => {
  const h = LITE ? 0.0165 : 0.011,
    skinC = (x, y, z, k) => {
      const w = noiseless(x, y, z);
      return [0.62 + w * 0.05 + k * 0.05, 0.36 + w * 0.04 - k * 0.05, 0.28 + w * 0.03 - k * 0.05];
    };
  const hand1 = (s) => {
    const f = hand(s);
    return skinOf(f, [-0.055, -0.475, -0.055], [0.055, -0.215, 0.078], LITE ? 0.0056 : 0.0038, {
      ao: { r: [[0.006, 0.35], [0.018, 0.3]], f },
      col: (x, y, z) => skinC(x, y, z, Math.max(0, 1 - Math.abs(y + 0.378) / 0.012) + (y < -0.43 ? 0.8 : 0)),
    });
  };
  const fist1 = (s) => {
    const f = fist(s);
    return skinOf(f, [-0.06, -0.075, -0.075], [0.06, 0.12, 0.045], LITE ? 0.005 : 0.0034, {
      ao: { r: [[0.006, 0.4], [0.018, 0.3]], f },
      col: (x, y, z) => skinC(x, y, z, Math.max(0, 1 - Math.hypot(y - 0.095, z + 0.004) / 0.014)),
    });
  };
  return {
    top: weigh(skinOf(hoodie, [-0.64, 0.81, -0.22], [0.64, 1.6, 0.2], h, { ao: AO }), hoodieW),
    leg: weigh(skinOf(pants, [-0.31, 0.015, -0.18], [0.31, 1.06, 0.18], h, { ao: AO }), pantsW),
    boot: skinOf(boot, [-0.075, -0.52, -0.11], [0.075, -0.25, 0.225], LITE ? 0.009 : 0.006, {
      ao: { r: [[0.012, 0.35], [0.03, 0.25]], f: boot },
      col: (x, y, z, n) => {
        const k = y < -0.467 ? 0.012 : 0.028 + 0.02 * Math.max(0, n[1]);
        return [k * 1.1, k, k * 0.86];
      },
    }),
    hand: { [-1]: hand1(-1), 1: hand1(1) },
    fist: { [-1]: fist1(-1), 1: fist1(1) },
    cuff: skinOf(cuff, [-0.1, -0.47, -0.1], [0.1, 0.02, 0.1], 0.0105, {
      ao: { r: [[0.012, 0.4], [0.03, 0.25]], f: cuff },
    }),
  };
}, 'heroParts');
// широкий хват: бутылка, цевьё
const wide1 = memo((s) => {
  const f = fist(s, true);
  return skinOf(f, [-0.062, -0.075, -0.1], [0.062, 0.13, 0.045], LITE ? 0.005 : 0.0036, {
    ao: { r: [[0.006, 0.4], [0.018, 0.3]], f },
    col: () => [0.62, 0.36, 0.28],
  });
});
const noiseless = (x, y, z) => Math.sin(x * 190 + y * 130) * Math.sin(y * 170 - z * 210);
const RT = [1.24, 1.6, 0.8], RP = [0.62, 1.1, 1.1];
const topMat = memo((c) => cloth(hoodieTex(!!c, LITE), RT, c || '#fff')),
  legMat = memo((c) => cloth(pantsTex(!!c, LITE), RP, c || '#fff')),
  fpMat = memo((c) => cloth(hoodieTex(!!c, LITE), RT, c || '#fff', [0.42, 1.28, 0]));
const upMat = memo((c) => cloth(hoodieTex(!!c, LITE), RT, c || '#fff', [0, 1.24, 0])),
  upGeo = slow(() =>
    skinOf(hoodUp, [-0.155, -0.09, -0.19], [0.155, 0.37, 0.15], LITE ? 0.0095 : 0.0062, {
      ao: { r: [[0.012, 0.35], [0.035, 0.35]], f: hoodUp },
    }), 'капюшон'),
  tone = (t) => {
    const c = SKIN[t]?.[1];
    if (!c) return new THREE.Color(1, 1, 1);
    const a = new THREE.Color(c), b = new THREE.Color('#cfa38c');
    return a.setRGB(a.r / b.r, a.g / b.g, a.b / b.b);
  },
  skinM = memo((t = 0) =>
    new THREE.MeshStandardMaterial({ vertexColors: true, color: tone(t), roughness: 0.55, envMapIntensity: 0.9 })
  ),
  bootM = memo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42 }));
// обувь: берцы одного кроя разных цветов и кроссовки
const sneakRaw = memo(() =>
  skinOf(sneaker, [-0.075, -0.52, -0.11], [0.075, -0.25, 0.225], LITE ? 0.008 : 0.005, {
    ao: { r: [[0.012, 0.3], [0.03, 0.2]], f: sneaker },
    col: sneakerPart,
  })
);
const shoeGeo = memo((k) => {
    const [, hex, low, own] = SHOES[k] || SHOES[0];
    if (own) return shoeOf(own);
    if (!k) return parts().boot;
    const src = low ? sneakRaw() : parts().boot,
      g = src.clone(),
      A = g.attributes.color,
      c = new THREE.Color(hex),
      w = new THREE.Color(k === 4 ? '#d9d7d0' : '#efede6'),
      s = new THREE.Color(k === 3 ? '#b9b8b4' : '#e4e2dc');
    for (let i = 0; i < A.count; i++) {
      const a = A.getX(i), b = A.getY(i), d = A.getZ(i);
      if (low) A.setXYZ(i, c.r * a + w.r * b + s.r * d, c.g * a + w.g * b + s.g * d, c.b * a + w.b * b + s.b * d);
      else {
        const v = b / 0.03;
        if (g.attributes.position.getY(i) > -0.467) A.setXYZ(i, c.r * v, c.g * v, c.b * v);
      }
    }
    return g;
  }),
  shoeM = memo((low) => (low ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }) : bootM()));
const AN = 0.4, // высота голеностопа от колена
  ankle = ({ shoe }, a) => {
    shoe.rotation.x = a;
    shoe.position.y = -AN + AN * Math.cos(a);
    shoe.position.z = AN * Math.sin(a);
  };
const ownShoe = memo((k) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: shoeRough(k) }));
// руки для вида из глаз: тот же рукав и настоящий кулак
export function fpArm(s, look, skin = 0, tee = 0, glove = 0) {
  const g = new THREE.Group(), P = parts(), [, c, key] = tee ? TEES[tee] : HOODS[look] || HOODS[0];
  for (
    const [q, m] of [
      shortTee(key) ? [armFp(), skinM(skin)] : [P.cuff, key ? gear(key, 'fp') : fpMat(c)],
      (GLOVES[glove][2] && gloveOf(GLOVES[glove][2], 'f' + s, () => P.fist[s])) || [P.fist[s], skinM(skin)],
    ]
  ) {
    const o = new THREE.Mesh(q, m);
    o.frustumCulled = false;
    g.add(o);
    g.userData.f = o;
  }
  const F = g.userData.f, q0 = F.geometry, bare = !(GLOVES[glove][2]);
  g.userData.wide = (on) => {
    if (bare) F.geometry = on ? wide1(s) : q0;
    return grab(F, s, on && bare);
  };
  g.userData.wide(false);
  return g;
}

// ── маска: зелёный лаковый винил, острый нос, ремни с пряжками ──
const AW = 1.86, Y0 = -0.1, Y1 = 0.203, form = memo(() => headForm(BALD));
function maskAt(a, y) {
  const F = form(),
    [bx, bz] = F(a, Math.max(y, 0.028)),
    l = Math.hypot(bx, bz) || 1,
    e = 0.0105 + 0.002 * smooth(1.2, 1.8, Math.abs(a)) +
      (y > 0.03
        ? 0.0009 * smooth(0.85, 1.15, Math.abs(a)) *
          Math.sin(y * 95 + Math.abs(a) * 7 + Math.sign(a) * 1.8 + 2.6 * Math.sin(y * 41 + a)) *
          (0.5 + 0.5 * Math.sin(y * 33 + a * 2))
        : 0);
  let x = bx + (bx / l) * e, z = bz + (bz / l) * e;
  const c = clamp(Math.cos(a) * 3, 0, 1),
    g = (cx, cy, sx, sy) => Math.exp(-(((Math.abs(x) - cx) / sx) ** 2) - ((y - cy) / sy) ** 2);
  // нос: острая палатка от переносицы, внизу козырёк над прорезью
  const t = clamp((0.151 - y) / 0.074, 0, 1), hw = 0.0035 + 0.0168 * t, cut = smooth(0.0725, 0.0772, y);
  if (t > 0) {
    z += c * cut *
      (0.0285 * Math.pow(t, 0.92) * Math.pow(clamp(1 - Math.pow(Math.abs(x) / hw, 1.7), 0, 1), 0.85) +
        0.007 * t * Math.exp(-((x / (hw * 1.45)) ** 4)));
  }
  z += c *
    (0.0036 * g(0, 0.146, 0.05, 0.007) - 0.003 * g(0.0325, 0.117, 0.017, 0.011) +
      0.0035 * g(0.026, 0.082, 0.009, 0.009) +
      0.0045 * smooth(0.03, 0.027, Math.abs(x)) * smooth(0.035, 0.038, y) * smooth(0.0735, 0.0705, y) -
      0.004 * g(0, 0.0745, 0.02, 0.0028) + 0.0025 * g(0.05, 0.075, 0.014, 0.02));
  // край челюсти, под ним глубокий залом, ниже нагрудник стоит щитком и чуть отходит от шеи
  if (y < 0.03) {
    const k = smooth(0.006, -0.017, y),
      q = smooth(-0.014, -0.05, y),
      X = Math.sin(a) * (0.06 + 0.012 * q),
      Z = -0.004 + Math.cos(a) * (0.066 + 0.02 * q + 0.004 * smooth(-0.05, -0.1, y)) +
        0.0022 * q * Math.sin(a * 7 + y * 40) * smooth(0.2, 0.7, Math.abs(a));
    x = lerp(x, X, k);
    z = lerp(z, Z, k);
  }
  return [x, z];
}
const maskGeo = memo(() => {
  const N = LITE ? 84 : 150, M = LITE ? 62 : 112, P = [], U = [], I = [];
  for (let i = 0; i <= M; i++) {
    for (let k = 0; k <= N; k++) {
      const q = (k / N) * 2 - 1, a = AW * (0.6 * q + 0.4 * q * q * q), y = lerp(Y0, Y1, i / M), [x, z] = maskAt(a, y);
      P.push(x, y, z);
      U.push((a / AW + 1) / 2, i / M);
      if (i && k) {
        const m = i * (N + 1) + k;
        I.push(m - N - 2, m - N - 1, m, m - N - 2, m, m - 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setIndex(I);
  g.computeVertexNormals();
  return g;
});
// винил снят с фото самой маски; рельеф складок и строчек считаем из неё же
const vinylM = memo(() => {
  const S = LITE ? 512 : 1024, [c, g] = canvas(S, S, true);
  g.fillStyle = '#49562a';
  g.fillRect(0, 0, S, S);
  g.clearRect(0, 0, 1, 1);
  const map = tex(c, { repeat: false }),
    m = new THREE.MeshPhysicalMaterial({
      map,
      alphaTest: 0.5,
      side: THREE.DoubleSide,
      color: '#fffbe0',
      roughness: 0.3,
      clearcoat: 1,
      clearcoatRoughness: 0.05,
      envMapIntensity: 1.5,
    }),
    im = new Image();
  im.onload = () => {
    g.clearRect(0, 0, S, S);
    g.drawImage(im, 0, 0, S, S);
    // прорези для глаз крупные, со светлой кромкой винила
    for (const [x, y, w, h, a] of [[0.391, 0.279, 0.068, 0.056, -0.06], [0.612, 0.285, 0.07, 0.056, 0.14]]) {
      g.beginPath();
      g.ellipse(x * S, y * S, w * S, h * S, a, 0, 7);
      g.lineWidth = S * 0.011;
      g.strokeStyle = '#a9a37c';
      g.stroke();
      g.globalCompositeOperation = 'destination-out';
      g.fill();
      g.globalCompositeOperation = 'source-over';
    }
    map.needsUpdate = true;
    const d = g.getImageData(0, 0, S, S).data,
      L = new Float32Array(S * S),
      B = new Float32Array(S * S),
      T2 = new Float32Array(S * S),
      n = tileNoise(S, 9, 4, 777),
      q = Math.round(S / 60);
    for (let i = 0; i < S * S; i++) {
      L[i] = d[i * 4 + 3] < 20 ? 0.3 : (d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11) / 255;
    }
    const run = (A, O, st, ln) => {
      for (let k = 0; k < S; k++) {
        let w = 0;
        const at = (i) => k * ln + clamp(i, 0, S - 1) * st;
        for (let i = -q; i <= q; i++) w += A[at(i)];
        for (let i = 0; i < S; i++) {
          O[at(i)] = w / (2 * q + 1);
          w += A[at(i + q + 1)] - A[at(i - q)];
        }
      }
    };
    run(L, T2, 1, S);
    run(T2, B, S, 1);
    const H = new Float32Array(S * S);
    for (let i = 0; i < S * S; i++) H[i] = clamp((L[i] - B[i]) * 2, -0.3, 0.3) + (n[i] - 0.5) * 0.05;
    const nt = normalTex(H, S, S / 1024 * 1.35), N = new Uint8Array(nt.image.data.length);
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S * 4; x += 4) {
        const a = y * S * 4 + x, b = (S - 1 - y) * S * 4 + x;
        N[b] = nt.image.data[a];
        N[b + 1] = 255 - nt.image.data[a + 1];
        N[b + 2] = nt.image.data[a + 2];
        N[b + 3] = 255;
      }
    }
    nt.flipY = false;
    nt.image.data = N;
    nt.needsUpdate = true;
    m.normalMap = m.clearcoatNormalMap = nt;
    m.normalScale.set(1, 1);
    m.clearcoatNormalScale.set(0.5, 0.5);
    m.needsUpdate = true;
  };
  im.src = asset('mask.webp');
  return m;
});
const strapGeo = memo(() => {
  const F = form(), L = [], W = [0.29, 0.31, 0.15].map((v) => v * 0.42), K = 6; // лента с толщиной: кант темнее, поперёк плетение
  const ribbon = (P, w, side, out) => {
    const A = [], C = [], I = [], n = K + 1;
    P.forEach((p, i) => {
      const s = side(i / (P.length - 1), p).normalize(), o = out(i / (P.length - 1), p, s);
      for (let k = 0; k <= K; k++) {
        const q = (k / K) * 2 - 1, h = 0.0014 * (1 - q ** 4);
        A.push(p.x + s.x * w / 2 * q + o.x * h, p.y + s.y * w / 2 * q + o.y * h, p.z + s.z * w / 2 * q + o.z * h);
        const f = (Math.abs(q) > 0.9 ? 0.6 : 1) * (0.88 + 0.12 * ((i + k) % 2));
        C.push(W[0] * f, W[1] * f, W[2] * f);
        if (i && k) {
          const m = i * n + k;
          I.push(m - n - 1, m - n, m, m - n - 1, m, m - 1);
        }
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(A, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(A.length / 3 * 2), 2));
    g.setIndex(I);
    g.computeVertexNormals();
    return g;
  };
  const rim = (a, y, e) => {
      const [x, z] = F(a, y), l = Math.hypot(x, z);
      return V3(x + (x / l) * e, y, z + (z / l) * e);
    },
    up = () => V3(0, 1, 0),
    rad = (t, p) => V3(p.x, 0, p.z).normalize(),
    IR = '#1b1c17';
  // пряжка: рамка и перекладина, лежит по нормали
  const buckle = (at, u, v, w, h) => {
    const n = u.clone().cross(v).normalize(),
      M = new THREE.Matrix4().makeBasis(u, v, n).setPosition(at),
      b = [
        box(w, 0.0036, 0.0042, 0, h / 2, 0.001, IR),
        box(w, 0.0036, 0.0042, 0, -h / 2, 0.001, IR),
        box(0.0036, h, 0.0042, -w / 2, 0, 0.001, IR),
        box(0.0036, h, 0.0042, w / 2, 0, 0.001, IR),
        box(0.0032, h, 0.004, w * 0.12, 0, 0.003, IR),
      ];
    for (const q of b) L.push(q.applyMatrix4(M));
  };
  for (const [y0, y1, a0] of [[0.14, 0.152, 1.5], [0.06, 0.05, 1.42]]) {
    for (const s of [-1, 1]) {
      const P = [];
      for (let i = 0; i <= 44; i++) {
        const t = i / 44, a = lerp(a0 - 0.12, Math.PI, t);
        P.push(rim(s * a, lerp(y0, y1, t), 0.0065 + 0.013 * Math.exp(-(((a - 1.78) / 0.2) ** 2))));
      }
      L.push(ribbon(P, 0.0205, up, rad));
      const q = rim(s * (a0 + 0.02), y0, 0.0125), n = V3(q.x, 0, q.z).normalize();
      buckle(q, V3(0, 1, 0).cross(n).normalize(), V3(0, 1, 0), 0.021, 0.0265);
    }
  }
  {
    const P = [];
    for (let i = 0; i <= 50; i++) {
      const t = i / 50,
        y = t < 0.5 ? lerp(0.181, 0.2319, Math.sin(t * Math.PI)) : lerp(0.153, 0.2319, Math.sin(t * Math.PI)),
        [, z] = F(t < 0.5 ? 0 : Math.PI, y);
      P.push(V3(0, y + 0.0035, z + (t < 0.5 ? 0.0095 : -0.0045) * Math.min(1, Math.abs(t - 0.5) * 5)));
    }
    L.push(ribbon(P, 0.0195, () => V3(1, 0, 0), (t, p) => V3(0, p.y - 0.12, p.z).normalize()));
    const i = 9, q = P[i].clone(), v = P[i + 2].clone().sub(P[i - 2]).normalize(), n = V3(1, 0, 0).cross(v).normalize();
    q.addScaledVector(n, 0.002);
    buckle(q, V3(1, 0, 0), v, 0.0255, 0.02);
  }
  // хвосты нижних лямок свисают с пряжек на плечи
  for (const s of [-1, 1]) {
    const P = [],
      a = V3(s * 0.079, 0.058, 0.026),
      b = V3(s * 0.118, 0.048, 0.05),
      c = V3(s * 0.112, -0.004, 0.058),
      e = V3(s * (s < 0 ? 0.102 : 0.12), -0.07, 0.068);
    for (let i = 0; i <= 34; i++) {
      const t = i / 34, k = 1 - t;
      P.push(
        V3(0, 0, 0).addScaledVector(a, k ** 3).addScaledVector(b, 3 * t * k * k).addScaledVector(c, 3 * t * t * k)
          .addScaledVector(e, t ** 3),
      );
    }
    L.push(
      ribbon(
        P,
        0.0185,
        (t) => V3(s * 0.75 * (0.3 + t), 0.55 * (1 - t), -0.62),
        () => V3(s * 0.4, 0.2, 0.9).normalize(),
      ),
    );
  }
  return merge(L.map((q) => {
    const g = q.index ? q.toNonIndexed() : q;
    if (!g.attributes.uv) {
      g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    }
    for (const k of Object.keys(g.attributes)) {
      if (!['position', 'normal', 'color', 'uv'].includes(k)) g.deleteAttribute(k);
    }
    return g;
  }));
});
const neckSkin = memo(() =>
    paint(
      loft([[0.36, 0.085, 0.07, 0, -0.016], [0.45, 0.06, 0.06, 0, -0.012], [0.5, 0.0535, 0.0565, 0, -0.008], [
        0.6,
        0.047,
        0.05,
        0,
        -0.004,
      ]], 28),
      '#c99c89',
    )
  ),
  neckM = memo((t) => new THREE.MeshStandardMaterial({ vertexColors: true, color: tone(t), roughness: 0.8 })),
  neckGeo = memo(() =>
    merge([
      paint(
        loft(
          [[0.38, 0.105, 0.09, 0, -0.012], [0.44, 0.088, 0.084, 0, -0.01], [0.466, 0.071, 0.072, 0, -0.008], [
            0.47,
            0.066,
            0.067,
            0,
            -0.008,
          ], [0.45, 0.06, 0.06, 0, -0.008]],
          32,
          0.015,
        ),
        '#17171a',
      ),
    ])
  );
const headOf = memo((f, hat, locks) => headGeometry(f, 0.075, { hat, locks, neck: false })),
  balaGeo = memo((c) => merge(headParts({ hat: 'balaclava', hc: c }, 0.07))),
  balaM = memo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }));
const strapM = memo(() =>
  new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide })
);
const cordGeo = memo(() => { // шнурки капюшона лежат на груди
  const L = [],
    zAt = (x, y) => {
      let z = 0.24;
      for (let i = 0; i < 40; i++) {
        const d = hoodie(x, y, z);
        z -= d * 0.8;
        if (d < 0.0006) break;
      }
      return z;
    };
  for (const s of [-1, 1]) {
    const P = [];
    for (let i = 0; i <= 9; i++) {
      const t = i / 9, y = lerp(1.468, s < 0 ? 1.27 : 1.225, t), x = s * (0.034 + 0.014 * Math.sin(t * 2.6));
      P.push(V3(x, y - 0.98, zAt(x, y) + 0.0035));
    }
    L.push(paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P), 26, 0.0029, 6), '#7a6e4c'));
    const e = P.at(-1);
    L.push(
      paint(new THREE.CylinderGeometry(0.0038, 0.0034, 0.017, 8).translate(e.x, e.y - 0.007, e.z), '#8f8d86'),
      paint(new THREE.SphereGeometry(0.0048, 8, 6).translate(e.x, e.y + 0.004, e.z), '#5f553a'),
    );
  }
  return merge(L);
});

// Своя голова персонажа: что нарисовать на листе лица (personMaterial). null: голова целиком под маской или тканью
function ownHead(look) {
  const hatK = HATS[look[13]][2],
    base = hatK && HATBASE(hatK),
    HD = hatK ? ['', { hat: base }] : HEADS[look[0]],
    hc = HOODS[look[1]][1],
    hatC = HATC[look[10]][1],
    tn = look[4],
    fid = FACE[look[3]];
  if (base === 'bala' || HD[1]?.hat === 'balaclava') return null;
  const o = {
    face: HD[1]
      ? faceFor(fid, { skin: SKIN[tn][1], hair: HAIR[look[5]][1], beard: look[6], cut: look[7] })
      : faceFor(BALD, { skin: SKIN[tn][1] }),
    k: 'wool',
    coat: '#333333',
    leg: '#222222',
    shoe: '#111111',
    hat: 'bald',
    hc: '#222222',
    w: 1,
    h: 1,
    nog: 1,
    ...HD[1],
    ...(HD[1]?.hat === 'hood' ? { hc: hc || '#5b5038' } : HD[1] && hatC && !hatK ? { hc: hatC } : {}),
  };
  if (o.hat === 'none' || o.hat === 'bald') o.hc = '#222222';
  if (o.hat === 'hood') {
    o.hat = 'bald';
    o.hc = '#222222';
  }
  return o;
}
// Всё тяжёлое для этого вида заранее и кусочками, потом makeHero собирает готовое.
// Сначала всё разом заказываем фоновым потокам (core/remote.js): это orderHero, её можно позвать и заранее.
// Потом ждём ответов: считается на других ядрах.
export function orderHero(src) {
  const look = cleanLook(src),
    hk = look[12] ? TEES[look[12]][2] : HOODS[look[1]][2],
    pk = PANTS[look[2]][2],
    shoe = SHOES[look[11]]?.[3],
    face = ownHead(look);
  parts.want();
  if (!hk) hoodieTex.want(!!HOODS[look[1]][1], LITE);
  if (!pk) pantsTex.want(!!PANTS[look[2]][1], LITE);
  if (shoe) shoeOf.want(shoe);
  if (hk) coatGeo.want(hk);
  if (pk) legGeo.want(pk);
  if (face) personMaterial.want(face, false, false, true);
  if (!HATS[look[13]][2] && HEADS[look[0]][1]?.hat === 'hood') upGeo.want();
}
export function* warmHero(src) {
  const look = cleanLook(src),
    hatK = HATS[look[13]][2],
    HD = hatK ? 1 : HEADS[look[0]][1],
    hk = look[12] ? TEES[look[12]][2] : HOODS[look[1]][2],
    pk = PANTS[look[2]][2],
    shoe = SHOES[look[11]]?.[3],
    bd = look[9] - 3,
    face = ownHead(look);
  orderHero(src);
  const G = yield* parts.steps();
  if (!hk) {
    yield* hoodieTex.steps(!!HOODS[look[1]][1], LITE);
    topMat(HOODS[look[1]][1]);
  }
  yield;
  if (!pk) {
    yield* pantsTex.steps(!!PANTS[look[2]][1], LITE);
    legMat(PANTS[look[2]][1]);
  }
  yield;
  if (face) yield* personMaterial.steps(face, false, false, true);
  yield;
  if (shoe) yield* shoeOf.steps(shoe);
  shoeGeo(look[11]);
  yield;
  const top = hk ? yield* coatGeo.steps(hk) : G.top;
  yield;
  fit(top, bd);
  yield;
  const leg = pk ? yield* legGeo.steps(pk) : G.leg;
  yield;
  fit(leg, bd);
  if (shortTee(hk)) {
    const a = yield* armGeo.steps();
    yield;
    fit(a, bd);
  }
  yield;
  if (!HD) maskGeo();
  else if (HD.hat === 'hood') yield* upGeo.steps();
  yield;
}
const USE = new Map(); // сколько персонажей носят это лицо: ненужные картинки выкидываем
export function makeHero(T, src = null) {
  const look = cleanLook(src),
    hatK = HATS[look[13]][2],
    base = hatK && HATBASE(hatK),
    HD = hatK ? ['', { hat: base }] : HEADS[look[0]],
    glK = GLOVES[look[16]][2],
    hc = HOODS[look[1]][1],
    pc = PANTS[look[2]][1],
    G = parts(),
    tn = look[4],
    hatC = HATC[look[10]][1],
    sy = 1 + (look[8] - 3) * 0.02,
    bd0 = look[9] - 3,
    J = joints(bd0),
    hk = look[12] ? TEES[look[12]][2] : HOODS[look[1]][2],
    pk = PANTS[look[2]][2];
  let own = null;
  for (const k of [hk, pk]) if (k) wearOn(k);
  const H = new THREE.Group(),
    bone = (p, x, y, z) => {
      const b = new THREE.Bone();
      b.position.set(x, y, z);
      p.add(b);
      return b;
    },
    mesh = (g, m, p) => {
      const q = new THREE.Mesh(p === body ? fit(g, bd0, 0.98) : g, m);
      p.add(q);
      return q;
    };
  const root = bone(H, 0, 0, 0), body = bone(H, 0, 0.98, 0), head = bone(body, 0, 0.494, 0.006), limb = {};
  for (const s of [-1, 1]) {
    const sh = bone(body, s * J.sh, SH[1] - 0.98, SH[2]),
      el = bone(sh, s * 0.02, -0.3, 0),
      hip = bone(H, s * J.hip, HIP[1], 0),
      kn = bone(hip, s * 0.014, -0.45, 0);
    const gp = glK && gloveOf(glK, 'h' + s, () => G.hand[s]),
      gf = glK && gloveOf(glK, 'f' + -s, () => G.fist[-s]),
      palm = mesh(gp ? gp[0] : G.hand[s], gp ? gp[1] : skinM(tn), el),
      fs = mesh(gf ? gf[0] : G.fist[-s], gf ? gf[1] : skinM(tn), el);
    restFist(fs, s);
    fs.visible = false;
    const shoe = mesh(
      shoeGeo(look[11]),
      SHOES[look[11]][3] ? ownShoe(SHOES[look[11]][3]) : shoeM(SHOES[look[11]][2]),
      kn,
    );
    limb[s] = { sh, el, hip, kn, shoe, palm, fs, g0: fs.geometry, own: !!gf, s };
    sh.rotation.z = s * TH;
    hip.rotation.z = s * TL;
  }
  H.updateMatrixWorld(true);
  const [L, R] = [limb[-1], limb[1]],
    sk = new THREE.Skeleton([root, body, L.sh, R.sh, L.el, R.el, L.hip, R.hip, L.kn, R.kn]);
  for (
    const [g, m] of [
      hk ? [coatGeo(hk), gear(hk, 'top')] : [G.top, topMat(hc)],
      pk ? [legGeo(pk), gear(pk, 'leg')] : [G.leg, legMat(pc)],
    ]
  ) {
    const q = new THREE.SkinnedMesh(fit(g, bd0), m);
    H.add(q);
    q.bind(sk, new THREE.Matrix4());
    q.boundingSphere = new THREE.Sphere(V3(0, 0.9, 0), 1.3);
  }
  if (shortTee(hk)) {
    const q = new THREE.SkinnedMesh(fit(armGeo(), bd0), skinM(tn));
    H.add(q);
    q.bind(sk, new THREE.Matrix4());
    q.boundingSphere = new THREE.Sphere(V3(0, 0.9, 0), 1.3);
  }
  for (const s of [-1, 1]) {
    limb[s].sh.rotation.z = 0;
    limb[s].hip.rotation.z = 0;
  }
  if (!hk) mesh(cordGeo(), strapM(), body);
  const bd = hk && badge(hk);
  if (bd) limb[1].sh.add(bd);
  mesh(neckGeo(), strapM(), body);
  mesh(neckSkin(), neckM(tn), body);
  // голова: своя под маской, остальные на выбор
  const hd = {
      ...HD[1],
      ...(HD[1]?.hat === 'hood' ? { hc: hc || '#5b5038' } : HD[1] && hatC && !hatK ? { hc: hatC } : {}),
    },
    fid = FACE[look[3]],
    long = !!HD[1] && HD[1].hat !== 'hood' && (look[7] === 2 || (!look[7] && (fid === 3 || fid === 7)));
  putOn({ head, body, el: limb[-1].el, mesh }, {
    hat: hatK,
    neck: NECKS[look[14]][2],
    face: FACES2[look[15]][2],
    hand: glK,
    bag: SACKS[look[17]][2],
  }, {
    coat: hk ? (hk[0] === 's' ? 0.02 : -0.004) : 0.004,
    bare: shortTee(hk),
    masked: !HD[1] || HD[1].hat === 'balaclava' || base === 'bala',
  });
  if (base === 'bala') { /* голова целиком под тканью */ }
  else if (HD[1]?.hat === 'balaclava') mesh(balaGeo(hatC || '#17181a'), balaM(), head);
  else {
    const o = ownHead(look);
    if (hd.hat === 'hood') mesh(upGeo(), hk ? gear(hk, 'up') : upMat(hc), head);
    own = personMaterial(o, false, false, true);
    const hm = mesh(headOf(o.face, o.hat, long ? 2 : 0), own, head);
    if (HD[1] && hd.hat !== 'hood') hm.position.y = -0.03;
  }
  if (!HD[1]) {
    mesh(maskGeo(), vinylM(), head).position.y = 0.075;
    mesh(strapGeo(), strapM(), head).position.y = 0.075;
  }
  {
    const k = sy ** -0.65;
    H.scale.setScalar(sy);
    head.scale.set(k * (1 + bd0 * (bd0 > 0 ? 0.013 : 0.008)), k, k);
  }
  H.traverse((o) => {
    o.frustumCulled = false;
  });
  if (own) USE.set(own, (USE.get(own) || 0) + 1);
  let ph = 0, amt = 0, run = 0, tuck = 0;
  return {
    obj: H,
    rig: {
      g: H,
      body,
      head,
      arms: [limb[-1].sh, limb[1].sh],
      el: [limb[-1].el, limb[1].el],
      l: [limb[-1].hip, limb[1].hip],
      kn: [limb[-1].kn, limb[1].kn],
    },
    arm: 0,
    side: 1,
    hold: 0,
    hand: grab(limb[-1].fs, 1),
    hold3: { body, arms: [limb[-1].sh, limb[1].sh], el: [limb[-1].el, limb[1].el], fist: (i) => limb[i ? 1 : -1].fs },
    free() {
      H.removeFromParent();
      sk.dispose();
      for (const k of [hk, pk]) if (k) wearOff(k);
      if (own) {
        const n = USE.get(own) - 1;
        if (n > 0) USE.set(own, n);
        else {
          USE.delete(own);
          dropMaterial(own);
        }
        own = null;
      }
    },
    // верхом: корпус и руки поворачиваются туда, куда стреляем; front: куда сейчас смотрит грудь
    shoot(dt, front, lim) {
      const g = this.gun && this.gunO ? this.gun : 0;
      this.aimK = clamp((this.aimK || 0) + (g && this.aim ? dt * 7 : -dt * 3.2), 0, 1);
      this.kickK = Math.max(0, (this.kickK || 0) - dt * 9);
      this.seat = true;
      const e = this.aimK, on = g && e > 0.05, bare = this.fp && g ? this.bare || 0 : 0;
      for (const s of [-1, 1]) {
        const l = limb[s];
        l.sh.scale.setScalar(bare === 2 || (bare === 1 && s === -1) ? 1e-3 : 1);
        if (on || this.shot) {
          const wd = s === 1;
          if (!l.own) l.fs.geometry = on && wd ? wide1(-s) : l.g0;
          if (s === -1) grab(l.fs, 1, false);
          else restFist(l.fs, s);
          l.fs.visible = !!on;
          l.palm.visible = !on;
        }
      }
      this.shot = !!on;
      if (!on || this.fp) return;
      let a = (this.aimA || 0) - front;
      a = clamp(Math.atan2(Math.sin(a), Math.cos(a)), -lim, lim);
      const pit = this.pit || 0, was = head.rotation.y;
      body.rotation.y = lerp(body.rotation.y, a, e);
      body.rotation.z *= 1 - e;
      head.rotation.y = lerp(was, 0, e);
      head.rotation.x = lerp(head.rotation.x, -pit * 0.6, e);
      const A = [-1, 1].map((s) => [limb[s].sh.quaternion.clone(), limb[s].el.quaternion.clone()]);
      holdGun(this.hold3, this.gunO, g, 1, pit + body.rotation.x, 0, this.kickK, this.loadK || 0);
      [-1, 1].forEach((s, i) => {
        limb[s].sh.quaternion.slerp(A[i][0], 1 - e);
        limb[s].el.quaternion.slerp(A[i][1], 1 - e);
      });
    },
    update(dt, speed, t, low = 0, air = false, ride = null) {
      if (this.seat && !ride) {
        this.seat = this.shot = false;
        for (const s of [-1, 1]) limb[s].sh.scale.setScalar(1);
      }
      if (ride?.pose) { // на скейте: боком, колени мягкие, руки ловят равновесие
        const up = ride.up > 0.12, P = ride.push > 0 && ride.push < 0.62 ? Math.sin((ride.push / 0.62) * Math.PI) : 0;
        const deep = Math.max(ride.load || 0, ride.squat || 0);
        tuck += ((up ? 0.85 : ride.grind ? 0.6 : 0.42 + Math.abs(ride.pitch) * 0.35 + deep * 0.5) - tuck) *
          Math.min(1, dt * (deep > 0.3 ? 16 : 10));
        const w = tuck;
        H.rotation.set(0, 0, 0);
        H.rotateY(ride.a);
        H.rotateX(-ride.pitch);
        H.rotateY(-Math.PI / 2);
        H.position.y += 0.085 - (0.93 - Math.cos(w) * 0.85 * 0.964 - 0.08) * sy;
        for (const s of [-1, 1]) {
          const l = limb[s], k = s < 0 ? P : 0;
          l.hip.rotation.x = -w * (1 - k * 0.7);
          l.hip.rotation.z = s * 0.27 * (1 - k * 0.6) - k * Math.cos(ride.push * 5) * 0.5;
          l.kn.rotation.x = w * 2 * (1 - k * 0.85);
          ankle(l, k ? 0 : -w); // подошва лежит на доске
          l.sh.rotation.x = ride.low && s < 0 ? -0.5 : -0.15;
          l.sh.rotation.z = s * (up ? 1.25 : 0.62 + Math.sin(t * 2.1 + s) * 0.06) * (ride.low && s < 0 ? 0.2 : 1);
          l.el.rotation.x = -0.45;
        }
        body.position.y = 0.98;
        body.rotation.set(
          0.22 + w * 0.25 + (ride.bal || 0) * 0.55,
          (ride.ps || 0) * -0.35,
          -clamp(ride.st, -1, 1) * 0.06,
        );
        head.rotation.set(-0.12, 1.15, 0);
        this.shoot(dt, ride.a - Math.PI / 2, 2);
        this.board = true;
        return;
      }
      if (this.board) {
        this.board = false;
        tuck = 0;
        for (const s of [-1, 1]) ankle(limb[s], 0);
        H.rotation.x = H.rotation.z = 0;
      }
      if (ride) H.position.y -= 0.93 * (sy - 1);
      if (ride?.car) {
        const pas = ride.pas, K = ride.K, s1 = Math.sin(ride.a), c1 = Math.cos(ride.a);
        H.position.y += K.seat;
        H.position.x += s1 * K.back + c1 * K.side;
        H.position.z += c1 * K.back - s1 * K.side;
        H.rotation.z = 0;
        for (const s of [-1, 1]) {
          const l = limb[s], w = ride.st * 0.35 * s;
          l.hip.rotation.x = -1.86;
          l.hip.rotation.z = s * 0.1;
          l.kn.rotation.x = 0.8;
          l.sh.rotation.x = -0.86 + w;
          l.sh.rotation.z = -s * 0.1;
          l.el.rotation.x = -0.62 - w * 0.6;
          if (pas) {
            l.sh.rotation.x = -0.42;
            l.sh.rotation.z = s * 0.1;
            l.el.rotation.x = -0.85;
          } else if (this.fp) {
            l.sh.rotation.x = -1.4 + w * 0.8;
            l.sh.rotation.z = -s * 0.02;
            l.el.rotation.x = -0.34 - w * 0.3;
          }
        }
        body.position.y = 0.98;
        body.rotation.set(-0.16, 0, 0);
        head.rotation.set(0.12, pas ? Math.sin(t * 0.45 + pas) * 0.45 : -ride.st * 0.3, 0);
        this.shoot(dt, ride.a, 1.75);
        return;
      }
      if (ride) {
        const b = ride.kind === 'bike', cr = b ? ride.cr.rotation.x : 0;
        H.position.y += ride.K.seat;
        H.position.x += Math.sin(ride.a) * ride.K.back;
        H.position.z += Math.cos(ride.a) * ride.K.back;
        H.rotation.z = ride.g.rotation.z;
        for (const s of [-1, 1]) {
          const l = limb[s], q = cr + (s > 0 ? 0 : Math.PI);
          l.hip.rotation.x = b ? -0.98 + Math.cos(q) * -0.3 : -1.38;
          l.kn.rotation.x = b ? 1.12 + Math.cos(q + 0.5) * 0.42 : 1.42;
          l.hip.rotation.z = s * (b ? 0 : 0.12);
          l.sh.rotation.x = b ? -0.92 : -0.98;
          l.sh.rotation.z = s * 0.12;
          l.el.rotation.x = b ? -0.32 : -0.4;
        }
        body.position.y = 0.98;
        body.rotation.set(b ? 0.4 : 0.06, 0, 0);
        head.rotation.set(b ? -0.3 : 0, 0, 0);
        return;
      }
      if (this.bar) { // на турнике: хват сверху, тело чуть раскачивается
        const k = smooth(0, 1, this.bar.k), sh = 1.44 * sy, sway = Math.sin(t * 1.9) * 0.04 * (1 - k);
        H.position.y += this.bar.h - sh - lerp(0.6, 0.17, k) * sy;
        H.rotation.set(sway, H.rotation.y, 0);
        for (const s of [-1, 1]) {
          const l = limb[s];
          l.sh.rotation.set(lerp(-3.02, -2.5, k) - sway, 0, s * lerp(0.1, 0.42, k));
          l.el.rotation.set(lerp(-0.12, -2.15, k), 0, 0);
          l.hip.rotation.set(-0.1 - k * 0.22 + sway * 2, 0, s * 0.03);
          l.kn.rotation.x = 0.35 + k * 0.75 + (s > 0 ? 0.12 : 0);
          restFist(l.fs, s);
          l.fs.visible = true;
          l.palm.visible = false;
        }
        body.position.y = 0.98;
        body.rotation.set(-0.05 - k * 0.1, 0, 0);
        head.rotation.set(-0.25 - k * 0.15, 0, 0);
        this.hung = true;
        return;
      }
      if (this.hung) {
        this.hung = false;
        H.rotation.x = 0;
      }
      if (this.climb) { // лезет: руки на край, потом отжался и перенёс ноги
        const { k, low: lo } = this.climb;
        const up = lo ? smooth(0, 0.5, k) : smooth(0.36, 0.8, k), end = smooth(lo ? 0.6 : 0.8, 1, k);
        H.rotation.z = 0;
        for (const s of [-1, 1]) {
          const l = limb[s], kick = Math.max(0, Math.sin(k * (lo ? 5 : 11) + (s > 0 ? 0 : 1.6)));
          l.sh.rotation.set(
            lerp(lerp(lo ? -1.5 : -2.95, -0.35, up), 0, end),
            0,
            s * lerp(lerp(0.08, 0.28, up), 0.1, end),
          );
          l.el.rotation.set(lerp(-0.15 - Math.sin(up * Math.PI) * 1.7, -0.2, end), 0, 0);
          l.hip.rotation.set(
            lerp(-0.12 - up * (s > 0 ? 1.45 : 0.55) - kick * 0.35 * (1 - up), -0.35, end),
            0,
            s * 0.05,
          );
          l.kn.rotation.x = lerp(0.3 + up * (s > 0 ? 1.7 : 1.1) + kick * 0.6 * (1 - up), 0.5, end);
          restFist(l.fs, s);
          l.fs.visible = true;
          l.palm.visible = false;
        }
        body.position.y = 0.98;
        body.rotation.set(lerp(0.05 + Math.sin(up * Math.PI) * 0.5, 0.15, end), 0, 0);
        head.rotation.set(lerp(-0.4 * (1 - up), 0.05, end), 0, 0);
        this.aimK = 0;
        if (this.gunO) this.gunO.visible = false;
        this.hung = true;
        return;
      }
      H.rotation.z = 0;
      limb[1].hip.rotation.z = limb[-1].hip.rotation.z = 0;
      amt += ((speed > 0.2 ? 1 : 0) - amt) * Math.min(1, dt * 9);
      run += ((speed > 3.6 ? 1 : 0) - run) * Math.min(1, dt * 6);
      ph += dt * (speed > 3.6 ? 9.6 : 3.2 + speed * 1.55);
      tuck += ((air ? 1 : 0) - tuck) * Math.min(1, dt * 12);
      H.position.y -= low * 0.34;
      const A = lerp(0.46, 0.82, run) * amt;
      for (const s of [-1, 1]) {
        const p = ph + (s > 0 ? 0 : Math.PI), l = limb[s];
        l.hip.rotation.x = -Math.sin(p) * A - run * 0.12 * amt;
        l.kn.rotation.x = Math.max(0, Math.sin(p - 1.9) * 0.5 + 0.42) * lerp(0.75, 1.55, run) * amt;
        l.sh.rotation.x = Math.sin(p) * A * 0.72 + 0.03;
        l.sh.rotation.z = s * (0.1 + run * 0.08);
        l.el.rotation.x = -lerp(0.2, lerp(0.3, 1.35, run), amt);
        const c = Math.max(low, tuck * 0.35);
        l.hip.rotation.x -= 0.95 * c;
        l.kn.rotation.x += 1.75 * c;
        l.el.rotation.x -= 0.5 * c;
      }
      body.position.y = 0.98 + Math.abs(Math.cos(ph)) * 0.028 * amt - 0.014 * amt + Math.sin(t * 1.5) * 0.003;
      body.rotation.set(0.04 + low * 0.42 + run * 0.16 * amt, Math.sin(ph) * 0.07 * amt, 0);
      head.rotation.set(-run * 0.1 * amt + 0.03, -Math.sin(ph) * 0.05 * amt, 0);
      for (const s of [-1, 1]) {
        const g = this.gun,
          wd = g > 6 ? s === 1 : s === -1 && (this.hold === 1 || this.hold === 4 || this.hold === 19),
          l = limb[s],
          aim = this.aimK || 0;
        if (!l.own) {
          const q = wd ? wide1(-s) : l.g0;
          if (fine(l.fs.geometry) !== q) l.fs.geometry = q;
        }
        if (s === -1) grab(l.fs, 1, wd);
        else restFist(l.fs, s);
        if (s === -1 && !g && !this.hold) restFist(l.fs, s);
        const f = (g ? s === -1 || GUN[g]?.long || aim > 0.1 : (s === -1 && this.hold) || this.hold === 5)
          ? true
          : !!this.arm && (s === -this.side || !this.hold);
        limb[s].fs.visible = f;
        limb[s].palm.visible = !f;
      }
      this.aimK = clamp((this.aimK || 0) + (this.gun && this.aim ? dt * 7 : -dt * 3.2), 0, 1);
      this.kickK = Math.max(0, (this.kickK || 0) - dt * 9);
      const sw = Math.sin(ph) * amt;
      if (this.gun && this.gunO) {
        const k = this.pit || 0, e = this.aimK;
        body.rotation.y *= 1 - e;
        body.rotation.x = lerp(body.rotation.x, 0.06 + low * 0.42, e);
        head.rotation.x = lerp(head.rotation.x, -k * 0.6 + (GUN[this.gun]?.long ? 0.1 : 0) - low * 0.3, e);
        head.rotation.z = GUN[this.gun]?.long ? e * -0.12 : 0;
        holdGun(this.hold3, this.gunO, this.gun, e, k + body.rotation.x * e, sw, this.kickK, this.loadK || 0);
      } else head.rotation.z = 0;
      const big = this.hold === 5 || this.hold === CHOP,
        hit = !big ? 0 : this.auto ? (this.arm > 0 ? 1 - this.arm : 0) : this.swE || 0;
      if (this.hold && !this.haul) holdThing(this.hold3, this.hold, this.arm, sw, t, hit);
      if (this.haul) {
        const q = this.haul === 2;
        for (const s of [-1, 1]) {
          const l = limb[s];
          if (q && s === 1) continue;
          l.sh.rotation.set(q ? -1.25 : -0.75, 0, s * (q ? 0.12 : -0.1));
          l.el.rotation.x = q ? -1.35 : -0.95;
        }
      }
      if (this.pee && amt < 0.4) {
        for (const s of [-1, 1]) {
          const l = limb[s];
          l.sh.rotation.set(-0.12, 0, s * -0.02);
          l.el.rotation.set(-0.95, 0, s * -0.62);
          head.rotation.x = 0.3;
        }
      }
      // получил: корпус мотает, руки ловят равновесие, ноги подгибаются
      const j = this.jolt;
      if (j) {
        const m = Math.min(1, Math.hypot(j.f, j.s) * 1.5);
        body.rotation.x += j.f * 0.95;
        body.rotation.z -= j.s * 0.85;
        body.rotation.y += j.s * 0.4;
        head.rotation.x += j.f * 0.5 + j.vf * 0.05;
        head.rotation.z -= j.s * 0.45;
        for (const s of [-1, 1]) {
          const l = limb[s];
          if (!(this.gun && this.aim)) {
            l.sh.rotation.z += s * m * 0.75;
            l.sh.rotation.x -= m * (0.35 + 0.3 * Math.sin(t * 9 + s));
            l.el.rotation.x -= m * 0.45;
          }
          l.hip.rotation.z += s * m * 0.13;
          l.hip.rotation.x -= m * 0.26 + s * j.f * 0.3;
          l.kn.rotation.x += m * 0.5;
        }
        H.position.y -= m * 0.05;
      }
      // кувырок после прыжка с высоты: сгруппировался и перекатился через плечо
      if (this.roll > 0) {
        const k = 1 - this.roll, w = Math.sin(Math.min(1, k * 1.15) * Math.PI), a = smooth(0, 0.86, k) * Math.PI * 2;
        for (const s of [-1, 1]) {
          const l = limb[s];
          l.hip.rotation.x = lerp(l.hip.rotation.x, -2.1, w);
          l.kn.rotation.x = lerp(l.kn.rotation.x, 2.25, w);
          l.sh.rotation.x = lerp(l.sh.rotation.x, -1.5, w);
          l.el.rotation.x = lerp(l.el.rotation.x, -1.5, w);
        }
        body.rotation.x = lerp(body.rotation.x, 0.85, w);
        head.rotation.x = lerp(head.rotation.x, 0.6, w);
        const y0 = H.position.y, c = 0.98 - 0.02 * w, r = 0.34, cy = lerp(c, r, w), f = H.rotation.y;
        H.rotation.order = 'YXZ';
        H.rotation.set(a, f, 0);
        H.position.set(
          H.position.x - Math.sin(f) * Math.sin(a) * c,
          y0 + cy - Math.cos(a) * c,
          H.position.z - Math.cos(f) * Math.sin(a) * c,
        );
        this.rolled = true;
      } else if (this.rolled) {
        this.rolled = false;
        H.rotation.x = H.rotation.z = 0;
      }
      if (this.kick > 0) { // удар по мячу правой
        const k = Math.sin(this.kick * Math.PI), l = limb[-1];
        l.hip.rotation.x = lerp(l.hip.rotation.x, this.kick > 0.6 ? 0.7 : -1.3, k);
        l.kn.rotation.x = lerp(l.kn.rotation.x, this.kick > 0.6 ? 1.5 : 0.15, k);
        body.rotation.x -= 0.12 * k;
        this.kick = Math.max(0, this.kick - dt * 3);
      }
      if (this.lob > 0) { // бросок двумя руками
        const k = Math.sin(this.lob * Math.PI);
        for (const s of [-1, 1]) {
          limb[s].sh.rotation.x = lerp(limb[s].sh.rotation.x, -2.75, k);
          limb[s].el.rotation.x = lerp(limb[s].el.rotation.x, -0.35, k);
        }
        this.lob = Math.max(0, this.lob - dt * 1.9);
      }
      if (hit > 0) { // бита: сперва корпус назад, потом он ведёт руки
        const y = swingBat(this.hold === 5 ? 'out' : 'outChop', hit, v1, v2);
        body.rotation.y += y;
        body.rotation.x += 0.12 * Math.max(0, y);
        head.rotation.y -= y * 0.7;
        if (this.auto) this.arm = Math.max(0, this.arm - dt * 2.3);
      } else if (this.arm > 0 && this.hold) {
        body.rotation.y += 0.3 * this.arm;
        if (this.auto) this.arm = Math.max(0, this.arm - dt * 3);
      } else if (this.arm) {
        const l = limb[-this.side], o = limb[this.side], k = this.arm, q = Math.min(1, Math.abs(k) * 2);
        // бьёт плечом, вторая рука прикрывает лицо
        l.sh.rotation.x += (-1.6 - l.sh.rotation.x) * Math.max(0, k) - 0.5 * Math.min(0, k);
        l.sh.rotation.z *= 1 - Math.max(0, k);
        l.el.rotation.x = -1.5 * (1 - k) - 0.1;
        o.sh.rotation.x += (-0.85 - o.sh.rotation.x) * q;
        o.sh.rotation.z += (this.side * -0.12 - o.sh.rotation.z) * q;
        o.el.rotation.x += (-2.05 - o.el.rotation.x) * q;
        body.rotation.y += this.side * 0.5 * k;
        body.rotation.x += 0.13 * k;
        head.rotation.y -= this.side * 0.4 * k;
        if (this.auto) this.arm = Math.max(0, k - dt * 3);
      }
    },
  };
}
