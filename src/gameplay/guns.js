import { holdGun } from '../characters/grip.js';
import * as THREE from 'three';
import { rigid } from '../world/terrain.js';
import { box, canvas, clamp, merge, paint, rng, rod, tex } from '../core/utils.js';

// Стволы: ПМ и укороченный калаш. Пуля летит сразу до первого препятствия: стены, деревья, машины, люди, земля.
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  INK = '#1b1d1f',
  INK2 = '#26292c',
  WOOD = '#5b2f1a',
  BAK = '#3a1c12';
// модели: ствол смотрит в -z, верх в +y, начало координат в рукоятке
const pistolGeo = () =>
  merge([
    box(0.021, 0.024, 0.155, 0, 0.044, -0.05, INK2),
    box(0.0225, 0.012, 0.05, 0, 0.048, 0.0, '#1f2224'),
    box(0.019, 0.016, 0.12, 0, 0.026, -0.038, INK),
    paint(
      new THREE.CylinderGeometry(0.0062, 0.0062, 0.02, 14).rotateX(Math.PI / 2).translate(0, 0.043, -0.133),
      '#3b3f42',
    ),
    paint(
      new THREE.CylinderGeometry(0.0042, 0.0042, 0.0206, 12).rotateX(Math.PI / 2).translate(0, 0.043, -0.1335),
      '#050505',
    ),
    box(0.022, 0.088, 0.036, 0, -0.018, 0.012, BAK, 0.2),
    box(0.0235, 0.07, 0.024, 0, -0.018, 0.012, '#4a2417', 0.2),
    box(0.02, 0.006, 0.04, 0, -0.063, 0.021, INK, 0.2),
    rod([0, 0.018, -0.042], [0, -0.006, -0.036], 0.0024, INK),
    rod([0, -0.006, -0.036], [0, -0.008, -0.008], 0.0024, INK),
    box(0.004, 0.02, 0.005, 0, 0.006, -0.018, INK2, -0.25),
    box(0.003, 0.006, 0.008, 0, 0.059, -0.118, INK),
    box(0.012, 0.006, 0.006, 0, 0.059, 0.02, INK),
    box(0.007, 0.012, 0.008, 0, 0.046, 0.03, INK, -0.4),
    ...[0, 1, 2, 3, 4, 5].map((i) => box(0.0216, 0.018, 0.0015, 0, 0.045, 0.004 + i * 0.0035, '#111314')),
  ]);
const akGeo = () => {
  const L = [
    box(0.032, 0.05, 0.215, 0, 0.034, -0.085, INK2),
    paint(
      new THREE.CylinderGeometry(0.0175, 0.0175, 0.2, 14, 1, false).rotateX(Math.PI / 2).translate(0, 0.058, -0.078),
      INK,
    ),
    box(0.036, 0.036, 0.11, 0, 0.03, -0.25, WOOD),
    paint(new THREE.CapsuleGeometry(0.0165, 0.075, 4, 12).rotateX(Math.PI / 2).translate(0, 0.062, -0.25), '#6a3820'),
    rod([0, 0.034, -0.29], [0, 0.034, -0.42], 0.0085, INK),
    rod([0, 0.062, -0.29], [0, 0.062, -0.35], 0.007, INK),
    box(0.012, 0.05, 0.018, 0, 0.056, -0.352, INK),
    box(0.004, 0.02, 0.006, 0, 0.085, -0.352, INK),
    paint(new THREE.CylinderGeometry(0.0155, 0.0125, 0.06, 14).rotateX(Math.PI / 2).translate(0, 0.034, -0.435), INK),
    paint(
      new THREE.CylinderGeometry(0.009, 0.009, 0.0606, 12).rotateX(Math.PI / 2).translate(0, 0.034, -0.4353),
      '#040404',
    ),
    box(0.026, 0.084, 0.034, 0, -0.03, 0.012, BAK, 0.32),
    box(0.014, 0.014, 0.03, 0, 0.08, -0.12, INK),
    rod([0, 0.01, -0.052], [0, -0.012, -0.046], 0.0026, INK),
    rod([0, -0.012, -0.046], [0, -0.012, -0.006], 0.0026, INK),
    box(0.005, 0.024, 0.006, 0, 0.0, -0.022, INK2, -0.2),
    rod([0.012, 0.04, 0.02], [0.012, 0.03, 0.245], 0.0055, INK),
    rod([-0.012, 0.04, 0.02], [-0.012, 0.03, 0.245], 0.0055, INK),
    rod([0, 0.045, 0.245], [0, -0.075, 0.25], 0.0075, INK),
    rod([0.012, 0.02, 0.03], [0, -0.06, 0.245], 0.0045, INK),
    box(0.012, 0.006, 0.05, 0.02, 0.046, -0.07, '#8d9296'),
  ];
  for (let i = 0; i < 9; i++) {
    const a = i * 0.075, z = -0.108 - Math.sin(a) * 0.17 * a * 1.1 - i * 0.0012, y = -0.002 - i * 0.0195;
    L.push(box(0.0245, 0.0225, 0.056, 0, y, z, i % 2 ? '#5e2a16' : '#64301a', -a));
  }
  return merge(L);
};
// данные: урон, темп, магазин, разброс, отдача
export const GUN = {
  7: { name: 'пистолет', snd: 'shot', dmg: 38, cd: 0.17, mag: 8, max: 80, spread: 0.008, kick: 0.028, load: 1.15 },
  8: {
    name: 'автомат',
    snd: 'ak',
    dmg: 34,
    cd: 0.1,
    mag: 30,
    max: 240,
    spread: 0.016,
    kick: 0.019,
    load: 1.75,
    auto: true,
  },
};

export function makeGuns({ scene, world, G, relief, stair, shops, fx, audio, autos, life, api }) {
  const r = rng(909),
    M = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.35, envMapIntensity: 1.1 }),
    geo = { 7: pistolGeo(), 8: akGeo() },
    model = (k) => {
      const m = new THREE.Mesh(geo[k], M);
      m.castShadow = true;
      return m;
    };
  // вспышка, трассер, дырка
  const flashT = (() => {
    const [c, g] = canvas(128), q = g.createRadialGradient(64, 64, 0, 64, 64, 60);
    q.addColorStop(0, 'rgba(255,250,225,1)');
    q.addColorStop(0.18, 'rgba(255,215,120,.95)');
    q.addColorStop(0.45, 'rgba(255,140,40,.35)');
    q.addColorStop(1, 'rgba(255,90,10,0)');
    g.fillStyle = q;
    g.beginPath();
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * 6.283, l = i % 2 ? 24 : 62;
      g.lineTo(64 + Math.cos(a) * l, 64 + Math.sin(a) * l);
    }
    g.fill();
    g.beginPath();
    g.arc(64, 64, 26, 0, 7);
    g.fill();
    return tex(c, { repeat: false });
  })();
  const holeT = (() => {
      const [c, g] = canvas(64), q = g.createRadialGradient(32, 32, 0, 32, 32, 30);
      q.addColorStop(0, 'rgba(5,5,5,1)');
      q.addColorStop(0.2, 'rgba(12,11,10,.95)');
      q.addColorStop(0.3, 'rgba(150,144,134,.75)');
      q.addColorStop(0.55, 'rgba(120,115,106,.3)');
      q.addColorStop(1, 'rgba(110,105,96,0)');
      g.fillStyle = q;
      g.fillRect(0, 0, 64, 64);
      return tex(c, { repeat: false });
    })(),
    bloodT = (() => {
      const [c, g] = canvas(128);
      for (let i = 0; i < 60; i++) {
        const a = r() * 6.283, l = r() ** 1.6 * 54, s = r.range(2, 15) * (1 - l / 70);
        g.fillStyle = `rgba(${70 + r() * 22 | 0},6,5,${r.range(0.4, 0.9)})`;
        g.beginPath();
        g.arc(64 + Math.cos(a) * l, 64 + Math.sin(a) * l, s, 0, 7);
        g.fill();
      }
      return tex(c, { repeat: false });
    })();
  const pool = (n, make) => {
    const L = Array.from({ length: n }, () => {
      const m = make();
      m.visible = false;
      m.frustumCulled = false;
      m.userData.live = true;
      scene.add(rigid(m));
      return { m, t: 0 };
    });
    let i = 0;
    return {
      L,
      next() {
        const o = L[i++ % n];
        o.m.visible = true;
        o.t = 0;
        return o;
      },
    };
  };
  const beam = new THREE.BoxGeometry(1, 1, 1).translate(0, 0, 0.5),
    tr = pool(
      28,
      () =>
        new THREE.Mesh(
          beam,
          new THREE.MeshBasicMaterial({
            color: '#ffd58a',
            transparent: true,
            opacity: 0.8,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            fog: false,
          }),
        ),
    ),
    fl = pool(
      10,
      () =>
        new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: flashT,
            transparent: true,
            depthWrite: false,
            fog: false,
            blending: THREE.AdditiveBlending,
          }),
        ),
    );
  const pg = new THREE.PlaneGeometry(1, 1),
    flat = (map) =>
      new THREE.MeshBasicMaterial({
        map,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
      }),
    holeM = flat(holeT),
    bloodM = flat(bloodT),
    holes = pool(70, () => new THREE.Mesh(pg, holeM)),
    pools = pool(14, () => new THREE.Mesh(pg, bloodM));
  const Z = V(0, 0, 1), d1 = V(), a1 = V(), ray = new THREE.Raycaster();
  function streak(from, dir, len) {
    if (len < 2) return;
    const o = tr.next(), l = Math.min(len * 0.6, 9 + r() * 6), s = Math.min(len - l, len * (0.15 + r() * 0.3));
    o.m.position.copy(from).addScaledVector(dir, s);
    o.m.position.y -= relief.at(o.m.position.x, o.m.position.z) - relief.at(from.x, from.z);
    o.m.quaternion.setFromUnitVectors(Z, dir);
    o.m.scale.set(0.014, 0.014, l);
    o.v = dir.clone().multiplyScalar(130);
    o.left = Math.max(0, len - s - l);
  }
  function flash(at, s = 0.5) {
    const o = fl.next();
    o.m.position.copy(at);
    o.m.scale.setScalar(s * r.range(0.8, 1.25));
    o.m.material.rotation = r() * 6;
  }

  // куда пришла пуля. dir задан в том виде, в каком его видит глаз; рельеф вычитаем по дороге
  function cast(from, dir, range, { folk = true, cars = true, power = 1 } = {}) {
    const e0 = relief.at(from.x, from.z),
      h = Math.hypot(dir.x, dir.z) || 1e-6,
      Y = (t) => from.y + dir.y * t - (relief.at(from.x + dir.x * t, from.z + dir.z * t) - e0),
      P = (t) => V(from.x + dir.x * t, Y(t), from.z + dir.z * t);
    let best = { t: range, kind: null, n: V(0, 1, 0) };
    const take = (t, n, kind, o) => {
      if (t > 0.05 && t < best.t) best = { t, n, kind, o };
    };
    const near = Math.hypot(...stair.local(from.x, from.z)) < 14, rooms = shops.near(from);
    if (near || rooms.length) {
      ray.set(from, dir);
      ray.near = 0;
      ray.far = Math.min(range, 30);
      for (const q of ray.intersectObjects([...(near ? api.solids : []), ...rooms], true)) {
        if (!q.face || !q.object.visible || q.object.isSprite) continue;
        const n = q.face.normal.clone().transformDirection(q.object.matrixWorld);
        if (n.dot(dir) > 0) n.negate();
        take(q.distance, n, 'wall');
        break;
      }
    }
    const X1 = from.x + dir.x * range, Z1 = from.z + dir.z * range, rx = X1 - from.x, rz = Z1 - from.z;
    for (const s of world.segs) {
      if (!s.cam) continue;
      const sx = s.bx - s.ax, sz = s.bz - s.az, den = rx * sz - rz * sx;
      if (Math.abs(den) < 1e-9) continue;
      const t = ((s.ax - from.x) * sz - (s.az - from.z) * sx) / den,
        u = ((s.ax - from.x) * rz - (s.az - from.z) * rx) / den;
      if (t <= 0 || t * range >= best.t || u < 0 || u > 1) continue;
      const y = Y(t * range);
      if (y < s.y0 || y > s.y1) continue;
      const l = Math.hypot(sx, sz) || 1, n = V(sz / l, 0, -sx / l);
      if (n.dot(dir) > 0) n.negate();
      take(t * range, n, 'wall');
    }
    const disc = (cx, cz, R) => {
      const ox = cx - from.x, oz = cz - from.z, b = (ox * dir.x + oz * dir.z) / h, c = ox * ox + oz * oz - b * b;
      if (b < -R || c > R * R) return -1;
      const t = (b - Math.sqrt(R * R - c)) / h;
      return t > 0 ? t : -1;
    };
    for (const c of world.circles) {
      if (c.man || c.loose) continue;
      const t = disc(c[0], c[1], c[2]);
      if (t < 0 || t >= best.t) continue;
      const y = Y(t), g = G.height(c[0], c[1]);
      if (y < g || y > g + 5) continue;
      const p = P(t);
      take(t, V(p.x - c[0], 0, p.z - c[1]).normalize(), 'wall');
    }
    // земля: ступаем по лучу; внутри домов пол и потолок уже нашли
    if (!life.inside(from.x, from.z, from.y)) {
      for (let t = 0.4, was = 0; t < best.t; was = t, t += 0.35 + t * 0.012) {
        const x = from.x + dir.x * t, z = from.z + dir.z * t, g = G.height(x, z), y = Y(t);
        if (y < g) {
          const yb = Y(was) - G.height(from.x + dir.x * was, from.z + dir.z * was),
            k = yb / Math.max(1e-3, yb - (y - g));
          take(was + (t - was) * clamp(k, 0, 1), V(0, 1, 0), 'floor');
          break;
        }
        if (dir.y > 0.02 && y > g + 45) break;
      }
    }
    if (folk) {
      for (const f of [...life.folk, ...life.sitters]) {
        if (f.gone || f.o.safe) continue;
        const p = f.g.position;
        if (f.down) {
          for (const q of f.down.p ? [0, 3, 6] : []) {
            const w = f.down.p[q];
            if (!w) continue;
            const t = disc(w.x, w.z, 0.24);
            if (t > 0 && t < best.t && Math.abs(Y(t) - w.y) < 0.28) take(t, dir.clone().negate(), 'man', f);
          }
          continue;
        }
        const t = disc(p.x, p.z, 0.27);
        if (t < 0 || t >= best.t) continue;
        const y = Y(t) - p.y, top = (f.sit ? 1.5 : 1.78) * f.h;
        if (y > 0 && y < top) {
          take(t, dir.clone().negate(), 'man', f);
          best.head = y > top - 0.3;
        }
      }
    }
    if (folk) {
      api.zoo?.()?.ray(disc, Y, take, dir, () => best.t);
      api.birds?.()?.ray(from, dir, take, () => best.t);
    }
    if (cars) {
      let C = null;
      for (const o of autos.cars) {
        const t = disc(o.pos.x, o.pos.z, 2.6),
          i = t < 0 && Math.hypot(o.pos.x - from.x, o.pos.z - from.z) < 2.6 ? 0 : t;
        if (i >= 0 && i < best.t && Math.abs(Y(i + 1) - o.pos.y - 0.8) < 2.4) (C ||= []).push([i, o]);
      }
      if (C) {
        C.sort((p, q) => p[0] - q[0]);
        for (const [i, o] of C.slice(0, 3)) {
          const s = Math.max(0, i - 0.2),
            A = P(s),
            y1 = P(s + 5.4),
            q = autos.hit(A, d1.copy(y1).sub(A).normalize(), Math.min(5.6, best.t - s), power);
          if (q) {
            best = { t: s + q.at.distanceTo(A), n: dir.clone().negate(), kind: 'car', o: q.o, glass: q.glass };
            break;
          }
          if (i > best.t) break;
        }
      }
    }
    best.at = P(best.t);
    return best;
  }
  const mark = (h) => {
    if (h.kind !== 'wall' && h.kind !== 'floor') return;
    const o = holes.next();
    o.m.position.copy(h.at).addScaledVector(h.n, 0.006);
    o.m.quaternion.setFromUnitVectors(Z, h.n);
    o.m.scale.setScalar(r.range(0.07, 0.11));
  };
  function splash(h, dir) {
    if (h.kind === 'wall') {
      fx.burst(h.at, 8, {
        color: '#a89f92',
        spread: [0.02, 0.02, 0.02],
        vel: [h.n.x * 1.8, 0.7, h.n.z * 1.8],
        kick: 1.1,
        size: 0.013,
      });
      mark(h);
      if (r() < 0.5) audio.hit('chip', h.at);
    } else if (h.kind === 'floor') {
      fx.burst(h.at, 9, {
        color: api.snow() ? '#eef1f4' : '#6b6152',
        spread: [0.03, 0.01, 0.03],
        vel: [0, 2.2, 0],
        kick: 0.8,
        size: 0.014,
      });
      mark(h);
      if (r() < 0.4) audio.hit('chip', h.at);
    } else if (h.kind === 'car' && !h.glass) {
      fx.burst(h.at, 9, {
        color: '#ffd48a',
        spread: [0.02, 0.02, 0.02],
        vel: [-dir.x * 2, 1.2, -dir.z * 2],
        kick: 2,
        size: 0.007,
      });
      audio.hit('steel', h.at);
    } else if (h.kind === 'man' || h.kind === 'beast' || h.kind === 'bird') {
      fx.burst(h.at, 10, {
        color: '#7d1414',
        spread: [0.03, 0.04, 0.03],
        vel: [dir.x * 1.4, 0.4, dir.z * 1.4],
        kick: 0.8,
        size: 0.011,
      });
    }
  }
  // человека ранило: мент держит несколько пуль, прохожий валится сразу. Убитый остаётся лежать
  function wound(f, dmg, dir, head, mine = true) {
    if (f.sit) {
      life.granny(f);
      return;
    }
    const p = f.g.position;
    f.max = f.o.hp || (f.o.riot ? 100 : f.o.gear ? 64 : 40);
    if (f.hp === undefined || f.hp <= 0) f.hp = f.max;
    if (f.down) {
      if (f.down.up < 0) life.rag.kick(f.down, dir.x * 1.2, 0.5, dir.z * 1.2, 'punch');
      if (f.dead || f.o.safe) return;
      f.hp -= dmg * (head ? 2.6 : 1.4);
      if (f.hp <= 0) die(f, p, mine);
      return;
    }
    f.hp -= dmg * (head ? 2.6 : 1);
    if (mine && (!f.o.gear || api.calm())) api.crime(f.o.gear ? 'cop' : 'gun', p, f);
    if (f.hp > 0) {
      f.stag = 0.28;
      if (r() < 0.4) life.talk(f, 'hit');
      if (!f.o.gear) life.mood(f, 'fear', 9);
      return;
    }
    const k = head ? 3.2 : 2.3;
    if (!life.knock(f, dir.x * k, dir.z * k, 'punch')) return;
    die(f, p, mine);
  }
  function die(f, p, mine) {
    life.kill(f);
    if (!f.dead) return;
    f.fell = 0;
    f.hp = f.max;
    if (f.gun) f.gun.visible = false;
    if (mine) api.down(f);
    setTimeout(() => {
      if (!f.down) return;
      const o = pools.next(), q = f.g.position;
      o.m.position.set(f.down.p?.[0]?.x ?? q.x, world.height(q.x, q.z, q.y + 0.4) + 0.012, f.down.p?.[0]?.z ?? q.z);
      o.m.quaternion.setFromUnitVectors(Z, V(0, 1, 0));
      o.m.rotateZ(r() * 6);
      o.grow = r.range(0.5, 0.85);
      o.m.scale.setScalar(0.1);
    }, 1500);
    if (f.o.gear) drop(p, f.o.riot || r() < 0.35 ? 8 : 7);
  }
  // упавший ствол: подбирается сам, когда пройдёшь рядом
  const items = [];
  function drop(p, k, n = k === 8 ? 45 : 16, ttl = 75) {
    const m = model(k), g = new THREE.Group();
    m.rotation.set(0, r() * 6, Math.PI / 2);
    m.scale.setScalar(1.15);
    m.position.y = 0.03;
    g.add(m);
    g.position.set(p.x + r.range(-0.6, 0.6), 0, p.z + r.range(-0.6, 0.6));
    g.position.y = world.height(g.position.x, g.position.z, p.y + 0.4);
    g.userData.live = true;
    scene.add(rigid(g));
    items.push({ g, k, n, t: 0, ttl });
    if (items.length > 14) items.shift().g.removeFromParent();
  }

  // ── мент с оружием: держит дистанцию, ходит боком, целится и стреляет ──
  function arm(f) {
    const k = f.o.riot ? 8 : 7;
    if (f.gun?.parent !== f.body) {
      f.gun?.removeFromParent();
      f.gun = model(k);
      f.body.add(f.gun);
      f.aimK = 0;
    }
    f.gun.visible = true;
    f.grip?.(true, true);
    return k;
  }
  const holster = (f) => {
      if (f.gun) f.gun.visible = false;
    },
    eyeF = V(),
    tgt = V();
  function aim(f, on, pit = 0, dt = 0.016) {
    const k = f.o.riot ? 8 : 7;
    f.aimK = clamp((f.aimK || 0) + (on ? dt * 6 : -dt * 4), 0, 1);
    f.kickK = Math.max(0, (f.kickK || 0) - dt * 9);
    holdGun(f.hold3, f.gun, k, f.aimK, pit + f.body.rotation.x, 0, f.kickK);
  }
  function sees(f, P) {
    const p = f.g.position;
    return Math.abs(p.y - P.y) < 12 && Math.hypot(p.x - P.x, p.z - P.z) < 60 &&
      world.ray(p.x, p.z, P.x, P.z, Math.max(p.y, P.y) + 1.45) > 0.985;
  }
  function shootAt(f, dt, D) { // темп и точность
    const k = f.o.riot ? 8 : 7, m = f.mood;
    m.fire = (m.fire ?? r.range(0.5, 1.1)) - dt;
    if (m.fire > 0) return;
    if (k === 8) {
      m.n = (m.n || 0) + 1;
      m.fire = m.n % 4 ? 0.11 : r.range(0.9, 1.7);
    } else m.fire = r.range(0.55, 1.05);
    const P = api.target(), p = f.g.position;
    eyeF.set(p.x + Math.sin(f.a) * 0.62, p.y + 1.38 * f.h, p.z + Math.cos(f.a) * 0.62);
    const hit = r() <
      (k === 8 ? 0.2 : 0.32) * clamp(1.3 - D / 42, 0.15, 1) * (P.speed > 3.4 ? 0.5 : 1) * (P.low > 0.5 ? 0.6 : 1) *
        (P.car ? 0.55 : 1);
    tgt.set(P.x, P.y + relief.at(P.x, P.z) - relief.at(p.x, p.z) + 1.15 - P.low * 0.5, P.z);
    d1.copy(tgt).sub(eyeF).normalize();
    if (!hit) {
      const s = 0.02 + 0.5 / Math.max(3, D);
      d1.x += r.range(-s, s) + Math.cos(f.a) * 0.4 / D * (r() < 0.5 ? -1 : 1);
      d1.y += r.range(-0.4, 1) * s;
      d1.z += r.range(-s, s) - Math.sin(f.a) * 0.4 / D;
      d1.normalize();
    }
    f.kickK = 1;
    const dir = d1.clone(), from = eyeF.clone();
    flash(from, k === 8 ? 0.62 : 0.45);
    audio.hit(GUN[k].snd, from);
    const h = cast(from, dir, 75, { folk: false, power: 0.5 }), L = Math.min(h.t, hit ? D : 75);
    streak(from, dir, L);
    if (hit && h.t > D - (P.car ? 3.2 : 0.8)) api.shot(k === 8 ? 6 : 9, dir.x, dir.z);
    else {
      if (h.kind === 'car') autos.api.hurt(h.o, 1.5);
      splash(h, dir);
      if (r() < 0.35 && D > 4) audio.hit('whiz', { x: P.x, y: P.y + 1, z: P.z });
    }
  }
  // true: ведём его сами, false: пусть бежит как обычно
  function fight(f, dt, t, step) {
    const m = f.mood, P = api.target(), p = f.g.position, D = Math.hypot(P.x - p.x, P.z - p.z);
    if (P.lying || !(f.o.riot || api.armed())) {
      holster(f);
      return false;
    }
    arm(f);
    if (!sees(f, P) || D > 46) {
      m.fire = r.range(0.4, 0.9);
      m.aimed = false;
      return false;
    }
    m.far ??= f.o.riot ? r.range(8, 17) : r.range(7, 14);
    m.turn = (m.turn ?? 0) - dt;
    if (m.turn <= 0) {
      m.turn = r.range(0.9, 2.4);
      m.dir = r() < 0.3 ? 0 : r() < 0.5 ? 1 : -1;
    }
    const a = Math.atan2(P.x - p.x, P.z - p.z), run = D > m.far + 7;
    let da = a - f.a;
    f.a += Math.atan2(Math.sin(da), Math.cos(da)) * Math.min(1, dt * 9);
    const u = D > m.far + 2 ? (run ? 4.6 : 2) : D < m.far - 3 ? -1.7 : 0,
      s = run ? 0 : (m.dir || 0) * 1.7,
      st = (f.stag = Math.max(0, (f.stag || 0) - dt)) > 0 ? 0.15 : 1;
    const moved = step(
      f,
      (Math.sin(f.a) * u + Math.cos(f.a) * s) * st,
      (Math.cos(f.a) * u - Math.sin(f.a) * s) * st,
      dt,
    );
    if (moved < 0.3 && (u || s)) m.turn = Math.min(m.turn, 0.15);
    aim(f, !run, clamp((P.y + 1.1 - p.y - 1.35) / Math.max(D, 2), -0.6, 0.6), dt);
    if (f.stag > 0) {
      f.g.rotation.x = -0.18;
      f.arms[1].rotation.x += 0.5;
    }
    if (!run && !f.stag) shootAt(f, dt, D);
    m.aimed = !run;
    return true;
  }
  return {
    geo,
    M,
    model,
    cast,
    streak,
    flash,
    splash,
    wound,
    drop,
    items,
    fight,
    holster,
    sees,
    mark,
    shake: r,
    // выстрел другого игрока: звук, трассер и попал ли в меня
    remote(k, a, b, hits = 0, who = null) {
      const g = GUN[k] || GUN[7];
      d1.copy(b).sub(a);
      const L = d1.length();
      if (L < 0.1) return;
      const dir = d1.clone().divideScalar(L);
      flash(a, 0.5);
      audio.hit(g.snd, a);
      streak(a, dir, L);
      if (hits) api.shot(g.dmg * 0.4 * hits, dir.x, dir.z, who || true);
    },
    update(dt, p, cam) {
      for (const o of tr.L) {
        if (o.m.visible) {
          o.t += dt;
          const s = Math.min(o.left, 130 * dt);
          o.left -= s;
          o.m.position.addScaledVector(o.v, s / 130);
          o.m.material.opacity = 0.75 * Math.max(0, 1 - o.t / 0.11);
          if (o.t > 0.11) o.m.visible = false;
        }
      }
      for (const o of fl.L) if (o.m.visible && (o.t += dt) > 0.045) o.m.visible = false;
      for (const o of pools.L) {
        if (o.m.visible && o.m.scale.x < o.grow) o.m.scale.setScalar(Math.min(o.grow, o.m.scale.x + dt * 0.12));
      }
      for (let i = items.length - 1; i >= 0; i--) {
        const o = items[i];
        o.t += dt;
        if (o.t > o.ttl) {
          o.g.removeFromParent();
          items.splice(i, 1);
          continue;
        }
        o.g.visible = o.t < o.ttl - 6 || Math.sin(o.t * 12) > 0;
        if (
          o.t > 0.7 && Math.hypot(o.g.position.x - p.x, o.g.position.z - p.z) < 1.15 &&
          Math.abs(o.g.position.y - p.y) < 1.4 && api.take(o.k, o.n)
        ) {
          o.g.removeFromParent();
          items.splice(i, 1);
        }
      }
    },
    clear() {
      for (const o of items.splice(0)) o.g.removeFromParent();
    },
  };
}
