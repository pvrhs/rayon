// Спорт во дворе: футбол с вратарями и счётом, броски в кольцо, турник с рекордом.
import * as THREE from 'three';
import { clamp, merge, rod } from '../core/utils.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
// поле лежит вдоль оси u, ворота на коротких сторонах
export const PITCH = { x: -237.4, z: -148.7, a: 0.616, half: 12.6, wide: 7.4 };
const U = [Math.sin(PITCH.a), Math.cos(PITCH.a)], W = [U[1], -U[0]], GW = 2.6, GH = 2.1, GD = 1.3;
export const GOALS = [1, -1].map((s) => ({
  s,
  x: PITCH.x + U[0] * PITCH.half * s,
  z: PITCH.z + U[1] * PITCH.half * s,
  a: s > 0 ? PITCH.a + Math.PI : PITCH.a, // лицом к центру поля
}));
export const HOOPS = [[-46.8, 19.35, 0.93], [-30.9, 31.25, 0.93 + Math.PI]].map(([x, z, a]) => ({
  x: x + Math.sin(a) * 1.24,
  z: z + Math.cos(a) * 1.24,
  a,
}));

function net() { // сетка на воротах: нитки по крыше-скату и бокам
  const P = [], n = 26, q = (u, k) => [u * GW, GH * (1 - k), -GD * k];
  for (let i = 0; i <= n; i++) {
    const u = (i / n) * 2 - 1;
    P.push(...q(u, 0), ...q(u, 1));
  }
  for (let i = 0; i <= 12; i++) {
    const k = i / 12;
    P.push(...q(-1, k), ...q(1, k));
    for (const s of [-1, 1]) {
      P.push(s * GW, GH * (1 - k), 0, s * GW, GH * (1 - k), -GD * k);
      P.push(s * GW, 0, -GD * k, s * GW, GH * (1 - k), -GD * k);
    }
  }
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
}

export function makeSport({ scene, world, G, M, loose, life, audio, talk, people, lite, near, api }) {
  const A = api.p, score = { me: 0, foe: 0, run: 0 };
  const nets = new THREE.LineBasicMaterial({ color: '#c9ccca', transparent: true, opacity: 0.55 }), geo = net();
  for (const g of GOALS) {
    g.y = G.height(g.x, g.z);
    const o = new THREE.LineSegments(geo, nets);
    o.position.set(g.x, g.y, g.z);
    o.rotation.y = g.a;
    scene.add(o);
    g.net = o;
  }
  const toGoal = (g, x, z) => { // вперёд из ворот и вбок
    const dx = x - g.x, dz = z - g.z, s = Math.sin(g.a), c = Math.cos(g.a);
    return [dx * c - dz * s, dx * s + dz * c];
  };
  // ── футбольный мяч ──
  const ball = api.ball;
  const reset = () => {
    ball.p.set(PITCH.x, G.height(PITCH.x, PITCH.z) + 0.13, PITCH.z);
    ball.v.set(0, 0, 0);
    ball.w.set(0, 0, 0);
    ball.o.position.copy(ball.p);
    ball.sleep = false;
    last = null;
  };
  let last = null, dead = 0, wob = 0, call = 0;
  const strike = (b, vx, vy, vz, who) => {
    b.sleep = false;
    b.still = 0;
    b.v.set(vx, vy, vz);
    b.w.set(vz * 4, 0, -vx * 4);
    if (who !== undefined) last = who;
    audio.hit('punch', b.p);
  };
  reset();
  life.spots.push({
    get x() {
      return ball.p.x;
    },
    get z() {
      return ball.p.z;
    },
    y: () => ball.p.y - 0.12,
    rad: 1.35,
    label: () => 'пробить по мячу',
    test: () => !life.ride && !bar.on,
    act: () => {
      const d = api.dir(), l = Math.hypot(d.x, d.z) || 1, k = 14 + api.speed() * 1.1;
      strike(ball, (d.x / l) * k, 2.6 + clamp(d.y, -0.2, 0.6) * 13, (d.z / l) * k, 'me');
      api.kick();
    },
  });
  const onPitch = (x, z, m = 0) => {
    const dx = x - PITCH.x, dz = z - PITCH.z;
    return Math.abs(dx * U[0] + dz * U[1]) < PITCH.half + m && Math.abs(dx * W[0] + dz * W[1]) < PITCH.wide + m;
  };
  function goals(dt) {
    wob = Math.max(0, wob - dt * 1.6);
    for (const g of GOALS) {
      if (g.hit) g.net.scale.z = 1 + Math.sin(wob * 22) * 0.12 * wob;
      const [u, w] = toGoal(g, ball.p.x, ball.p.z), y = ball.p.y - g.y;
      if (Math.abs(u) > GW + 0.1 || w > 0 || w < -GD - 0.4 || y > GH) continue;
      if (dead <= 0 && w < -0.12) {
        dead = 4;
        wob = 1;
        for (const q of GOALS) q.hit = q === g;
        const me = last === 'me';
        if (me) {
          score.me++;
          score.run++;
          api.step('goal');
        } else if (Math.hypot(A.x - PITCH.x, A.z - PITCH.z) < 40) score.foe++;
        audio.hit('metal', ball.p);
        if (Math.hypot(A.x - PITCH.x, A.z - PITCH.z) < 40) {
          api.say(me ? `гол! твоих ${score.me}, у мужиков ${score.foe}` : `мужики забили. ${score.me} : ${score.foe}`);
          const f = team.find((q) => !q.gone && !q.down);
          if (f) talk().bark?.(f, me ? 'calm' : 'win');
        }
      }
      // сетка держит мяч
      const back = -GD * (1 - y / GH);
      if (w < back + 0.12) {
        const s = Math.sin(g.a), c = Math.cos(g.a), k = back + 0.14 - w;
        ball.p.x += s * k;
        ball.p.z += c * k;
        ball.v.multiplyScalar(0.25);
      } else ball.v.multiplyScalar(1 - Math.min(0.9, dt * 3));
    }
    if (dead > 0 && (dead -= dt) <= 0) reset();
    if (!onPitch(ball.p.x, ball.p.z, 9) && Math.hypot(ball.p.x - A.x, ball.p.z - A.z) > 22 && dead <= 0) dead = 3;
  }

  // ── мужики: двое в поле, двое в воротах ──
  const mind = (f, dt, t) => {
    const p = f.g.position, far = Math.hypot(A.x - PITCH.x, A.z - PITCH.z);
    if (f.gone) {
      if (far < 130 && !api.dark() && life.suit.ready(f)) {
        f.gone = false;
        f.g.visible = true;
        f.dead = 0;
        f.down = f.mood = null;
        f.hp = undefined;
        f.go = null;
        const k = f.keep ? GOALS[f.n].s * (PITCH.half - 0.7) : (f.n ? 4 : -4);
        p.set(PITCH.x + U[0] * k, 0, PITCH.z + U[1] * k);
        p.y = world.height(p.x, p.z, 50);
        f.a = PITCH.a;
        f.c[2] = 0.24;
        life.suit(f);
        for (const o of [...f.l, ...f.arms, ...f.kn, ...f.el, f.head]) o.rotation.set(0, 0, 0);
      }
      return;
    }
    f.g.visible = far < 130;
    if (far > 140 || api.dark()) {
      f.gone = true;
      f.g.visible = false;
      f.c[0] = 1e6;
      return;
    }
    if (far > 90) return;
    const b = ball.p, dx = b.x - p.x, dz = b.z - p.z, D = Math.hypot(dx, dz), live = dead <= 0 && onPitch(b.x, b.z, 7);
    f.cd = Math.max(0, (f.cd || 0) - dt);
    f.leg = Math.max(0, (f.leg || 0) - dt * 3.2);
    f.dive = Math.max(0, (f.dive || 0) - dt * 1.3);
    if (f.keep) {
      const g = GOALS[f.n], [u, w] = toGoal(g, b.x, b.z), s = Math.sin(g.a), c = Math.cos(g.a);
      const y = b.y - g.y, vw = ball.v.x * s + ball.v.z * c;
      let to = clamp(u * 0.5, -1.7, 1.7);
      if (vw < -3 && w < 14) to = clamp(u + ((ball.v.x * c - ball.v.z * s) * w) / -vw, -2.1, 2.1); // куда прилетит
      const X = g.x + c * to + s * 0.55, Z = g.z - s * to + c * 0.55;
      life.march(f, X, Z, vw < -3 ? 3.1 : 2, dt, 0.12);
      if (Math.hypot(X - p.x, Z - p.z) < 0.35) {
        const a = Math.atan2(dx, dz);
        f.a += Math.atan2(Math.sin(a - f.a), Math.cos(a - f.a)) * Math.min(1, dt * 7);
        f.g.rotation.y = f.a;
      }
      if (live && D < 1.08 && y < 1.9 && f.cd <= 0) {
        f.cd = 0.9;
        const v = ball.v.length();
        if (Math.random() < clamp(1.15 - v * 0.043 - Math.max(0, D - 0.4) * 0.6, 0.12, 1)) {
          f.dive = 1;
          f.side = u > to ? 1 : -1;
          const k = 9 + Math.random() * 4, q = (Math.random() - 0.5) * 8;
          strike(ball, s * k + c * q, 3.2, c * k - s * q, 'foe');
          if (v > 9) api.near(p) && talk().bark?.(f, 'win');
        }
      }
      const k = Math.max(f.dive, vw < -3 && w < 9 ? 0.55 : 0.2);
      for (const i of [0, 1]) {
        f.arms[i].rotation.set(-0.5 - k * 1.5, 0, (i ? 1 : -1) * (0.25 + k * 0.5));
        f.el[i].rotation.set(-0.7 * (1 - k), 0, 0);
      }
    } else {
      const g = GOALS[f.n], own = GOALS[1 - f.n], mate = team.find((q) => !q.keep && q !== f && !q.gone);
      const closer = !mate || D < Math.hypot(b.x - mate.g.position.x, b.z - mate.g.position.z) + 0.6;
      if (live && closer) { // заходит за мяч со стороны своих ворот и бьёт
        const gx = g.x - b.x, gz = g.z - b.z, l = Math.hypot(gx, gz) || 1;
        life.march(f, b.x - (gx / l) * 0.35, b.z - (gz / l) * 0.35, 4.1, dt, 0.15);
        if (D < 0.8 && b.y - p.y < 0.7 && f.cd <= 0) {
          f.cd = 0.75;
          f.leg = 1;
          const shot = l < 11, k = shot ? 12 + Math.random() * 4 : 5.5, q = (Math.random() - 0.5) * (shot ? 0.34 : 0.7);
          const c = Math.cos(q), s = Math.sin(q), X = gx / l, Z = gz / l;
          strike(ball, (X * c - Z * s) * k, shot ? 1.5 + Math.random() * 3 : 0.8, (X * s + Z * c) * k, 'foe');
        }
      } else { // держит середину между мячом и своими воротами
        life.march(
          f,
          live ? (b.x + own.x) / 2 : PITCH.x + U[0] * (f.n ? -4 : 4),
          live ? (b.z + own.z) / 2 : PITCH.z + U[1] * (f.n ? -4 : 4),
          2.2,
          dt,
          0.8,
        );
      }
      if (f.leg > 0) {
        const k = Math.sin(f.leg * Math.PI);
        f.l[0].rotation.x = -1.15 * k;
        f.kn[0].rotation.x = 0.5 * (1 - k);
      }
    }
  };
  const team = people.map((o, i) => {
    const f = life.extra(o, mind);
    f.keep = i < 2;
    f.n = i % 2;
    return f;
  });

  // ── баскетбол ──
  const orange = api.orange;
  let shot = 0, streak = 0;
  const hoopH = 3.05;
  for (const h of HOOPS) h.y = G.height(h.x, h.z) + hoopH;
  const aim = () => { // к какому кольцу повёрнут
    const d = api.dir();
    return HOOPS.map((h) => {
      const x = h.x - A.x, z = h.z - A.z, l = Math.hypot(x, z) || 1;
      return { h, l, k: (x * d.x + z * d.z) / l };
    }).filter((q) => q.l < 16).sort((a, b) => b.k - a.k)[0];
  };
  life.spots.push({
    get x() {
      return orange.p.x;
    },
    get z() {
      return orange.p.z;
    },
    y: () => orange.p.y - 0.12,
    rad: 1.35,
    label: () => (aim() ? 'бросить в кольцо' : 'бросить мяч'),
    test: () => !life.ride && !bar.on,
    act: () => {
      const q = aim(), d = api.dir();
      orange.p.set(A.x + d.x * 0.35, A.y + 1.95, A.z + d.z * 0.35);
      api.kick(true);
      if (!q) {
        strike(orange, d.x * 7, 4, d.z * 7);
        return;
      }
      // навесом ровно в кольцо; мажет сильнее издалека и на бегу
      const x = q.h.x - orange.p.x,
        z = q.h.z - orange.p.z,
        l = Math.hypot(x, z),
        h = q.h.y - orange.p.y,
        vy = Math.sqrt(2 * 9.8 * (Math.max(h, 0) + 0.85 + l * 0.13)),
        T = (vy + Math.sqrt(Math.max(0.01, vy * vy - 2 * 9.8 * h))) / 9.8,
        miss = (0.01 + l * 0.005 + api.speed() * 0.02) * (2 - clamp(q.k, 0, 1)),
        e = () => 1 + (Math.random() + Math.random() - 1) * miss * 1.7;
      const a = (Math.random() + Math.random() - 1) * miss * 0.9,
        c = Math.cos(a),
        s = Math.sin(a),
        k = (e() * (1 + 0.062 * T)) / T; // чуть сильнее: мяч тормозит о воздух
      strike(orange, (x * c - z * s) * k, vy, (x * s + z * c) * k);
      shot = 4;
    },
  });
  let was = 0;
  function hoops(dt) {
    const p = orange.p;
    if (shot > 0) {
      shot -= dt;
      for (const h of HOOPS) {
        const dx = p.x - h.x, dz = p.z - h.z, d = Math.hypot(dx, dz);
        if (orange.v.y < 0 && was >= h.y && p.y < h.y) {
          if (d < 0.17) { // чисто
            shot = 0;
            streak++;
            orange.v.set(orange.v.x * 0.15, orange.v.y * 0.6, orange.v.z * 0.15);
            audio.hit('tick', p);
            api.step('hoop');
            api.say(streak > 1 ? `в кольцо, ${streak} подряд` : 'в кольцо');
          } else if (d < 0.38) { // дужка
            orange.v.set((dx / d) * 2.2, 2.4, (dz / d) * 2.2);
            audio.hit('metal', p);
          }
        }
        // щит за кольцом
        const s = Math.sin(h.a), c = Math.cos(h.a), w = dx * s + dz * c, u = dx * c - dz * s;
        if (w < -0.16 && w > -0.5 && Math.abs(u) < 0.85 && Math.abs(p.y - h.y - 0.35) < 0.6) {
          const vn = orange.v.x * s + orange.v.z * c;
          if (vn < 0) {
            orange.v.x -= s * vn * 1.6;
            orange.v.z -= c * vn * 1.6;
            audio.hit('thump', p);
          }
        }
      }
      if (shot <= 0 && orange.v.lengthSq() > 0.2 && p.y > 2) shot = 0.5;
      if (p.y < world.height(p.x, p.z, p.y) + 0.3 && shot < 3 && shot > 0) {
        shot = 0;
        streak = 0;
      }
    }
    was = p.y;
    const [x, z] = [-38.9, 25.3];
    if (Math.hypot(p.x - x, p.z - z) > 26 && Math.hypot(p.x - A.x, p.z - A.z) > 20) {
      orange.p.set(x, G.height(x, z) + 0.13, z);
      orange.v.set(0, 0, 0);
      orange.sleep = false;
    }
  }

  // ── турник ──
  const BAR = 2.42, bar = { on: false, k: 0, up: 0, n: 0, tired: 0, best: api.best() | 0, x: 0, z: 0, a: 0.93, h: BAR };
  (() => { // свободное место рядом с площадкой
    for (let R = 12.5; R < 24; R += 0.7) {
      for (let i = 0; i < 40; i++) {
        const a = i * 0.157 + 1.2, x = -38.9 + Math.cos(a) * R, z = 25.3 + Math.sin(a) * R;
        const free = [[0, 0], [1.6, 0], [-1.6, 0], [0, 1.6], [0, -1.6]].every(([u, v]) =>
          G.roadAt(x + u, z + v) < 0.05 && G.walkAt(x + u, z + v) < 0.1 && near(x + u, z + v) > 3
        );
        if (!free || world.circles.some((c) => Math.hypot(c[0] - x, c[1] - z) < c[2] + 2)) continue;
        if (world.segs.some((s) => Math.hypot((s.ax + s.bx) / 2 - x, (s.az + s.bz) / 2 - z) < 3)) continue;
        bar.x = x;
        bar.z = z;
        return;
      }
    }
  })();
  bar.y = G.height(bar.x, bar.z);
  {
    const L = [], c = '#3f5f7a', st = '#8f9497', X = [-2.0, -0.62, 0.62, 2.0], H = [1.75, BAR, BAR, 1.75];
    X.forEach((x, i) => L.push(rod([x, -0.3, 0], [x, H[i] + 0.06, 0], 0.038, c)));
    L.push(
      rod([-0.62, BAR, 0], [0.62, BAR, 0], 0.017, st),
      rod([-2.0, 1.75, 0], [-0.62, 1.75, 0], 0.017, st),
      rod([0.62, 1.75, 0], [2.0, 1.75, 0], 0.017, st),
    );
    const m = new THREE.Mesh(merge(L).rotateY(bar.a).translate(bar.x, bar.y, bar.z), M.prop);
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
    for (const x of X) world.circle(bar.x + Math.cos(bar.a) * x, bar.z - Math.sin(bar.a) * x, 0.06);
  }
  const drop = (why) => {
    if (!bar.on) return;
    bar.on = false;
    api.grip(null);
    const best = bar.n > bar.best;
    if (best) api.best(bar.best = bar.n);
    if (bar.n) api.say(`${why}${bar.n} ${best ? 'раз, новый рекорд' : `раз, рекорд ${bar.best}`}`);
  };
  life.spots.push({
    x: bar.x,
    z: bar.z,
    y: () => bar.y,
    rad: 1.2,
    label: () => (bar.on ? 'спрыгнуть' : 'повиснуть на турнике'),
    test: () => !life.ride && !life.load,
    act: () => {
      if (bar.on) {
        drop('');
        return;
      }
      Object.assign(bar, { on: true, k: 0, up: 0, n: 0, tired: 0 });
      api.grip(bar);
      api.say(api.touch ? 'кнопка прыжка: подтянуться' : 'пробел: подтянуться, E: спрыгнуть');
    },
  });

  return {
    ball,
    orange,
    team,
    bar,
    score,
    // пока висит, ходить нельзя: пробел тянет вверх, ноги отпускают
    hang(dt, want, quit) {
      if (!bar.on) return false;
      if (quit) {
        drop('');
        return true;
      }
      if (want && bar.up <= 0 && bar.k < 0.12) bar.up = 1;
      const slow = 1 + bar.tired * 1.5;
      if (bar.up > 0) {
        bar.k = Math.min(1, bar.k + (dt * 1.9) / slow);
        if (bar.k >= 1) {
          bar.up = 0;
          bar.n++;
          bar.tired += 0.055 + bar.n * 0.0022;
          api.step('pull');
          audio.hit('swing', A);
          api.say(String(bar.n));
        }
      } else {
        bar.k = Math.max(0, bar.k - (dt * 2.1) / Math.sqrt(slow));
        bar.tired = Math.max(0, bar.tired - dt * (bar.k > 0 ? 0 : 0.035));
      }
      if (bar.tired > 1.15) drop('руки забились: ');
      return true;
    },
    update(dt) {
      const d = Math.hypot(A.x - PITCH.x, A.z - PITCH.z);
      if (d < 130) { for (const f of team) if (f.gone) mind(f, dt, 0); }
      if (d < 90) goals(dt);
      if (Math.hypot(A.x + 38.9, A.z - 25.3) < 60) hoops(dt);
      call -= dt;
      if (d > 60 && score.me + score.foe) score.me = score.foe = 0;
    },
  };
}
