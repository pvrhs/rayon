import * as THREE from 'three';
import { S } from '../core/seasons.js';
import { MOOD } from '../core/config.js';
import { lerp, merge, paint, rng } from '../core/utils.js';

export function buildSky(scene, T) {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      tN: { value: T.noise },
      uF: { value: new THREE.Color(MOOD.fogColor) },
      uT: { value: 0 },
      uTop: { value: new THREE.Color(MOOD.fogColor) },
      uCl: { value: 1 },
    },
    vertexShader:
      'varying vec3 d; void main() { d = normalize(position); vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }',
    fragmentShader: `varying vec3 d; uniform sampler2D tN; uniform vec3 uF, uTop; uniform float uT, uCl;
      void main() { vec3 v = normalize(d); vec2 p = v.xz / (max(v.y, 0.) + .28);
        float n=texture2D(tN,p*.12+uT*.0011).r*.52+texture2D(tN,p*.32-uT*.0008).g*.29+
          texture2D(tN,p*.49+uT*.0009).g*.14+texture2D(tN,p*.89+uT*.0007).b*.05;
        float h = smoothstep(.02, .55, v.y);
        vec3 grey = mix(uF*1.11,uTop*mix(.61,1.30,smoothstep(.19,.75,n)),h), blue = mix(mix(uF, uTop * mix(1.05, .72, v.y), h), vec3(.80, .81, .82) * mix(.86, 1.05, n), smoothstep(.62 - uCl * .3, .82 - uCl * .22, n) * h);
        gl_FragColor = vec4(mix(blue, grey, step(.99, uCl)), 1.); }`,
  });
  const s = new THREE.Mesh(new THREE.SphereGeometry(500, 32, 20), m);
  s.frustumCulled = false;
  s.renderOrder = -1;
  scene.add(s);
  S.on((q) => {
    m.uniforms.uF.value.set(q.fog);
    m.uniforms.uTop.value.set(q.top);
    m.uniforms.uCl.value = q.cloud;
  });
  return m;
}

// пар: частицы целиком считаются на видеокарте
export function steam(scene, T, { pos, dir, n = 60, life = 4.2, size = 1.5, rise = 1.1, alpha = 0.5 }) {
  const g = new THREE.InstancedBufferGeometry(),
    q = new THREE.PlaneGeometry(1, 1),
    r = rng(n * 7 + 3),
    a = new Float32Array(n * 4);
  g.setAttribute('position', q.attributes.position);
  g.setAttribute('uv', q.attributes.uv);
  g.setIndex(q.index);
  g.instanceCount = n;
  for (let i = 0; i < n; i++) a.set([i / n, r(), r(), r()], i * 4);
  g.setAttribute('aS', new THREE.InstancedBufferAttribute(a, 4));
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uT: { value: 0 },
      tS: { value: T.steam },
      uP: { value: pos },
      uD: { value: dir },
      uC: { value: new THREE.Color(MOOD.fogColor).multiplyScalar(1.35) },
      uK: { value: new THREE.Vector4(life, size, rise, alpha) },
    },
    vertexShader:
      `attribute vec4 aS; uniform float uT; uniform vec3 uP, uD; uniform vec4 uK; varying vec2 vU; varying float vA;
      void main() { float t = fract(uT / uK.x + aS.x), s = t * uK.x;
        vec3 p = uP + uD * (1. - exp(-s * 1.5)) * (.75 + aS.y * .5) + vec3(.22 * s + sin(s * 1.3 + aS.z * 6.) * .13 * s, uK.z * pow(t, 1.25) * (1.1 + aS.w), .1 * s + cos(s * 1.1 + aS.y * 6.) * .13 * s);
        float z = mix(.13, uK.y, pow(t, .7)) * (.7 + aS.z * .6), an = aS.w * 6.28 + s * (aS.y - .5) * .9;
        vec4 v = relV(vec4(p, 1.)); float nr = smoothstep(1.2, 4., -v.z); vec2 c = position.xy * min(z, -v.z * .42) * step(.01, nr); v.xy += vec2(c.x * cos(an) - c.y * sin(an), c.x * sin(an) + c.y * cos(an));
        vU = uv; vA = smoothstep(0., .06, t) * pow(1. - t, 1.5) * uK.w * (.6 + .4 * sin(uT * 7. + aS.x * 50.) * step(t, .2)) * nr; gl_Position = projectionMatrix * v; }`,
    fragmentShader:
      'uniform sampler2D tS; uniform vec3 uC; varying vec2 vU; varying float vA; void main() { gl_FragColor = vec4(uC, texture2D(tS, vU).a * vA); }',
  });
  const o = new THREE.Mesh(g, m);
  o.frustumCulled = false;
  o.renderOrder = 3;
  scene.add(o);
  return m;
}

// серые вороны: ходят по снегу, взлетают от шагов, кружат над домом
export function crows(scene, spots, ground) {
  const grey = '#6f6d69',
    blk = '#121214',
    E = (x, y, z, sx, sy, sz, c, rx = 0) =>
      paint(new THREE.SphereGeometry(1, 10, 8).scale(sx, sy, sz).rotateX(rx).translate(x, y, z), c);
  const body = [
    E(0, 0, 0, 0.075, 0.075, 0.17, grey),
    E(0, 0.07, 0.16, 0.048, 0.05, 0.06, blk),
    paint(new THREE.ConeGeometry(0.02, 0.09, 6).rotateX(Math.PI / 2).translate(0, 0.065, 0.245), '#1c1b1a'),
    E(0, -0.01, -0.22, 0.045, 0.014, 0.12, blk, 0.15),
  ];
  const tri = (p) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([...p.flat(), ...p.slice().reverse().flat()], 3));
    g.computeVertexNormals();
    return paint(g, blk);
  };
  const wing = [];
  for (const s of [-1, 1]) {
    wing.push(
      tri([[s * 0.05, 0.03, 0.1], [s * 0.3, 0.05, 0.12], [s * 0.06, 0.02, -0.14]]),
      tri([[s * 0.3, 0.05, 0.12], [s * 0.3, 0.04, -0.13], [s * 0.06, 0.02, -0.14]]),
      tri([[s * 0.3, 0.05, 0.12], [s * 0.56, 0.03, -0.05], [s * 0.3, 0.04, -0.13]]),
    );
  }
  const flyG = merge([...body.map((g) => g.clone()), ...wing]);
  const sitG = merge([
    ...body,
    E(0.06, 0.0, -0.04, 0.03, 0.06, 0.17, blk),
    E(-0.06, 0.0, -0.04, 0.03, 0.06, 0.17, blk),
    ...[-0.03, 0.03].map((x) =>
      paint(new THREE.CylinderGeometry(0.006, 0.006, 0.14, 4).translate(x, -0.12, 0.02), blk)
    ),
  ]);
  const mk = (g, n, flap) => {
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide }),
      u = { uT: { value: 0 } };
    if (flap) {
      mat.onBeforeCompile = (s) => {
        s.uniforms.uT = u.uT;
        s.vertexShader = 'uniform float uT;\n' +
          s.vertexShader.replace(
            '#include <begin_vertex>',
            `vec3 transformed = position; float ph = instanceMatrix[3].x * .7 + float(gl_InstanceID) * 2.1, gl = smoothstep(-.2, .5, sin(uT * .6 + ph)); float w = max(abs(position.x) - .05, 0.);
      transformed.y += w * (sin(uT * 9.5 + ph) * .95 * mix(.12, 1., gl) + .12) + w * w * sin(uT * 9.5 + ph - .9) * .8 * gl;`,
          );
      };
    }
    const im = new THREE.InstancedMesh(g, mat, n);
    im.frustumCulled = false;
    im.castShadow = false;
    scene.add(im);
    return { im, u };
  };
  const r = rng(31), n = spots.length, extra = 13, fly = mk(flyG, n + extra, true), sit = mk(sitG, n, false);
  const B = spots.map(([x, z], i) => ({
    x,
    z,
    hx: x,
    hz: z,
    a: r() * 6,
    state: 0,
    t: r() * 5,
    p: new THREE.Vector3(),
    v: new THREE.Vector3(),
    i,
  }));
  const loop = Array.from(
    { length: extra },
    () => ({
      R: r.range(14, 42),
      h: r.range(23, 40),
      s: r.range(0.13, 0.24) * r.sign(),
      o: r() * 6.28,
      cx: r.range(-10, 40),
      cz: r.range(-45, 0),
    }),
  );
  const m = new THREE.Matrix4(),
    q = new THREE.Quaternion(),
    e = new THREE.Euler(),
    S = new THREE.Vector3(1.15, 1.15, 1.15),
    O = new THREE.Matrix4().makeScale(0, 0, 0),
    P = new THREE.Vector3();
  // подстрелили: кувыркается вниз и лежит, потом прилетает новая
  const down = (b, dt) => {
    b.t += dt;
    if (b.held) return;
    if (!b.rest) {
      b.v.y -= 9 * dt;
      b.p.addScaledVector(b.v, dt);
      b.ro += b.sp * dt;
      const h = ground(b.p.x, b.p.z) + 0.09;
      if (b.p.y < h) {
        b.p.y = h;
        if (Math.abs(b.v.y) < 2) b.rest = true;
        b.v.y *= -0.25;
        b.v.x *= 0.5;
        b.v.z *= 0.5;
        b.sp *= 0.4;
      }
    }
  };
  const lay = (b) =>
    m.compose(P.copy(b.p), q.setFromEuler(e.set(b.rest ? 0.1 : b.ro, b.a, b.rest ? 1.5 : b.ro * 0.6, 'YXZ')), S);
  const api = {
    near: 99,
    takeoff: 0,
    all: B,
    loop,
    ray(from, dir, take, max) {
      const at = (o, x, y, z) => {
        const dx = x - from.x, dy = y - from.y, dz = z - from.z, s = dx * dir.x + dy * dir.y + dz * dir.z;
        if (s < 0.3 || s > max()) return;
        if (Math.hypot(dx - dir.x * s, dy - dir.y * s, dz - dir.z * s) < 0.2 + Math.min(0.14, s * 0.004)) {
          take(
            s,
            dir.clone().negate(),
            'bird',
            o,
          );
        }
      };
      for (const b of B) {
        if (b.state === 0) at(b, b.x, ground(b.x, b.z) + 0.2, b.z);
        else at(b, b.p.x, b.p.y, b.p.z);
      }
      for (const l of loop) if (l.p) at(l, l.p.x, l.p.y, l.p.z);
    },
    kill(b, d) {
      if (b.state === 0) b.p.set(b.x, ground(b.x, b.z) + 0.25, b.z);
      if (b.state === 2) {
        b.rest = false;
        b.v.set(d.x * 2.5, 1.6, d.z * 2.5);
        b.sp = 8;
        return;
      }
      if (!b.i && b.i !== 0) {
        b.p = b.p.clone();
        b.v = new THREE.Vector3();
      }
      b.state = 2;
      b.v.set(d.x * 2.4 + (b.v.x || 0) * 0.5, 1.2, d.z * 2.4 + (b.v.z || 0) * 0.5);
      b.t = 0;
      b.ro = 0;
      b.sp = 9 * (Math.random() < 0.5 ? 1 : -1);
      b.a = b.a || 0;
      b.rest = b.held = false;
    },
    scare(x, z, R) {
      for (const b of B) if (b.state === 0 && Math.hypot(b.x - x, b.z - z) < R) b.fright = [x, z];
    },
    update(dt, t, pl) {
      fly.u.uT.value = t;
      api.near = 99;
      api.takeoff = 0;
      const pl0 = pl;
      for (const b of B) {
        pl = pl0;
        if (b.state === 2) {
          down(b, dt);
          sit.im.setMatrixAt(b.i, lay(b));
          fly.im.setMatrixAt(b.i, O);
          if (b.t > 70 && b.rest && !b.held && Math.hypot(pl.x - b.p.x, pl.z - b.p.z) > 20) {
            b.state = 1;
            b.t = 0;
            b.p.set(b.hx, 40, b.hz);
          }
          continue;
        }
        let d = Math.hypot(pl.x - b.x, pl.z - b.z);
        b.t -= dt;
        if (b.fright && b.state === 0) {
          d = 1;
          pl = { x: b.fright[0], y: ground(b.x, b.z), z: b.fright[1] };
          b.fright = null;
        }
        if (b.state === 0) {
          api.near = Math.min(api.near, d);
          if (d < 6.5 && Math.abs(pl.y - ground(b.x, b.z)) < 4) {
            b.state = 1;
            b.t = r.range(18, 34);
            b.p.set(b.x, ground(b.x, b.z) + 0.2, b.z);
            const a = Math.atan2(b.x - pl.x, b.z - pl.z) + r.range(-0.7, 0.7);
            b.v.set(Math.sin(a) * 4.6, r.range(2.4, 3.4), Math.cos(a) * 4.6);
            api.takeoff++;
          } else {
            if (b.t < 0) {
              b.t = r.range(0.6, 4);
              b.walk = r() < 0.5 ? r.range(0.15, 0.4) : 0;
              b.a += r.range(-1.2, 1.2);
              if (Math.hypot(b.x - b.hx, b.z - b.hz) > 4) b.a = Math.atan2(b.hx - b.x, b.hz - b.z);
            }
            b.x += Math.sin(b.a) * (b.walk || 0) * dt;
            b.z += Math.cos(b.a) * (b.walk || 0) * dt;
            const peck = b.walk
              ? 0
              : Math.max(0, Math.sin(t * 5 + b.i * 2)) * (Math.sin(t * 0.7 + b.i) > 0.2 ? 0.75 : 0);
            sit.im.setMatrixAt(
              b.i,
              m.compose(
                P.set(b.x, ground(b.x, b.z) + 0.2 + (b.walk ? Math.abs(Math.sin(t * 9)) * 0.015 : 0), b.z),
                q.setFromEuler(e.set(peck - 0.12, b.a, 0, 'YXZ')),
                S,
              ),
            );
            fly.im.setMatrixAt(b.i, O);
          }
        } else {
          b.v.y += (b.p.y > 26 ? -1.6 : 0.15) * dt;
          b.v.applyAxisAngle(THREE.Object3D.DEFAULT_UP, dt * 0.16 * (b.i % 2 ? 1 : -1));
          b.p.addScaledVector(b.v, dt * 1.5);
          fly.im.setMatrixAt(
            b.i,
            m.compose(
              b.p,
              q.setFromEuler(e.set(-Math.atan2(b.v.y, 5) * 0.7, Math.atan2(b.v.x, b.v.z), 0.12, 'YXZ')),
              S,
            ),
          );
          sit.im.setMatrixAt(b.i, O);
          if (b.t < 0 && Math.hypot(pl.x - b.hx, pl.z - b.hz) > 16) {
            b.state = 0;
            b.x = b.hx;
            b.z = b.hz;
            b.t = 1;
          }
        }
      }
      pl = pl0;
      loop.forEach((l, i) => {
        if (l.state === 2) {
          down(l, dt);
          fly.im.setMatrixAt(n + i, lay(l));
          if (l.t > 60 && !l.held && Math.hypot(pl.x - l.p.x, pl.z - l.p.z) > 20) l.state = 0;
          return;
        }
        const a = l.o + t * l.s, R = l.R * (1 + 0.2 * Math.sin(a * 1.7 + i)), d = Math.sign(l.s);
        P.set(l.cx + Math.cos(a) * R, l.h + Math.sin(a * 2.3 + i) * 2.4, l.cz + Math.sin(a) * R);
        (l.p ||= new THREE.Vector3()).copy(P);
        fly.im.setMatrixAt(
          n + i,
          m.compose(P, q.setFromEuler(e.set(0, -a + (d > 0 ? 0 : Math.PI), -0.28 * d, 'YXZ')), S),
        );
      });
      fly.im.instanceMatrix.needsUpdate = sit.im.instanceMatrix.needsUpdate = true;
    },
  };
  return api;
}

// снег, пух, листья в воздухе: точки вокруг камеры, всё считает видеокарта
export function weather(scene) {
  const N = 4250, g = new THREE.BufferGeometry(), a = new Float32Array(N * 3), r = rng(909);
  for (let i = 0; i < N * 3; i++) a[i] = r();
  g.setAttribute('position', new THREE.BufferAttribute(a, 3));
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uT: { value: 0 },
      uV: { value: 1 },
      uS: { value: 1 },
      uSw: { value: 1 },
      uPx: { value: 700 },
      uL: { value: 0 },
      uA: { value: new THREE.Color() },
      uB: { value: new THREE.Color() },
      uAl: { value: 0.8 },
    },
    vertexShader:
      `uniform float uT, uV, uS, uSw, uPx; varying float vH, vR; void main() { vec3 B = vec3(34., 16., 34.), p = position * B; float h = fract(position.x * 57.3 + position.z * 13.7); p.y -= uT * uV * (.7 + h * .6); p.x += sin(uT * (.5 + h) + h * 40.) * uSw + uT * .35; p.z += cos(uT * (.4 + h * .8) + h * 23.) * uSw;
      p = mod(p - cameraPosition + B * .5, B) - B * .5; vec4 v = viewMatrix * vec4(p + cameraPosition, 1.); vH = h; vR = uT * (1. + h * 3.) + h * 6.; gl_Position = projectionMatrix * v; gl_PointSize = clamp(uS*uPx*(.59+h*.65)/max(.5,-v.z),1.25,15.)*step(.6,-v.z); }`,
    fragmentShader:
      `uniform float uL, uAl; uniform vec3 uA, uB; varying float vH, vR; void main() { vec2 q = gl_PointCoord - .5; if (uL > .5) { float c = cos(vR), s = sin(vR); q = mat2(c, -s, s, c) * q; q.x /= max(.18, abs(sin(vR * 1.7))); if (length(q * vec2(1.7, 1.)) > .46) discard; gl_FragColor = vec4(mix(uA, uB, vH) * .8, 1.); return; } float a=(1.-smoothstep(.11,.5,length(q)))*uAl*(.62+vH*.38); gl_FragColor = vec4(uA, a); }`,
  });
  const o = new THREE.Points(g, m);
  o.frustumCulled = false;
  o.renderOrder = 6;
  scene.add(o);
  const u = m.uniforms;
  S.on((q, k) => {
    const c = {
      winter: [4250, 0.74, 0.022, 0.41, 0, '#f2f4f6', 0.94],
      spring: [60, 0.12, 0.012, 0.8, 0, '#dcdcd2', 0.5],
      summer: [150, 0.16, 0.03, 0.9, 0, '#e6e6de', 0.8],
      autumn: [70, 0.9, 0.1, 1.1, 1, '#d8982c', 1],
    }[k];
    g.setDrawRange(0, c[0]);
    u.uV.value = c[1];
    u.uS.value = c[2];
    u.uSw.value = c[3];
    u.uL.value = c[4];
    u.uA.value.set(c[5]);
    u.uB.value.set('#a8431c');
    u.uAl.value = c[6];
  });
  // осенний дождь: то идёт, то перестаёт
  const M = 900, G = new THREE.BufferGeometry(), A = new Float32Array(M * 6), E = new Float32Array(M * 2);
  for (let i = 0; i < M; i++) {
    const q = [r(), r(), r()];
    A.set(q, i * 6);
    A.set(q, i * 6 + 3);
    E[i * 2 + 1] = 1;
  }
  G.setAttribute('position', new THREE.BufferAttribute(A, 3));
  G.setAttribute('aE', new THREE.BufferAttribute(E, 1));
  const mR = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uT: u.uT, uW: { value: 0 } },
    vertexShader:
      'uniform float uT; attribute float aE; varying float vA; void main() { vec3 B = vec3(26., 14., 26.), p = position * B; float h = fract(position.x * 57.3 + position.z * 13.7); p.y -= uT * (8.5 + h * 2.); p = mod(p - cameraPosition + B * .5, B) - B * .5; vec4 v = viewMatrix * vec4(p + cameraPosition + vec3(.02, .34, 0.) * aE, 1.); vA = smoothstep(.8, 2.5, -v.z) * smoothstep(13., 6., -v.z); gl_Position = projectionMatrix * v; }',
    fragmentShader:
      'uniform float uW; varying float vA; void main() { gl_FragColor = vec4(.80, .84, .88, vA * uW * .34); }',
  });
  const R = new THREE.LineSegments(G, mR);
  R.frustumCulled = false;
  R.renderOrder = 6;
  R.visible = false;
  scene.add(R);
  let on = 0, next = 0;
  return {
    o,
    u,
    wet: 0,
    tick(t, dt, ins) {
      if (S.k !== 'autumn') {
        on = 0;
        next = t + 14;
      } else if (t > next) {
        on = 1 - on;
        next = t + (on ? 40 + Math.random() * 35 : 45 + Math.random() * 50);
      }
      this.wet += (on - this.wet) * Math.min(1, dt * 0.5);
      mR.uniforms.uW.value = this.wet;
      R.visible = this.wet > 0.02 && !ins;
    },
    get on() {
      return on;
    },
    set on(v) {
      on = v;
      next = 1e9;
    },
  };
}
