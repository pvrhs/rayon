import * as THREE from 'three';
import { S } from '../core/seasons.js';
import { canvas, clamp, dataTex, merge, rng, smooth, tileNoise } from '../core/utils.js';

// Четыре доски и ржавый каркас лежат в одном атласе. Волокна идут вдоль доски.
// В альфа-канале хранится количество снега на поверхности.
function benchFinish() {
  const W = 1024, H = 512, r = rng(1982), [c, g] = canvas(W, H), im = g.createImageData(W, H);
  const weather = tileNoise(512, 10, 6, 79, 0.59), grit = tileNoise(512, 54, 4, 95, 0.72);
  const powder = new Uint8Array(W * H), knot = [];
  for (let i = 0; i < 4; i++) {
    knot.push(Array.from({ length: 5 }, (_, j) => [204 * j + r.range(38, 169), r.range(8, 84), r.range(3, 10)]));
  }
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x, j = y * 512 + (x & 511), k = y / 96 | 0, v = y % 96;
      const a = weather[i >> 1] - 0.5, b = grit[j] - 0.5, fleck = r() - 0.5;
      let red, green, blue;
      if (k < 4) {
        const [x0, y0, size] = knot[k][Math.min(4, x / 204 | 0)];
        const dx = (x - x0) * 0.57, dy = v - y0, dist = Math.sqrt(dx * dx + dy * dy);
        const bend = Math.sign(dy) * size * 2.4 * Math.exp(-dist / (size * 1.65));
        const line = y + a * 4 + b * 0.65 + Math.sin(x * 0.013 + y * 0.025) * 1.42 - bend;
        const grain = 0.54 * Math.sin(line * 1.32) + 0.27 * Math.sin(line * 2.47 + 1.7) +
          0.19 * Math.sin(line * 0.55 + 2.1);
        const ring = 1 - smooth(size * 0.33, size * 1.15, dist + b * 3);
        const wear = smooth(0.13, 0.33, a * 0.58 + b * 0.51 + 0.19 * fleck + 0.12 * grain);
        const bolt = Math.hypot(Math.abs(x - 512) - 400, v - 34);
        const shadow = 1 - smooth(6, 17, bolt + b * 3);
        const lum = 74 + a * 81 + b * 54 + grain * 15 + fleck * 30 - ring * 47 - shadow * 39 + (k === 3 ? 5 : 0);
        red = lum * 1.12 + wear * 55;
        green = lum * 0.91 + wear * 37;
        blue = lum * 0.74 + wear * 20;
        const edge = Math.min(v, Math.abs(68 - v));
        const used = smooth(78, 162, Math.abs(Math.abs(x - 507) - 231));
        const drift = weather[j] * 0.64 + a * 0.29 + b * 0.57 + fleck * 0.23 + used * 0.11 - shadow * 0.18;
        const settle = smooth(0.36, 0.57, drift) * (0.66 + b * 0.37 + fleck * 0.22);
        powder[i] = 255 * clamp(settle * (0.21 + 0.79 * smooth(0.2, 8, edge + 4 * b)), 0, 1);
      } else {
        const chip = smooth(0.14, 0.26, a * 0.55 + b * 0.84 + fleck * 0.28);
        const rust = smooth(-0.12, 0.15, a + 0.1 * fleck);
        const m = 44 + 25 * a + 45 * b + 27 * fleck;
        red = m + chip * 103;
        green = m + 11 + chip * (74 - 38 * rust);
        blue = m + 5 + chip * (64 - 47 * rust);
        powder[i] = 225 * smooth(0.01, 0.28, a + b * 0.63 + fleck * 0.32);
      }
      const pixel = i * 4;
      im.data[pixel] = red;
      im.data[pixel + 1] = green;
      im.data[pixel + 2] = blue;
      im.data[pixel + 3] = 255;
    }
  }
  g.putImageData(im, 0, 0);
  for (let i = 0; i < 3600; i++) {
    const x = r() * W, y = r() * 384;
    g.strokeStyle = r.pick(['rgba(220,179,128,.5)', 'rgba(177,161,140,.44)', 'rgba(28,21,17,.57)']);
    g.lineWidth = r.range(0.35, 1.75);
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + r.range(2, 30), y + r.range(-0.9, 0.9));
    g.stroke();
  }
  for (let i = 0; i < 58; i++) {
    let x = r.pick([0, W]), y = r.range(2, 381);
    const dir = x ? -1 : 1;
    g.strokeStyle = 'rgba(27,20,16,.84)';
    for (let j = 0; j < 6; j++) {
      g.lineWidth = 2.3 - 0.38 * j;
      g.beginPath();
      g.moveTo(x, y);
      x += dir * r.range(2, 18);
      y += r.range(-1.6, 1.6);
      g.lineTo(x, y);
      g.stroke();
    }
  }
  const bytes = new Uint8Array(g.getImageData(0, 0, W, H).data.buffer);
  for (let i = 0; i < powder.length; i++) bytes[i * 4 + 3] = powder[i];
  const map = dataTex(bytes, W, H, false);
  map.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.MeshStandardMaterial({
    map,
    bumpMap: map,
    bumpScale: 0.004,
    roughness: 0.88,
    vertexColors: true,
  });
  m.onBeforeCompile = (s) => {
    s.uniforms.uWin = S.win;
    s.vertexShader = 'varying float vUp;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvUp = normal.y;');
    s.fragmentShader = 'uniform float uWin; varying float vUp;\n' + s.fragmentShader
      .replace(
        '#include <map_fragment>',
        `
        vec4 finish = texture2D(map, vMapUv);
        float steel = step(.75, vMapUv.y);
        float snow = uWin * finish.a * smoothstep(.34, .94, vUp);
        diffuseColor.rgb *= mix(finish.rgb, vec3(.53,.56,.61), snow);
      `,
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.87 - steel * .21,.97,snow);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = steel * .23 * (1.-snow);');
  };
  return m;
}

function courtyardBench() {
  const parts = [];
  const tint = (geo, brightness) => {
    const n = geo.attributes.position.count;
    geo.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(n * 3).fill(brightness), 3));
    return geo;
  };
  const heavy = (w, h, d, x, y, z, angle = 0) => {
    const g = new THREE.BoxGeometry(w, h, d).toNonIndexed(), { position: p, normal: n, uv } = g.attributes;
    for (let i = 0; i < p.count; i++) {
      const u = Math.abs(n.getX(i)) > 0.5 ? p.getZ(i) : p.getX(i);
      const v = Math.abs(n.getY(i)) > 0.5 ? p.getZ(i) : p.getY(i);
      uv.setXY(i, 0.5 + (u + x * 0.32 + z * 0.5) * 0.83, 0.872 + v * 0.48);
    }
    parts.push(tint(g, y < 0.1 ? 0.59 : 1).rotateX(angle).translate(x, y, z));
  };
  const bolt = new THREE.LatheGeometry(
    [[0.016, -0.001], [0.015, 0.0014], [0.0105, 0.0015], [0.009, 0.005], [0, 0.0065]]
      .map(([x, y]) => new THREE.Vector2(x, y)),
    6,
  ).toNonIndexed();
  const { position: bp, uv: bu } = bolt.attributes;
  for (let i = 0; i < bp.count; i++) bu.setXY(i, 0.428 + bp.getX(i) * 0.53, 0.85 + bp.getZ(i) * 1.26);
  tint(bolt, 1);
  for (let i = 0; i < bp.count; i++) {
    const k = bp.getY(i) > 0.003 ? 3.1 : 0.86;
    bolt.attributes.color.setXYZ(i, k * 1.21, k * 0.85, k * 0.74);
  }

  // Высота сиденья 0,485 м совпадает с посадкой персонажей. Доску спинки 0,12 × 0,04 м
  // поворачиваем вокруг её центра на высоте 0,78 м.
  for (let j = 0; j < 4; j++) {
    const back = j === 3, h = back ? 0.02 : 0.025, b = 0.0045, z = back ? -0.27 : (j - 1) * 0.14;
    const angle = back ? Math.PI / 2 - 0.18 : 0, y = back ? 0.78 : 0.46;
    const profile = new THREE.Shape(
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => new THREE.Vector2(u * (0.06 - b), v * (h - b))),
    );
    const g = new THREE.ExtrudeGeometry(profile, {
      depth: 1.9 - b * 2,
      bevelEnabled: true,
      bevelSize: b,
      bevelThickness: b,
      bevelSegments: 1,
    })
      .rotateY(Math.PI / 2).translate(b - 0.95, 0, 0);
    tint(g, 1);
    const { position: p, normal: n, uv, color } = g.attributes;
    for (let i = 0; i < p.count; i++) {
      const nx = Math.abs(n.getX(i)), ny = n.getY(i), x = p.getX(i);
      const end = nx > 0.94, edge = Math.abs(n.getZ(i)) > 0.9;
      const v = edge ? 81 + p.getY(i) * 420 : 34 + p.getZ(i) * 510;
      const u = end ? (x > 0 ? 983 : 41) + p.getY(i) * 865 : 512 + x * 532;
      uv.setXY(i, u / 1024, (j * 96 + v) / 512);
      const k = end ? 0.58 : edge ? 0.88 : ny < 0 ? 0.55 : ny < 0.98 ? 1.64 : 1;
      color.setXYZ(i, k, k, k);
    }
    parts.push(g.rotateX(angle).translate(0, y, z));
    for (const x of [-0.75, 0.75]) parts.push(bolt.clone().translate(x, h, 0).rotateX(angle).translate(0, y, z));
  }
  for (const x of [-0.75, 0.75]) {
    heavy(0.08, 0.054, 0.4, x, 0.409, 0);
    for (const z of [-0.16, 0.16]) {
      heavy(0.071, 0.39, 0.07, x, 0.195, z);
      heavy(0.08, 0.032, 0.08, x, 0.016, z);
    }
    heavy(0.068, 0.059, 0.082, x, 0.408, -0.216);
    // Тонкий кронштейн уходит за спинку. Габариты лавки остаются прежними.
    const inset = (0.04 - 0.028) / 2;
    heavy(
      0.058,
      0.42,
      0.028,
      x,
      0.66 + inset * Math.sin(0.18),
      -0.27 + 0.15 * Math.sin(0.18) - inset * Math.cos(0.18),
      -0.18,
    );
  }
  return merge(parts);
}

export function buildWoodenBenches(scene, benches, G) {
  if (!benches.length) return;
  const mesh = new THREE.InstancedMesh(courtyardBench(), benchFinish(), benches.length), m = new THREE.Matrix4();
  benches.forEach((b, i) => mesh.setMatrixAt(i, m.makeRotationY(b.a).setPosition(b.x, G.height(b.x, b.z), b.z)));
  mesh.computeBoundingSphere();
  mesh.castShadow = mesh.receiveShadow = true;
  scene.add(mesh);
}
