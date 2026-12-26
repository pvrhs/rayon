import * as THREE from 'three';
import { box, canvas, merge, paint, rng, rod, tex } from '../core/utils.js';
import { goods } from './landmarks.js';
import { PEOPLE } from '../characters/residents.js';
import { makePerson } from '../characters/figure.js';
import { S } from '../core/seasons.js';
import { tagOn } from './street.js';

// Мелочи двора: ларёк у остановки, объявления под козырьком пятого подъезда, клумбы, вкладыши.
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  pic = (w, h, bg, draw) => {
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
const cyl = (R, h, x, y, z, c, n = 20, R2 = R) => paint(new THREE.CylinderGeometry(R2, R, h, n).translate(x, y, z), c);

export function buildYard({ scene, D, M, world, G, near, trees, hp, out, porches, benches, stair, touch }) {
  const r = rng(1990), L = [], spots = [], extra = { spots, L, inserts: [] }, taken = [];
  const free = (x, z, R) => {
    if (near(x, z) < R + 0.5 || G.roadAt(x, z) > 0.04 || G.walkAt(x, z) > 0.12) return false;
    for (let a = 0; a < 6; a++) {
      const X = x + Math.cos(a * 1.047) * R, Z = z + Math.sin(a * 1.047) * R;
      if (G.roadAt(X, Z) > 0.15 || G.walkAt(X, Z) > 0.4) return false;
    }
    if (
      trees.some((t) => Math.hypot(t.x - x, t.z - z) < R + (t.k === 'spruce' ? 2.2 : 0.7)) ||
      benches.some((b) => Math.hypot(b.x - x, b.z - z) < R + 1.2) ||
      taken.some((q) => Math.hypot(q[0] - x, q[1] - z) < R + q[2] + 0.4)
    ) return false;
    const q = { x, y: G.height(x, z) + 0.1, z };
    world.resolve(q, R);
    return Math.hypot(q.x - x, q.z - z) < 0.02;
  };
  const find = (x, z, R) => {
    for (let d = 0; d < 26; d += 0.8) {
      for (let a = 0; a < 6.28; a += d ? 0.8 / d : 7) {
        const X = x + Math.cos(a) * d, Z = z + Math.sin(a) * d;
        if (free(X, Z, R)) {
          taken.push([X, Z, R]);
          return [X, Z];
        }
      }
    }
    return null;
  };
  const put = (parts, x, z, a = 0, dy = 0) => {
      const h = G.height(x, z) + dy;
      for (const p of parts) L.push(p.rotateY(a).translate(x, h, z));
    },
    W = (x, z, a, u, v) => [x + Math.cos(a) * u + Math.sin(a) * v, z - Math.sin(a) * u + Math.cos(a) * v];
  const flat = (geo, m, x, z, a, dy = 0) => {
      const e = new THREE.Mesh(geo, m);
      e.position.set(x, G.height(x, z) + dy, z);
      e.rotation.y = a;
      scene.add(e);
      return e;
    },
    std = (map, o = {}) => new THREE.MeshStandardMaterial({ map, roughness: 0.75, ...o });
  const toRoad = (x, z) => {
    let b = [1e9, 0];
    for (let a = 0; a < 6.28; a += 0.2) {
      for (let d = 1; d < 14; d += 0.7) {
        if (
          G.roadAt(x + Math.sin(a) * d, z + Math.cos(a) * d) > 0.5 ||
          G.walkAt(x + Math.sin(a) * d, z + Math.cos(a) * d) > 0.7
        ) {
          if (d < b[0]) b = [d, a];
          break;
        }
      }
    }
    return b[1];
  };

  // ── ларёк у остановки ──
  const kioskAt = (x, z, a) => {
    const c = '#2e3032',
      P = [
        box(3.0, 0.16, 2.2, 0, 0.08, 0, '#8f8d86'),
        box(2.8, 2.45, 0.08, 0, 1.38, -0.96, c),
        box(0.08, 2.45, 1.9, -1.36, 1.38, 0, c),
        box(0.08, 2.45, 1.9, 1.36, 1.38, 0, c),
        box(2.8, 0.85, 0.08, 0, 0.58, 0.96, c),
        box(3.3, 0.1, 2.9, 0, 2.66, 0.18, '#23282b'),
        box(3.2, 0.5, 0.1, 0, 2.38, 1.42, '#232527'),
        box(2.7, 0.05, 0.42, 0, 1.03, 1.12, '#a9adaf'),
      ];
    for (let i = 0; i < 24; i++) P.push(box(0.03, 0.82, 0.02, -1.33 + i * 0.116, 0.58, 1.01, '#3a3d40'));
    for (const X of [-1.34, -0.42, 0.42, 1.34]) P.push(box(0.06, 1.2, 0.07, X, 1.62, 0.98, '#d3d5d2'));
    for (let i = 0; i < 9; i++) {
      for (const X of [-0.88, 0.88]) {
        P.push(rod([X - 0.4 + i * 0.1, 1.05, 1.03], [X - 0.4 + i * 0.1, 2.2, 1.03], 0.006, '#1c1e20', 0.006, 4));
      }
    }
    P.push(
      box(0.8, 0.26, 0.05, 0, 2.1, 0.97, '#1c2226'),
      box(0.36, 0.5, 0.4, 1.75, 0.41, 0.4, '#7d5c3a'),
      box(0.36, 0.3, 0.4, 1.75, 0.8, 0.36, '#6b4d30'),
      cyl(0.24, 0.62, -1.8, 0.31, 0.6, '#4d5557'),
    );
    // продавщица в окошке
    {
      const w = makePerson({ ...PEOPLE[5], cardi: '#5c6f9c' }, { light: true }), [X, Z] = W(x, z, a, 0, 0.42);
      w.g.position.set(X, G.height(x, z) + 0.24, Z);
      w.g.rotation.y = a;
      w.arms.forEach((q) => {
        q.rotation.x = -0.35;
      });
      w.el.forEach((q) => {
        q.rotation.x = -1.0;
      });
      scene.add(w.g);
    }
    put(P, x, z, a);
    world.obb(x, z, 1.42, 1.02, a, 2.7);
    const shelf = pic(512, 512, '#17181a', (g) => {
        g.drawImage(goods('food', 71), 0, 0, 512, 256);
        g.drawImage(goods('cosmetics', 72), 0, 256, 512, 256);
        const q = rng(8);
        for (let i = 0; i < 26; i++) {
          g.fillStyle = q.pick(['#d8c23a', '#e8e5da', '#e06a5a']);
          const X = q() * 470, Y = q() * 480;
          g.fillRect(X, Y, 40, 22);
          g.fillStyle = '#17181a';
          g.font = '800 17px Arial';
          g.fillText(String(q.int ? q.int(2, 60) : 2 + Math.floor(q() * 58)), X + 20, Y + 12);
        }
      }),
      sm = new THREE.MeshStandardMaterial({
        map: shelf,
        emissiveMap: shelf,
        emissive: '#a39a84',
        emissiveIntensity: 0.6,
        roughness: 0.3,
      });
    for (const X of [-0.88, 0.88]) {
      const [X1, Z1] = W(x, z, a, X, 0.93);
      flat(new THREE.PlaneGeometry(0.86, 1.14).translate(0, 1.62, 0), sm, X1, Z1, a);
    }
    const bk = pic(256, 256, '#3a3630', (g) => {
        g.drawImage(goods('food', 73), 0, 0, 256, 256);
      }),
      [bx, bz] = W(x, z, a, 0, -0.88);
    flat(
      new THREE.PlaneGeometry(2.6, 1.7).translate(0, 1.5, 0),
      new THREE.MeshBasicMaterial({ map: bk, color: '#8a8272' }),
      bx,
      bz,
      a,
    );
    const o = new THREE.Object3D(), [cx, cz] = W(x, z, a, 0, 0.7), [ax, az] = W(x, z, a, 0, 1.75);
    o.position.set(cx, G.height(cx, cz) - 0.05, cz);
    scene.add(o);
    const f = { kiosk: true, g: o, h: 1, o: {}, head: o };
    spots.push({ x: ax, z: az, y: () => G.height(ax, az), rad: 1.5, label: () => 'постучать в ларёк', talk: f });
    G.thaw(ax, az, 1.6, 0.6);
    return f;
  };
  extra.kiosks = [kioskAt(-205.1, 57.4, -0.67)]; // настоящий: тёмный, у жёлтого здания с круглыми окнами

  // ── доска объявлений ──
  {
    const e5 = porches.find((p) => !p.col && Math.hypot(p.m.elements[12] + 4.6, p.m.elements[14] + 51.5) < 4),
      v0 = e5 ? V(-0.6, 0, 1.2).applyMatrix4(e5.m) : V(0, 0, 0),
      [x, z] = [v0.x, v0.z],
      a = e5 ? Math.atan2(e5.m.elements[8], e5.m.elements[10]) + Math.PI / 2 : 0;
    if (e5) {
      const t = pic(700, 460, '#6b5a45', (g) => {
        const q = rng(4),
          A = [
            ['ПРОПАЛ КОТ', 'рыжий, наглый,\nотзывается на миску'],
            ['МУЖ НА ЧАС', 'прибью полку,\nвыпью чай'],
            ['КУПЛЮ ВОЛОСЫ', 'от 30 см,\nможно свои'],
            ['ВОДЫ НЕ БУДЕТ', 'с понедельника\nпо вторник, ЖЭС'],
            ['РЕМОНТ ТЕЛЕ-', 'визоров на дому.\nстучу один раз'],
            ['НЕ КУРИТЬ!', 'в подъезде дети!\nкв. все'],
          ];
        A.forEach(([h, b], i) => {
          const X = 125 + (i % 3) * 226, Y = 115 + Math.floor(i / 3) * 222;
          g.save();
          g.translate(X, Y);
          g.rotate(q.range(-0.06, 0.06));
          g.fillStyle = q.pick(['#e8e5da', '#dfe0d2', '#e6d9b0', '#d5dde2']);
          g.fillRect(-98, -92, 196, 184);
          g.fillStyle = '#1a1b1e';
          g.font = '900 25px Arial';
          g.fillText(h, 0, -62);
          g.font = '600 20px "Comic Sans MS", Arial';
          b.split('\n').forEach((l, k) => g.fillText(l, 0, -20 + k * 27));
          g.strokeStyle = '#8d8a80';
          for (let k = 0; k < 8; k++) {
            if (q() < 0.3) {
              g.fillStyle = '#6b5a45';
              g.fillRect(-98 + k * 24.5, 50, 24, 43);
            } else {
              g.strokeRect(-98 + k * 24.5, 50, 24.5, 42);
              g.save();
              g.translate(-86 + k * 24.5, 71);
              g.rotate(-1.57);
              g.fillStyle = '#33363a';
              g.font = '600 11px Arial';
              g.fillText('звони', 0, 0);
              g.restore();
            }
          }
          g.restore();
        });
      });
      put([box(1.56, 1.06, 0.05, 0, 1.6, 0, '#3f3429')], x, z, a);
      flat(new THREE.PlaneGeometry(1.46, 0.96).translate(0, 1.6, 0.035), std(t), x, z, a);
      const v1 = V(0.3, 0, 1.4).applyMatrix4(e5.m), [X, Z] = [v1.x, v1.z];
      spots.push({
        x: X,
        z: Z,
        y: () => G.height(X, Z),
        rad: 0.9,
        label: () => 'читать объявления',
        say: [
          '«пропал кот, рыжий, наглый». видел я его',
          '«куплю волосы, можно свои»',
          '«воды не будет». новости, блин',
          'оторвал бумажку. пригодится',
        ],
      });
    }
  }

  // ── клумбы у подъездов: гортензии, лилии, бархатцы ──
  {
    const F = (draw) => pic(256, 256, null, draw),
      leafy = (g, q, n, h0) => {
        for (let i = 0; i < n; i++) {
          const x = q.range(26, 230), h = q.range(h0 * 0.5, h0), k = Math.round(q.range(60, 110));
          g.strokeStyle = `rgb(${k * 0.75 | 0},${k * 1.25 | 0},${k * 0.55 | 0})`;
          g.lineWidth = q.range(3, 8);
          g.lineCap = 'round';
          g.beginPath();
          g.moveTo(128 + (x - 128) * 0.35, 256);
          g.quadraticCurveTo(128 + (x - 128) * 0.7, 256 - h * 0.6, x, 256 - h);
          g.stroke();
        }
      };
    const T = [
      F((g) => {
        const q = rng(1);
        leafy(g, q, 90, 190);
        for (let i = 0; i < 11; i++) {
          const x = q.range(48, 208), y = q.range(44, 150);
          for (let k = 0; k < 46; k++) {
            const a = q() * 6.28, l = Math.sqrt(q()) * 27, s = q.range(205, 250);
            g.fillStyle = `rgb(${s},${s},${s - 14})`;
            g.beginPath();
            g.arc(x + Math.cos(a) * l, y + Math.sin(a) * l * 0.85, 5.5, 0, 7);
            g.fill();
          }
        }
      }),
      F((g) => {
        const q = rng(2);
        leafy(g, q, 60, 170);
        for (let i = 0; i < 9; i++) {
          const x = q.range(36, 220), y = q.range(28, 120);
          g.strokeStyle = '#4f7a38';
          g.lineWidth = 4;
          g.beginPath();
          g.moveTo(128 + (x - 128) * 0.5, 250);
          g.lineTo(x, y);
          g.stroke();
          for (let k = 0; k < 6; k++) {
            const a = (k / 6) * 6.28 + q();
            g.fillStyle = k % 2 ? '#e0762a' : '#c95a1c';
            g.beginPath();
            g.ellipse(x + Math.cos(a) * 12, y + Math.sin(a) * 10, 14, 5.5, a, 0, 7);
            g.fill();
          }
          g.fillStyle = '#5a2412';
          g.beginPath();
          g.arc(x, y, 4, 0, 7);
          g.fill();
        }
      }),
      F((g) => {
        const q = rng(3);
        leafy(g, q, 80, 90);
        for (let i = 0; i < 34; i++) {
          const x = q.range(20, 236),
            y = q.range(150, 226),
            c = q.pick(['#d9a02a', '#c9562a', '#b3344a', '#d8c9e0', '#e2c23a']);
          g.fillStyle = c;
          g.beginPath();
          g.arc(x, y, q.range(6, 11), 0, 7);
          g.fill();
          g.fillStyle = 'rgba(60,30,10,.4)';
          g.beginPath();
          g.arc(x, y, 3, 0, 7);
          g.fill();
        }
      }),
    ];
    const geo = new THREE.BufferGeometry(), P = [[], [], []], ps = [], us = [];
    for (const a of [0, 1.05, 2.1]) {
      const X = Math.cos(a) / 2,
        Z = Math.sin(a) / 2,
        C = [[-X, 0, -Z, 0, 0], [X, 0, Z, 1, 0], [X, 1, Z, 1, 1], [-X, 1, -Z, 0, 1]];
      for (const k of [0, 1, 2, 0, 2, 3]) {
        ps.push(...C[k].slice(0, 3));
        us.push(...C[k].slice(3));
      }
    }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(ps, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(us, 2));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(ps.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    porches.forEach((p, i) => {
      if (touch && i % 2) return;
      for (const s of [-1, 1]) {
        const k0 = (i + (s > 0 ? 1 : 0)) % 3;
        for (let k = 0; k < 9; k++) {
          const v = V(
            s * (3.1 + (k % 5) * 0.62 + r.range(-0.1, 0.1)),
            0,
            0.75 + Math.floor(k / 5) * 0.6 + r.range(-0.1, 0.1),
          ).applyMatrix4(p.m);
          if (
            G.roadAt(v.x, v.z) > 0.1 || G.walkAt(v.x, v.z) > 0.2 || (p.main && s > 0 && k < 3) ||
            (p.main && s < 0 && k < 3)
          ) continue;
          const kk = k > 4 ? 2 : k0;
          P[kk].push([v.x, v.z, (kk === 0 ? 1.15 : kk === 1 ? 0.95 : 0.62) * r.range(0.85, 1.15), r() * 3]);
        }
      }
    });
    P.forEach((l, k) => {
      if (!l.length) return;
      const m = new THREE.MeshStandardMaterial({ map: T[k], alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.9 }),
        im = new THREE.InstancedMesh(geo, m, l.length),
        M4 = new THREE.Matrix4(),
        Q = new THREE.Quaternion();
      l.forEach(([x, z, s, a], i) =>
        im.setMatrixAt(i, M4.compose(V(x, G.height(x, z) - 0.03, z), Q.setFromAxisAngle(V(0, 1, 0), a), V(s, s, s)))
      );
      im.computeBoundingSphere();
      im.receiveShadow = true;
      scene.add(im);
      S.on((q, n) => {
        im.visible = n === 'summer' || (n === 'spring' && k !== 1) || (n === 'autumn' && k === 2);
        m.color.set(n === 'autumn' ? '#b09a78' : k ? '#cfcfc6' : '#a3a79c');
      });
    });
  }

  // ── вкладыши: двадцать штук по району ──
  {
    const near0 = (x, z) => {
      for (let d = 0; d < 12; d += 0.6) {
        for (let a = 0; a < 6.28; a += 0.6) {
          const X = x + Math.cos(a) * d, Z = z + Math.sin(a) * d;
          if (near(X, Z) < 0.8) continue;
          const q = { x: X, y: G.height(X, Z) + 0.2, z: Z };
          world.resolve(q, 0.4);
          if (Math.hypot(q.x - X, q.z - Z) < 0.02) return [X, G.height(X, Z), Z];
        }
      }
      return [x, G.height(x, z), z];
    };
    const A = [
        [35, -90],
        [52, -70],
        [-233, 60],
        [-196, 72],
        [-12, 232],
        [-58, 199],
        [-70, 150],
        [-44, 25],
        [66, -40],
        [16, 126],
        [110, 5],
        [-26, -29],
        [-70, -8],
        [205, 14],
        [-150, -140],
        [90, 120],
        [150, -20],
      ].map((p) => near0(...p)),
      T = stair;
    A.push(
      [...T.W(-0.9, -0.5)].flatMap((v, i) => (i ? [T.F(4), v] : [v])),
      [...T.W(-0.9, -0.5)].flatMap((v, i) => (i ? [T.F(7), v] : [v])),
    );
    {
      const [x, z] = T.W(2.5, -1.5);
      A.push([x, T.top + 0.88, z]);
    }
    const card = pic(256, 176, '#e9e4d2', (g) => {
        const q = g.createLinearGradient(0, 0, 0, 176);
        q.addColorStop(0, '#7fb4d8');
        q.addColorStop(0.62, '#e8d8a8');
        q.addColorStop(0.63, '#5d6266');
        q.addColorStop(1, '#3a3d40');
        g.fillStyle = q;
        g.fillRect(10, 10, 236, 156);
        g.fillStyle = '#b3261e';
        g.beginPath();
        g.moveTo(34, 126);
        g.lineTo(40, 104);
        g.lineTo(88, 96);
        g.lineTo(112, 72);
        g.lineTo(162, 72);
        g.lineTo(188, 98);
        g.lineTo(224, 106);
        g.lineTo(226, 126);
        g.fill();
        g.fillStyle = '#17202a';
        g.beginPath();
        g.moveTo(98, 96);
        g.lineTo(116, 78);
        g.lineTo(134, 78);
        g.lineTo(134, 96);
        g.fill();
        g.beginPath();
        g.moveTo(140, 78);
        g.lineTo(158, 78);
        g.lineTo(176, 97);
        g.lineTo(140, 96);
        g.fill();
        g.fillStyle = '#111';
        for (const x of [72, 190]) {
          g.beginPath();
          g.arc(x, 128, 17, 0, 7);
          g.fill();
        }
        g.fillStyle = '#c9ccce';
        for (const x of [72, 190]) {
          g.beginPath();
          g.arc(x, 128, 8, 0, 7);
          g.fill();
        }
        g.fillStyle = '#f4d23a';
        g.font = 'italic 900 34px "Arial Black", Arial';
        g.fillText('ТАЧКА', 74, 38);
      }),
      cm = new THREE.MeshBasicMaterial({ map: card, side: THREE.DoubleSide, color: '#d8d4c8' }),
      geo = new THREE.PlaneGeometry(0.3, 0.206),
      glow = new THREE.SpriteMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        map: pic(64, 64, null, (g) => {
          const q = g.createRadialGradient(32, 32, 0, 32, 32, 32);
          q.addColorStop(0, 'rgba(255,225,130,.55)');
          q.addColorStop(0.4, 'rgba(255,210,90,.16)');
          q.addColorStop(1, 'rgba(255,200,80,0)');
          g.fillStyle = q;
          g.fillRect(0, 0, 64, 64);
        }),
      });
    A.forEach(([x, y, z], i) => {
      const m = new THREE.Mesh(geo, cm), s = new THREE.Sprite(glow);
      s.scale.setScalar(1.15);
      m.add(s);
      m.position.set(x, y + 0.75, z);
      m.userData.live = true;
      scene.add(m);
      extra.inserts.push({ i, m, x, y, z });
    });
  }

  const m = new THREE.Mesh(merge(L), M.prop);
  m.castShadow = m.receiveShadow = true;
  scene.add(m);
  let n = 0;
  extra.update = (t, p, cam, talk, audio) => {
    for (const q of extra.inserts) {
      if (q.m.visible) {
        q.m.rotation.y = t * 1.6 + q.i;
        q.m.position.y = q.y + 0.75 + Math.sin(t * 2 + q.i) * 0.06;
      }
    }
    if (n++ % 10) return;
    for (const q of extra.inserts) {
      const have = talk.bag.vkl.includes(q.i);
      q.m.visible = !have && Math.hypot(q.x - cam.x, q.z - cam.z) < 70 && Math.abs(q.y - cam.y) < 12;
      if (!have && Math.hypot(q.x - p.x, q.z - p.z) < 1.15 && Math.abs(q.y - p.y) < 1.3) {
        if (talk.insert(q.i)) audio.hit('take', q.m.position);
      }
    }
  };
  return extra;
}
