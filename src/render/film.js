// Финальный проход: экспозиция, резкость, виньетка и зерно плёнки поверх готового кадра.
import { MOOD } from '../core/config.js';
import * as THREE from 'three';
import { TOON, TOONPOST } from './comic-style.js';

export function makeFilm({ cam, touch }) {
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: touch || TOON ? 2 : 4 });
  if (TOON) rt.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
  const post = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: {
      t: { value: rt.texture },
      uR: { value: new THREE.Vector2() },
      uT: { value: 0 },
      uE: { value: MOOD.exposure },
      uS: { value: MOOD.saturation },
      uG: { value: MOOD.grain },
      uP: { value: new THREE.Vector2(1, 1) },
      uK: { value: 0.4 },
      uA: { value: 0 },
      uB: { value: 1 },
      tZ: { value: rt.depthTexture },
      uIV: { value: cam.matrixWorld },
      uTn: { value: new THREE.Vector2(1, 1) },
    },
    vertexShader: 'varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `${
      TOON ? TOONPOST : ''
    }varying vec2 v; uniform sampler2D t; uniform vec2 uR; uniform vec2 uP; uniform float uT, uE, uS, uG, uK, uA, uB; float lu(vec3 c) { float l = dot(c, vec3(.3, .59, .11)) * uE; return l / (1. + l); }
    float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    float gr(vec2 p) { vec2 i = floor(p), f = fract(p); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); }
    void main() {
      vec2 d = v - .5; vec3 c = ${TOON && !touch ? 'flat4(t, v, uP)' : 'texture2D(t, v).rgb'};
      if (${TOON ? 'false' : 'uK > 0.'}) { // резкость: сравниваем точку с соседями
        vec3 A = texture2D(t, v + vec2(uP.x, 0.)).rgb, B = texture2D(t, v - vec2(uP.x, 0.)).rgb, C = texture2D(t, v + vec2(0., uP.y)).rgb, D = texture2D(t, v - vec2(0., uP.y)).rgb;
        float a = lu(c), m = (lu(A) + lu(B) + lu(C) + lu(D)) * .25; c *= clamp(1. + uK * 2.2 * (a - m) / max(a, .06), .55, 1.6); }
      if (uA > 0.) { float k = smoothstep(.12, .75, length(d)) * uA; vec3 q = c; for (int i = 1; i < 6; i++) q += texture2D(t, v - d * k * .018 * float(i)).rgb; c = q / 6.; c.r = mix(c.r, texture2D(t, v - d * k * .01).r, .5); c.b = mix(c.b, texture2D(t, v + d * k * .01).b, .5); }
      c *= uE * uB; c = c * (1. + c * .10) / (1. + c * .36);
      c = pow(clamp(c, 0., 1.), vec3(1. / 2.2));
      float l = dot(c, vec3(.3, .59, .11));
      c = mix(vec3(l), c, uS);
      c = mix(c, c * c * (3. - 2. * c), .42);
      c += mix(vec3(.006, .010, .013), vec3(-.004, -.002, .004), l);
      c *= 1. - ${MOOD.vignette.toFixed(2)} * smoothstep(.28, .95, length(d * vec2(1.05, 1.)) * 1.25);
      ${
      TOON
        ? 'float L0 = dot(c, vec3(.3, .59, .11)); c = comic(c); c *= 1. - hatch(v, L0) * .5; c = mix(c, vec3(.022, .018, .03), ink(v, uP) * .95); gl_FragColor = vec4(c, 1.); return;'
        : ''
    }
      vec2 g = v * uR / 1.35 + fract(uT * vec2(13.7, 7.9)) * 311.;
      c += (gr(g) + h(g * 1.7) * .5 - .75) * uG * (1.15 - l * .7);
      gl_FragColor = vec4(c, 1.); }`,
  });
  const pScene = new THREE.Scene(), pCam = new THREE.Camera();
  {
    const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), post);
    q.frustumCulled = false;
    pScene.add(q);
  }
  return { pCam, pScene, post, rt };
}
