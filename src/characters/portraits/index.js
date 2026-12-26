import * as T from 'three';
import { canvas, clamp, lerp, merge, rng, smooth, tex } from '../../core/utils.js';
import { asset } from '../../core/assets.js';
import { FACES } from '../cast.js';
import { headGeometry } from '../residents.js';
import { att, gauss, loadProfiles, sculpt } from './mesh.js';
const bySeed = {
  11: 6,
  12: 0,
  13: 5,
  14: 7,
  15: 3,
  16: 1,
  17: 2,
  18: 8,
  19: 4,
  20: 15,
  31: 9,
  41: 10,
  42: 11,
  43: 12,
  44: 13,
  45: 14,
  46: 16,
};
const photos = [], fabric = [];
function bitmap(src, n) {
  const im = new Image();
  im.src = asset('portraits/' + src + '.webp');
  return im.decode().then(() => {
    if (n < 2) {
      photos[n] = tex(im, { repeat: false, aniso: 4 });
      return;
    }
    for (let j = 0; j < 4; j++) {
      const w = im.width / 2 | 0, h = im.height / 2 | 0, [c, g] = canvas(512);
      g.drawImage(im, w * (j % 2) + 3, h * (j >> 1) + 3, w - 6, h - 6, 0, 0, 512, 512);
      fabric[j] = tex(c, { aniso: 4 });
      fabric[j].wrapS = fabric[j].wrapT = T.MirroredRepeatWrapping;
    }
  });
}

let loaded = false;
export const portraitsReady = Promise.all([
  loadProfiles(),
  bitmap('neighbours', 0),
  bitmap('crowd', 1),
  bitmap('textiles', 2),
]).then(() => {
  loaded = true;
}).catch((e) => console.warn('Используем резервные лица', e));
const skinHead = `uniform sampler2D uClean; varying vec4 vAltUv; varying vec3 vFeature; varying vec3 vHead;
    uniform vec3 uBaseTone, uHair; uniform vec2 uPupil, uScaleUV; uniform float uScalp, uBeard, uNativeHair;`;
const skinLayer = `
    vec3 local = vHead * 1000.;
    float side = abs(local.x);
    if(vFeature.x > 2.5) {
      // Inner cheeks with a narrow, curved line of visible incisor enamel.
      float edge = sin(3.14159*vFeature.z);
      float teeth = smoothstep(.16,.29,edge)*smoothstep(.0,.08,vFeature.y)*(1.-smoothstep(.22,.29,vFeature.y));
      float tooth = .7+.3*smoothstep(0.,.20,abs(fract(vFeature.z*6.4+.5)-.5));
      diffuseColor.rgb=mix(vec3(.029,.006,.007),vec3(.30,.247,.202)*tooth,teeth);
    } else if(vFeature.x > 1.5) {
      vec2 uvEye=vMapUv-uPupil*uScaleUV;
      vec3 cornea = texture2D(map,uvEye).rgb;
      float aperture = sin(3.14159*vFeature.z);
      float margin = (1.-smoothstep(.03,.24,vFeature.y))*.42+smoothstep(.83,1.,vFeature.y)*.17;
      vec2 at = vec2((vFeature.z-.5)*2., (vFeature.y-.5)*.8)-uPupil*vec2(.068,-.078);
      vec2 spec = at + vec2(.15,.16);
      float sky = exp(-dot(spec,spec)*226.);
      diffuseColor.rgb = cornea*(.89-.20*(1.-aperture)-margin)+vec3(.002,.003,.004)*aperture;
      diffuseColor.rgb += vec3(.25,.26,.27)*sky;
      vec2 iris=at*vec2(1.,.75);
      float rim=length(iris);
      diffuseColor.rgb*=.42+.58*smoothstep(.15,.24,rim);
      diffuseColor.rgb+=vec3(.16,.17,.18)*exp(-dot(spec,spec)*198.);
    } else {
      vec3 skin=mix(uBaseTone, diffuseColor.rgb*1.10, vFeature.x);
      float chin=mix(.68,1.,smoothstep(3.,34.,local.y));
      float edge=1.-.19*smoothstep(62.,81.,side);
      float noise=fract(52.982 * fract(dot(floor(local.xy*2.9+local.z*.9),vec2(.06711056,.00583715))));
      float hairLine=178.-25.*smoothstep(44.,77.,side)-85.*(1.-smoothstep(-52.,39.,local.z));
      float hairWeight=uScalp*smoothstep(hairLine-5.,hairLine+12.,local.y+noise*5.);
      skin=mix(skin,uHair*(.39+.65*noise),hairWeight*(1.-vFeature.x*.97));
      float beard = (1.-smoothstep(43.,55.,local.y-.46*side)) * smoothstep(13.,52.,local.z);
      beard *= smoothstep(0.,1.,length(vec2(local.x/20.,(local.y-44.)/8.))-.75);
      if(uBeard>.5){
        float moustache = 1.-smoothstep(.6,1.08,length(vec2(local.x/29.,(local.y-56.+side*.17)/9.)));
        float removeHair=max(beard,moustache)*uNativeHair*vFeature.x;
        vec3 bare=mix(uBaseTone*(.92+.11*noise), texture2D(uClean,vAltUv.xy).rgb*diffuse,.78);
        vec3 textureBeard=texture2D(uClean,vAltUv.zw).rgb;
        float upperLip=(1.-smoothstep(.72,1.1,length(vec2(local.x/25.,(local.y-56.+side*.13)/12.))));
        removeHair=max(removeHair,upperLip*uNativeHair);
        skin=mix(skin,bare,removeHair*.87);
        float stubble = uBeard<1.5||uBeard>3.5?0.:(uBeard<2.5?.47:.99);
        float wisps=max(beard*stubble,max(upperLip,moustache)*(uBeard>2.5?.98:stubble));
        if(uBeard>2.5)skin=mix(skin,textureBeard*(.4+uHair*2.7),wisps*.79);
        float fibre = fract(sin(dot(floor(local.xy*vec2(4.5,1.55)),vec2(19.2,87.7)))*2546.);
        skin=mix(skin,uHair*(.36+.56*fibre),wisps*(.33+.36*noise));
      }
      diffuseColor.rgb=skin*edge*chin*vFeature.y;
    }`;
function material(o, f, id, pupil) {
  const base = FACES.find((q) => q.seed === f.seed), tint = new T.Color(f.skin);
  const tone = new T.Color(base.skin),
    ratio = new T.Color(tint.r / tone.r, tint.g / tone.g, tint.b / tone.b),
    img = photos[id < 6 ? 0 : 1];
  const m = new T.MeshStandardMaterial({
    map: img,
    color: ratio,
    roughness: .74,
    envMapIntensity: 1,
    side: T.DoubleSide,
  });
  // Millimetres to texture coordinates, separately measured for both sheets.
  const d = id < 6 ? 2.10 : 1.43;
  const eyeShift = new T.Vector2(d / (id < 6 ? 1536 : 1448), d / (id < 6 ? 1024 : 1086));
  m.onBeforeCompile = function (s) {
    Object.assign(s.uniforms, {
      uBaseTone: { value: tint.clone().multiplyScalar(.72) },
      uHair: { value: new T.Color(f.hair) },
      uClean: { value: photos[1] },
      uPupil: { value: this === m ? pupil : new T.Vector2() },
      uScaleUV: { value: eyeShift },
      uBeard: { value: f.groom || 0 },
      uNativeHair: { value: base.stache || base.beard ? 1 : 0 },
      uScalp: { value: f.bald > .85 ? 0 : 1 },
    });
    s.vertexShader =
      'attribute vec4 altUv; varying vec4 vAltUv; attribute vec3 feature; varying vec3 vFeature; varying vec3 vHead;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvAltUv=altUv; vFeature=feature; vHead=position;',
      );
    s.fragmentShader = skinHead + '\n' + s.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + skinLayer)
      .replace(
        '#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\nroughnessFactor = vFeature.x>1.5&&vFeature.x<2.5?.42:.79;',
      )
      .replace(
        '#include <opaque_fragment>',
        `
          if(vFeature.x<1.5) {
            float wrap=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),2.);
            outgoingLight+=vec3(.15,.054,.03)*diffuseColor.rgb*(.55+wrap);
          }
          #include <opaque_fragment>`,
      );
  };
  return m;
}
function patchGrid(nx, ny, position) {
  const p = [], uv = [], idx = [];
  for (let i = 0; i <= ny; i++) {
    for (let j = 0; j <= nx; j++) {
      const u = j / nx, v = i / ny, q = position(u, v);
      p.push(q[0] * .001, q[1] * .001, q[2] * .001);
      uv.push(q[3] ?? u, q[4] ?? v);
      if (i && j) {
        const n = i * (nx + 1) + j;
        idx.push(n - nx - 2, n - nx - 1, n - 1, n - 1, n - nx - 1, n);
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', att(p, 3));
  g.setAttribute('uv', att(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
const styles = new Map();
function dress(id, o, f, scarf) {
  const key = scarf ? 'tie' + id + o.hc : 'knit' + o.hc;
  if (styles.has(key)) return styles.get(key);
  const cloth = fabric[scarf ? (id === 0 ? 0 : 1) : 2];
  let col = scarf ? new T.Color(1.17, 1.14, 1.12) : new T.Color(o.hc).multiplyScalar(15);
  if (!scarf) col.addScalar(.23);
  const mat = new T.MeshStandardMaterial({
    map: cloth,
    color: col,
    bumpMap: cloth,
    bumpScale: .21,
    roughness: .94,
    side: T.DoubleSide,
  });
  const pieces = [];
  if (scarf) {
    // Cut on the bias. A rolled border frames the temples before opening over the shoulders.
    const narrow = id === 1, bias = narrow ? -1 : 1, W = narrow ? 70 : 79;
    pieces.push(patchGrid(80, 24, (u, v) => {
      let a = (u - .5) * Math.PI * 2, x = Math.sin(a), c = Math.cos(a), b = Math.abs(a);
      const fold = Math.sin(a * 13 + 2 * v) + Math.cos(a * 8 + v) * .7 + Math.sin(a * 24 - v * 7) * .4;
      const low = smooth(1.02, 2.50, b), plait = smooth(1.49, 2.83, b), roll = Math.sin(Math.min(1, v * 6) * Math.PI);
      const turn = v * Math.PI * .91, gain = Math.sin(turn);
      const innerH = 88 + c * (c < 0 ? 95 : 97);
      const outH = 89 + c * (c < 0 ? 158 : 155) + fold * 2;
      const Y = lerp(innerH, outH, Math.min(1, 1.25 * gain)) + (v > .5 ? 22 * low * (v - .5) : 0) + x * bias * 5 -
        11 * c * c * gain;
      const innerW = W * (1 - .12 * plait);
      const spread = (narrow ? 20 : 21) + low * (narrow ? 24 : 31) + 12 * smooth(.28, .99, c);

      const X = x * (innerW + gain * spread + roll * 4 + fold * (1.9 + 3 * low)) * (1 - smooth(.62, 1, v) * .94) +
        bias * low * 7 * gain;
      const front = 99 - 55 * x * x + low * 14 + plait * 6 + fold * 1.8;
      const Z = lerp(front, -125 + 33 * low, (1 - Math.cos(v * Math.PI)) * .5) + roll * 5 +
        gain * fold * (3 + 2 * low) - gain * 19 * Math.max(0, c);
      return [X, Y, Z, u * 2.8 + .23 * Math.sin(a), v * 1.25 + .08 * c];
    }));
    pieces.push(new T.SphereGeometry(.027, 18, 12).scale(1.15, .88, .84).translate(.007 * bias, -.011, .111));
    for (const s of [-1, 1]) {
      pieces.push(patchGrid(10, 12, (u, v) => {
        const w = u * 2 - 1;
        return [
          bias * 4 + s * (7 + v * (narrow ? 26 : 44)) + w * (15 + v * 12),
          -14 - v * (narrow ? 132 : 94) + w * (4 + v * s * 16) + v * s * 12,
          108 + v * 72 + Math.sin(v * 4) * 19 - 11 * w * w + Math.sin(u * 11 + v * 3) * 6 + s * 4,
          u * .23,
          v * .64,
        ];
      }));
    }
  } else {
    pieces.push(patchGrid(64, 24, (u, v) => {
      const a = u * Math.PI * 2,
        t = Math.max(0, (v - .28) / .72),
        wave = Math.sin(a * 11 + v * 3) + .55 * Math.cos(21 * a - 2 * v);
      const seam = 4 * smooth(.0, .044, v) - 6 * smooth(.25, .29, v) + wave * (.76 + 2 * t);
      const taper = Math.cos(t * Math.PI * .5), k = taper ** .65;
      return [
        (85 + seam) * k * Math.sin(a) + t * t * 3,
        136 + v * 108 + Math.sin(v * 3.14) * 8 + (12 * Math.cos(a) - 4 * Math.sin(a * 2) + t * wave * 2) * k,
        (108 + seam) * k * Math.cos(a) - 5 - 12 * t * t,
        u * 3,
        v * .94,
      ];
    }));
  }
  const result = { geo: merge(pieces), mat };
  styles.set(key, result);
  return result;
}
// Swept grey wisps are narrow tapered strips following the hairline, anchored under the hem.
function fringe(id) {
  const key = 'temples-' + id;
  if (styles.has(key)) return styles.get(key);
  const r = rng(4763 + id), P = [], C = [], idx = [];
  for (const sign of [-1, 1]) {
    for (let i = 0; i < 320; i++) {
      const t0 = r.range(-.13, .91), end = Math.min(1.34, t0 + r.range(.23, .66));
      const fly = i % 17 === 0, depth = r.range(-1, 4), thick = r.range(.23, .48), h = r.range(-5, 7);
      const grey = r.range(.16, .39) * (id === 0 ? 1 : .46);
      for (let j = 0; j <= 8; j++) {
        const t = j / 8, a = lerp(t0, end, t), s = Math.sin(a * 1.25), w = thick * (1 - .83 * t);
        const x = sign * (s * (id === 0 ? 74 : 69) + h * .27),
          y = 168 + 14 * Math.sin(t * 3) - 60 * a * a + h + sign * 3;
        const z = 91 - 39 * s * s + depth + Math.sin(t * 3) * (fly ? 12 : 3);
        const n = P.length / 3, l = grey * (.50 + .34 * Math.sin(3 * t));
        for (const k of [-1, 1]) {
          P.push((x + k * s * w) * .001, (y + k * w) * .001, (z + k * w) * .001);
          C.push(l * 1.05, l, l * .90);
        }
        if (j) idx.push(n - 2, n - 1, n, n - 1, n + 1, n);
      }
    }
  }
  const geo = new T.BufferGeometry();
  geo.setIndex(idx);
  geo.setAttribute('position', att(P, 3));
  geo.setAttribute('color', att(C, 3));
  geo.computeVertexNormals();
  const result = { geo, mat: new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }) };
  styles.set(key, result);
  return result;
}

// Swept shell, antihelix, recessed concha and soft attached lobe.
function auricles(id, f) {
  const key = 'ears' + id + f.skin;
  if (styles.has(key)) return styles.get(key);
  const tone = new T.Color(f.skin), yaw = .49 + (f.ear || 0) * .17, base = sculpt(id).ear;
  const lobes = [];
  for (const dir of [-1, 1]) {
    const colors = [];
    const g = patchGrid(30, 13, (u, v) => {
      const theta = u * Math.PI * 2, x = Math.sin(theta), y = Math.cos(theta);
      const t = Math.sin(v * Math.PI * .79), outline = t * (.84 + .16 * y);
      const radial = x * outline, height = y * t;
      const edge = gauss(t - .88, v - .44, .15, .25), pinna = gauss(radial - .12, height - .12, .17, .62);
      const hole = gauss(radial + .20, height + .14, .37, .31);
      const bump = 3.2 * edge + 3.1 * pinna - 5.8 * hole + 3.3 * gauss(radial + .55, height + .21, .3, .28);
      const flank = 6.2 * Math.cos(v * Math.PI) + bump, outside = radial * 18 + height * 4.2;
      const sx = base + 1 + outside * Math.sin(yaw) + flank * Math.cos(yaw);
      const sy = 101 + height * 31;
      const sz = 4 - outside * Math.cos(yaw) + flank * Math.sin(yaw);
      const intensity = .61 + .13 * edge + .095 * height - .39 * hole + .12 * pinna;
      colors.push(tone.r * intensity * 1.04, tone.g * intensity * .78, tone.b * intensity * .78);
      return [dir * sx, sy, sz];
    });
    g.setAttribute('color', att(colors, 3));
    lobes.push(g);
  }
  const result = {
    geo: merge(lobes),
    mat: new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: .71 }),
  };
  styles.set(key, result);
  return result;
}

export function throat(body, f) {
  const key = 'collar' + f.skin + f.m;
  if (!styles.has(key)) {
    const w = f.m ? 1 : .87;
    const geo = patchGrid(44, 14, (u, v) => {
      const a = u * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), front = Math.max(0, c);
      const base = (1 - v) ** 3, band = gauss(Math.abs(s) - .33 - v * .50, v - .53, .14, .48);
      const radius = w * (59 + 25 * base + 5 * Math.sin(v * 4 + 3) + band * 3);
      const adam = f.m * gauss(s, v - .56, .26, .085) * front;
      return [s * radius, 350 + v * 201 + (1 - front) * 12, c * (radius * .91 + 6 * adam) - 6 - 15 * v + base * 2];
    });
    const p = geo.attributes.position, col = new T.Color(f.skin), colors = [];
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i), x = p.getX(i), z = p.getZ(i);
      const tone = (.47 + .27 * smooth(.37, .45, y)) * (1 - .45 * smooth(.45, .54, y)) *
        (1 - .23 * gauss(Math.abs(x) - .025, y - .458, .008, .022));
      colors.push(col.r * tone, col.g * tone * .92, col.b * tone * .94);
    }
    geo.setAttribute('color', att(colors, 3));
    styles.set(key, {
      geo,
      mat: new T.MeshStandardMaterial({ vertexColors: true, roughness: .84, side: T.DoubleSide }),
    });
  }
  const q = styles.get(key);
  body.add(new T.Mesh(q.geo, q.mat));
}

export function attach(head, detailMat, o, hat, locks, offset, lite) {
  if (!loaded || o.mask || o.undead) return false;
  const f = FACES[o.face], id = bySeed[f.seed] ?? 17, shape = sculpt(id), gl = new T.Vector2();
  const m = material(o, f, id, gl), face = new T.Mesh(shape.geo, m);
  const group = new T.Group();
  group.position.y = offset - (hat === 'scarf' ? .009 : .019);
  head.add(group);
  group.add(face);
  const scale = hat === 'scarf' ? 1.135 : o.kid ? 1 : 1.045;
  group.scale.setScalar(scale);
  const kerchief = hat === 'scarf', beanie = hat === 'beanie';
  if (kerchief || beanie) {
    const kit = dress(id, o, f, kerchief);
    group.add(new T.Mesh(kit.geo, kit.mat));
    if (kerchief) {
      const wisps = fringe(id);
      const wispsMesh = new T.Mesh(wisps.geo, wisps.mat);
      group.add(wispsMesh);
      face.userData.hairLodIndex = group.children.indexOf(wispsMesh);
    }
  }
  let trim = null;
  if (!kerchief) {
    trim = headGeometry(o.face, 0, { hat: beanie ? 'bald' : hat, locks, neck: false, lite, trim: true });
    if (trim) {
      const mesh = new T.Mesh(trim, detailMat());
      if (hat === 'none') mesh.scale.set(1.036, .991, 1.035);
      group.add(mesh);
    }
    const ears = auricles(id, f);
    group.add(new T.Mesh(ears.geo, ears.mat));
  }
  // Facial meshes have their own LOD, independent of automatic body simplification.
  face.userData.portrait = true;
  const morph = face.morphTargetInfluences;
  const wisps = group.children[face.userData.hairLodIndex];
  const r = rng(387 * f.seed + Math.floor(Math.random() * 1e5)), phase = r() * 7;
  let blink = 1.1 + r() * 3, flit = r(), sx = 0, sy = 0;
  const portrait = {
    face,
    update(dt, t, horizontal, vertical, dist, spoken, listen) {
      if (wisps) wisps.visible = dist < 6;
      if (dist > (face.geometry === shape.far ? 13 : 15)) {
        if (face.geometry !== shape.far) {
          morph.fill(0);
          gl.set(0, 0);
          face.geometry = shape.far;
        }
        return;
      }
      face.geometry = shape.geo;
      blink -= dt;
      if (blink < -.17) blink = 1.9 + r() * 4.25 + (listen ? .8 : 0);
      const shut = blink < 0 ? smooth(0, .055, -blink) * smooth(.17, .067, -blink) : 0;
      if ((flit -= dt) <= 0) {
        flit = .30 + r() * 1.75;
        sx = (r() - .5) * (listen ? .53 : 1.55);
        sy = (r() - .5) * .51;
      }
      const gazeRate = 1 - Math.exp(-dt * 29);
      gl.x += (clamp(horizontal * 11.4 + sx, -3.3, 3.3) - gl.x) * gazeRate;
      gl.y += (clamp(-vertical * 11.4 + sy, -2.05, 2.25) - gl.y) * gazeRate;
      const voice = spoken && spoken.left > 0;
      let open = 0, purse = 0, expression = 0;
      if (voice) {
        const k = spoken.duration - spoken.left, n = Math.floor(k * spoken.text.length / spoken.duration);
        const sound = spoken.text[n] || '';
        const syllable = .5 + .5 * Math.sin(k * 27 + phase);
        open = /[бмпфв\s,.!?:]/i.test(sound)
          ? .035
          : /[аоеёиыэюуя]/i.test(sound)
          ? .6 + syllable * .36
          : .16 + syllable * .22;
        purse = /[оуёюшч]/i.test(sound) ? .82 : .05;
        expression = .36 + .23 * Math.cos(k * 9);
      }
      const move = (i, v, speed) => {
        morph[i] += (v - morph[i]) * (1 - Math.exp(-dt * speed));
      };
      morph[0] = shut;
      move(1, open, 19);
      move(2, voice ? (id === 0 ? .75 : .22) : id === 0 && listen ? .25 : .02, 6);
      move(3, expression + (listen ? .12 : .07) * Math.sin(t * 1.6 + phase), 6);
      move(4, purse, 15);
    },
    free() {
      trim?.dispose();
      m.dispose();
    },
  };
  head.portrait = portrait;
  return true;
}
// Letter timing fills in between optional speech-synthesis events. Mouth rests between utterances.
export function speak(actor, text, seconds) {
  if (!actor?.head) return;
  const duration = seconds || clamp(text.length * .073, .54, 9);
  actor.speech = { left: duration, duration, text };
}
