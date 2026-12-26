// Рендер, камера, солнце, туман и небо.
import { MOOD, PLAYER } from '../core/config.js';
import { S } from '../core/seasons.js';
import * as THREE from 'three';
import { World } from '../world/collision.js';
import { buildSky } from '../world/sky.js';
import { makeMaterials } from './materials.js';
import { facades, makeTextures } from './textures.js';
import { relief } from '../world/terrain.js';

export async function makeScene({ breath, touch, weak }) {
  const R = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
  R.debug.checkShaderErrors = /^(localhost|127\.)/.test(location.hostname) && !location.pathname.startsWith('/share');
  R.shadowMap.enabled = true;
  R.shadowMap.autoUpdate = false; // One shadow atlas for all six faces of the probe.
  R.shadowMap.needsUpdate = true;
  R.shadowMap.type = THREE.VSMShadowMap;
  R.outputColorSpace = THREE.LinearSRGBColorSpace;
  R.toneMapping = THREE.NoToneMapping;
  document.body.prepend(R.domElement);
  const scene = new THREE.Scene(), fogC = new THREE.Color(MOOD.fogColor);
  scene.fog = new THREE.FogExp2(MOOD.fogColor, MOOD.fogDensity);
  const cam = new THREE.PerspectiveCamera(PLAYER.fov, 1, 0.06, 900);
  const T = makeTextures(weak, await facades), M = makeMaterials(T), world = new World();

  // небо как источник света
  {
    const s = new THREE.Scene();
    const topC = new THREE.Color(MOOD.fogColor);
    s.add(
      new THREE.Mesh(
        new THREE.SphereGeometry(10, 24, 16),
        new THREE.ShaderMaterial({
          side: THREE.BackSide,
          uniforms: { c: { value: fogC }, k: { value: topC } },
          vertexShader:
            'varying float y; void main() { y = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
          fragmentShader:
            'varying float y; uniform vec3 c, k; void main() { gl_FragColor = vec4(mix(c, k, smoothstep(.05, .7, y)) * mix(.52, mix(1.05, 1.75, smoothstep(0., .9, y)), smoothstep(-.12, .06, y)), 1.); }',
        }),
      ),
    );
    const p = new THREE.PMREMGenerator(R), cache = {};
    S.on((q, k) => {
      fogC.set(q.fog);
      topC.set(q.top);
      {
        const e = relief.e0;
        relief.e0 = relief.at(0, 0);
        scene.environment = cache[k] ||= p.fromScene(s, 0.02).texture;
        relief.e0 = e;
      }
      scene.environmentIntensity = q.env;
    });
  }
  const sun = new THREE.DirectionalLight('#dfe5ea', 1.25);
  sun.position.set(34, 79, -47);
  sun.target.position.set(8, 0, -14);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(weak ? 1536 : touch ? 2048 : 4096);
  sun.shadow.radius = 9;
  sun.shadow.blurSamples = 18;
  sun.shadow.bias = -0.0004;
  Object.assign(sun.shadow.camera, { left: -78, right: 78, top: 78, bottom: -78, near: 10, far: 170 });
  scene.add(sun, sun.target);
  S.on((q) => {
    scene.fog.color.set(q.fog);
    scene.fog.density = q.dens * (touch ? 0.9 : 0.74);
    sun.color.set(q.sun);
    sun.intensity = q.sunI;
    for (const g of [M.glass, M.glassFar]) g.uniforms.uSky.value.set(q.fog);
  });
  await breath(12);
  const sky = buildSky(scene, T);
  return { M, R, T, cam, scene, sky, sun, world };
}
