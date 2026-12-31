import { clamp } from '../core/utils.js';
import { PARK } from '../vehicles/skateboard.js';

// Скейтеры на рампе: разгоняются, вылетают над краем, крутят флипы на фанбоксе и катят по перилу.
// Иногда падают, отдыхают у лавки, а от выстрелов разбегаются, как все.
const G0 = 9.8,
  LANES = [{ v: -1.8, k: 'box' }, { v: 2.4, k: 'rail' }, { v: 0.75, k: 'flat' }],
  // где стоят и смотрят: u, v от центра площадки, куда лицом
  REST = [[-6.1, 5.2, Math.PI], [-9.7, 5.3, Math.PI - 0.5], [5.4, 5.3, Math.PI + 0.35], [7.0, 5.0, Math.PI - 0.6], [
    1.2,
    5.4,
    Math.PI,
  ]];
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), rnd = (a, b) => a + Math.random() * (b - a);

export function makeSkaters({ life, skate, world, audio, talk, people, lite, api }) {
  const { X, Z, LIP, FLAT, HH, RAIL, BOX } = PARK, L = [];
  const h = (u, v) => skate.top(X + u, Z + v) ?? 0;
  const slope = (u, v) => clamp((h(u + 0.06, v) - h(u - 0.06, v)) / 0.12, -3.1, 3.1);
  const snd = (k, f) => api.near(f.g.position, 45) && audio.hit(k, f.g.position);
  const riders = () => L.filter((q) => q.f.task && q.st !== 'home').length;

  // доска без хозяина: докатывается и ложится
  const free = (q, dt) => {
    const b = q.b;
    if (q.w || q.y > h(q.u, q.v) + 0.01) {
      q.vy -= G0 * dt;
      q.w *= Math.exp(-dt * 0.8);
      q.w -= G0 * Math.sin(Math.atan(slope(q.u, q.v))) * dt;
      q.u = clamp(q.u + q.w * dt, -LIP + 0.3, LIP - 0.3);
      q.y = Math.max(h(q.u, q.v), q.y + q.vy * dt);
      if (q.y <= h(q.u, q.v)) q.vy = 0;
      if (Math.abs(q.w) < 0.15 && Math.abs(slope(q.u, q.v)) < 0.05) q.w = 0;
    }
    b.grind = null;
    b.vy = 0;
    b.pose(X + q.u, q.y, Z + q.v, q.a, 0);
  };
  // под мышкой
  const carry = (q) => {
    const p = q.f.g.position, a = q.f.a, b = q.b, s = q.f.h;
    b.d.rotation.set(0, 0, 0);
    b.g.position.set(p.x - Math.cos(a) * 0.27 * s, p.y + 0.86 * s, p.z + Math.sin(a) * 0.27 * s);
    b.g.rotation.set(0.12, a, Math.PI / 2 - 0.12);
    q.f.arms[0].rotation.set(0.05, 0, -0.2);
    q.f.el[0].rotation.set(-0.35, 0, 0.1);
  };
  const lay = (q) => { // положил рядом и поставил ногу
    const f = q.f, p = f.g.position, a = f.a;
    q.b.pose(p.x + Math.sin(a) * 0.34, world.height(p.x, p.z, p.y + 0.3), p.z + Math.cos(a) * 0.34, a + Math.PI / 2, 0);
  };
  const start = (q) => {
    q.st = 'go';
    q.T = rnd(24, 48);
    q.f.go = null;
    q.f.task = q.mind;
    q.u = rnd(-2, 2) + (q.lane.k === 'flat' ? 0 : Math.sign(q.f.stand.x - X || 1) * 6);
  };
  const rest = (q) => {
    const f = q.f;
    q.st = 'rest';
    q.T = rnd(9, 26);
    f.task = null;
    f.back = 0;
    f.a = f.stand.a;
    f.m = 0;
    lay(q);
  };
  // соскочил: доска катится сама, дальше живёт как все жители
  const quit = (q) => {
    if (!q.f.task) return;
    q.f.task = null;
    q.st = 'off';
    q.f.back = 0;
    q.f.g.rotation.set(0, q.f.a, 0);
    if (q.held) {
      q.held = false;
      q.w = 0;
      q.u = clamp(q.f.g.position.x - X, -LIP + 0.4, LIP - 0.4);
      q.v = clamp(q.f.g.position.z - Z, -4, 5.6);
    }
  };
  const fall = (q) => {
    const f = q.f, s = Math.sign(q.w) || 1;
    q.st = 'fell';
    q.w *= 0.7;
    q.vy = 0;
    q.y = Math.max(h(q.u, q.v), q.y);
    f.a = q.a;
    life.slip(f, s * Math.min(3.4, 1 + Math.abs(q.w) * 0.5), rnd(-0.8, 0.8));
    snd('bat', f);
    if (Math.random() < 0.5) setTimeout(() => api.near(f.g.position, 25) && talk().bark?.(f, 'swear'), 900);
  };

  // тело на доске
  const pose = (q, dt, t, pitch) => {
    const f = q.f, b = q.b, up = q.air || q.gr, P = q.push > 0 ? Math.sin(q.push * Math.PI) : 0;
    const want = q.air
      ? (q.pop > 0 ? 0.62 : 0.95)
      : q.gr
      ? 0.62
      : 0.4 + Math.min(0.5, Math.abs(pitch) * 0.4) + q.load * 0.55;
    q.tuck += (want - q.tuck) * Math.min(1, dt * 11);
    const w = q.tuck, hip = f.l[0].position.y * f.h, drop = hip * (1 - Math.cos(w)) * 0.97, y = 0.085 - drop;
    const g = f.g, s = Math.sin(q.a), c = Math.cos(q.a), n = -Math.sin(pitch) * y;
    g.position.set(b.g.position.x + s * n, b.g.position.y + Math.cos(pitch) * y, b.g.position.z + c * n);
    g.rotation.set(0, 0, 0);
    g.rotateY(q.a);
    g.rotateX(-pitch);
    g.rotateY((q.goofy ? 1 : -1) * Math.PI / 2);
    f.a = q.a;
    const back = q.goofy ? 1 : 0;
    for (const i of [0, 1]) {
      const o = i ? 1 : -1, k = i === back ? P : 0;
      f.l[i].rotation.set(-w * (1 - k * 0.7), 0, o * 0.27 * (1 - k * 0.6) - o * k * Math.cos(q.push * 3.1) * -0.4);
      f.kn[i].rotation.set(w * 2 * (1 - k * 0.85), 0, 0);
      f.arms[i].rotation.set(
        -0.15,
        0,
        o * (up ? 1.2 : 0.55 + Math.sin(t * 2.1 + o + q.i) * 0.08 + Math.abs(pitch) * 0.25),
      );
      f.el[i].rotation.set(-0.45, 0, 0);
    }
    f.body?.rotation.set(0.2 + w * 0.3, 0, 0);
    f.head.rotation.set(-0.1, (q.goofy ? -1 : 1) * 1.05, 0);
    f.sh.visible = false;
    f.c[0] = g.position.x;
    f.c[1] = g.position.z;
    f.c[2] = 0.24;
  };

  const ride = (q, dt, t) => {
    const b = q.b, dir = Math.sign(q.w) || q.dir, au = Math.abs(q.u), flat = au < FLAT;
    q.dir = dir;
    q.T -= dt;
    q.load = Math.max(0, q.load - dt * 3);
    let pitch = null, st = 0;
    if (q.air === 'lip') { // вылет над краем: полоборота и обратно в рампу
      q.t += dt;
      q.y = HH + PARK.BASE + q.vy * q.t - G0 * q.t * q.t / 2;
      const T = (2 * q.vy) / G0, k = clamp(q.t / T, 0, 1), e = k * k * (3 - 2 * k);
      q.a = q.a0 + Math.PI * e * q.turn;
      pitch = 1.2 * (1 - 2 * k);
      if (k >= 1) {
        q.air = null;
        q.a = wrap(q.a0 + Math.PI);
        q.u = q.side * (LIP - 0.16);
        q.w = -q.side * q.vy * 0.93;
        q.y = h(q.u, q.v);
        b.pitch = -1.2;
        snd('bat', q.f);
        if (Math.random() < 0.05) return fall(q);
      }
    } else if (q.air) { // олли
      q.t += dt;
      q.vy -= G0 * dt;
      q.y += q.vy * dt;
      q.u += q.w * dt;
      if (q.flip) {
        q.fl = Math.min(1, q.fl + dt / q.flip);
        st = 1.02 + 0.95 * q.fl;
        if (q.fl >= 1) st = 0;
      }
      const f0 = h(q.u, q.v);
      if (q.lane.k === 'rail' && Math.abs(q.u) < RAIL.u && q.vy < 0.6 && q.y <= RAIL.y + 0.04) {
        q.air = null;
        q.gr = true;
        q.y = RAIL.y;
        q.vy = 0;
        q.side90 = Math.random() < 0.5 ? (Math.random() < 0.5 ? 1 : -1) : 0;
        snd('metal', q.f);
      } else if (q.y <= f0) {
        q.air = null;
        q.y = f0;
        q.load = 0.7;
        snd('bat', q.f);
        if (Math.random() < (q.flip ? 0.13 : 0.03)) return fall(q);
      }
    } else if (q.gr) { // едет по перилу
      q.w -= dir * dt * 0.9;
      q.u += q.w * dt;
      q.y = RAIL.y;
      q.yaw += (q.side90 * 1.45 - q.yaw) * Math.min(1, dt * 14);
      if (Math.abs(q.u) > RAIL.u && Math.sign(q.u) === dir) {
        q.gr = null;
        q.air = 'olli';
        q.vy = 0.7;
        q.t = 0;
        q.flip = 0;
        if (Math.random() < 0.1) return fall(q);
      }
    } else { // колёсами по поверхности
      const m = slope(q.u, q.v), an = Math.atan(m);
      q.w -= G0 * Math.sin(an) * 0.94 * dt;
      q.w -= Math.sign(q.w) * Math.min(Math.abs(q.w), 0.16 * dt);
      q.u += q.w * Math.cos(an) * dt;
      q.y = h(q.u, q.v);
      const sp = Math.abs(q.w);
      if (flat && au < FLAT - 0.5) {
        if (q.T <= 0) { // накатался
          q.w -= Math.sign(q.w) * Math.min(sp, 4.2 * dt);
          if (sp < 0.5) return done(q);
        } else if (sp < q.cruise && q.push <= 0 && q.load <= 0) q.push = 1e-3;
      }
      if (q.push > 0) {
        q.push += dt / 0.62;
        if (q.push < 0.7) q.w += dir * dt * (sp < 2 ? 4.5 : 3.1);
        if (q.push >= 1 || !flat) q.push = 0;
      }
      // дошёл до края: хватает хода, вылетает, не хватает, разворачивается на склоне
      const side = Math.sign(q.u);
      if (Math.abs(q.u) > LIP - 0.06) {
        q.u = side * (LIP - 0.06);
        if (sp > 1.1 && dir === side) {
          q.air = 'lip';
          q.side = side;
          q.vy = Math.min(3.4, sp);
          q.a0 = q.a;
          q.t = 0;
          q.turn = Math.random() < 0.5 ? 1 : -1;
          q.cruise = rnd(5.1, 6.5);
        } else q.w = -side * 0.3;
      } else if (!flat && sp < 0.35) q.cruise = rnd(5.2, 6.5);
      // толчки перед фигурами
      if (!q.air && flat && sp > 3.2 && q.T > 0) {
        const x = q.u * dir;
        if (q.lane.k === 'box' && x > -BOX.b - 0.25 && x < -BOX.b + 0.1 && x - dir * q.w * dt < -BOX.b + 0.1) {
          jump(q, 2.3, 0.55);
        } else if (q.lane.k === 'rail' && x > -RAIL.u - 0.31 * sp && x < -RAIL.u - 0.12 * sp) jump(q, 3.15, 0);
        else if (q.lane.k === 'flat' && q.can && x > -0.4 && x < 0.6) jump(q, 3.0, 0.7);
        if (q.lane.k !== 'box' && x > -4.6 && x < -3 && !q.push) q.load = Math.min(1, q.load + dt * 7);
      }
      if (x0(q, 6)) q.can = Math.random() < 0.7;
    }
    if (q.air !== 'lip') { // нос по ходу; на склоне, где встал, доворачивает
      q.yaw *= q.gr ? 1 : Math.exp(-dt * 12);
      const to = q.w > 0.05 ? Math.PI / 2 : q.w < -0.05 ? -Math.PI / 2 : q.a, d = wrap(to - q.a);
      q.a = wrap(q.a + (Math.abs(d) > 2.9 ? 2.9 * q.turn : d) * Math.min(1, dt * 9));
    }
    b.grind = q.gr ? { pitch: 0, roll: 0 } : null;
    b.vy = q.air ? q.vy : 0;
    b.load = q.load;
    b.pose(X + q.u, q.y, Z + q.v, q.a + q.yaw, st);
    if (pitch !== null) {
      b.pitch = pitch;
      b.g.rotation.x = -pitch;
    }
    pose(q, dt, t, b.pitch);
    // человек или я на пути: тормозит и спрыгивает
    if (!q.air && !q.gr && Math.abs(q.w) > 0.8) {
      const p = b.g.position;
      const bad = (o, r) => {
        const du = (o.x - p.x) * dir, dv = Math.abs(o.z - p.z);
        return du > 0 && du < 0.5 + Math.abs(q.w) * 0.22 && dv < r && Math.abs(o.y - p.y) < 1.2;
      };
      if (bad(api.p, 0.55) || life.folk.some((e) => e !== q.f && !e.gone && !e.down && bad(e.g.position, 0.5))) {
        q.w *= Math.exp(-dt * 9);
        q.T = Math.min(q.T, 0);
        if (Math.abs(q.w) < 1.2 && flat) return done(q);
      }
    }
  };
  const x0 = (q, u) => Math.abs(q.u) > u && Math.abs(q.u) < u + 0.3;
  const jump = (q, vy, flip) => {
    q.air = 'olli';
    q.t = 0;
    q.vy = vy;
    q.push = 0;
    q.fl = 0;
    q.flip = flip && Math.random() < 0.6 ? flip * 0.72 : 0;
    q.b.heel = Math.random() < 0.4;
    q.load = 0;
    q.can = false;
    snd('bat', q.f);
  };
  // слез посреди площадки, взял доску и пошёл к своим
  const done = (q) => {
    const f = q.f;
    q.st = 'home';
    q.w = 0;
    q.held = true;
    f.a = q.a;
    f.go = null;
    f.sh.visible = true;
    f.g.rotation.set(0, f.a, 0);
    f.g.position.set(X + q.u, q.y, Z + q.v + 0.2);
  };
  const mount = (q) => {
    const f = q.f;
    Object.assign(q, {
      st: 'ride',
      held: false,
      w: 0,
      vy: 0,
      y: 0,
      air: null,
      gr: null,
      push: 1e-3,
      load: 0,
      yaw: 0,
      tuck: 0.2,
    });
    q.u = clamp(f.g.position.x - X, -FLAT + 1, FLAT - 1);
    q.v = q.lane.v;
    q.dir = q.u > 0 ? -1 : 1;
    q.w = q.dir * 0.6;
    q.a = q.dir * Math.PI / 2;
    q.y = h(q.u, q.v);
    q.cruise = rnd(5.2, 6.3);
    q.can = true;
    for (let i = 0; i < 6; i++) q.b.pose(X + q.u, q.y, Z + q.v, q.a, 0);
    snd('bat', f);
  };
  const mindOf = (q) => (f, dt, t) => {
    const p = f.g.position;
    if (q.st === 'ride') return ride(q, dt, t);
    if (q.st === 'fell') { // встал, идёт за доской
      const d = life.march(f, X + q.u, Z + q.v + 0.3, 1.9, dt, 0.35);
      q.t += dt;
      if (d < 0.55 || q.t > 9) {
        q.held = true;
        if (Math.random() < 0.35) q.T = 0;
        q.st = q.T > 6 ? 'go' : 'home';
        if (q.st === 'go') q.u = clamp(q.u, -5, 5);
        f.go = null;
      }
      return;
    }
    if (q.st === 'go') {
      const d = life.march(f, X + q.u, Z + q.lane.v, 1.7, dt, 0.25);
      if (d < 0.4) return mount(q);
    } else {
      const d = life.march(f, f.stand.x, f.stand.z, 1.5, dt, 0.25);
      if (d < 0.4) {
        q.held = false;
        q.lane = null;
        return rest(q);
      }
    }
    if (q.held) carry(q);
    if ((p.y < -20)) quit(q);
  };

  people.slice(0, lite ? 3 : 5).forEach((o, i) => {
    const f = life.extra(o, null),
      q = { f, i, st: 'gone', goofy: i % 2, b: skate.deck(), lane: null, turn: 1, a: 0, t: 0, T: 0 };
    const [u, v, a] = REST[i];
    f.stand = { x: X + u, z: Z + v, a, k: i, talk: i < 2 ? 1 : 0 };
    q.mind = mindOf(q);
    q.f.skate = () => quit(q);
    L.push(q);
  });
  let slow = 0, wait = 0;
  return {
    list: L,
    update(dt) {
      const far = Math.hypot(api.p.x - X, api.p.z - Z), night = api.dark();
      slow -= dt;
      for (const q of L) {
        const f = q.f;
        if (f.gone) {
          q.b.g.visible = false;
          if (q.st !== 'gone') { // забрала скорая
            q.st = 'gone';
            f.task = null;
            q.lane = null;
            q.hurt = true;
          }
          if (far < 125 && far > (q.hurt ? 45 : 0) && !night && slow <= 0 && !f.med && life.suit.ready(f)) {
            slow = lite ? 0.7 : 0.3;
            q.hurt = false;
            f.gone = false;
            f.dead = 0;
            f.down = f.mood = null;
            f.hp = undefined;
            f.go = null;
            f.g.position.set(f.stand.x, world.height(f.stand.x, f.stand.z, 2), f.stand.z);
            f.c[2] = 0.24;
            life.suit(f);
            f.g.rotation.set(0, f.stand.a, 0);
            for (const e of [...f.l, ...f.arms, ...f.kn, ...f.el, f.head]) e.rotation.set(0, 0, 0);
            Object.assign(q, {
              w: 0,
              vy: 0,
              y: 0,
              u: f.stand.x - X,
              v: f.stand.z - Z,
              load: 0,
              tuck: 0.3,
              yaw: 0,
              push: 0,
              air: null,
            });
            rest(q);
            q.T = i0(q);
          }
          continue;
        }
        q.b.g.visible = f.g.visible || q.st === 'off' || q.st === 'fell';
        if (far > 140 || (night && far > 60)) {
          if (f.dead) continue;
          f.gone = true;
          f.g.visible = q.b.g.visible = false;
          f.c[0] = 1e6;
          f.task = f.mood = f.down = null;
          q.lane = null;
          q.st = 'gone';
          continue;
        }
        if (q.st === 'fell') {
          if (f.down) q.t = 0;
          free(q, dt);
          if (f.dead) f.task = null;
        } else if (f.down && f.task) quit(q); // сбил не сам
        if (q.st === 'off') {
          free(q, dt);
          if (!f.down && !f.mood && !f.dead && !f.med) {
            q.lane = null;
            q.st = 'home';
            q.held = true;
            f.go = null;
            f.back = 0;
            f.task = q.mind;
          }
        }
        if (q.st === 'rest' && !f.down && !f.mood) {
          if ((q.T -= dt) > 0 || f.talking) continue;
          const lane = LANES.find((l) => !L.some((e) => e.lane === l));
          if (night || !lane || riders() >= (lite ? 2 : 3) || (wait -= dt) > 0) continue;
          wait = 1.5;
          q.lane = lane;
          q.held = true;
          start(q);
        } else if (q.st === 'rest') {
          q.st = 'off';
          q.w = 0;
          q.u = q.b.g.position.x - X;
          q.v = q.b.g.position.z - Z;
        }
      }
    },
  };
}
const i0 = (q) => (q.i < 3 ? q.i * 2.5 : rnd(12, 25));
