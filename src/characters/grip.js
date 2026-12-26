import * as THREE from 'three';

// Хват: куда ложится вещь в кулаке и как к ней тянутся плечо с локтем. Одни правила для вида из глаз, со стороны, для ментов.
// Рамка хвата: начало в середине кулака, +Y вдоль рукоятки к большому пальцу, −Z туда, куда смотрит предплечье.
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), L2 = 0.285, C = [0, 0.07, -0.02], CW = [0, 0.07, -0.033];
const X = V(),
  Y = V(),
  Z = V(),
  m4 = new THREE.Matrix4(),
  a1 = V(),
  u1 = V(),
  t1 = V(),
  t2 = V(),
  e1 = V(),
  e2 = V(),
  f1 = V(),
  f2 = V(),
  h1 = V(),
  qa = new THREE.Quaternion(),
  qb = new THREE.Quaternion(),
  qc = new THREE.Quaternion();
// поворот сетки кулака: предплечье по a, большой палец по u; q = −1 для кулаков из глаз (сетка fist(s)), +1 для персонажа (там fist(−s))
export const fistQ = (out, s, a, u) => {
  Y.copy(a).normalize();
  X.copy(u).addScaledVector(Y, -u.dot(Y)).normalize().multiplyScalar(-s);
  Z.crossVectors(X, Y);
  return out.setFromRotationMatrix(m4.makeBasis(X, Y, Z));
};
// рамка хвата внутри сетки кулака
export const grab = (mesh, s, wide = false) => {
  let g = mesh.userData.grab;
  if (!g) {
    g = mesh.userData.grab = new THREE.Group();
    mesh.add(g);
    X.set(0, 0, -1).multiplyScalar(-1);
    u1.set(-s, 0, 0);
    a1.set(0, 1, 0);
    g.quaternion.setFromRotationMatrix(m4.makeBasis(X.crossVectors(a1, u1), u1, Z.copy(a1).negate()));
  }
  g.position.set(...(wide ? CW : C));
  return g;
};
// вещь садится в хват точкой c, с наклоном вперёд rx и вбок rz
const eu = new THREE.Euler();
export const seat = (o, c, rx = 0, rz = 0, ry = 0) => {
  o.rotation.set(rx, ry, rz);
  o.position.set(...c).applyQuaternion(o.quaternion).negate();
  return o;
};
// хват персонажа по умолчанию: ладонь к бедру, большой палец вперёд
export const restFist = (fs, s) => {
  fistQ(fs.quaternion, -s, a1.set(0, -1, 0), u1.set(0, 0, 1));
  fs.position.set(0, -L2, 0);
};

// двухзвенная рука: запястье в точку T (в осях корпуса), локоть смотрит в сторону pole
const into = (o, v, dir) => {
  const p = o.parent;
  if (p.isBone && p.position.lengthSq() > 0.02 && p.userData.shoulder) {
    if (!dir) v.sub(p.position);
    v.applyQuaternion(qa.copy(p.quaternion).invert());
  }
  return v;
};
export function reach(sh, el, T, pole, w = 1) {
  t1.copy(T);
  into(sh, t1);
  t1.sub(sh.position);
  f2.copy(pole);
  into(sh, f2, true);
  const e = el.position, le = e.lengthSq();
  let D = t1.length();
  const max = Math.sqrt(le) + L2 - 0.004, min = 0.12;
  if (D > max) {
    t1.multiplyScalar(max / D);
    D = max;
  } else if (D < min) {
    t1.multiplyScalar(min / D);
    D = min;
  }
  const cos = Math.min(1, Math.max(-1, (D * D - le - L2 * L2) / (2 * -e.y * L2))), k = Math.acos(cos);
  h1.set(e.x, e.y - L2 * cos, L2 * Math.sin(k));
  e1.copy(h1).normalize();
  e2.copy(e).addScaledVector(e1, -e.dot(e1)).normalize();
  f1.copy(t1).normalize();
  f2.addScaledVector(f1, -f2.dot(f1)).normalize();
  Z.crossVectors(e1, e2);
  qb.setFromRotationMatrix(m4.makeBasis(e1, e2, Z)).invert();
  Z.crossVectors(f1, f2);
  qc.setFromRotationMatrix(m4.makeBasis(f1, f2, Z)).multiply(qb);
  if (w >= 1) {
    sh.quaternion.copy(qc);
    el.rotation.set(-k, 0, 0);
  } else {
    sh.quaternion.slerp(qc, w);
    el.rotation.set(el.rotation.x + (-k - el.rotation.x) * w, el.rotation.y * (1 - w), el.rotation.z * (1 - w));
  }
}
// поставить кулак s: центр хвата в G, предплечье a, палец u (всё в осях корпуса)
const W = V(), qf = new THREE.Quaternion(), cc = V();
export function fistTo(r, i, G, a, u, pole, wide = false, w = 1) {
  const s = i ? 1 : -1, sh = r.arms[i], el = r.el[i], fs = r.fist(i);
  fistQ(qf, -s, a, u);
  cc.set(...(wide ? CW : C)).applyQuaternion(qf);
  W.copy(G).sub(cc);
  reach(sh, el, W, pole, w);
  if (!fs) return;
  // поворот кисти относительно предплечья
  qa.copy(sh.parent.userData.shoulder ? sh.parent.quaternion : qa.identity());
  qb.copy(qa).multiply(sh.quaternion).multiply(el.quaternion).invert().multiply(qf);
  if (w >= 1) fs.quaternion.copy(qb);
  else {
    restFist(fs, s);
    fs.quaternion.slerp(qb, w);
  }
  fs.position.set(0, -L2, 0);
}
// ствол: опущен или вскинут. w 0…1, pit наклон взгляда, sway качание на ходу
const P0 = V(),
  P1 = V(),
  Q0 = new THREE.Quaternion(),
  Q1 = new THREE.Quaternion(),
  Pg = V(),
  Qg = new THREE.Quaternion(),
  G = V(),
  aa = V(),
  uu = V(),
  pp = V(),
  lk = (q, d, up) => {
    Z.copy(d).normalize().negate();
    X.crossVectors(up, Z).normalize();
    Y.crossVectors(Z, X);
    return q.setFromRotationMatrix(m4.makeBasis(X, Y, Z));
  };
const UP = V(0, 1, 0), FWD = V(0, 0, 1);
export function holdGun(r, gun, k, w, pit = 0, sway = 0, kick = 0, load = 0) {
  const L = k === 8, e = w * w * (3 - 2 * w), cp = Math.cos(pit), sp = Math.sin(pit);
  if (gun.parent !== r.body) r.body.add(gun);
  if (L) {
    P0.set(-0.17, 0.12 + Math.abs(sway) * 0.02, 0.2 + sway * 0.015);
    lk(Q0, t1.set(0.62, -0.5, 0.6), t2.set(-0.25, 0.9, 0.3));
    P1.set(-0.125, 0.415, 0.215 - kick * 0.025);
  } else {
    P0.set(-0.262, -0.1, 0.1 + sway * 0.1);
    lk(Q0, t1.set(0.06, -0.86, 0.5), t2.set(0, 0.5, 0.86));
    P1.set(-0.035, 0.465, 0.47 - kick * 0.03);
  }
  t1.copy(P1).setY(P1.y - 0.4);
  P1.set(P1.x, 0.4 + t1.y * cp + t1.z * sp, t1.z * cp - t1.y * sp);
  lk(Q1, t1.set(L ? 0.015 : 0, sp + kick * 0.05, cp), UP);
  Pg.lerpVectors(P0, P1, e);
  Qg.copy(Q0).slerp(Q1, e);
  if (load > 0) {
    Pg.y -= load * 0.05;
    Qg.multiply(qc.setFromEuler(eu.set(load * 0.35, 0, load * 0.45)));
  }
  gun.position.copy(Pg);
  gun.quaternion.copy(Qg);
  // правая на рукоятке, локоть вниз и чуть наружу
  const at = (x, y, z) => G.set(x, y, z).applyQuaternion(Qg).add(Pg),
    dir = (v, x, y, z) => v.set(x, y, z).applyQuaternion(Qg);
  at(0, L ? -0.018 : -0.012, 0.01);
  fistTo(r, 0, G, dir(aa, 0, 0.12, -1), dir(uu, 0, 1, L ? 0.3 : 0.18), pp.set(L ? -0.75 : -0.5, -0.8, -0.25));
  // левая: под цевьём либо обнимает правую
  if (L) {
    const d = load > 0.05;
    at(-0.004, d ? -0.09 * load + 0.02 : 0.026, d ? -0.12 : -0.245);
    fistTo(r, 1, G, dir(aa, 0.55, 0.62, -0.5), dir(uu, 0.1, 0.2, -1), pp.set(0.7, -0.9, 0.1), true);
  } else if (e > 0.01) {
    at(-0.02, -0.024 - load * 0.09, 0.0);
    fistTo(r, 1, G, dir(aa, 0.42, 0.25, -0.85), dir(uu, 0.1, 1, 0.1), pp.set(0.75, -0.75, 0), true, e);
  }
}
// вещь в правой руке: бита на плече, остальное у пояса; k 0…1 замах
export function holdThing(r, kind, k, sway = 0, t = 0) {
  const bat = kind === 5;
  if (bat) {
    G.set(-0.19, 0.2 + sway * 0.012, 0.25);
    aa.set(0.12, 0.6, 0.78);
    uu.set(-0.06, 0.78, -0.6);
  } else {
    G.set(-0.235, 0.0 + Math.sin(t * 1.5) * 0.004, 0.24 + sway * 0.05);
    aa.set(0.12, -0.12, 1);
    uu.set(0.05, 1, 0.12);
  }
  if (k > 0) {
    if (bat) {
      G.lerp(t1.set(0.1, 0.32, 0.46), k);
      aa.lerp(t1.set(0.75, 0.05, 0.65), k);
      uu.lerp(t1.set(0.75, 0.15, 0.65).applyAxisAngle(UP, 0.9), k);
    } else if (kind === 6) {
      G.lerp(t1.set(-0.03, 0.3, 0.52), k);
      aa.lerp(t1.set(0.2, 0.05, 1), k);
      uu.lerp(t1.set(0, 0.55, 0.85), k);
    } else {
      G.lerp(t1.set(-0.08, 0.52, 0.4), k);
      aa.lerp(t1.set(0.1, 0.1, 1), k);
    }
  }
  fistTo(r, 0, G, aa, uu, pp.set(-0.35, -0.8, -0.5), kind === 1 || kind === 4);
}
export const SEAT = {
  1: [[0, 0.135, 0], -0.12],
  4: [[0, 0.135, 0], -0.12],
  2: [[0, -0.034, 0.012], -0.5],
  3: [[0, -0.048, 0.008], -0.3],
  5: [[0, 0.11, 0], 0],
  6: [[0, -0.056, 0], -0.35],
};
void FWD;
