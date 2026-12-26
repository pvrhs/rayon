import * as THREE from 'three';
import { box, canvas, merge, paint, rng, rod, tex } from '../core/utils.js';

// Городской автобус и троллейбус: двенадцать метров, низкий пол, три двери справа.
// Местные оси: вперёд +x, вверх +y, вправо +z.
export const BUS = { L: 12, W: 1.25, H: 2.95, f: 6, r: -6, doors: [4.75, 0.35, -4.1] };
const { L, W, H } = BUS, R = 0.48, AXLES = [3.35, -2.75];

// бок с окнами: тёмное стекло, за ним поручни и головы
function side(seed, right) {
  const [c, g] = canvas(1024, 160), r = rng(seed);
  g.fillStyle = '#12181c';
  g.fillRect(0, 0, 1024, 160);
  const q = g.createLinearGradient(0, 0, 0, 160);
  q.addColorStop(0, 'rgba(160,180,190,.34)');
  q.addColorStop(0.5, 'rgba(90,104,112,.16)');
  q.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = q;
  g.fillRect(0, 0, 1024, 160);
  for (let x = 40; x < 1000; x += r.range(38, 90)) {
    if (r() < 0.35) continue;
    const y = r.range(70, 92);
    g.fillStyle = r.pick(['#2b2523', '#3a2f2b', '#1d1f24', '#40352e']);
    g.beginPath();
    g.ellipse(x, y, 11, 15, 0, 0, 7);
    g.fill();
    g.fillStyle = r.pick(['#2f3a44', '#4a2f2c', '#39402f', '#23252b', '#5a5348']);
    g.beginPath();
    g.ellipse(x, y + 52, 26, 38, 0, 0, 7);
    g.fill();
  }
  g.fillStyle = 'rgba(222,190,60,.55)';
  for (let x = 90; x < 1024; x += 150) g.fillRect(x, 0, 4, 160);
  g.fillStyle = '#15191b';
  for (let x = 0; x < 1024; x += 128) g.fillRect(x - 5, 0, 10, 160);
  if (right) g.fillRect(0, 0, 1024, 6);
  return tex(c, { repeat: false });
}

function board(route, wide) {
  const [c, g] = canvas(wide ? 512 : 256, 80);
  g.fillStyle = '#0a0a08';
  g.fillRect(0, 0, c.width, 80);
  g.fillStyle = '#ffa31a';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '800 66px "Helvetica Neue", Arial, sans-serif';
  g.fillText(route, wide ? 80 : 128, 44);
  if (wide) {
    g.font = '700 34px "Helvetica Neue", Arial, sans-serif';
    g.fillText('ПО МАРШРУТУ', 320, 43);
  }
  g.fillStyle = 'rgba(0,0,0,.35)';
  for (let y = 0; y < 80; y += 4) g.fillRect(0, y, c.width, 1);
  for (let x = 0; x < c.width; x += 4) g.fillRect(x, 0, 1, 80);
  return new THREE.MeshBasicMaterial({ map: tex(c, { repeat: false }) });
}

const cache = {};
function shell(kind) {
  if (cache[kind]) return cache[kind];
  const trolley = kind === 'trolley', low = trolley ? '#2a5d9c' : '#2f8a4a', top = '#dfe2e0', K = '#17191b';
  // кузов: скруглённое сечение, вытянутое вдоль
  const S = new THREE.Shape(), b = W - 0.04, y0 = 0.32, y1 = H, k = 0.24;
  S.moveTo(-b, y0);
  S.lineTo(b, y0);
  S.lineTo(b, y1 - k);
  S.quadraticCurveTo(b, y1, b - k, y1);
  S.lineTo(-b + k, y1);
  S.quadraticCurveTo(-b, y1, -b, y1 - k);
  const g = new THREE.ExtrudeGeometry(S, {
    depth: L - 0.24,
    steps: 12,
    bevelSize: 0.05,
    bevelThickness: 0.12,
    bevelSegments: 4,
    curveSegments: 6,
  }).rotateY(Math.PI / 2).translate(-L / 2 + 0.12, 0, 0);
  const body = paint(g, top), P = body.attributes.position, C = body.attributes.color;
  const lo = new THREE.Color(low), hi = new THREE.Color(top);
  for (let i = 0; i < P.count; i++) {
    const c = P.getY(i) < 1.2 ? lo : hi;
    C.setXYZ(i, c.r, c.g, c.b);
  }
  const N = [body];
  for (const s of [1, -1]) { // нижняя половина бортов, арки, молдинги
    N.push(box(L - 0.3, 0.86, 0.02, 0, 0.77, s * (W + 0.012), low));
    N.push(box(L - 0.3, 0.05, 0.03, 0, 1.22, s * (W + 0.018), K));
    for (const x of AXLES) {
      N.push(
        paint(
          new THREE.CircleGeometry(R + 0.12, 20, 0, Math.PI).rotateY(s < 0 ? Math.PI : 0).translate(
            x,
            0.36,
            s * (W + 0.027),
          ),
          '#0c0d0e',
        ),
      );
    }
    N.push(box(0.1, 0.42, 0.24, 5.95, 2.1, s * (W + 0.2), K), box(0.3, 0.04, 0.04, 5.85, 2.33, s * (W + 0.08), K));
  }
  N.push(box(0.06, 0.36, 2.36, 6.05, 0.5, 0, K), box(0.06, 0.32, 2.3, -6.04, 0.5, 0, K));
  N.push(box(0.05, 0.14, 0.52, 6.09, 0.5, 0, '#d9dad6'), box(0.05, 0.14, 0.52, -6.09, 0.52, 0, '#d9dad6'));
  N.push(
    box(2.6, 0.24, 1.7, trolley ? 1.6 : -4, H + 0.1, 0, '#c4c7c5'),
    box(1.6, 0.16, 1.3, 2.4, H + 0.06, 0, '#c4c7c5'),
  );
  if (trolley) { // штанги к проводам
    N.push(box(0.8, 0.3, 1.1, -1.6, H + 0.14, 0, '#3a3e40'));
    for (const s of [1, -1]) N.push(rod([-1.6, H + 0.3, s * 0.3], [-7.1, 5.45, s * 0.3], 0.03, '#2a2d2f'));
  }
  const glassy = new THREE.MeshStandardMaterial({
    color: '#12181b',
    roughness: 0.06,
    metalness: 0.2,
    envMapIntensity: 1.6,
  });
  const windows = (seed, right) =>
    new THREE.MeshStandardMaterial({ map: side(seed, right), roughness: 0.12, envMapIntensity: 1.2 });
  return (cache[kind] = {
    body: merge(N),
    mat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.08, envMapIntensity: 1.2 }),
    glassy,
    left: windows(kind.length, false),
    right: windows(kind.length + 7, true),
    lampF: new THREE.MeshBasicMaterial({ color: '#f1eedd' }),
    lampB: new THREE.MeshBasicMaterial({ color: '#8c1210' }),
    stopB: new THREE.MeshBasicMaterial({ color: '#ff2a1c' }),
    cabin: new THREE.MeshBasicMaterial({ color: '#4c4a3c' }),
    wheel: merge([
      paint(new THREE.CylinderGeometry(R, R, 0.3, 22).rotateX(Math.PI / 2), '#141516'),
      paint(new THREE.CylinderGeometry(0.27, 0.27, 0.32, 14).rotateX(Math.PI / 2), '#8f9496'),
      ...[0, 1, 2, 3, 4, 5].map((i) =>
        paint(
          new THREE.CylinderGeometry(0.03, 0.03, 0.35, 6).rotateX(Math.PI / 2).translate(
            Math.cos(i * 1.047) * 0.17,
            Math.sin(i * 1.047) * 0.17,
            0,
          ),
          '#3a3d3f',
        )
      ),
    ]),
  });
}

export function makeBus(kind, route) {
  const Q = shell(kind), g = new THREE.Group(), wheels = [], leaves = [];
  const add = (geo, m, p = g) => {
    const e = new THREE.Mesh(geo, m);
    p.add(e);
    return e;
  };
  add(Q.body, Q.mat).castShadow = true;
  add(new THREE.PlaneGeometry(L - 0.5, 1.2).rotateY(Math.PI).translate(0, 1.88, -W - 0.026), Q.left);
  add(new THREE.PlaneGeometry(L - 0.5, 1.2).translate(0, 1.88, W + 0.026), Q.right);
  add(new THREE.PlaneGeometry(2.3, 1.45).rotateY(Math.PI / 2).translate(6.075, 1.82, 0), Q.glassy);
  add(new THREE.PlaneGeometry(2.1, 0.95).rotateY(-Math.PI / 2).translate(-6.06, 1.95, 0), Q.glassy);
  add(new THREE.PlaneGeometry(1.9, 0.3).rotateY(Math.PI / 2).translate(6.1, 2.68, 0), board(route, true));
  add(new THREE.PlaneGeometry(0.75, 0.26).translate(3.3, 2.62, W + 0.04), board(route));
  add(new THREE.PlaneGeometry(0.75, 0.26).rotateY(-Math.PI / 2).translate(-6.085, 2.62, 0), board(route));
  for (const s of [-1, 1]) {
    add(new THREE.CircleGeometry(0.13, 16).rotateY(Math.PI / 2).translate(6.1, 0.82, s * 0.92), Q.lampF);
    add(new THREE.CircleGeometry(0.1, 16).rotateY(Math.PI / 2).translate(6.1, 0.82, s * 0.64), Q.lampF);
  }
  const back = merge([-1, 1].map((s) => box(0.03, 0.42, 0.16, -6.09, 1.05, s * 1.0, '#fff')));
  const lamp = add(back, Q.lampB);
  for (const x of BUS.doors) {
    add(new THREE.PlaneGeometry(1.14, 2.02).translate(x, 1.36, W + 0.03), Q.cabin);
    for (const s of [-1, 1]) { // две створки, открываются наружу
      const h = new THREE.Group(), e = -s * 0.28;
      h.position.set(x + s * 0.57, 1.36, W + 0.045);
      add(new THREE.BoxGeometry(0.55, 2.0, 0.035).translate(e, 0, 0), Q.glassy, h);
      add(new THREE.BoxGeometry(0.03, 1.1, 0.05).translate(e * 1.8, 0, 0.03), Q.lampF, h);
      h.userData.s = s;
      g.add(h);
      leaves.push(h);
    }
  }
  for (const x of AXLES) {
    for (const s of [-1, 1]) {
      const w = add(Q.wheel, Q.mat);
      w.position.set(x, R, s * (W - 0.13));
      wheels.push(w);
    }
  }
  return {
    g,
    wheels,
    R,
    brake: (on) => lamp.material = on ? Q.stopB : Q.lampB,
    open(k) {
      for (const h of leaves) {
        h.rotation.y = h.userData.s * k * 1.45;
        h.position.z = W + 0.045 + k * 0.06;
      }
    },
  };
}
