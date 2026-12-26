import * as THREE from 'three';
import { S } from '../core/seasons.js';
import { LOOK, MOOD } from '../core/config.js';

// туман плотнее к верхним этажам: «низкое небо»
THREE.ShaderChunk.fog_vertex = `
#ifdef USE_FOG
  float fogY = cameraPosition.y + (mvPosition.xyz * mat3(viewMatrix)).y - rS;
  vFogDepth = length(mvPosition.xyz) * (1.0 + ${MOOD.lowCloud.toFixed(3)} * smoothstep(8.0, 34.0, fogY));
#endif`;

const VHEAD = `varying vec3 vW; varying vec3 vWN;\n`;
const VTAIL = `
  vW = cameraPosition + mvPosition.xyz * mat3(viewMatrix); vW.y -= rS;
  vWN = inverseTransformDirection(transformedNormal, viewMatrix);`;
const FHEAD = `
varying vec3 vW; varying vec3 vWN;
uniform sampler2D tN; uniform sampler2D tA; uniform sampler2D tB; uniform float uScale; uniform float uWin;
vec2 wuv() { vec3 a = abs(vWN); return a.y > .7 ? vW.xz : vec2(dot(vW.xz, normalize(vec2(-vWN.z, vWN.x) + 1e-5)), vW.y); }
vec3 bumpN(vec3 n, vec2 uv, float k) {
  vec3 m = texture2D(tB, uv).xyz * 2. - 1.;
  vec3 T = abs(vWN.y) > .7 ? vec3(1., 0., 0.) : normalize(vec3(-vWN.z, 0., vWN.x));
  vec3 B = abs(vWN.y) > .7 ? vec3(0., 0., 1.) : vec3(0., 1., 0.);
  return normalize(n + (viewMatrix * vec4(T * m.x + B * m.y, 0.)).xyz * k);
}`;

function patch(mat, uniforms, { vhead = '', vtail = '', fhead = '', color = '', rough = '', normal = '' }, key) {
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms, { uWin: S.win });
    s.vertexShader = VHEAD + vhead + '\n' +
      s.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>' + VTAIL + vtail);
    s.fragmentShader = FHEAD + fhead + '\n' + s.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + color)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + rough)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + normal);
  };
  mat.customProgramCacheKey = () => key;
  return mat;
}

export function makeMaterials(T) {
  const U = (set, scale) => ({
    tN: { value: T.noise },
    tA: { value: set.map },
    tB: { value: set.nrm },
    uScale: { value: scale },
  });
  const M = {};

  // ── фасад: крошка, швы, потёки ──
  const facade = (plaster) =>
    patch(new THREE.MeshStandardMaterial({ roughness: 1 }), {
      ...U(plaster ? T.concrete : T.pebble, plaster ? 2.6 : 1.25),
      uSeam: { value: new THREE.Color(LOOK.seam) },
      tRoughcast: { value: T.plaster || T.pebble.map },
    }, {
      vhead:
        'attribute vec2 aP; attribute vec2 aS; attribute vec4 aO; attribute float aRev; varying vec2 vP; varying vec2 vS; varying vec4 vO; varying float vRev; varying float vSeed;\n',
      vtail: `vP = aP; vS = aS; vO = aO; vRev = aRev;
      #ifdef USE_INSTANCING
        vSeed = fract(sin(dot(instanceMatrix[3].xyz, vec3(12.98, 78.23, 37.71))) * 4375.5);
      #endif`,
      fhead:
        'varying vec2 vP; varying vec2 vS; varying vec4 vO; varying float vRev; varying float vSeed; uniform vec3 uSeam; uniform sampler2D tRoughcast;',
      color: `
      vec2 uv = wuv();
      float n1 = texture2D(tN, uv * .035).r, n2 = texture2D(tN, uv * .21).g, n3 = texture2D(tN, uv * 1.1).b;
      vec3 base = texture2D(tA, uv / uScale + ${plaster ? '0.' : 'vSeed * vec2(7.31, 3.17)'}).rgb;
      ${plaster ? 'base = mix(vec3(.62), base, .45);' : 'base *= 1.12;'}
      base = mix(vec3(dot(base, vec3(.33))), base, .5);
      vec3 c = base * diffuseColor.rgb ${plaster ? '' : '* 2.3'};
      c *= mix(.74, 1.12, n1) * mix(.9, 1.06, n2);
      float st = texture2D(tN, vec2(uv.x * .9, uv.y * .035)).r;
      c *= 1. - ${plaster ? '.12' : '.26'} * smoothstep(.52, .86, st) * smoothstep(.35, .7, n1 + .1);
      if (vO.z > vO.x && vRev < .5) {
        float cx = min(abs(vP.x - vO.x), abs(vP.x - vO.z));
        float drip = smoothstep(vO.y + .02, vO.y - .04, vP.y) * smoothstep(.2, .0, cx + (n3 - .5) * .16) * smoothstep(-.4, vO.y, vP.y);
        c *= 1. - .34 * drip;
      }
      ${
        plaster ? '' : `
      vec2 e2 = min(vP, vS - vP);
      float e = min(e2.x, e2.y), fw = fwidth(e) * .7;
      float pat = smoothstep(.56, .66, texture2D(tN, uv * .16 + .37).g);
      float w = .036 + .034 * n3 * n2 + .05 * pat * smoothstep(.3, .6, n3);
      float seam = (1. - smoothstep(w, w + .018 + fw, e)) * (1. - vRev) * smoothstep(.02, .2, n2 + .1);
      vec3 putty = uSeam * mix(.72, 1.08, n3) * mix(.8, 1., n1);
      c = mix(c, putty, seam * .95);
      c *= 1. - .45 * (1. - smoothstep(.004, .012 + fw, e)) * (1. - vRev);`
      }
      c = mix(c, vec3(.44, .43, .41) * mix(.6, 1.1, n3), vRev * .85);
      c *= mix(.72, 1., smoothstep(.3, 3.4, vW.y));
      vec3 grit=texture2D(tRoughcast,uv*.45+vec2(vSeed*.65)).rgb;
      float wear=texture2D(tN,uv*vec2(.91,.065)).g;
      float splash=1.-smoothstep(.15,.55+n3*1.14,vW.y);
      c*=mix(vec3(1.),grit*2.50,.50);
      c*=1.-.24*smoothstep(.57,.86,wear)*n1;
      c*=mix(.67,1.,smoothstep(.23,3.8,vW.y));
      c=mix(c,c*vec3(.58,.52,.46),splash*(.4+.55*n2));
      if (vO.z>vO.x) {
        float e=clamp(min(min(vO.z-vP.x,vP.x-vO.x),min(vO.w-vP.y,vP.y-vO.y)),0.,1.);
        c*=1.-.26*smoothstep(.01,.12,e)*vRev;
      }
      diffuseColor.rgb = c;`,
      normal: `normal = bumpN(normal, wuv() / uScale + vSeed * vec2(7.31, 3.17), ${
        plaster ? '.3' : '.85'
      } * (1. - vRev));`,
    }, 'facade' + plaster);
  M.facade = facade(false);
  M.plaster = facade(true);

  // ── предметы: цвет вершин + грязь + снег сверху ──
  const prop = (
    {
      set = T.concrete,
      scale = 2.2,
      tex = 0.55,
      snow = 0,
      rough = 0.85,
      metal = 0,
      bump = 0.3,
      dirt = 0.5,
      salt = 0,
      warm = 0,
      side = THREE.FrontSide,
      key,
    },
  ) =>
    patch(
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, metalness: metal, side }),
      { ...U(set, scale), tS: { value: T.snow.map } },
      {
        fhead: 'uniform sampler2D tS;',
        color: `
        vec2 uv = wuv();
        float n1 = texture2D(tN, uv * .09).r, n3 = texture2D(tN, uv * .9).b;
        vec3 q = texture2D(tA, uv / uScale).rgb;
        diffuseColor.rgb *= mix(vec3(1.), q * 1.6, ${tex.toFixed(2)}) * mix(1. - ${
          dirt.toFixed(2)
        } * .5, 1.05, n1 * .6 + n3 * .4);
        ${warm ? 'diffuseColor.rgb *= vec3(.84, .79, .71);' : ''}
        float sn = 0.;
        ${
          salt
            ? `float sl = smoothstep(1.0, .15, vW.y + n3 * .5 - .25) * ${salt.toFixed(2)} * mix(.3, 1., uWin);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.30, .29, .275), sl);`
            : ''
        }
        ${
          snow
            ? `sn = smoothstep(.55, .8, vWN.y + (n3 - .5) * .5 + (n1 - .5) * .5) * ${snow.toFixed(2)} * uWin;
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(texture2D(tS, vW.xz * .27).rgb, texture2D(tS, vW.zx * .11).rgb, .5) * .95, sn);`
            : ''
        }`,
        rough: `roughnessFactor = mix(roughnessFactor, .95, sn); ${
          salt ? 'roughnessFactor = mix(roughnessFactor, .9, sl);' : ''
        }`,
        normal: `normal = bumpN(normal, wuv() / uScale, ${bump.toFixed(2)});`,
      },
      'prop' + key,
    );
  M.concrete = prop({ snow: 0.9, warm: 1, key: 'c' });
  M.prop = prop({ snow: 0.85, tex: 0.3, bump: 0.12, rough: 0.7, key: 'p' });
  M.bare = prop({ tex: 0.3, bump: 0.12, rough: 0.65, key: 'b' });
  M.brick = prop({ set: T.brick, scale: 1.05, tex: 0.9, snow: 0.8, bump: 0.5, key: 'br' });
  M.wood = prop({ snow: 0.55, tex: 0.5, bump: 0.35, key: 'w' });
  M.carDirty = prop({ snow: 1, salt: 0.85, tex: 0.05, bump: 0, rough: 0.35, dirt: 0.2, key: 'cd' });

  // ── стекло: комната за ним и отражение неба ──
  const glass = (frame) =>
    new THREE.ShaderMaterial({
      fog: true,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
        tR: { value: null },
        uSky: { value: new THREE.Color(MOOD.fogColor) },
      }]),
      vertexShader: `
      attribute float aTile; varying vec2 vU; varying vec3 vW; varying vec3 vWN; varying float vT; varying float vSeed;
      #include <common>
      #include <fog_pars_vertex>
      void main() {
        vU = uv; vT = aTile;
        vec4 lp = vec4(position, 1.), ln = vec4(normal, 0.);
        #ifdef USE_INSTANCING
          lp = instanceMatrix * lp; ln = instanceMatrix * ln;
          vSeed = fract(sin(dot(instanceMatrix[3].xyz, vec3(12.98, 78.23, 37.71))) * 4375.5);
        #endif
        vec4 wp = modelMatrix * lp; vW = wp.xyz; vWN = normalize((modelMatrix * ln).xyz);
        #ifdef USE_INSTANCING
          vec4 mvPosition = relV(wp, (modelMatrix * instanceMatrix[3]).xz);
        #else
          vec4 mvPosition = relV(wp);
        #endif
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
      fragmentShader: `
      uniform sampler2D tR; uniform vec3 uSky; varying vec2 vU; varying vec3 vW; varying vec3 vWN; varying float vT; varying float vSeed;
      #include <common>
      #include <fog_pars_fragment>
      void main() {
        vec2 t = vec2(mod(vT, 4.), floor(vT / 4. + .001));
        vec2 u = clamp(vU, .004, .996); if (vSeed > .5) u.x = 1. - u.x;
        vec2 uv = vec2((t.x + u.x) * .25, 1. - (t.y + 1. - u.y) * .25);
        vec3 c = texture2D(tR, uv).rgb * (.46 + .41*vSeed);
        vec2 rim=min(vU,1.-vU);
        float reveal=1.-smoothstep(.01,.068,min(rim.x,rim.y));
        c*=1.-.42*reveal;
        vec3 V = normalize(vW - cameraPosition), N = normalize(vWN + vec3(sin(vW.y * 2.3 + vSeed * 40.), cos(vW.x * 1.7 + vW.z * 1.7 + vSeed * 30.), 0.) * .018);
        vec3 R = reflect(V, N);
        float f = .07 + .93 * pow(1. - clamp(-dot(V, N), 0., 1.), 4.);
        float tree = smoothstep(.02, .34, R.y + sin(vW.x * 3. + vW.y * 5. + vSeed * 9.) * .04);
        c = mix(c, mix(vec3(.10, .105, .11), uSky, tree), clamp(f + .14 * tree + .05*reveal, 0., .86));
        ${
        frame
          ? `
        vec2 q = vec2(vU.x * 3., vU.y); float b = min(min(fract(q.x), 1. - fract(q.x)) * .7, min(q.y, 1. - q.y) * 1.45);
        c = mix(vec3(.5), c, smoothstep(.045, .06 + fwidth(b), b));`
          : ''
      }
        gl_FragColor = vec4(c, 1.);
        #include <fog_fragment>
      }`,
    });
  M.glass = glass(false);
  M.glass.uniforms.tR.value = T.rooms;
  M.glassFar = glass(true);
  M.glassFar.uniforms.tR.value = T.rooms;
  return M;
}
