import * as THREE from 'three';
import { EXTRA } from '../core/config.js';
import { S } from '../core/seasons.js';
import { TOON } from '../render/comic-style.js';

// Двор в лужах берём из той же карты, что и для машин. Ею владеет код съёмки двора.
export function pavementMaterial(scene, T, mask, aux, lite, half) {
  const mat = new THREE.MeshStandardMaterial({ roughness: 1 });
  const probe = TOON || lite ? null : {
    tYard: { value: scene.environment },
    uYard: { value: new THREE.Vector3() },
  };
  // При смене сезона до новой съёмки отражается небо. Повторный выбор того же сезона
  // при запуске игры не должен затереть уже полученную карту двора.
  if (probe) {
    let season = S.k;
    S.on((_, key) => {
      if (key !== season) probe.tYard.value = scene.environment;
      season = key;
    });
  }
  function reflection(texture, position) {
    if (!probe) return;
    probe.tYard.value = texture || scene.environment;
    if (position) probe.uYard.value.copy(position);
  }
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, probe, {
      tM: { value: mask },
      tX: { value: aux },
      tN: { value: T.noise },
      tS: { value: T.snow.map },
      tSn: { value: T.snow.nrm },
      tG: { value: T.grass.map },
      tGn: { value: T.grass.nrm },
      tAs: { value: T.asphalt.map },
      tAn: { value: T.asphalt.nrm },
      tD: { value: T.wear },
      tP: { value: T.paver },
      tL: { value: T.lawn },
      uWin: S.win,
      uGreen: S.green,
      uTint: S.tint,
      uFall: S.fall,
      uBloom: S.bloom,
    });
    s.vertexShader = `
      attribute vec2 aSt;
      uniform float uWin;
      uniform sampler2D tX;
      varying float vSt, vRidge;
      varying vec3 vW;
    ` + s.vertexShader
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vSt = aSt.x;
        float thaw = textureLod(tX, position.xz / ${half * 2}. + .5, 0.).g;
        vRidge = aSt.y * .137 * uWin * (1. - smoothstep(.12, .68, thaw));
        transformed.y += vRidge;
        if (aSt.x < 0.) transformed.y -= .16 * smoothstep(.20, .58, thaw);
        vW = transformed;`,
      )
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
        objectNormal = normalize(objectNormal + vec3(eAt(position.xz - vec2(.7, 0.)) - eAt(position.xz + vec2(.7, 0.)), 0., eAt(position.xz - vec2(0., .7)) - eAt(position.xz + vec2(0., .7))) / 1.4);`,
      );
    s.fragmentShader = `
      varying vec3 vW;
      varying float vSt, vRidge;
      uniform highp sampler2D tE;
      uniform sampler2D tM, tX, tN, tS, tSn, tG, tGn, tAs, tAn, tD, tP, tL;
      uniform float uWin, uGreen, uFall, uBloom;
      uniform vec3 uTint;
      ${probe ? 'uniform sampler2D tYard; uniform vec3 uYard;' : ''}
      #define TG(t, k) textureGrad(t, w * (k), dwx * (k), dwy * (k))
      #define TR(t, r, k) textureGrad(t, r * w * (k), r * dwx * (k), r * dwy * (k))
      vec2 surfaceSlope(float h, vec2 dx, vec2 dy) {
        float det = dx.x * dy.y - dx.y * dy.x;
        vec2 g = vec2(dFdx(h), dFdy(h));
        vec2 slope = vec2(dy.y * g.x - dx.y * g.y, dx.x * g.y - dy.x * g.x);
        return clamp(slope * sign(det) / max(abs(det), 1.e-9), vec2(-.66), vec2(.66));
      }
    ` + s.fragmentShader
      .replace(
        '#include <color_fragment>',
        `
        if (texture2D(tE, vW.xz / 620. + .5).g < 0.) discard;
        vec2 w = vW.xz, dwx = dFdx(w), dwy = dFdy(w), mu = (w + ${half}.) / ${half * 2}.;
        vec3 m = texture2D(tM, mu).rgb, ax = texture2D(tX, mu).rgb;
        vec3 spread = textureLod(tM, mu, 2.45).rgb;
        vec4 grains = texture2D(tN, w * 1.56);
        float n0 = texture2D(tN, w * .011).r, n1 = texture2D(tN, w * .06).g, n2 = texture2D(tN, w * .31).b, n3 = grains.a;
        float jag = ((n2 - .5) * .55 + (n3 - .5) * .36 + (grains.b - .5) * .25) * mix(.18, 1., uWin);
        float road = smoothstep(.55, .86, m.r + jag * .55);
        float walk = smoothstep(.13, .39, m.g + jag * .33);
        // Мелкий сток воды в зазоре между контурами дороги и тротуара.
        float gutter = smoothstep(.025, .17, spread.r - spread.g) * smoothstep(.012, .106, spread.g);
        float route = max(max(road, walk), gutter * (.81 + .19 * smoothstep(.2, .63, n2 + jag)));
        float shoulder = 1. - smoothstep(.22, .93, max(spread.r, spread.g * 1.56));
        float rut = smoothstep(.08, .68, m.b + jag * .38 + (n1 - .5) * .16) * road;
        mat2 ro = mat2(.8, .6, -.6, .8);
        mat2 along = mat2(.948683, .316228, -.316228, .948683);
        vec3 snow = vec3(.64);
        vec4 ice = vec4(.5, .5, 1., .5);
        float printH = 0.;
        if (uWin > 0.) {
          float swapK = smoothstep(.28, .76, n1);
          snow = mix(TG(tS, 1. / 3.8).rgb, TR(tS, ro, 1. / 5.9).rgb, swapK);
          ice = TG(tSn, 1. / 3.8);
          ${
          lite ? '' : `vec4 crust = TR(tSn, ro, 1. / 5.9);
          crust.xy = (crust.xy - .5) * ro + .5;
          ice = mix(ice, crust, swapK);`
        }
          snow *= mix(.79, 1.03, n0) * mix(.88, 1.04, n1);
          vec2 nearby = textureLod(tM, mu, 4.).rg;
          float traffic = smoothstep(.016, .217, max(nearby.r, nearby.g) + ax.g * .12);
          printH = (TR(tAn, along, 1. / 8.).a - .502) * 2. * traffic * (1. - rut);
        }
        vec3 gr = texture2D(tG, w / 2.3).rgb * mix(.7, 1.25, n1);
        gr = mix(gr, gr * vec3(.72, .60, .48), ax.b * .7);
        if (uGreen > 0.) { vec3 g1 = texture2D(tL, w / 1.9).rgb, g2 = texture2D(tL, ro * w / 3.7).rgb; vec3 lv = mix(g1, g2, smoothstep(.35, .65, n2)) * uTint * 1.62 * mix(.72, 1.16, n0) * mix(.8, 1.12, n1); lv = mix(vec3(dot(lv, vec3(.3, .55, .15))) * vec3(1.06, 1., .72), lv, .7); lv = mix(lv, lv * vec3(1.32, 1.1, .8), smoothstep(.5, .72, n0 * .45 + n2 * .55) * .6);
          float worn = smoothstep(.60, .74, n1 * .6 + n2 * .4); lv = mix(lv, gr * vec3(1.15, 1.02, .85), worn * .55);
          gr = mix(gr, lv, uGreen * mix(1., .6, ax.b) * smoothstep(.10, .32, n1 * .55 + n2 * .45)); }
        float fl = smoothstep(.72, .80, n3 * .55 + n2 * .45) * uBloom * (1. - ax.b) * smoothstep(.45, .6, n1); vec2 cell = floor(w * 7.); float hs = fract(sin(dot(cell, vec2(12.98, 78.23))) * 4375.5); gr = mix(gr, mix(vec3(.75, .62, .08), vec3(.7, .7, .66), step(.5, fract(hs * 7.))), fl * step(.62, hs) * step(length(fract(w * 7.) - .5), .3));
        vec2 lw = w * 9. + n2 * 2.; vec2 lc = floor(lw); float lh = fract(sin(dot(lc, vec2(41.3, 17.9))) * 9631.7); float lea = step(1. - uFall * (.16 + .75 * smoothstep(.05, .5, ax.g) + .3 * ax.b + .25 * smoothstep(.55, .75, n1)), lh) * step(length((fract(lw) - .5) * vec2(1., 1.5)), .46);
        vec3 leafC = mix(vec3(.50, .29, .05), vec3(.36, .12, .03), fract(lh * 13.)) * mix(.6, 1.1, fract(lh * 31.));
        float cover = ${EXTRA.snowCover.toFixed(2)};
        float pushed = smoothstep(.004, .073, vRidge);
        float tread = max(0., -printH), lip = max(0., printH);
        float thawed = ax.g * .49 + ax.r * .14 + ax.b * .035;
        float debris = n0 * .21 + n1 * .37 + n2 * .21 + n3 * .13 + (1. - ice.a) * .17 + thawed - .09 * pushed;
        float bare = mix(1., smoothstep(.0, .107, debris - mix(.43, .84, cover)), uWin);
        float soil = smoothstep(.45, .74, debris + .14 * pushed + .18 * tread);
        float grit = smoothstep(.61, .85, grains.b * .43 + n3 * .32 + .39 * (1. - ice.a));
        vec3 drift = snow * mix(vec3(1.), vec3(.66, .571, .489), soil * (.28 + .6 * grains.b));
        drift *= 1. - grit * (.16 + .26 * soil + .14 * pushed);
        drift = mix(drift, drift * vec3(.54, .52, .50), tread) * (1. + lip * .3);
        vec3 land = mix(drift, gr * mix(1., .68, uWin), bare);
        land *= 1. - .47 * smoothstep(.17, .57, ax.g + .13 * (grains.r - .5));
        vec3 roadBase = land;
        float flood = 0., wet = 0., pack = 0., crevice = 0., looseSnow = 0.;
        vec2 stoneN = vec2(0.);
        if (route > .001) {
          vec3 stone = TG(tAs, 1. / 2.32).rgb;
          stoneN = TG(tAn, 1. / 2.32).xy * 2. - 1.;
          vec3 wear = textureGrad(tD, (along * w + .047 * (grains.rg - .5)) / 22., along * dwx / 22., along * dwy / 22.).rgb;
          float patchK = smoothstep(.11, .33, wear.g), yard = 1. - max(0., vSt);
          float repair = patchK * mix(.49, 1., yard);
          crevice = smoothstep(.08, .65, wear.r) * mix(.63, 1., yard);
          float worn = smoothstep(.44, .75, .6 * n2 + .4 * n1) * (1. - repair);
          vec3 asphalt = stone * mix(vec3(1.06, 1.05, 1.04), vec3(1.57, 1.43, 1.24), yard);
          asphalt = mix(asphalt, vec3(.16, .14, .12) * mix(.7, 1.23, n3), worn * yard * .41);
          asphalt *= mix(.82, 1.17, n0) * mix(.83, 1.12, n1) * (1. - .18 * rut) * (1. - .26 * wear.b);
          asphalt *= mix(vec3(1.), vec3(.6, .62, .68), repair);
          if (uWin < 1. && m.g > .28 && road < .5 && m.r > .27) {
            asphalt = TR(tP, mat2(.948, -.318, .318, .948), 1. / 2.4).rgb * mix(.44, .6, n0) * mix(.85, 1.08, n1) * vec3(1.05, 1., .93);
            crevice = 0.;
          }
          asphalt *= 1. - crevice * .76;
          vec3 mud = mix(vec3(.168, .112, .073), stone * vec3(1.58, 1.09, .76), .37) * mix(.67, 1.17, n2) * mix(.81, 1.15, n3);
          float path = (1. - smoothstep(.16, .37, m.r)) * (1. - gutter);
          roadBase = mix(asphalt, mud, path);
          // Талая вода задерживается в колеях, выбоинах и на стыках заплаток.
          float basin = textureGrad(tN, w * .131 + .37, dwx * .131, dwy * .131).g;
          float level = basin * .69 + n2 * .156 + grains.r * .11 + n3 * .044;
          level += .082 * rut + .16 * wear.b + .04 * crevice + .055 * ax.g - .051 * repair + .031 * gutter;
          float damp = max(uFall * .77, uWin);
          flood = smoothstep(.558, .648, level + (n3 - .5) * .011) * damp;
          wet = mix(smoothstep(.285, .58, level) * .64, .5 + smoothstep(.21, .64, level) * .47, uWin) * damp;
          wet = max(wet, flood);
          // Укатанный снег переходит в асфальт плавнее рыхлой крошки.
          float grainsK = ice.a * .27 + n3 * .27 + grains.b * .23 + grains.g * .23;
          float depth = n1 * .14 + n2 * .23 + grainsK * .63 - rut * .114 - .088 * ax.g;
          depth += shoulder * .123 + pushed * .077 + .022 * walk - .081 * flood + printH * .165 + .032 * gutter;
          pack = smoothstep(.51, .661, depth) * uWin;
          float fragments = grainsK + .08 * (n2 - .5) + .087 * shoulder - .08 * rut - .12 * tread;
          looseSnow = smoothstep(.646, .74, fragments + .102 * (grains.a - .5)) * uWin;
          float crustK = max(pack, looseSnow);
          flood *= (1. - crustK) * (1. - pushed);
          wet *= 1. - .86 * crustK;
          roadBase *= mix(vec3(1.), vec3(.395, .405, .43), wet);
          roadBase = mix(roadBase, vec3(.013, .013, .014) + stone * .104, flood * .92);
          vec3 slush = snow * mix(vec3(.24, .219, .195), vec3(.73, .71, .67), smoothstep(.55, .76, depth + .038 * grains.b));
          slush *= mix(.64, 1.09, grains.b) * (1. - .49 * tread);
          roadBase = mix(roadBase, slush, pack);
          roadBase = mix(roadBase, snow * vec3(.77, .735, .69), looseSnow * .91);
        }
        vec3 c = mix(land, roadBase, route);
        if (vSt < 0.) {
          vec3 chunk = drift * mix(vec3(.74, .66, .59), vec3(1.19, 1.17, 1.14), -vSt) * mix(.83, 1.21, grains.b);
          c = mix(c, chunk, smoothstep(.21, .59, -vSt + .25 * (grains.g - .5)) * mix(.37, .98, route));
          flood = 0.; wet = 0.; pack = 1.; route = 1.;
        }
        float leaves = lea * (1. - flood) * mix(1., .45, road) * step(uWin, .5);
        c = mix(c, leafC, leaves);
        c *= 1. - .49 * smoothstep(0., 1.12, ax.r + ax.b * .35 + .15 * ax.g);
        diffuseColor.rgb = c;
        float hard = route * (1. - max(pack, looseSnow));
        flood *= route * (1. - leaves);
        wet *= route * (1. - leaves);
        float gR = mix(mix(.96, .76, hard), .29, wet);
        gR = mix(gR, .095, flood);
        vec2 gN = vec2(0.);${
          TOON ? '' : `
        vec2 grassN = texture2D(tGn, w / 2.3).xy * 2. - 1.;
        vec2 snowN = (ice.xy * 2. - 1.) * .84;
        gN = mix(mix(snowN, grassN * .63, bare), mix(snowN, stoneN * .76, hard), route);
        float reliefH = vRidge * .65 + printH * .025 * (1. - bare * (1. - route));
        reliefH += route * (.006 * pack + .0021 * looseSnow - .004 * crevice) + (1. - route) * (1. - bare) * .006;
        gN = (gN - surfaceSlope(reliefH, dwx, dwy) * .7) * (1. - .42 * wet) * (1. - .966 * flood);`
        }`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\nroughnessFactor = clamp(gR, .05, 1.);',
      )
      .replace(
        '#include <normal_fragment_maps>',
        `
        vec3 bump = vec3(gN.x, 0., gN.y);
        if (vSt < 0.) bump += vec3(grains.g - .5, .82, grains.b - .5);
        normal = normalize(normal + (viewMatrix * vec4(bump, 0.)).xyz);`,
      );
    if (probe) {
      s.fragmentShader = s.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      #ifdef ENVMAP_TYPE_CUBE_UV
        if (wet > .01) {
          vec3 V = normalize(vViewPosition * mat3(viewMatrix));
          vec2 ripple = (grains.rg - .5) * mix(.086, .011, flood) + stoneN * mix(.087, .003, flood);
          vec3 ray = reflect(-V, normalize(vec3(ripple.x, 1., ripple.y)));
          vec3 local = vW - uYard;
          vec3 dir = normalize(ray * 19. + local * (1. - smoothstep(7., 27., length(local))));
          float blur = mix(.168, .033, flood) + .112 * smoothstep(13., 47., length(local));
          vec3 mirrored = textureCubeUV(tYard, dir, blur).rgb;
          float fresnel = .093 + .77 * pow(1. - clamp(V.y, 0., 1.), 3.4);
          float film = wet * mix(.40, .99, flood);
          outgoingLight = max(vec3(0.), outgoingLight - reflectedLight.indirectSpecular * wet);
          outgoingLight = mix(outgoingLight, mirrored, film * fresnel);
        }
      #endif
      #include <opaque_fragment>`,
      );
    }
  };
  return { mat, reflection };
}
