// Растровые карты города «что где лежит»: дома, дороги, вода, лес, дворы. По ним город расставляет деревья и мелочи,
// а прохожие узнают, где тротуар. Рисует их фоновый поток: заливка и чтение точек занимают сотни миллисекунд
import { ahead, leaf } from '../core/remote.js';
import { Q } from '../core/quality.js';
import { canvas } from '../core/utils.js';
import { AREA, TOWN } from './area.js';
import { LANES } from './town-street.js';
import { BLUFF, HERE as BYRIVER, PLOT_LANES, SANDS } from './village-plot.js';

// линия карты: первые s чисел это свойства, дальше сдвиги в дециметрах
export const dec = (q, s = 0) => {
  const o = [];
  let x = 0, y = 0;
  for (let i = s; i < q.length; i += 2) {
    x += q[i];
    y += q[i + 1];
    o.push([x / 10, y / 10]);
  }
  return o;
};
const W = AREA.x1 - AREA.x0, H = AREA.z1 - AREA.z0;
// GC: клетка карты, метров. Город большой, на телефоне клетка чуть крупнее
export const GC = Math.max(Q.by(2, 2.5, 3, 3.5), Math.sqrt(W * H / Q.by(9e6, 6e6, 4e6, 3e6)));
export const gw = Math.round(W / GC);
export const gh = Math.round(H / GC);

const layer = (draw) => {
  const [c, g] = canvas(gw, gh, true);
  g.fillStyle = '#000';
  g.fillRect(0, 0, gw, gh);
  g.lineCap = g.lineJoin = 'round';
  g.globalCompositeOperation = 'lighter';
  const X = (x) => (x - AREA.x0) / GC,
    Z = (z) => (z - AREA.z0) / GC,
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
      g.lineWidth = w / GC;
      path(p);
      g.stroke();
    },
  });
  const data = g.getImageData(0, 0, gw, gh).data;
  c.width = c.height = 0;
  return data;
};

// b дома, r дороги, a площади (вода, лес, стоянки), rail рельсы: всё как лежит в файле карты.
// В картах по четыре байта на клетку. m1: дом, проезд, дорожка или вода. m2: лес, парк, пусто. m3: рядом дом, рядом улица
export const cityMaps = leaf('карты города', (b, r, a, rail) => {
  const B = b.map((q) => ({ st: q[0], lv: q[1], p: dec(q, 2) })),
    roads = r.map((q) => ({ c: q[0], w: q[1] / 10, p: dec(q, 3) })),
    A = {};
  if (TOWN) { for (const q of [...LANES, ...PLOT_LANES]) roads.push(q); } // улицы, которых нет в файле карты: те же, что в city.js
  for (const k in a) A[k] = a[k].map((q) => dec(q));
  const canal = A.canal || [];
  const m1 = layer((d) => {
    for (const b of B) {
      d.fill(b.p, '#f00');
      d.line([...b.p, b.p[0]], 5, '#f00');
      if (b.lv > 1 || b.st === 3) d.line([...b.p, b.p[0]], 2.6, '#f0f'); // на отмостке трава не растёт
    }
    for (const q of roads) if (q.c < 3) d.line(q.p, q.w, '#0f0');
    for (const p of A.lot) d.fill(p, '#0f0');
    for (const q of roads) if (q.c > 2) d.line(q.p, q.w + 1, '#00f');
    // в воде ни травы, ни деревьев
    for (const p of A.water) d.fill(p, '#00f');
    for (const p of canal) d.line(p, 7.5, '#00f');
  });
  const m2 = layer((d) => {
    for (const p of A.wood) d.fill(p, '#f00');
    for (const p of A.park) d.fill(p, '#0f0');
    for (const p of [...A.water, ...A.pitch, ...A.yard, ...A.track, ...(A.field || []), ...SANDS]) d.fill(p, '#00f');
    if (BYRIVER) d.line(BLUFF, 9, '#00f');
    if (TOWN) { for (const q of rail) d.line(dec(q), 9, '#00f'); }
    for (const p of canal) d.line(p, 9, '#00f');
  });
  const m3 = layer((d) => {
    for (const b of B) d.line([...b.p, b.p[0]], 64, '#f00');
    for (const q of roads) if (q.c < 3) d.line(q.p, 44, '#0f0');
  });
  return { m1, m2, m3 };
});
export const orderMaps = (D) => ahead('карты города', [D.city.b, D.city.r, D.city.a, D.town?.x.rail || []]);
