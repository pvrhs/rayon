import * as THREE from 'three';
import { S } from '../core/seasons.js';
import { EXTRA } from '../core/config.js';
import { relief } from './terrain.js';
import { pavementMaterial } from './ground-material.js';
import { box, canvas, merge, rng, smooth, tex } from '../core/utils.js';

const HALF = 300, N = 4096, K = N / (HALF * 2);
const px = (v) => (v + HALF) * K;

export function buildGround(scene, D, T, M, walks, lite = false, porches = []) {
  const [c, g] = canvas(N), r = rng(77);
  g.fillStyle = '#000';
  g.fillRect(0, 0, N, N);
  g.globalCompositeOperation = 'lighter';
  g.lineCap = g.lineJoin = 'round';
  const line = (pts, w, col, off = 0, wob = 0) => {
    g.strokeStyle = col;
    g.lineWidth = w * K;
    g.beginPath();
    pts.forEach((p, i) => {
      const a = pts[Math.max(0, i - 1)],
        b = pts[Math.min(pts.length - 1, i + 1)],
        l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const o = off + (wob ? r.range(-wob, wob) : 0),
        x = px(p[0] - ((b[1] - a[1]) / l) * o),
        y = px(p[1] + ((b[0] - a[0]) / l) * o);
      i ? g.lineTo(x, y) : g.moveTo(x, y);
    });
    g.stroke();
  };
  const dense = (p, step) => {
    const o = [p[0]];
    for (let i = 1; i < p.length; i++) {
      const l = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]), n = Math.ceil(l / step);
      for (let k = 1; k <= n; k++) {
        o.push([p[i - 1][0] + ((p[i][0] - p[i - 1][0]) * k) / n, p[i - 1][1] + ((p[i][1] - p[i - 1][1]) * k) / n]);
      }
    }
    return o;
  };
  const isRoad = (k) => !['footway', 'path', 'steps', 'cycleway'].includes(k);
  // R: асфальт. G: протоптано. B: колея, мокрый асфальт
  g.fillStyle = '#ff0000';
  for (const p of [...D.parking, ...EXTRA.paved]) {
    g.beginPath();
    p.forEach((q, i) => (i ? g.lineTo(px(q[0]), px(q[1])) : g.moveTo(px(q[0]), px(q[1]))));
    g.fill();
  }
  const W = EXTRA.roadWidth;
  for (const R of D.roads) {
    const w = W[R.k] || 5;
    if (isRoad(R.k)) line(R.p, w, '#ff0000');
    else if (R.k === 'path') line(dense(R.p, 3), w, '#00d000', 0, 0.35);
    else line(R.p, w, '#7a6000');
  }
  for (const w of walks) line(w.p, w.w, '#909000');
  for (const R of D.roads) {
    if (isRoad(R.k)) {
      const w = W[R.k] || 5, d = dense(R.p, 4), lanes = w > 8 ? [-w / 4, w / 4] : [0.15];
      // Оба колеса следуют одной траектории. Как и прежде, на каждую пару уходит
      // четыре случайных числа плюс два на точку, чтобы не сдвинуть тропы и бордюры.
      for (const o of lanes) {
        for (let k = 0; k < 3; k++) {
          const offset = o + (k === 2 ? r.range(0.025, 0.055) : r.range(-0.39, 0.39)), spacing = r.range(0.716, 0.79);
          const track = d.map(([x, z]) => [x + r.range(-0.09, 0.09), z + r.range(-0.09, 0.09)]);
          for (const s of [-spacing, spacing]) {
            line(track, 0.61, '#000020', offset + s);
            line(
              track,
              k === 2 ? r.range(0.235, 0.257) : r.range(0.30, 0.34),
              k === 2 ? '#000088' : '#000048',
              offset + s,
            );
          }
        }
      }
    }
  }

  // уменьшенная копия для высоты и проверок «это дорога?»
  const Q = 1024, [c2, g2] = canvas(Q);
  g2.drawImage(c, 0, 0, Q, Q);
  const d = g2.getImageData(0, 0, Q, Q).data, road = new Float32Array(Q * Q), walk = new Float32Array(Q * Q);
  for (let i = 0; i < Q * Q; i++) {
    road[i] = Math.min(1, d[i * 4] / 255);
    walk[i] = Math.min(1, (d[i * 4 + 1] / 255) * 1.6);
  }
  // протоптанная земля: рисуем после, чтобы деревья на ней остались
  const cT = canvas(Q), gT = cT[1], kT = Q / (HALF * 2), uT = (v) => (v + HALF) * kT;
  gT.lineCap = gT.lineJoin = 'round';
  const trodden = (G2, u, k) => {
    for (const t of EXTRA.trod || []) {
      if (t.r) {
        const [x, z] = t.p[0], q = G2.createRadialGradient(u(x), u(z), 0, u(x), u(z), t.r * k);
        q.addColorStop(0, 'rgba(0,190,0,1)');
        q.addColorStop(0.6, 'rgba(0,140,0,.75)');
        q.addColorStop(1, 'rgba(0,0,0,0)');
        G2.fillStyle = q;
        G2.fillRect(u(x) - t.r * k, u(z) - t.r * k, 2 * t.r * k, 2 * t.r * k);
        continue;
      }
      for (const [w, a] of [[t.w * 1.7, 0.42], [t.w, 0.9]]) {
        G2.strokeStyle = `rgba(0,220,0,${a})`;
        G2.lineWidth = w * k;
        G2.beginPath();
        dense(t.p, 2.5).forEach((
          p,
          i,
        ) => (i ? G2.lineTo(u(p[0] + r.range(-0.2, 0.2)), u(p[1] + r.range(-0.2, 0.2))) : G2.moveTo(u(p[0]), u(p[1]))));
        G2.stroke();
      }
    }
  };
  g.globalCompositeOperation = 'lighter';
  trodden(g, px, px(1) - px(0));
  trodden(gT, uT, kT);
  g.globalCompositeOperation = 'source-over';
  const dT = gT.getImageData(0, 0, Q, Q).data, trod = new Float32Array(Q * Q);
  for (let i = 0; i < Q * Q; i++) trod[i] = (dT[i * 4 + 1] / 255) * 1.3;
  const mask = tex(c, { srgb: false, repeat: false });
  mask.flipY = false;
  const blur = (a, R) => {
    let s = a;
    for (const [sx, sy] of [[1, Q], [Q, 1]]) {
      const o = new Float32Array(Q * Q);
      for (let y = 0; y < Q; y++) {
        let q = 0;
        for (let x = -R; x < Q; x++) {
          if (x + R < Q) q += s[(x + R) * sx + y * sy];
          if (x - R - 1 >= 0) q -= s[(x - R - 1) * sx + y * sy];
          if (x >= 0) o[x * sx + y * sy] = q / (2 * R + 1);
        }
      }
      s = o;
    }
    return s;
  };
  // под большими улицами всё ровно: там разметка и бордюр
  const flatM = (() => {
    const [cf, gf] = canvas(Q), k = Q / (HALF * 2), u = (v) => (v + HALF) * k;
    gf.fillStyle = '#000';
    gf.fillRect(0, 0, Q, Q);
    gf.strokeStyle = '#fff';
    gf.lineCap = gf.lineJoin = 'round';
    for (const R of D.roads) {
      if (['secondary', 'residential'].includes(R.k)) {
        gf.lineWidth = ((W[R.k] || 5) + 4) * k;
        gf.beginPath();
        R.p.forEach((p, i) => (i ? gf.lineTo(u(p[0]), u(p[1])) : gf.moveTo(u(p[0]), u(p[1]))));
        gf.stroke();
      }
    }
    gf.fillStyle = '#fff';
    for (const p of EXTRA.flat || []) {
      gf.beginPath();
      p.forEach((q, i) => (i ? gf.lineTo(u(q[0]), u(q[1])) : gf.moveTo(u(q[0]), u(q[1]))));
      gf.fill();
      gf.lineWidth = 3 * k;
      gf.closePath();
      gf.stroke();
    }
    const q = gf.getImageData(0, 0, Q, Q).data, o = new Float32Array(Q * Q);
    for (let i = 0; i < o.length; i++) o[i] = q[i * 4] / 255;
    return blur(o, 2);
  })();
  const rb = blur(road, 2), H = new Float32Array(Q * Q), n = T.noise.image.data;
  const ns = (x, y, ch) => n[((((y | 0) & 511) * 512 + ((x | 0) & 511)) * 4) + ch] / 255;
  for (let y = 0; y < Q; y++) {
    for (let x = 0; x < Q; x++) {
      const i = y * Q + x,
        b = rb[i],
        free = 1 - smooth(0.05, 0.5, b),
        a = ns(x * 1.7, y * 1.7, 0),
        e = ns(x * 7, y * 7, 1);
      const bank = smooth(0.02, 0.2, b) * (1 - smooth(0.24, 0.5, b)) * smooth(0.38, 0.75, ns(x * 4, y * 4, 2)) * 0.34;
      H[i] = (free * (0.05 + a * 0.2 + e * 0.05) + bank) * (1 - walk[i] * 0.75) * (1 - flatM[i]) *
        smooth(0.5, 1.7, relief.near(((x + 0.5) / Q) * 2 * HALF - HALF, ((y + 0.5) / Q) * 2 * HALF - HALF)) *
        smooth(
          0,
          14,
          HALF - 1 - Math.max(Math.abs(((x + 0.5) / Q) * 2 * HALF - HALF), Math.abs(((y + 0.5) / Q) * 2 * HALF - HALF)),
        ); // у лестниц и на стыке с городом земля ровная
    }
  }
  // у крыльца земля ровная, иначе плита тонет
  for (const { m } of porches) {
    const e = m.elements,
      k = Q / (2 * HALF),
      i0 = Math.round((e[12] + HALF) * k),
      j0 = Math.round((e[14] + HALF) * k),
      R = Math.ceil(5 * k);
    for (let j = j0 - R; j <= j0 + R; j++) {
      for (let i = i0 - R; i <= i0 + R; i++) {
        if (i < 0 || j < 0 || i >= Q || j >= Q) continue;
        const x = (i + 0.5) / k - HALF - e[12],
          z = (j + 0.5) / k - HALF - e[14],
          u = Math.abs(x * e[0] + z * e[2]),
          v = x * e[8] + z * e[10];
        H[j * Q + i] *= smooth(0, 1.1, Math.max(u - 2.4, v - 2.9));
      }
    }
  }
  const samp = (A, x, z) => {
    const u = Math.min(Q - 2, Math.max(0, ((x + HALF) / (2 * HALF)) * Q - 0.5)),
      v = Math.min(Q - 2, Math.max(0, ((z + HALF) / (2 * HALF)) * Q - 0.5));
    const i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * Q + i;
    return (A[k] * (1 - a) + A[k + 1] * a) * (1 - b) + (A[k + Q] * (1 - a) + A[k + Q + 1] * a) * b;
  };
  const height = (x, z) => samp(H, x, z), roadAt = (x, z) => samp(road, x, z), walkAt = (x, z) => samp(walk, x, z);

  // Снег сдвинут к краям расчищенных дорог и троп. На высоту ходьбы он не влияет.
  const cleared = new Float32Array(Q * Q);
  for (let i = 0; i < cleared.length; i++) cleared[i] = smooth(0.08, 0.58, Math.max(road[i], walk[i], trod[i]));
  const shoulder = blur(cleared, 1);
  for (let i = 0; i < cleared.length; i++) {
    const t = shoulder[i];
    shoulder[i] = smooth(0.025, 0.32, t) * (1 - smooth(0.42, 0.92, t)) * (1 - 0.66 * cleared[i]);
  }

  // сетка: мелкая у дома, крупная к краям
  const ax = [];
  for (let v = 0; v < HALF; v += lite ? (v < 85 ? 0.9 : v < 230 ? 1.7 : 3) : v < 85 ? 0.65 : v < 230 ? 1.3 : 2.4) {
    ax.push(v);
  }
  ax.push(HALF);
  const A = [...ax.slice(1).reverse().map((v) => -v), ...ax], m = A.length, I = [];
  let P = new Float32Array(m * m * 3);
  for (let j = 0, k = 0; j < m; j++) {
    for (let i = 0; i < m; i++, k += 3) {
      P[k] = A[i];
      P[k + 1] = height(A[i], A[j]);
      P[k + 2] = A[j];
    }
  }
  const more = [];
  let vn = m * m; // у лестниц и снежных кромок сетка гуще
  const nq = A.slice(1).map((v, i) => Math.ceil((v - A[i]) / (Math.abs(v) < 70 ? lite ? 0.32 : 0.17 : 0.42))),
    fineC = new Uint8Array((m - 1) * (m - 1)),
    isF = (i, j) => i >= 0 && j >= 0 && i < m - 1 && j < m - 1 && fineC[j * (m - 1) + i] === 1,
    add = (x, z) => {
      more.push(x, height(x, z), z);
      return vn++;
    };
  for (let j = 0; j < m - 1; j++) {
    for (let i = 0; i < m - 1; i++) {
      const x = (A[i] + A[i + 1]) / 2, z = (A[j] + A[j + 1]) / 2;
      const inYard = Math.abs(x) < (lite ? 28 : 50) && Math.abs(z + 21) < (lite ? 36 : 50);
      fineC[j * (m - 1) + i] = relief.near(x, z) <= 3.2 || (inYard && samp(shoulder, x, z) > 0.04) ? 1 : 0;
    }
  }
  for (let j = 0; j < m - 1; j++) {
    for (let i = 0; i < m - 1; i++) {
      const a = j * m + i, x0 = A[i], x1 = A[i + 1], z0 = A[j], z1 = A[j + 1], qx = nq[i], qz = nq[j];
      if (isF(i, j)) {
        const o = vn;
        for (let v = 0; v <= qz; v++) {
          for (let u = 0; u <= qx; u++) add(x0 + ((x1 - x0) * u) / qx, z0 + ((z1 - z0) * v) / qz);
        }
        for (let v = 0; v < qz; v++) {
          for (let u = 0; u < qx; u++) {
            const b = o + v * (qx + 1) + u;
            I.push(b, b + qx + 1, b + 1, b + 1, b + qx + 1, b + qx + 2);
          }
        }
        continue;
      }
      const up = isF(i, j - 1), dn = isF(i, j + 1), lf = isF(i - 1, j), rt = isF(i + 1, j);
      if (!up && !dn && !lf && !rt) {
        I.push(a, a + m, a + 1, a + 1, a + m, a + m + 1);
        continue;
      }
      // стык с мелкой сеткой: веер с теми же точками на общей кромке, без щелей
      const ring = [],
        c = add((x0 + x1) / 2, (z0 + z1) / 2),
        edge = (on, n, f) => {
          const k = on ? n : 1;
          for (let u = 0; u < k; u++) ring.push(add(...f(u / k)));
        };
      edge(lf, qz, (t) => [x0, z0 + (z1 - z0) * t]);
      edge(dn, qx, (t) => [x0 + (x1 - x0) * t, z1]);
      edge(rt, qz, (t) => [x1, z1 - (z1 - z0) * t]);
      edge(up, qx, (t) => [x1 - (x1 - x0) * t, z0]);
      for (let u = 0; u < ring.length; u++) I.push(c, ring[u], ring[(u + 1) % ring.length]);
    }
  }
  {
    const old = P;
    P = new Float32Array(vn * 3);
    P.set(old);
    P.set(more, old.length);
  }
  const geo = new THREE.BufferGeometry();
  // Доля ровной улицы и высота снежного вала занимают два байта на вершину.
  const st = new Uint8Array(vn * 2);
  for (let i = 0; i < vn; i++) {
    const x = P[i * 3], z = P[i * 3 + 2], bank = samp(shoulder, x, z);
    st[i * 2] = 255 * samp(flatM, x, z);
    if (bank > 0.001) {
      const heave = ns((x + HALF) * 29, (z + HALF) * 29, 1), broken = ns((x + HALF) * 67, (z + HALF) * 67, 3);
      st[i * 2 + 1] = 255 * bank * (0.14 + 0.48 * heave + 0.38 * broken);
    }
  }
  geo.setAttribute('position', new THREE.BufferAttribute(P, 3));
  geo.setAttribute('aSt', new THREE.BufferAttribute(st, 2, true));
  geo.setIndex(new THREE.BufferAttribute(new Uint32Array(I), 1));
  geo.computeVertexNormals();

  // вторая карта: затемнение у стен, проталины у стволов, лес
  const Z = 2048, KZ = Z / (HALF * 2), [c3, g3] = canvas(Z), qx = (v) => (v + HALF) * KZ;
  g3.fillStyle = '#000';
  g3.fillRect(0, 0, Z, Z);
  const poly = (p) => {
    g3.beginPath();
    p.forEach((q, i) => (i ? g3.lineTo(qx(q[0]), qx(q[1])) : g3.moveTo(qx(q[0]), qx(q[1]))));
    g3.closePath();
  };
  g3.globalCompositeOperation = 'lighter';
  for (const w of D.woods) {
    g3.fillStyle = g3.shadowColor = '#0000ff';
    g3.shadowBlur = 14;
    poly(w);
    g3.fill();
  }
  for (const b of D.buildings) {
    g3.fillStyle = g3.shadowColor = '#c03000';
    g3.shadowBlur = (b.levels > 3 ? 7 : 3.4) * KZ;
    poly(b.p);
    g3.fill();
    g3.shadowBlur = 1.6 * KZ;
    g3.fill();
  }
  g3.shadowBlur = 0;
  let ready = false;
  const aux = tex(c3, { srgb: false, repeat: false });
  aux.flipY = false;
  const thaw = (x, z, R, a = 0.8) => {
    const q = g3.createRadialGradient(qx(x), qx(z), 0, qx(x), qx(z), R * KZ);
    q.addColorStop(0, `rgba(90,255,0,${a})`);
    q.addColorStop(1, 'rgba(0,0,0,0)');
    g3.fillStyle = q;
    g3.fillRect(qx(x) - R * KZ, qx(z) - R * KZ, 2 * R * KZ, 2 * R * KZ);
    if (ready) aux.needsUpdate = true;
  };

  const { mat, reflection } = pavementMaterial(scene, T, mask, aux, lite, HALF);

  // земля кусками, чтобы не рисовать то, что за спиной
  const cells = new Map(), idx = geo.index.array;
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i] * 3, k = Math.floor((P[a] + 400) / 70) * 100 + Math.floor((P[a + 2] + 400) / 70);
    let c = cells.get(k);
    if (!c) cells.set(k, c = []);
    c.push(idx[i], idx[i + 1], idx[i + 2]);
  }
  for (const c of cells.values()) {
    const g = new THREE.BufferGeometry();
    for (const n in geo.attributes) g.setAttribute(n, geo.attributes[n]);
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(c), 1));
    const box = new THREE.Box3(), v = new THREE.Vector3();
    for (const i of c) box.expandByPoint(v.fromBufferAttribute(geo.attributes.position, i));
    g.boundingBox = box;
    g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    const mesh = new THREE.Mesh(g, mat);
    mesh.receiveShadow = true;
    mesh.renderOrder = 1;
    scene.add(mesh);
  }

  vergeSnow(scene, mat, geo, lite);

  // бордюры
  const L = [];
  for (const R of D.roads) {
    if (!['service', 'residential', 'unclassified', 'secondary'].includes(R.k)) continue;
    const w = (W[R.k] || 5) / 2 + 0.12, d = dense(R.p, 1.6);
    for (let i = 0; i < d.length - 1; i++) {
      for (const s of [-1, 1]) {
        const [a, b] = [d[i], d[i + 1]],
          l = Math.hypot(b[0] - a[0], b[1] - a[1]),
          nx = -(b[1] - a[1]) / l,
          nz = (b[0] - a[0]) / l;
        const x = (a[0] + b[0]) / 2 + nx * w * s, z = (a[1] + b[1]) / 2 + nz * w * s;
        if (
          Math.hypot(x, z) > (R.k === 'secondary' ? 295 : 170) || roadAt(x + nx * s * 0.75, z + nz * s * 0.75) > 0.3 ||
          r() < 0.07
        ) continue;
        L.push(
          box(
            l * 0.985,
            0.3,
            0.15,
            x,
            r.range(-0.03, 0.015),
            z,
            '#92908a',
            0,
            -Math.atan2(b[1] - a[1], b[0] - a[0]) + r.range(-0.015, 0.015),
          ),
        );
      }
    }
  }
  if (L.length) {
    const k = new THREE.Mesh(merge(L), M.concrete);
    k.receiveShadow = true;
    scene.add(k);
  }
  return {
    height,
    roadAt,
    walkAt,
    trodAt: (x, z) => samp(trod, x, z),
    thaw,
    reflection,
    finish() {
      ready = true;
      aux.needsUpdate = true;
      return true;
    },
  };
}

// Комья снега лежат на треугольниках видимой поверхности, включая сдвиг снежного вала.
function vergeSnow(scene, mat, geo, lite) {
  const pos = geo.attributes.position.array, st = geo.attributes.aSt.array, faces = geo.index.array;
  const r = rng(5807), points = [], state = [], indices = [];
  const heap = (x, y, z, bank, radius, dirt) => {
    const start = points.length / 3,
      n = lite ? 5 : 7,
      h = radius * r.range(0.205, 0.53),
      a = r() * 6.28,
      scale = r.range(0.58, 1.17);
    // Отрицательные значения aSt.x задают цвет от грязного основания до светлого скола.
    const add = (dx, dy, dz, light) => {
      points.push(x + dx, y + dy, z + dz);
      state.push(-dirt * light, bank);
    };
    add(r.range(-0.24, 0.24) * radius, h, r.range(-0.24, 0.24) * radius, 1.);
    for (let k = 0; k < n; k++) {
      const t = a + (k + r.range(-0.17, 0.17)) * 6.283 / n, d = radius * r.range(0.78, 1.28);
      const dx = Math.cos(t) * d, dz = Math.sin(t) * d * scale;
      add(dx * 0.61, h * r.range(0.19, 0.93), dz * 0.61, r.range(0.57, 0.99));
      add(dx, -radius * 0.4, dz, 0.14);
      const i = start + 1 + k * 2, next = start + 1 + ((k + 1) % n) * 2;
      indices.push(start, next, i, i, next, next + 1, i, next + 1, i + 1);
    }
  };
  for (let i = 0; i < faces.length; i += 3) {
    const a = faces[i], b = faces[i + 1], c = faces[i + 2], x0 = pos[a * 3], z0 = pos[a * 3 + 2];
    if (Math.abs(x0) > 32 || Math.abs(z0 + 24) > 32) continue;
    const edge = (st[a * 2 + 1] + st[b * 2 + 1] + st[c * 2 + 1]) / 765;
    if (edge < 0.035) continue;
    const dx = pos[b * 3] - x0, dz = pos[b * 3 + 2] - z0, ex = pos[c * 3] - x0, ez = pos[c * 3 + 2] - z0;
    const density = (lite ? 2.1 : 7.6) * smooth(32, 13, Math.hypot(x0, z0 + 24)) * smooth(0.035, 0.3, edge);
    if (r() > Math.abs(dx * ez - dz * ex) * 0.5 * density) continue;
    const s = r(), t = (1 - s) * r(), x = x0 + dx * s + ex * t, z = z0 + dz * s + ez * t;
    const y = pos[a * 3 + 1] * (1 - s - t) + pos[b * 3 + 1] * s + pos[c * 3 + 1] * t;
    const radius = r.range(0.018, 0.046) + 0.079 * r() * r(), dirt = r.range(0.63, 1.05);
    heap(x, y - 0.005, z, edge, radius, dirt);
    for (let k = 0; k < 2; k++) {
      const angle = r.range(0, 6.28), d = radius * r.range(0.64, 1.4);
      heap(x + Math.sin(angle) * d, y - 0.006, z + Math.cos(angle) * d, edge, radius * r.range(0.35, 0.89), dirt);
    }
  }
  if (!indices.length) return;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  g.setAttribute('aSt', new THREE.Float32BufferAttribute(state, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, mat);
  mesh.receiveShadow = true;
  mesh.renderOrder = 1;
  scene.add(mesh);
  S.on((q) => {
    mesh.visible = q.win > 0;
  });
}
