import * as THREE from 'three';
import { box, canvas, merge, paint, rng, rod, tex } from '../core/utils.js';
import { inside } from './collision.js';
import { roof } from './building.js';

// Приметные здания района, перерисованные по виду с улицы: торговый центр с волнистой крышей, почта, круглый дом, мастерские.
export const CUSTOM = new Set([118, 131, 128, 119, 105]);
// стена глазами того, кто стоит на улице: u слева направо, n наружу
export function frame(a, b, ring) {
  let l = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l;
  const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
  if (inside(mx - uz * 0.3, mz + ux * 0.3, ring)) {
    [a, b] = [b, a];
    ux = -ux;
    uz = -uz;
  }
  const nx = -uz,
    nz = ux,
    m = new THREE.Matrix4().makeBasis(
      new THREE.Vector3(ux, 0, uz),
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(nx, 0, nz),
    ).setPosition(a[0], 0, a[1]);
  return { a, b, l, ux, uz, nx, nz, m, at: (s, n = 0) => [a[0] + ux * s + nx * n, a[1] + uz * s + nz * n] };
}
const bottle = (g, x, y, w, h, c) => {
  g.fillStyle = c;
  g.fillRect(x, y - h * 0.62, w, h * 0.62);
  g.fillRect(x + w * 0.32, y - h, w * 0.36, h * 0.45);
  g.fillStyle = 'rgba(255,255,255,.75)';
  g.fillRect(x, y - h * 0.45, w, h * 0.2);
  g.fillStyle = 'rgba(255,255,255,.25)';
  g.fillRect(x + 1, y - h * 0.6, 2, h * 0.55);
};
export function goods(kind, seed) {
  const W = 512,
    H = 256,
    [c, g] = canvas(W, H),
    r = rng(seed),
    C = kind === 'coffee'
      ? ['#5a3a24', '#7b5230', '#2f2018', '#b08a54', '#8a2f22', '#3f5a3a']
      : kind === 'pets'
      ? ['#c9882a', '#2f6a8a', '#8a2f2a', '#e0c9a8', '#4a7a3a', '#d8d4cc']
      : kind === 'cosmetics'
      ? ['#c98aa0', '#d8d4cc', '#7fa5a0', '#e0c9a8', '#a96a86', '#ffffff']
      : ['#a83226', '#d3a02a', '#3f6a3a', '#2c4f86', '#d9d2c0', '#6b3a22', '#c46a2a', '#8d1f33', '#e7e2d3'];
  if (kind === 'bank') { // витрина банка: зелёные плакаты на белёном стекле
    g.fillStyle = '#c9d2cb';
    g.fillRect(0, 0, W, H);
    ['ВКЛАДЫ', 'КРЕДИТ', 'ОБМЕН ВАЛЮТ'].forEach((t, i) => {
      const x = 12 + i * 168;
      g.fillStyle = i === (seed % 3) ? '#e9eee9' : '#1f7f41';
      g.fillRect(x, 24, 152, 208);
      g.fillStyle = i === (seed % 3) ? '#1f7f41' : '#eef3ee';
      g.textAlign = 'center';
      g.font = '800 25px "Helvetica Neue", Arial, sans-serif';
      t.split(' ').forEach((w, k) => g.fillText(w, x + 76, 66 + k * 28));
      g.font = '800 44px "Helvetica Neue", Arial, sans-serif';
      g.fillText(['до 14%', 'за 1 час', '$ € ₽'][i], x + 76, 160);
      g.fillRect(x + 26, 190, 100, 5);
    });
    return c;
  }
  g.fillStyle = '#2b2a27';
  g.fillRect(0, 0, W, H);
  if (kind === 'clothes') {
    for (const y0 of [18, 140]) {
      g.fillStyle = '#77797a';
      g.fillRect(0, y0, W, 4);
      for (let x = 2; x < W;) {
        const w = r.range(7, 19), h = r.range(70, 100);
        g.fillStyle = r.pick([
          '#2b2d33',
          '#4c5a43',
          '#6b2320',
          '#8b7b5e',
          '#35495e',
          '#9b9a92',
          '#5a4636',
          '#1b1c1e',
          '#7a6a3a',
          '#59405f',
        ]);
        g.beginPath();
        g.moveTo(x + w / 2, y0);
        g.lineTo(x + w, y0 + 14);
        g.lineTo(x + w, y0 + h);
        g.lineTo(x, y0 + h);
        g.lineTo(x, y0 + 14);
        g.fill();
        g.fillStyle = 'rgba(0,0,0,.3)';
        g.fillRect(x + w - 2, y0 + 14, 2, h - 14);
        x += w;
      }
    }
    return c;
  }
  if (kind === 'flowers') {
    g.fillStyle = '#3a4038';
    g.fillRect(0, 0, W, H);
    for (let i = 0; i < 40; i++) {
      const x = r() * W, y = r.range(100, 240), col = r.pick(['#b33a3a', '#d8b0b8', '#e2d8c8', '#c98a2a', '#8a4a86']);
      g.fillStyle = '#6a6458';
      g.fillRect(x - 12, y, 24, 26);
      for (let k = 0; k < 26; k++) {
        g.fillStyle = k % 3 ? '#3f5c36' : col;
        g.beginPath();
        g.arc(x + r.range(-20, 20), y - r.range(4, 62), r.range(3, 7), 0, 7);
        g.fill();
      }
    }
    return c;
  }
  if (kind === 'hair') {
    g.fillStyle = '#8b8a84';
    g.fillRect(0, 0, W, H);
    for (let i = 0; i < 3; i++) {
      const x = 40 + i * 165;
      g.fillStyle = '#cfd6d8';
      g.fillRect(x, 30, 100, 120);
      g.strokeStyle = '#3a3a3a';
      g.lineWidth = 5;
      g.strokeRect(x, 30, 100, 120);
      g.fillStyle = '#1b1b1d';
      g.fillRect(x + 18, 160, 64, 60);
      g.fillRect(x + 28, 130, 44, 40);
      g.fillRect(x + 46, 215, 8, 40);
    }
    return c;
  }
  if (kind === 'plain' || kind === 'post' || kind === 'gym' || kind === 'mebel') {
    g.fillStyle = '#8f8d84';
    g.fillRect(0, 0, W, H);
    for (let i = 0; i < 7; i++) {
      g.fillStyle = r.pick(['#d9d6cc', '#c7cdd2', '#d8c9a0']);
      const x = 16 + i * 70, y = r.range(24, 70);
      g.fillRect(x, y, 48, 66);
      g.fillStyle = '#5a5a58';
      for (let k = 0; k < 7; k++) g.fillRect(x + 6, y + 10 + k * 7, r.range(20, 36), 2);
    }
    g.fillStyle = '#4a3a2a';
    g.fillRect(0, 186, W, 70);
    g.fillStyle = '#6b563f';
    g.fillRect(0, 180, W, 10);
    return c;
  }
  for (let j = 0; j < 4; j++) {
    const y = 60 + j * 62;
    g.fillStyle = '#171614';
    g.fillRect(0, y - 56, W, 56);
    for (let x = 3; x < W - 8;) {
      const col = r.pick(C),
        n = 2 + Math.floor(r() * 4),
        w = kind === 'boxes' ? r.range(26, 58) : r.range(9, 19),
        h = r.range(26, 48),
        b = kind === 'food' ? r() < 0.45 : r() < 0.6;
      for (let k = 0; k < n && x < W - w; k++, x += w + 1) {
        if (kind === 'boxes') {
          g.fillStyle = r.pick(['#a88252', '#96733f', '#b9935e']);
          g.fillRect(x, y - h, w, h);
          g.fillStyle = '#d8d2c0';
          g.fillRect(x + w * 0.55, y - h * 0.7, w * 0.35, h * 0.25);
        } else if (b) bottle(g, x, y, w, h + 4, col);
        else {
          g.fillStyle = col;
          g.fillRect(x, y - h, w, h);
          g.fillStyle = 'rgba(255,255,255,.6)';
          g.fillRect(x + 2, y - h * 0.72, w - 4, h * 0.2);
          g.fillStyle = 'rgba(0,0,0,.25)';
          g.fillRect(x + w - 2, y - h, 2, h);
        }
      }
      x += r.range(0, 4);
    }
    g.fillStyle = '#8f8d86';
    g.fillRect(0, y, W, 6);
    for (let x = 8; x < W; x += 34) {
      g.fillStyle = r() < 0.2 ? '#d8b030' : '#e8e5da';
      g.fillRect(x, y, 18, 6);
    }
  }
  return c;
}
const font = (g, s, w = 800, f = '"Helvetica Neue", Arial, sans-serif') => {
    g.font = `${w} ${s}px ${f}`;
  },
  plain = (w, h, bg, draw) => {
    const [c, g] = canvas(w, h);
    if (bg) {
      g.fillStyle = bg;
      g.fillRect(0, 0, w, h);
    }
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    draw(g, w, h);
    return tex(c, { repeat: false });
  };
const wear = (g, w, h, n = 60) => {
  const r = rng(w + h + n);
  for (let i = 0; i < n; i++) {
    g.fillStyle = `rgba(0,0,0,${r.range(0.02, 0.09)})`;
    g.fillRect(r() * w, 0, r.range(1, 5), h * r());
  }
};
const SIGN = {
  sosedi: () =>
    plain(1024, 170, '#a23a22', (g, w, h) => {
      for (let y = 0; y < h; y += 17) {
        g.fillStyle = `rgba(${y % 34 ? '255,190,150' : '0,0,0'},.12)`;
        g.fillRect(0, y, w, 15);
        g.fillStyle = 'rgba(40,8,0,.55)';
        g.fillRect(0, y + 15, w, 2);
      }
      wear(g, w, h);
      g.fillStyle = 'rgba(0,0,0,.4)';
      font(g, 118, 900);
      g.fillText('СОСЕДИ', 396, 92);
      g.fillStyle = '#efece4';
      g.fillText('СОСЕДИ', 390, 87);
      g.strokeStyle = '#efece4';
      g.lineWidth = 15;
      g.lineCap = 'round';
      for (const x of [722, 812]) {
        g.beginPath();
        g.arc(x, 38, 13, 0, 7);
        g.fillStyle = '#efece4';
        g.fill();
        g.beginPath();
        g.moveTo(x - 30, 62);
        g.lineTo(x, 86);
        g.lineTo(x + 30, 62);
        g.moveTo(x, 80);
        g.lineTo(x, 104);
        g.moveTo(x - 24, 138);
        g.lineTo(x, 104);
        g.lineTo(x + 24, 138);
        g.stroke();
      }
    }),
  evro: () =>
    plain(1024, 190, '#1d4634', (g, w, h) => {
      for (let x = 0; x < w; x += 128) {
        g.fillStyle = 'rgba(0,0,0,.25)';
        g.fillRect(x, 0, 2, h);
      }
      wear(g, w, h);
      g.fillStyle = '#86c440';
      font(g, 108, 900, '"Arial Rounded MT Bold", "Helvetica Neue", Arial');
      g.fillText('евроопт', 610, 78);
      g.fillRect(410, 136, 250, 13);
      g.fillStyle = '#eef0ea';
      font(g, 38, 700);
      g.fillText('МАРКЕТ', 758, 145);
    }),
  mila: () =>
    plain(512, 256, '#d9d6cf', (g, w, h) => {
      g.strokeStyle = '#17171a';
      g.lineWidth = 15;
      for (const x of [110, 330]) {
        g.beginPath();
        g.ellipse(x + 40, 130, 62, 88, 0.3, 0, 7);
        g.stroke();
        g.beginPath();
        g.moveTo(x - 30, 210);
        g.bezierCurveTo(x - 60, 60, x + 60, 10, x + 110, 80);
        g.stroke();
        g.beginPath();
        g.arc(x + 30, 160, 18, 0, 3);
        g.stroke();
      }
      g.fillStyle = '#b2406a';
      font(g, 62, 800);
      g.fillText('мила', 256, 40);
    }),
  stars: () =>
    plain(256, 256, '#171522', (g) => {
      const r = rng(3);
      for (let i = 0; i < 70; i++) {
        g.fillStyle = r.pick(['#d8c36a', '#b99ad0', '#ffffff', '#6a86c0']);
        g.beginPath();
        g.arc(r() * 256, r() * 256, r.range(1, 6), 0, 7);
        g.fill();
      }
      g.fillStyle = '#efe7cf';
      font(g, 34, 800);
      g.fillText('СЕКОНД', 128, 104);
      g.fillText('ХЕНД', 128, 146);
    }),
  coffee: () =>
    plain(512, 96, '#3a2a20', (g) => {
      g.fillStyle = '#e2cfae';
      font(g, 50, 700);
      g.fillText('кофе чай специи', 256, 50);
    }),
  flamingo: () =>
    plain(512, 220, '#0f0f10', (g) => {
      g.fillStyle = '#cfae72';
      font(g, 66, 700, 'Georgia, serif');
      g.fillText('Фламинго', 256, 92);
      font(g, 28, 500);
      g.fillText('ПАРИКМАХЕРСКАЯ', 256, 158);
    }),
  pets: () =>
    plain(512, 96, '#c9882a', (g) => {
      g.fillStyle = '#fff8e8';
      font(g, 58, 800);
      g.fillText('S5  зоотовары', 256, 50);
    }),
  flowers: () =>
    plain(512, 110, '#e6e0d2', (g) => {
      g.fillStyle = '#8a2c4a';
      font(g, 76, 800);
      g.fillText('ЦВЕТЫ', 256, 60);
    }),
  gym: () =>
    plain(1024, 96, '#23324a', (g) => {
      g.fillStyle = '#e8ebee';
      font(g, 48, 700);
      g.fillText('ФИЗКУЛЬТУРНО-ОЗДОРОВИТЕЛЬНЫЙ ЦЕНТР', 512, 50);
    }),
  post: () =>
    plain(512, 100, '#e2e3e1', (g) => {
      g.fillStyle = '#1f5fa8';
      font(g, 66, 800);
      g.fillText('БЕЛПОЧТА', 296, 54);
      g.fillRect(30, 22, 74, 54);
      g.strokeStyle = '#e2e3e1';
      g.lineWidth = 6;
      g.beginPath();
      g.moveTo(32, 26);
      g.lineTo(67, 54);
      g.lineTo(102, 26);
      g.stroke();
    }),
  vet: () =>
    plain(1024, 130, '#dfe1e0', (g) => {
      g.fillStyle = '#2a86bb';
      font(g, 74, 900);
      g.fillText('А-вет', 190, 68);
      g.fillStyle = '#1f5fa8';
      font(g, 60, 800);
      g.fillText('ВЕТЕРИНАРИЯ', 650, 70);
    }),
  mebel: () =>
    plain(1024, 130, '#24282c', (g) => {
      g.fillStyle = '#dcdcd6';
      font(g, 78, 700);
      g.fillText('РалькоМебель', 512, 68);
    }),
  gold: () => {
    const t = plain(512, 256, '#1b1f22', (g, w, h) => {
      g.fillStyle = '#262c30';
      g.fillRect(0, 0, w, 150);
      g.fillStyle = 'rgba(150,170,180,.16)';
      for (const x of [40, 210, 380]) g.fillRect(x, 0, 60, 150);
      g.lineWidth = 7;
      for (let k = 0; k < 5; k++) {
        g.strokeStyle = k % 2 ? '#8d6f34' : '#b99a52';
        g.beginPath();
        for (let x = -64; x <= w + 64; x += 32) g.lineTo(x, 172 + k * 20 + ((x / 32) & 1 ? 0 : 26));
        g.stroke();
      }
    });
    t.wrapS = THREE.RepeatWrapping;
    return t;
  },
  fruit: () =>
    plain(512, 160, '#2b2722', (g, w, h) => {
      const r = rng(12), C = ['#b5322a', '#c9772a', '#d1b13a', '#5d7d34', '#7a2440', '#c25a2a'];
      for (let y = 0; y < 2; y++) {
        for (let x = 0; x < 8; x++) {
          const c = r.pick(C), X = x * 64, Y = y * 80;
          g.fillStyle = '#7b5c3a';
          g.fillRect(X + 2, Y + 4, 60, 72);
          for (let i = 0; i < 26; i++) {
            g.fillStyle = c;
            g.beginPath();
            g.arc(X + r.range(9, 55), Y + r.range(12, 68), 7, 0, 7);
            g.fill();
            g.fillStyle = 'rgba(255,255,255,.22)';
            g.fillRect(X + r.range(9, 52), Y + r.range(12, 66), 2, 2);
          }
        }
      }
    }),
};
// витрина с улицы: товар, лампы, рамы, плакаты на стекле
const POST = {
  food: [['СВЕЖИЙ ХЛЕБ', '#c9882a'], ['МОЛОКО', '#2c4f86'], ['ПИВО', '#8a5a1a'], ['СКИДКИ', '#b3261e']],
  clothes: [['ВСЁ ПО 5', '#b3261e'], ['НОВЫЙ ЗАВОЗ', '#1d4634']],
  cosmetics: [['АКЦИЯ', '#b2406a'], ['ДУХИ', '#4a3a5a']],
  coffee: [['КОФЕ С СОБОЙ', '#3a2a20']],
  pets: [['КОРМ', '#c9882a'], ['НАПОЛНИТЕЛЬ', '#2f6a8a']],
  flowers: [['РОЗЫ', '#8a2c4a']],
  hair: [['СТРИЖКА', '#17171a']],
  post: [['ПЕНСИИ', '#1f5fa8'], ['ПОСЫЛКИ', '#1f5fa8']],
  mebel: [['ДИВАНЫ', '#5a4028'], ['РАССРОЧКА', '#b3261e']],
};
const showT = {},
  showcase = (kind, seed, W, H) => (showT[kind + seed + (W / H > 1.6)] ||= (() => {
    const wide = W / H > 1.6,
      w = wide ? 1024 : 512,
      h = 512,
      [c, g] = canvas(w, h),
      r = rng(seed * 31 + 7),
      src = goods(kind, 40 + seed);
    g.fillStyle = '#6d6a60';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#a9a594';
    g.fillRect(0, 0, w, 120);
    for (let k = 0; k < (wide ? 3 : 2); k++) {
      g.fillStyle = '#fffdf0';
      g.fillRect(60 + k * 330, 34, 190, 12);
      g.fillRect(100 + k * 330, 66, 120, 7);
    }
    g.drawImage(src, 0, 96, w, 330);
    g.fillStyle = 'rgba(10,9,8,.28)';
    g.fillRect(0, 96, w, 330);
    g.fillStyle = '#4d463c';
    g.fillRect(0, 424, w, 88);
    if (kind === 'clothes') {
      for (let k = 0; k < (wide ? 4 : 2); k++) {
        const x = 90 + k * 235, col = r.pick(['#33363f', '#6b2320', '#4c5a43', '#8b7b5e', '#24384e']);
        g.fillStyle = '#cdbfae';
        g.beginPath();
        g.ellipse(x, 160, 22, 30, 0, 0, 7);
        g.fill();
        g.fillRect(x - 9, 180, 18, 26);
        g.fillStyle = col;
        g.beginPath();
        g.moveTo(x - 24, 200);
        g.lineTo(x + 24, 200);
        g.lineTo(x + 62, 230);
        g.lineTo(x + 50, 330);
        g.lineTo(x + 42, 262);
        g.lineTo(x + 46, 350);
        g.lineTo(x - 46, 350);
        g.lineTo(x - 42, 262);
        g.lineTo(x - 50, 330);
        g.lineTo(x - 62, 230);
        g.fill();
        g.fillStyle = r.pick(['#22252b', '#3a4560']);
        g.fillRect(x - 38, 350, 34, 120);
        g.fillRect(x + 4, 350, 34, 120);
      }
    } else if (kind === 'mebel') {
      for (let k = 0; k < (wide ? 2 : 1); k++) {
        const x = 40 + k * 490;
        g.fillStyle = r.pick(['#6a4a3a', '#46525c', '#7a6a48']);
        g.fillRect(x, 290, 430, 120);
        g.fillStyle = 'rgba(255,255,255,.1)';
        g.fillRect(x + 30, 300, 180, 60);
        g.fillRect(x + 225, 300, 180, 60);
        g.fillStyle = 'rgba(0,0,0,.3)';
        g.fillRect(x, 380, 430, 44);
      }
    } else {for (let k = 0, x = 14; x < w - 40; k++, x += r.range(34, 60)) {
        const col = r.pick(['#a83226', '#d3a02a', '#3f6a3a', '#2c4f86', '#d9d2c0']), q = r.range(34, 74);
        g.fillStyle = kind === 'flowers' ? '#3f5c36' : col;
        g.fillRect(x, 430 - q + 26, 30, q);
        if (kind === 'flowers') {
          for (let i = 0; i < 12; i++) {
            g.fillStyle = r.pick(['#b33a3a', '#e2d8c8', '#c98a2a', '#c05a86']);
            g.beginPath();
            g.arc(x + r.range(-8, 38), 400 - q + r.range(0, 46), 8, 0, 7);
            g.fill();
          }
        } else {
          g.fillStyle = 'rgba(255,255,255,.55)';
          g.fillRect(x + 4, 430 - q * 0.6 + 26, 22, 12);
        }
      }}
    const P = POST[kind] || [['ОТКРЫТО', '#1d4634']];
    for (let k = 0; k < (wide ? 2 : 1); k++) {
      const [t, col] = P[(seed + k) % P.length],
        pw = 190,
        ph = 118,
        x = (wide ? 130 + k * 540 : 150) + r.range(-30, 30),
        y = r.range(232, 268);
      g.save();
      g.translate(x + pw / 2, y + ph / 2);
      g.rotate(r.range(-0.03, 0.03));
      g.fillStyle = '#e9e5da';
      g.fillRect(-pw / 2, -ph / 2, pw, ph);
      g.fillStyle = col;
      g.fillRect(-pw / 2 + 6, -ph / 2 + 6, pw - 12, ph - 12);
      g.fillStyle = '#f6f2e6';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      const L = t.split(' ').length > 1 && t.length > 9
        ? [t.slice(0, t.lastIndexOf(' ')), t.slice(t.lastIndexOf(' ') + 1)]
        : [t];
      let s = 46;
      g.font = `900 ${s}px "Arial Black", Arial`;
      while (Math.max(...L.map((q) => g.measureText(q).width)) > pw - 24) {
        s -= 2;
        g.font = `900 ${s}px "Arial Black", Arial`;
      }
      L.forEach((q, i) => g.fillText(q, 0, (i - (L.length - 1) / 2) * s * 1.05));
      g.restore();
    }
    const q = g.createLinearGradient(0, 0, w, h);
    q.addColorStop(0.2, 'rgba(220,235,245,0)');
    q.addColorStop(0.32, 'rgba(220,235,245,.2)');
    q.addColorStop(0.42, 'rgba(220,235,245,.04)');
    q.addColorStop(0.55, 'rgba(220,235,245,.13)');
    q.addColorStop(0.62, 'rgba(220,235,245,0)');
    g.fillStyle = q;
    g.fillRect(0, 0, w, h);
    return new THREE.MeshStandardMaterial({
      map: tex(c, { repeat: false }),
      emissiveMap: tex(c, { repeat: false }),
      emissive: '#8f8878',
      emissiveIntensity: 0.55,
      roughness: 0.1,
      metalness: 0.05,
      envMapIntensity: 0.7,
    });
  })());
const hoursT = () => (showT.hours ||= new THREE.MeshStandardMaterial({
  roughness: 0.6,
  map: plain(256, 340, '#e6e3d8', (g) => {
    g.fillStyle = '#1d4634';
    g.fillRect(0, 0, 256, 74);
    g.fillStyle = '#f0ece0';
    font(g, 30, 800);
    g.fillText('ОТКРЫТО', 128, 40);
    g.fillStyle = '#22252a';
    font(g, 25, 600);
    ['пн-пт  9-20', 'сб  10-18', 'вс  10-16', 'обед  13-14'].forEach((t, i) => g.fillText(t, 128, 122 + i * 50));
  }),
}));
export function signMat(k) {
  return new THREE.MeshBasicMaterial({ map: SIGN[k](), color: '#b8b6ae' });
}

export function buildCustom(scene, b, M, world, G) {
  const P = b.p,
    r = rng(b.id),
    solid = [],
    walls = [],
    glass = new THREE.MeshStandardMaterial({ color: '#39434a', roughness: 0.12, metalness: 0.3, envMapIntensity: 1.5 });
  const put = (F, ...a) => solid.push(box(...a).applyMatrix4(F.m)),
    rodF = (F, ...a) => solid.push(rod(...a).applyMatrix4(F.m)),
    plane = (F, w, h, s, y, n, mat) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h).translate(s, y, n).applyMatrix4(F.m), mat);
      scene.add(m);
      return m;
    };
  const door = (F, s, w = 1.7) => {
    put(F, w + 0.2, 2.5, 0.1, s, 1.25, 0.12, '#2b2e30');
    for (const k of [-1, 1]) plane(F, w / 2 - 0.08, 2.1, s + (k * w) / 4, 1.24, 0.18, glass);
    for (const k of [-0.09, 0.09]) rodF(F, [s + k, 0.95, 0.24], [s + k, 1.5, 0.24], 0.016, '#b5b8ba');
    put(F, 0.03, 2.1, 0.08, s, 1.24, 0.2, '#2b2e30');
    plane(F, 0.3, 0.4, s + w / 4, 1.62, 0.2, hoursT());
    put(F, w + 1, 0.14, 1.5, s, 0.07, 0.85, '#8f8d86');
    G.thaw(...F.at(s, 1.5), 1.8, 0.4);
  };
  let no = 0;
  const win = (F, s, y, w, h, n = 0.12, kind = null) => {
    put(F, w + 0.16, h + 0.16, 0.08, s, y, n - 0.02, '#c9c9c4');
    plane(F, w, h, s, y, n + 0.03, kind ? showcase(kind, no++ % 4, w, h) : glass);
    for (let k = 1; k < Math.round(w / 0.9); k++) {
      put(F, 0.05, h, 0.06, s - w / 2 + (w * k) / Math.round(w / 0.9), y, n + 0.03, '#c9c9c4');
    }
  };
  const body = (H, color, skip = () => false) => {
    P.forEach((p, i) => {
      const q = P[(i + 1) % P.length], F = frame(p, q, P);
      if (F.l < 0.3) return;
      const c = skip(i) || color;
      walls.push(
        box(F.l + 0.1, H, 0.3, F.l / 2, H / 2, -0.12, c).applyMatrix4(F.m),
        box(F.l + 0.12, 0.55, 0.34, F.l / 2, 0.27, -0.1, '#6f6c66').applyMatrix4(F.m),
      );
      world.seg(p, q, -5, H - 0.3);
    });
    world.surf(P, H - 0.12);
    roof(P, H, M, scene, { vents: 3, r, edge: '#7d7f80' });
  };
  const flush = () => {
    for (const [L, m] of [[walls, M.concrete], [solid, M.prop]]) {
      if (L.length) {
        const q = new THREE.Mesh(merge(L), m);
        q.castShadow = q.receiveShadow = true;
        scene.add(q);
      }
    }
  };

  if (b.id === 118) {
    const H = 5.1, peach = '#c79a7c', beige = '#b5ae9c';
    body(H, peach, (i) => (i >= 13 && i <= 17 ? beige : i === 18 ? peach : 0));
    const F = frame([-25.5, 210.8], [-88.8, 171.5], P),
      E = frame([-13.4, 218.3], [-25.5, 210.8], P),
      S = frame([-3.2, 201.8], [-13.4, 218.3], P),
      L = F.l;
    // розовый низ и парапет с пандусом
    for (let s = 0.5; s < 24; s += 2.4) put(F, 2.4, 0.85, 0.25, s + 1.2, 0.42, 6.2, '#b98a80');
    world.seg(F.at(0.5, 6.2), F.at(24.5, 6.2), -5, 0.8, false);
    put(F, 24.4, 0.08, 0.36, 12.5, 0.89, 6.2, '#9d9a94');
    // секонд, Мила: тёмные ниши с колоннами
    plane(F, 2.6, 2.6, 2.4, 3.1, 0.1, signMat('stars'));
    put(F, 1.2, 2.6, 0.1, 4.6, 1.5, 0.06, '#2f5f8f');
    put(F, 7.6, 3.1, 0.06, 9.2, 1.9, 0.05, '#26282a');
    for (const s of [5.4, 9.2, 13]) put(F, 0.45, 3.6, 0.9, s, 1.8, 0.35, peach);
    win(F, 7.3, 2.0, 2.6, 1.9, 0.12, 'clothes');
    win(F, 12.1, 2.0, 1.4, 1.9, 0.12, 'clothes');
    door(F, 10.6);
    put(F, 9.4, 3.1, 0.06, 18.6, 1.9, 0.05, '#26282a');
    plane(F, 4.6, 2.3, 17, 2.0, 0.12, signMat('mila'));
    win(F, 14.55, 2.0, 0.9, 2.2, 0.12, 'cosmetics');
    win(F, 19.9, 2.0, 0.9, 2.2, 0.12, 'cosmetics');
    door(F, 21.4);
    put(F, 10, 0.5, 1.1, 18.6, 3.75, 0.5, peach);
    // евроопт: зелёный пояс и стекло с кругами
    put(F, 11.7, 2.25, 0.5, 32.6, 4.25, 0.35, '#1d4634');
    plane(F, 11.6, 2.16, 32.6, 4.25, 0.62, signMat('evro'));
    put(F, 11.4, 3.0, 0.08, 32.6, 1.6, 0.08, '#23282a');
    for (let k = 0; k < 4; k++) {
      const s = 28 + k * 2.1;
      plane(F, 1.95, 2.3, s, 1.75, 0.16, showcase('food', k, 1.95, 2.3));
      put(F, 0.08, 2.5, 0.06, s - 1.05, 1.72, 0.17, '#c9c9c4');
      if (k > 1) {
        for (
          const [x, y, R, c] of [[-0.5, 2.2, 0.32, '#79b53a'], [0.35, 1.5, 0.45, '#5f9a35'], [
            -0.35,
            1.2,
            0.24,
            '#a3cc62',
          ]]
        ) solid.push(paint(new THREE.CircleGeometry(R, 22).translate(s + x, y, 0.19).applyMatrix4(F.m), c));
      }
    }
    door(F, 36.8, 2);
    // винтовая лестница на крышу
    {
      const s0 = 40.4, n0 = 1.5;
      for (let k = 0; k < 20; k++) {
        const a = -0.4 + k * 0.33, y = 0.25 + k * 0.255;
        solid.push(
          box(1.2, 0.09, 0.44, 0.85, y, 0, '#8d8a84').rotateY(-a).translate(s0, 0, n0).applyMatrix4(F.m),
          box(0.1, 0.95, 0.56, 1.45, y + 0.42, 0, peach).rotateY(-a).translate(s0, 0, n0).applyMatrix4(F.m),
        );
      }
      rodF(F, [s0, 0, n0], [s0, 5.8, n0], 0.24, '#b98e74', 0.24, 12);
      world.circle(...F.at(s0, n0), 1.55);
    }
    // глухой оранжевый кусок: ниша и дверь
    put(F, 16, 0.5, 0.9, 50.3, 3.7, 0.4, peach);
    put(F, 4.2, 2.7, 0.06, 46, 1.6, 0.05, '#2b2c2d');
    door(F, 46.6);
    win(F, 44.9, 1.7, 1.2, 1.7, 0.12, 'coffee');
    plane(F, 3.8, 0.7, 46.4, 3.05, 0.14, signMat('coffee'));
    put(F, 9.6, 1.6, 0.5, 52.8, 1.35, 0.25, peach);
    // тёмное стекло с золотым узором и волны крыши
    const gold = new THREE.MeshStandardMaterial({ map: SIGN.gold(), roughness: 0.16, envMapIntensity: 1.2 });
    for (let k = 0; k < 5; k++) {
      const s = 59.9 + k * 3.1;
      plane(F, 2.75, 3.2, s, 2.3, 0.12, gold);
      put(F, 0.32, 4.4, 0.4, s - 1.55, 2.2, 0.16, '#5c5f61');
    }
    put(F, 16.2, 0.55, 0.2, 66.4, 4.3, 0.1, '#33373a');
    const wave = (Q, s0, s1, back, over) => {
      for (let s = s0, k = 0; s < s1; s += 1.35, k++) {
        solid.push(
          box(1.58, 0.15, back + over, 0, 0, 0, '#a5a7a5', 0, 0, k % 2 ? 0.56 : -0.56).translate(
            s + 0.67,
            H + 0.42,
            (over - back) / 2,
          ).applyMatrix4(Q.m),
        );
      }
    };
    wave(F, 54.6, L - 0.2, 11, 1.9);
    wave(E, 0.3, 14, 4, 0.2);
    // соседи: красная деревянная коробка над входом
    put(E, 14.4, 2.05, 1.7, 7.1, 4.2, 0.85, '#7a2d1c');
    plane(E, 14.3, 2.0, 7.1, 4.2, 1.72, signMat('sosedi'));
    put(S, 1.9, 2.05, 4.2, 18.4, 4.2, -1.9, '#7a2d1c');
    for (const s of [1.4, 4.4, 11, 13.4]) win(E, s, 1.65, 2, 2.3, 0.12, 'food');
    door(E, 7.4, 2.6);
    for (const s of [0.4, 13.9]) put(E, 0.35, 3.3, 0.35, s, 1.65, 1.5, '#b9b7b0');
    // бежевый верх за вывеской, полукруглые окошки
    {
      const c = S.at(9, -7), g = [box(15, 3.2, 11, 0, H + 1.6, 0, '#bdb7a5')];
      for (let k = 0; k < 6; k++) {
        g.push(
          paint(new THREE.CircleGeometry(0.62, 18, 0, Math.PI).translate(-5.6 + k * 2.2, H + 1.7, 5.52), '#1c2022'),
          box(1.24, 0.5, 0.03, -5.6 + k * 2.2, H + 1.46, 5.51, '#1c2022'),
        );
      }
      for (const q of g) solid.push(q.rotateY(Math.atan2(S.nx, S.nz)).translate(c[0], 0, c[1]));
    }
    put(S, 3.4, 0.66, 0.1, 6.5, 3.1, 0.1, '#e6e0d2');
    plane(S, 3.3, 0.6, 6.5, 3.1, 0.17, signMat('flowers'));
    win(S, 4.8, 1.6, 2.2, 1.8, 0.12, 'flowers');
    door(S, 7.4);
    // ступени к входу в «соседи»
    for (let k = 0; k < 4; k++) put(E, 9.6, 0.16, 0.5, 7.2, 0.02 + (3 - k) * 0.012, 3.2 + k * 0.55, '#98958d');
    // уступы слева: фламинго, окошки-эркеры, круглые окна
    for (const [i, nm, w] of [[23, null], [25, 'flamingo', 2.6], [20, null], [22, null]]) {
      const Q = frame(P[i], P[(i + 1) % P.length], P);
      if (Q.l < 2.6) continue;
      if (nm) {
        plane(Q, w, 1.1, 1.7, 3.5, 0.08, signMat(nm));
        door(Q, 1.7);
      }
      const s = nm ? Q.l - 1.7 : Q.l / 2;
      put(Q, 2.0, 1.5, 0.55, s, 1.9, 0.3, '#c99f83');
      win(Q, s, 1.95, 1.6, 0.9, 0.62, nm ? 'hair' : null);
      put(Q, 2.2, 0.12, 0.7, s, 2.72, 0.34, '#9a6f58');
    }
    {
      const Q = frame(P[27], P[0], P);
      for (let k = 0; k < 4; k++) {
        const s = Q.l - 2 - k * 1.7;
        solid.push(
          paint(new THREE.TorusGeometry(0.52, 0.09, 8, 26).translate(s, 2.9, 0.1).applyMatrix4(Q.m), '#8f6a56'),
          paint(new THREE.CircleGeometry(0.5, 26).translate(s, 2.9, 0.06).applyMatrix4(Q.m), '#171b1e'),
        );
        put(Q, 1.0, 0.03, 0.03, s, 2.9, 0.1, '#8f6a56');
        put(Q, 0.03, 1.0, 0.03, s, 2.9, 0.1, '#8f6a56');
      }
      plane(Q, 3.2, 0.6, 3.4, 3.3, 0.08, signMat('pets'));
      door(Q, 3.4);
      win(Q, 1.4, 1.65, 1.5, 1.8, 0.12, 'pets');
      win(Q, 5.5, 1.65, 1.5, 1.8, 0.12, 'pets');
    }
    {
      const Q = frame(P[13], P[14], P);
      plane(Q, 7, 0.65, 20, 3.4, 0.08, signMat('gym'));
      door(Q, 20, 2.2);
      for (const s of [5, 9, 13, 27, 31, 35, 39]) win(Q, s, 2.7, 2.6, 1.5);
    }
    // лоток с овощами
    {
      const x = -7.5,
        z = 238,
        a = 0.55,
        h = G.height(x, z),
        g = [
          box(4.2, 0.12, 3.4, 0, 2.62, 0.3, '#3a3d40'),
          box(4.0, 2.5, 0.1, 0, 1.3, -1.3, '#4a4f54'),
          box(0.1, 2.5, 2.4, -2, 1.3, -0.1, '#4a4f54'),
          box(0.1, 2.5, 1.2, 2, 1.3, -0.7, '#4a4f54'),
          rod([1.95, 0, 1.9], [1.95, 2.6, 1.9], 0.03, '#8d9092'),
          rod([-1.95, 0, 1.9], [-1.95, 2.6, 1.9], 0.03, '#8d9092'),
        ];
      for (let k = 0; k < 8; k++) g.push(box(0.05, 2.4, 0.05, -1.8 + k * 0.5, 1.3, -1.36, '#33373a'));
      for (const q of g) solid.push(q.rotateY(a).translate(x, h, z));
      for (const [y, n] of [[0.85, 0.9], [1.35, 0.1]]) {
        const m = new THREE.Mesh(
          new THREE.PlaneGeometry(3.6, 1.1).rotateX(-0.9).translate(0, y, n).rotateY(a).translate(x, h, z),
          new THREE.MeshBasicMaterial({ map: SIGN.fruit(), color: '#a5a298' }),
        );
        scene.add(m);
      }
      world.obb(x, z, 2.05, 1.2, a, 2.6);
      G.thaw(x, z, 3, 0.5);
    }
  } else if (b.id === 131) {
    const F = frame(P[7], P[10], P);
    body(4.3, '#c9cac8');
    const q = (s, w, kind = 'post') => {
      put(F, w, 2.5, 0.06, s, 1.6, 0.14, '#1f262b');
      for (let k = 0; k < Math.round(w / 1.2); k++) {
        const e = w / Math.round(w / 1.2);
        plane(F, e - 0.1, 2.3, s - w / 2 + e * (k + 0.5), 1.65, 0.2, showcase(kind, k % 4, e, 2.3));
      }
    };
    put(F, 3.4, 4.7, 0.9, 1.7, 2.35, 0.3, '#cfd0ce');
    q(6.4, 4.6);
    door(F, 9.6);
    plane(F, 4.4, 0.86, 7.4, 3.6, 0.1, signMat('post'));
    put(F, 1.0, 3.2, 1.3, 11.6, 1.6, 0.7, '#cfd0ce');
    q(14.4, 3.6, 'pets');
    put(F, 3.7, 0.55, 0.05, 14.4, 2.6, 0.24, '#3f8fbe');
    door(F, 17.4);
    put(F, 2, 0.4, 0.05, 17.4, 2.75, 0.2, '#3f8fbe');
    plane(F, 7.2, 0.9, 16, 3.62, 0.1, signMat('vet'));
    q(20.6, 3, 'pets');
    {
      const [x, z] = F.at(12.5, 5), h = G.height(x, z);
      solid.push(
        box(1.0, 2.1, 0.9, 0, 1.05, 0, '#4d9a3e').rotateY(0.6).translate(x, h, z),
        box(0.7, 1.2, 0.02, 0, 1.2, 0.46, '#cfe0c4').rotateY(0.6).translate(x, h, z),
      );
      world.circle(x, z, 0.65);
    }
  } else if (b.id === 128) {
    body(6.0, '#dcc68c');
    const F = frame(P[0], P[1], P);
    for (let k = 0; k < 6; k++) {
      const s = 6.6 + k * 2.2;
      solid.push(
        paint(new THREE.TorusGeometry(0.72, 0.13, 8, 28).translate(s, 4.0, 0.12).applyMatrix4(F.m), '#6c6040'),
        paint(new THREE.CircleGeometry(0.7, 28).translate(s, 4.0, 0.08).applyMatrix4(F.m), '#171b1e'),
      );
      put(F, 1.4, 0.04, 0.04, s, 4.0, 0.12, '#6c6040');
    }
    put(F, 3.2, 2.9, 1.4, 11, 1.45, 0.7, '#26292b');
    plane(F, 2.2, 2.2, 11, 1.25, 1.42, glass);
    for (const s of [2.4, 22, 25]) win(F, s, 2.4, 1.8, 1.3);
    world.seg(F.at(9.4, 1.4), F.at(12.6, 1.4));
    for (let k = 0; k < 14; k++) put(F, 0.05, 6, 0.04, 1 + k * 1.9, 3, 0.05, '#8d815e');
  } else if (b.id === 119) {
    body(4.4, '#595e63');
    const F = frame(P[3], P[0], P);
    win(F, 3.2, 1.75, 3.6, 2.1, 0.12, 'mebel');
    win(F, 13.9, 1.75, 4.2, 2.1, 0.12, 'mebel');
    put(F, 4.4, 0.14, 1.6, 8.4, 3.05, 0.8, '#2b2f32');
    door(F, 8.4, 2);
    plane(F, 6, 0.76, 8.4, 3.62, 0.1, signMat('mebel'));
    rodF(F, [15, 4.4, -4], [15, 26, -4], 0.09, '#7d8184', 0.03, 6);
    for (let y = 6; y < 25; y += 1.6) rodF(F, [14.7, y, -4], [15.3, y + 0.8, -4], 0.02, '#7d8184');
    for (let k = 0; k < 10; k++) {
      const [x, z] = F.at(-6 + k * 2.3, 13);
      if (G.roadAt(x, z) > 0.2) continue;
      for (const o of [0, 1, 2, 3]) {
        put(F, 0.5, 2.1, 0.06, -6 + k * 2.3 + o * 0.55, 1.1, 13 + (o % 2) * 0.05, '#25282b');
      }
      world.seg(F.at(-6.2 + k * 2.3, 13), F.at(-3.9 + k * 2.3, 13), -5, 2.2);
    }
  } else { // круглый белый дом в три яруса
    const c = P.reduce((s, p) => [s[0] + p[0] / P.length, s[1] + p[1] / P.length], [0, 0]),
      R = (k) => P.map((p) => [c[0] + (p[0] - c[0]) * k, c[1] + (p[1] - c[1]) * k]);
    world.ring(P, -5, 4.3);
    world.surf(P, 4.4);
    let y0 = 0;
    for (const [k, h, col] of [[1, 4.4, '#ffffff'], [0.8, 3.6, '#ffffff'], [0.5, 3.2, '#8fbfa6']]) {
      const Q = R(k);
      if (y0) {
        world.ring(Q, y0 - 0.5, y0 + h - 0.3);
        world.surf(Q, y0 + h);
      }
      Q.forEach((p, i) => {
        const q = Q[(i + 1) % Q.length], F = frame(p, q, Q);
        if (F.l < 0.2) return;
        walls.push(box(F.l + 0.12, h, 0.3, F.l / 2, y0 + h / 2, -0.1, col).applyMatrix4(F.m));
        put(F, F.l + 0.05, 1.25, 0.08, F.l / 2, y0 + h * 0.5, 0.06, '#1f262b');
        for (let s = 0.3; s < F.l; s += 1.1) put(F, 0.07, 1.25, 0.05, s, y0 + h * 0.5, 0.11, '#c9c9c4');
      });
      y0 += h;
      roof(Q, y0, M, scene, { vents: k < 0.6 ? 0 : 1, r, edge: '#9da19f' });
    }
  }
  flush();
}
