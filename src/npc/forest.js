import * as THREE from 'three';
import { Q } from '../core/quality.js';
import { clamp, lerp, merge, paint, rng, rod, smooth } from '../core/utils.js';
import { rigid } from '../world/terrain.js';
import { inside } from '../world/collision.js';
import { FACES, PEOPLE } from '../characters/residents.js';
import { makeBeast } from './animals.js';

// Лес за дорогой. Чем глубже зашёл, тем темнее и гуще туман. Живут там волки, совы, зомби, оборотень и привидения.
// Все они заводятся вокруг игрока, когда он в чаще, и пропадают, когда он вышел.
const LITE = Q.lite;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const GLOW = (color) => new THREE.MeshBasicMaterial({ color, fog: false });

const edge = (line, x, z) => {
  let best = 1e9;
  for (let i = 0; i < line.length; i++) {
    const a = line.at(i - 1), dx = line[i][0] - a[0], dz = line[i][1] - a[1];
    const t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1);
    best = Math.min(best, Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t));
  }
  return best;
};

// мертвяки: лица серо-зелёные, одежда с тех, кто пошёл за грибами и не вернулся
function undead() {
  const n = FACES.length;
  const face = (from, over) => ({ ...FACES[from], thin: 1.9, eye: 0.62, spots: 2, flush: 0, iris: '#d8d4b0', ...over });
  FACES.push(
    face(4, { skin: '#7d8a6c', seed: 71, bald: 0.7 }),
    face(8, { skin: '#8a8f7c', seed: 72, beard: 2 }),
    face(2, { skin: '#6f7c66', seed: 73 }),
    face(0, { skin: '#4a4038', seed: 74, beard: 2 }),
  );
  const base = { own: 1, undead: 1, kind: 'zomb', hat: 'none', hc: '#2a2722', shoe: '#1d1916', job: '', bag: 0 };
  return {
    zombies: [
      { ...base, face: n, k: 'wool', coat: '#3b3a30', leg: '#2a2822', w: 0.92, h: 1.0, hp: 60 },
      { ...base, face: n + 1, k: 'plaid', coat: '#4a3a34', leg: '#2b3036', lk: 'denim', w: 1.02, h: 1.02, hp: 70 },
      { ...base, face: n + 2, k: 'nylon', coat: '#39453a', leg: '#26241f', w: 0.95, h: 0.95, hp: 55, hat: 'beanie' },
      { ...base, face: n + 1, k: 'camo', coat: '#4a4b38', leg: '#3a3b2c', w: 1.05, h: 1.03, hp: 80 },
    ],
    wolfman: {
      ...PEOPLE[8],
      ...base,
      kind: 'were',
      face: n + 3,
      k: 'wool',
      coat: '#1d1712',
      leg: '#17120e',
      shoe: '#0e0b09',
      w: 1.24,
      h: 1.2,
      hp: 260,
    },
  };
}

function makeSnag(r) { // сухостоина, на ней сидит сова
  const L = [
    rod([0, -0.4, 0], [0.1, 2.6, 0], 0.17, '#4a443c', 0.13),
    rod([0.1, 2.6, 0], [0, 4.4, 0.08], 0.13, '#57504a', 0.07),
  ];
  for (let i = 0; i < 7; i++) {
    const y = r.range(1.6, 4), a = r() * 6.28, l = r.range(0.4, 1.3);
    L.push(rod([0.05, y, 0], [Math.cos(a) * l, y + l * 0.45, Math.sin(a) * l], 0.035, '#4a443c', 0.008));
  }
  return merge(L);
}

function makeOwl(eyes) {
  const g = new THREE.Group(), head = new THREE.Group(), wings = [];
  const ball = (rad, sx, sy, sz, x, y, z, c) =>
    paint(new THREE.SphereGeometry(rad, 16, 12).scale(sx, sy, sz).translate(x, y, z), c);
  const M = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  const body = [
    ball(0.13, 0.95, 1.35, 0.9, 0, 0.17, 0, '#5b4a37'),
    ball(0.11, 0.85, 1.2, 0.6, 0, 0.16, 0.055, '#a08c6c'),
    paint(new THREE.ConeGeometry(0.06, 0.2, 8).rotateX(2.7).translate(0, 0, -0.1), '#4a3b2b'),
  ];
  for (let i = 0; i < 16; i++) {
    body.push(ball(0.012, 0.7, 1.6, 0.6, ((i % 4) - 1.5) * 0.035, 0.08 + Math.floor(i / 4) * 0.045, 0.122, '#4a3a28'));
  }
  g.add(new THREE.Mesh(merge(body), M));
  head.position.y = 0.36;
  head.add(
    new THREE.Mesh(
      merge([
        ball(0.105, 1.1, 0.95, 0.95, 0, 0, 0, '#5f4e3a'),
        ball(0.058, 1, 1, 0.35, -0.045, 0.005, 0.085, '#b8a686'),
        ball(0.058, 1, 1, 0.35, 0.045, 0.005, 0.085, '#b8a686'),
        paint(new THREE.ConeGeometry(0.014, 0.045, 6).rotateX(2.6).translate(0, -0.025, 0.115), '#2a241c'),
        paint(new THREE.ConeGeometry(0.022, 0.07, 5).translate(-0.07, 0.1, 0.01), '#4a3b2b'),
        paint(new THREE.ConeGeometry(0.022, 0.07, 5).translate(0.07, 0.1, 0.01), '#4a3b2b'),
      ]),
      M,
    ),
  );
  for (const s of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 8), eyes),
      q = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), GLOW('#050505'));
    e.position.set(s * 0.045, 0.008, 0.092);
    q.position.set(s * 0.045, 0.008, 0.108);
    head.add(e, q);
    const w = new THREE.Group();
    w.add(
      new THREE.Mesh(
        paint(new THREE.SphereGeometry(0.2, 10, 8).scale(1.25, 0.09, 0.55).translate(s * 0.22, 0, 0), '#54432f'),
        M,
      ),
    );
    w.position.set(s * 0.08, 0.24, -0.02);
    g.add(w);
    wings.push(w);
  }
  g.add(head);
  return { g, head, wings };
}

function makeGhost() {
  const P = [[0.02, 1.84], [0.1, 1.8], [0.14, 1.68], [0.12, 1.54], [0.22, 1.42], [0.26, 1.1], [0.3, 0.7], [0.36, 0.3], [
    0.4,
    0.05,
  ]]
    .reverse().map(([x, y]) => new THREE.Vector2(x, y));
  const geo = new THREE.LatheGeometry(new THREE.SplineCurve(P).getPoints(40), 40);
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { t: { value: 0 }, a: { value: 0 } },
    vertexShader: `uniform float t; varying vec3 vN, vV; varying float vY;
      void main() { vec3 p = position; float an = atan(p.x, p.z), k = 1. - smoothstep(0., 1.4, p.y); vY = p.y;
        p.xz *= 1. + k * .28 * sin(an * 5. + t * 1.7) + k * .12 * sin(an * 9. - t * 2.3);
        p.x += sin(p.y * 2.3 + t * 1.3) * .07 * (1.8 - p.y); p.z += cos(p.y * 1.9 + t) * .05;
        vN = normalMatrix * normal; vec4 q = modelViewMatrix * vec4(p, 1.); vV = -q.xyz; gl_Position = projectionMatrix * q; }`,
    fragmentShader: `uniform float t, a; varying vec3 vN, vV; varying float vY;
      void main() { float f = 1. - abs(dot(normalize(vN), normalize(vV))); float h = smoothstep(.02, .7, vY);
        gl_FragColor = vec4(mix(vec3(.30, .38, .42), vec3(.75, .88, .92), f), a * h * (.10 + .75 * pow(f, 1.6))); }`,
  });
  const g = new THREE.Group(), body = new THREE.Mesh(geo, m), eyes = [];
  g.add(body);
  for (const s of [-1, 1]) {
    const e = new THREE.Mesh(
      new THREE.SphereGeometry(0.026, 8, 6).scale(1, 1.7, 0.5),
      new THREE.MeshBasicMaterial({ color: '#020304', transparent: true, fog: false }),
    );
    e.position.set(s * 0.05, 1.69, 0.13);
    g.add(e);
    eyes.push(e);
  }
  return { g, m, eyes };
}

export function makeForest({ scene, world, D, life, zoo, audio, say, api }) {
  const r = rng(6660), A = api.p, woods = D.woods.map((w) => w.p || w), who = undead();
  // глубина в чаще: 0 на опушке и снаружи
  const deep = (x, z) => {
    let d = 0;
    for (const w of woods) if (inside(x, z, w)) d = Math.max(d, edge(w, x, z));
    return d;
  };
  // место в чаще на нужном расстоянии от игрока
  const place = (near, far, min = 12) => {
    for (let i = 0; i < 40; i++) {
      const a = Math.random() * 6.28, R = lerp(near, far, Math.random());
      const q = { x: A.x + Math.cos(a) * R, y: 0, z: A.z + Math.sin(a) * R };
      if (deep(q.x, q.z) < min) continue;
      world.resolve(q, 0.6);
      q.y = world.height(q.x, q.z, 2);
      return q;
    }
    return null;
  };

  let mercy = 0; // свалили с ног: нечисть отходит и даёт встать

  // ── ходячие ──
  const wake = (f, q) => {
    f.gone = false;
    f.dead = 0;
    f.down = null;
    f.hits = 0;
    f.hp = undefined;
    f.cd = 1;
    f.m = 0;
    f.go = null;
    f.g.position.set(q.x, q.y, q.z);
    f.a = Math.atan2(A.x - q.x, A.z - q.z);
    f.c[2] = 0.24;
    life.suit(f);
    f.g.rotation.set(0, f.a, 0);
    for (const o of [...f.l, ...f.arms, ...f.kn, ...f.el, f.head]) o.rotation.set(0, 0, 0);
  };
  const sleep = (f) => {
    if (life.load?.f === f) return;
    f.gone = true;
    f.g.visible = false;
    f.down = null;
    f.dead = 0;
    f.c[0] = 1e6;
  };
  const strike = (f, dx, dz, L, wait) => {
    f.cd = wait;
    f.lunge = 1;
    audio.wild(f.o.kind === 'were' ? 'growl' : 'moan', f.g.position);
    setTimeout(() => {
      const p = f.g.position;
      if (!f.down && !f.gone && Math.hypot(A.x - p.x, A.z - p.z) < 1.9 && Math.abs(A.y - p.y) < 1.6) {
        api.hurt(dx / L, dz / L);
      }
    }, 260);
  };
  const shamble = (f, dt, t) => {
    const p = f.g.position, dx = A.x - p.x, dz = A.z - p.z, L = Math.hypot(dx, dz) || 1, were = f.o.kind === 'were';
    const hunt = L < (were ? 48 : 34) && api.live() && mercy <= 0;
    f.cd = (f.cd || 0) - dt;
    f.lunge = Math.max(0, (f.lunge || 0) - dt * 2.4);
    if (hunt) life.march(f, A.x, A.z, were ? 5.6 : f.o.hp > 65 ? 1.55 : 1.15, dt, 0.9);
    else {
      if (!f.way || Math.hypot(f.way.x - p.x, f.way.z - p.z) < 1.5 || Math.random() < dt * 0.05) {
        f.way = place(8, 40) || { x: p.x, z: p.z };
      }
      life.march(f, f.way.x, f.way.z, were ? 1.6 : 0.7, dt, 1);
    }
    const k = Math.sin(f.lunge * Math.PI), w = Math.sin(t * 1.9 + f.ph);
    if (were) {
      f.body?.rotation.set(0.42 - k * 0.2, Math.sin(f.ph) * 0.12 * f.m, 0);
      f.head.rotation.set(-0.36, 0, 0);
      for (const i of [0, 1]) {
        f.arms[i].rotation.x += -0.5 - k * 1.6;
        f.arms[i].rotation.z = (i ? 1 : -1) * (0.28 + k * 0.2);
        f.el[i].rotation.x = -0.6 + k * 0.4;
      }
    } else {
      f.body?.rotation.set(0.16 + k * 0.2, w * 0.1, w * 0.09);
      f.head.rotation.set(-0.05, w * 0.25, 0.32 + w * 0.1);
      for (const i of [0, 1]) {
        f.arms[i].rotation.set(
          (hunt ? -1.25 : -0.35) - k * 0.35 + Math.sin(t * 1.3 + i * 2 + f.ph * 0.2) * 0.12,
          0,
          (i ? 1 : -1) * 0.06,
        );
        f.el[i].rotation.set(-0.3 - (i ? 0.25 : 0), 0, 0);
      }
    }
    if (hunt && L < 1.35 && f.cd < 0) strike(f, dx, dz, L, were ? 1 : 1.7);
    if (Math.random() < dt * (hunt ? 0.12 : 0.03) && L < 30) audio.wild(were ? 'growl' : 'moan', p);
  };
  const zombies = (LITE ? who.zombies.slice(0, 2) : who.zombies).map((o) => life.extra(o, shamble));
  const were = life.extra(who.wolfman, shamble);
  let furred = false;
  const wolfHead = () => { // человеку в шубе ставим волчью голову и когти
    if (furred) return;
    furred = true;
    const b = makeBeast('dog', 'were').head;
    b.position.set(0, 0.1, 0.02);
    b.scale.setScalar(1.75);
    b.rotation.x = 0.1;
    for (const o of were.head.children) o.visible = false;
    were.head.add(b);
    for (const s of [-1, 1]) {
      const e = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 6), GLOW('#ffb21e'));
      e.position.set(s * 0.034, 0.022, 0.062);
      b.add(e);
    }
    const claw = merge(
      [-1.5, -0.5, 0.5, 1.5].map((i) =>
        rod([0, -0.33, i * 0.018], [0.01, -0.4, i * 0.022 + 0.012], 0.006, '#d9d2bf', 0.001)
      ),
    );
    for (const e of were.el) {
      e.add(new THREE.Mesh(claw, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4 })));
    }
  };

  // ── волки ──
  const pack = zoo.wolves(LITE ? 2 : 3);

  // ── совы на сухостое: стоят всегда, видно и днём ──
  const amber = GLOW('#ffc233'),
    owls = [],
    snagM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  for (let i = 0; i < 400 && owls.length < (LITE ? 4 : 9); i++) {
    const x = r.range(-300, 430), z = r.range(-420, 60);
    if (deep(x, z) < 9 || deep(x, z) > 34 || owls.some((o) => Math.hypot(o.x - x, o.z - z) < 45)) continue;
    const q = { x, y: 0, z };
    world.resolve(q, 0.5);
    const y = world.height(q.x, q.z, 1), snag = new THREE.Mesh(makeSnag(r), snagM), o = makeOwl(amber);
    snag.position.set(q.x, y, q.z);
    snag.castShadow = !LITE;
    scene.add(rigid(snag), rigid(o.g));
    world.circles.push([q.x, q.z, 0.2]);
    const home = V(q.x, y + 4.4, q.z);
    o.g.position.copy(home);
    owls.push({ ...o, x: q.x, z: q.z, home, st: 0, t: r.range(4, 20), a: r() * 6, turn: 0, snag });
  }

  // ── привидения и глаза в кустах ──
  const ghosts = Array.from({ length: LITE ? 1 : 2 }, () => {
    const o = { ...makeGhost(), t: 6, on: 0 };
    o.g.visible = false;
    scene.add(rigid(o.g));
    return o;
  });
  const stare = Array.from({ length: LITE ? 3 : 7 }, (_, i) => {
    const g = new THREE.Group(), m = GLOW(i % 3 ? '#e8d27a' : '#d8442a');
    for (const s of [-1, 1]) {
      const e = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), m);
      e.position.x = s * 0.045;
      g.add(e);
    }
    g.visible = false;
    scene.add(rigid(g));
    return { g, t: r.range(0, 4), life: 0 };
  });

  let depth = 0, tick = 0, dread = 0, out = 99, inside0 = false, stay = 0, next = 8, awake = false;
  const wakeAll = () => {
    awake = true;
    zombies.forEach((f, i) =>
      setTimeout(() => {
        const q = awake && place(24, 46);
        if (q) wake(f, q);
      }, 1500 + i * 2600)
    );
    setTimeout(() => {
      const q = awake && place(30, 48);
      if (q) zoo.release(pack, q);
    }, 6000);
  };
  const sleepAll = () => {
    awake = false;
    for (const f of [...zombies, were]) if (!f.gone) sleep(f);
    zoo.withdraw(pack);
    for (const o of [...ghosts, ...stare]) o.g.visible = false;
  };

  return {
    deep,
    zombies,
    were,
    pack,
    owls,
    ghosts,
    stare,
    get dread() {
      return dread;
    },
    update(dt, t) {
      if ((tick -= dt) < 0) {
        tick = 0.25;
        depth = A.y < 6 ? deep(A.x, A.z) : 0;
      }
      dread += (smooth(3, 34, depth) - dread) * Math.min(1, dt * 0.7);
      if (dread < 0.002) dread = 0;
      audio.dread(dread);
      mercy = api.flat() ? 8 : Math.max(0, mercy - dt);
      if (mercy > 0) { for (const o of pack) o.ring = Math.max(o.ring || 0, mercy); }
      for (const o of owls) {
        const d = Math.hypot(api.cam.x - o.home.x, api.cam.z - o.home.z);
        o.g.visible = o.snag.visible = d < (LITE ? 60 : 110);
        if (!o.g.visible) continue;
        o.t -= dt;
        if (o.st === 0) {
          const want = Math.atan2(api.cam.x - o.g.position.x, api.cam.z - o.g.position.z) - o.a;
          o.turn += (clamp(Math.atan2(Math.sin(want), Math.cos(want)), -2.6, 2.6) * (d < 40 ? 1 : 0) - o.turn) *
            Math.min(1, dt * 2.5);
          o.g.rotation.set(0, o.a, 0);
          o.head.rotation.set(
            clamp((o.home.y - api.cam.y) / Math.max(d, 2), 0, 0.7),
            o.turn,
            Math.sin(t * 0.4 + o.a) * 0.18,
          );
          o.wings.forEach((w, i) => {
            w.scale.setScalar(0.62);
            w.rotation.set(0, 0, (i ? -1 : 1) * 1.42);
          });
          if (o.t < 0) {
            o.t = 14 + Math.random() * 26;
            if (d < 70) audio.wild('hoot', o.g.position);
          }
          if (d < 4.2) {
            o.st = 1;
            o.t = 0;
            o.fly = Math.atan2(o.home.x - api.cam.x, o.home.z - api.cam.z) + 0.5;
            audio.wild('flap', o.g.position);
          }
        } else { // сорвалась, сделала круг, вернулась
          const k = clamp(-o.t / 11, 0, 1), R = Math.sin(k * Math.PI) * 26, a = o.fly + k * 5.2;
          const nx = o.home.x + Math.sin(a) * R, nz = o.home.z + Math.cos(a) * R;
          o.a = Math.atan2(nx - o.g.position.x, nz - o.g.position.z) || o.a;
          o.g.position.set(nx, o.home.y + Math.sin(k * Math.PI) * 5, nz);
          o.g.rotation.set(0.5, o.a, 0);
          o.head.rotation.set(-0.5, 0, 0);
          o.wings.forEach((w, i) => {
            w.scale.setScalar(1.15);
            w.rotation.set(0, 0, (i ? 1 : -1) * (Math.sin(t * 13) * 0.75 + 0.1));
          });
          if (k >= 1 && d > 9) {
            o.st = 0;
            o.g.position.copy(o.home);
            o.t = 9;
          }
        }
      }
      if (dread > 0.3 && api.live()) {
        out = 0;
        stay += dt;
        if (!inside0) {
          inside0 = true;
          say('в лесу тихо. слишком тихо');
        }
        if (!awake && [...zombies, were].map(life.suit.ready).every(Boolean)) wakeAll();
      } else {
        out += dt;
        if (depth < 1) inside0 = false;
        if (out > 14) {
          stay = 0;
          if (awake) sleepAll();
        }
      }
      if (!awake) return;
      // оборотень выходит, если засиделся в чаще
      if (stay > 45 && were.gone && dread > 0.6) {
        stay = -80;
        const q = place(30, 46);
        if (q) {
          audio.wild('howl', q);
          setTimeout(() => {
            if (!awake) return;
            wake(were, q);
            wolfHead();
            say('это не собака. беги');
          }, 3200);
        }
      }
      if ((next -= dt) < 0) {
        next = 6 + Math.random() * 13;
        const q = place(14, 40, 6);
        if (q && dread > 0.25) {
          audio.wild(['twig', 'howl', 'whisper', 'twig', 'hoot'][Math.floor(Math.random() * 5)], q);
        }
      }
      for (const o of ghosts) {
        o.m.uniforms.t.value = t;
        const p = o.g.position, d = Math.hypot(A.x - p.x, A.z - p.z);
        if (!o.on) {
          o.t -= dt * dread;
          if (o.t < 0) {
            const a = api.yaw() + (Math.random() - 0.5) * 1.3, R = 13 + Math.random() * 9;
            const x = A.x - Math.sin(a) * R, z = A.z - Math.cos(a) * R;
            if (deep(x, z) > 5) {
              p.set(x, world.height(x, z, 2) + 0.15, z);
              o.on = 1;
              o.k = 0;
              o.far = 0;
              o.dir = Math.random() * 6.28;
              o.g.visible = true;
            } else o.t = 2;
          }
          continue;
        }
        o.far += dt;
        const gone = d < 4.4 || o.far > 15;
        if (d < 4.4 && !o.said) {
          o.said = 1;
          audio.wild('whisper', p);
          api.chill(0.5);
        }
        o.k = clamp(o.k + dt * (gone ? -1.3 : 0.4), 0, 1);
        const v = d > 9 ? 0.9 : 0.35, ax = (A.x - p.x) / (d || 1), az = (A.z - p.z) / (d || 1);
        p.x += (ax * v * 0.6 + Math.sin(o.dir + t * 0.3) * 0.5) * dt;
        p.z += (az * v * 0.6 + Math.cos(o.dir + t * 0.3) * 0.5) * dt;
        p.y = world.height(p.x, p.z, 2) + 0.18 + Math.sin(t * 1.1) * 0.08;
        o.g.rotation.y = Math.atan2(ax, az);
        o.m.uniforms.a.value = o.k * 0.85;
        for (const e of o.eyes) e.material.opacity = o.k;
        if (gone && o.k <= 0) {
          o.on = 0;
          o.said = 0;
          o.t = 9 + Math.random() * 18;
          o.g.visible = false;
        }
      }
      for (const o of stare) {
        o.life -= dt;
        const p = o.g.position, d = Math.hypot(A.x - p.x, A.z - p.z);
        if (o.life <= 0 || d < 9) {
          o.g.visible = false;
          if ((o.t -= dt * dread) < 0) {
            const q = place(13, 27, 6);
            o.t = 2 + Math.random() * 6;
            if (q) {
              p.set(q.x, q.y + 0.35 + Math.random() * 1.1, q.z);
              o.life = 4 + Math.random() * 7;
            }
          }
          continue;
        }
        o.g.visible = (t * 0.37 + o.t * 3) % 1 > 0.045; // моргают
        o.g.rotation.y = Math.atan2(A.x - p.x, A.z - p.z);
      }
    },
  };
}
