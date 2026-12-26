import * as THREE from 'three';

// Рисовка «комикс» в духе Borderlands: жирный контур, штриховка чернилами в тенях, тени ступеньками, сочный цвет. Заодно легче: без отражений и мелкого рельефа.
const pick = () => {
  const u = new URLSearchParams(location.search).get('style');
  if (u) return u === 'toon';
  try {
    return localStorage.getItem('rayon.style') === 'toon';
  } catch {
    return false;
  }
};
export const TOON = typeof location !== 'undefined' && pick();
export const setStyle = (v) => {
  try {
    localStorage.setItem('rayon.style', v);
  } catch { /* хранилища нет */ }
  setTimeout(() => location.reload(), 500);
};
if (TOON) {
  const C = THREE.ShaderChunk,
    sub = (k, a, b) => {
      if (!C[k].includes(a)) console.warn('рисовка: не нашла', k, a.slice(0, 40));
      C[k] = C[k].split(a).join(b);
    };
  const L = 'lights_physical_pars_fragment';
  let s = C[L];
  const cut = (name, body) => {
    const i = s.indexOf(`void ${name}(`), j = s.indexOf('{', i);
    let d = 0, e = j;
    do {
      if (s[e] === '{') d++;
      if (s[e] === '}') d--;
      e++;
    } while (d);
    s = s.slice(0, j) + `{${body}}` + s.slice(e);
  };
  cut(
    'RE_Direct_Physical',
    `
	float dotNL = dot( geometryNormal, directLight.direction ); float tn = .62 * smoothstep( .0, .07, dotNL ) + .3 * smoothstep( .5, .56, dotNL );
	vec3 irradiance = tn * directLight.color; reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
	float gl = 1. - material.roughness; if ( gl > .4 ) { float q = pow( saturate( dot( geometryNormal, normalize( directLight.direction + geometryViewDir ) ) ), mix( 14., 160., gl ) ); reflectedLight.directSpecular += directLight.color * step( .02, dotNL ) * smoothstep( .42, .52, q ) * gl * .16; }
	`,
  );
  cut(
    'RE_IndirectSpecular_Physical',
    `
	reflectedLight.indirectDiffuse += material.diffuseColor * irradiance * RECIPROCAL_PI; float gl = 1. - material.roughness;
	if ( gl > .55 ) { float f = pow( 1. - saturate( dot( geometryNormal, geometryViewDir ) ), 3. ); reflectedLight.indirectSpecular += radiance * mix( material.specularColor, vec3( 1. ), f * .5 ) * gl; }
	`,
  );
  C[L] = s;
  sub(
    'lights_fragment_maps',
    'radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );',
    'if ( material.roughness < .45 ) radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );',
  );
  C.lights_fragment_begin = C.lights_fragment_begin.replace(
    /\( directLight\.visible && receiveShadow \) \? (getShadow\( directionalShadowMap[^;]*?\)) : 1\.0;/,
    (m, g) => `( directLight.visible && receiveShadow ) ? smoothstep( .38, .5, ${g} ) : 1.0;`,
  );
  sub('normal_fragment_maps', 'mapN.xy *= normalScale;', 'mapN.xy *= normalScale * .3;');
  sub('map_fragment', 'texture2D( map, vMapUv )', 'texture2D( map, vMapUv, .7 )');
}
// кусок финального прохода: контур по глубине и цвет ступеньками
export const TOONPOST =
  `uniform sampler2D tZ; float zd(vec2 p) { float d = texture2D(tZ, p).r * 2. - 1.; return 2. * .06 * 900. / (900.06 - d * 899.94); }
float hz(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
uniform mat4 uIV; uniform vec2 uTn;
float jump(float a, float b, float z) { return smoothstep(.055, .12, (abs(a + b - 2. * z)) / z); }
float ink(vec2 v, vec2 uP) { float z = zd(v); if (z > 90.) return 0.; float w = max(uP.y, .0017) * (.75 + .5 * hz(floor(v * vec2(90., 60.)))) * mix(1.35, .7, smoothstep(2., 40., z)); vec2 e = vec2(w * uP.x / uP.y, w); float a = zd(v + vec2(e.x, 0.)), b = zd(v - vec2(e.x, 0.)), c = zd(v + vec2(0., e.y)), d = zd(v - vec2(0., e.y));
  float k = max(max(a, b), max(c, d)) - z, q = max(jump(a, b, z), jump(c, d, z)) * step(z * .02, k); if (q < .01) return 0.;
  vec2 f = e * 4.5; float n = 0.; for (int i = 0; i < 6; i++) { float t = float(i) * 1.047; float y = zd(v + vec2(cos(t), sin(t)) * f); n += step(.06, abs(y - z) / z) * (step(.06, abs(y - max(max(a, b), max(c, d))) / z) * .7 + .3); } // листва и трава рябят: там контур почти гасим
  return q * mix(1., .16, smoothstep(1.9, 3.4, n)) * (1. - smoothstep(35., 90., z)); }
vec3 flat4(sampler2D t, vec2 v, vec2 uP) { vec2 e = uP * max(1., .0011 / uP.y); vec3 best = vec3(0.); float bv = 1e9; for (int i = 0; i < 4; i++) { vec2 s = vec2(i < 2 ? 1. : -1., i == 0 || i == 2 ? 1. : -1.) * e; vec3 a = texture2D(t, v + s * .4).rgb, b = texture2D(t, v + s * vec2(2.4, .6)).rgb, c = texture2D(t, v + s * vec2(.6, 2.4)).rgb, d = texture2D(t, v + s * 2.1).rgb, m = (a + b + c + d) * .25; a -= m; b -= m; c -= m; d -= m; float q = dot(a, a) + dot(b, b) + dot(c, c) + dot(d, d); if (q < bv) { bv = q; best = m; } } return best; }
// штриховка лежит на самих вещах, а не на экране: берём точку мира по глубине
float hatch(vec2 v, float l) { float z = zd(v); if (z > 45. || l > .27) return 0.; vec3 w = (uIV * vec4((v * 2. - 1.) * uTn * z, -z, 1.)).xyz; float e = floor(log2(max(z, .6)) + .5), f = 34. * exp2(-e); vec3 q = w * f; float a = q.x + q.z * .8 + q.y * 1.1, b = q.x * .9 - q.z + q.y * .8, r = hz(floor(vec2(a, b * .16))), o = 1. - smoothstep(16., 45., z);
  float s1 = (1. - smoothstep(.1, .24, abs(fract(a) - .5))) * step(.25, r) * smoothstep(.27, .13, l), s2 = (1. - smoothstep(.08, .2, abs(fract(b) - .5))) * step(.4, hz(floor(vec2(b, a * .16)))) * smoothstep(.12, .05, l); return max(s1, s2) * o; }
vec3 comic(vec3 c) { float l = dot(c, vec3(.3, .59, .11)), n = 6., s = l * n, f = floor(s) + smoothstep(.3, .7, fract(s)); c *= mix(1., (f + .25) / (n * max(l, .02) + .25), .6); l = dot(c, vec3(.3, .59, .11)); c = mix(vec3(l), c, 1.34); return clamp((c - .5) * 1.08 + .575, 0., 1.); }`;
