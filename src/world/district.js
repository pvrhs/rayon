import { loadDistrict } from '../core/assets.js';
import { buildSteps, loadRelief, relief } from './terrain.js';
import { buildGround } from './ground.js';
import { buildHouses } from './build-houses.js';
import { placeCars } from './place-cars.js';
import { plantTrees } from './plant-trees.js';
import { placeSmall } from './place-small.js';
import { findShortcuts } from './shortcuts.js';
import { makeScene } from '../render/scene.js';
export async function buildDistrict({ breath, touch, weak }) {
  const D = await loadDistrict();
  loadRelief(D);
  D.roads.push({ k: 'footway', s: 'paving_stones', p: [[16, 232], [17.6, 226], [17, 220]] }); // плитка к банку
  D.roads.push(...findShortcuts(D, [[-205.1, 57.4], ...D.benches.map((b) => b.p || b)]));

  const { M, R, T, cam, scene, sky, sun, world } = await makeScene({ breath, touch, weak });
  const {
    backs,
    benches,
    drive,
    flat,
    hedges,
    homeRings,
    later,
    len,
    lowFences,
    mainAt,
    porches,
    roadDist,
    stair,
    walks,
  } = await buildHouses({ D, M, T, breath, scene, world });
  await breath(22);
  const G = buildGround(scene, D, T, M, walks, touch, porches);
  world.ground = G.height;
  world.grad = relief.grad;
  buildSteps(scene, M, world);

  const { autos, beacons, blackCar, carP, fx, lotG, r } = await placeCars({
    D,
    G,
    breath,
    cam,
    drive,
    len,
    mainAt,
    scene,
    touch,
    world,
  });
  const { city, forest, lawn, near, shops, trees } = await plantTrees({
    D,
    G,
    M,
    T,
    autos,
    breath,
    hedges,
    homeRings,
    later,
    len,
    lotG,
    mainAt,
    porches,
    r,
    roadDist,
    scene,
    touch,
    world,
  });
  const { bins, propInfo } = await placeSmall({
    D,
    G,
    M,
    backs,
    benches,
    breath,
    drive,
    lowFences,
    porches,
    r,
    scene,
    shops,
    touch,
    world,
  });
  return {
    D,
    M,
    R,
    T,
    cam,
    scene,
    sky,
    sun,
    world,
    benches,
    flat,
    mainAt,
    porches,
    stair,
    walks,
    G,
    autos,
    beacons,
    blackCar,
    carP,
    fx,
    city,
    forest,
    lawn,
    near,
    shops,
    trees,
    bins,
    propInfo,
  };
}
