import * as THREE from 'three';
import { box, canvas, clamp, merge, paint, rng, tex } from '../core/utils.js';
import { wheelGeo } from '../vehicles/car-models.js';

// Огонь, дым, взрывы. Все клубы рисуются одной пачкой; лужи горят, машины дымят, загораются и взрываются.
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  R0 = (a) => (Math.random() - 0.5) * 2 * a,
  FIRE = 0,
  SMOKE = 1,
  STEAM = 2,
  SPARK = 3,
  DUST = 4;
export function makeBoom({ scene, T, world, fx, autos, life, audio, loose, hands, api, lite }) {
  const N = lite ? 300 : 760, P = [], r = rng(909), q = new THREE.InstancedBufferGeometry();
  q.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  q.setIndex([0, 1, 2, 0, 2, 3]);
  const aP = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4),
    aK = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4);
  aP.setUsage(THREE.DynamicDrawUsage);
  aK.setUsage(THREE.DynamicDrawUsage);
  q.setAttribute('iP', aP);
  q.setAttribute('iK', aK);
  q.instanceCount = 0;
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { tN: { value: T.noise }, uFog: { value: new THREE.Color() }, uD: { value: 0.004 }, uL: { value: 1 } },
    vertexShader: `attribute vec4 iP, iK; varying vec2 vU; varying vec4 vK; varying float vD, vH;
      void main() { vU = position.xy; vK = iK; vec4 mv = relV(vec4(iP.xyz, 1.)); float a = iK.y, c = cos(a), s = sin(a); vec2 p = position.xy; if (iK.w < .5) { p.y *= 1.35; p.x *= .8; } mv.xy += mat2(c, s, -s, c) * p * iP.w; vD = -mv.z; vH = position.y; gl_Position = projectionMatrix * mv; }`,
    fragmentShader:
      `uniform sampler2D tN; uniform vec3 uFog; uniform float uD, uL; varying vec2 vU; varying vec4 vK; varying float vD, vH;
      void main() { float k = vK.x, sd = vK.z, kind = vK.w, l = length(vU), n = texture2D(tN, vU * .17 + vec2(sd * 7.3, sd * 3.1 - k * .22)).g, n2 = texture2D(tN, vU * .42 + vec2(sd * 2.1, sd * 9.7 - k * .5)).r; vec3 c; float a, o; float near = smoothstep(.25, 1.3, vD);
        if (kind < .5) { float w = l * mix(1., 1.25, smoothstep(-.4, 1., vH)) + (n - .5) * 1.15 + (n2 - .5) * .8 + k * .45; float h = smoothstep(.95, .12, w) * smoothstep(1., .82, l); float e = h * (1. - k * k); c = mix(vec3(.42, .035, .003), vec3(1.25, .40, .045), smoothstep(.08, .55, e)); c = mix(c, vec3(1.55, .98, .36), smoothstep(.55, .95, e) * (1. - k)); a = smoothstep(0., .4, e) * smoothstep(0., .07, k) * near; o = a * .62; c *= a; }
        else if (kind < 2.5 || kind > 3.5) { float w = l + (n - .5) * .85 + (n2 - .5) * .45; a = smoothstep(.92, .18, w) * smoothstep(1., .8, l) * smoothstep(0., .1, k) * pow(1. - k, 1.3) * near; vec3 b = kind < 1.5 ? vec3(.028, .026, .025) : kind < 2.5 ? vec3(.62, .64, .66) : vec3(.30, .26, .21); b *= mix(.6, 1.7, smoothstep(-.7, .9, vH + (n - .5) * 1.4)) * uL; if (kind < 1.5) b += vec3(.9, .26, .04) * smoothstep(.16, 0., k) * smoothstep(.3, .7, n2); a *= kind < 1.5 ? .82 : kind < 2.5 ? .42 : .6; float f = 1. - exp(-uD * uD * vD * vD); c = mix(b, uFog, f) * a; o = a; }
        else { a = smoothstep(1., .1, l) * (1. - k) * near; c = vec3(2.2, 1., .3) * a; o = 0.; }
        if (a < .004) discard; gl_FragColor = vec4(c, o); }`,
  });
  const mesh = new THREE.Mesh(q, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 8;
  mesh.userData.live = true;
  scene.add(mesh);
  const puff = (kind, x, y, z, vx, vy, vz, s0, s1, d, grav = 0) => {
    if (P.length >= N) {
      if (kind === SMOKE || kind === STEAM) return;
      P.shift();
    }
    P.push({
      kind,
      x,
      y,
      z,
      vx,
      vy,
      vz,
      s0,
      s1,
      d,
      t: 0,
      g: grav,
      a: kind === FIRE ? R0(0.35) : R0(3.1),
      w: kind === FIRE ? R0(0.8) : R0(0.5),
      sd: Math.random(),
      y0: kind === SPARK ? world.height(x, z, y + 0.3) : -99,
    });
  };
  // свет от огня на земле и вспышка
  const glowT = (() => {
      const [c, g] = canvas(128), e = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      e.addColorStop(0, 'rgba(255,150,60,1)');
      e.addColorStop(0.3, 'rgba(255,110,34,.45)');
      e.addColorStop(1, 'rgba(255,90,20,0)');
      g.fillStyle = e;
      g.fillRect(0, 0, 128, 128);
      return tex(c, { repeat: false });
    })(),
    flat = new THREE.PlaneGeometry(1, 1, 6, 6).rotateX(-Math.PI / 2),
    glows = [],
    flashes = [];
  const glowMat = () =>
    new THREE.MeshBasicMaterial({
      map: glowT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -6,
      fog: false,
    });
  const scorchT = [0, 1, 2].map((n) => {
      const [c, g] = canvas(256),
        k = rng(300 + n * 7),
        e = (R, m, a, col, d) => {
          for (let i = 0; i < m; i++) {
            const t = k() * 6.283,
              l = Math.sqrt(k()) * d,
              x = 128 + Math.cos(t) * l,
              y = 128 + Math.sin(t) * l,
              w = R * k.range(0.5, 1.4),
              f = g.createRadialGradient(x, y, 0, x, y, w);
            f.addColorStop(0, `rgba(${col},${a})`);
            f.addColorStop(1, `rgba(${col},0)`);
            g.fillStyle = f;
            g.fillRect(x - w, y - w, w * 2, w * 2);
          }
        };
      e(34, 60, 0.12, '34,27,22', 78);
      e(24, 90, 0.24, '12,10,8', 56);
      e(14, 90, 0.5, '6,5,4', 38);
      for (let i = 0; i < 22; i++) {
        const t = k() * 6.283, L = k.range(50, 118);
        for (let l = 20; l < L; l += 5) {
          const w = 11 * (1 - l / (L + 6)) + 3,
            x = 128 + Math.cos(t) * l,
            y = 128 + Math.sin(t) * l,
            f = g.createRadialGradient(x, y, 0, x, y, w);
          f.addColorStop(0, 'rgba(9,7,6,.3)');
          f.addColorStop(1, 'rgba(9,7,6,0)');
          g.fillStyle = f;
          g.fillRect(x - w, y - w, w * 2, w * 2);
        }
      }
      for (let i = 0; i < 90; i++) {
        const t = k() * 6.283, l = Math.sqrt(k()) * 60;
        g.fillStyle = `rgba(${k.pick(['120,114,106', '70,64,58', '30,26,22'])},${k.range(0.15, 0.5)})`;
        g.fillRect(128 + Math.cos(t) * l, 128 + Math.sin(t) * l, k.range(0.7, 2.4), k.range(0.7, 2.4));
      }
      return tex(c, { repeat: false });
    }),
    scorchM = scorchT.map((map) =>
      new THREE.MeshBasicMaterial({
        map,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
      })
    ),
    scorches = [];
  function scorch(x, z, s, y = null) {
    const h = y ?? world.height(x, z, 1);
    for (const m of scorches) {
      if (Math.hypot(m.position.x - x, m.position.z - z) < s * 0.25 && m.scale.x > s * 0.8) return;
    }
    const m = new THREE.Mesh(flat, scorchM[Math.floor(r() * 3)]);
    m.position.set(x, h + 0.012, z);
    m.rotation.y = r() * 6.28;
    m.scale.set(s, 1, s);
    m.renderOrder = 3;
    m.userData.live = true;
    scene.add(m);
    scorches.push(m);
    if (scorches.length > 46) scorches.shift().removeFromParent();
    return m;
  }

  // ── горящие лужи ──
  const fires = [];
  let tick = 0, burnT = 0, stamp = 0;
  function fire(x, y, z, rad, life0, { wall = null, on = null, mine = true } = {}) {
    if (fires.length > 30) {
      const i = fires.findIndex((f) => !f.car);
      if (i >= 0) end(fires[i]);
    }
    const m = new THREE.Mesh(flat, glowMat());
    m.position.set(x, y + 0.03, z);
    m.renderOrder = 5;
    m.userData.live = true;
    scene.add(m);
    const f = { x, y, z, rad, d: life0, t: 0, m, e: 0, wall, on, mine, s: r() * 9 };
    fires.push(f);
    return f;
  }
  const end = (f) => {
    const i = fires.indexOf(f);
    if (i >= 0) fires.splice(i, 1);
    f.m.removeFromParent();
    f.m.material.dispose();
    if (f.car?.fire === f) f.car.fire = null;
    if (f.on?.fire === f) f.on.fire = null;
  };
  function molotov(at, n, mine = true, car = null) { // разбилась: огонь растекается, на склоне ползёт вниз
    audio.hit('whoosh', at);
    const flr = world.height(at.x, at.z, at.y + 0.3), wallish = Math.abs(n.y) < 0.5;
    for (let i = 0; i < 26; i++) {
      const a = r() * 6.28, v = r.range(0.6, 3.4);
      puff(
        FIRE,
        at.x,
        at.y + 0.1,
        at.z,
        Math.cos(a) * v + n.x * 1.5,
        r.range(0.6, 3.2),
        Math.sin(a) * v + n.z * 1.5,
        r.range(0.25, 0.5),
        r.range(0.6, 1.2),
        r.range(0.4, 0.8),
      );
    }
    for (let i = 0; i < 16; i++) {
      puff(SPARK, at.x, at.y + 0.1, at.z, R0(4), r.range(1, 5), R0(4), 0.03, 0.015, r.range(0.5, 1.1), 9);
    }
    flash(at, 4.5, 0.25);
    if (at.y - flr < 2.6 || wallish) {
      const gr = world.grad(at.x, at.z),
        g0 = Math.hypot(...gr),
        main = fire(at.x + n.x * 0.35, flr, at.z + n.z * 0.35, 1.25, 15, { mine });
      scorch(main.x, main.z, 4, flr);
      for (let i = 0; i < 6; i++) {
        const a = r() * 6.28,
          d = r.range(0.7, 1.9),
          x = main.x + Math.cos(a) * d - (g0 > 0.05 ? (gr[0] / g0) * i * 0.45 : 0),
          z = main.z + Math.sin(a) * d - (g0 > 0.05 ? (gr[1] / g0) * i * 0.45 : 0),
          k = { x, y: flr + 0.4, z };
        world.resolve(k, 0.15);
        fire(k.x, world.height(k.x, k.z, flr + 0.3), k.z, r.range(0.35, 0.7), r.range(7, 13), { mine });
      }
      if (wallish) hands?.scorch(at.clone(), n, 2.2);
    }
    life.crowd(at.x, at.z, at.y, 'boom', 13);
    if (car) {
      ignite(car, mine);
      hurt(car, 16, mine);
    }
    for (const o of autos.cars) if (o !== car && gap(o, at) < 1.5) hurt(o, 10, mine);
  }
  const gap = (o, p) => {
    const [u, w] = autos.L(o, p.x, p.z);
    return Math.abs(p.y - o.pos.y) > 3
      ? 99
      : Math.hypot(Math.max(0, u - o.S.f, o.S.r - u), Math.max(0, Math.abs(w) - o.S.W));
  };
  function flash(at, s, d) {
    const m = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowT,
        transparent: true,
        depthWrite: false,
        fog: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    m.position.copy(at);
    m.position.y += 0.6;
    m.scale.setScalar(s);
    m.renderOrder = 9;
    scene.add(m);
    flashes.push({ m, t: 0, d, s });
  }

  // ── здоровье машин ──
  const say = (o, k, t) => {
    if (life.ride === o && o.said !== k) {
      o.said = k;
      api.say(t);
    }
  };
  function hurt(o, d, mine = true) {
    if (o.wreck || d <= 0) return;
    o.used = true;
    o.hp -= d * (o.type === 'tractor' ? 0.55 : 1);
    o.mineK = mine;
    if (o.hp < 52) say(o, 1, 'движок дымит');
    if (o.hp < 24 && !o.burning) ignite(o, mine);
  }
  function ignite(o, mine = true) {
    if (o.wreck || o.burning) return;
    o.burning = true;
    o.mineK = mine;
    o.used = true;
    o.hp = Math.min(o.hp, 46);
    say(o, 2, 'горим! прыгай из машины');
    autos.promote(o);
  }
  const wg = {},
    charM = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 1,
      side: THREE.DoubleSide,
      color: '#8a8079',
    }),
    panel = (w, h, d, c) => {
      const g = box(w, h, d, 0, 0, 0, c, 0.02), A = g.attributes.position;
      for (let i = 0; i < A.count; i++) {
        const x = A.getX(i), z = A.getZ(i);
        A.setY(i, A.getY(i) + Math.sin(x * 3.1) * 0.05 + Math.cos(z * 4) * 0.035);
      }
      g.computeVertexNormals();
      return g;
    };
  function junk(o, geo, h, at, m, opt = {}) {
    const k = new THREE.Mesh(geo, charM);
    k.castShadow = false;
    k.position.copy(at);
    k.rotation.set(R0(1), R0(3), R0(1));
    k.frustumCulled = true;
    const b = loose.add(k, { h, m, ttl: 90, mu: 0.55, snd: 'thump', ...opt });
    b.from = o;
    const s = Math.hypot(at.x - o.pos.x, at.z - o.pos.z) || 1, f = r.range(2.5, 6.5);
    b.v.set(((at.x - o.pos.x) / s) * f + R0(2), r.range(4.5, 10), ((at.z - o.pos.z) / s) * f + R0(2));
    b.w.set(R0(9), R0(9), R0(9));
    b.sleep = false;
    b.still = 0;
    return b;
  }
  function bodyOff(o, i, blast = true) { // колесо отлетает и катится
    const g = autos.G(o.type).wheelsAt[i];
    if (!g || o.lost.has(i)) return;
    o.lost.add(i);
    const [x, y, z, , big = 1] = g,
      R = o.S.R * big,
      k = `${o.type}${big}`,
      geo = (wg[k] ||= wheelGeo(R, o.S.face)),
      at = autos.W(o, x, y + 0.1, z * 1.25),
      b = junk(o, geo, [R, R, 0.09], at, 0.35, { round: true, mu: 0.8, e: 0.45, ttl: 140 });
    b.wheel = true;
    b.o.rotation.set(0, o.a - Math.PI / 2 + R0(0.7), 0);
    b.q.copy(b.o.quaternion);
    if (!blast) b.v.multiplyScalar(0.4);
    b.w.set(0, 0, 0);
    if (o.live) o.live.wheels[i].visible = false;
  }
  function explode(o, mine = true, quiet = false) {
    if (o.wreck) return;
    const driver = life.ride === o;
    o.wreck = true;
    o.burning = false;
    o.hp = 0;
    autos.promote(o);
    const c = autos.W(o, 0.3, 0.7, 0), y = o.pos.y;
    if (mine && !quiet) api.event([8, o.id]);
    audio.hit('bigboom', c);
    audio.hit('glass', c);
    flash(c, 15, 0.42);
    api.flash(Math.hypot(api.p.x - c.x, api.p.z - c.z));
    for (let i = 0; i < (lite ? 20 : 44); i++) {
      const a = r() * 6.28, v = r.range(1, 8), s = r.range(0.7, 1.5);
      puff(
        FIRE,
        c.x + Math.cos(a) * 0.8,
        c.y + r.range(0, 0.8),
        c.z + Math.sin(a) * 0.8,
        Math.cos(a) * v,
        r.range(1.5, 9),
        Math.sin(a) * v,
        s,
        s * r.range(1.8, 3),
        r.range(0.45, 1.15),
      );
    }
    for (let i = 0; i < (lite ? 12 : 30); i++) {
      const a = r() * 6.28, v = r.range(0.4, 3.4);
      puff(
        SMOKE,
        c.x + Math.cos(a),
        c.y + r.range(0.3, 2),
        c.z + Math.sin(a),
        Math.cos(a) * v,
        r.range(1.6, 6),
        Math.sin(a) * v,
        r.range(0.9, 1.7),
        r.range(3, 6),
        r.range(2.4, 5.5),
      );
    }
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * 6.28, v = r.range(7, 11);
      puff(DUST, c.x, y + 0.3, c.z, Math.cos(a) * v, 0.5, Math.sin(a) * v, 0.5, 2.6, r.range(0.7, 1.4));
    }
    for (let i = 0; i < (lite ? 30 : 80); i++) {
      const a = r() * 6.28, v = r.range(3, 15);
      puff(
        SPARK,
        c.x,
        c.y,
        c.z,
        Math.cos(a) * v,
        r.range(2, 13),
        Math.sin(a) * v,
        r.range(0.03, 0.07),
        0.02,
        r.range(0.7, 2),
        9,
      );
    }
    fx.burst(c, 60, { color: '#aebcbc', spread: [1, 0.4, 1], vel: [0, 3, 0], kick: 7, size: 0.04 });
    fx.burst(c, 60, { color: '#1c1a18', spread: [0.8, 0.3, 0.8], vel: [0, 4, 0], kick: 6, size: 0.09 });
    for (const [u, w] of [[o.S.f - 0.5, 0], [0, -o.S.W], [0, o.S.W], [o.S.r + 0.5, 0], [0.9, o.S.W], [-0.9, -o.S.W]]) {
      const n = Math.abs(w) > 0.1 ? [0, -Math.sign(w)] : [0, 0];
      autos.dent(o, u, 0.75, w, n[0] - R0(0.4), n[1] * -0.7, 0.9, 0.16);
    }
    autos.wreck(o);
    const col = '#' + new THREE.Color(o.color).lerp(new THREE.Color('#0c0a09'), 0.72).getHexString();
    junk(o, panel(1.05, 0.03, 1.2, col), [0.52, 0.05, 0.6], autos.W(o, o.S.f - 0.7, 1.1, 0), 0.45);
    for (const s of [-1, 1]) {
      if (r() < 0.8) {
        junk(o, panel(0.95, 0.75, 0.05, col), [0.47, 0.37, 0.05], autos.W(o, 0.1, 0.8, s * (o.S.W + 0.25)), 0.5);
      }
    }
    junk(o, box(0.1, 0.12, 1.5, 0, 0, 0, '#3a3836'), [0.06, 0.06, 0.75], autos.W(o, o.S.f + 0.25, 0.5, 0), 0.25);
    bodyOff(o, Math.floor(r() * 4));
    if (r() < 0.5) bodyOff(o, Math.floor(r() * 4));
    o.vy = 5.4;
    o.pos.y += 0.32;
    o.hop = { t: 0, d: 1.05, x: R0(0.5), z: r.range(0.25, 0.6) * r.sign() };
    o.w += R0(1.4);
    scorch(o.pos.x, o.pos.z, 8.5, world.height(o.pos.x, o.pos.z, y + 0.2));
    if (o.fire) end(o.fire);
    o.fire = fire(o.pos.x, y, o.pos.z, 1.5, 34, { mine });
    o.fire.car = o;
    o.after = 34;
    blast(c, 8.5, 1, mine, o);
    if (driver) {
      life.leave();
      api.floor(R0(5), R0(5), 'взорвался вместе с машиной');
    }
  }
  // ударная волна: люди, игрок, машины, предметы, стёкла
  function blast(c, R, k, mine, not = null) {
    for (const f of life.folk) {
      const p = f.g.position, dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz) || 1;
      if (d < R * 0.85 && Math.abs(p.y - c.y) < 3) {
        const F = (11 * k * (1 - d / R)) / d;
        life.knock(f, dx * F, dz * F, 'boom');
      }
    }
    life.crowd(c.x, c.z, c.y, 'boom', 32);
    api.zoo?.()?.blast(c, R * 0.9, k);
    api.birds?.()?.scare(c.x, c.z, 90);
    const dx = api.p.x - c.x, dz = api.p.z - c.z, d = Math.hypot(dx, dz) || 0.3;
    api.shake(clamp(2.2 - d * 0.045, 0, 2));
    if (d < R * 0.8 && Math.abs(api.p.y - c.y) < 4 && not !== life.ride) {
      api.floor((dx / d) * 10 * (1 - d / R), (dz / d) * 10 * (1 - d / R), 'накрыло взрывом');
    }
    loose.blast(V(c.x, c.y - 0.4, c.z), R * 1.1, 7 * k);
    for (const e of autos.cars) {
      if (e === not) continue;
      const g = gap(e, c);
      if (g > R) continue;
      const f = 1 - g / R, ex = e.pos.x - c.x, ez = e.pos.z - c.z, l = Math.hypot(ex, ez) || 1;
      autos.promote(e);
      e.used = true;
      e.vx += (ex / l) * 5.5 * f * k;
      e.vz += (ez / l) * 5.5 * f * k;
      e.w += R0(1.6) * f;
      const ids = ['fl', 'fr', 'bl', 'br', 'ws', 'rs'].filter((i) => !e.broken.has(i) && r() < f * 1.4);
      ids.forEach((i) => autos.smash(e, i, [(ex / l) * 2, 1, (ez / l) * 2]));
      const [u, w] = autos.L(e, c.x, c.z),
        nu = clamp(u, e.S.r, e.S.f),
        nw = clamp(w, -e.S.W, e.S.W),
        ll = Math.hypot(u - nu, w - nw) || 1;
      autos.dent(e, nu, 0.7, nw, -(u - nu) / ll, -(w - nw) / ll, 0.8, 0.2 * f);
      setTimeout(() => hurt(e, 78 * f * f * k + 6, mine), 300 + r() * 500);
    }
  }
  // ── каждый кадр ──
  const eng = V(), dummy = V();
  function carFx(o, dt) {
    if (o.wreck) {
      o.after -= dt;
      if (o.fire) {
        o.fire.x = o.pos.x;
        o.fire.z = o.pos.z;
      }
      if (o.live && o.after > -45 && r() < dt * (o.after > 0 ? 9 : 2.5)) {
        autos.W(o, r.range(-1.1, 1.3), 0.9, R0(0.5), eng);
        puff(
          SMOKE,
          eng.x,
          eng.y,
          eng.z,
          R0(0.3),
          r.range(1.1, 2.2),
          R0(0.3),
          0.5,
          r.range(1.8, 3.4),
          r.range(2.5, 4.5),
        );
      }
      if (o.after < -200 && Math.hypot(api.p.x - o.pos.x, api.p.z - o.pos.z) > 95 && !o.by) autos.renew(o);
      return;
    }
    if (o.hp > 60 || !o.live) {
      if (o.burning) o.hp -= dt * 2.6;
      if (o.burning && o.hp <= 0) explode(o, o.mineK);
      return;
    }
    const f = o.S.f, back = o.type === 'tractor' ? 0 : 0;
    autos.W(o, f - 0.55 + back, 0.98, R0(0.35), eng);
    if (o.burning) {
      o.hp -= dt * 2.6;
      const k = clamp(1 - o.hp / 46, 0.15, 1);
      for (let i = 0; i < 2; i++) {
        if (r() < dt * (lite ? 12 : 24) * (0.5 + k)) {
          autos.W(o, r.range(f - 1.1 - k * 1.7, f - 0.2), r.range(0.75, 1.05), R0(o.S.W * 0.8), eng);
          puff(
            FIRE,
            eng.x,
            eng.y,
            eng.z,
            R0(0.25) + o.vx * 0.5,
            r.range(0.9, 2.1),
            R0(0.25) + o.vz * 0.5,
            r.range(0.22, 0.42) * (1 + k),
            r.range(0.3, 0.6) * (1 + k),
            r.range(0.4, 0.8),
          );
        }
      }
      if (r() < dt * 11) {
        puff(
          SMOKE,
          eng.x,
          eng.y + 0.5,
          eng.z,
          R0(0.3),
          r.range(1.4, 2.6),
          R0(0.3),
          0.45,
          r.range(1.9, 3.2),
          r.range(2, 3.6),
        );
      }
      autos.char(o, k * 0.8);
      if (o.hp <= 0) explode(o, o.mineK);
    } else if (r() < dt * (o.hp < 38 ? 9 : 4)) {
      puff(
        o.hp < 38 ? SMOKE : STEAM,
        eng.x,
        eng.y,
        eng.z,
        R0(0.2) + o.vx * 0.3,
        r.range(0.8, 1.5),
        R0(0.2) + o.vz * 0.3,
        0.2,
        r.range(0.8, 1.6),
        r.range(1.2, 2.2),
      );
    }
  }
  const boom = {
    molotov,
    explode,
    blast,
    hurt,
    ignite,
    fires,
    puff,
    scorch,
    gap,
    get count() {
      return P.length;
    },
    update(dt, cam, fog, day) {
      mat.uniforms.uFog.value.copy(fog.color);
      mat.uniforms.uD.value = fog.density;
      mat.uniforms.uL.value = day;
      tick += dt;
      const hot = tick > 0.25;
      if (hot) {
        tick = 0;
        stamp++;
      }
      let best = 99;
      burnT = Math.max(0, burnT - dt * 0.5);
      for (const o of autos.cars) if (o.hp < 61 || o.wreck || o.burning) carFx(o, dt);
      for (let i = fires.length - 1; i >= 0; i--) {
        const f = fires[i];
        f.t += dt;
        if (f.on) {
          f.x = f.on.p.x;
          f.y = f.on.p.y + f.on.h[1] * 0.6;
          f.z = f.on.p.z;
        }
        const k = f.t / f.d;
        if (k >= 1) {
          end(f);
          continue;
        }
        const pw = Math.min(1, f.t * 3) * Math.min(1, (1 - k) * 2.6), dc = Math.hypot(f.x - cam.x, f.z - cam.z);
        best = Math.min(best, dc / (0.4 + pw));
        f.m.visible = dc < 90;
        f.m.position.set(f.x, (f.on ? world.height(f.x, f.z, f.y) : f.y) + 0.03, f.z);
        f.m.scale.setScalar(f.rad * 6.5);
        f.m.material.opacity = 0.13 * pw * (0.8 + Math.sin(f.t * 23 + f.s) * 0.1 + Math.sin(f.t * 37 + f.s * 3) * 0.1);
        if (dc > 120) continue;
        f.e += dt * pw * f.rad * (lite ? 11 : 22) * (dc > 45 ? 0.5 : 1);
        while (f.e > 1) {
          f.e--;
          const a = r() * 6.28,
            d = Math.sqrt(r()) * f.rad,
            up = f.car ? r.range(0.3, 1) : 0.08,
            s = r.range(0.2, 0.42) * (0.6 + f.rad * 0.5);
          puff(
            FIRE,
            f.x + Math.cos(a) * d,
            f.y + up,
            f.z + Math.sin(a) * d,
            R0(0.2),
            r.range(0.8, 1.9) * (0.7 + f.rad * 0.35),
            R0(0.2),
            s,
            s * r.range(0.7, 1.3),
            r.range(0.4, 0.95),
          );
          if (r() < 0.16) {
            puff(
              SMOKE,
              f.x + Math.cos(a) * d,
              f.y + 0.9 + f.rad,
              f.z + Math.sin(a) * d,
              R0(0.25),
              r.range(1.1, 2),
              R0(0.25),
              0.3 * (0.6 + f.rad),
              1.2 * (0.8 + f.rad),
              r.range(1.4, 2.8),
            );
          }
          if (r() < 0.07) {
            puff(SPARK, f.x, f.y + 0.4, f.z, R0(0.8), r.range(1.5, 3.5), R0(0.8), 0.02, 0.01, r.range(0.6, 1.3), 1);
          }
        }
        if (!hot || pw < 0.3) continue;
        for (const o of autos.cars) {
          if (o !== f.car && !o.wreck && Math.abs(o.pos.x - f.x) < 5 && Math.abs(o.pos.z - f.z) < 5) {
            const g = gap(o, f);
            if (g < f.rad * 0.7 && o.hotAt !== stamp) {
              o.hotAt = stamp;
              hurt(o, 1.1, f.mine);
              if (o.hp < 78 && r() < 0.12) ignite(o, f.mine);
            }
          }
        }
        for (const b of loose.all) {
          if (
            b.burn && !b.fire && !f.on && Math.hypot(b.p.x - f.x, b.p.z - f.z) < f.rad + 0.7 &&
            Math.abs(b.p.y - f.y) < 1.4
          ) {
            b.burn -= 0.25;
            if (b.burn <= 0) {
              b.fire = fire(b.p.x, b.p.y, b.p.z, 0.6, 26, { on: b, mine: f.mine });
              b.fire.on = b;
            }
          }
        }
        for (const m of life.folk) {
          const p = m.g.position, d = Math.hypot(p.x - f.x, p.z - f.z);
          if (Math.abs(p.y - f.y) > 1.6) continue;
          if (d < f.rad + 0.25 && !m.down) {
            const l = d || 1;
            if (life.knock(m, ((p.x - f.x) / l) * 3.4, ((p.z - f.z) / l) * 3.4, 'boom')) {
              for (let j = 0; j < 6; j++) {
                puff(SMOKE, p.x, p.y + r.range(0.3, 1.2), p.z, R0(0.4), 1.2, R0(0.4), 0.2, 0.9, r.range(0.9, 1.7));
              }
            }
          } else if (d < f.rad + 3 && !m.down) life.mood(m, 'fear', 4);
        }
        for (const o of api.zoo?.()?.all || []) {
          const dx = o.pos.x - f.x, dz = o.pos.z - f.z, d = Math.hypot(dx, dz) || 0.1;
          if (o.st === 'dead' || Math.abs(o.pos.y - f.y) > 1.6) continue;
          if (d < f.rad + 0.15 && o.st !== 'fall') api.zoo().hurt(o, 9, (dx / d) * 3, 1.5, (dz / d) * 3, f.mine);
          else if (d < f.rad + 3) api.zoo().flee(o, f.x, f.z, 2);
        }
        const pd = Math.hypot(api.p.x - f.x, api.p.z - f.z);
        if (pd < f.rad + 0.2 && Math.abs(api.p.y - f.y) < 1.2 && !life.ride) {
          burnT += 0.45;
          api.red(0.45);
          if (burnT > 1.5) {
            burnT = 0;
            const l = pd || 1;
            api.floor(((api.p.x - f.x) / l) * 5, ((api.p.z - f.z) / l) * 5, 'обжёгся: не стой в огне');
          }
        }
      }
      audio.fireAt?.(best);
      let n = 0;
      const A = aP.array, K = aK.array;
      for (let i = P.length - 1; i >= 0; i--) {
        const o = P[i];
        o.t += dt;
        if (o.t >= o.d) {
          P.splice(i, 1);
          continue;
        }
        o.vy -= o.g * dt;
        const drag = o.kind === SPARK ? 0.4 : o.kind === FIRE ? 1.6 : o.kind === DUST ? 3.4 : 0.75;
        const e = 1 - Math.min(1, drag * dt);
        o.vx *= e;
        o.vz *= e;
        if (!o.g) o.vy *= 1 - Math.min(1, drag * 0.55 * dt);
        if (o.kind === SMOKE || o.kind === STEAM) o.vx += 0.35 * dt;
        o.x += o.vx * dt;
        o.y += o.vy * dt;
        o.z += o.vz * dt;
        if (o.kind === SPARK && o.y < o.y0) {
          o.y = o.y0;
          o.vy = Math.abs(o.vy) * 0.35;
          o.vx *= 0.6;
          o.vz *= 0.6;
        }
        o.a += o.w * dt;
      }
      if (P.length > 1) {
        P.sort((a, b) => (b.x - cam.x) ** 2 + (b.z - cam.z) ** 2 - (a.x - cam.x) ** 2 - (a.z - cam.z) ** 2);
      }
      for (const o of P) {
        const k = o.t / o.d, j = n * 4;
        A[j] = o.x;
        A[j + 1] = o.y;
        A[j + 2] = o.z;
        A[j + 3] = o.s0 + (o.s1 - o.s0) * (1 - (1 - k) ** 2);
        K[j] = k;
        K[j + 1] = o.a;
        K[j + 2] = o.sd;
        K[j + 3] = o.kind;
        n++;
      }
      q.instanceCount = n;
      mesh.visible = n > 0;
      if (n) {
        aP.clearUpdateRanges();
        aK.clearUpdateRanges();
        aP.addUpdateRange(0, n * 4);
        aK.addUpdateRange(0, n * 4);
        aP.needsUpdate = aK.needsUpdate = true;
      }
      for (let i = flashes.length - 1; i >= 0; i--) {
        const f = flashes[i];
        f.t += dt;
        const k = f.t / f.d;
        if (k >= 1) {
          f.m.removeFromParent();
          f.m.material.dispose();
          flashes.splice(i, 1);
          continue;
        }
        f.m.material.opacity = (1 - k) ** 2;
        f.m.scale.setScalar(f.s * (0.7 + k * 0.5));
      }
    },
  };
  return boom;
}
