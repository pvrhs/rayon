import { TOON } from '../render/comic-style.js';
import * as THREE from 'three';
import { S } from '../core/seasons.js';
import { EXTRA } from '../core/config.js';
import { relief } from './terrain.js';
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
      for (const o of lanes) {
        for (let k = 0; k < 3; k++) {
          for (const s of [-0.75, 0.75]) {
            line(d, r.range(0.35, 0.62), w > 8 ? '#0000a0' : '#000066', o + s + r.range(-0.3, 0.3), 0.14);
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
  let vn = m * m; // у лестниц сетка гуще
  const nq = A.slice(1).map((v, i) => Math.ceil((v - A[i]) / 0.42)),
    fineC = new Uint8Array((m - 1) * (m - 1)),
    isF = (i, j) => i >= 0 && j >= 0 && i < m - 1 && j < m - 1 && fineC[j * (m - 1) + i] === 1,
    add = (x, z) => {
      more.push(x, height(x, z), z);
      return vn++;
    };
  for (let j = 0; j < m - 1; j++) {
    for (let i = 0; i < m - 1; i++) {
      fineC[j * (m - 1) + i] = relief.near((A[i] + A[i + 1]) / 2, (A[j] + A[j + 1]) / 2) > 3.2 ? 0 : 1;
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
  geo.setAttribute('position', new THREE.BufferAttribute(P, 3));
  {
    const st = new Float32Array(vn);
    for (let i = 0; i < vn; i++) st[i] = samp(flatM, P[i * 3], P[i * 3 + 2]);
    geo.setAttribute('aSt', new THREE.BufferAttribute(st, 1));
  }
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
  const thaw = (x, z, R, a = 0.8) => {
    const q = g3.createRadialGradient(qx(x), qx(z), 0, qx(x), qx(z), R * KZ);
    q.addColorStop(0, `rgba(90,255,0,${a})`);
    q.addColorStop(1, 'rgba(0,0,0,0)');
    g3.fillStyle = q;
    g3.fillRect(qx(x) - R * KZ, qx(z) - R * KZ, 2 * R * KZ, 2 * R * KZ);
  };
  const aux = tex(c3, { srgb: false, repeat: false });
  aux.flipY = false;

  const mat = new THREE.MeshStandardMaterial({ roughness: 1 });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, {
      tM: { value: mask },
      tX: { value: aux },
      tN: { value: T.noise },
      tS: { value: T.snow.map },
      tSn: { value: T.snow.nrm },
      tG: { value: T.grass.map },
      tGn: { value: T.grass.nrm },
      tAs: { value: T.asphalt.map },
      tAn: { value: T.asphalt.nrm },
      tD: { value: T.wear },
      tP: { value: T.paver },
      tL: { value: T.lawn },
      uWin: S.win,
      uGreen: S.green,
      uTint: S.tint,
      uFall: S.fall,
      uBloom: S.bloom,
    });
    s.vertexShader = 'attribute float aSt; varying float vSt; varying vec3 vW;\n' +
      s.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\nvW = position; vSt = aSt;').replace(
        '#include <beginnormal_vertex>',
        '#include <beginnormal_vertex>\nobjectNormal = normalize(objectNormal + vec3(eAt(position.xz - vec2(.7, 0.)) - eAt(position.xz + vec2(.7, 0.)), 0., eAt(position.xz - vec2(0., .7)) - eAt(position.xz + vec2(0., .7))) / 1.4);',
      );
    s.fragmentShader =
      `varying vec3 vW; varying float vSt; uniform highp sampler2D tE; uniform sampler2D tM, tX, tN, tS, tSn, tG, tGn, tAs, tAn, tD, tP, tL; uniform float uWin, uGreen, uFall, uBloom; uniform vec3 uTint; vec3 gN; float gR;\n#define TG(t, k) textureGrad(t, w * (k), dwx * (k), dwy * (k))\n#define TR(t, r, k) textureGrad(t, r * w * (k), r * dwx * (k), r * dwy * (k))\n` +
      s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
        if (texture2D(tE, vW.xz / 620. + .5).g < 0.) discard;
        vec2 w = vW.xz, dwx = dFdx(w), dwy = dFdy(w), mu = (w + ${HALF}.) / ${HALF * 2}.;
        vec4 m = texture2D(tM, mu); vec3 ax = texture2D(tX, mu).rgb;
        float n0 = texture2D(tN, w * .011).r, n1 = texture2D(tN, w * .06).g, n2 = texture2D(tN, w * .31).b, n3 = texture2D(tN, w * 1.7).a;
        float jag = ((n2 - .5) * .55 + (n3 - .5) * .35) * mix(.12, 1., uWin);
        float road = smoothstep(.36, .62, m.r + jag * .7);
        float walk = smoothstep(mix(.2, .16, uWin), mix(.3, .5, uWin), m.g + jag * .32) * (1. - road);
        float rut = smoothstep(.12, .5, m.b + jag * .5 + (n1 - .5) * .25) * step(.3, m.r);
        mat2 ro = mat2(.8, .6, -.6, .8); vec3 oldK = vec3(.1); bool paved = m.r + m.g > .02; // асфальт считаем только там, где он есть, снег только зимой: на каждый пиксель выходит втрое меньше чтений
        vec3 snow = vec3(.8); if (uWin > 0.) { snow = mix(TG(tS, 1. / 4.1).rgb, TR(tS, ro, 1. / 6.7).rgb, smoothstep(.4, .6, n1)); snow *= mix(.80, 1.04, n0) * mix(.9, 1.05, n1); }
        vec3 gr = texture2D(tG, w / 2.3).rgb * mix(.7, 1.25, n1);
        gr = mix(gr, gr * vec3(.72, .60, .48), ax.b * .7);
        if (uGreen > 0.) { vec3 g1 = texture2D(tL, w / 1.9).rgb, g2 = texture2D(tL, ro * w / 3.7).rgb; vec3 lv = mix(g1, g2, smoothstep(.35, .65, n2)) * uTint * 1.62 * mix(.72, 1.16, n0) * mix(.8, 1.12, n1); lv = mix(vec3(dot(lv, vec3(.3, .55, .15))) * vec3(1.06, 1., .72), lv, .7); lv = mix(lv, lv * vec3(1.32, 1.1, .8), smoothstep(.5, .72, n0 * .45 + n2 * .55) * .6);
          float worn = smoothstep(.60, .74, n1 * .6 + n2 * .4); lv = mix(lv, gr * vec3(1.15, 1.02, .85), worn * .55);
          gr = mix(gr, lv, uGreen * mix(1., .6, ax.b) * smoothstep(.10, .32, n1 * .55 + n2 * .45)); }
        float fl = smoothstep(.72, .80, n3 * .55 + n2 * .45) * uBloom * (1. - ax.b) * smoothstep(.45, .6, n1); vec2 cell = floor(w * 7.); float hs = fract(sin(dot(cell, vec2(12.98, 78.23))) * 4375.5); gr = mix(gr, mix(vec3(.75, .62, .08), vec3(.7, .7, .66), step(.5, fract(hs * 7.))), fl * step(.62, hs) * step(length(fract(w * 7.) - .5), .3));
        vec2 lw = w * 9. + n2 * 2.; vec2 lc = floor(lw); float lh = fract(sin(dot(lc, vec2(41.3, 17.9))) * 9631.7); float lea = step(1. - uFall * (.16 + .75 * smoothstep(.05, .5, ax.g) + .3 * ax.b + .25 * smoothstep(.55, .75, n1)), lh) * step(length((fract(lw) - .5) * vec2(1., 1.5)), .46);
        vec3 leafC = mix(vec3(.50, .29, .05), vec3(.36, .12, .03), fract(lh * 13.)) * mix(.6, 1.1, fract(lh * 31.));
        float cover = ${EXTRA.snowCover.toFixed(2)};
        float bare = smoothstep(.0, .10, (n0 * .3 + n1 * .5 + n2 * .28 + n3 * .10) - mix(.42, .86, cover) + ax.g * .42 + ax.r * .22 + ax.b * .05); bare = mix(1., bare, uWin);
        vec3 land = mix(snow, gr, bare);
        vec3 as = vec3(.2), rd = vec3(.1), wk = land; float icy = 0., puddle = 0.; if (paved) { as = TG(tAs, 1. / 2.4).rgb;
        vec3 slush = mix(snow * vec3(.50, .465, .425), snow * vec3(.72, .70, .68), smoothstep(.45, .7, n2 * .6 + n1 * .5));
        slush = mix(as * mix(vec3(.80, .78, .74), vec3(.95), n1), slush, uWin); icy = smoothstep(.50, .62, n1 * .55 + n2 * .35 + n3 * .15);
        rd = mix(slush, as * .62, max(rut, icy * .85));
        puddle = smoothstep(.62, .70, textureGrad(tN, w * .045 + .3, dwx * .045, dwy * .045).r * .75 + n2 * .25 + rut * .06) * road * mix(uFall * .8, 1., uWin);
        // без снега: щебень, трещины, карты ремонта, масло; двор бурый и мятый, большая улица ровная и тёмная
        if (uWin < 1.) { vec3 dm = TR(tD, mat2(.93, .37, -.37, .93), 1. / 22.).rgb; vec3 as2 = mix(as, TR(tAs, ro, 1. / 2.9).rgb, smoothstep(.4, .6, n2)); as2 = mix(vec3(.098, .093, .087), as2, .62);
        float yd = 1. - vSt, crk = dm.r * mix(.35, 1., yd), pat = smoothstep(.1, .3, dm.g) * mix(.35, 1., yd);
        vec3 old = as2 * mix(vec3(1.02, 1.01, .99), vec3(1.62, 1.44, 1.22), yd) * mix(.88, 1.1, n0) * mix(.93, 1.05, n1);
        old = mix(old, old * mix(vec3(.62, .64, .68), vec3(.86, .87, .9), dm.g), pat); old *= 1. - .3 * dm.b;
        old = mix(old, vec3(.155, .138, .112) * mix(.8, 1.1, n3), yd * .5 * smoothstep(.5, .72, n2 * .5 + n1 * .5) * (1. - pat)); // пыль и песок
        float pvK = step(.9, m.g / max(.01, m.r)) * step(.3, m.r); if (pvK > 0.) { crk = 0.; old = TR(tP, mat2(.948, -.318, .318, .948), 1. / 2.4).rgb * mix(.44, .6, n0) * mix(.85, 1.08, n1) * vec3(1.05, 1., .93); }
        old *= mix(1., .87, smoothstep(.2, .6, m.b)); old *= 1. - .72 * smoothstep(.12, .6, crk);
        rd = mix(old, rd, uWin); oldK = old; }
        rd = mix(rd, vec3(.045, .045, .046), puddle * .9);
        wk = mix(mix(as * .85, slush, smoothstep(.40, .6, n1 * .6 + n2 * .4)), gr * .8, bare * .25 + .1);
        float pav = step(.3, m.r); vec3 dirt = mix(vec3(.205, .142, .088), as * vec3(1.55, 1.12, .74), .3) * mix(.72, 1.18, n2) * mix(.85, 1.12, n1) * mix(.8, 1.12, n3); dirt *= 1. - .45 * smoothstep(.62, .74, n1 * .7 + n2 * .3) * uFall; wk = mix(mix(dirt, oldK, pav), wk, uWin); }
        vec3 c = mix(mix(land, wk, walk), rd, road); c = mix(c, leafC, lea * (1. - puddle) * mix(1., .45, road) * step(uWin, .5));
        c *= 1. - .5 * smoothstep(0., 1.2, ax.r + ax.b * .35);
        diffuseColor.rgb = c;
        rut *= uWin; icy = mix(.25, icy, uWin); float hard = max(road * max(max(rut, icy), 1. - uWin), walk * .5);
        gN = vec3(0., 0., 1.);${
            TOON ? '' : `
        vec3 nS = uWin > 0. ? TG(tSn, 1. / 4.1).xyz * 2. - 1. : gN, nG = texture2D(tGn, w / 2.3).xyz * 2. - 1., nA = paved ? TG(tAn, 1. / 2.4).xyz * 2. - 1. : gN;
        gN = mix(mix(nS, nG, bare * (1. - road)), nA * vec3(.6, .6, 1.), hard) * (1. - puddle * .96);`
          }
        gR = mix(mix(.95, .62, hard), .06, puddle) - .22 * rut * road * (1. - puddle);`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          '#include <roughnessmap_fragment>\nroughnessFactor = clamp(gR, .05, 1.);',
        )
        .replace(
          '#include <normal_fragment_maps>',
          'normal = normalize(normal + (viewMatrix * vec4(gN.x, 0., gN.y, 0.)).xyz * .85);',
        );
  };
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
  return { height, roadAt, walkAt, trodAt: (x, z) => samp(trod, x, z), thaw, finish: () => (aux.needsUpdate = true) };
}
