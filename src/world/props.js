import * as THREE from 'three';
import { box, merge, rng, rod, smooth } from '../core/utils.js';
import { EXTRA } from '../core/config.js';
import { buildWoodenBenches } from './benches.js';

const V = THREE.Vector3;

// Корпус сужается книзу. Для подвижных баков main.js кеширует геометрию по цвету.
function binParts(c) {
  const steel = '#64665e', paint = new THREE.Color(c).lerp(new THREE.Color('#44594e'), 0.42), dark = '#1a2020';
  const shell = box(1.14, 0.91, 0.79, 0, 0.68, 0, paint);
  const p = shell.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const taper = 0.86 + 0.14 * smooth(0.20, 1.08, p.getY(i));
    p.setXYZ(i, p.getX(i) * taper, p.getY(i), p.getZ(i) * taper);
  }
  shell.computeVertexNormals();
  const parts = [
    shell,
    box(1.21, 0.079, 0.883, 0, 1.124, 0, dark),
    box(1.205, 0.068, 0.88, 0, 1.177, 0, paint, 0.041),
    box(1.19, 0.022, 0.846, 0, 1.21, 0, '#444a46', 0.041),
    box(1.15, 0.048, 0.8, 0, 1.036, 0, paint),
  ];
  for (const s of [-1, 1]) {
    const x = s * 0.48;
    for (const b of [-1, 1]) {
      const z = b * 0.30;
      parts.push(
        box(0.105, 0.105, 0.1, x * 0.89, 0.193, z, steel),
        rod([x * 0.89 - 0.036, 0.092, z], [x * 0.89 + 0.036, 0.092, z], 0.085, '#151616', 0.085, 20),
        rod([x * 0.89 - 0.038, 0.092, z], [x * 0.89 + 0.038, 0.092, z], 0.048, '#60615d', 0.048, 16),
        rod([x * 0.89 - 0.04, 0.092, z], [x * 0.89 + 0.04, 0.092, z], 0.018, dark),
      );
      parts.push(box(0.064, 0.78, 0.024, s * 0.405, 0.655, b * 0.373, '#3b463f', b * -0.055));
      for (let i = 0; i < 5; i++) {
        parts.push(
          box(
            0.079,
            0.039,
            0.005,
            s * 0.404,
            0.819 + i * 0.035,
            b * (0.392 + i * 0.0022),
            i % 2 ? '#b8b2a1' : '#973424',
            b * -0.044,
            0,
            b * 0.23,
          ),
        );
      }
    }
    parts.push(rod([s * 0.59, 0.933, -0.19], [s * 0.59, 0.933, 0.19], 0.021, steel));
    for (const y of [0.35, 0.96]) parts.push(box(0.74, 0.023, 0.013, 0, y, s * (0.33 + y * 0.059), paint));
    parts.push(box(0.24, 0.13, 0.009, -0.115, 0.84, s * 0.384, '#9b9d89', -s * 0.06));
    for (let j = 0; j < 4; j++) {
      parts.push(box(j === 0 ? 0.178 : 0.15, 0.008, 0.004, -0.115, 0.87 - j * 0.019, s * 0.391, '#36433f'));
    }
    parts.push(rod([-0.35, 1.085, s * 0.474], [0.35, 1.085, s * 0.474], 0.017, steel));
    for (const t of [-1, 1]) parts.push(box(0.045, 0.054, 0.123, t * 0.33, 1.085, s * 0.435, dark));
  }
  for (let i = -3; i <= 3; i++) parts.push(box(0.032, 0.026, 0.64, i * 0.157, 1.232, 0, '#363d37', 0.041));
  return parts;
}

export function buildProps(scene, D, M, world, G, info) {
  const r = rng(88), L = [], C = [], wooden = [], y = (x, z) => G.height(x, z);
  const put = (arr, parts, x, z, a = 0, dy = 0) => {
    const h = y(x, z) + dy;
    for (const p of parts) arr.push(p.rotateY(a).translate(x, h, z));
  };

  // забор садика: бордовые прутья, разрывы там, где проходит дорога или дорожка
  const bar = '#6d2b2b';
  const fence = (p) => {
    for (let i = 0; i < p.length - 1; i++) {
      const [a, b] = [p[i], p[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / 2.5));
      for (let k = 0; k < n; k++) {
        const s = [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n],
          e = [a[0] + ((b[0] - a[0]) * (k + 1)) / n, a[1] + ((b[1] - a[1]) * (k + 1)) / n],
          c = [(s[0] + e[0]) / 2, (s[1] + e[1]) / 2];
        if (Math.hypot(...c) > 285) continue;
        if ([s, c, e].some((q) => G.roadAt(...q) > 0.35 || G.walkAt(...q) > 0.75)) continue;
        const w = l / n,
          P = [
            box(0.12, 1.95, 0.12, -w / 2, 0.95, 0, bar),
            box(w, 0.04, 0.035, 0, 1.62, 0, bar),
            box(w, 0.04, 0.035, 0, 0.28, 0, bar),
          ];
        for (let q = 1; q < 17; q++) P.push(box(0.018, 1.6, 0.018, -w / 2 + (w * q) / 17, 0.98, 0, bar));
        put(L, P, ...c, -Math.atan2(b[1] - a[1], b[0] - a[0]));
        world.seg(s, e, -5, 1.6, false);
      }
    }
  };
  D.fences.filter((f) => f.k === 'fence' || f.k === 'kinder').forEach((f) => fence(f.p));

  // низкие зелёные оградки у газонов вдоль дома
  for (const e of info.lowFences) {
    const [a, b] = e, l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(l / 2);
    for (let k = 0; k < n; k++) {
      const c = [a[0] + ((b[0] - a[0]) * (k + 0.5)) / n, a[1] + ((b[1] - a[1]) * (k + 0.5)) / n],
        w = l / n,
        g = '#46544c';
      if (G.walkAt(...c) > 0.3 || G.roadAt(...c) > 0.3 || r() < 0.12) continue;
      const P = [
        rod([-w / 2, 0, 0], [-w / 2, 0.62, 0], 0.022, g),
        rod([-w / 2, 0.58, 0], [w / 2, 0.58, 0], 0.016, g),
        rod([-w / 2, 0.2, 0], [w / 2, 0.2, 0], 0.012, g),
      ];
      for (let q = 1; q < 7; q++) {
        P.push(rod([-w / 2 + (w * q) / 7, 0.2, 0], [-w / 2 + (w * q) / 7, 0.58, 0], 0.007, g, 0.007, 4));
      }
      put(L, P, ...c, -Math.atan2(b[1] - a[1], b[0] - a[0]) + r.range(-0.03, 0.03));
      world.seg(
        [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n],
        [a[0] + ((b[0] - a[0]) * (k + 1)) / n, a[1] + ((b[1] - a[1]) * (k + 1)) / n],
        -5,
        0.3,
        false,
      );
    }
  }

  // теплотрассы в жёлтой обмотке
  const pipe = '#a89a72', leg = '#4a2a24';
  for (const p of EXTRA.pipes) {
    for (const off of p.double ? [-0.32, 0.32] : [0]) {
      const pts = p.pts.map((q) => new V(q[0], p.h + off * 0.15, q[1] + off * 1.4)), arch = p.h > 2;
      if (arch) {
        pts.unshift(pts[0].clone().setY(0));
        pts.push(pts.at(-1).clone().setY(0));
      }
      for (let i = 1; i < pts.length; i++) {
        L.push(
          rod(pts[i - 1].toArray(), pts[i].toArray(), p.r, pipe, p.r, 14),
          new THREE.SphereGeometry(p.r * 1.12, 12, 8).translate(...pts[i].toArray()).toNonIndexed(),
        );
      }
      if (arch) {
        for (const q of p.pts) {
          L.push(box(0.16, p.h, 0.16, q[0] + 0.3, p.h / 2, q[1] + 0.2, leg));
          world.circle(q[0], q[1], 0.35);
        }
      } else {for (let i = 1; i < p.pts.length; i++) {
          world.seg(p.pts[i - 1], p.pts[i], -5, 0.7, false);
          for (let k = 0; k < 3; k++) {
            const t = (k + 0.5) / 3;
            C.push(
              box(
                0.5,
                0.6,
                1.3,
                p.pts[i - 1][0] + (p.pts[i][0] - p.pts[i - 1][0]) * t,
                0.25,
                p.pts[i - 1][1] + (p.pts[i][1] - p.pts[i - 1][1]) * t,
                '#8c8a85',
              ),
            );
          }
        }}
    }
  }
  for (let i = 0; i < L.length; i++) {
    if (!L[i].attributes.color) {
      const n = L[i].attributes.position.count, c = new THREE.Color(pipe), a = new Float32Array(n * 3);
      for (let k = 0; k < n; k++) a.set([c.r, c.g, c.b], k * 3);
      L[i].deleteAttribute('uv');
      L[i].setAttribute('color', new THREE.BufferAttribute(a, 3));
    }
  }

  // фонари-шары вдоль проездов
  for (const [x, z] of info.lamps) {
    put(
      L,
      [rod([0, 0, 0], [0, 3.7, 0], 0.062, '#4c5152', 0.045), rod([0, 0, 0], [0, 0.8, 0], 0.09, '#4c5152', 0.08)],
      x,
      z,
      0,
    );

    const b = new THREE.SphereGeometry(0.21, 18, 12).toNonIndexed();
    b.deleteAttribute('uv');
    const n = b.attributes.position.count;
    b.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(0.62), 3));
    L.push(b.translate(x, y(x, z) + 3.88, z));
    world.circle(x, z, 0.1);
  }

  // лавки, урны, баки
  const urn = () => [box(0.4, 0.55, 0.4, 0, 0.27, 0, '#8b8983'), box(0.3, 0.02, 0.3, 0, 0.55, 0, '#111')];
  const blue = () => {
    const c = '#27407e', P = [-0.17, 0, 0.17].map((z) => box(1.9, 0.045, 0.12, 0, 0.46, z, c));
    for (const h of [0.72, 0.92]) P.push(box(1.9, 0.11, 0.035, 0, h, -0.3 - (h - 0.72) * 0.3, c, -0.25));
    for (const s of [-0.72, 0.72]) {
      P.push(
        rod([s, 0, 0.2], [s, 0.44, 0.17], 0.022, c),
        rod([s, 0, -0.32], [s, 0.44, -0.2], 0.022, c),
        rod([s, 0.44, 0.2], [s, 0.44, -0.24], 0.022, c),
        rod([s, 0.44, -0.24], [s, 1.0, -0.4], 0.022, c),
      );
    }
    return P;
  };
  for (const b of info.benches) {
    if (b.blue) put(L, blue(), b.x, b.z, b.a);
    else wooden.push(b);
    world.obb(b.x, b.z, 0.95, 0.28, b.a, 0.5);
    if (b.urn !== false) {
      const u = [b.x + Math.cos(b.a) * 1.4, b.z - Math.sin(b.a) * 1.4];
      put(C, urn(), ...u, b.a);
      world.circle(...u, 0.26);
    }
  }
  buildWoodenBenches(scene, wooden, G);
  info.binGeo = (c) => merge(binParts(c));
  for (const b of info.bins) {
    if (info.loose) break;
    put(L, binParts(b[3] || r.pick(['#23282a', '#26352b', '#2a2d2f'])), b[0], b[1], b[2] || 0);
    world.obb(b[0], b[1], 0.62, 0.45, b[2] || 0);
  }

  // площадки: качели, песочница, горка, грибок, рукоход
  const paintC = ['#6f2f2b', '#33506a', '#8a7a34', '#3f5f49'];
  const swing = () => {
    const c = r.pick(paintC), P = [];
    for (const s of [-1.3, 1.3]) {
      P.push(rod([s, 0, -0.8], [s, 2.2, 0], 0.035, c), rod([s, 0, 0.8], [s, 2.2, 0], 0.035, c));
    }
    P.push(rod([-1.4, 2.2, 0], [1.4, 2.2, 0], 0.04, c));
    for (const s of [-0.75, 0.05]) {
      P.push(
        rod([s, 2.2, 0], [s, 0.5, 0.1], 0.009, '#555', 0.009, 4),
        rod([s + 0.6, 2.2, 0], [s + 0.6, 0.5, 0.1], 0.009, '#555', 0.009, 4),
        box(0.62, 0.04, 0.24, s + 0.3, 0.5, 0.1, '#5a4636'),
      );
    }
    return P;
  };
  const sand = () => [
    box(2.6, 0.32, 0.12, 0, 0.16, 1.3, '#7a4038'),
    box(2.6, 0.32, 0.12, 0, 0.16, -1.3, '#3e5a6a'),
    box(0.12, 0.32, 2.6, 1.3, 0.16, 0, '#8a7a34'),
    box(0.12, 0.32, 2.6, -1.3, 0.16, 0, '#7a4038'),
  ];
  const slide = () => {
    const c = r.pick(paintC), P = [box(0.9, 0.06, 0.9, 0, 1.5, 0, '#5c4a3a')];
    for (const a of [-0.42, 0.42]) {
      for (const b of [-0.42, 0.42]) P.push(rod([a, 0, b], [a, 2.35, b], 0.035, c));
      P.push(rod([a, 2.3, -0.42], [a, 2.3, 0.42], 0.025, c));
      P.push(box(0.03, 0.2, 2.75, a * 0.72, 0.85, 1.6, c, 0.6));
    }
    P.push(box(0.58, 0.03, 2.75, 0, 0.78, 1.6, '#8f9496', 0.6));
    for (let i = 0; i < 6; i++) {
      P.push(
        rod(
          [-0.42, 0.22 + i * 0.24, -0.5 - (5 - i) * 0.12],
          [0.42, 0.22 + i * 0.24, -0.5 - (5 - i) * 0.12],
          0.018,
          '#777',
        ),
      );
    }
    return P;
  };
  const shroom = () => {
    const c = new THREE.ConeGeometry(1.35, 0.6, 9).toNonIndexed();
    c.deleteAttribute('uv');
    const n = c.attributes.position.count, k = new THREE.Color('#7b2f2a'), a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set([k.r, k.g, k.b], i * 3);
    c.setAttribute('color', new THREE.BufferAttribute(a, 3));
    return [rod([0, 0, 0], [0, 2.1, 0], 0.07, '#c2bdb0'), c.translate(0, 2.2, 0)];
  };
  const arcs = () => {
    const P = [];
    for (let i = 0; i < 5; i++) {
      const c = paintC[i % 4];
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * Math.PI, b = ((k + 1) / 10) * Math.PI;
        P.push(
          rod(
            [Math.cos(a) * 1.4, Math.sin(a) * 1.5, i * 0.5 - 1],
            [Math.cos(b) * 1.4, Math.sin(b) * 1.5, i * 0.5 - 1],
            0.024,
            c,
            0.024,
            5,
          ),
        );
      }
    }
    for (let k = 1; k < 10; k++) {
      const a = (k / 10) * Math.PI;
      P.push(
        rod(
          [Math.cos(a) * 1.4, Math.sin(a) * 1.5, -1],
          [Math.cos(a) * 1.4, Math.sin(a) * 1.5, 1],
          0.018,
          '#6b6b66',
          0.018,
          4,
        ),
      );
    }
    return P;
  };
  const carpet = () => [
    rod([-1.3, 0, 0], [-1.3, 1.9, 0], 0.04, '#59605c'),
    rod([1.3, 0, 0], [1.3, 1.9, 0], 0.04, '#59605c'),
    rod([-1.3, 1.9, 0], [1.3, 1.9, 0], 0.035, '#59605c'),
    rod([-1.3, 1.35, 0.3], [1.3, 1.35, 0.3], 0.03, '#59605c'),
    rod([-1.3, 1.35, 0], [-1.3, 1.35, 0.3], 0.03, '#59605c'),
    rod([1.3, 1.35, 0], [1.3, 1.35, 0.3], 0.03, '#59605c'),
  ];
  const kit = { swing, sand, slide, shroom, arcs, carpet },
    rad = { swing: 1.0, sand: 1.5, slide: 0.8, shroom: 0.14, arcs: 1.3, carpet: 0 };
  for (const e of info.play) {
    if (G.roadAt(e.x, e.z) > 0.2) continue;
    put(L, kit[e.k](), e.x, e.z, e.a);
    if (e.k === 'carpet') {
      for (const s of [-1.3, 1.3]) world.circle(e.x + Math.cos(e.a) * s, e.z - Math.sin(e.a) * s, 0.1);
    } else if (e.k === 'swing') {
      for (const s of [-1.3, 1.3]) world.circle(e.x + Math.cos(e.a) * s, e.z - Math.sin(e.a) * s, 0.4);
    } else if (e.k !== 'sand') world.circle(e.x, e.z, rad[e.k]);
  }

  for (const [arr, m] of [[L, M.prop], [C, M.concrete]]) {
    if (!arr.length) continue;
    const q = new THREE.Mesh(merge(arr), m);
    q.castShadow = q.receiveShadow = true;
    scene.add(q);
  }
}

// небольшие постройки: подстанция, гаражи, веранды
export function buildShed(scene, b, ring, M, world, style) {
  const L = [],
    h = style === 'veranda' ? 2.7 : b.kind === 'garages' ? 2.5 : 3.3,
    wallC = {
      garages: '#8a8781',
      service: '#a39a86',
      warehouse: '#8d9194',
      veranda: '#a98f62',
    }[style === 'veranda' ? 'veranda' : b.kind] || '#9a968c';
  let long = 0, best = 0;
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (l > best) {
      best = l;
      long = i;
    }
  });
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length],
      l = Math.hypot(q[0] - p[0], q[1] - p[1]),
      a = -Math.atan2(q[1] - p[1], q[0] - p[0]),
      x = (p[0] + q[0]) / 2,
      z = (p[1] + q[1]) / 2;
    const add = (g) => L.push(g.rotateY(a).translate(x, 0, z));
    if (style === 'veranda' && i === long) {
      for (const s of [-1, 0, 1]) add(box(0.14, h, 0.14, s * (l / 2 - 0.1), h / 2, 0, '#8c7a55'));
      world.circle(p[0], p[1], 0.1);
      return;
    }
    add(box(l + 0.2, h, 0.2, 0, h / 2, -0.1, wallC));
    world.seg(p, q);
    if (b.kind === 'garages' && i === long) {
      for (let k = 0, n = Math.max(1, Math.round(l / 3.2)); k < n; k++) {
        add(
          box(
            2.6,
            2.1,
            0.06,
            -l / 2 + ((k + 0.5) * l) / n,
            1.1,
            0.03,
            ['#4c5a50', '#5b3a33', '#5f6569', '#3f4c57'][k % 4],
          ),
        );
      }
    }
    if (b.kind === 'service' && l > 3) {
      add(box(1.5, 2.1, 0.06, -l * 0.2, 1.15, 0.03, '#48706f'));
      if (l > 5) add(box(1.2, 0.5, 0.05, l * 0.25, 2.5, 0.02, '#3c3a35'));
    }
  });
  const sh = new THREE.Shape(ring.map((p) => new THREE.Vector2(p[0], -p[1])));
  const top = new THREE.ExtrudeGeometry(sh, {
    depth: 0.18,
    bevelEnabled: true,
    bevelSize: 0.22,
    bevelThickness: 0.02,
    bevelSegments: 1,
  }).rotateX(-Math.PI / 2).translate(0, h, 0);
  top.deleteAttribute('uv');
  const n = top.attributes.position.count;
  top.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(0.13), 3));
  L.push(top.index ? top.toNonIndexed() : top);
  const m = new THREE.Mesh(merge(L), b.kind === 'service' ? M.brick : M.concrete);
  m.castShadow = m.receiveShadow = true;
  scene.add(m);
}
