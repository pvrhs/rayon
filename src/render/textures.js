import { asset } from '../core/assets.js';
import { asphalt, snow } from './pavement.js';
import { bark, pine, spruce, twigs } from './foliage.js';
import * as THREE from 'three';
import { canvas, clamp, dataTex, halve, normalTex, rng, smooth, tex, tileNoise } from '../core/utils.js';

// каменная крошка: тысячи мелких камней на растворе
function pebble() {
  const S = 1024, [c, g] = canvas(S), r = rng(11);
  g.fillStyle = '#8e8776';
  g.fillRect(0, 0, S, S);
  const tones = [
    '#b9ae9a',
    '#a79c89',
    '#c9c1b0',
    '#948a79',
    '#d8d2c4',
    '#857d70',
    '#ada08c',
    '#bfb7a8',
    '#786f63',
    '#b5ab9c',
  ];
  for (let i = 0; i < 21000; i++) {
    const x = r() * S, y = r() * S, a = r.range(2.2, 5.4), b = a * r.range(0.6, 1), t = r() * 3.14;
    for (const dx of x < 8 ? [0, S] : x > S - 8 ? [0, -S] : [0]) {
      for (
        const dy of y < 8 ? [0, S] : y > S - 8 ? [0, -S] : [0]
      ) {
        g.fillStyle = 'rgba(52,47,40,.5)';
        g.beginPath();
        g.ellipse(x + dx + 0.6, y + dy + 1.1, a, b, t, 0, 7);
        g.fill();
        g.fillStyle = r.pick(tones);
        g.beginPath();
        g.ellipse(x + dx, y + dy, a * 0.9, b * 0.9, t, 0, 7);
        g.fill();
      }
    }
  }
  const d = g.getImageData(0, 0, S, S).data, h = new Float32Array(S * S);
  for (let i = 0; i < h.length; i++) h[i] = d[i * 4] / 255;
  return { map: tex(c), nrm: normalTex(h, S, 2.2) };
}

function fromHeight(S, fn, strength, h) {
  const [c, g] = canvas(S), im = g.createImageData(S, S);
  for (let i = 0; i < S * S; i++) {
    const v = fn(i);
    im.data[i * 4] = v[0];
    im.data[i * 4 + 1] = v[1];
    im.data[i * 4 + 2] = v[2];
    im.data[i * 4 + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  return { c, g, map: null, nrm: normalTex(h, S, strength) };
}

// старый слежавшийся снег: ноздреватый, с сором и следами
function wear() {
  const S = 2048, [c, g] = canvas(S), r = rng(35), P = S / 22;
  g.fillStyle = '#000';
  g.fillRect(0, 0, S, S);
  g.globalCompositeOperation = 'lighter';
  g.lineCap = g.lineJoin = 'round';
  const wrap = (f) => {
    for (const x of [-S, 0, S]) {
      for (const y of [-S, 0, S]) {
        g.save();
        g.translate(x, y);
        f();
        g.restore();
      }
    }
  };
  // ремонт картами: ровные прямоугольники, край промазан битумом
  for (let i = 0; i < 9; i++) {
    const x = r() * S,
      y = r() * S,
      w = r.range(0.7, 3) * P,
      h = r.range(0.6, 1.9) * P,
      a = r.pick([0, 0, 0.04, -0.05, 1.57]),
      v = r.range(110, 235) | 0,
      e = Array.from({ length: 4 }, () => r.range(-5, 5));
    wrap(() => {
      g.translate(x, y);
      g.rotate(a);
      const q = () => {
        g.beginPath();
        g.moveTo(-w / 2 + e[0], -h / 2);
        g.lineTo(w / 2, -h / 2 + e[1]);
        g.lineTo(w / 2 + e[2], h / 2);
        g.lineTo(-w / 2, h / 2 + e[3]);
        g.closePath();
      };
      q();
      g.fillStyle = `rgb(0,${v},0)`;
      g.fill();
      g.strokeStyle = 'rgba(150,0,0,.8)';
      g.lineWidth = 5;
      g.stroke();
    });
  }
  const crack = (x, y, a, n, w, br) => {
    const L = [[x, y]];
    for (let k = 0; k < n; k++) {
      a += r.range(-0.42, 0.42);
      x += Math.cos(a) * r.range(9, 20);
      y += Math.sin(a) * r.range(9, 20);
      L.push([x, y]);
      if (br && r() < 0.11) crack(x, y, a + r.sign() * r.range(0.6, 1.4), n * r.range(0.15, 0.4) | 0, w * 0.6, br - 1);
    }
    wrap(() => {
      for (let k = 1; k < L.length; k++) {
        g.strokeStyle = `rgba(255,0,0,${0.55 + 0.4 * Math.sin(k * 1.7) ** 2})`;
        g.lineWidth = w * (0.6 + 0.5 * Math.sin(k * 0.9 + x) ** 2);
        g.beginPath();
        g.moveTo(...L[k - 1]);
        g.lineTo(...L[k]);
        g.stroke();
      }
    });
  };
  for (let i = 0; i < 13; i++) crack(r() * S, r() * S, r() * 6.28, r.range(30, 95) | 0, r.range(1.6, 3.4), 2);
  // «крокодилова кожа»
  for (let i = 0; i < 6; i++) {
    const cx = r() * S,
      cy = r() * S,
      R = r.range(0.6, 1.5) * P,
      pts = Array.from({ length: 90 }, () => {
        const a = r() * 6.28, l = Math.sqrt(r()) * R;
        return [cx + Math.cos(a) * l, cy + Math.sin(a) * l * 0.7];
      });
    wrap(() => {
      for (const p of pts) {
        const n = pts.map((q) => [Math.hypot(q[0] - p[0], q[1] - p[1]), q]).sort((a, b) => a[0] - b[0]).slice(1, 4);
        for (const [l, q] of n) {
          g.strokeStyle = 'rgba(200,0,0,.5)';
          g.lineWidth = 1.7;
          g.beginPath();
          g.moveTo(...p);
          g.lineTo((p[0] + q[0]) / 2 + Math.sin(l) * 4, (p[1] + q[1]) / 2 + Math.cos(l) * 4);
          g.lineTo(...q);
          g.stroke();
        }
      }
    });
  }
  const blob = (x, y, R, a) =>
    wrap(() => {
      const q = g.createRadialGradient(x, y, 0, x, y, R);
      q.addColorStop(0, `rgba(0,0,255,${a})`);
      q.addColorStop(0.6, `rgba(0,0,255,${a * 0.5})`);
      q.addColorStop(1, 'rgba(0,0,255,0)');
      g.fillStyle = q;
      g.fillRect(x - R, y - R, R * 2, R * 2);
    });
  for (let i = 0; i < 26; i++) {
    const x = r() * S, y = r() * S;
    for (let k = 0; k < 7; k++) blob(x + r.range(-26, 26), y + r.range(-26, 26), r.range(6, 40), r.range(0.1, 0.4));
  }
  for (let i = 0; i < 240; i++) blob(r() * S, r() * S, r.range(3, 9), 0.7);
  return tex(c, { srgb: false, aniso: 16 });
}

// тротуарная плита 60×30 вразбежку, швы с песком и мхом. Тайл 2,4 м, в альфе высота
function paver() {
  const S = 1024,
    [c, g] = canvas(S),
    r = rng(37),
    n = tileNoise(S, 5, 5, 38),
    f = tileNoise(S, 150, 2, 39, 0.8),
    bw = S / 4,
    bh = S / 8;
  g.fillStyle = '#4b463b';
  g.fillRect(0, 0, S, S);
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = r.pick(['#5d5746', '#3d4a2a', '#4d5c33', '#352f27', '#6a6453']);
    g.fillRect(r() * S, r() * S, r.range(2, 7), r.range(2, 5));
  }
  for (let y = 0; y < 8; y++) {
    for (let x = -1; x < 4; x++) {
      const q = rng(((x + 4) % 4) * 17 + y * 91 + 5),
        v = 128 + (q() - 0.5) * 30,
        w = (q() - 0.5) * 8,
        o = (y % 2) * bw * 0.5,
        z = 2.6 + q() * 2.2;
      g.fillStyle = `rgb(${v + w | 0},${v | 0},${v * 0.95 - w | 0})`;
      g.beginPath();
      g.roundRect(x * bw + o + z, y * bh + z, bw - z * 2, bh - z * 2, 5 + q() * 6);
      g.fill();
      if (x === -1) continue;
      if (q() < 0.2) {
        g.strokeStyle = 'rgba(50,46,40,.85)';
        g.lineWidth = 1.6;
        const a = x * bw + o + bw * q();
        g.beginPath();
        g.moveTo(a, y * bh + 3);
        g.lineTo(a + (q() - 0.5) * 60, y * bh + bh * 0.5);
        g.lineTo(a + (q() - 0.5) * 90, y * bh + bh - 3);
        g.stroke();
      }
    }
  }
  const im = g.getImageData(0, 0, S, S), d = im.data;
  for (let i = 0; i < S * S; i++) {
    const k = 1 + (n[i] - 0.5) * 0.5 + (f[i] - 0.5) * 0.42;
    d[i * 4] *= k;
    d[i * 4 + 1] *= k;
    d[i * 4 + 2] *= k;
  }
  g.putImageData(im, 0, 0);
  return tex(c, { aniso: 16 });
}

// живая трава: стебли, клевер, прошлогодняя подстилка
function lawnTex() {
  const S = 1024, [c, g] = canvas(S), r = rng(103);
  g.fillStyle = '#2c2f1a';
  g.fillRect(0, 0, S, S);
  for (let i = 0; i < 1500; i++) {
    g.fillStyle = r.pick(['rgba(74,62,40,.5)', 'rgba(52,44,28,.5)', 'rgba(94,82,54,.4)']);
    g.beginPath();
    g.ellipse(r() * S, r() * S, r.range(3, 14), r.range(2, 8), r() * 3, 0, 7);
    g.fill();
  }
  const col = ['#3f5224', '#4d642c', '#5b7434', '#33451e', '#6c8440', '#46592a', '#7b8f4c', '#2c3c1a', '#8a8f58'];
  for (let i = 0; i < 34000; i++) {
    const x = r() * S, y = r() * S, a = -1.57 + r.range(-1.5, 1.5), l = r.range(7, 25);
    g.globalAlpha = r.range(0.45, 0.95);
    g.strokeStyle = r.pick(col);
    g.lineWidth = r.range(0.8, 2);
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(
      x + Math.cos(a) * l * 0.4,
      y + Math.sin(a) * l * 0.6,
      x + Math.cos(a) * l + r.range(-4, 4),
      y + Math.sin(a) * l,
    );
    g.stroke();
  }
  g.globalAlpha = 1;
  for (let i = 0; i < 26; i++) {
    const x = r() * S, y = r() * S;
    for (let k = 0; k < 26; k++) {
      const px = x + r.range(-44, 44), py = y + r.range(-34, 34), q = r() * 6;
      g.fillStyle = r.pick(['#4f6d34', '#5d7d3d', '#436029']);
      for (let j = 0; j < 3; j++) {
        g.beginPath();
        g.arc(px + Math.cos(q + j * 2.09) * 3.2, py + Math.sin(q + j * 2.09) * 3.2, 3, 0, 7);
        g.fill();
      }
    }
  }
  return tex(c, { aniso: 16 });
}

function concrete() {
  const S = 512,
    a = tileNoise(S, 6, 6, 41, 0.62),
    f = tileNoise(S, 80, 2, 42),
    h = new Float32Array(S * S),
    r = rng(43);
  for (let i = 0; i < h.length; i++) h[i] = a[i] * 0.6 + f[i] * 0.4;
  const t = fromHeight(
    S,
    (i) => {
      const v = 205 + (a[i] - 0.5) * 120 + (f[i] - 0.5) * 34;
      return [v, v * 0.995, v * 0.98];
    },
    2.4,
    h,
  );
  for (let i = 0; i < 240; i++) {
    t.g.fillStyle = 'rgba(50,48,44,.5)';
    t.g.beginPath();
    t.g.arc(r() * S, r() * S, r.range(0.6, 2.2), 0, 7);
    t.g.fill();
  }
  return { map: tex(t.c), nrm: t.nrm };
}

function brick() {
  const S = 512, [c, g] = canvas(S), r = rng(51), rows = 14, cols = 4, bh = S / rows, bw = S / cols;
  g.fillStyle = '#6d6a64';
  g.fillRect(0, 0, S, S);
  for (let y = 0; y < rows; y++) {
    for (let x = -1; x <= cols; x++) {
      const rr = rng(((x + cols) % cols) * 31 + y * 7 + 3), v = 178 + (rr() - 0.5) * 58;
      g.fillStyle = `rgb(${v},${v * 0.985},${v * 0.95})`;
      g.fillRect(x * bw + (y % 2) * bw * 0.5 + 1.6, y * bh + 1.6, bw - 3.2, bh - 3.2);
    }
  }
  for (let i = 0; i < 900; i++) {
    g.fillStyle = `rgba(40,38,34,${r() * 0.25})`;
    g.fillRect(r() * S, r() * S, r.range(1, 5), r.range(1, 3));
  }
  const d = g.getImageData(0, 0, S, S).data, h = new Float32Array(S * S);
  for (let i = 0; i < h.length; i++) h[i] = d[i * 4] / 255;
  return { map: tex(c), nrm: normalTex(h, S, 1.6) };
}

function rooms() {
  const T = 512, [c, g] = canvas(T * 4), r = rng(91);
  const grad = (x0, y0, x1, y1, ...st) => {
    const q = g.createLinearGradient(x0, y0, x1, y1);
    st.forEach(([o, k]) => q.addColorStop(o, k));
    return q;
  };
  const cloth = (x, w, y0, y1, base, contrast, alpha = 1) => {
    let px = x;
    while (px < x + w) {
      const f = r.range(9, 26),
        v = base + r.range(-contrast, contrast),
        k = (q) => `rgba(${v * q | 0},${v * q * 0.985 | 0},${v * q * 0.95 | 0},${alpha})`;
      g.fillStyle = grad(px, 0, px + f, 0, [0, k(0.72)], [0.45, k(1.06)], [1, k(0.78)]);
      g.fillRect(px, y0, Math.min(f + 1, x + w - px), y1 - y0);
      px += f;
    }
    g.fillStyle = grad(0, y0, 0, y1, [0, 'rgba(0,0,0,.42)'], [0.35, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,.2)']);
    g.fillRect(x, y0, w, y1 - y0);
  };
  const room = (light) => {
    g.fillStyle = light
      ? grad(0, 0, 0, T, [0, '#e2b26a'], [0.5, '#b07c42'], [1, '#5c3e24'])
      : grad(0, 0, 0, T, [0, '#17191b'], [0.6, '#26282a'], [1, '#121314']);
    g.fillRect(0, 0, T, T);
  };
  const pots = (n) => {
    for (let i = 0; i < n; i++) {
      const x = r.range(50, T - 50), h = r.range(34, 52);
      g.fillStyle = r.pick(['#5a4236', '#7c7a74', '#463c38', '#8a8378']);
      g.fillRect(x - 20, T - h, 40, h);
      g.strokeStyle = r.pick(['#2c3a28', '#36442f', '#28331f']);
      for (let k = 0; k < 18; k++) {
        g.lineWidth = r.range(3, 9);
        g.beginPath();
        g.moveTo(x, T - h);
        g.quadraticCurveTo(
          x + r.range(-34, 34),
          T - h - r.range(20, 70),
          x + r.range(-70, 70),
          T - h - r.range(-6, 120),
        );
        g.stroke();
      }
    }
  };
  const junk = () => {
    g.fillStyle = grad(0, 0, 0, T, [0, '#202224'], [0.7, '#33332f'], [1, '#1b1a18']);
    g.fillRect(0, 0, T, T);
    for (let i = 0; i < 9; i++) {
      const w = r.range(30, 120), h = r.range(50, 260), v = r.range(50, 120);
      g.fillStyle = `rgb(${v},${v * 0.92 | 0},${v * 0.8 | 0})`;
      g.fillRect(r() * T - 30, T - h, w, h);
      g.fillStyle = 'rgba(0,0,0,.25)';
      g.fillRect(r() * T, T - h, 14, h);
    }
  };
  const draw = [
    () => {
      room();
      cloth(0, T, 0, T, 172, 20, 0.86);
    },
    () => {
      room();
      cloth(0, 150, 0, T, 120, 20);
      cloth(T - 160, 160, 0, T, 120, 20);
      pots(2);
    },
    () => {
      room();
      cloth(0, T, 0, T, 190, 12, 0.7);
      pots(3);
    },
    () => {
      room();
      cloth(0, 230, 0, T, 150, 24, 0.9);
      cloth(230, T, 0, T, 180, 14, 0.4);
    },
    () => {
      room();
      for (let y = 0; y < T * 0.86; y += 13) {
        g.fillStyle = `rgb(${168 - y * 0.05},${166 - y * 0.05},${160 - y * 0.05})`;
        g.fillRect(0, y, T, 9);
      }
    },
    () => {
      room();
      pots(4);
      cloth(T - 90, 90, 0, T, 96, 16);
    },
    () => {
      room();
      cloth(0, T, 0, 320, 134, 10);
    },
    () => {
      room();
      cloth(0, 120, 0, T, 88, 14);
      cloth(T - 200, 200, 0, T, 88, 14);
      cloth(120, 200, 0, T, 170, 10, 0.5);
    },
    () => {
      room(1);
      cloth(0, T, 0, T, 205, 16, 0.4);
    },
    () => {
      room(1);
      cloth(0, 130, 0, T, 110, 20);
      cloth(T - 130, 130, 0, T, 110, 20);
      pots(2);
    },
    () => {
      g.fillStyle = '#050505';
      g.fillRect(0, 0, T, T);
      for (let y = 0; y < T; y += 30) {
        g.fillStyle = 'rgba(60,60,64,.16)';
        g.fillRect(0, y, T, 2);
      }
    },
    () => {
      g.fillStyle = grad(0, 0, 0, T, [0, '#2a2d2b'], [1, '#3b3e38']);
      g.fillRect(0, 0, T, T);
      for (let i = 0; i < 260; i++) {
        g.fillStyle = `rgba(150,146,134,${r() * 0.12})`;
        g.fillRect(r() * T, r() * T, r.range(4, 60), r.range(3, 60));
      }
    },
    () => {
      junk();
      cloth(0, T, 0, T, 160, 14, 0.42);
    },
    () => junk(),
    () => {
      junk();
      for (let i = 0; i < 5; i++) {
        g.fillStyle = r.pick(['#8b8780', '#6b6f76', '#7a5e55', '#a5a199']);
        g.fillRect(30 + i * 95, 30, r.range(50, 80), r.range(130, 250));
      }
    },
    () => {
      junk();
      cloth(0, 210, 0, T, 124, 22, 0.94);
      pots(2);
    },
  ];
  draw.forEach((f, i) => {
    g.save();
    g.beginPath();
    g.rect((i % 4) * T, (i >> 2) * T, T, T);
    g.clip();
    g.translate((i % 4) * T, (i >> 2) * T);
    f();
    g.restore();
  });
  return tex(c, { repeat: false });
}

function steam() {
  const S = 256, n = tileNoise(S, 4, 5, 95, 0.55), d = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const i = y * S + x, q = Math.hypot(x / S - 0.5, y / S - 0.5) * 2;
      d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = 255;
      d[i * 4 + 3] = clamp(smooth(1, 0.1, q) * smooth(0.28, 0.75, n[i] + (1 - q) * 0.25), 0, 1) * 255;
    }
  }
  return dataTex(d, S, S, false);
}

// прошлогодняя трава и листья на проталинах
function grass() {
  const S = 1024, [c, g] = canvas(S), r = rng(101);
  g.fillStyle = '#3b3325';
  g.fillRect(0, 0, S, S);
  for (let i = 0; i < 26000; i++) {
    const x = r() * S, y = r() * S, a = r() * 6.28, l = r.range(8, 30);
    g.strokeStyle = r.pick(['#4d4430', '#655a3c', '#7a6d49', '#38321f', '#4c4c2c', '#2b261b', '#857853']);
    g.globalAlpha = r.range(0.35, 0.9);
    g.lineWidth = r.range(0.8, 2.4);
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(
      x + Math.cos(a) * l * 0.5 + r.range(-5, 5),
      y + Math.sin(a) * l * 0.5 + r.range(-5, 5),
      x + Math.cos(a) * l,
      y + Math.sin(a) * l,
    );
    g.stroke();
  }
  g.globalAlpha = 1;
  for (let i = 0; i < 700; i++) {
    g.fillStyle = r.pick(['#5a4128', '#6d5235', '#3a2a1c', '#49351f']);
    g.beginPath();
    g.ellipse(r() * S, r() * S, r.range(3, 9), r.range(2, 5), r() * 3, 0, 7);
    g.fill();
  }
  const d = g.getImageData(0, 0, S, S).data, h = new Float32Array(S * S);
  for (let i = 0; i < h.length; i++) h[i] = d[i * 4] / 255;
  return { map: tex(c), nrm: normalTex(h, S, 2) };
}

// сосновая хвоя: пучки
async function facadeMap(name, repeat) {
  const im = new Image();
  im.src = asset('facades/' + name + '.webp');
  try {
    await im.decode();
    return tex(im, { repeat, aniso: 4 });
  } catch {
    return null;
  }
}
export const facades = Promise.all([facadeMap('plaster', true), facadeMap('windows', false)]);
export function makeTextures(lite, [plaster, panes]) {
  const q = (o) => {
    if (lite) { for (const t of o.isTexture ? [o] : Object.values(o)) if (t?.isTexture) halve(t); }
    return o;
  };
  const S = 512,
    ch = [
      tileNoise(S, 4, 6, 1, 0.55),
      tileNoise(S, 8, 6, 2, 0.55),
      tileNoise(S, 16, 5, 3, 0.6),
      tileNoise(S, 32, 4, 4, 0.7),
    ];
  const d = new Uint8Array(S * S * 4);
  for (let k = 0; k < 4; k++) {
    for (let i = 0; i < S * S; i++) d[i * 4 + k] = clamp((ch[k][i] - 0.5) * 1.9 + 0.5, 0, 1) * 255;
  }
  return {
    noise: dataTex(d, S, S),
    pebble: q(pebble()),
    snow: q(snow()),
    asphalt: q(asphalt()),
    concrete: q(concrete()),
    brick: q(brick()),
    bark: q(bark()),
    twigs: q(twigs()),
    spruce: q(spruce()),
    pine: q(pine()),
    grass: q(grass()),
    wear: q(wear()),
    paver: q(paver()),
    lawn: q(lawnTex()),
    plaster,
    rooms: panes || q(rooms()),
    steam: q(steam()),
  };
}
