// Вещи владельца с его фото: куртки, штаны, обувь. Ткань грузится, когда вещь надели, лишнее выкидывается
import * as THREE from 'three';
import { box, clamp, merge, paint, smooth } from '../core/utils.js';
import {
  bareArm,
  bareW,
  boot,
  cloth,
  isSock,
  jacketOf,
  jacketW,
  jeans,
  midBoot,
  pants,
  pantsW,
  sandal,
  sandalPart,
  skinOf,
  sneaker,
  teeOf,
  weigh,
} from './body.js';
import { HOODS, PANTS, TEES } from './appearance.js';
import { asset, bytes } from '../core/assets.js';

const memo = (f, m = new Map()) => (...a) => {
  const k = a.join();
  if (!m.has(k)) m.set(k, f(...a));
  return m.get(k);
};
const LITE = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
const LONG = [4, 8, 14, 15],
  COLLAR = [3, 6, 9, 18, 19],
  QUILT = [8, 10],
  GLOSS = {
    s1: 0.5,
    s3: 0.36,
    s6: 0.42,
    s9: 0.5,
    s12: 0.5,
    s13: 0.46,
    s19: 0.42,
    s20: 0.6,
    s7: 0.7,
    s10: 0.62,
    s8: 0.62,
  },
  NOBADGE = [5, 11, 14, 15, 16, 17, 19],
  CARGO = [6, 7, 8, 11, 12, 13, 14, 15, 16, 17, 19, 20],
  num = (k) => +k.slice(1);
const RECT = { s: [1.24, 1.6, 1.15], p: [0.62, 1.1, 1.1], t: [1.24, 1.6, 0.8] }, store = new Map(), KEEP = LITE ? 3 : 7;
const swatch = (hex) => {
  const c = new THREE.Color(hex).convertLinearToSRGB(),
    t = new THREE.DataTexture(new Uint8Array([c.r * 255, c.g * 255, c.b * 255, 128]), 1, 1);
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
};
const item = (k) => {
  let q = store.get(k);
  if (!q) {
    const L = { s: HOODS, p: PANTS, t: TEES }[k[0]], e = L.find((v) => v[2] === k);
    q = { k, n: 0, at: 0, mats: {}, map: swatch(e ? e[1] : '#555555') };
    store.set(k, q);
  }
  return q;
};
async function load(q) {
  if (q.busy || q.full) return;
  q.busy = true;
  try {
    const b = await bytes(asset(`clothes/${q.k}.webp`));
    const o = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
    if (LITE) Object.assign(o, { resizeWidth: { s: 400, p: 256, t: 576 }[q.k[0]], resizeQuality: 'high' });
    const im = await createImageBitmap(new Blob([b], { type: 'image/webp' }), o);
    if (store.get(q.k) !== q) {
      im.close();
      return;
    }
    const t = new THREE.Texture(im);
    t.colorSpace = THREE.SRGBColorSpace;
    t.flipY = false;
    t.premultiplyAlpha = false;
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    t.anisotropy = 8;
    t.needsUpdate = true;
    q.map.dispose();
    q.map = t;
    q.full = true;
    for (const m of Object.values(q.mats)) m.map = t;
  } catch (e) {
    q.err = String(e);
  } finally {
    q.busy = false;
  }
}
let clock = 0;
export const wearOn = (k) => {
  const q = item(k);
  q.n++;
  q.at = ++clock;
  load(q);
};
export const wearOff = (k) => {
  const q = store.get(k);
  if (!q) return;
  q.n = Math.max(0, q.n - 1);
  q.at = ++clock;
  const idle = [...store.values()].filter((v) => !v.n).sort((a, b) => a.at - b.at);
  while (idle.length > KEEP) {
    const v = idle.shift();
    store.delete(v.k);
    v.map.image?.close?.();
    v.map.dispose();
    for (const m of Object.values(v.mats)) m.dispose();
  }
};
export function gear(k, kind) {
  const q = item(k);
  load(q);
  return (q.mats[kind] ||= cloth(
    q.map,
    RECT[k[0]],
    '#fff',
    { fp: [0.42, 1.28, 0], up: [0, 1.24, 0] }[kind] || [0, 0, 0],
    GLOSS[k] || 0.92,
  ));
}
export const gearInfo = () => [...store.values()].map((q) => [q.k, q.n, !!q.full, q.err || '']);

const h = LITE ? 0.0175 : 0.0125,
  coat = memo((long, collar, quilt) => {
    const f = jacketOf(long, collar, quilt), F = (x, y, z) => Math.min(f(x, y, z), y < 0.95 ? pants(x, y, z) : 1);
    return weigh(
      skinOf(f, [-0.66, long ? 0.585 : 0.765, -0.24], [0.66, 1.6, 0.23], h, {
        ao: { r: [[0.02, 0.3], [0.05, 0.32]], f: F },
      }),
      jacketW(long),
    );
  });
const tee = memo((long) => {
  const f = teeOf(long);
  return weigh(
    skinOf(f, [-0.66, 0.765, -0.24], [0.66, 1.52, 0.23], h, {
      ao: {
        r: [[0.02, 0.3], [0.05, 0.32]],
        f: (x, y, z) => Math.min(f(x, y, z), y < 0.95 ? pants(x, y, z) : 1),
      },
    }),
    jacketW(false, true),
  );
});
const LSL = [3, 5, 7, 13, 17];
export const shortTee = (k) => !!k && k[0] === 't' && !LSL.includes(num(k));
const flesh = (x, y, z) => {
  const w = Math.sin(x * 190 + y * 130) * Math.sin(y * 170 - z * 210);
  return [0.62 + w * 0.03, 0.36 + w * 0.025, 0.28 + w * 0.02];
};
export const armGeo = memo(() =>
  weigh(skinOf(bareArm, [-0.56, 0.86, -0.075], [0.56, 1.4, 0.065], LITE ? 0.013 : 0.0095, { col: flesh }), bareW)
);
export const armFp = memo(() =>
  skinOf(
    (x, y, z) => Math.max(Math.hypot(x, z) - 0.0285 - 0.014 * clamp(-y / 0.4, 0, 1), y - 0.012, -0.47 - y),
    [-0.07, -0.49, -0.07],
    [0.07, 0.03, 0.07],
    0.009,
    { col: flesh },
  )
);
export const coatGeo = (k) => {
  const n = num(k);
  if (k[0] === 't') return tee(LSL.includes(n));
  return coat(LONG.includes(n), COLLAR.includes(n), QUILT.includes(n));
};
const legs = memo((cargo) => {
  const f = cargo ? pants : jeans;
  return weigh(
    skinOf(f, [-0.31, 0.015, -0.18], [0.31, 1.06, 0.18], h, { ao: { r: [[0.02, 0.3], [0.05, 0.3]], f } }),
    pantsW,
  );
});
export const legGeo = (k) => legs(CARGO.includes(num(k)));
// нашивка на левом рукаве: тёмный прямоугольник на двух пуговицах, жёлтый круг со стрелкой
const badgeG = memo(() => {
    const L = [
      box(0.056, 0.078, 0.004, 0, 0, 0, '#15171b'),
      paint(new THREE.TorusGeometry(0.018, 0.0021, 5, 22).translate(0, -0.004, 0.003), '#b9a54a'),
    ];
    for (let i = 0; i < 4; i++) {
      L.push(
        box(0.003, i % 2 ? 0.026 : 0.034, 0.0015, 0, -0.004, 0.003, i ? '#4d7a55' : '#b9a54a', 0, 0, (i * Math.PI) / 4),
      );
    }
    for (const s of [-1, 1]) {
      L.push(
        paint(
          new THREE.CylinderGeometry(0.0048, 0.0048, 0.003, 10).rotateX(Math.PI / 2).translate(s * 0.021, 0.031, 0.003),
          '#2c2e33',
        ),
      );
    }
    return merge(L);
  }),
  badgeM = memo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 }));
export function badge(k) {
  if (k[0] === 't' || NOBADGE.includes(num(k))) return null;
  const m = new THREE.Mesh(badgeG(), badgeM());
  m.position.set(0.0745, -0.17, 0);
  m.rotation.set(0, Math.PI / 2, 0);
  return m;
}

// ── обувь: форма и цвет по зонам, x вбок, z вперёд, подошва на −0.5 ──
const C = (s) => {
    const c = new THREE.Color(s);
    return [c.r, c.g, c.b];
  },
  col = memo((s) => C(s)),
  lace = (x, z, n) => z > 0.03 && z < 0.12 && Math.abs(x) < 0.022 && n[1] > 0.3 && Math.sin(z * 480) > 0;
const stripe = (y, z, f, w) => {
  const q = (((z + (y + 0.43) * 0.55) * f) % 1 + 1) % 1;
  return q < w;
};
const SHOE = {
  1: [
    midBoot(-0.33),
    (
      x,
      y,
      z,
      n,
    ) => (y < -0.466
      ? col(z < -0.02 && z > -0.075 && y > -0.488 && y < -0.472 ? '#8a8f92' : '#0c0c0d')
      : isSock(x, y, z)
      ? col('#1a1a1c')
      : lace(x, z, n)
      ? col('#050505')
      : col(
        ['#141416', '#1d1e20', '#121213', '#212225'][Math.floor((y + 0.47 + Math.sin(z * 24) * 0.006) / 0.014) & 3],
      )),
  ],
  2: [
    boot,
    (
      x,
      y,
      z,
      n,
    ) => (y < -0.466
      ? col('#0a0a0b')
      : Math.abs(x) < 0.0045 && z > 0.02 && n[2] > 0.1 && y > -0.43
      ? col('#7d7f84')
      : Math.abs(x) < 0.02 && z > 0.02 && y > -0.43
      ? col('#060607')
      : col('#121217')),
    0.25,
  ],
  3: [
    sneaker,
    (
      x,
      y,
      z,
      n,
    ) => (y < -0.4625
      ? col(z > 0.12 ? '#d8452f' : y < -0.49 ? '#3b34b4' : '#e6e3dc')
      : isSock(x, y, z)
      ? col('#dcdad4')
      : lace(x, z, n)
      ? col('#f0eee6')
      : z < -0.045 || (z > 0.09 && y < -0.445) || Math.abs(z - 0.02 - (y + 0.44)) < 0.007
      ? col('#3a33b0')
      : col('#dbd8cf')),
  ],
  4: [
    boot,
    (
      x,
      y,
      z,
      n,
    ) => (y < -0.466
      ? col('#111112')
      : Math.abs(x) < 0.0045 && z > 0.02 && y > -0.43
      ? col('#55565a')
      : Math.abs(x) > 0.012 && Math.abs(x) < 0.024 && z > 0.02 && Math.sin(y * 260) > 0.2
      ? col('#020202')
      : col('#0b0b0c')),
    0.3,
  ],
  5: [
    sneaker,
    (
      x,
      y,
      z,
      n,
    ) => (y < -0.4625
      ? col('#e4dfd2')
      : isSock(x, y, z)
      ? col('#c9d5d6')
      : lace(x, z, n)
      ? col('#8fd0dc')
      : y < -0.44 || z < -0.02
      ? col(Math.sin(z * 330) * Math.sin(y * 420) > 0 ? '#86bfca' : '#3f7884')
      : col('#5b929d')),
  ],
  6: [
    midBoot(-0.325),
    (
      x,
      y,
      z,
      n,
    ) => (y < -0.464
      ? col(Math.sin(z * 300) > 0.4 ? '#26240f' : '#4a4626')
      : isSock(x, y, z)
      ? col('#2a2a20')
      : lace(x, z, n)
      ? col('#1d1c10')
      : y > -0.375
      ? col('#4c4a2b')
      : (z > 0.12 && y < -0.445) || z < -0.06
      ? col('#3c391d')
      : col(Math.sin(z * 520) * Math.sin(y * 520) > 0 ? '#48462a' : '#33321c')),
    0.6,
  ],
  7: [sandal, (x, y, z) => {
    const p = sandalPart(x, y, z);
    return col(p === 0 ? '#101011' : p === 1 ? '#5a5a36' : p === 2 ? '#1b1c14' : '#b9b7b0');
  }],
  8: [
    sneaker,
    (
      x,
      y,
      z,
      n,
    ) => (y < -0.4625
      ? col(z < 0 && y > -0.48 ? '#3a3a38' : '#121213')
      : isSock(x, y, z)
      ? col('#1c1c1f')
      : lace(x, z, n)
      ? col('#050506')
      : col(z > 0.12 || z < -0.05 ? '#131315' : stripe(y, z, 40, 0.12) ? '#3a3b3e' : '#1d1e21')),
    0.5,
  ],
  9: [
    sneaker,
    (x, y, z, n) => (y < -0.4625
      ? (Math.abs(x) > 0.02 && y > -0.492 && y < -0.472 && z < 0.055 && z > -0.075
        ? col(
          Math.abs((((z + 0.075) / 0.026) % 1) - 0.5) < 0.3
            ? (Math.floor((z + 0.075) / 0.026) % 2 ? '#1f3f8f' : '#e8e2b8')
            : '#5a4128',
        )
        : col('#6a4c2e'))
      : isSock(x, y, z)
      ? col('#e8e6e0')
      : lace(x, z, n)
      ? col('#f0efe9')
      : z < -0.055
      ? col(y > -0.43 ? '#c22b34' : '#7f98a6')
      : Math.abs(x) > 0.02 && z > -0.02 && z < 0.055
      ? (() => {
        const q = ((z + (y + 0.44) * 0.7 + 0.02) / 0.0235) % 1;
        return col(q > 0.28 && q < 0.72 ? '#1f2f86' : q > 0.2 && q < 0.8 ? '#c02f3a' : '#e4e2da');
      })()
      : z > 0.11
      ? col('#cfc8b6')
      : col('#e4e2da')),
  ],
  10: [
    midBoot(-0.36),
    (
      x,
      y,
      z,
      n,
    ) => (y < -0.466
      ? col('#b9b6aa')
      : isSock(x, y, z)
      ? col('#24304a')
      : lace(x, z, n) && z < 0.075
      ? col('#8b7355')
      : col('#c4bda9')),
  ],
  11: [
    sneaker,
    (
      x,
      y,
      z,
      n,
    ) => (y < -0.4625
      ? col(y < -0.49 ? '#1a2747' : z > 0.075 && z < 0.12 ? '#2c50b8' : '#d9cfae')
      : isSock(x, y, z)
      ? col('#cfccc2')
      : lace(x, z, n)
      ? col('#c9c6bc')
      : Math.abs(x) > 0.02 && Math.abs(z - 0.005) < 0.017 && y > -0.452 && y < -0.42
      ? col(
        Math.abs(z - 0.005 + (y + 0.436) * 0.8) < 0.005 || Math.abs(Math.abs(z - 0.005) - 0.0125) < 0.0045
          ? '#33509a'
          : '#756347',
      )
      : z < -0.05
      ? col(y > -0.425 ? '#2b3f6e' : '#a08f6c')
      : z > 0.12
      ? col('#a89774')
      : col('#6b5a41')),
  ],
  12: [
    sneaker,
    (
      x,
      y,
      z,
      n,
    ) => (y < -0.4625
      ? col('#1c1613')
      : isSock(x, y, z)
      ? col('#1b1b1e')
      : lace(x, z, n) || (Math.abs(x) < 0.026 && z > 0.02 && z < 0.13)
      ? col('#2a1e1a')
      : y < -0.452 || z < -0.055 || z > 0.165 || Math.abs(z - 0.03 - (y + 0.44)) < 0.006
      ? col('#2e2420')
      : col('#25606c')),
    0.6,
  ],
};
export const shoeOf = memo((k) => {
  const [f, c] = SHOE[k] || SHOE[2];
  return skinOf(f, [-0.075, -0.52, -0.115], [0.075, -0.25, 0.225], LITE ? 0.008 : 0.005, {
    ao: { r: [[0.012, 0.32], [0.03, 0.22]], f },
    col: c,
  });
});
export const shoeRough = (k) => SHOE[k]?.[2] || 0.75;
