import { S } from '../core/seasons.js';
import { cfg } from '../ui/settings.js';
// Финальный проход: экспозиция, резкость, виньетка и зерно плёнки поверх готового кадра.
import { MOOD } from '../core/config.js';
import * as THREE from 'three';
import { TOON, TOONPOST } from './comic-style.js';

export function makeFilm({ cam, touch, weak }) {
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: touch || TOON ? 2 : 4 });
  if (TOON || !weak) rt.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
  const optics = `// Reconstruct view-space offsets from the same depth buffer as the scene.
// Use the nearer slope on silhouettes, to avoid shadow outlines against the sky.
uniform sampler2D tZ;
uniform vec2 uTn;
uniform float uQuality, uPortrait;
float viewZ(vec2 uv) { return .06 / max(.000066667, 1. - texture2D(tZ,uv).r * .999933333); }
vec3 pointAt(vec2 uv) { return vec3((2.*uv-1.)*uTn,-1.)*viewZ(uv); }
vec3 tangentAt(vec3 p,vec2 uv,vec2 d) {
  vec3 a=p-pointAt(uv-d), b=pointAt(uv+d)-p;
  return abs(a.z)<abs(b.z)?a:b;
}
float contact(vec2 uv, float z, vec2 px) {
  if(z>62.||uQuality<.5)return 1.;
  vec3 p=vec3((uv*2.-1.)*uTn,-1.)*z;
  vec3 ng=cross(tangentAt(p,uv,vec2(px.x,0.)),tangentAt(p,uv,vec2(0.,px.y)));
  vec3 n=ng*inversesqrt(max(1.e-26,dot(ng,ng)));
  float r=min(.97,.032+z*.088);
  float rot=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2831853;
  vec2 axis=vec2(cos(rot),sin(rot));
  vec2 radius=min(r/(2.*uTn*z),vec2(.083));
  float count=uQuality<1.5?7.:15.;
  float occ=0.;
  for(int j=0;j<15;j++){
    if(float(j)>=count)break;
    float f=(float(j)+.8)/count;
    vec2 sampleAt=uv+axis*radius*(.045+.955*f*f);
    vec3 dp=pointAt(sampleAt)-p;
    float d2=dot(dp,dp)+.0000001;
    float a=clamp((dot(n,dp)-.00046*z)*inversesqrt(d2)-.075,0.,1.);
    occ+=a*(1.-smoothstep(.07,1.,d2/(r*r)));
    axis=mat2(-.73737,.67549,-.67549,-.73737)*axis;
  }
  return mix(clamp(1.-occ*(2.9/count),.32,1.),1.,smoothstep(26.,62.,z));
}
vec3 aperture(vec3 c, sampler2D sceneColor, vec2 uv, float z, vec2 px) {
  if(uQuality<1.5)return c;
  float k=smoothstep(3.,16.,z)*.29+uPortrait*smoothstep(2.4,8.,z)*.69;
  if(k<.02)return c;
  vec2 du=px*(.63+1.25*k)*min(1.6,.001/px.y);
  vec3 sum=vec3(0.);
  for(int j=0;j<6;j++){
    float a=float(j)*1.0472+.29;
    sum+=texture2D(sceneColor,uv+vec2(cos(a),sin(a))*du).rgb;
  }
  return mix(c,sum/6.,k*.84);
}
`;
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
      uPortrait: { value: 0 },
      uQuality: { value: weak ? 0 : touch ? 1 : 2 },
      uIV: { value: cam.matrixWorld },
      uTn: { value: new THREE.Vector2(1, 1) },
    },
    vertexShader: 'varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `${
      TOON ? TOONPOST : weak ? '' : optics
    }varying vec2 v; uniform sampler2D t; uniform vec2 uR; uniform vec2 uP; uniform float uT, uE, uS, uG, uK, uA, uB; float lu(vec3 c) { float l = dot(c, vec3(.3, .59, .11)) * uE; return l / (1. + l); }
    float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    float gr(vec2 p) { vec2 i = floor(p), f = fract(p); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); }
    void main() {
      vec2 d = v - .5; vec3 c = ${TOON && !touch ? 'flat4(t, v, uP)' : 'texture2D(t, v).rgb'};
      if (${TOON ? 'false' : 'uK > 0.'}) {
        vec3 A = texture2D(t, v + vec2(uP.x, 0.)).rgb, B = texture2D(t, v - vec2(uP.x, 0.)).rgb, C = texture2D(t, v + vec2(0., uP.y)).rgb, D = texture2D(t, v - vec2(0., uP.y)).rgb;
        float a = lu(c), m = (lu(A) + lu(B) + lu(C) + lu(D)) * .25; c *= clamp(1. + uK * 1.44 * (a - m) / max(a, .06), .55, 1.6); }
      if (uA > 0.) { float k = smoothstep(.12, .75, length(d)) * uA; vec3 q = c; for (int i = 1; i < 6; i++) q += texture2D(t, v - d * k * .018 * float(i)).rgb; c = q / 6.; c.r = mix(c.r, texture2D(t, v - d * k * .01).r, .5); c.b = mix(c.b, texture2D(t, v + d * k * .01).b, .5); }
      ${
      TOON || weak ? '' : `
      float depth=viewZ(v);
      c=aperture(c,t,v,depth,uP);
      float ao=contact(v,depth,uP);
      c*=mix(vec3(ao),vec3(1.),vec3(.025,.05,.11));`
    }
      c *= uE * uB;
      c=c*(1.+c*.095)/(1.+c*.42);
      c = pow(clamp(c, 0., 1.), vec3(1. / 2.2));
      float l = dot(c, vec3(.3, .59, .11));
      c = mix(vec3(l), c, uS);
      c = mix(c, c * c * (3. - 2. * c), .38);
      ${
      TOON ? '' : `c = c*vec3(1.016,1.005,.993) + vec3(.005,.009,.017)*(1. - l);
      c = min(c, .80 + .20*(1. - exp(-max(c-.80,0.)*5.6)));`
    }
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
  function expose({ dt, t, ins, dread, flashK, closeUp, display }) {
    const e = post.uniforms.uE;
    e.value +=
      (S.q.exposure * (ins ? (S.q.win ? 1.55 : 1.4) : 1) * (1 - 0.42 * dread) - e.value) * Math.min(1, dt * 1.6) +
      flashK * dt * 14;
    post.uniforms.uT.value = Math.floor(t * 24) / 24;
    const k = Math.tan((cam.fov * Math.PI) / 360);
    post.uniforms.uTn.value.set(k * cam.aspect, k);
    const reduced = cfg.auto ? display.tier >= 2 || (!closeUp && display.ratio < 1) : cfg.res < 85;
    post.uniforms.uQuality.value = weak ? 0 : touch || reduced ? 1 : 2;
    const lens = post.uniforms.uPortrait;
    lens.value += ((closeUp ? 1 : 0) - lens.value) * (1 - Math.exp(-dt * 5.5));
  }
  return { pCam, pScene, post, rt, expose };
}
