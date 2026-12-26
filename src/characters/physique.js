import * as THREE from 'three';
import { HIP, SH, tab, TH, TL } from './body.js';
import { clamp, lerp, smooth } from '../core/utils.js';

// Телосложение: одна лепка, а плечи, грудь, живот, руки и ноги меняются каждый по-своему. d от −3 (худой) до 3 (здоровый), 0 это сам Кэрик
const S1 = Math.sin(TH),
  C1 = Math.cos(TH),
  S2 = Math.sin(TL),
  C2 = Math.cos(TL),
  q = (d, thin, big) => (d < 0 ? d * thin : d * big);
export const joints = (d) => ({ sh: 0.168 + q(d, 0.0035, 0.008), hip: 0.084 + q(d, 0.001, 0.004) });
const TX = [[0.8, 0.83], [0.9, 0.8], [1.02, 0.78], [1.2, 0.82], [1.34, 0.85], [1.42, 0.88], [1.47, 0.9], [1.6, 0.9]],
  TZ = [[0.8, 0.9], [0.92, 0.86], [1.04, 0.82], [1.24, 0.88], [1.36, 0.92], [1.44, 1], [1.6, 1]];
export function warp(d, x, y, z, arm, leg) {
  const J = joints(d),
    s = x < 0 ? -1 : 1,
    a = Math.abs(x),
    be = Math.exp(-(((y - 1.03) / 0.13) ** 2)),
    ch = Math.exp(-(((y - 1.28) / 0.1) ** 2)),
    nk = smooth(1.42, 1.48, y);
  const kx = tab(TX, y) + q(d, 0.018, 0.034) * (1 - nk) + q(d, 0.012, 0.045) * be + nk * q(d, 0.02, 0.035),
    kz = tab(TZ, y) + q(d, 0.022, 0.03) * (1 - nk) + q(d, 0.014, 0.075) * be + q(d, 0.01, 0.03) * ch +
      nk * q(d, 0.02, 0.035);
  let X = a * kx, Y = y, Z = z * kz + Math.max(0, d) * 0.006 * be * (z > 0 ? 1 : -0.3);
  if (arm > 0.001) {
    const t = (a - SH[0]) * S1 - (y - SH[1]) * C1,
      u = (a - SH[0]) * C1 + (y - SH[1]) * S1,
      k = clamp(lerp(0.82 + q(d, 0.03, 0.065), 0.95 + q(d, 0.012, 0.035), smooth(0.34, 0.5, t)), 0.72, 1.3);
    X += (J.sh + t * S1 + u * k * C1 - X) * arm;
    Y += (SH[1] - t * C1 + u * k * S1 - Y) * arm;
    Z += (SH[2] + (z - SH[2]) * k - Z) * arm;
  }
  if (leg > 0.001) {
    const t = (a - HIP[0]) * S2 - (y - HIP[1]) * C2,
      u = (a - HIP[0]) * C2 + (y - HIP[1]) * S2,
      k = lerp(0.82 + q(d, 0.032, 0.06), 0.88 + q(d, 0.012, 0.02), smooth(0.4, 0.85, t));
    X += (J.hip + t * S2 + u * k * C2 - X) * leg;
    Z += (z * k - Z) * leg;
  }
  Y -= 0.026 * smooth(0.05, 0.17, X) * smooth(1.2, 1.36, y) * (1 - leg); // плечи покатые
  return [s * X, Y, Z];
}
const DONE = new WeakMap();
// oy: на сколько геометрия опущена (вещи, что висят прямо на корпусе)
export function fit(g, d, oy = 0) {
  let M = DONE.get(g);
  if (!M) DONE.set(g, M = new Map());
  const key = d + '/' + oy;
  if (M.has(key)) return M.get(key);
  const o = new THREE.BufferGeometry(),
    P = g.attributes.position,
    A = new Float32Array(P.count * 3),
    I = g.attributes.skinIndex,
    W = g.attributes.skinWeight;
  for (const k of Object.keys(g.attributes)) if (k !== 'position') o.setAttribute(k, g.attributes[k]);
  if (g.index) o.setIndex(g.index);
  for (const e of g.groups) o.addGroup(e.start, e.count, e.materialIndex);
  for (let i = 0; i < P.count; i++) {
    let arm = 0, leg = 0;
    if (I) {
      for (let k = 0; k < 4; k++) {
        const b = I.array[i * 4 + k], w = W.array[i * 4 + k];
        if (b > 5) leg += w;
        else if (b > 1) arm += w;
      }
    }
    const v = warp(d, P.getX(i), P.getY(i) + oy, P.getZ(i), arm, leg);
    A[i * 3] = v[0];
    A[i * 3 + 1] = v[1] - oy;
    A[i * 3 + 2] = v[2];
  }
  o.setAttribute('position', new THREE.BufferAttribute(A, 3));
  o.setAttribute('pos0', P);
  M.set(key, o);
  return o;
}
