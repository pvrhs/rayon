import { canvas, clamp, normalTex, rng, smooth, tex, tileNoise } from '../core/utils.js';

// Наст и вмёрзшая грязь. Карта нормалей и цвет используют одну сетку высот.
export function snow() {
  const S = 1024, r = rng(5), crust = tileNoise(S, 6, 6, 21, 0.62), clod = tileNoise(S, 36, 4, 22, 0.7);
  const silt = tileNoise(S, 12, 5, 23, 0.62), grain = tileNoise(S, 173, 3, 24, 0.76), h = new Float32Array(S * S);
  for (let i = 0; i < h.length; i++) {
    const chips = smooth(0.43, 0.73, clod[i] + grain[i] * 0.12);
    h[i] = crust[i] * 0.82 + clod[i] * 0.24 + chips * 0.085 + grain[i] * 0.055 + r() * 0.012;
  }
  const [c, g] = canvas(S), im = g.createImageData(S, S);
  for (let i = 0; i < h.length; i++) {
    const soil = smooth(0.47, 0.77, silt[i] + (grain[i] - 0.5) * 0.32 + (0.57 - h[i]) * 0.36);
    const pit = smooth(0.58, 0.36, h[i]), grit = smooth(0.58, 0.84, grain[i] + r() * 0.14);
    const v = 204 + (h[i] - 0.62) * 112 + (grain[i] - 0.5) * 41 - pit * 26 - soil * (31 + grit * 60) + r.range(-5, 5);
    const j = i * 4;
    im.data[j] = v + soil * 6;
    im.data[j + 1] = v - soil;
    im.data[j + 2] = v + 3 - soil * 12;
    im.data[j + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  for (let i = 0; i < 620; i++) {
    const x = r() * S, y = r() * S, l = r() < 0.08 ? r.range(8, 24) : r.range(1, 4);
    g.strokeStyle = r.pick(['rgba(51,42,37,0.58)', 'rgba(107,80,54,0.54)', 'rgba(55,50,45,0.4)']);
    g.lineWidth = r.range(0.6, 2.2);
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + l * r.sign(), y + r.range(-l, l));
    g.stroke();
  }
  // В альфе храним высоту наста, по ней на дороге образуются островки снежной каши.
  const map = tex(c), nrm = normalTex(h, S, 4.1);
  map.flipY = false;
  const data = nrm.image.data;
  for (let i = 0; i < h.length; i++) data[i * 4 + 3] = 255 * clamp((h[i] - 0.61) * 1.65 + 0.5, 0, 1);
  return { map, nrm };
}

// Следы занимают свободный канал карты нормалей асфальта. Шейдер читает их с шагом в 8 м
// только на земле, поэтому на заснеженных машинах и крышах отпечатков нет.
function bootTrails(data, size) {
  const r = rng(336), scale = size / 8;
  for (let i = 3; i < data.length; i += 4) data[i] = 128;
  const stamp = (cx, cy, angle, side, length, depth) => {
    const c = Math.cos(angle), s = Math.sin(angle), R = Math.ceil(length * scale * 0.7);
    for (let y = -R; y <= R; y++) {
      for (let x = -R; x <= R; x++) {
        const v = (s * x + c * y) / (length * scale), u = side * (c * x - s * y) / (length * scale);
        if (Math.abs(u) > 0.3 || Math.abs(v) > 0.61) continue;
        const toe = Math.hypot((u - 0.012) / 0.192, (v - 0.185) / 0.321);
        const heel = Math.hypot(u / 0.164, (v + 0.334) / 0.178);
        const sole = Math.min(toe, heel, Math.max(Math.abs(u + 0.024) / 0.123, Math.abs(v + 0.105) / 0.235));
        const d = sole + r.range(-0.085, 0.085), lip = smooth(0.83, 1.07, d) * smooth(1.33, 1.12, d);
        if (d >= 1.33) continue;
        const tread = smooth(-0.15, 0.55, Math.cos((v + Math.abs(u) * 0.44) * 74)) * smooth(0.93, 0.64, d);
        const pressed = smooth(1.05, 0.83, d) * (0.79 + r() * 0.21 - 0.36 * tread);
        const i = ((((cy + y + size) % size) * size + (cx + x + size) % size) * 4) + 3;
        data[i] = clamp(data[i] + depth * (lip * r.range(36, 87) - pressed * 122), 0, 255);
      }
    }
  };
  for (
    const [offset, angle, stride] of [[2.03, 0.04, 0.58], [3.09, -0.12, 0.68], [6.8, 0.06, 0.62], [1.32, 1.24, 0.55]]
  ) {
    const length = r.range(0.257, 0.304), side = r.sign();
    for (let d = r() * stride, step = 0; d < 8; d += stride * r.range(0.91, 1.08), step++) {
      const foot = step % 2 ? side : -side, lane = offset + foot * r.range(0.073, 0.126) + Math.sin(d * 1.65) * 0.08;
      const x = angle > 1 ? d : lane + d * Math.sin(angle), y = angle > 1 ? lane + d * Math.cos(angle) : d;
      stamp(
        Math.round(x * scale),
        Math.round(y * scale),
        angle + foot * r.range(0.01, 0.19),
        foot,
        length,
        r.range(0.46, 1),
      );
    }
  }
}

export function asphalt() {
  const S = 1024,
    [c, g] = canvas(S),
    r = rng(33),
    fine = tileNoise(S, 148, 3, 31, 0.75),
    bed = tileNoise(S, 15, 5, 32, 0.64);
  // Повторяем крайние камни на противоположном краю, чтобы не было швов.
  const points = Array.from({ length: 6 }, () => [0, 0]);
  g.fillStyle = '#303030';
  g.fillRect(0, 0, S, S);
  for (let i = 0; i < 50000; i++) {
    const x = r() * S, y = r() * S, a = 0.84 + r() * r() * 4.5, b = a * r.range(0.45, 1);
    const value = r.range(52, 136) + (r() < 0.035 ? 58 : 0), ca = r() * 6.28, u = Math.cos(ca), v = Math.sin(ca);
    for (let j = 0; j < 6; j++) {
      const k = j * Math.PI / 3, dx = Math.cos(k) * a * r.range(0.62, 1.15), dy = Math.sin(k) * b * r.range(0.6, 1.1);
      points[j][0] = dx * u - dy * v;
      points[j][1] = dx * v + dy * u;
    }
    g.fillStyle = `rgb(${value | 0},0,0)`;
    for (const dx of x < 7 ? [0, S] : x > S - 7 ? [0, -S] : [0]) {
      for (
        const dy of y < 7 ? [0, S] : y > S - 7 ? [0, -S] : [0]
      ) {
        g.beginPath();
        for (const p of points) g.lineTo(x + dx + p[0], y + dy + p[1]);
        g.closePath();
        g.fill();
      }
    }
  }
  const im = g.getImageData(0, 0, S, S), d = im.data, h = new Float32Array(S * S);
  for (let i = 0; i < h.length; i++) {
    const j = 4 * i, stone = d[j], tone = (bed[i] - 0.5) * 41 + (fine[i] - 0.5) * 54 + r.range(-14, 14);
    const v = 18 + stone * 0.79 + tone, warm = (bed[i] - 0.4) * 15 + r.range(-3, 3);
    h[i] = stone / 255 * 0.46 + fine[i] * 0.27 + bed[i] * 0.5 + r() * 0.045;
    d[j] = v + warm;
    d[j + 1] = v;
    d[j + 2] = v - warm;
  }
  g.putImageData(im, 0, 0);
  const map = tex(c, { aniso: 16 }), nrm = normalTex(h, S, 2.3);
  map.flipY = false;
  bootTrails(nrm.image.data, S);
  return { map, nrm };
}
