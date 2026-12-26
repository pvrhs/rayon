import { canvas, lerp, normalTex, rng, smooth, tex, tileNoise } from '../core/utils.js';

export function bark() {
  // Продольные трещины коры. Высоты для карты нормалей пишем в порядке UV.
  const S = 512, r = rng(61), [c, g] = canvas(S), im = g.createImageData(S, S);
  const warp = tileNoise(S, 5, 6, 121, 0.57), chip = tileNoise(S, 26, 5, 122, 0.67);
  const ridge = tileNoise(S, 18, 5, 123, 0.61), h = new Float32Array(S * S);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const i = y * S + x, w = warp[i] - 0.5, q = chip[i] - 0.5, fleck = r() - 0.5;
      const u = (x + 31 * w + 4 * q + S) & 511;
      const a = ridge[((y >> 2) + 32) * S + u], b = ridge[(y >> 1) * S + (u * 3 & 511)];
      const furrow = 1 - smooth(0.012, 0.078, Math.abs(a + 0.12 * b + 0.06 * q - 0.55));
      const crack = furrow * smooth(0.18, 0.57, b + 0.65 * q);
      const plate = 0.41 + 0.56 * (b - 0.5) + 0.55 * q + w * 0.32 - 0.36 * crack;
      const moss = smooth(0.65, 0.88, chip[i] + w * 0.58 + fleck * 0.16);
      const value = 24 + 116 * plate + 38 * fleck;
      const pixel = i * 4;
      im.data[pixel] = value * 1.12 + 37 * moss;
      im.data[pixel + 1] = value * 0.91 + 50 * moss;
      im.data[pixel + 2] = value * 0.76 + 41 * moss;
      im.data[pixel + 3] = 255;
      h[(S - y - 1) * S + x] = plate + 0.12 * fleck;
    }
  }
  g.putImageData(im, 0, 0);
  const [paper, p] = canvas(256, 1024), birch = p.createImageData(256, 1024);
  for (let i = 0; i < S * S; i++) {
    const lum = 182 + (chip[i] - 0.5) * 112 + (warp[i] - 0.5) * 58 + 28 * (r() - 0.5);
    const pixel = i * 4;
    birch.data[pixel] = lum;
    birch.data[pixel + 1] = lum - 4;
    birch.data[pixel + 2] = lum - 12;
    birch.data[pixel + 3] = 255;
  }
  p.putImageData(birch, 0, 0);
  for (let i = 0; i < 980; i++) {
    const x = r() * 256, y = r() * 1024, len = r.range(2, 28);
    p.fillStyle = i % 4 ? 'rgba(255,244,218,.31)' : 'rgba(44,34,29,.83)';
    p.beginPath();
    p.ellipse(x, y, len, r.range(0.35, 1.9), r.range(-0.09, 0.09), 0, 7);
    p.fill();
  }
  for (let i = 0; i < 32; i++) {
    const x = r() * 256, y = r() * 1024, w = r.range(8, 24), h = r.range(5, 21);
    for (let j = 0; j < 42; j++) {
      const t = r.range(-1, 1);
      p.fillStyle = j % 4 ? 'rgba(36,30,27,.72)' : 'rgba(79,60,46,.55)';
      p.fillRect(x + t * w, y + t * t * h + r.range(-0.3, 0.64) * h, r.range(1, 8), r.range(0.6, 4));
    }
  }
  return { dark: tex(c), birch: tex(paper), nrm: normalTex(h, S, 2.5) };
}

export function twigs() {
  // Место крепления к несущей ветке совпадает с UV (0.5, 1).
  const S = 512, [c, g] = canvas(S), r = rng(71);
  g.lineCap = 'round';
  const grow = (x, y, a, len, w, depth) => {
    const n = Math.ceil(len / 31), l = len / n;
    let side = r.sign();
    for (let i = 0; i < n; i++) {
      const step = l * r.range(0.74, 1.19);
      const nx = x + Math.cos(a) * step, ny = y + Math.sin(a) * step, d = Math.max(1.09, w * (1 - i / n * 0.84));
      if (nx < 5 || nx > S - 5 || ny > S - 6 || ny < 0) break;
      g.lineWidth = d;
      g.strokeStyle = r.pick(['#48312a', '#392a25', '#4b3b32', '#342621']);
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(nx, ny);
      g.stroke();
      if (d > 2 && r() < 0.58 && Math.abs(Math.cos(a)) > 0.28) {
        const off = d * 0.48 * Math.sign(Math.cos(a));
        g.lineWidth = d * 0.43;
        g.strokeStyle = 'rgba(218,222,228,.89)';
        g.beginPath();
        g.moveTo(x + off, y - 0.8);
        g.lineTo(lerp(x, nx, 0.76) + off, lerp(y, ny, 0.76) - 0.8);
        g.stroke();
      }
      x = nx;
      y = ny;
      a += (Math.PI / 2 - a) * 0.065 + r.range(-0.33, 0.33);
      if (depth && i > 0 && i < n - 1 && (r() < (depth > 1 ? 0.81 : 0.54))) {
        side *= -1;
        grow(x, y, a + side * r.range(0.4, 1.03), len * r.range(0.22, 0.52), d * 0.76, depth - 1);
      }
    }
    g.fillStyle = '#533925';
    g.beginPath();
    g.ellipse(x, y, 2.7, 1.55, a, 0, 7);
    g.fill();
  };
  grow(256, 0, 1.63, 469, 5.2, 2);
  return tex(c, { repeat: false });
}

// Сухой и заснеженный варианты хвои меняем вместе с сезоном.
function needleMaps(c, points, r) {
  const [frost, g] = canvas(c.width, c.height);
  g.drawImage(c, 0, 0);
  g.globalCompositeOperation = 'source-atop';
  for (const [x, y, a, s] of points) {
    for (let j = 0; j < 10; j++) {
      const t = r.range(-1, 1) * s, dx = Math.cos(a) * t, dy = Math.sin(a) * t;
      g.fillStyle = j < 5
        ? 'rgba(117,134,148,.44)'
        : r.pick(['rgba(206,216,224,.68)', 'rgba(179,187,198,.48)', 'rgba(228,231,236,.86)']);
      g.beginPath();
      g.ellipse(x + dx, y + dy + r.range(-3, 3) + (j < 5 ? 2 : 0), r.range(0.95, 4.7), r.range(0.6, 2.86), a, 0, 7);
      g.fill();
    }
  }
  return { dry: tex(c, { repeat: false }), frost: tex(frost, { repeat: false }) };
}

export function spruce() {
  const W = 512, H = 256, [c, g] = canvas(W, H), r = rng(81), snow = [];
  g.lineCap = 'round';
  const spray = (x, y, a, len, side) => {
    const s = r.range(0.82, 1.12);
    for (let d = 0; d < len; d += 1.9) {
      const t = d / len, px = x + Math.cos(a) * d, py = y + Math.sin(a) * d;
      const l = r.range(6, 14) * s * (1 - 0.5 * t ** 4);
      for (const k of [-1, 1]) {
        const b = a + k * r.range(0.32, 1.18), v = r.range(0.64, 1.34) * l;
        g.strokeStyle = r.pick(['#161f1c', '#233129', '#344837', '#3e503f', '#1d2924', '#273c33']);
        g.lineWidth = r.range(1.5, 2.8);
        g.beginPath();
        g.moveTo(px, py);
        g.lineTo(px + Math.cos(b) * v, py + Math.sin(b) * v);
        g.stroke();
      }
      if (side && t > 0.12 && t < 0.82 && d % 13 < 2 && r() < 0.147) snow.push([px, py, a, r.range(3, 12)]);
    }
  };
  for (const k of [-1, 1]) {
    for (let i = 0; i < 39; i++) {
      const t = (i + r()) / 39, x = 5 + t * 466, y = H / 2 + r.range(-3, 3);
      if (i > 3 && r() < 0.1) continue;
      const a = k * r.range(0.59, 1.4), L = (1 - t ** 1.8 * 0.84) * r.range(69, 123);
      spray(x, y, a, L, k);
      if (L > 44) spray(x + Math.cos(a) * L * 0.42, y + Math.sin(a) * L * 0.42, a * 0.58, L * 0.51, k);
    }
  }
  spray(2, H / 2, 0, W - 15, 0);
  for (let x = 26; x < W - 20; x += r.range(9, 41)) snow.push([x, H / 2 + r.range(-5, 5), 0.04, r.range(4, 16)]);
  return needleMaps(c, snow, r);
}

export function pine() {
  const S = 512, [c, g] = canvas(S), r = rng(111), snow = [];
  for (let i = 0; i < 95; i++) {
    const a = r() * 6.28, q = Math.sqrt(r()) * 190, x = 256 + Math.cos(a) * q, y = 256 + Math.sin(a) * q * 0.72;
    g.strokeStyle = 'rgba(58,44,34,.9)';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(256, 330);
    g.lineTo(x, y);
    g.stroke();
    if (r() < 0.63) snow.push([x, y - 10, r.range(-0.41, 0.41), r.range(8, 24)]);
    for (let k = 0; k < 44; k++) {
      const b = r() * 6.28, l = r.range(16, 44);
      g.strokeStyle = r.pick(['#26302a', '#2f3b30', '#36432f', '#1f2822', '#414c3a']);
      g.lineWidth = r.range(1.2, 2.4);
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + Math.cos(b) * l, y + Math.sin(b) * l * 0.8);
      g.stroke();
    }
  }
  return needleMaps(c, snow, r);
}
