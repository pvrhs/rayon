import * as THREE from 'three';
import { canvas, lerp, rng, smooth, tex, tileNoise } from '../core/utils.js';
import { fist, hand, skinOf } from './body.js';
import { gloveOf } from './accessories.js';

const memo = (f, m = new Map()) => (...a) => {
  const k = a.join();
  if (!m.has(k)) m.set(k, f(...a));
  return m.get(k);
};
const LITE = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches,
  V3 = (x, y, z) => new THREE.Vector3(x, y, z);

// Ладонь свободно опущенной руки для вида со стороны.
export function palmGeometry(s) {
  const f = hand(s);
  return skinOf(f, [-0.055, -0.475, -0.055], [0.055, -0.215, 0.078], LITE ? 0.0056 : 0.0038, {
    ao: { r: [[0.006, 0.35], [0.018, 0.3]], f },
    col: (x, y, z) => {
      const w = Math.sin(x * 190 + y * 130) * Math.sin(y * 170 - z * 210);
      const k = Math.max(0, 1 - Math.abs(y + 0.378) / 0.012) + (y < -0.43 ? 0.8 : 0);
      return [0.56 + w * 0.04 + k * 0.05, 0.307 + w * 0.03 - k * 0.041, 0.243 + w * 0.023 - k * 0.037];
    },
  });
}

// Переворачиваем и вершины, и обход треугольников. Сама привязка хвата остаётся прежней.
function oppositeHand(source) {
  const g = source.clone().scale(-1, 1, 1), a = g.index.array;
  for (let i = 0; i < a.length; i += 3) {
    const j = a[i];
    a[i] = a[i + 1];
    a[i + 1] = j;
  }
  return g;
}

// Ноготь следует за последней фалангой, по краям слегка уходит под кожу.
function nailPlates(digits) {
  const P = [],
    C = [],
    I = [],
    across = LITE ? 10 : 18,
    rows = [0, 0.045, 0.095, 0.16, 0.28, 0.5, 0.72, 0.85, 0.905, 0.95, 1];
  for (const [k, joints] of digits.entries()) {
    const thumb = k === 4,
      a = joints[2],
      b = joints[3],
      r = b[3],
      end = V3(...b),
      axis = end.clone().sub(V3(...a)),
      len = axis.length();
    axis.normalize();
    const out = thumb ? V3(1, -0.15, 0.59) : V3(0, -axis.z, axis.y);
    out.addScaledVector(axis, -axis.dot(out)).normalize();
    const width = axis.clone().cross(out).normalize();
    for (const t of rows) {
      for (let i = 0; i <= across; i++) {
        const u = 2 * i / across - 1, cut = 0.235 * u * u, v = lerp(-0.91 + cut, 0.51 - 0.21 * u ** 4, t) * r;
        const x = r * (thumb ? 0.59 : 0.58) * u * (1 - 0.25 * (1 - t) ** 5 - 0.09 * t ** 8);
        const radius = r + (a[3] - r) * Math.max(0, -v / len);
        const lip = Math.min(1 - Math.abs(u), t * 1.65, (1 - t) * 2.7), rim = smooth(0, 0.14, lip);
        const h = Math.sqrt(Math.max(0, radius * radius - x * x - Math.max(0, v) ** 2)) - 0.19 + 0.67 * rim;
        const p = end.clone().addScaledVector(axis, v).addScaledVector(width, x).addScaledVector(out, h);
        const n = P.length / 3, white = smooth(0.885, 0.95, t) + 0.35 * smooth(0.27, 0.12, t + cut);
        const light = (0.425 + 0.575 * rim) * (1 - 0.09 * u * u + 0.018 * Math.sin(22 * u)) * (thumb ? 1 : 0.73);
        P.push(p.x * 0.001, p.y * 0.001, p.z * 0.001);
        C.push((0.456 + 0.15 * white) * light, (0.232 + 0.278 * white) * light, (0.19 + 0.246 * white) * light);
        if (i && t) I.push(n - across - 2, n - across - 1, n, n - across - 2, n, n - 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.setIndex(I);
  g.computeVertexNormals();
  return g;
}

export const handMesh = memo((s, pose) => {
  if (s > 0) {
    const q = handMesh(-1, pose);
    return { hand: oppositeHand(q.hand), nails: oppositeHand(q.nails) };
  }
  const f = fist(-1, pose), wide = pose === true, idle = pose === 'idle';
  const h = idle ? (LITE ? 0.0032 : 0.00205) : (LITE ? 0.0048 : 0.00315);
  const col = (X, Y, Z) => {
    const x = X * 1000, y = Y * 1000, z = Z * 1000;
    let flush = 0;
    for (const digit of f.digits) {
      for (const [a, b, c] of digit) {
        const d = (x - a) ** 2 + (y - b) ** 2 + (z - c) ** 2;
        if (d < 480) flush = Math.max(flush, smooth(480, 128, d));
      }
    }
    const back = smooth(3, 16, z) * smooth(82, 44, y);
    const vein = back * Math.exp(-(((x + 5 - 8 * Math.sin(y * 0.075) + 2 * Math.sin(y * 0.23)) / 2.2) ** 2));
    const hollow = smooth(-4, -26, z) * smooth(25, 57, y) * smooth(115, 86, y) * smooth(45, 28, x);
    const pressure = Math.exp(-(((x - 34) / 11) ** 2 + ((y - 84) / 14) ** 2 + ((z + 11) / 16) ** 2));
    const k = (1 - 0.68 * hollow) * (0.88 + 0.12 * smooth(-12, 14, y)) * (1 - 0.48 * pressure);
    return [
      k * (0.547 + 0.046 * flush - 0.074 * vein),
      k * (0.286 - 0.03 * flush - 0.01 * vein),
      k * (0.204 - 0.016 * flush),
    ];
  };
  const hand = skinOf(f, [-0.052, -0.079, wide ? -0.095 : -0.074], [0.068, wide ? 0.135 : 0.129, 0.036], h, {
    ao: { r: [[0.0035, 0.39], [0.011, 0.36], [0.026, 0.3]], f },
    col,
  });
  return { hand, nails: nailPlates(f.digits) };
});

// Общая текстура кожи для обеих рук. Каналы задают поры, пигмент и мелкие складки.
const dermis = memo(() => {
  const S = LITE ? 256 : 512, [c, g] = canvas(S), noise = rng(8412);
  const patches = tileNoise(S, 5, 6, 416, 0.64), grain = tileNoise(S, 47, 3, 913, 0.7), im = g.createImageData(S, S);
  for (let i = 0; i < S * S; i++) {
    im.data[i * 4] = 128 + (noise() - 0.5) * 125 + 127 * (grain[i] - 0.5);
    im.data[i * 4 + 1] = 128 + 155 * (patches[i] - 0.5);
    im.data[i * 4 + 2] = 132 + 130 * (grain[i] - 0.5);
    im.data[i * 4 + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  g.scale(S / 512, S / 512);
  for (let i = 0; i < 4300; i++) {
    const x = noise() * 512, y = noise() * 512, a = (i % 2 ? -0.5 : 0.85) + noise() * 0.61, l = noise.range(3, 22);
    const dx = l * Math.cos(a), dy = l * Math.sin(a);
    g.strokeStyle = 'rgba(24,128,10,' + noise.range(0.12, 0.55) + ')';
    g.lineWidth = noise.range(0.4, 1.3);
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + dx * 0.5, y + dy * 0.5 + noise.range(-2.2, 2.2), x + dx, y + dy);
    g.stroke();
  }
  for (let i = 0; i < 760; i++) {
    g.fillStyle = 'rgba(34,80,5,' + noise.range(0.15, 0.6) + ')';
    g.beginPath();
    g.arc(noise() * 512, noise() * 512, noise.range(0.4, 1.6), 0, 6.284);
    g.fill();
  }
  return tex(c, { srgb: false, aniso: 4 });
});

export function handSkin(color) {
  const m = new THREE.MeshStandardMaterial({ color, vertexColors: true, roughness: 0.58, envMapIntensity: 0.86 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uSkinDetail = { value: dermis() };
    const vars = '\nvarying vec3 vHandPos, vHandNormal;\n';
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>' + vars)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHandPos = position; vHandNormal = normal;');
    s.fragmentShader = s.fragmentShader.replace(
      '#include <common>',
      '#include <common>' + vars + 'uniform sampler2D uSkinDetail;',
    )
      .replace(
        '#include <map_fragment>',
        `
        vec3 hw = vHandNormal * vHandNormal;
        hw *= hw; hw /= max(.001, dot(hw, vec3(1.)));
        vec3 hp = vHandPos * 9.2;
        vec3 pore = texture2D(uSkinDetail, hp.zy).rgb * hw.x + texture2D(uSkinDetail, hp.xz).rgb * hw.y + texture2D(uSkinDetail, hp.xy).rgb * hw.z - .5;
        vec3 mm = vHandPos * 1000.;
        float joint = mm.y - 47.5 + .24 * (mm.z + 27.) + .019 * pow(abs(mm.z + 27.), 2.) + pore.g * 6. + pore.b * 1.3;
        float folds = smoothstep(39., 51., abs(mm.x)) * (1. - smoothstep(-21., -8., mm.z)) * (1. - smoothstep(2., 9., abs(joint)));
        float lines = folds * pow(.5 + .5 * cos(joint * 2.46 + pore.b * 3.2), 4.);
        float mcp = length(vec3(abs(mm.x) - 30., mm.y - 82., mm.z - 5.));
        float knucklePatch = (1. - smoothstep(13., 26., mcp)) * smoothstep(2., 14., mm.z);
        float wrinkles = knucklePatch * pow(.5 + .5 * sin(mm.y * 2.85 - abs(mm.x) * .63 + pore.g * 8. + pore.b * 6.), 5.);
        float pip = smoothstep(25., 38., abs(mm.x)) * smoothstep(84., 99., mm.y) * (1. - smoothstep(5., 19., abs(mm.z + 15.)));
        float flex = pip * pow(.5 + .5 * cos((mm.y - mm.z) * 1.55 + pore.b * 4.5 + pore.g * 5.), 4.);
        float reliefH = .000195 * pore.r + .00034 * pore.b - .00013 * lines - .000085 * wrinkles - .000074 * flex;
        diffuseColor.rgb *= 1. + pore.g * vec3(.44, .68, .69) + .61 * pore.b + .15 * pore.r - .125 * (lines + wrinkles) - .095 * flex;
      `,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `{
        vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition), a = cross(dy, normal), b = cross(normal, dx);
        float det = dot(dx, a) * faceDirection;
        vec3 grad = dFdx(reliefH) * a + dFdy(reliefH) * b;
        normal = normalize(abs(det) * normal - sign(det) * grad);
      }`,
      );
  };
  return m;
}

// Рукав со сборкой, резинкой и подгибом, либо открытое предплечье под футболкой.
export const sleeveGeo = memo((bare) => {
  const N = bare ? 36 : (LITE ? 84 : 168), P = [], C = [], I = [];
  // Край за локтем остаётся за кадром и на вытянутой руке.
  const sections = bare ? [[-850, 53, 47, 1], [-580, 48, 45, 1]] : [[-850, 87, 87, 1], [-580, 83, 83, 1]];
  if (bare) {
    for (
      const [y, w, h] of [
        [-470, 43, 42],
        [-290, 42, 40],
        [-218, 46, 41],
        [-175, 45, 37],
        [-130, 41, 32],
        [-97, 37, 29],
        [-75, 35, 27],
        [-60, 33.3, 25.5],
        [-34, 30, 21],
      ]
    ) sections.push([y, w, h, 1]);
  } else {
    for (let i = 0; i <= 38; i++) {
      const t = i / 38, y = -470 + 397 * (2 * t - t * t), r = 62 + 20 * (1 - t) ** 2;
      if (y < -76) sections.push([y, r, r, 1]);
    }
    for (
      const [y, r, k, rib = 0] of [
        [-74, 61, 0.94],
        [-69, 58, 0.86],
        [-65, 53, 0.64],
        [-64, 46, 0.43],
        [-62, 45, 0.64, 1],
        [-59, 45, 0.9, 1],
        [-56, 44, 0.78, 1],
        [-47, 42.8, 0.9, 1],
        [-31, 41, 0.91, 1],
        [-20, 40, 0.82, 1],
        [-18, 39.6, 0.68, 0.8],
        [-16, 40.1, 0.94, 1],
        [-13, 39.8, 0.98, 0.7],
        [-11, 38, 0.85, 0.5],
        [-11, 35, 0.53, 0.25],
        [-13, 32, 0.36],
        [-18, 26, 0.25],
        [-22, 16, 0.12],
      ]
    ) sections.push([y, r, r * 0.93, k, rib]);
  }
  for (const [y, w, h, k, rib = 0] of sections) {
    const row = P.length / 3;
    for (let i = 0; i < N; i++) {
      const a = i * Math.PI * 2 / N, sn = Math.sin(a), cs = Math.cos(a);
      const gathers = smooth(-65, -82, y), ribbing = rib * Math.cos(a * (N / 4) + y * 0.015);
      const fold = 3.9 * Math.sin(y * 0.13 + 3 * sn + 1.8 * Math.cos(3 * a)) + 2.4 * Math.sin(6 * a + y * 0.05) +
        1.7 * Math.cos(11 * a - y * 0.026);
      const dr = bare ? 0 : gathers * fold + 0.48 * ribbing + 0.85 * Math.cos(a * 3);
      const dy = bare ? 0 : 2.2 * Math.cos(2 * a + 0.3) - 2 * sn + gathers * 5 * Math.sin(3 * a + 0.03 * y);
      const l = k * (1 + 0.16 * ribbing + 0.033 * dr);
      P.push(sn * (w + dr) * 0.001, (y + dy) * 0.001, cs * (h + dr) * 0.001);
      if (bare) C.push(0.44, 0.239, 0.185);
      else C.push(l, l, l);
      const m = row + i, j = row + (i + 1) % N;
      if (row) I.push(m - N, j - N, j, m - N, j, m);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  g.setIndex(I);
  g.computeVertexNormals();
  return g;
});

// Вблизи перчатки тоньше, чем на дальних персонажах. Сохраняем тени между пальцами, убираем оттенок кожи.
export const gloveShell = memo((s, pose) => {
  const geo = handMesh(s, pose).hand.clone(), { position: p, normal: n, color: c } = geo.attributes;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), ao = Math.min(1, c.getX(i) * 1.91);
    const padding = 0.0014 + 0.0019 * ao;
    p.setXYZ(i, x + padding * n.getX(i), y + padding * n.getY(i), z + padding * n.getZ(i));
    const stitch = Math.exp(-(((z - 0.003) / 0.0018) ** 2)) * smooth(0.019, 0.038, Math.abs(x));
    const weave = ao * (1 - 0.31 * stitch + 0.065 * Math.cos(y * 1960 + x * 760 + z * 340));
    c.setXYZ(i, weave, weave, weave);
    uv[i * 2] = 0.28 + x * 3.45 + z * 1.55;
    uv[i * 2 + 1] = 0.38 + y * 4.1 - z * 0.45;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
});
export const gloveFabric = memo((k) => {
  const m = gloveOf(k, 'f-1', () => handMesh(-1, false).hand)[1].clone();
  m.vertexColors = true;
  m.bumpScale = 0.0012;
  m.roughness = k === 'g3' ? 0.94 : 0.72;
  m.color.multiplyScalar(k === 'g3' ? 1.75 : 1.22);
  return m;
});
