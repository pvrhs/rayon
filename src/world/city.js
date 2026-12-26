import * as THREE from 'three';
import { canvas, clamp, rng, thin } from '../core/utils.js';
import { relief } from './terrain.js';
import { S } from '../core/seasons.js';
import { inside } from './collision.js';

// Большая карта вокруг двора: дома, улицы, вода, зелень. Двор внутри квадрата ±300 построен отдельно и подробно.
export const AREA = { x0: -1950, x1: 1050, z0: -700, z1: 1900 }, IN = 299.6;
const dec = (q, s = 0) => {
  const o = [];
  let x = 0, y = 0;
  for (let i = s; i < q.length; i += 2) {
    x += q[i];
    y += q[i + 1];
    o.push([x / 10, y / 10]);
  }
  return o;
};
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
  const balc = (g, x, y, c, glazed) => {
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
    const [c, g] = canvas(size);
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
    out.set(g.getImageData(0, 0, size, size).data, L * size * size * 4);
    c.width = c.height = 0;
  }
  // строки переворачиваем: v растёт вверх
  const flip = new Uint8Array(out.length), w = size * 4;
  for (let L = 0; L < 6; L++) {
    for (let y = 0; y < size; y++) {
      flip.set(out.subarray((L * size + y) * w, (L * size + y + 1) * w), (L * size + size - 1 - y) * w);
    }
  }
  const t = new THREE.DataArrayTexture(flip, size, size, 6);
  t.format = THREE.RGBAFormat;
  t.type = THREE.UnsignedByteType;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  t.needsUpdate = true;
  return thin(t);
}

export function buildCity({ scene, D, T, world, trees, lite }) {
  const C = D.city, r = rng(2027), W2 = AREA.x1 - AREA.x0, H2 = AREA.z1 - AREA.z0;
  const B = C.b.map((q) => ({ st: q[0], lv: q[1], p: dec(q, 2) })),
    roads = C.r.map((q) => ({ c: q[0], w: q[1] / 10, ln: q[2], p: dec(q, 3) })),
    A = {};
  for (const k in C.a) A[k] = C.a[k].map((q) => dec(q));
  const canal = A.canal || [];
  // ── что где лежит: клетка 2 м ──
  const gw = Math.round(W2 / 2),
    gh = Math.round(H2 / 2),
    layer = (draw) => {
      const [c, g] = canvas(gw, gh);
      g.fillStyle = '#000';
      g.fillRect(0, 0, gw, gh);
      g.lineCap = g.lineJoin = 'round';
      g.globalCompositeOperation = 'lighter';
      const X = (x) => (x - AREA.x0) / 2,
        Z = (z) => (z - AREA.z0) / 2,
        path = (p) => {
          g.beginPath();
          p.forEach((q, i) => g[i ? 'lineTo' : 'moveTo'](X(q[0]), Z(q[1])));
        };
      draw({
        fill: (p, col) => {
          g.fillStyle = col;
          path(p);
          g.closePath();
          g.fill();
        },
        line: (p, w, col) => {
          g.strokeStyle = col;
          g.lineWidth = w / 2;
          path(p);
          g.stroke();
        },
      });
      return g.getImageData(0, 0, gw, gh).data;
    };
  const m1 = layer((d) => {
    for (const b of B) {
      d.fill(b.p, '#f00');
      d.line([...b.p, b.p[0]], 5, '#f00');
    }
    for (const q of roads) if (q.c < 3) d.line(q.p, q.w, '#0f0');
    for (const p of A.lot) d.fill(p, '#0f0');
    for (const q of roads) if (q.c > 2) d.line(q.p, q.w + 1, '#00f');
  });
  const m2 = layer((d) => {
    for (const p of A.wood) d.fill(p, '#f00');
    for (const p of A.park) d.fill(p, '#0f0');
    for (const p of [...A.water, ...A.pitch, ...A.yard, ...A.track]) d.fill(p, '#00f');
    for (const p of canal) d.line(p, 9, '#00f');
  });
  const m3 = layer((d) => {
    for (const b of B) d.line([...b.p, b.p[0]], 64, '#f00');
    for (const q of roads) if (q.c < 3) d.line(q.p, 44, '#0f0');
  });
  const at = (m, x, z, ch) => {
    const i = Math.floor((x - AREA.x0) / 2), j = Math.floor((z - AREA.z0) / 2);
    return i < 0 || j < 0 || i >= gw || j >= gh ? 0 : m[(j * gw + i) * 4 + ch];
  };

  // ── земля, дороги, вода одним материалом. k: 0 земля, 1 бордюр, 2 дорожка, 3 стоянка, 4 асфальт, 5 площадка, 6 вода, 7 песок ──
  const cells = new Map(),
    cell = (x, z) => {
      const k = Math.floor((x - AREA.x0) / CELL) * 100 + Math.floor((z - AREA.z0) / CELL);
      let c = cells.get(k);
      if (!c) cells.set(k, c = { g: { P: [], K: [], Q: [] }, b: { P: [], N: [], U: [], S: [], C: [], I: [] } });
      return c;
    };
  const tri = (kind, a, b, c, q) => {
      const o = cell((a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3).g;
      (o.L ||= []).push([kind, a, b, c, q]);
    },
    zone = (p) => Math.max(Math.abs(p[0]), Math.abs(p[1])) < 450,
    mid = (a, b) => a.map((v, i) => (v + b[i]) / 2);
  // рядом с двором рельеф неровный: там режем мельче, чтобы дорога легла по земле
  const tess = (kind, a, b, c, d = 0) => {
    const l = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]),
      ab = l(a, b),
      bc = l(b, c),
      ca = l(c, a),
      M = Math.max(ab, bc, ca);
    if (d < 9 && M > 9 && (zone(a) || zone(b) || zone(c))) {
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
  const out = (p) => Math.max(Math.abs(p[0]), Math.abs(p[1])) > 297;
  const poly = (kind, p) => {
    const V = p.map((q) => new THREE.Vector2(q[0], q[1]));
    for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(V, [])) {
      const f = [p[i], p[j], p[k]].map((q) => [q[0], q[1], 0, 0, 0, 0]);
      tess(kind, ...f);
    }
  };
  const ribbon = (kind, P, w, ln = 0) => { // лента с аккуратными поворотами
    const Q = [];
    for (let i = 0; i < P.length; i++) {
      if (i) {
        const a = P[i - 1],
          b = P[i],
          l = Math.hypot(b[0] - a[0], b[1] - a[1]),
          n = zone(a) || zone(b) ? Math.ceil(l / 7) : Math.ceil(l / 60);
        for (let k = 1; k < n; k++) Q.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
      }
      Q.push(P[i]);
    }
    let L = null, s = 0;
    for (let i = 0; i < Q.length; i++) {
      const a = Q[Math.max(0, i - 1)],
        b = Q[Math.min(Q.length - 1, i + 1)],
        p = Q[i],
        d1 = i ? [p[0] - a[0], p[1] - a[1]] : [b[0] - p[0], b[1] - p[1]],
        d2 = i < Q.length - 1 ? [b[0] - p[0], b[1] - p[1]] : d1,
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
        E = [[p[0] - nx * h, p[1] - nz * h, -w / 2, s, w / 2, ln], [p[0] + nx * h, p[1] + nz * h, w / 2, s, w / 2, ln]];
      if (L && (out(E[0]) || out(L[0]))) {
        tri(kind, L[0], E[0], E[1]);
        tri(kind, L[0], E[1], L[1]);
      }
      L = E;
    }
  };
  {
    const ax = (a, b) => {
        const L = [a];
        while (L.at(-1) < b) {
          const v = L.at(-1), s = v >= -460 && v < 460 ? 5 : 52;
          let n = v + s;
          if (v < -460 && n > -460) n = -460;
          if (v < -300 && n > -300) n = -300;
          if (v < 300 && n > 300) n = 300;
          if (v < 460 && v >= 300 && n > 460) n = 460;
          L.push(Math.min(b, n));
        }
        return L;
      },
      X = ax(AREA.x0 - 500, AREA.x1 + 500),
      Z = ax(AREA.z0 - 500, AREA.z1 + 500);
    for (let j = 1; j < Z.length; j++) {
      for (let i = 1; i < X.length; i++) {
        const x0 = X[i - 1], x1 = X[i], z0 = Z[j - 1], z1 = Z[j];
        if (x0 >= -300 && x1 <= 300 && z0 >= -300 && z1 <= 300) continue;
        const f = (x, z) => [x, z, 0, 0, 0, 0];
        tri(0, f(x0, z0), f(x0, z1), f(x1, z1));
        tri(0, f(x0, z0), f(x1, z1), f(x1, z0));
      }
    }
  }
  for (const q of roads) if (q.c < 3) ribbon(1, q.p, q.w + 0.34);
  for (const q of roads) if (q.c > 2) ribbon(q.c === 4 ? 7 : 2, q.p, q.w);
  for (const p of A.lot) poly(3, p);
  for (const q of roads) if (q.c < 3) ribbon(4, q.p, q.w, q.c === 0 ? Math.max(2, q.ln) : q.c === 1 ? 2 : 0);
  for (const p of A.pitch) poly(5, p);
  for (const p of A.yard) poly(7, p);
  for (const p of A.water) poly(6, p);
  for (const p of canal) ribbon(6, p, 6.5);
  const LAY = [0, 1, 2, 3, 4, 3, 2, 1.5];
  const gm = new THREE.MeshStandardMaterial({ roughness: 1 });
  gm.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      tN: { value: T.noise },
      tS: { value: T.snow.map },
      tG: { value: T.grass.map },
      tL: { value: T.lawn },
      tAs: { value: T.asphalt.map },
      tD: { value: T.wear },
      uWin: S.win,
      uGreen: S.green,
      uTint: S.tint,
      uFall: S.fall,
    });
    s.vertexShader = 'attribute float aK; attribute vec4 aQ; varying float vK; varying vec4 vQ; varying vec3 vP;\n' +
      s.vertexShader.replace(
        '#include <beginnormal_vertex>',
        'vec3 objectNormal = normalize(vec3(eAt(position.xz - vec2(1., 0.)) - eAt(position.xz + vec2(1., 0.)), 2., eAt(position.xz - vec2(0., 1.)) - eAt(position.xz + vec2(0., 1.))));',
      ).replace(
        '#include <fog_vertex>',
        '#include <fog_vertex>\nvK = aK; vQ = aQ; vP = position; gl_Position.z -= position.y * 6e-5 * gl_Position.w;',
      );
    s.fragmentShader =
      'varying float vK; varying vec4 vQ; varying vec3 vP; uniform sampler2D tN, tS, tG, tL, tAs, tD; uniform float uWin, uGreen, uFall; uniform vec3 uTint; float gR;\n' +
      s.fragmentShader.replace(
        '#include <color_fragment>',
        `
      if (max(abs(vP.x), abs(vP.z)) < ${IN.toFixed(1)}) discard;
      vec2 w = vP.xz; float n0 = texture2D(tN, w * .011).r, n1 = texture2D(tN, w * .06).g, n2 = texture2D(tN, w * .31).b, n3 = texture2D(tN, w * 1.7).a; mat2 ro = mat2(.8, .6, -.6, .8);
      vec3 snow = mix(texture2D(tS, w / 4.1).rgb, texture2D(tS, ro * w / 6.7).rgb, smoothstep(.4, .6, n1)) * mix(.80, 1.04, n0) * mix(.9, 1.05, n1);
      vec3 gr = texture2D(tG, w / 2.3).rgb * mix(.7, 1.25, n1);
      vec3 lv = mix(texture2D(tL, w / 1.9).rgb, texture2D(tL, ro * w / 3.7).rgb, smoothstep(.35, .65, n2)) * uTint * 2.05 * mix(.68, 1.22, n0) * mix(.82, 1.12, n1);
      lv = mix(lv, gr * vec3(1.15, 1.02, .85), smoothstep(.60, .74, n1 * .6 + n2 * .4) * .55); gr = mix(gr, lv, uGreen * smoothstep(.10, .32, n1 * .55 + n2 * .45));
      vec2 lw = w * 9. + n2 * 2., lc = floor(lw); float lh = fract(sin(dot(lc, vec2(41.3, 17.9))) * 9631.7), lea = step(1. - uFall * (.16 + .25 * smoothstep(.55, .75, n1)), lh) * step(length((fract(lw) - .5) * vec2(1., 1.5)), .46);
      vec3 leafC = mix(vec3(.50, .29, .05), vec3(.36, .12, .03), fract(lh * 13.)) * mix(.6, 1.1, fract(lh * 31.));
      float bare = mix(1., smoothstep(.0, .10, n0 * .3 + n1 * .5 + n2 * .28 + n3 * .10 - .72), uWin); vec3 land = mix(mix(snow, gr, bare), leafC, lea * (1. - uWin));
      vec3 as = mix(texture2D(tAs, w / 2.4).rgb, texture2D(tAs, ro * w / 2.9).rgb, smoothstep(.4, .6, n2)), dm = texture2D(tD, mat2(.93, .37, -.37, .93) * w / 22.).rgb;
      vec3 rd = mix(vec3(.098, .093, .087), as, .4) * mix(1.02, 1.3, step(vQ.w, .5)) * mix(.88, 1.1, n0) * mix(.93, 1.05, n1); rd *= 1. - .6 * smoothstep(.12, .6, dm.r) * mix(1., .4, step(.5, vQ.w)); rd = mix(rd, rd * vec3(.72, .74, .78), smoothstep(.1, .3, dm.g) * .6);
      float edge = vQ.z > 0. ? smoothstep(vQ.z, vQ.z - 1.1, abs(vQ.x)) : 1.; vec3 slush = mix(snow * vec3(.55, .52, .48), rd * .8, smoothstep(.35, .6, n1 * .5 + n2 * .3 + edge * .2)); vec3 c = land; gR = .95; float k = floor(vK + .5);
      if (k == 1.) { c = mix(vec3(.21, .205, .195) * mix(.7, 1.1, n2), snow * .8, uWin * .7); }
      else if (k == 2.) { c = mix(as * 1.45 * mix(.85, 1.1, n1), mix(snow * .74, as, smoothstep(.5, .62, n2)), uWin); gR = .85; }
      else if (k == 7.) { c = mix(mix(vec3(.21, .17, .12), vec3(.27, .23, .17), n2) * mix(.8, 1.1, n1), snow * .82, uWin); c = mix(c, land, vQ.z > 0. ? smoothstep(.25, .75, n2 * .7 + n3 * .3) * .55 : .12); }
      else if (k == 3. || k == 4.) { c = mix(rd, slush, uWin); gR = .8;
        if (vQ.w > .5) { float W = vQ.z * 2., lw2 = W / vQ.w, x = vQ.x + vQ.z, li = abs(fract(x / lw2 + .5) - .5) * lw2, id = floor(x / lw2 + .5), side = step(.5, id) * step(id, vQ.w - .5), cen = vQ.w > 3.5 ? step(abs(id - floor(vQ.w * .5 + .5)), .1) : 0., px = fwidth(x); float dash = mix(step(fract(vQ.y / 9.), .36), 1., cen); float ln = (1. - smoothstep(.055, .055 + px, li)) * side * dash; if (vQ.w > 2.5) ln = max(ln, 1. - smoothstep(.05, .05 + px, abs(abs(vQ.x) - vQ.z + .45))); ln *= min(1., .22 / max(px, .001)); c = mix(c, vec3(.42), ln * mix(.85, .2, uWin) * smoothstep(.2, .45, n2 + .2)); } }
      else if (k == 5.) { c = mix(mix(land, vec3(.12, .20, .08), .4), snow, uWin); }
      else if (k == 6.) { float rip = texture2D(tN, w * .13 + vec2(.0, .1)).b; c = mix(vec3(.030, .046, .048) * mix(.8, 1.25, rip), snow * .92, uWin * .92); gR = mix(.07 + rip * .06, .8, uWin); }
      diffuseColor.rgb = c;`,
      ).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = gR;');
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
  const col = new THREE.Color(),
    quad = (b, p, n, u, st, c) => {
      const i = b.P.length / 3;
      for (const q of p) b.P.push(q[0], q[1], q[2]);
      for (let j = 0; j < p.length; j++) {
        b.N.push(n[0], n[1], n[2]);
        b.U.push(u[j][0], u[j][1]);
        b.S.push(st);
        b.C.push(c.r, c.g, c.b);
      }
      for (let j = 2; j < p.length; j++) b.I.push(i, i + j - 1, i + j);
    };
  const hard = [];
  let made = 0;
  for (const h of B) {
    const P = h.p, n = P.length, cx = P.reduce((s, p) => s + p[0], 0) / n, cz = P.reduce((s, p) => s + p[1], 0) / n;
    h.x = cx;
    h.z = cz;
    if (Math.max(Math.abs(cx), Math.abs(cz)) < 298 && Math.hypot(cx, cz) < 330) continue;
    made++;
    const b = cell(cx, cz).b,
      small = h.st === 5 && h.lv === 1,
      top = small ? 2.7 : h.st === 4 ? h.lv * FH + 0.3 : h.st === 3 ? h.lv * 3.4 + 0.9 : h.lv * FH + 1.3,
      c = new THREE.Color(r.pick(TINT[h.st])).multiplyScalar(r.range(0.92, 1.05)),
      seed = Math.floor(r() * 4),
      fh = h.st === 3 ? 3.4 : small ? 2.7 : FH;
    h.top = top;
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
      quad(
        b,
        [[q[0], -1.2, q[1]], [p[0], -1.2, p[1]], [p[0], wallTop, p[1]], [q[0], wallTop, q[1]]],
        [nx, 0, nz],
        [[u1, -1.2 / fh], [u0, -1.2 / fh], [u0, wallTop / fh], [u1, wallTop / fh]],
        st,
        c,
      );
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
      hard.push({
        ax: p[0],
        az: p[1],
        bx: q[0],
        bz: q[1],
        y0: -5,
        y1: top,
        cam: true,
        x: (p[0] + q[0]) / 2,
        z: (p[1] + q[1]) / 2,
        l,
      });
    });
    if (h.st === 4 && n === 4) { // частный дом: скатная крыша со свесами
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
      const y = top - (h.lv > 1 ? 0.45 : 0.02);
      for (const t of THREE.ShapeUtils.triangulateShape(V, [])) {
        quad(b, t.map((i) => [P[i][0], y, P[i][1]]), [0, 1, 0], [[0, 0], [0, 0], [0, 0]], 6, col);
      }
      if (h.lv > 4) {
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
    Object.assign(s.uniforms, { tF: { value: facades(lite ? 512 : 1024) }, tN: { value: T.noise }, uWin: S.win });
    s.vertexShader =
      'attribute vec2 aU; attribute float aS; attribute vec3 aC; varying vec2 vU; varying float vS; varying vec3 vC; varying vec3 vP;\n' +
      s.vertexShader.replace(
        '#include <fog_vertex>',
        '#include <fog_vertex>\nvU = aU; vS = aS; vC = aC; vP = position;',
      );
    s.fragmentShader =
      'precision highp sampler2DArray; uniform sampler2DArray tF; uniform sampler2D tN; uniform float uWin; varying vec2 vU; varying float vS; varying vec3 vC; varying vec3 vP; float gR;\n' +
      s.fragmentShader.replace(
        '#include <color_fragment>',
        `
      float st = floor(vS + .5); float n1 = texture2D(tN, vP.xz * .05 + vP.y * .03).r, n2 = texture2D(tN, vec2(vP.x + vP.z, vP.y) * .21).g; vec3 c; gR = .92;
      if (st == 6.) { c = vC * mix(.8, 1.15, n1) * mix(.9, 1.1, n2); c = mix(c, vec3(.78, .80, .83) * mix(.85, 1.05, n1), uWin * step(.35, abs(normalize(vNormal).y) + .0) * smoothstep(.2, .45, n2 + .15)); }
      else { bool blind = st > 9.; if (blind) st -= 10.; float fl = floor(vU.y), row = fl < 1. ? 0. : 1. + mod(fl - 1., 3.); vec2 dx = dFdx(vec2(vU.x, vU.y)) * .25, dy = dFdy(vec2(vU.x, vU.y)) * .25; vec2 q = vec2(vU.x * .25, (row + fract(vU.y)) * .25); vec4 t = textureGrad(tF, vec3(q, st), dx, dy); vec3 a = pow(t.rgb, vec3(2.2));
        if (blind) { vec2 e = min(fract(vU), 1. - fract(vU)); a = vec3(.52, .51, .48) * mix(.55, 1., smoothstep(.0, .02, min(e.x, e.y))); }
        if (vU.y < 0.) a = vec3(.16, .155, .15); float lum = dot(a, vec3(.33)); c = a * mix(vec3(1.), vC, smoothstep(.12, .35, lum)) * mix(.82, 1.1, n1) * mix(.92, 1.06, n2); gR = mix(.12, .92, smoothstep(.02, .09, lum)); c *= mix(.72, 1., smoothstep(-.2, 1.2, vU.y)); }
      diffuseColor.rgb = c;`,
      ).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = gR;');
  };
  // ── сборка кусками ──
  const parts = [];
  for (const [k, c] of cells) {
    const x = AREA.x0 + (Math.floor(k / 100) + 0.5) * CELL,
      z = AREA.z0 + ((k % 100) + 0.5) * CELL,
      one = (g, m) => {
        const o = new THREE.Mesh(g, m);
        g.computeBoundingSphere();
        o.matrixAutoUpdate = false;
        o.updateMatrix();
        o.receiveShadow = false;
        scene.add(o);
        parts.push({ o, x: g.boundingSphere.center.x, z: g.boundingSphere.center.z, r: g.boundingSphere.radius });
        return o;
      };
    if (c.g.L) {
      const L = c.g.L.sort((a, b) => LAY[a[0]] - LAY[b[0]]),
        n = L.length * 3,
        P = new Float32Array(n * 3),
        K = new Float32Array(n),
        Q = new Float32Array(n * 4);
      let i = 0;
      for (const [kind, a, b, d] of L) {
        const up = (b[1] - a[1]) * (d[0] - a[0]) - (b[0] - a[0]) * (d[1] - a[1]) > 0 ? [a, b, d] : [a, d, b];
        for (const v of up) {
          P[i * 3] = v[0];
          P[i * 3 + 1] = LAY[kind] * 0.012;
          P[i * 3 + 2] = v[1];
          K[i] = kind;
          Q.set([v[2], v[3], v[4], v[5]], i * 4);
          i++;
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(P, 3));
      g.setAttribute('aK', new THREE.BufferAttribute(K, 1));
      g.setAttribute('aQ', new THREE.BufferAttribute(Q, 4));
      one(g, gm);
      c.g = null;
    }
    if (c.b.I.length) {
      const b = c.b, g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(b.P, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(b.N, 3));
      g.setAttribute('aU', new THREE.Float32BufferAttribute(b.U, 2));
      g.setAttribute('aS', new THREE.Float32BufferAttribute(b.S, 1));
      g.setAttribute('aC', new THREE.Float32BufferAttribute(b.C, 3));
      g.setIndex(b.I);
      one(g, bm);
      c.b = null;
    }
  }

  // ── деревья: лес густо, парки реже, дворы вразнобой, вдоль улиц рядами ──
  const TL = [],
    put = (x, z, k, s = 1) => TL.push({ x, z, k, s, n: Math.floor(r() * 3), a: r() * 6.28 }),
    free = (x, z) => at(m1, x, z, 0) < 60 && at(m1, x, z, 1) < 60 && at(m1, x, z, 2) < 90 && at(m2, x, z, 2) < 60;
  const st = lite ? 13 : 9.5;
  for (let z = AREA.z0 + 5; z < AREA.z1; z += st) {
    for (let x = AREA.x0 + 5; x < AREA.x1; x += st) {
      const X = x + r.range(-4, 4), Z = z + r.range(-4, 4), a = r(), b = r();
      if (Math.max(Math.abs(X), Math.abs(Z)) < 303 || !free(X, Z)) continue;
      const wood = at(m2, X, Z, 0) > 128,
        park = at(m2, X, Z, 1) > 128,
        yard = at(m3, X, Z, 0) > 128,
        road = at(m3, X, Z, 1) > 128,
        wild = !yard && !road;
      if (wood ? a < 0.92 : park ? a < 0.5 : wild ? a < 0.46 : yard ? a < 0.52 : a < 0.16) {
        put(
          X,
          Z,
          wood
            ? (X > -350 && Z < 500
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
          r.range(0.8, 1.1),
        );
      }
    }
  }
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
  const forest = trees.stream(TL.map((t) => ({ ...t, x: +t.x.toFixed(2), z: +t.z.toFixed(2) })), lite),
    trunks = new Map();
  for (const t of TL) {
    const k = Math.floor(t.x / 60) + ',' + Math.floor(t.z / 60);
    (trunks.get(k) || trunks.set(k, []).get(k)).push([t.x, t.z, 0.2]);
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
        for (const c of trunks.get(i + ',' + j) || []) {
          mine.add(c);
          near.circles.push(c);
        }
      }
    }
    world.segs.push(...near.segs);
    world.surfs.push(...near.surfs);
    world.circles.push(...near.circles);
  }
  let n = 0;
  return {
    area: AREA,
    B,
    roads,
    A,
    canal,
    made,
    trees: TL.length,
    parts,
    inn: (x, z) => Math.max(Math.abs(x), Math.abs(z)) < 300,
    roadAt: (x, z) => at(m1, x, z, 1) / 255,
    walkAt: (x, z) => at(m1, x, z, 2) / 255,
    wet: (x, z) => A.water.some((p) => inside(x, z, p)),
    clamp(p) {
      p.x = clamp(p.x, AREA.x0 + 40, AREA.x1 - 40);
      p.z = clamp(p.z, AREA.z0 + 40, AREA.z1 - 40);
    },
    update(p, cam, fog) {
      solid(p.x, p.z);
      forest.update(cam.x, cam.z);
      if (n++ % 6) return;
      const see = Math.min(SEE, 2.1 / Math.max(fog, 0.0034));
      for (const q of parts) q.o.visible = Math.hypot(q.x - cam.x, q.z - cam.z) - q.r < see;
    },
  };
}
