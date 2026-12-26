import * as THREE from 'three';
import { clamp } from '../core/utils.js';
import { rigid, twin } from '../world/terrain.js';

// Убитые остаются лежать. Тело отделяется от «места» человека: наряд присылает новых, а старые лежат, темнеют, и над ними мухи.
const FRESH = [[0, 1, 1, 1], [22, 0.94, 0.96, 0.92], [60, 0.72, 0.84, 0.6], [140, 0.42, 0.46, 0.28], [
    280,
    0.17,
    0.15,
    0.11,
  ]],
  CLOTH = [[0, 1, 1, 1], [60, 0.88, 0.86, 0.8], [160, 0.58, 0.54, 0.45], [300, 0.36, 0.33, 0.27]];
const mix = (L, t, out) => {
  let i = 1;
  while (i < L.length - 1 && t > L[i][0]) i++;
  const a = L[i - 1], b = L[i], k = clamp((t - a[0]) / (b[0] - a[0]), 0, 1);
  return out.setRGB(a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, a[3] + (b[3] - a[3]) * k, THREE.SRGBColorSpace);
};
const STINK = [
  'Фу, чем это воняет?',
  'Господи, он же мёртвый!',
  'Да уберите его кто-нибудь.',
  'Ой, меня сейчас вырвет.',
  'Сколько он тут уже лежит?',
  'Не смотрю, не смотрю.',
];

export function makeCorpses({ scene, world, life, medics, talk, audio, player, lite }) {
  const list = [], MAX = lite ? 6 : 14, tint = new THREE.Color(), pick = (L) => L[Math.floor(Math.random() * L.length)];
  const stainT = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * 6.28,
        d = Math.random() * 26,
        x = 64 + Math.cos(a) * d,
        y = 64 + Math.sin(a) * d,
        R = 14 + Math.random() * 20,
        q = g.createRadialGradient(x, y, 1, x, y, R);
      q.addColorStop(0, 'rgba(30,20,10,.34)');
      q.addColorStop(0.7, 'rgba(38,28,14,.2)');
      q.addColorStop(1, 'rgba(40,32,18,0)');
      g.fillStyle = q;
      g.fillRect(0, 0, 128, 128);
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const stainM = new THREE.MeshBasicMaterial({
      map: stainT,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
    }),
    stainG = new THREE.PlaneGeometry(1, 1, 3, 3).rotateX(-Math.PI / 2);
  // мухи: одно облако точек на ближние тела
  const NB = lite ? 2 : 3,
    NF = lite ? 7 : 13,
    fg = new THREE.BufferGeometry(),
    fp = new Float32Array(NB * NF * 3).fill(-500);
  fg.setAttribute('position', new THREE.BufferAttribute(fp, 3));
  const flies = new THREE.Points(fg, new THREE.PointsMaterial({ color: '#0b0c0a', size: 0.011 }));
  flies.frustumCulled = false;
  scene.add(flies);
  const seed = Array.from(
    { length: NB * NF },
    () => [
      Math.random() * 6.28,
      1.6 + Math.random() * 3.4,
      0.12 + Math.random() * 0.42,
      Math.random() * 6.28,
      Math.random() < 0.3 ? 1 : 0,
    ],
  );

  // копия тела: кости свои, сетка и ткань общие, цвет отдельный
  function copy(f) {
    const src = Object.values(f.suits).find((q) => q.g.visible);
    if (!src) return null;
    const A = [], B = [], g = src.g.clone(true);
    src.g.traverse((o) => A.push(o));
    g.traverse((o) => B.push(o));
    const to = new Map(A.map((o, i) => [o, B[i]])),
      M = new Map(),
      S = new Map(),
      mats = [],
      el = src.el.map((o) => to.get(o)),
      skin = src.el[0].children.find((o) => o.isMesh)?.material,
      head = to.get(src.head),
      drop = [];
    for (const [a, b] of to) {
      if (!b.isMesh) continue;
      if (!a.visible) {
        drop.push(b);
        continue;
      }
      const flesh = a.userData.portrait || b.parent === head || el.includes(b.parent) || a.material === skin;
      if (b.isSkinnedMesh) {
        let s = S.get(a.skeleton);
        if (!s) {
          S.set(
            a.skeleton,
            s = new THREE.Skeleton(
              a.skeleton.bones.map((q) => to.get(q)),
              a.skeleton.boneInverses.map((q) => q.clone()),
            ),
          );
        }
        b.skeleton = s;
      }
      const key = a.material.uuid + flesh;
      let m = M.get(key);
      if (!m) {
        m = twin(a.material);
        M.set(key, m);
        mats.push({ m, flesh, c: m.color.clone() });
      }
      b.material = m;
    }
    if (f.gun && to.get(f.gun)) drop.push(to.get(f.gun));
    for (const o of drop) o.removeFromParent();
    const L = (k) => src[k].map((o) => to.get(o));
    return {
      g,
      rig: { head, arms: L('arms'), el, l: L('l'), kn: L('kn'), body: to.get(src.body) },
      mats,
      S: [...S.values()],
    };
  }
  function bury(f) {
    if (!f.dead || !f.down || f.rot) return null;
    const q = copy(f);
    if (!q) return null;
    const d = f.down, g = new THREE.Group();
    g.rotation.order = 'YXZ';
    g.position.copy(f.g.position);
    g.quaternion.copy(f.g.quaternion);
    g.add(q.g);
    scene.add(rigid(g));
    d.rig = { g, ...q.rig };
    d.hold = 1e9;
    const stain = new THREE.Mesh(stainG, stainM);
    stain.visible = false;
    stain.rotation.y = Math.random() * 6;
    stain.renderOrder = 2;
    scene.add(stain);
    const c = {
      o: f.o,
      g,
      sh: new THREE.Object3D(),
      suits: {},
      ...q.rig,
      h: f.h,
      a: 0,
      m: 0,
      ph: 0,
      job: '',
      c: [1e6, 0, 0],
      down: d,
      dead: 1,
      rot: 0.01,
      mats: q.mats,
      S: q.S,
      stain,
      body0: q.g,
      z0: q.g.scale.z,
      at: -9,
      thrown: f.thrown,
    };
    if (life.load?.f === f) life.load.f = c;
    life.folk.push(c);
    list.push(c);
    f.down = null;
    f.dead = 0;
    f.hp = undefined;
    f.thrown = 0;
    if (list.length > MAX) {
      const P = player(),
        far = list.slice(0, -1).filter((o) => life.load?.f !== o),
        old = far.find((o) => Math.hypot(o.g.position.x - P.x, o.g.position.z - P.z) > 40) || far[0];
      if (old) clear(old);
    }
    return c;
  }
  function clear(c) {
    const i = list.indexOf(c), j = life.folk.indexOf(c);
    if (i >= 0) list.splice(i, 1);
    if (j >= 0) life.folk.splice(j, 1);
    c.gone = true;
    c.down = null;
    c.g.removeFromParent();
    c.stain.removeFromParent();
    for (const q of c.mats) q.m.dispose();
    for (const s of c.S) s.dispose();
  }
  let t = 0, tick = 0, buzz = 0, say = 4;
  return {
    list,
    bury,
    clear() {
      while (list.length) clear(list[0]);
    },
    update(dt) {
      t += dt;
      const P = player();
      if ((tick -= dt) <= 0) {
        tick = 0.4;
        // улёгся: милиция сразу становится телом, остальных ещё может спасти скорая
        for (const f of life.folk.slice()) {
          if (
            f.dead && !f.rot && f.down && f.down.up < 0 && !f.med && !f.task && life.load?.f !== f &&
            f.down.t > (f.o.gear ? 6 : 95) && f.down.calm > 0.3
          ) {
            if (!medics && !f.o.gear) continue;
            if (!bury(f)) continue;
            if (medics) medics.rest(f);
            else {
              f.gone = true;
              f.g.visible = false;
            }
          }
        }
        for (const c of list) {
          c.rot += 0.4;
          for (const q of c.mats) q.m.color.copy(q.c).multiply(mix(q.flesh ? FRESH : CLOTH, c.rot, tint));
          c.body0.scale.z = c.z0 * (1 - 0.24 * clamp((c.rot - 110) / 170, 0, 1));
          const D = c.down, k = clamp((c.rot - 25) / 200, 0, 1), still = D.calm > 0.4 && k > 0;
          c.stain.visible = still && c.g.visible;
          if (still) {
            const x = (D.p[1].x + D.p[3].x + D.p[4].x) / 3, z = (D.p[1].z + D.p[3].z + D.p[4].z) / 3;
            if (Math.hypot(x - c.stain.position.x, z - c.stain.position.z) > 0.3) c.at = c.rot;
            const s = Math.min(k, (c.rot - c.at) / 60 + 0.05);
            c.stain.position.set(x, world.height(x, z, D.p[3].y + 0.3) + 0.014, z);
            c.stain.scale.setScalar(0.5 + s * 1.5);
          }
        }
      }
      const near = list.filter((c) => c.rot > 24 && Math.hypot(c.g.position.x - P.x, c.g.position.z - P.z) < 24).sort((
        a,
        b,
      ) =>
        Math.hypot(a.g.position.x - P.x, a.g.position.z - P.z) - Math.hypot(b.g.position.x - P.x, b.g.position.z - P.z)
      ).slice(0, NB);
      flies.visible = near.length > 0;
      if (near.length) {
        for (let b = 0; b < NB; b++) {
          const c = near[b], n = c ? Math.min(NF, 2 + (c.rot - 24) / 9) : 0;
          for (let i = 0; i < NF; i++) {
            const j = b * NF + i, [a, w, R, h, sit] = seed[j], q = c?.down.p[[0, 1, 3, 2, 4, 8, 0][i % 7]];
            if (i >= n || !q) {
              fp[j * 3 + 1] = -500;
              continue;
            }
            const rest = sit && Math.sin(t * 0.4 + h * 3) > 0.1, u = t * w + a;
            fp[j * 3] = q.x + (rest ? Math.cos(a) * 0.05 : Math.cos(u) * R + Math.sin(u * 3.7 + h) * 0.09);
            fp[j * 3 + 1] = q.y + (rest ? 0.1 : 0.2 + R * 0.5 + Math.sin(u * 2.3 + h) * 0.14);
            fp[j * 3 + 2] = q.z + (rest ? Math.sin(a) * 0.05 : Math.sin(u * 1.3) * R + Math.cos(u * 4.1 + h) * 0.09);
          }
        }
        fg.attributes.position.needsUpdate = true;
        const c = near[0], d = Math.hypot(c.g.position.x - P.x, c.g.position.z - P.z);
        if ((buzz -= dt) <= 0 && d < 8) {
          buzz = 0.5 + Math.random() * 0.6;
          audio.hit('flies', c.g.position);
        }
        if ((say -= dt) <= 0) {
          say = 2.5;
          const w = near.find((q) => q.rot > 55),
            f = w &&
              life.folk.find((e) =>
                !e.gone && !e.down && !e.mood && !e.task && !e.o.safe && !e.o.kid && !e.stand?.y &&
                Math.hypot(e.g.position.x - w.g.position.x, e.g.position.z - w.g.position.z) < 5
              );
          if (f) {
            say = 11;
            talk.over(f, pick(STINK));
          }
        }
      }
    },
  };
}
