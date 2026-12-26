import * as THREE from 'three';
import { canvas, clamp } from '../core/utils.js';
import { drawStreetNames } from '../world/streets.js';

// Карта района: подложка, маршрут по дорогам и круглый радар в углу. Новый кусок города добавится сам, как только появится в данных.
const CAR = new Set(['service', 'residential', 'secondary', 'tertiary', 'unclassified', 'trunk', 'trunk_link']),
  COST = { steps: 1.3, path: 1.1 };
export function makeNav({ D, city, homes, places, streets }) {
  // ── граф дорог: точки через 7 метров (в городе через 24), общие вершины склеены ──
  const N = [],
    key = new Map(),
    node = (x, z) => {
      const i0 = Math.floor(x), j0 = Math.floor(z);
      for (let i = i0 - 1; i < i0 + 2; i++) {
        for (let j = j0 - 1; j < j0 + 2; j++) {
          for (const n of key.get(i * 8192 + j) || []) if (Math.hypot(N[n].x - x, N[n].z - z) < 0.6) return n;
        }
      }
      const k = i0 * 8192 + j0, i = N.length;
      N.push({ x, z, e: [], car: false });
      (key.get(k) || key.set(k, []).get(k)).push(i);
      return i;
    };
  const far = (a, b) =>
      Math.max(Math.abs(a[0]), Math.abs(a[1])) > 330 && Math.max(Math.abs(b[0]), Math.abs(b[1])) > 330,
    way = (P, car, cost, step, skip) => {
      for (let i = 1; i < P.length; i++) {
        const a = P[i - 1], b = P[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (l < 0.05 || skip(a, b)) continue;
        const n = Math.max(1, Math.round(l / step));
        let q = node(...a);
        for (let k = 1; k <= n; k++) {
          const w = k === n ? node(...b) : node(a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n),
            c = (l / n) * cost;
          if (w !== q) {
            N[q].e.push([w, c, car]);
            N[w].e.push([q, c, car]);
            if (car) N[q].car = N[w].car = true;
          }
          q = w;
        }
      }
    };
  for (const r of D.roads) way(r.p, CAR.has(r.k), COST[r.k] || 1, 7, far);
  for (const r of city.roads) way(r.p, r.c < 3, r.c === 0 ? 0.8 : 1, 24, (a, b) => !far(a, b));
  const cellOf = (x, z) => Math.floor(x / 24) * 4096 + Math.floor(z / 24), grid = new Map();
  N.forEach((q, i) => {
    const k = cellOf(q.x, q.z);
    (grid.get(k) || grid.set(k, []).get(k)).push(i);
  });
  const around = (x, z, R) => {
    const L = [];
    for (let i = Math.floor((x - R) / 24); i <= Math.floor((x + R) / 24); i++) {
      for (let j = Math.floor((z - R) / 24); j <= Math.floor((z + R) / 24); j++) {
        for (const n of grid.get(i * 4096 + j) || []) if (Math.hypot(N[n].x - x, N[n].z - z) <= R) L.push(n);
      }
    }
    return L;
  };
  // тропинки, что не касаются дороги, пришиваем к ближайшей точке
  for (let i = 0, n0 = N.length; i < n0; i++) {
    if (!N[i].car && N[i].e.length === 1) {
      let b = -1, d = 9;
      for (const j of around(N[i].x, N[i].z, 9)) {
        if (j === i || N[i].e[0][0] === j) continue;
        const q = Math.hypot(N[j].x - N[i].x, N[j].z - N[i].z);
        if (q < d) {
          d = q;
          b = j;
        }
      }
      if (b >= 0) {
        N[i].e.push([b, d, false]);
        N[b].e.push([i, d, false]);
      }
    }
  }
  // самый большой связный кусок для машин: из тупика по воздуху не выедешь
  {
    const seen = new Set();
    let best = [];
    N.forEach((q, i) => {
      if (!q.car || seen.has(i)) return;
      const S = [i], L = [];
      seen.add(i);
      while (S.length) {
        const k = S.pop();
        L.push(k);
        for (const [w, , c] of N[k].e) {
          if (c && !seen.has(w)) {
            seen.add(w);
            S.push(w);
          }
        }
      }
      if (L.length > best.length) best = L;
    });
    const B = new Set(best);
    N.forEach((q, i) => {
      q.main = B.has(i);
    });
  }
  const nearest = (x, z, car) => {
    let b = 0, d = 1e9;
    for (let i = 0; i < N.length; i++) {
      const q = N[i];
      if (car ? !q.main : !q.e.length) continue;
      const e = (q.x - x) ** 2 + (q.z - z) ** 2;
      if (e < d) {
        d = e;
        b = i;
      }
    }
    return b;
  };
  function route(ax, az, bx, bz, car = false) {
    const s = nearest(ax, az, car),
      t = nearest(bx, bz, car),
      g = new Float32Array(N.length).fill(1e9),
      from = new Int32Array(N.length).fill(-1),
      H = [[0, s]],
      T = N[t];
    g[s] = 0;
    const push = (v) => {
        let i = H.length;
        H.push(v);
        while (i) {
          const p = (i - 1) >> 1;
          if (H[p][0] <= H[i][0]) break;
          [H[p], H[i]] = [H[i], H[p]];
          i = p;
        }
      },
      pop = () => {
        const r = H[0], l = H.pop();
        if (H.length) {
          H[0] = l;
          let i = 0;
          for (;;) {
            let c = i * 2 + 1;
            if (c >= H.length) break;
            if (c + 1 < H.length && H[c + 1][0] < H[c][0]) c++;
            if (H[i][0] <= H[c][0]) break;
            [H[c], H[i]] = [H[i], H[c]];
            i = c;
          }
        }
        return r;
      };
    while (H.length) {
      const [, i] = pop();
      if (i === t) break;
      for (const [w, c, k] of N[i].e) {
        if (car && !k) continue;
        const q = g[i] + c;
        if (q < g[w]) {
          g[w] = q;
          from[w] = i;
          push([q + Math.hypot(N[w].x - T.x, N[w].z - T.z), w]);
        }
      }
    }
    if (from[t] < 0 && s !== t) return null;
    const L = [];
    for (let i = t; i >= 0; i = from[i]) L.push([N[i].x, N[i].z]);
    L.reverse();
    let len = 0;
    for (let i = 1; i < L.length; i++) len += Math.hypot(L[i][0] - L[i - 1][0], L[i][1] - L[i - 1][1]);
    L.len = len;
    return L;
  }

  // ── рисунок карты: один и тот же для радара (плитками) и для большой карты ──
  const F = [],
    add = (o, L) => {
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
      for (const q of L) {
        x0 = Math.min(x0, q[0]);
        x1 = Math.max(x1, q[0]);
        z0 = Math.min(z0, q[1]);
        z1 = Math.max(z1, q[1]);
      }
      const m = (o.w || 0) + 2;
      const P = new Path2D();
      L.forEach((q, i) => P[i ? 'lineTo' : 'moveTo'](q[0], q[1]));
      if (!o.w) P.closePath();
      F.push({ ...o, P, x0: x0 - m, x1: x1 + m, z0: z0 - m, z1: z1 + m });
    };
  const A = city.A;
  for (const w of A.wood) add({ f: '#1b2a20' }, w);
  for (const w of D.woods) add({ f: '#1b2a20' }, w);
  for (const w of A.park) add({ f: '#20342a' }, w);
  for (const w of [...A.water, ...D.water]) add({ f: '#23495b' }, w);
  for (const w of city.canal) add({ s: '#23495b', w: 7 }, w);
  for (const w of [...A.lot, ...D.parking]) add({ f: '#3d4447' }, w);
  for (const w of [...A.pitch, ...A.track]) add({ f: '#3f5a3a' }, w);
  for (const w of A.yard) add({ f: '#3c4a35' }, w);
  for (const q of D.play) add({ f: '#3c4a35' }, q.p);
  for (const r of city.roads) if (r.c > 2) add({ s: '#4f584f', w: 1.6, thin: 1 }, r.p);
  for (const r of city.roads) if (r.c < 3) add({ s: '#171b1c', w: r.w + 3, thin: r.c === 2 }, r.p);
  for (const r of [...city.roads].sort((a, b) => b.c - a.c)) {
    if (r.c < 3) add({ s: ['#b3a878', '#8b8f88', '#6b7170'][r.c], w: r.w + 1 }, r.p);
  }
  for (const b of city.B) if (b.surf) add({ f: b.st < 2 ? '#8f9897' : '#7d8685', o: 1 }, b.p);
  for (const b of D.buildings) {
    if (b.p.some((q) => Math.hypot(...q) < 330)) add({ f: homes.has(b.id) ? '#d9b06a' : '#9aa3a2', o: 1 }, b.p);
  }
  const paint = (px, k, x0, z0, x1, z1, all) => {
    const [c, g] = canvas(Math.round((x1 - x0) * k), Math.round((z1 - z0) * k));
    g.fillStyle = '#26302a';
    g.fillRect(0, 0, c.width, c.height);
    g.scale(k, k);
    g.translate(-x0, -z0);
    g.lineCap = g.lineJoin = 'round';
    for (const o of F) {
      if (o.x1 < x0 || o.x0 > x1 || o.z1 < z0 || o.z0 > z1 || (all && o.thin)) continue;
      if (o.f) {
        g.fillStyle = o.f;
        g.fill(o.P);
        if (o.o && !all) {
          g.strokeStyle = '#161a1b';
          g.lineWidth = 0.7;
          g.stroke(o.P);
        }
      } else {
        g.strokeStyle = o.s;
        g.lineWidth = o.w;
        g.stroke(o.P);
      }
    }
    return c;
  };
  const TS = 200,
    TK = 2,
    tiles = new Map(),
    tile = (i, j, make) => {
      const k = i + ',' + j;
      let c = tiles.get(k);
      if (c) {
        tiles.delete(k);
        tiles.set(k, c);
        return c;
      }
      if (!make) return null;
      c = paint(0, TK, i * TS - 0.5, j * TS - 0.5, (i + 1) * TS + 0.5, (j + 1) * TS + 0.5);
      tiles.set(k, c);
      if (tiles.size > 40) tiles.delete(tiles.keys().next().value);
      return c;
    };
  const ar = city.area;
  let whole = null;
  const base = () => (whole ||= paint(0, 0.7, ar.x0, ar.z0, ar.x1, ar.z1, true));
  // рисует кусок карты в уже настроенных координатах (метры). n: сколько новых плиток можно сделать за раз
  const ground = (g, x0, z0, x1, z1, fine, n = 1) => {
    if (!fine || n < 9) { if (!fine || whole) g.drawImage(base(), ar.x0, ar.z0, ar.x1 - ar.x0, ar.z1 - ar.z0); }
    if (fine) {
      for (let i = Math.floor(x0 / TS); i <= Math.floor(x1 / TS); i++) {
        for (let j = Math.floor(z0 / TS); j <= Math.floor(z1 / TS); j++) {
          const c = tile(i, j, n > 0);
          if (c) g.drawImage(c, i * TS - 0.5, j * TS - 0.5, TS + 1, TS + 1);
          else n = 0;
          if (c && !c.old) {
            c.old = true;
            n--;
          }
        }
      }
    }
  };

  const ICON = {
    home: ['#f4f4ef', 'дом'],
    shop: ['#7fd08a', 'магазин'],
    kiosk: ['#7fd08a', 'ларёк'],
    skate: ['#e0954f', 'рампа'],
    garage: ['#c9b48a', 'гаражи'],
    cop: ['#5b8cff', 'милиция'],
    me: ['#ffffff', 'ты'],
    med: ['#e2382e', 'скорая'],
    way: ['#e05fd0', 'метка'],
    job: ['#ffcf3f', 'дело'],
    mate: ['#69d3ff', 'друг'],
  };
  const nav = {
    N,
    route,
    around,
    places,
    ICON,
    way: null,
    path: null,
    job: null,
    // метка на карте и дорога к ней
    mark(x, z) {
      nav.way = x === null ? null : { x, z };
      nav.path = null;
      stamp = -9;
    },
    get goal() {
      return nav.way || nav.job;
    },
    guide(t, p, car) {
      const q = nav.goal;
      if (!q) {
        nav.path = null;
        return;
      }
      if (t - stamp < 1.2) return;
      stamp = t;
      const d = Math.hypot(q.x - p.x, q.z - p.z);
      if (nav.way && d < 7) {
        nav.mark(null);
        return;
      }
      nav.path = d < 14 ? null : route(p.x, p.z, q.x, q.z, car);
    },
    line(g, f, w) {
      const q = nav.path;
      if (!q) return;
      g.beginPath();
      q.forEach((v, i) => {
        const [x, y] = f(v[0], v[1]);
        g[i ? 'lineTo' : 'moveTo'](x, y);
      });
      g.lineWidth = w;
      g.strokeStyle = nav.way ? '#e05fd0' : '#ffcf3f';
      g.lineCap = g.lineJoin = 'round';
      g.stroke();
    },
    dot(g, x, y, kind, r = 5, a = 0) {
      const c = ICON[kind][0];
      g.save();
      g.translate(x, y);
      g.fillStyle = c;
      g.strokeStyle = 'rgba(8,10,11,.9)';
      g.lineWidth = 1.6;
      g.beginPath();
      if (kind === 'me') {
        g.rotate(a);
        g.moveTo(0, -r * 1.5);
        g.lineTo(r, r);
        g.lineTo(0, r * 0.5);
        g.lineTo(-r, r);
        g.closePath();
      } else if (kind === 'home') {
        g.moveTo(-r * 1.2, 0);
        g.lineTo(0, -r * 1.2);
        g.lineTo(r * 1.2, 0);
        g.lineTo(r * 0.8, 0);
        g.lineTo(r * 0.8, r);
        g.lineTo(-r * 0.8, r);
        g.lineTo(-r * 0.8, 0);
        g.closePath();
      } else if (kind === 'job' || kind === 'way') {
        g.moveTo(0, -r * 1.3);
        g.lineTo(r * 1.1, 0);
        g.lineTo(0, r * 1.3);
        g.lineTo(-r * 1.1, 0);
        g.closePath();
      } else if (kind === 'med') {
        const w = r * 0.42;
        for (const [a, b] of [[r * 1.15, w], [w, r * 1.15]]) g.rect(-a, -b, a * 2, b * 2);
        g.stroke();
        g.fill();
        g.restore();
        return;
      } else if (kind === 'shop' || kind === 'kiosk' || kind === 'garage') {
        g.rect(-r * 0.85, -r * 0.85, r * 1.7, r * 1.7);
      } else g.arc(0, 0, r, 0, 7);
      g.fill();
      g.stroke();
      g.restore();
    },
    blips: () => [],
  };
  let stamp = -9;

  // ── радар ──
  const cv = document.getElementById('radar'), q = cv.getContext('2d'), P = 336;
  cv.width = cv.height = P;
  let tick = 0, streetT = -9;
  const caption = document.getElementById('street');
  nav.radar = (t, p, yaw, sp, stars) => {
    if (t - tick < 0.05 && t >= tick) return;
    tick = t;
    if (Math.abs(t - streetT) > 0.6) {
      streetT = t;
      const s = streets.at(p.x, p.z);
      caption.textContent = s ? s.label : 'дворы';
    }
    const R = P / 2,
      z = 2.5 - clamp(sp / 14, 0, 1) * 1.15,
      c = Math.cos(yaw),
      s = Math.sin(yaw),
      f = (x, y) => {
        const dx = (x - p.x) * z, dy = (y - p.z) * z;
        return [R + dx * c - dy * s, R + dx * s + dy * c];
      };
    q.clearRect(0, 0, P, P);
    q.save();
    q.beginPath();
    q.arc(R, R, R - 4, 0, 7);
    q.clip();
    q.fillStyle = '#26302a';
    q.fillRect(0, 0, P, P);
    q.save();
    q.translate(R, R);
    q.rotate(yaw);
    q.scale(z, z);
    q.translate(-p.x, -p.z);
    const rr = R / z * 1.02;
    ground(q, p.x - rr, p.z - rr, p.x + rr, p.z + rr, true);
    q.restore();
    nav.line(q, f, 9);
    if (stars.n) {
      q.fillStyle = Math.sin(t * 9) > 0 ? 'rgba(40,80,255,.17)' : 'rgba(255,40,30,.15)';
      q.fillRect(0, 0, P, P);
    }
    const put = (x, y, k, r, a) => {
      let [u, v] = f(x, y);
      const d = Math.hypot(u - R, v - R), m = R - 17;
      if (d > m) {
        if (!['job', 'way', 'home', 'cop', 'med'].includes(k)) return;
        u = R + ((u - R) / d) * m;
        v = R + ((v - R) / d) * m;
      }
      nav.dot(q, u, v, k, r, a);
    };
    for (const o of places) put(o.x, o.z, o.kind, 8);
    for (const b of nav.blips()) put(b.x, b.z, b.k, b.k === 'cop' ? 9 : 8);
    if (nav.way) put(nav.way.x, nav.way.z, 'way', 10);
    if (nav.job) put(nav.job.x, nav.job.z, 'job', 11);
    nav.dot(q, R, R, 'me', 11, 0);
    q.restore();
    q.lineWidth = 5;
    q.strokeStyle = 'rgba(8,10,11,.85)';
    q.beginPath();
    q.arc(R, R, R - 4, 0, 7);
    q.stroke();
  };

  // ── большая карта: тащить, крутить колесо, клик ставит метку, маршрут рисуется сам ──
  const bx = document.getElementById('map'), bc = bx.querySelector('canvas'), bi = bx.querySelector('p');
  let cx = 0, cz = 0, sc = 1, me = null, yw = 0, raf = 0, api = null;
  const fing = new Map();
  let moved = 0, pin = 0;
  const lim = () => {
      const w = bc.clientWidth, h = bc.clientHeight;
      sc = clamp(sc, Math.max(0.16, Math.min(w / (ar.x1 - ar.x0), h / (ar.z1 - ar.z0))), 5);
      cx = clamp(cx, ar.x0, ar.x1);
      cz = clamp(cz, ar.z0, ar.z1);
    },
    at = (e) => {
      const r = bc.getBoundingClientRect(), t = api.turned();
      let x = e.clientX - r.left, y = e.clientY - r.top;
      if (t) [x, y] = [e.clientY - r.top, r.right - e.clientX];
      return [x - bc.clientWidth / 2, y - bc.clientHeight / 2];
    };
  const zoomAt = (k, x, y) => {
    const X = cx + x / sc, Z = cz + y / sc;
    sc *= k;
    lim();
    cx = X - x / sc;
    cz = Z - y / sc;
    lim();
  };
  function draw() {
    if (!nav.open) return;
    raf = requestAnimationFrame(draw);
    const w = bc.clientWidth, h = bc.clientHeight, d = Math.min(devicePixelRatio, 2);
    if (bc.width !== Math.round(w * d) || bc.height !== Math.round(h * d)) {
      bc.width = Math.round(w * d);
      bc.height = Math.round(h * d);
    }
    const g = bc.getContext('2d');
    g.setTransform(d, 0, 0, d, 0, 0);
    g.fillStyle = '#141a17';
    g.fillRect(0, 0, w, h);
    g.save();
    g.translate(w / 2, h / 2);
    g.scale(sc, sc);
    g.translate(-cx, -cz);
    ground(g, cx - w / 2 / sc, cz - h / 2 / sc, cx + w / 2 / sc, cz + h / 2 / sc, sc > 0.95, 1);
    g.restore();
    const f = (x, z) => [w / 2 + (x - cx) * sc, h / 2 + (z - cz) * sc];
    drawStreetNames(g, streets, f, sc, w, h);
    nav.line(g, f, 5);
    const label = (x, y, t) => {
      g.font = '600 13px system-ui, sans-serif';
      g.textAlign = 'center';
      g.lineWidth = 4;
      g.strokeStyle = 'rgba(10,12,12,.9)';
      g.strokeText(t, x, y);
      g.fillStyle = '#f4f4ef';
      g.fillText(t, x, y);
    };
    for (const o of places) {
      const [x, y] = f(o.x, o.z);
      nav.dot(g, x, y, o.kind, 7);
      label(x, y - 13, ICON[o.kind][1]);
    }
    for (const b of nav.blips()) {
      const [x, y] = f(b.x, b.z);
      nav.dot(g, x, y, b.k, 6);
      if (b.k === 'mate') label(x, y - 11, b.name || 'друг');
    }
    for (const k of ['way', 'job']) {
      if (nav[k]) {
        const [x, y] = f(nav[k].x, nav[k].z);
        nav.dot(g, x, y, k, 9);
      }
    }
    {
      const [x, y] = f(me.x, me.z);
      nav.dot(g, x, y, 'me', 10, -yw);
    }
    const L = nav.path?.len;
    bi.textContent = nav.goal
      ? (L
        ? 'до метки ' + (L > 950 ? (L / 1000).toFixed(1).replace('.', ',') + ' км' : Math.round(L / 10) * 10 + ' м')
        : 'метка рядом')
      : api.touch
      ? 'нажми на место, чтобы поставить метку'
      : 'клик: метка, колесо: масштаб, тащи мышкой';
  }
  nav.open = false;
  nav.show = (p, yaw, a) => {
    api = a;
    me = p;
    yw = yaw;
    cx = p.x;
    cz = p.z;
    sc = a.touch ? 0.9 : 1.3;
    nav.open = true;
    bx.classList.add('on');
    lim();
    cancelAnimationFrame(raf);
    draw();
  };
  nav.hide = () => {
    nav.open = false;
    bx.classList.remove('on');
    cancelAnimationFrame(raf);
    fing.clear();
  };
  bc.addEventListener('wheel', (e) => {
    e.preventDefault();
    e.stopPropagation();
    zoomAt(Math.exp(-clamp(e.deltaY, -60, 60) * 0.006), ...at(e));
  }, { passive: false });
  bc.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (e.button === 2) {
      nav.mark(null);
      return;
    }
    try {
      bc.setPointerCapture(e.pointerId);
    } catch { /* палец уже убрали */ }
    fing.set(e.pointerId, at(e));
    if (fing.size === 1) moved = 0;
    else {
      moved = 99;
      pin = 0;
    }
  });
  bc.addEventListener('pointermove', (e) => {
    const o = fing.get(e.pointerId);
    if (!o) return;
    const n = at(e);
    if (fing.size === 1) {
      moved += Math.hypot(n[0] - o[0], n[1] - o[1]);
      if (moved > 7) {
        cx -= (n[0] - o[0]) / sc;
        cz -= (n[1] - o[1]) / sc;
        lim();
      }
    }
    fing.set(e.pointerId, n);
    if (fing.size === 2) {
      const [a, b] = [...fing.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (pin) zoomAt(d / pin, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
      pin = d;
    }
  });
  const drop = (e) => {
    const o = fing.get(e.pointerId);
    if (!o) return;
    fing.delete(e.pointerId);
    pin = 0;
    if (e.type === 'pointerup' && !fing.size && moved <= 7) {
      const x = clamp(cx + o[0] / sc, ar.x0, ar.x1), z = clamp(cz + o[1] / sc, ar.z0, ar.z1);
      if (nav.way && Math.hypot(nav.way.x - x, nav.way.z - z) * sc < 16) nav.mark(null);
      else {
        nav.mark(x, z);
        nav.guide(1e9, me, api.car());
        stamp = -9;
      }
    }
  };
  bc.addEventListener('pointerup', drop);
  bc.addEventListener('pointercancel', drop);
  bc.addEventListener('contextmenu', (e) => e.preventDefault());
  return nav;
}

// столб света над целью
export function makeBeam(scene, rigid) {
  const [c, g] = canvas(4, 64), q = g.createLinearGradient(0, 0, 0, 64);
  q.addColorStop(0, 'rgba(255,205,60,0)');
  q.addColorStop(1, 'rgba(255,205,60,.75)');
  g.fillStyle = q;
  g.fillRect(0, 0, 4, 64);
  const m = new THREE.Mesh(
    new THREE.CylinderGeometry(1.5, 1.5, 2.2, 36, 1, true).translate(0, 1.1, 0),
    new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(c),
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
    }),
  );
  m.visible = false;
  m.userData.live = true;
  m.renderOrder = 3;
  scene.add(rigid(m));
  return m;
}
