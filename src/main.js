// Игра целиком: собирает мир, людей и меню, потом крутит главный цикл (frame и loop в конце файла).
import { $, boot, breath, touch, weak } from './core/boot.js';
import { Q } from './core/quality.js';
import * as THREE from 'three';
import { PEOPLE } from './characters/residents.js';
import { makeOccupants } from './vehicles/occupants.js';
import { S, SEASONS } from './core/seasons.js';
import { EXTRA, HOME, NET, PLAYER } from './core/config.js';
import { box, canvas, clamp, drain, rng, tex } from './core/utils.js';
import { buildGround } from './world/ground.js';
import { together, work } from './core/bits.js';
import { remote, settled, start as startThreads } from './core/remote.js';
import { makeResolution } from './render/resolution.js';
import { makeProfile } from './render/profile.js';
import { pageInfo, pageStep } from './render/paging.js';
import { makeHero, orderHero, warmHero } from './characters/hero.js';
import { orderTextures } from './render/textures.js';
import { orderPerson } from './characters/figure.js';
import { makePack, THINGS } from './gameplay/inventory.js';
import { makeEditor } from './ui/character-editor.js';
import { lateChars, loadChars, saveChars } from './online/character-storage.js';
import { cleanName } from './characters/appearance.js';
import { makeNet } from './online/net.js';
import { makeSkaters } from './npc/skaters.js';
import { makeSport } from './gameplay/sport.js';
import { makeLoose } from './gameplay/loose-objects.js';
import { makeBoom } from './gameplay/explosions.js';
import { makeTraffic } from './vehicles/traffic.js';
import { makeBusRide } from './vehicles/bus-ride.js';
import { makePhone } from './ui/phone.js';
import { buildMarket } from './world/market.js';
import { makeZoo } from './npc/animals.js';
import { makeForest } from './npc/forest.js';
import { makeCrew } from './npc/crew.js';
import { CAN, PEN } from './gameplay/graffiti.js';
import { CHOP } from './gameplay/arsenal.js';
import { makeHands } from './gameplay/hands.js';
import { makeGuns } from './gameplay/guns.js';
import { makeClimb } from './gameplay/climb.js';
import { makeLaw } from './npc/police.js';
import { makeMedics } from './npc/ambulance.js';
import { makeCorpses } from './npc/corpses.js';
import { makeNav } from './ui/map.js';
import { makeLife } from './npc/life.js';
import { makeVillage } from './npc/villagers.js';
import { makeTalk, SWEAR, tough } from './npc/talk.js';
import { buildYard, SELLER } from './world/yard-details.js';
import { crows, steam, weather } from './world/sky.js';
import { air as glow, buildNight, dayPart, N, PARTS, tellTime } from './world/daytime.js';
import { makeAudio } from './audio/sound.js';
import { makeTunes } from './audio/music.js';
import { makeParty, partyStands } from './npc/party.js';
import { makeJobs } from './gameplay/quests.js';
import { makeHub, makeWheel, page } from './ui/pause-menu.js';
import { makePlayers } from './ui/players.js';
import { makeArmory } from './ui/gun-shop.js';
import { makePaintPanel } from './ui/paint-panel.js';
import { makeNitro, nitroSpots } from './vehicles/nitro.js';
import { makeTuneShop } from './ui/tune-shop.js';
import { makeGunBar } from './ui/gun-bar.js';
import { makePadEditor } from './ui/pad-editor.js';
import { cfg, loadCfg, makeMenu } from './ui/settings.js';
import { makeBoss } from './online/admin.js';
import { makePowers } from './online/powers.js';
import { makeBroken } from './online/broken.js';
import { makeSkate, SPOT } from './vehicles/skateboard.js';
import { setStyle, TOON } from './render/comic-style.js';
import { makeBreakable } from './world/breakable.js';
import { makeSmash } from './world/smashable.js';
import { makeWreck, markJunk } from './gameplay/wreck.js';
import { makeGlass } from './world/glass.js';
import { makeLamps } from './world/lamps.js';
import { panes } from './world/building.js';
import { inside } from './world/collision.js';
import {
  ARRIVE,
  beyond,
  GRID,
  LIVELY,
  loadPlace,
  lookAhead,
  PLACE,
  PLACES,
  SPOTS,
  TOWN,
  travel,
} from './world/area.js';
import { makeOrchard } from './world/orchard.js';
import { buildSteps, loadRelief, relief, rigid } from './world/terrain.js';
import { buildHouses } from './world/build-houses.js';
import { placeCars } from './world/place-cars.js';
import { newYear } from './world/new-year.js';
import { orderMaps } from './world/city-maps.js';
import { plantTrees } from './world/plant-trees.js';
import { placeSmall } from './world/place-small.js';
import { buildHotel } from './world/hotel.js';
import { buildTown, townPlaces } from './world/town.js';
import { open as cottages } from './world/town-landmarks.js';
import { besideStreet, findShortcuts } from './world/shortcuts.js';
import { buildStreetSigns, nameStreets } from './world/streets.js';
import { makeFilm } from './render/film.js';
import { makeSurface } from './render/surface.js';
import { makeScene } from './render/scene.js';
import { makeTreeFilter } from './render/tree-visibility.js';
import { makeCrowd } from './render/crowd.js';
import { makeFeetShade } from './render/feet-shade.js';
import { makeRoamingShade } from './render/roaming-shade.js';
import { makeVisibility } from './render/visibility.js';
import { splitShared } from './render/materials.js';
import { slimmer } from './render/lod.js';
import { makeTiny } from './render/tiny.js';
import { buildMedianFence } from './world/median-fence.js';
import { buildTrolleyLine } from './world/trolley-line.js';
import { LINE_ENDS } from './world/street.js';
import { makeFarFolk } from './characters/far-figure.js';
import { touchControls } from './ui/touch-controls.js';

{
  let k = 'winter';
  try {
    k = localStorage.getItem('rayon.season') || k;
  } catch { /* хранилища нет */ }
  const u = new URLSearchParams(location.search).get('season');
  if (SEASONS[u]) k = u;
  if (SEASONS[k]) S.set(k);
}
// фоновые потоки лепки поднимаем первым делом: пока страница собирает двор, они уже считают машины и людей
startThreads();
const chars = loadChars(),
  me = {
    get look() {
      return chars.list[chars.cur].look;
    },
    get name() {
      return chars.list[chars.cur].name;
    },
    set name(v) {
      chars.list[chars.cur].name = v;
    },
  };
// и сразу заказываем им то, что известно уже сейчас: картинки двора и своего персонажа
orderTextures();
orderHero(me.look);
orderPerson(...SELLER);
const D = globalThis.DISTRICT || await (await fetch('./data/district.json')).json();
D.relief ||= await (await fetch('./data/relief.json')).json();
D.city ||= await (await fetch('./data/city.json')).json();
D.streets ??= await fetch('./data/streets.json').then((r) => (r.ok ? r.json() : null)).catch(() => null);
if (TOWN) D.city = await loadPlace(D, D.city, PLACES[PLACE].title);
await new Promise((r) => setTimeout(r, 30));
loadRelief(D);
const maps = orderMaps(D);
// Наряды и врачи нужны к входу в любом городе, соседи у подъезда только дома. Пусть потоки шьют их, пока страница
// собирает двор: раньше их заказывали в самом конце, и загрузка стояла и ждала. Номера из списка PEOPLE
const SQUAD = Q.lite
  ? [51, 52, 53, 18, 19, 55, 57, 58, 57, 59, 60, 59, 61, 62, 61, 62]
  : [51, 52, 53, 54, 18, 19, 55, 56, 57, 58, 57, 58, 59, 60, 59, 60, 61, 62, 61, 62, 61, 62];
for (const k of new Set([...SQUAD, 20, 21, ...(TOWN ? [] : [6, 4, 0, 9, 22, 10, 2, 26, 27, 28, 24, 25, 33, 17])])) {
  const o = PEOPLE[k];
  orderPerson(o, { light: o.always ? o.always === 'light' : S.k === 'summer' && !o.own, lite: Q.lite });
}
D.roads.push({ k: 'footway', s: 'paving_stones', p: [[16, 232], [17.6, 226], [17, 220]] }); // плитка к банку
for (const q of D.roads) if (q.k === 'footway' && besideStreet(q.p, D)) q.bike = true;
D.roads.push(...findShortcuts(D, [[-205.1, 57.4], ...D.benches.map((b) => b.p || b)], relief));
for (const p of EXTRA.walks) D.roads.push({ k: 'footway', s: 'asphalt', p });

// lite: мир полегче (меньше людей, деревьев, мелочей). На телефоне так всегда, на компьютере только на слабом
const lite = Q.lite;
loadCfg(touch);
const { M, R, T, cam, passes, pmrem, scene, shadowSizes, sky, skyPower, sun, world } = await makeScene({
  breath,
  touch,
  weak,
  shadows: cfg.shadow,
});
// плёнка нужна до первой сборки шейдеров: в режиме «сразу на экран» она дописывает кривую в каждый материал
// на чём ещё рисуют баллоном: что лежит и катается, и автобусы
let thingL = [], thingT = -1e3;
const things = () => {
  const now = performance.now();
  if (now - thingT < 60) return thingL;
  thingT = now;
  return thingL = [
    ...loose.all.map((b) => ({
      id: b.ttl ? -b.id : `${Math.round(b.home.x * 10)},${Math.round(b.home.z * 10)}`,
      root: b.o,
      R: b.R + b.h[1] + 0.3,
    })),
    ...busRide.buses.map((c) => ({ id: 'bus' + c.n, root: c.bus.g, R: 6.6 })),
  ];
};
const film = makeFilm({ R, cam, touch, passes }), post = film.post;
boot.tidy = () => drain(R, 8);
const {
  backs,
  benches,
  drive,
  facades,
  flat,
  hedges,
  homes,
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
await relief.ready(); // край двора уже касается земли за ним: дальше нужны все высоты
const G = buildGround(scene, D, T, M, walks, lite, porches);
world.ground = G.height;
world.grad = relief.grad;
buildSteps(scene, M, world);
markJunk(scene, true);

const { autos, beacons, blackCar, carP, fx, lotG, r } = await placeCars({
  D,
  G,
  breath,
  cam,
  drive,
  len,
  mainAt,
  scene,
  lite,
  world,
});
const { city, flat2, forest, garden, lawn, near, plants, shops, trees } = await plantTrees({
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
  maps,
  porches,
  roadDist,
  scene,
  shade: sun.shadow.getFrustum(),
  lite,
  world,
});
forest.bake(R);
const { bins, propInfo } = await placeSmall({
  D,
  G,
  M,
  autos,
  backs,
  benches,
  breath,
  drive,
  lowFences,
  porches,
  r,
  scene,
  shops,
  lite,
  world,
});
markJunk(scene);
// ── пар, вороны, чувак ──
await breath(59);
const fwd = new THREE.Vector3(Math.cos(carP.a), 0, -Math.sin(carP.a)),
  side = new THREE.Vector3(Math.sin(carP.a), 0, Math.cos(carP.a));
const ex = new THREE.Vector3(carP.x, carP.y + 0.27, carP.z).addScaledVector(fwd, -2.18).addScaledVector(side, -0.5);
const steams = [
  steam(scene, T, {
    pos: ex,
    dir: fwd.clone().multiplyScalar(-1.15),
    n: 26,
    size: 1.6,
    rise: 1.7,
    alpha: 0.8,
    life: 3.8,
  }),
  steam(scene, T, {
    pos: new THREE.Vector3(-56, 0.6, 5),
    dir: new THREE.Vector3(0.2, 0.1, 0.2),
    n: 16,
    size: 2.4,
    rise: 2.4,
    alpha: 0.5,
    life: 6,
  }),
];
const spots = [[20, -40], [22, -37], [18.5, -46], [30, 2], [27, -12], [40, 8], [-20, -28], [-26, -20], [-22, -8], [
  55,
  -50,
], [13, -62]].filter((p) => near(...p) > 2);
const air0 = weather(scene), birds = crows(scene, spots, G.height);
await together([warmHero(me.look)]); // сетки и ткань героя считают фоновые потоки, собираем из готового
let hero = makeHero(T, me.look);
scene.add(rigid(hero.obj));
await breath(60);
const audio = makeAudio(carP), tunes = makeTunes(() => audio.tap);
try {
  tunes.on = localStorage.getItem('rayon.music') !== '0';
} catch { /* хранилища нет */ }
let life = null;

// При смене сезона обновляем тот же атлас отражений.
const treeFilter = makeTreeFilter(forest);
const visibility = makeVisibility({ city, stair, flat, flat2 }, facades, plants, G.cull, treeFilter.select);
let reflections;
const mirror = () => {
  if (weak || !pmrem) return;
  const rt = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true }),
    cc = new THREE.CubeCamera(0.3, 260, rt);
  cc.position.set(carP.x, carP.y + 1.0, carP.z);
  // Отражение хранится весь сезон. Как при первом запуске, не запекаем
  // прохожих и не загружаем ради одного снимка их невидимые костюмы.
  const people = [hero.obj];
  if (life) {
    for (const f of life.folk) people.push(f.g);
    for (const f of life.sitters) people.push(f.g);
    for (const o of scene.children) if (o.userData.bubble) people.push(o);
  }
  const shown = people.filter((o) => o.visible), e1 = relief.e0;
  autos.show(false);
  for (const o of shown) o.visible = false;
  scene.add(cc);
  try {
    relief.e0 = relief.at(carP.x, carP.z);
    // В куб попадают все шесть направлений и деревья нового сезона.
    forest.fresh();
    forest.update(carP.x, carP.z, null);
    visibility();
    cc.update(R, scene);
    reflections = pmrem.fromCubemap(rt.texture, reflections);
    autos.env = reflections.texture;
  } finally {
    relief.e0 = e1;
    forest.fresh();
    scene.remove(cc);
    rt.dispose();
    autos.show(true);
    for (const o of shown) o.visible = true;
  }
};
// шейдеры собираем в фоне, все разом, и показываем проценты: по одному браузер собирает их вдвое дольше и кажется, что игра зависла
const tryReady = (q) => {
  try {
    return q.isReady();
  } catch {
    return true;
  }
};
// wait: дождаться готовых. Без ожидания видеокарта собирает их сама, пока страница занята другим
const warm = async (a, b, wait = true) => {
  if (touch) return;
  // шейдеры зависят от того, куда идёт кадр: в картинку с запасом яркости или сразу на экран
  const t0 = performance.now(),
    q0 = film.direct ? null : new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
  let done = false;
  R.setRenderTarget(q0);
  R.compileAsync(scene, cam).catch(() => {}).then(() => {
    done = true;
    q0?.dispose();
  });
  R.setRenderTarget(null);
  if (!wait) return;
  const L = R.info.programs || [], n = L.length || 1;
  while (!done && performance.now() - t0 < 60000) {
    await breath(a + Math.round(((b - a) * L.filter(tryReady).length) / n));
    await new Promise((q) => setTimeout(q, 40));
  }
};
R.shadowMap.needsUpdate = sun.castShadow;
await warm(60, 69, false);
await breath(70);
const lods = [];
let lodN = 0; // объявлены заранее: настройки теней трогают их ещё до первого кадра
let shake = 0;
Object.assign(autos.api, {
  idle: () => !playing,
  range: () => (cfg.auto ? Math.max(0.5, LK[tier]) : cfg.draw / 100),
  mine: () => (life?.ride?.car && !life.seat ? life.ride : null),
  sound: (k, at, v) => audio.hit(k, at, v),
  spray: (x, y, z, vx, vy, vz, s0, s1, t) => boom.puff(boom.kinds.STEAM, x, y, z, vx, vy, vz, s0, s1, t, 6),
  drown: (o) => {
    if (life?.ride === o) say('заглохла. вода в моторе, вылезай');
  },
  shake: (k) => {
    shake = Math.max(shake, k);
  },
  shadows: () => {
    lodN = 0;
    R.shadowMap.needsUpdate = sun.castShadow;
  },
});
R.shadowMap.needsUpdate = sun.castShadow;

// «само»: слабый комп или телефон получает картинку мельче, потом даль ближе и без травы. Запоминаем до следующего раза. Своё качество никто не трогает
const TK = touch ? 'rayon.tier' : 'rayon.tier2',
  // чёткость кадра по ступеням: чем слабее класс устройства, тем ниже начинаем
  PR = touch
    ? Q.by([1, 0.85, 0.7, 0.5], [1, 0.85, 0.7, 0.5], [0.9, 0.75, 0.62, 0.5], [0.8, 0.66, 0.55, 0.45])
    : Q.by([1.5, 1.2, 1, 0.85], [1.2, 1, 0.85, 0.7], [1, 0.85, 0.7, 0.58], [0.85, 0.7, 0.58, 0.48]),
  LK = [1, 0.8, 0.55, 0.35],
  cap = () => (cfg.auto ? Math.min(devicePixelRatio, PR[tier] * (TOON && !touch ? 0.85 : 1)) : cfg.res / 100),
  keepT = () => {
    try {
      localStorage.setItem(TK, tier);
    } catch { /* хранилища нет */ }
  };
let tier = 0;
try {
  tier = clamp(+(localStorage.getItem(TK) || 0) | 0, 0, 3);
  if (tier && !+(sessionStorage.getItem('rayon.lost') || 0)) tier--;
} catch { /* хранилища нет */ }
const resolution = Q.advanced ? makeResolution(Q.weak, touch) : null;
let pr = cap();
const lower = () => {
    if (tier > 2) return false;
    tier++;
    keepT();
    if (cfg.auto) {
      resolution?.reset();
      pr = Math.min(pr, cap());
      size();
    }
    return true;
  },
  grassOn = () => (cfg.auto ? tier < 3 && !Q.low : !!cfg.grass);
// И на нижней ступени меньше двадцати кадров три замера подряд: класс устройства выбран слишком высокий
let stuck = 0;
const regrade = () => {
  if (!cfg.auto || t < 40 || ++stuck < 3) return;
  stuck = -99;
  if (!Q.demote()) return;
  say('игра тормозит: перезагружаю с графикой полегче');
  setTimeout(() => location.reload(), 2200);
};
// тормоза прошли: возвращаем качество, но не больше трёх раз за заход, чтобы не скакало
let easy = 0, ups = 0;
const raise = () => {
  if (ups > 2) return;
  if (resolution && pr < cap() - 0.02) return;
  if (pr < cap() - 0.02) {
    ups++;
    pr = Math.min(cap(), pr + 0.15);
  } else if (tier) {
    ups++;
    tier--;
    keepT();
    pr = cap();
  } else return;
  size();
};
// телефон держат боком: если экран сам не повернулся, поворачиваем всю игру
let turned = false;
const TW = () => (turned ? innerHeight : innerWidth),
  TH = () => (turned ? innerWidth : innerHeight),
  TP = (q) => (turned ? [q.clientY, innerWidth - q.clientX] : [q.clientX, q.clientY]);
let wantTurn = true;
try {
  wantTurn = localStorage.getItem('rayon.turn') !== '0';
} catch { /* хранилища нет */ }
const turn = (on) => {
  turned = on && wantTurn && touch && innerHeight > innerWidth;
  const H = document.documentElement;
  H.classList.toggle('turn', turned);
  H.style.setProperty('--tw', TW() + 'px');
  H.style.setProperty('--th', TH() + 'px');
  // размеры самой игры, а не окна: повёрнутая игра на вертикальном телефоне тоже низкая
  for (const n of [430, 480, 520, 640]) H.classList.toggle('h' + n, TH() <= n);
  for (const n of [640, 760]) H.classList.toggle('w' + n, TW() <= n);
  H.classList.toggle('up', TH() > TW());
  H.classList.toggle('tall', TW() <= 760 && TH() > 520);
};
turn(false);
const canvasSize = new THREE.Vector2();
function size() {
  const w = TW(), h = TH();
  if (!w || !h) return;
  // кадр сразу на экран: холст и есть кадр, отдельной чёткости у него нет
  const ratio = film.direct || touch || (cfg.auto && tier > 1)
    ? pr
    : Math.max(pr, Math.min(devicePixelRatio, cfg.auto ? 1.5 : 2));
  R.getSize(canvasSize);
  if (R.getPixelRatio() !== ratio || canvasSize.x !== w || canvasSize.y !== h) R.setDrawingBufferSize(w, h, ratio);
  film.size(w, h, pr);
  cam.aspect = w / h;
  cam.updateProjectionMatrix();
}
addEventListener('resize', () => {
  turn(playing);
  size();
});

// ── управление ──
if (TOWN) buildTown({ scene, city, D, lite, T, relief });
if (cottages.length) { // дома, куда можно зайти: внутри та же камера, звук и свет, что и в квартире
  const was = world.insideStairs;
  world.insideStairs = (x, z, y = 0) => was(x, z, y) || cottages.some((h) => h.inside(x, z, y));
}
// где появляемся: у себя дома у подъезда, в другом городе на обочине в самом центре
const START = PLAYER.start.slice(), LOOK = PLAYER.look.slice();
if (TOWN || ARRIVE) kerb(ARRIVE?.at || D.town.spawn, START, LOOK);
function kerb([cx, cz], START, LOOK) { // ближайшая обочина
  let b = 1e9;
  for (const q of city.roads) {
    if (q.c < 1 || q.c > 2 || q.door) continue;
    for (let i = 1; i < q.p.length; i++) {
      const [ax, az] = q.p[i - 1], [bx, bz] = q.p[i], l = Math.hypot(bx - ax, bz - az), o = q.w / 2 - 0.7;
      const x = (ax + bx) / 2 - ((bz - az) / l) * o,
        z = (az + bz) / 2 + ((bx - ax) / l) * o,
        d = Math.hypot(x - cx, z - cz);
      if (l < 25 || d > b || beyond(x, z) || autos.cars.some((c) => Math.hypot(c.pos.x - x, c.pos.z - z) < 4)) continue;
      b = d;
      START[0] = x, START[1] = z;
      LOOK[0] = x + bx - ax, LOOK[1] = z + bz - az;
    }
  }
}
const p = new THREE.Vector3(START[0], 0, START[1]);
if (ARRIVE) { // пришёл пешком из соседнего куска: стоишь там же, если это не внутри дома. Возвращаться потом в центр
  const [x, z] = ARRIVE.at;
  if (!city.B.some((h) => Math.abs(h.x - x) < 150 && Math.abs(h.z - z) < 150 && inside(x, z, h.p))) p.set(x, 0, z);
  START.splice(0, 2, ...PLAYER.start), LOOK.splice(0, 2, ...PLAYER.look);
  if (TOWN) kerb(D.town.spawn, START, LOOK);
}
p.y = world.height(p.x, p.z, 0);
let yaw = ARRIVE ? ARRIVE.yaw : Math.atan2(-(LOOK[0] - p.x), -(LOOK[1] - p.z)),
  pitch = 0.1,
  playing = false,
  third = touch,
  fly = false,
  bob = 0,
  stepAcc = 0,
  camD = 3,
  face = yaw + Math.PI,
  speed = 0,
  eyeY = p.y,
  vy = 0,
  air = false,
  low = 0,
  wantJump = false;
size();
const stick = { f: 0, s: 0, run: false, low: false };
const keys = new Set(), vel = new THREE.Vector3(), startEl = $('start'), snd = $('snd'), cv = R.domElement;
const say = (t) => {
  const m = $('msg');
  m.textContent = t;
  m.classList.add('on');
  clearTimeout(say.t);
  say.t = setTimeout(() => m.classList.remove('on'), 2200);
};
const sound = () => {
  snd.textContent = audio.toggle() ? 'звук включён' : 'звук выключен';
  snd.setAttribute('aria-pressed', audio.on);
  try {
    localStorage.setItem('rayon.sound', audio.on ? '1' : '0');
  } catch { /* хранилища нет */ }
};
// звук включали в прошлый раз: включаем сам, как только человек вошёл
const soundBack = () => {
  try {
    if (!audio.on && localStorage.getItem('rayon.sound') === '1') sound();
  } catch { /* хранилища нет */ }
};
for (const k of ['touchend', 'click', 'keydown']) {
  addEventListener(k, () => audio.wake(), { capture: true, passive: true });
}
const music = (v = !tunes.on) => {
  tunes.on = v;
  try {
    localStorage.setItem('rayon.music', v ? '1' : '0');
  } catch { /* хранилища нет */ }
};
for (const [k, d] of [['fx', 100], ['mus', 70]]) {
  let v = d;
  try {
    const q = localStorage.getItem('rayon.vol.' + k);
    if (q !== null && q !== '' && +q >= 0 && +q <= 100) v = +q;
  } catch { /* хранилища нет */ }
  audio.setVol(k, (v / 100) ** 1.6);
}
// айфон не даёт сайту весь экран, это умеет только иконка на экране «Домой»
const noFull = touch && window.top === window && !document.documentElement.requestFullscreen &&
  !navigator.standalone && !matchMedia('(display-mode: standalone)').matches;
$('tip').textContent = noFull
  ? 'на весь экран: «Поделиться», потом «На экран Домой»'
  : touch
  ? 'кнопки и графика в настройках'
  : 'Esc меню, Z все кнопки';
snd.onclick = (e) => {
  e.stopPropagation();
  sound();
  snd.blur();
};
const lock = async () => {
  try {
    await cv.requestPointerLock();
  } catch { /* без захвата мыши: смотрим, зажав кнопку */ }
};
const rideOn = (c) => { // пересаживаем в такую же машину: свою список ведёт под тем же номером у всех, чужие берём ближайшие
  const far = (o) =>
    Math.hypot(o.pos.x - p.x, o.pos.z - p.z) + (o.type === c.type ? 0 : 1e5) + (o.color === c.color ? 0 : 1e4);
  const free = autos.cars.filter((o) =>
    !o.by && !o.wreck && !o.flow && !o.used && !o.big && (!o.tag || o.type === c.type)
  );
  const o = free.sort((a, b) => far(a) - far(b))[0];
  if (!o) return;
  o.pos.set(p.x, world.height(p.x, p.z, p.y + 0.4), p.z);
  o.a = c.a;
  life.wheel(o);
  autos.rest(o);
};
const enter = () => {
  if (!ready) return;
  playing = true;
  if (ARRIVE?.car) {
    const c = ARRIVE.car;
    ARRIVE.car = null;
    if (typeof c.a === 'number' && Number.isFinite(c.a)) rideOn(c);
  }
  soundBack();
  net.wake();
  setTimeout(micAuto, 1200);
  startEl.classList.add('off');
  startEl.setAttribute('aria-hidden', 'true');
  document.activeElement?.blur?.();
  if (touch) {
    turn(true);
    size();
    wide();
  } else lock();
};
const wide = async () => {
  try {
    await document.documentElement.requestFullscreen?.({ navigationUI: 'hide' });
    if (wantTurn) await screen.orientation?.lock?.('landscape');
    else screen.orientation?.unlock?.();
  } catch { /* не даёт: повернём сами */ }
};
const flyB = (on) => $('tFly').setAttribute('aria-pressed', on),
  toFly = () => {
    life.leave();
    fly = !fly;
    flyB(fly);
    if (fly) {
      p.y += PLAYER.eye;
      say(touch ? 'полёт: прыжок вверх, присесть вниз' : 'полёт: Пробел вверх, C вниз, Y обратно');
    } else {
      vy = 0;
      air = true;
      say('пешком');
    }
  };
const pause = () => {
  hub?.close(false);
  armory?.close(false);
  tuning?.close(false);
  wheel?.close(false);
  players?.close();
  pack?.hide();
  playing = false;
  $('legend').classList.remove('on');
  stick.f = stick.s = 0;
  stick.run = stick.lock = false;
  turn(false);
  size();
  keys.clear();
  $('go').textContent = touch ? 'нажми, чтобы вернуться' : 'кликни, чтобы вернуться';
  startEl.classList.remove('off');
  startEl.removeAttribute('aria-hidden');
};
startEl.onclick = enter;
const free = /(^|\.)github\.io$|^localhost$|^127\.|^$/.test(location.hostname), voice = NET.voice || free;
if (!free) $('all').hidden = false; // на claude.ai общий сервер и микрофон закрыты: ведём туда, где все вместе
if (!voice) document.querySelectorAll('.voice').forEach((o) => o.remove());
const who = $('who'), chip = $('net'), micB = $('mic');
chip.onclick = (e) => {
  e.stopPropagation();
  if (players.on) players.close();
  else players.open();
};
let locked = false, drag = false, wheelT = 0, qT = 0;
document.addEventListener('pointerlockchange', () => {
  const l = document.pointerLockElement === cv;
  if (locked && !l && playing && !hub.on && !armory.on && !tuning.on && !inks.on) hub.open('карта');
  locked = l;
});
const freeze = () => {
    keys.clear();
    vel.set(0, 0, 0);
    stick.f = stick.s = 0;
    hands.trig(false);
    hands.aimOn(false);
    wheel.close(false);
    players.close();
    talk.close();
    if (document.pointerLockElement) document.exitPointerLock();
  },
  mapOff = () => hub.close(),
  mapOn = () => {
    if (playing) hub.open('карта');
  };
$('radar').onclick = (e) => {
  e.stopPropagation();
  mapOn();
};
$('map').querySelector('button').onclick = mapOff;
cv.addEventListener('mousedown', (e) => {
  if (playing) {
    if (players.on) {
      if (e.button === 0) players.hit();
      if (e.button === 2) players.soft(-1, true);
      return;
    }
    if (phone.on && locked) {
      if (e.button === 2) phone.back();
      else phone.ok();
      return;
    }
    if (locked && !fly && e.button === 0) hands.use();
    if (e.button === 1 && boss.on) {
      e.preventDefault();
      force.grip();
      return;
    }
    if (e.button === 2) force.cur ? force.ice() : hands.aimOn(true);
    drag = true;
    if (!locked) lock();
  }
});
addEventListener('wheel', (e) => {
  if (
    !playing || fly || hub.on || armory.on || tuning.on || inks.on || Math.abs(e.deltaY) < 4 ||
    performance.now() - wheelT < 180
  ) return;
  wheelT = performance.now();
  if (players.on) {
    players.turn(e.deltaY > 0 ? 1 : -1);
    return;
  }
  if (wheel.on) {
    wheel.turn(e.deltaY > 0 ? 1 : -1);
    return;
  }
  if (phone.on) {
    phone.wheel(e.deltaY);
    return;
  }
  if (force.cur) force.zoom(e.deltaY);
  else hands.next(e.deltaY > 0 ? 1 : -1);
}, { passive: true });
addEventListener('mouseup', (e) => {
  drag = false;
  if (e.button === 2) hands.aimOn(false);
  else hands.trig(false);
});
cv.addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('mousemove', (e) => {
  if (boot.on) return;
  if (wheel.on) {
    wheel.move(e.movementX, e.movementY);
    return;
  }
  if (!playing || hub.on || armory.on || tuning.on || inks.on || !(locked || drag)) return;
  if (Math.abs(e.movementX) > 400) return;
  const sn = 0.0021 * (cfg.sens / 100) * (1 - hands.slow);
  yaw -= e.movementX * sn;
  pitch = clamp(pitch - e.movementY * sn * (cfg.invY ? -1 : 1), -1.45, 1.45);
});
addEventListener('keydown', (e) => {
  if (armory.on || tuning.on || inks.on) {
    if (e.metaKey || e.ctrlKey) return;
    if (!e.repeat || e.code.startsWith('Arrow')) (inks.on ? inks : tuning.on ? tuning : armory).key(e.code);
    e.preventDefault();
    return;
  }
  if (hub.on) {
    const typing = /^(password|text)$/.test(e.target.type || '');
    if (e.repeat || (typing && e.code !== 'Escape')) return;
    const T = { KeyP: 'карта', KeyM: 'инвентарь', KeyI: 'инвентарь', KeyJ: 'задания', KeyO: 'настройки' }[e.code];
    if (e.code === 'Escape' || T === hub.tab) {
      e.preventDefault();
      hub.close();
    } else if (T) hub.open(T);
    else if (e.code === 'KeyQ' || e.code === 'KeyE') hub.step(e.code === 'KeyQ' ? -1 : 1);
    return;
  }
  if (menu?.on) {
    if (!e.repeat && (e.code === 'Escape' || (e.code === 'KeyO' && e.target.type !== 'password'))) {
      e.preventDefault();
      menu.close();
    }
    return;
  }
  if (e.target.closest?.('#who') || document.documentElement.classList.contains('edit')) return;
  if (!playing) {
    if ((e.code === 'Enter' || e.code === 'Space') && document.activeElement !== snd) {
      e.preventDefault();
      enter();
    }
    return;
  }
  if (e.metaKey || e.ctrlKey) return;
  if (players.on && (e.repeat ? /^Digit|^Numpad|^Arrow|^Enter/.test(e.code) : players.key(e.code))) {
    e.preventDefault();
    return;
  }
  if (phone.on && phone.key(e.code)) {
    e.preventDefault();
    return;
  }
  if (!e.repeat) {
    const dg = /^(?:Digit|Numpad)(\d)$/.exec(e.code);
    if (/^(Digit0|Numpad0|Backquote|IntlBackslash)$/.test(e.code)) board();
    else if (dg && talk.on) talk.choose(+dg[1] - 1);
    else if (dg && !life.locked) hands.slot(+dg[1] - 1);
    else if (/^(Minus|Equal)$/.test(e.code) && !life.locked && !fly) paintUp(e.code === 'Minus' ? CAN : PEN);
    else life.key(e.code);
    if (e.code === 'KeyE' && !fly) {
      if (life.ride?.car && !life.seat && !life.load) horn();
      else life.act();
    }
    if (e.code === 'KeyF' && !fly) life.getIn();
    if (e.code === 'KeyU') home();
  }
  if (e.code === 'Tab') e.preventDefault();
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  if (!e.repeat) {
    if (e.code === 'KeyL' && !fly) (blue.includes(life.ride) ? beam : torch)();
    if (e.code === 'KeyK') {
      toEdit(true);
      return;
    }
    {
      const T = { KeyP: 'карта', KeyM: 'инвентарь', KeyI: 'инвентарь', KeyJ: 'задания', KeyO: 'настройки' }[e.code];
      if (T) {
        hub.open(T);
        return;
      }
    }
    if (e.code === 'KeyH') giveUp();
    if (e.code === 'Tab') {
      e.preventDefault();
      wheel.close(false);
      players.open();
    }
    if (e.code === 'KeyZ') legend(true);
    if (e.code === 'KeyG') pack.pee();
    if (e.code === 'Comma') {
      music(false);
      say('музыка выключена');
    }
    if (e.code === 'Period') {
      if (!tunes.on) {
        music(true);
        say('музыка включена');
      } else {
        const L = tunes.names.filter((k) => !tunes.rage.includes(k) && k !== tunes.now);
        tunes.force(L[Math.floor(Math.random() * L.length)]);
        say('музыка: дальше');
      }
    }
    if (e.code === 'KeyT' && voice) micKeep();
    if (e.code === 'KeyN' && !fly) phone.toggle();
    if (e.code === 'KeyV' && !peek) {
      third = !third;
      say(third ? 'от третьего лица' : 'от первого лица');
    }
    if (e.code === 'Space' && !fly) wantJump = true;
    if (e.code === 'KeyY') toFly();
    // Q коротко: следующее оружие, подержал: колесо
    if (e.code === 'KeyQ' && !fly) {
      clearTimeout(qT);
      qT = setTimeout(() => {
        qT = 0;
        if (keys.has('KeyQ') && !fly && !life.locked && !life.load && !hub.on) wheel.open();
      }, 190);
    }
    if (e.code === 'KeyR') force.cur ? force.sky() : hands.reload();
    if (e.code === 'Enter' && boss.on && !fly) {
      e.preventDefault();
      e.shiftKey ? force.wave() : force.grip();
    }
    if (e.code === 'KeyX' && !fly && !(life.ride?.car && !life.seat)) hands.spit();
    if (e.code === 'KeyB' && !fly) swear();
    if (e.code === 'Escape' && !locked) {
      e.preventDefault();
      hub.open('карта');
    }
  }
  keys.add(e.code);
});
addEventListener('keyup', (e) => {
  keys.delete(e.code);
  if (boot.on) return;
  if (e.code === 'Tab') players.close();
  if (e.code === 'KeyQ') {
    if (wheel.on) wheel.close();
    else if (qT && playing && !hub.on && !fly) hands.next();
    clearTimeout(qT);
    qT = 0;
  }
  if (e.code === 'KeyZ') legend(false);
});
addEventListener('blur', () => {
  keys.clear();
  if (boot.on) return;
  wheel.close(false);
  players.close();
});

// мигалки: только маячки, с сиреной, выключить
const uazCar = autos.cars.find((q) => q.tag === 'uaz'),
  medCar = autos.cars.find((q) => q.tag === 'med'),
  lawCars = autos.cars.filter((q) => q === uazCar || q.tag === 'patrol'),
  blue = [uazCar, medCar, ...lawCars.filter((q) => q !== uazCar && q.lamp)], // у кого маячки
  beam = () => {
    const o = life.ride;
    if (!blue.includes(o) || life.seat) return;
    o.beam = (o.beam + 1) % 3;
    audio.hit('tick', p);
    say(['мигалки выключены', 'мигалки', 'мигалки и сирена'][o.beam]);
  },
  horn = () => {
    const o = life.ride;
    if (blue.includes(o)) {
      beam();
      return;
    }
    audio.hit('horn', p);
    net.event([16, 0]);
  };
// фонарик: в руке не занимает места, светит туда, куда смотришь
let lit = false;
const torch = () => {
  lit = !lit;
  audio.hit('tick', p);
  say(lit ? (N.n.value > 0.3 ? 'фонарик включён' : 'фонарик включён, но сейчас и так светло') : 'фонарик выключен');
};
let pads = null; // кнопки на экране телефона
// легенда кнопок: пока держишь Z
const legendEl = $('legend'), legend = (v = !legendEl.classList.contains('on')) => legendEl.classList.toggle('on', v);
{
  legendEl.append(document.querySelector('#start dl:not(.t)').cloneNode(true));
}
setInterval(() => {
  const H = document.documentElement.classList;
  H.toggle('uaz', !!life?.ride && blue.includes(life.ride));
  H.toggle('ride', !!life?.ride);
  H.toggle('car', !!life?.ride?.car);
  H.toggle('board', !!life?.ride?.pose);
  const on = !!life?.ride && !life.ride.pose;
  H.toggle('wheeled', on);
  pads?.wheel(on);
}, 150);
const dir = new THREE.Vector3(), tmp = new THREE.Vector3();
let sport = null, skaters = null, viewWas = false;
let brisk = 1; // во сколько раз быстрее обычного встаёт
let maim = 0, cut = null; // что отлетело у меня, пока лежу
let flop = 0, sled = false, hinted = false;
// ── реакции тела: толчок раскачивает корпус пружиной, ноги заплетаются, с высоты кувырок ──
const sway = { x: 0, z: 0, vx: 0, vz: 0, stun: 0, roll: 0, wall: 0, rx: 0, rz: 0 };
const jolt = (dx, dz, k = 1) => {
  if (flop > 0 || fly || !playing) return;
  const l = Math.hypot(dx, dz) || 1;
  dx /= l;
  dz /= l;
  sway.vx += dx * 4.6 * k;
  sway.vz += dz * 4.6 * k;
  if (life.ride || life.locked) return;
  // второй сильный удар подряд, пока не поймал равновесие: падаешь
  if (sway.stun > 0.2 && k > 0.8 && Math.random() < 0.3) {
    knocked(3.6, dx * 3.2, dz * 3.2);
    return;
  }
  sway.stun = Math.max(sway.stun, 0.22 + 0.3 * k);
  vel.x += dx * 2.6 * k;
  vel.z += dz * 2.6 * k;
};
const swayStep = (dt) => {
  const n = Math.ceil(dt / 0.012), h = dt / n;
  for (let i = 0; i < n; i++) {
    sway.vx += (-sway.x * 95 - sway.vx * 9) * h;
    sway.vz += (-sway.z * 95 - sway.vz * 9) * h;
    sway.x += sway.vx * h;
    sway.z += sway.vz * h;
  }
  sway.stun = Math.max(0, sway.stun - dt);
  sway.wall = Math.max(0, sway.wall - dt);
  sway.roll = flop > 0 || fly || life.ride || grab.k ? 0 : Math.max(0, sway.roll - dt / 0.82);
  const live = Math.abs(sway.x) + Math.abs(sway.z) + (Math.abs(sway.vx) + Math.abs(sway.vz)) * 0.1 > 0.004,
    s = Math.sin(face),
    c = Math.cos(face);
  hero.jolt = live ? { f: sway.x * s + sway.z * c, s: sway.x * c - sway.z * s, vf: sway.vx * s + sway.vz * c } : null;
  hero.roll = sway.roll;
};
// меня взял главный: 1 несёт, 2 заморозил; flung: швырнул, лечу и качусь
const grab = { k: 0, t: 0, x: 0, y: 0, z: 0, flung: 0 };
const grabbed = (dt) => {
  if ((grab.t -= dt) <= 0 || !playing) {
    grab.k = 0;
    air = true;
    vy = 0;
    return false;
  }
  if (grab.k === 1) {
    const far = Math.hypot(grab.x - p.x, grab.z - p.z) > 40, k = far ? 1 : 1 - Math.exp(-dt * 8);
    p.x += (grab.x - p.x) * k;
    p.y += (grab.y - p.y) * k;
    p.z += (grab.z - p.z) * k;
    city.clamp(p);
    p.y = Math.max(p.y, world.height(p.x, p.z, p.y + 0.4));
  }
  vel.set(0, 0, 0);
  vy = 0;
  speed = 0;
  wantJump = false;
  air = true;
  return true;
};
function move(dt) {
  if (grab.k && grabbed(dt)) return;
  if (grab.flung > 0) grab.flung -= dt;
  if (flop > 0) flop = Math.max(0, flop - dt);
  const k = (a, b) => flop > 0 ? 0 : +(keys.has(a) || keys.has(b)),
    live = playing && !flop,
    wob = life.ride ? 1 : sway.roll > 0.15 ? 0 : 1 - Math.min(0.75, sway.stun * 1.6),
    f = live ? (k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown') + stick.f) * wob : 0,
    s = live ? (k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft') + stick.s) * wob : 0,
    run = keys.has('ShiftLeft') || keys.has('ShiftRight') || stick.run;
  const duck = !fly && playing && (keys.has('KeyC') || stick.low);
  low += ((duck ? 1 : 0) - low) * Math.min(1, dt * 10);
  if (life.ride) {
    speed = life.drive(dt, f, s, run, p, keys.has('Space'), keys.has('KeyC') || stick.low);
    wantJump = false;
    vel.set(0, 0, 0);
    air = false;
    return;
  }
  if (sport?.bar.on) {
    sport.hang(dt, wantJump, Math.abs(f) + Math.abs(s) > 0.5 || flop > 0);
    speed = 0;
    wantJump = false;
    vel.set(0, 0, 0);
    return;
  }
  if (life.locked) {
    life.walk(f, s);
    speed = 0;
    wantJump = false;
    vel.set(0, 0, 0);
    return;
  }
  const n = Math.hypot(f, s) || 1,
    V = (fly ? (run ? 40 : 14) : duck ? 1.2 : run ? PLAYER.run : PLAYER.walk) * Math.min(1, Math.hypot(f, s)) *
      (f < 0 && !fly ? 0.75 : 1) * (fly || air ? 1 : 1 - 0.55 * relief.depth(p.x, p.z)),
    sy = Math.sin(yaw),
    cy = Math.cos(yaw);
  tmp.set(((-sy * f + cy * s) / n) * V, 0, ((-cy * f - sy * s) / n) * V);
  if (sway.roll > 0.15 && !fly) tmp.set(sway.rx * 4.4, 0, sway.rz * 4.4);
  if (fly) {
    const cp = Math.cos(pitch);
    if (f) tmp.multiplyScalar(cp);
    tmp.y = (f / n) * Math.sin(pitch) * V + (k('Space', 'KeyE') - k('KeyC', 'KeyQ')) * V0(run);
  }
  const eB = relief.at(p.x, p.z),
    gr = world.grad(p.x, p.z),
    steep = Math.hypot(...gr),
    out1 = !fly && !air && !world.insideStairs?.(p.x, p.z, p.y) && p.y < 1.5;
  // зимой присел на склоне: едешь вниз
  const ice = out1 && duck && S.win.value > 0.5 && G.roadAt(p.x, p.z) < 0.4 &&
    (steep > 0.1 || (sled && vel.length() > 1));
  if (ice && !sled) audio.step(true, false);
  sled = ice;
  if (!fly && !air && !ice && V) {
    const k = (gr[0] * tmp.x + gr[1] * tmp.z) / V;
    tmp.multiplyScalar(clamp(1 - k * 0.9, 0.5, 1.12));
  }
  if (ice) {
    vel.x -= gr[0] * 9 * dt;
    vel.z -= gr[1] * 9 * dt;
    const v = Math.hypot(vel.x, vel.z) || 1, d = Math.max(0, v - (0.35 + v * 0.05) * dt) / v;
    vel.x = vel.x * d + (cy * s) * 2.2 * dt;
    vel.z = vel.z * d - (sy * s) * 2.2 * dt;
  } else vel.lerp(tmp, 1 - Math.exp(-dt * (fly ? 5 : air ? (grab.flung > 0 ? 0.12 : 2.2) : sway.stun > 0 ? 3.2 : 11)));
  if (steep > 0.16 && out1 && S.win.value > 0.5 && !hinted) {
    hinted = true;
    say(touch ? 'горка: кнопка «присесть», и поехали' : 'горка: зажми C, и поехали');
  }
  if (fly) {
    p.addScaledVector(vel, dt);
    p.y = clamp(p.y, G.height(p.x, p.z) + 0.5, 140);
    speed = 0;
  } else {
    if (climb.step(p, dt)) {
      vel.set(0, 0, 0);
      vy = 0;
      air = false;
      speed = 0;
      wantJump = false;
      if (!climb.on) audio.step(true, false);
      return;
    }
    // прыжок у машины, забора, гаража: залезает. В полёте цепляется сам, если жмёшь вперёд
    if (!flop && (wantJump || (air && f > 0.4 && vy < 3.2))) {
      const l = Math.hypot(tmp.x, tmp.z), dx = l > 0.3 ? tmp.x / l : -sy, dz = l > 0.3 ? tmp.z / l : -cy;
      if (climb.go(p, dx, dz, air)) {
        wantJump = false;
        audio.hit('swing', p);
        return;
      }
    }
    if (!air) {
      const v = climb.ride(p);
      if (v > 9 && !flop) knocked(3.2, vel.x + v * 0.4, vel.z);
    }
    if (wantJump && !air && !flop) {
      vy = PLAYER.jump;
      air = true;
    }
    if (!flop) wantJump = false;
    if (air) {
      vy -= 15 * dt;
      p.y += vy * dt;
      if (vy < -9.4 && !flop && p.y - world.height(p.x, p.z, p.y) > 2.2) knocked(4.5, vel.x, vel.z);
    }
    const ox = p.x, oz = p.z, N = Math.ceil((vel.length() * dt) / 0.12) || 1;
    for (let i = 0; i < N; i++) {
      p.x += (vel.x * dt) / N;
      p.z += (vel.z * dt) / N;
      world.resolve(p, PLAYER.radius);
      const h = climb.floor(p.x, p.z, p.y);
      if (air) {
        if (vy <= 0 && p.y <= h) {
          p.y = h;
          air = false;
          land(-vy);
        }
      } else if (p.y - h > 0.7) {
        air = true;
        vy = 0;
      } else p.y = h > p.y ? Math.min(h, p.y + 0.5) : Math.max(h, p.y - (9 * dt) / N);
    }
    const was = Math.hypot(vel.x, vel.z);
    speed = Math.hypot(p.x - ox, p.z - oz) / Math.max(dt, 1e-4);
    // с разбега в стену: на бегу отшатнёт, в прыжке приложишься и упадёшь
    if (!ice && dt > 0.002 && was > 4.7 && speed < 1.5 && !sway.wall && !life.locked) {
      const nx = -vel.x / was, nz = -vel.z / was;
      sway.wall = 1.2;
      audio.hit('thump', p);
      if (air) knocked(3.4, nx * 2.2, nz * 2.2);
      else {
        vel.set(0, 0, 0);
        jolt(nx, nz, 0.85);
        shake = Math.max(shake, 0.5);
      }
    }
  }
  if (fly || air) {
    p.y += eB - relief.at(p.x, p.z);
    if (!fly) p.y = Math.max(p.y, world.height(p.x, p.z, p.y + 0.4) - 0.02);
  }
  city.clamp(p);
}
let dip = 0, leaving = false, lookN = 0;
const land = (v) => {
  if (grab.flung > 0) {
    grab.flung = 0;
    knocked(3.6, vel.x * 0.8, vel.z * 0.8);
  }
  if (v > 3) audio.step(true, false);
  if (v > 9) {
    dip = 0.9;
    low = 1;
    audio.thud();
    if (v > 11.4) {
      const hit = Math.min(health - 1, (v - 11) * 9);
      if (hit > 0) {
        health -= hit;
        hpT = 5;
        red(Math.min(0.8, 0.25 + hit / 90));
      }
      if (flop > 0) flop = Math.max(flop, 3.9);
      else knocked(3.4 + Math.min(2, (v - 11) * 0.15));
      return;
    }
  }
  // с двух метров на бегу: кувырок, стоя: просел на колени
  const run = Math.hypot(vel.x, vel.z);
  if (v > 7.4 && run > 2.6) {
    sway.roll = 1;
    sway.rx = vel.x / run;
    sway.rz = vel.z / run;
    dip = 0.9;
  } else if (v > 6.6) {
    dip = Math.max(dip, 0.5);
    low = Math.max(low, 0.85);
    sway.stun = Math.max(sway.stun, 0.3);
  }
};
// своя доска: достал на ходу, поехал с той же скоростью
const board = () => {
  if (fly || flop > 0 || life.locked || !playing) return;
  if (life.ride && life.ride !== skate.mine) {
    say('сначала выйди');
    return;
  }
  const v = Math.hypot(vel.x, vel.z), was = air, up = vy;
  if (!third) face = yaw + Math.PI;
  skate.toggle(p, v > 1 ? Math.atan2(vel.x, vel.z) : yaw + Math.PI, v > 1 ? v + 0.8 : 0, was, up);
  if (life.ride) air = false;
};
let wasBag = false, bagA = 0, armor = 0, health = 100, hpT = 0, armT = 0, fallV = [0, 0];
const flash = $('hurt'),
  red = (k) => {
    flash.style.opacity = k;
    setTimeout(() => {
      flash.style.opacity = 0;
    }, 90);
  };
const hurt = (dx, dz) => {
  if (flop > 0 || life.ride || fly || !playing) return false;
  health -= 30;
  hpT = 5;
  shake = Math.max(shake, 0.9);
  red(0.55);
  audio.hit('punch', p);
  jolt(dx, dz, 1);
  if (flop > 0) return true;
  if (health > 0) return false;
  health = 45;
  knocked(3.6, dx * 4.2, dz * 4.2);
  say('тебя вырубили');
  return true;
};
// пуля: хп уходит, на нуле падаешь, но никогда не умираешь
const shot = (d, dx, dz, pal = false, top = false) => {
  if (flop > 0 || fly || !playing) return;
  if (armor > 0) { // броник берёт две трети
    const a = Math.min(armor, d * 0.66);
    armor -= a;
    d -= a;
    if (armor <= 0) say('броник пробит');
  }
  health -= d;
  hpT = 6;
  guns.blood.hit(goreAt.copy(p).setY(p.y + 1.1 - low * 0.5), goreDir.set(dx, 0, dz), 0.8, { f: hero.rig });
  shake = Math.max(shake, 0.55);
  red(0.5);
  audio.hit('flesh', p);
  jolt(dx, dz, Math.min(1.1, 0.35 + d * 0.03));
  if (health > 0) return;
  health = 45;
  if (life.ride) life.leave();
  knocked(6, dx * 3, dz * 3);
  maim = top ? 1 : 0;
  say(pal ? 'тебя подстрелил игрок ' + (pal.name || 'без имени') : 'тебя подстрелили');
  if (pal?.j) died(pal);
};
// игрок бьёт игрока: кулак, бита, нож
const died = (o) => setTimeout(() => net.event([11, o.j % 1e6]), 200),
  beaten = (m, dx, dz, o, code = 0) => {
    if (flop > 0 || fly || !playing || life.ride) return;
    health -= m === CHOP ? 60 : m === 6 ? 40 : m === 5 ? 36 : 20;
    hpT = 6;
    guns.blood.hit(goreAt.copy(p).setY(p.y + 1.3), goreDir.set(dx, 0, dz), m > 4 ? 0.8 : 0.35, {
      f: hero.rig,
      wall: false,
    });
    shake = Math.max(shake, 0.9);
    red(0.55);
    audio.hit(m === CHOP ? 'chop' : m === 6 ? 'stab' : 'punch', p);
    jolt(dx, dz, m === 5 ? 1.35 : 1);
    if (health > 0) return;
    health = 45;
    knocked(m === 5 ? 5 : 4, dx * 4.4, dz * 4.4);
    maim = m === CHOP ? code : 0;
    say('тебя уложил игрок ' + (o.name || 'без имени'));
    died(o);
  };
// обматерить: кто рядом и слышит, тот ответит
let swearT = 0, deaf = 2;
const swear = (i = Math.floor(Math.random() * SWEAR.length), quiet = false) => {
  if (performance.now() - swearT < 900 || flop > 0) return;
  swearT = performance.now();
  if (third) talk.over({ g: hero.obj, h: 1, o: { face: 0 } }, SWEAR[i], 1.6, 'me');
  else {
    say('— ' + SWEAR[i]);
    talk.voice(SWEAR[i], 'me', p);
  }
  net.event([5, i]);
  if (quiet) return;
  if (!audio.on && deaf-- > 0) setTimeout(() => say('звук выключен: включи в настройках, раздел «звук»'), 1300);
  talk.close();
  const fx1 = -Math.sin(yaw), fz1 = -Math.cos(yaw);
  let b = null;
  for (const f of [...life.folk, ...life.sitters, ...yard.kiosks]) {
    if (f.down) continue;
    const dx = f.g.position.x - p.x, dz = f.g.position.z - p.z, d = Math.hypot(dx, dz) || 1;
    if (d > 9 || Math.abs(f.g.position.y - p.y) > 2.6) continue;
    const w = d - ((dx * fx1 + dz * fz1) / d) * 3;
    if (!b || w < b.w) b = { w, f };
  }
  if (b) {
    setTimeout(() => {
      talk.bark(b.f, 'swear');
      if (!b.f.kiosk && tough(b.f) && Math.random() < 0.7) life.mood(b.f, 'mad', 13);
    }, 1100);
  }
};
const knocked = (s = 2.4, vx = vel.x * 0.6, vz = vel.z * 0.6) => {
  if (life.ride || fly || flop > 0) return;
  if (climb.on) {
    climb.stop();
    air = true;
    vy = 0;
  }
  s = Math.max(s, 3.7);
  sway.roll = sway.stun = 0;
  if (!third) face = yaw + Math.PI;
  fallV = [vx, vz];
  talk?.close();
  flop = s;
  maim = 0;
  brisk = 1;
  shake = Math.max(shake, 1);
  stick.f = stick.s = 0;
  stick.run = stick.lock = false;
};
const home = () => {
  flop = 0;
  health = 100;
  law.reset();
  medics?.reset();
  hands.resupply();
  life.leave();
  if (fly) flyB(false);
  fly = false;
  third = touch;
  pose(START[0], world.height(START[0], START[1], 0), START[1], yaw0, 0.1, false);
  say(TOWN ? 'снова в центре' : 'снова у подъезда');
};
const tmp2 = new THREE.Vector3();
const V0 = (run) => (run ? 22 : 8);

// дальние мелочи не рисуем: в тумане их не видно
// лифт, крыша, велик, скутер, соседи
const yaw0 = yaw,
  hp = (u, n) => [mainAt.o.x + mainAt.u.x * u + mainAt.n.x * n, mainAt.o.z + mainAt.u.z * u + mainAt.n.z * n],
  out = Math.atan2(mainAt.n.x, mainAt.n.z);
const routes = [
  ...walks.filter((w) => w.p.length > 6).map((w) => w.p),
  ...D.roads.filter((q) => q.k === 'footway' && q.p.every((v) => Math.hypot(...v) < 175)).map((q) => q.p),
  // дорожки и тротуары вокруг двора: к магазину, остановкам, рампе; сквозь стены никто не ходит
  ...city.roads.filter((r) => r.c > 2 && r.p.some((v) => Math.hypot(v[0] + 30, v[1] - 60) < 320)).map((r) => r.p)
    .filter((P) =>
      P.every((v, i) => {
        const a = P[Math.max(0, i - 1)], n = Math.ceil(Math.hypot(v[0] - a[0], v[1] - a[1]) / 2) || 1;
        for (let k = 1; k <= n; k++) {
          const x = a[0] + (v[0] - a[0]) * k / n, z = a[1] + (v[1] - a[1]) * k / n, q = { x, y: 0, z };
          world.resolve(q, 0.3);
          if (Math.hypot(q.x - x, q.z - z) > 0.12) return false;
        }
        return true;
      })
    ),
];
const seat =
  benches.filter((b) => !b.blue).map((b) => ({ ...b, d: Math.hypot(b.x - mainAt.o.x, b.z - mainAt.o.z) })).sort((
    a,
    b,
  ) => a.d - b.d)[0];
// кто стоит и болтает: у подъезда и у магазина, лицом друг к другу
// кто где стоит: гопники на кортах, нарики за гаражами, алкаши у магазина, садик на площадке
const market = buildMarket(scene, world, G, lite);
// город с жителями: свои прохожие, огородники, лавочки и скотина
const village = LIVELY && makeVillage({ city, world, near0: START });
const WALK = village
    ? village.walk
    : lite
    ? [0, 29, 2, 22, 9, 31, 10, 45, 39, 40].slice(0, Q.by(10, 10, 8, 5))
    : [0, 29, 2, 9, 22, 10, 8, 31, 11, 32, 12, 30, 13, 23, 45, 48, 38, 39, 40, 41, 42, 43, 44],
  KIDS = village ? [] : (lite ? [34, 35] : [34, 35, 36, 37]).map((k) => ({ x: 49, z: -36, r: 5, k }));
if (!TOWN || village) { // школьники во дворе ближайшей школы
  const away = (q) => TOWN ? Math.hypot(q[0] - START[0], q[1] - START[1]) : Math.hypot(...q);
  const mid = (b) => [0, 1].map((i) => b.p.reduce((a, q) => a + q[i], 0) / b.p.length);
  const school = city.B.filter((b) => b.st === 2 && b.lv > 2).map(mid)
    .sort((a, b) => away(a) - away(b))[0];
  if (school) {
    const spot = { x: school[0], y: 0, z: school[1] + 30 };
    world.resolve(spot, 2);
    for (const k of lite ? [46, 47] : [45, 46, 47, 48, 49, 50]) KIDS.push({ x: spot.x, z: spot.z, r: 9, k });
  }
}
const crewAt = (L) => {
  const put = (x, z, k, to, pose) => {
    const q = { x, y: G.height(x, z), z };
    world.resolve(q, 0.5);
    L.push({ x: q.x, z: q.z, a: Math.atan2(to[0] - q.x, to[1] - q.z), k, pose });
  };
  const q = shops.portals[0], trio = [[6, -62], [7.5, -60.6], [5.6, -59.9]], C = [6.4, -60.8];
  trio.slice(0, lite ? 2 : 3).forEach(([x, z], i) => put(x, z, 26 + i, C, 'squat'));
  put(24, -88, 24, [25, -87]);
  if (!lite) put(25.4, -87, 25, [24, -88]);
  if (q) {
    const c = Math.cos(q.yaw), n = Math.sin(q.yaw), X = q.a[0] - c * 4, Z = q.a[2] + n * 4;
    put(X, Z, lite ? 23 : 5 + 17, [X + 1, Z]);
    if (!lite) L.at(-1).k = 23;
  }
  put(45.5, -32, 33, [49, -36]);
  if (q) { // компания под магазином: справа мужики с бутылками, слева модные
    const c = Math.cos(q.yaw), n = Math.sin(q.yaw), at = (u, v) => [q.a[0] + c * u + n * v, q.a[2] - n * u + c * v];
    const all = PEOPLE.map((o, i) => (o.pub ? [o.pub, i] : null)).filter(Boolean);
    for (const [w, u0, v0, N] of [[1, 7.2, 2.6, touch ? 2 : 4], [2, -8.2, 2.8, touch ? 2 : 3]]) {
      const L1 = all.filter((e) => e[0] === w).slice(0, N);
      L1.forEach(([, k], i) => {
        const a = (i / L1.length) * 6.283 + 0.5;
        put(
          ...at(u0 + Math.cos(a) * 1.15, v0 + Math.sin(a) * 0.95),
          k,
          at(u0, v0),
          PEOPLE[k].squat ? 'squat' : undefined,
        );
        L.at(-1).talk = 1;
      });
    }
  }
};
const standAt = () => {
  const L = [],
    pair = (x, z, dx, dz, a, b, job) => {
      const l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l;
      L.push({ x: x - ux * 0.5, z: z - uz * 0.5, a: Math.atan2(ux, uz) + 0.18, k: a, talk: 1 }, {
        x: x + ux * 0.5,
        z: z + uz * 0.5,
        a: Math.atan2(-ux, -uz) + 0.1,
        k: b,
        talk: 1,
      });
    };
  for (const [u, n] of [[-6.5, 6.4], [6.8, 6.6], [-8.5, 6.8], [8.8, 7], [-3, 7.2], [3.4, 7.4], [-11, 6.6]]) {
    const [x, z] = hp(u, n), q1 = { x, y: G.height(x, z), z };
    world.resolve(q1, 1.1);
    if (Math.hypot(q1.x - x, q1.z - z) > 0.02 || (seat && Math.hypot(seat.x - x, seat.z - z) < 2.6)) continue;
    pair(x, z, mainAt.u.x, mainAt.u.z, 6, 4);
    break;
  }
  const q = shops.portals[0];
  if (q) {
    const c = Math.cos(q.yaw), n = Math.sin(q.yaw);
    pair(q.a[0] + c * 2.7, q.a[2] - n * 2.7, c, -n, 7, 3);
  }
  market.spots.slice(0, lite ? 2 : 5).forEach((q, i) => {
    L.push({ x: q.x, z: q.z, a: q.a, k: [1, 5, 8, 7, 2][i], talk: 1 });
  });
  for (const [i, k] of [[0, 5], [1, 9], [4, 7], [7, 3], [9, 1], [12, 7], [13, 8], [14, 2]]) {
    const c = shops.clerks[i];
    if (c) L.push({ shop: c.shop, x: c.x, y: c.y, z: c.z, a: c.a, k: k === 9 ? 10 : k, talk: 1 });
  }
  crewAt(L);
  L.push(...partyStands(Q.low ? 2 : lite ? 1 : 0)); // день рождения у углового магазина
  {
    const c = shops.clerks.at(-1); // и продавщица в нём
    if (c) L.push({ shop: c.shop, x: c.x, y: c.y, z: c.z, a: c.a, k: 7, talk: 1 });
  }
  {
    const o = autos.cars.find((q) => q.tag === 'uaz'),
      v = new THREE.Vector3(),
      at = (u, w) => autos.W(o, u, 0, w, v).clone(),
      A = at(0.5, -1.75),
      B = at(-0.6, -1.75),
      d = Math.atan2(B.x - A.x, B.z - A.z);
    L.push({ x: A.x, z: A.z, a: d - 0.3, k: 14, talk: 1 }, { x: B.x, z: B.z, a: d + Math.PI + 0.3, k: 15, talk: 1 }); // двое у машины
    for (const [x, z, a, k] of EXTRA.tih) {
      const q1 = { x, y: G.height(x, z), z };
      world.resolve(q1, 0.45);
      L.push({ x: q1.x, z: q1.z, a, k });
    }
    // ещё наряд у магазина и тяжёлый патруль, который появляется по розыску
    const s = shops.portals[0];
    if (s && !lite) {
      const c = Math.cos(s.yaw), n = Math.sin(s.yaw);
      for (const [e, k] of [[-3.4, 14], [-4.6, 15]]) {
        const q1 = { x: s.a[0] + c * e, y: 0, z: s.a[2] - n * e };
        world.resolve(q1, 0.45);
        L.push({ x: q1.x, z: q1.z, a: s.yaw + (k === 14 ? 0.5 : -0.4), k, talk: 1 });
      }
    }
    for (const k of SQUAD) L.push({ x: A.x, z: A.z, a: 0, k });
    for (const k of [20, 21]) L.push({ x: A.x, z: A.z, a: 0, k });
  }
  return L;
};
await breath(73);
const yard = buildYard({ scene, D, M, world, G, near, trees, hp, out, porches, benches, stair, lite });
const fete = newYear({
  scene,
  T,
  world,
  G,
  trees,
  city,
  home: [28.2, -12.5], // место свободно и на компьютере, и на телефоне: ёлка у всех одна
  px: () => TH() * pr * 0.8,
  free: (x, z, r) => {
    for (const t of trees) if (Math.hypot(t.x - x, t.z - z) < r + (t.k === 'bush' ? 0.7 : 1.1)) return false;
    for (const o of autos.cars) if (Math.hypot(o.x - x, o.z - z) < r + 2.6) return false;
    for (const c of world.circles) if (Math.hypot(c[0] - x, c[1] - z) < r + c[2] + 0.3) return false;
    for (const s of world.segs) {
      const dx = s.bx - s.ax,
        dz = s.bz - s.az,
        u = clamp(((x - s.ax) * dx + (z - s.az) * dz) / (dx * dx + dz * dz || 1), 0, 1);
      if (Math.hypot(s.ax + dx * u - x, s.az + dz * u - z) < r + 0.3) return false;
    }
    for (let i = 0; i < 8; i++) {
      const a = i * 0.785, q = r * 0.7, u = x + Math.cos(a) * q, v = z + Math.sin(a) * q;
      if (G.roadAt(u, v) > 0.2 || G.walkAt(u, v) > 0.35) return false;
    }
    return true;
  },
});
await breath(77);
let inkTold = 0;
const paintUp = (k) => { // баллон и маркер под рукой, даже если в ячейках одни стволы
  hands.pick(hands.mode === k ? 0 : k);
  if (hands.mode !== k || inkTold > 1) return;
  inkTold++;
  say(
    touch
      ? 'подойди к стене, держи огонь и веди. Капля: цвета и кэпы'
      : 'подойди к стене, держи левую кнопку и веди мышкой. R: цвета и кэпы',
  );
};
const talk = makeTalk({
  scene,
  cam: cam.position,
  audio,
  say,
  touch,
  hooks: {
    // разговоры со двора сквозь стены подъезда не видны
    walled: (q) => !!world.insideStairs?.(p.x, p.z, p.y) && !world.insideStairs(q.x, q.z, q.y),
    items: () => hands.refresh(),
    burnt: () => hands.burns,
    bottles: () => hands.count,
    sell: () => hands.sell(),
    swore: () => swear(undefined, true),
    rob: (f) => {
      talk.close();
      if (f.kiosk) crew.till(f, 'kiosk');
      else crew.rob(f);
    },
    fight: (f) => {
      talk.close();
      life.mood(f, 'mad', 16);
      talk.bark(f, 'swear');
    },
    granny: (f) => setTimeout(() => life.granny(f), 500),
  },
});
let law = null, guns = null, pack = null;
await breath(79);
const skate = makeSkate({
  scene,
  world,
  G,
  relief,
  places: [
    [SPOT.x - 9.5, SPOT.z + 4.2, 1.2],
    [SPOT.x - 6.6, SPOT.z + 4.6, 2.2],
    [SPOT.x + 6, SPOT.z + 4.7, 0.4],
    [SPOT.x + 9, SPOT.z - 4.8, 1.9],
    [SPOT.x - 9, SPOT.z - 5, 2.6],
    [...hp(3.4, 2.6), out + 1.4],
    ...(EXTRA.board || []),
  ],
});
Object.assign(skate.api, {
  turn: (d) => {
    yaw += d;
  },
  floor: (x, z, t, v = 0) => {
    knocked(3.2, x, z);
    brisk = 1.9; // со скейта падают часто: полежал полсекунды и вскочил
    flop = 0.7 + life.rag.RISE / brisk;
    if (v < -1) {
      air = true;
      vy = v;
    }
    say(t);
  },
  say,
  riding: () => life.ride,
  mount: (o) => life.mount(o),
  meter: (k) => {
    const o = $('bal');
    o.hidden = k === null;
    if (k !== null) o.firstElementChild.style.transform = `rotate(${(-k * 62).toFixed(1)}deg)`;
  },
  sparks: (at, h, v, steel) =>
    fx.burst({ x: at.x, y: at.y + 0.04, z: at.z }, steel ? 3 : 2, {
      color: steel ? '#ffc46b' : '#b9b3a6',
      spread: [0.05, 0.02, 0.05],
      vel: [-Math.sin(h) * v * 0.25, 0.9, -Math.cos(h) * v * 0.25],
      kick: 1,
      size: steel ? 0.012 : 0.016,
    }),
  dust: (at) =>
    fx.burst({ x: at.x, y: at.y + 0.02, z: at.z }, 2, {
      color: '#8f8b82',
      spread: [0.2, 0.01, 0.2],
      vel: [0, 0.5, 0],
      kick: 0.7,
      size: 0.012,
    }),
  event: (e) => net.event(e),
  leave: () => life.leave(),
  sound: (k, at) => audio.hit(k, at),
  roll: (v, h, k) => audio.roll(v, h, k),
  shake: (k) => {
    shake = Math.max(shake, k);
  },
});
// метро: три станции на восточной ветке. Каждый вход ведёт на соседнюю станцию
{
  const L = city.metro,
    go = (a, b, way) => {
      const at = (q) => [q.x, 0, q.z],
        out = (q) => [q.x + q.nx * 1.6, at(q)[1], q.z + q.nz * 1.6];
      shops.portals.push({
        a: at(a),
        b: out(b),
        yaw: Math.atan2(-b.nx, -b.nz),
        yawIn: Math.atan2(-b.nx, -b.nz),
        in: way,
        metro: true,
      });
    };
  // в остальном городе линию не знаем: каждый вход ведёт на одну из ближайших станций
  if (TOWN && L.length > 1) {
    const mid = (S) => [S.reduce((s, q) => s + q.x, 0) / S.length, S.reduce((s, q) => s + q.z, 0) / S.length];
    const M = L.map(mid);
    L.forEach((S, i) => {
      const to = M.map((m, j) => ({ j, d: Math.hypot(m[0] - M[i][0], m[1] - M[i][1]) })).filter((e) => e.j !== i)
        .sort((a, b) => a.d - b.d).slice(0, 2);
      S.forEach((q, k) => {
        const { j } = to[k % to.length], T = L[j], dx = M[j][0] - M[i][0], dz = M[j][1] - M[i][1];
        const way = Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 'восток' : 'запад') : dz > 0 ? 'юг' : 'север';
        go(q, T[k % T.length], `метро: одна станция на ${way}`);
      });
    });
  }
  if (!TOWN) {
    L.forEach((S, i) =>
      S.forEach((q, k) => {
        const east = i === 0 || (i === 1 && k === 0), to = L[i + (east ? 1 : -1)];
        go(q, to[k % to.length], east ? 'метро: одна станция на восток' : 'метро: одна станция на запад');
      })
    );
  }
}
life = await makeLife({
  progress: (fraction) => breath(80 + Math.round((touch ? 18 : 9) * fraction), 50),
  boards: skate.boards,
  autos,
  shops,
  scene,
  world,
  G,
  stair,
  flat,
  flat2,
  hero,
  paths: village ? village.paths : routes,
  wide: village
    ? village.wide
    : city.roads.filter((q) => !TOWN && q.c > 2 && !q.door && q.p.every((v) => Math.hypot(v[0] + 30, v[1] - 60) >= 320))
      .map((
        q,
      ) => q.p),
  lite,
  seats: seat
    ? [[-0.45, 1], [0.42, 5]].map(([k, q]) => ({
      x: seat.x + Math.cos(seat.a) * k - Math.sin(seat.a) * 0.02,
      z: seat.z - Math.sin(seat.a) * k,
      a: seat.a,
      k: q,
    })).concat(village?.seats || [])
    : [],
  stands: village ? [...standAt().filter((s) => !s.shop && !PEOPLE[s.k].pub), ...village.stands] : standAt(),
  kids: KIDS,
  rides: [['bike', 6.0, 3.3, 1.9], ['moped', 7.9, 4.0, 0.7]].map(([kind, u, n, a]) => {
    const [x, z] = hp(u, n);
    return { kind, x, z, a: out + a };
  }),
  api: {
    dark: () => N.n.value > 0.8,
    p,
    M,
    talk,
    walkers: WALK,
    clear: (P) => city.clear(P),
    yaw: () => yaw,
    first: () => !third,
    flop: () => flop > 0 || !playing || fly,
    dir: () => new THREE.Vector3(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)),
    armory: () => armory.open(),
    emptied: (o) => emptied(o),
    heal: (f) => {
      if (health >= 100) {
        talk.over(f, 'Здоровый ты, не мешай работать.');
        return;
      }
      health = 100;
      audio.hit('tick', p);
      talk.over(f, 'Перевязал. Больше не лезь.');
      say('подлатали');
    },
    hurt,
    crime: (...a) => law?.crime(...a),
    fight: (...a) => guns.fight(...a),
    floor: (dx, dz, t) => {
      knocked(3.4, dx, dz);
      say(t);
    },
    cam: cam.position,
    say,
    bail: (vx, vz, v) => {
      audio.hit('fall', p);
      health = Math.max(5, health - (v - 5) * 3);
      hpT = 5;
      knocked(3.8 + v * 0.05, vx * 0.95, vz * 0.95);
    },
    tp: (x, y, z, a) => {
      p.set(x, y, z);
      eyeY = y;
      vy = 0;
      air = false;
      vel.set(0, 0, 0);
      if (a !== null) {
        yaw = a;
        pitch = 0;
      }
    },
    look: (a) => {
      yaw = a;
    },
    turn: (d) => {
      yaw += d;
    },
    door: (on) => audio.hit(on ? 'creak' : 'slam', p),
  },
});

// ── онлайн и выбор персонажа ──
let zoo = null, crew = null, broken = null;
let startShow = false, inHand = () => 0; // руки появятся ниже, а сеть может спросить раньше
const net = makeNet({
  scene,
  T,
  life,
  autos,
  say,
  me: () => ({
    x: p.x,
    y: fly ? p.y - PLAYER.eye : eyeY,
    z: p.z,
    a: (life.ride?.bus ? null : life.ride?.a) ?? (playing && !third ? yaw + Math.PI : face),
    low,
    air,
    fly,
    down: flop > 0,
    maim: flop > 0 ? maim : 0,
    held: !!grab.k,
    climb: climb.on,
    ride: life.rideNo(),
    tune: life.ride?.car && !life.seat ? autos.tuned(life.ride) : '',
    st: life.ride?.st || 0, // на лавке и в автобусе ни руля, ни направления нет
    look: me.look,
    name: me.name,
    item: playing && !fly ? inHand() : 0,
  }),
  onItem: (q, k) => hands.wear(q, k),
  onMaim: (...a) => hands.maim(...a),
  onPaint: (L, o) => hands.graf?.read(L, o),
  onCount: (n) => {
    chip.textContent = n > 1 ? `онлайн: ${n}${touch ? '' : ', Tab'}` : n ? 'онлайн, пока один' : 'играешь один';
    micB.hidden = !voice || !n || !navigator.mediaDevices?.getUserMedia;
  },
  onEvent: (
    e,
    o,
  ) => (e[0] > 16
    ? hands.remote(e, o)
    : e[0] === 16
    ? audio.hit('horn', { x: o.x, y: o.y, z: o.z })
    : e[0] > 12
    ? pack.remote(e, o)
    : e[0] === 12
    ? skate.heard(e, o, p)
    : hands.remote(e, o)),
  onPower: (w) => force?.read(w),
  broken: {
    read: (L) => broken?.read(L),
    get rows() {
      return broken?.rows;
    },
  },
  boss: {
    read: (w) => boss.read(w),
    get order() {
      return boot.on ? null : boss.order;
    },
  },
  onMic: (on) => {
    micB.textContent = on ? 'микрофон включён' : 'микрофон выключен';
    micB.setAttribute('aria-pressed', on);
  },
});
const micKeep = () => {
  try {
    localStorage.setItem('rayon.mic', net.mic ? '0' : '1');
  } catch { /* хранилища нет */ }
  net.toggleMic();
};
micB.onclick = () => {
  micKeep();
  micB.blur();
};
// микрофон включается сам при входе, если игрок сам его раньше не выключал; разрешение спросит браузер
let micAsked = false;
const micAuto = () => {
  if (micAsked || !voice || net.mic) return;
  let off = false;
  try {
    off = localStorage.getItem('rayon.mic') === '0';
  } catch { /* хранилища нет */ }
  if (off) {
    micAsked = true;
    return;
  }
  if (net.online) {
    micAsked = true;
    net.toggleMic();
  }
};
const dress = () => {
  pack?.stop();
  if (cut) cut.gone = true;
  cut = null;
  hero.free();
  hero = makeHero(T, me.look);
  scene.add(rigid(hero.obj));
  hands.dress();
};
// ── кулак, бутылки, спички ──
let handsAt = false;
const bottles = [];
{
  const rb = rng(314), ok = (x, z) => near(x, z) > 0.4;
  for (const b of benches.slice(0, 26)) {
    if (rb() < 0.6) {
      const x = b.x + rb.range(-1.2, 1.2), z = b.z + rb.range(-1.2, 1.2);
      if (ok(x, z)) bottles.push([x, z]);
    }
  }
  for (const b of bins) {
    const x = b[0] + rb.range(-1.3, 1.3), z = b[1] + rb.range(-1.3, 1.3);
    if (ok(x, z)) bottles.push([x, z]);
  }
  for (
    const [x, z] of [
      [24, -84],
      [27.5, -79.5],
      [33, -80],
      [18, -30.5],
      [20.6, -36],
      [-44, 22],
      [-36, 30],
      [-231, 65.4],
      [-20, -13],
      [4, 118],
      [12, -50],
    ]
  ) if (ok(x, z)) bottles.push([x, z]);
  for (const f of [0, 1, 3, 5]) bottles.push([...stair.W(-1.05, -0.6), stair.F(f), true]);
  for (const [x, z, y] of shops.bottles) bottles.push([x, z, y, true]);
}
const hands = makeHands({
  scene,
  cam,
  world,
  G,
  stair,
  autos,
  fx,
  life,
  audio,
  shops,
  places: bottles,
  api: {
    p,
    say,
    talk,
    quick: (k) => pack.quick(k),
    zoo: () => zoo,
    birds: () => birds,
    crime: (...a) => law?.crime(...a),
    yaw: () => yaw,
    pitch: () => pitch,
    recoil: (dx, dz, k) => jolt(dx, dz, k),
    kick: (u, s) => {
      pitch = Math.min(1.45, pitch + u);
      yaw += s;
      armT = 25;
    },
    aim: (v, eye) => aimDir(v, eye),
    touch,
    slain: (o) => o?.j && died(o),
    den: (q) => flat2.inside(q.x, q.z, q.y - 1.5),
    speed: () => speed,
    get solids() {
      return solids;
    },
    hero: () => hero,
    sleeve: () => [me.look[1], me.look[4], me.look[12], me.look[16]],
    eye: () => {
      const o = life.ride;
      if (o?.car) return autos.W(o, ...autos.seatK(o, life.seat).eye, tmp2);
      return tmp2.set(p.x, eyeY + PLAYER.eye - low * 0.72 - 0.06, p.z);
    },
    // откуда стреляем: 0 на ногах, 1 со скейта, 2 из машины
    seat: () => (life.ride?.car ? 2 : life.ride?.pose ? 1 : 0),
    // стекло, в которое стреляем изнутри, вылетает
    pane: (v) => {
      const o = life.ride, s = Math.sin(o.a), c = Math.cos(o.a), u = v.x * s + v.z * c, w = -v.x * c + v.z * s;
      const back = life.seat > 1;
      const id = Math.abs(w) > Math.abs(u) * 0.8 ? (back ? 'b' : 'f') + (w > 0 ? 'r' : 'l') : u > 0 ? 'ws' : 'rs';
      autos.smash(o, id, [v.x * 3, 1, v.z * 3]);
    },
    dir: (v) => v.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)),
    shake: (k) => {
      shake = Math.max(shake, k);
    },
    event: (e) => net.event(e),
    lite,
    palette: () => inks.open(),
    paint: {
      surface: makeSurface({
        R,
        scene,
        keep: () => autos.cars.map((o) => o.live?.root),
        skip: () => [life.ride?.live?.root, ...busRide.buses.map((c) => c.bus.g)],
      }),
      things,
      send: (L) => net.paint(L),
      others: () => [...net.others.values()],
      born: () => net.born,
      mine: () => net.born % 1e9,
      self: () => hero.rig,
      folk: () => [...life.folk, ...life.sitters],
      ride: () => life.ride,
      tagged: (f) => { // разрисовал живого человека: ему это не нравится
        if (f.down || f.mood || f.talking) return;
        talk.over(
          f,
          ['Э! Ты чё делаешь?!', 'Куртка новая, бля!', 'Совсем уже? Я тебе щас порисую!', 'Отмывать кто будет?!'][
            Math.floor(Math.random() * 4)
          ],
        );
      },
    },
    mates: () => net.others.values(),
    tag: () => net.tag,
    // попал в того, кто сидит в машине. true, если насмерть
    riderHit: (o, k, dmg) => {
      const who = crews.hurt(o, k, dmg);
      if (!who) {
        if (o.kit || o.tag === 'uaz') law.crime('cop', p, null);
        else law.crime('gun', p, null);
        return false;
      }
      if (law.lost(o, who, k)) law.add(0.55);
      else {
        law.crime('gun', p, null);
        traffic.lost(o, who, k);
      }
      return true;
    },
    lift: (x, z) => relief.at(x, z) - relief.at(p.x, p.z),
    beaten,
    feed: (k, o) => {
      const a = k === net.tag ? 'ты' : net.byTag(k)?.name || 'кто-то';
      say(a + ' уложил игрока ' + (o.name || 'без имени'));
    },
    floor: (dx, dz, t = 'тебя сбили с ног') => {
      knocked(3.2, dx, dz);
      say(t);
    },
  },
});
inHand = () => hands.mode;
// ── лазание, физика и взрывы ──
const climb = makeClimb({
  world,
  autos,
  closed: (q) => !!world.insideStairs?.(q.x, q.z, q.y) || flat2.inside(q.x, q.z, q.y) || !!life.ride,
});
const loose = makeLoose({ scene, world, autos, life, audio, G }),
  boom = makeBoom({
    scene,
    T,
    world,
    fx,
    autos,
    life,
    audio,
    loose,
    hands,
    lite,
    api: {
      p,
      say,
      red,
      zoo: () => zoo,
      birds: () => birds,
      trees: (c, R, k, mine, set) => {
        wreck.blast(c, R, k, { mine, set });
        breakable.blast(c, R, k);
        smash.blast(c, R);
        glass.blast(c, R, guns.cast);
        lamps.blast(c, R);
        wreck.sweep(c, R, k, { mine });
      },
      event: (e) => setTimeout(() => net.event(e), 140),
      shake: (k) => {
        shake = Math.max(shake, k);
      },
      floor: (dx, dz, t, m = 0) => {
        const was = flop > 0;
        knocked(3.6, dx, dz);
        if (!was && flop > 0) maim = m;
        say(t);
      },
      scar: (c, R) => guns.scars.blast(c, R, guns.cast),
      flash: (d) => {
        flashK = Math.max(flashK, 1.6 / (1 + d * 0.06));
      },
    },
  });
// ── стволы, розыск, радар ──
const TG = { x: 0, y: 0, z: 0, low: 0, speed: 0, lying: false, car: false },
  solids = [stair.g, ...(flat?.g ? [flat.g] : []), flat2.g];
guns = makeGuns({
  scene,
  world,
  G,
  relief,
  stair,
  shops,
  fx,
  audio,
  autos,
  life,
  api: {
    zoo: () => zoo,
    birds: () => birds,
    lite,
    solids,
    den: (q) => flat2.inside(q.x, q.z, q.y - 1.5),
    snow: () => S.win.value > 0.5,
    crime: (...a) => law.crime(...a),
    glass: (h) => glass.shot(h),
    calm: () => law.stars < 2,
    down: (f) => {
      if (f.o.gear) law.add(0.55);
    },
    rider: (o, from, dir) => crews.ray(o, from, dir),
    take: (k, n) => !life.ride && !fly && playing && hands.give2(k, n, true),
    armed: () => (hands.mode > 6 && hands.mode < 19) || hands.mode === CHOP || armT > 0 || law.stars > 2,
    shot,
    target: () => {
      TG.x = p.x;
      TG.y = p.y;
      TG.z = p.z;
      TG.low = low;
      TG.speed = speed;
      TG.lying = flop > 0 || !playing || fly;
      TG.car = !!life.ride;
      return TG;
    },
  },
});
// сбили машиной или взрывом: брызги, насмерть: лужа
const goreAt = new THREE.Vector3(), goreDir = new THREE.Vector3();
life.bleed = (f, vx, vz) => {
  if (f.o.safe) return;
  if (vx === undefined) guns.blood.pool(f);
  else guns.blood.hit(goreAt.copy(f.g.position).setY(f.g.position.y + 1), goreDir.set(vx, 0, vz), 1.2, { f });
};
// куда целимся: от третьего лица сперва смотрим, что под прицелом у камеры, потом стреляем туда из рук
const aimP = new THREE.Vector3(),
  aimDir = (v, eye) => {
    v.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
    if (third) {
      const k = camD + 0.5;
      aimP.copy(cam.position).addScaledVector(v, k);
      aimP.y -= relief.at(aimP.x, aimP.z) - relief.at(p.x, p.z);
      const h = guns.cast(aimP, v, 120, { cars: false });
      v.set(h.at.x - eye.x, h.at.y + relief.at(h.at.x, h.at.z) - relief.at(p.x, p.z) - eye.y, h.at.z - eye.z)
        .normalize();
    }
    if (touch) {
      let b = null;
      for (const f of life.folk) {
        if (f.gone || f.down || !(f.mood?.k === 'mad' || f.o.gear)) continue;
        const q = f.g.position,
          dx = q.x - eye.x,
          dz = q.z - eye.z,
          dy = q.y + 1.15 + relief.at(q.x, q.z) - relief.at(p.x, p.z) - eye.y,
          d = Math.hypot(dx, dy, dz) || 1,
          c = (dx * v.x + dy * v.y + dz * v.z) / d;
        if (c > 0.985 && d < 60 && (!b || c > b.c)) b = { c, d, dx, dy, dz };
      }
      if (b) v.set(b.dx, b.dy, b.dz).divideScalar(b.d);
    }
    return v;
  };
buildHotel(scene);
const streets = nameStreets({ D, city, home: [mainAt.o.x, mainAt.o.z] }),
  signs = buildStreetSigns({ scene, D, city, streets, world, height: G.height, inside, lite });
const nav = makeNav({
    D,
    city,
    streets,
    homes: new Set(),
    places: TOWN ? townPlaces(D.town, city) : [
      { x: mainAt.o.x, z: mainAt.o.z, kind: 'home' },
      ...(shops.portals[0] ? [{ x: shops.portals[0].a[0], z: shops.portals[0].a[2], kind: 'shop' }] : []),
      { x: SPOT.x, z: SPOT.z, kind: 'skate' },
      { x: world.bay.x, z: world.bay.z, kind: 'tune' },
      ...shops.portals.filter((q) => q.in.endsWith('оружейный')).map((q) => ({ x: q.a[0], z: q.a[2], kind: 'gun' })),
      ...city.metro.map((L) => ({ x: L[0].x, z: L[0].z, kind: 'metro' })),
      ...shops.portals.filter((q) => q.flat).map((q) => ({ x: q.a[0], z: q.a[2], kind: 'flat' })),
    ],
  }),
  fade = $('fade'),
  war = $('war'),
  warS = war.querySelector('p'),
  warB = war.querySelector('div'),
  warV = war.querySelector('.vest');
law = makeLaw({
  autos,
  life,
  world,
  nav,
  talk,
  audio,
  say,
  api: {
    p,
    mode: () => (TOWN ? 0 : boss.on ? cfg.cops : Math.max(1, cfg.cops)),
    live: () => playing && !fly,
    hidden: () =>
      life.locked || pack.hidden(p) || !!flat?.inside(p.x, p.z, p.y) ||
      flat2.inside(p.x, p.z, p.y),
    lying: () => flop > 0,
    // за спиной у камеры: можно тихо убрать
    behind: (q) => (cam.position.x - q.x) * Math.sin(yaw) + (cam.position.z - q.z) * Math.cos(yaw) < -4,
    dummy: new THREE.Vector3(),
    floor: (dx, dz, t) => {
      knocked(3.6, dx, dz);
      say(t);
    },
    news: (k) => {
      const t = {
        wanted: 'тебя ищет патруль',
        riot: 'вызвали подкрепление',
        buh: 'за тобой выслали буханку',
        sev: 'едет чёрная семёрка',
        quiet: 'за тебя взялся Отдел тишины',
        army: 'на район заехали военные',
        tigr: 'военные подогнали броневик',
      }[k];
      if (t) say(t);
    },
    busted: () => {
      fade.textContent = 'приняли';
      fade.classList.add('on');
      setTimeout(() => {
        home();
        guns.clear();
        say('отпустили под подписку');
        fade.classList.remove('on');
      }, 1500);
    },
  },
});
const medics = makeMedics({
  scene,
  autos,
  life,
  world,
  nav,
  talk,
  say,
  api: { p, dummy: new THREE.Vector3(), quiet: () => !law.stars && law.state === 'post' },
});
life.busy = (f) => !!medics?.job && medics.job.f === f && medics.state === 'work';
const bodies = [];
const emptied = (o) => { // сел за руль вместо убитого: тот остаётся на асфальте
  crews.clear(o).forEach((b, i) => {
    const g = new THREE.Group(), q = autos.W(o, 0.3 - (i >> 1) * 0.9, 0, (i % 2 ? 1 : -1) * (o.S.W + 1.25));
    g.add(b);
    g.position.set(q.x, world.height(q.x, q.z, o.pos.y + 0.4), q.z);
    g.rotation.y = o.a + 0.4 + i;
    scene.add(rigid(g));
    bodies.push(g);
    if (bodies.length > 6) bodies.shift().removeFromParent();
  });
};
const crews = makeOccupants({ autos, light: () => S.k === 'summer', lite });
// дальше этого расстояния люди рисуются одним куском
const farFolk = makeFarFolk({
  list: [() => life.folk, () => crews.seen()],
  reach: () => (lite ? [20, 17, 14, 11] : [30, 26, 22, 18])[tier],
  lite,
});
const corpses = makeCorpses({ scene, world, life, medics, talk, audio, player: () => p, lite });
life.bury = corpses.bury;
if (medics) nav.medic = () => (medics.state === 'idle' ? null : medCar.pos);
// звери двора; подстреленную ворону тоже можно поднять
const gripV = new THREE.Vector3(),
  grip = () =>
    gripV.set(
      p.x - Math.sin(yaw) * 0.55 + Math.cos(yaw) * 0.12,
      eyeY + (third ? 1.12 : 1.22),
      p.z - Math.cos(yaw) * 0.55 - Math.sin(yaw) * 0.12,
    );
zoo = makeZoo({
  scene,
  world,
  nav,
  audio,
  talk,
  fx,
  say,
  life,
  herd: village?.herd,
  api: {
    gore: (at, dir) => guns.blood.hit(at, dir, 0.7, { size: 0.7 }),
    pet: (o) => {
      if (o.kind === 'cow') health = Math.min(100, health + 30);
      if (o.fur === 'ginger' && talk.bag.q.vas === 1) {
        talk.bag.q.vas = 2;
        talk.save();
        say('это Васька! расскажи бабе Люде');
      }
    },
    p,
    cam: cam.position,
    home: village ? START : PLAYER.start,
    yaw: () => yaw,
    speed: () => speed,
    grip,
    crime: (...a) => law.crime(...a),
    bite: (dx, dz, wolf) => {
      if (flop > 0 || fly || !playing) return;
      health -= 9;
      hpT = 5;
      shake = Math.max(shake, 0.6);
      red(0.4);
      audio.hit('stab', p);
      jolt(dx, dz, 0.7);
      if (health <= 0) {
        health = 45;
        knocked(4, dx * 3, dz * 3);
        say(wolf ? 'загрызли волки' : 'загрызли собаки');
      }
    },
  },
});
const settlers = village?.run({ life, talk, api: { p, cam: cam.position, yaw: () => yaw } });
// большая улица живёт: автобусы, поток, люди на остановках
const traffic = makeTraffic({
  scene,
  world,
  city,
  autos,
  life,
  nav,
  audio,
  say,
  D,
  shops,
  stops: EXTRA.halts,
  people: (lite ? [0, 9, 10] : [0, 9, 10, 3, 8, 30, 13]).map((k) => PEOPLE[k]),
  lite,
  api: {
    p,
    cam: cam.position,
    live: () => playing && !fly,
    mine: () => (life.ride?.car && !life.seat ? life.ride : null),
    seat: (o, L, t) => crews.seat(o, L, t),
    shout: (f, s) => talk.over(f, s),
    crime: (...a) => law.crime(...a),
    struck: (vx, vz, v) => {
      if (flop > 0 || fly || life.ride || !playing) return;
      health = Math.max(0, health - v * 7);
      hpT = 6;
      red(0.6);
      audio.hit('thump', p);
      if (health <= 0) health = 45;
      knocked(3.4 + v * 0.15, vx * 0.95, vz * 0.95);
      say('тебя сбили');
    },
  },
});
// там, где автобус встаёт у остановки, деревьям не место
for (const h of traffic.halts) {
  const off = Math.max(5.2, Math.min(h.off - 3.8, 7.5));
  for (let u = -26; u <= 10; u += 2) {
    const q = traffic.at(h.s + u * h.dir, h.dir, off);
    for (const o of trees) {
      if (o.e && !o.cut && Math.hypot(o.x - q.x, o.z - q.z) < 2.6) {
        o.cut = true;
        forest.hide(o);
        if (o.c) o.c[0] = o.c[1] = 1e6;
      }
    }
  }
}
life.deck = skate.deck;
const busRide = life.bus = makeBusRide({
  traffic,
  life,
  world,
  audio,
  say,
  talk,
  api: {
    p,
    yaw: () => yaw,
    turn: (d) => {
      yaw += d;
    },
    look: (a) => {
      yaw = a + Math.PI;
      pitch = -0.05;
    },
    tp: (x, y, z) => {
      p.set(x, y, z);
      eyeY = y;
      vy = 0;
      air = false;
    },
    bail: (vx, vz, v) => {
      audio.hit('fall', p);
      health = Math.max(5, health - (v - 3) * 3);
      hpT = 5;
      knocked(3.8 + v * 0.05, vx * 0.95, vz * 0.95);
    },
    // что объявить: ближайшее к остановке место на карте
    near: (h) => {
      const N0 = {
          shop: 'Магазин',
          skate: 'Рампа',
          garage: 'Гаражи',
          home: 'Дворы',
          cop: 'Опорный пункт',
          kiosk: 'Ларёк',
        },
        q = nav.places.filter((o) =>
          N0[o.kind]
        ).map((o) => [Math.hypot(o.x - h.x, o.z - h.z), N0[o.kind]]).sort((a, b) => a[0] - b[0])[0];
      return `Остановка ${q && q[0] < 140 ? q[1] : 'по требованию'}.`;
    },
  },
});
// лес: темнеет, туман густеет, вылезает всякое
const woods = makeForest({
  scene,
  world,
  D,
  life,
  zoo,
  audio,
  say,
  api: {
    p,
    cam: cam.position,
    yaw: () => yaw,
    live: () => playing && !fly,
    flat: () => flop > 0,
    hurt,
    chill: (k) => {
      shake = Math.max(shake, k);
    },
  },
});
// всё, что светится само: фары, габариты, мигалки, огонь, фонарик
const WHITE = [1, 0.93, 0.78],
  RED = [1, 0.06, 0.03],
  BLUE = [0.12, 0.3, 1],
  FLAME = [1, 0.46, 0.13],
  hd = new THREE.Vector3();
function shineAll(t) {
  night.begin();
  const c = cam.position;
  if (N.n.value > 0.01) {
    const car = (x, y, z, a, f, r, w, h, brk, mine = false) => {
      const fx = Math.sin(a), fz = Math.cos(a), dx = c.x - x, dz = c.z - z, d = Math.hypot(dx, dz) || 1;
      if (d > 300) return;
      const k = (dx * fx + dz * fz) / d, on = Math.min(1, N.n.value * 2.4);
      for (const s of [-1, 1]) {
        const u = -fz * w * s, v = fx * w * s;
        if (k > 0) night.dot(x + fx * f + u, y + h, z + fz * f + v, WHITE, 1.3 + k * 1.6, on * (0.25 + k * k));
        else night.dot(x + fx * r + u, y + h + 0.16, z + fz * r + v, RED, brk ? 1.1 : 0.6, on * (brk ? 1.1 : 0.7));
      }
      night.shine(x + fx * (f + 0.1), y + h, z + fz * (f + 0.1), WHITE, (mine ? 5 : 2) * on, [
        fx * 0.992,
        -0.12,
        fz * 0.992,
      ], 0.8);
    };
    for (const o of autos.cars) {
      if (o.wreck) continue;
      if (o.flow || o.by || o === life.ride || o.beam) {
        const big = !!o.S.wb || !!o.S.khaki;
        car(
          o.pos.x,
          o.pos.y,
          o.pos.z,
          o.a,
          o.S.f,
          o.S.r,
          o.S.W - 0.26,
          big ? 0.92 : 0.68,
          o.v < 0.3 || keys.has('KeyS'),
          o === life.ride,
        );
      }
    }
    for (const b of traffic.all) if (b.bus) car(b.x, b.y || 0, b.z, b.a, b.f, b.r, 0.95, 0.75, b.brk || b.stop);
    for (const o of blue) {
      if (!o?.beam || o.lampOut || o.wreck) continue;
      const k = (t * 2.2) % 1, u = (k * 2) % 1;
      if (u < 0.3 || (u > 0.45 && u < 0.75)) {
        autos.W(o, o.lamp[0] + 0.1, o.lamp[1] + 0.2, k < 0.5 ? o.lamp[2] : -o.lamp[2], hd);
        night.shine(hd.x, hd.y, hd.z, BLUE, 3.2);
      }
    }
    for (const f of boom.fires) {
      const k = Math.min(1, f.t * 3) * Math.min(1, (1 - f.t / f.d) * 2.6);
      night.shine(f.x, f.y + 0.9, f.z, FLAME, (1.4 + f.rad * 1.6) * k * (0.85 + 0.15 * Math.sin(t * 21 + f.s * 9)));
    }
    if (flashK > 0.05) night.shine(p.x + dir.x, p.y + 1.5, p.z + dir.z, FLAME, flashK * 5, null, -1, 1);
    if (lit && playing && !fly) {
      const cp = Math.cos(pitch), x = -Math.sin(yaw) * cp, z = -Math.cos(yaw) * cp;
      night.shine(
        p.x + x * 0.35,
        eyeY + 1.35,
        p.z + z * 0.35,
        [1, 0.96, 0.86],
        2.4,
        [x, Math.sin(pitch) - 0.03, z],
        0.86,
        1,
      );
    }
  }
  night.end(c, (TH() * pr * 0.5) / Math.tan((cam.fov * Math.PI) / 360), scene.fog.density);
}
const GLOOM = new THREE.Color('#18211f'), gloomed = new THREE.Color();
// чем слабее устройство, тем ближе край прорисовки, и туман гуще, чтобы его не было видно
const FOG = Q.by(0.46, 0.66, 0.85, 1.05); // то же, что в render/scene.js
const median = buildMedianFence({ scene, world, city, smash: propInfo.smash, from: 1900, to: 4700, lite });
const line = buildTrolleyLine({ scene, world, city, ends: LINE_ENDS, lite });
const night = buildNight({ scene, world, city, D, line, road: (x, z) => G.roadAt(x, z), lite });
let airKey = '', inK = 0;
function spook(dt, t, indoor) {
  woods.update(dt, t);
  N.t.value = t % 600;
  inK += ((indoor ? 1 : 0) - inK) * Math.min(1, dt * 2.5);
  const k = woods.dread * (1 - 0.45 * N.n.value), n = tellTime(S.q, S.k, inK);
  const key = `${S.k} ${k.toFixed(3)} ${n.toFixed(3)} ${N.dusk.value.toFixed(3)} ${inK.toFixed(2)}`;
  if (key === airKey) return;
  airKey = key;
  audio.night(n);
  gloomed.copy(glow.fog).lerp(GLOOM, k * 0.86 * (1 - 0.5 * n));
  scene.fog.color.copy(gloomed);
  scene.fog.density = S.q.dens * FOG * (1 + 2.6 * k);
  sky.uniforms.uF.value.copy(gloomed);
  sky.uniforms.uTop.value.copy(glow.top).lerp(GLOOM, k * 0.8);
  sky.uniforms.uCl.value = S.q.cloud + (1 - S.q.cloud) * k;
  sun.color.copy(glow.sun);
  sun.intensity = glow.sunI * (1 - 0.72 * k);
  sun.shadow.intensity = 1 - 0.45 * N.dusk.value * (1 - n); // низкое солнце в дымке: тени мягче
  skyPower(glow.env * (1 - 0.4 * k));
  autos.dim = 1 - 0.8 * n;
  for (const g of [M.glass, M.glassFar]) g.uniforms.uSky.value.copy(gloomed);
}
{
  const near = () => {
    let b = null;
    for (const o of [...birds.all, ...birds.loop]) {
      if (o.state === 2 && o.rest && !o.held) {
        const d = Math.hypot(o.p.x - p.x, o.p.z - p.z);
        if (d < 1.2 && (!b || d < b.d)) b = { d, o };
      }
    }
    return b?.o;
  };
  life.spots.push({
    get x() {
      return near()?.p.x ?? 1e6;
    },
    get z() {
      return near()?.p.z ?? 1e6;
    },
    y: () => p.y,
    rad: 1.2,
    test: () => !life.load,
    label: () => 'поднять ворону',
    act: () => {
      const o = near();
      if (!o) return;
      o.held = true;
      life.load = {
        bird: o,
        toss(d, k) {
          o.held = o.rest = false;
          o.v.set(d.x * k, d.y * k + 2, d.z * k);
          o.sp = 11;
          o.ro = 0;
          life.load = null;
        },
      };
    },
  });
}
const loaded = () => {
  const L = life.load;
  hero.haul = L ? (L.f ? 2 : 1) : 0;
  if (!L) return;
  if (L.bird) L.bird.p.copy(grip());
  if ((life.ride || flop > 0 || fly) && !L.f) life.toss(1);
  if (L.f && !L.f.down) life.load = null;
};
crew = life.crew = makeCrew({
  scene,
  world,
  life,
  talk,
  audio,
  say,
  rigid,
  api: {
    did: (k) => (k === 'rob' ? jobs.step(k) : jobs.one(k)),
    p,
    lite,
    armed: () => (hands.mode >= 5 && hands.mode < 19) || hands.mode === CHOP,
    dir: () => new THREE.Vector3(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)),
    items: () => hands.refresh(),
    crime: (...a) => law.crime(...a),
  },
});
const party = makeParty({
  world,
  life,
  talk,
  audio,
  say,
  lite,
  api: {
    p,
    yaw: () => yaw,
    live: () => playing && !fly,
    fall: () => knocked(4.5, 0.6, 0.4),
    smoke: (x, y, z, vx, vz) => boom.puff(boom.kinds.STEAM, x, y, z, vx, 0.12, vz, 0.035, 0.2, 1.5),
    cough: () => {
      const a = yaw;
      for (let i = 0; i < 7; i++) {
        setTimeout(
          () =>
            boom.puff(
              2,
              p.x - Math.sin(a) * 0.3,
              p.y + 1.5,
              p.z - Math.cos(a) * 0.3,
              -Math.sin(a) * 0.7,
              0.2,
              -Math.cos(a) * 0.7,
              0.05,
              0.34,
              1.6,
            ),
          500 + i * 110,
        );
      }
    },
  },
});
let wasTrip = false;
const nitro = makeNitro({
  scene,
  autos,
  fx,
  audio,
  world,
  say,
  touch,
  el: $('nos'),
  key: touch && $('tNos'),
  spots: nitroSpots(drive, city.roads.filter((r) => r.c < 3 && r.p.length > 3).map((r) => r.p), touch ? 9 : 12),
});
nav.blips = () =>
  [
    ...(nav.medic?.() ? [{ x: medCar.pos.x, z: medCar.pos.z, k: 'med' }] : []),
    ...life.folk.filter((f) => f.o.gear && !f.gone && !f.down).map((f) => ({
      x: f.g.position.x,
      z: f.g.position.z,
      k: 'cop',
    })),
    ...nitro.list.filter((o) => o.off <= 0).map((o) => ({ x: o.x, z: o.z, k: 'nos' })),
    ...[...net.others.values()].map((o) => ({ x: o.x, z: o.z, k: 'mate', name: o.name })),
  ].filter((b) =>
    b.k === 'nos' || law.stars || b.k === 'mate' || b.k === 'med' || Math.hypot(b.x - p.x, b.z - p.z) < 60
  );
// автомат лежит в УАЗе патруля
{
  const o = autos.cars.find((c) => c.tag === 'uaz'),
    at = new THREE.Vector3(),
    g = () => autos.W(o, o.S.r - 0.55, 0, 0, at);
  let back = -999;
  life.spots.push({
    get x() {
      return g().x;
    },
    get z() {
      return g().z;
    },
    y: () => o.pos.y,
    rad: 1.05,
    label: () => 'взять автомат из УАЗа',
    test: () => !life.ride && !o.by && !o.wreck && !o.burning && t - back > 60,
    act: () => {
      back = t;
      hands.give2(8, 120);
      hands.give2(7, 16);
      law.crime('steal', p, null);
    },
  });
}
let warK = '';
const warHud = () => {
  const n = law.stars,
    k = [n, Math.ceil(armor / 2), Math.ceil(health / 2), hands.mode > 6 && hands.mode !== CHOP, law.hot].join();
  if (k === warK) return;
  warK = k;
  document.documentElement.classList.toggle('hunt', n > 0 && boss.on);
  warS.innerHTML = `<b>${'★'.repeat(n)}</b>${'★'.repeat(5 - n)}`;
  warS.style.visibility = n ? '' : 'hidden';
  warS.classList.toggle('far', n > 0 && !law.hot);
  warB.firstElementChild.style.width = Math.max(0, health) + '%';
  warB.classList.toggle('low', health < 35);
  warV.hidden = armor <= 0;
  warV.firstElementChild.style.width = armor + '%';
};
hands.link(boom, loose, guns, {
  hit: (...a) => smash.hit(...a) || glass.hit(...a),
  wall: (h, dmg) => {
    wreck.shot(h, dmg);
    if (!h.o) breakable.shot(h.at, h.dir, dmg);
  },
  shot: (...a) => smash.hit(...a),
  lamp: (...a) => lamps.shot(...a),
});
pack = makePack({
  box: $('pack'),
  scene,
  world,
  hands,
  talk,
  life,
  audio,
  boom,
  net,
  guns,
  api: {
    touch,
    hp: () => health,
    armor: () => armor,
    // рюкзак с собой всегда, а видно его на спине или нет, каждый решает сам
    sack: (v) => {
      if (v !== undefined) {
        const L = [...me.look];
        L[17] = v ? 1 : 0;
        chars.list[chars.cur].look = L;
        saveChars(chars);
        dress();
      }
      return me.look[17] === 1;
    },
    wear: () => {
      hub.close(false);
      toEdit(true);
    },
    pt: (e) => TP(e),
    p,
    say,
    yaw: () => yaw,
    pitch: () => pitch,
    fly: () => fly,
    free: () => playing,
    standing: () => flop <= 0 && !air && speed < 2.2 && playing,
    heal: (n) => {
      health = Math.min(100, health + n);
    },
    pose: (v) => {
      hero.pee = v ? 1 : 0;
      if (v) hands.pick(0);
    },
    seen: () => {
      law.crime('pee', p, null);
      let b = null;
      for (const f of [...life.folk, ...life.sitters]) {
        const q = f.g.position, d = Math.hypot(q.x - p.x, q.z - p.z);
        if (!f.down && !f.o.kid && d < 9 && Math.abs(q.y - p.y) < 3 && (!b || d < b.d)) b = { d, f };
      }
      if (b) {
        talk.over(
          b.f,
          [
            'Совсем стыд потерял!',
            'Нашёл место, свинья!',
            'За гаражи иди, бесстыжий!',
            'Я всё патрулю расскажу!',
          ][Math.floor(Math.random() * 4)],
        );
      }
    },
    open: () => {},
    shut: () => {
      if (hub.tab === 'инвентарь') hub.close();
    },
  },
});
autos.api.hurt = (o, d, soft) => boom.hurt(o, soft ? Math.min(d, Math.max(0, o.hp - 26)) : d);
// поломки: свои рассказываем остальным, чужие старые показываем без звона и осколков
const hushFx = { burst: (...a) => broken?.quiet || fx.burst(...a) },
  told = {
    sound: (k, at, v) => broken?.quiet || audio.hit(k, at, v),
    shadows: () => autos.api.shadows(),
    tell: (...a) => broken?.tell(...a),
  };
const orchard = makeOrchard({
    scene,
    world,
    garden,
    life,
    loose,
    model: hands.fruitModel,
    sound: (k, at) => audio.hit(k, at),
    give: (n) => {
      talk.bag.apple = Math.min(99, (talk.bag.apple | 0) + n);
      talk.save();
      audio.hit('rustle', p);
      say(`яблоки: ${talk.bag.apple}. съесть или кинуть: в карманах`);
    },
  }),
  breakable = makeBreakable({
    scene,
    world,
    forest,
    trees,
    fx: hushFx,
    api: { ...told, felled: (t) => orchard.felled(t) },
  }),
  smash = makeSmash({
    scene,
    world,
    list: propInfo.smash,
    loose,
    fx: hushFx,
    api: {
      ...told,
      broke: (e, R) => hands.graf?.broke(e, R),
      taken: (e) => life.sitters.some((f) => Math.hypot(f.g.position.x - e.x, f.g.position.z - e.z) < 1.3),
    },
  });
const glass = makeGlass({
  scene,
  world,
  details: city.extra,
  panes,
  loose,
  fx: hushFx,
  lite,
  api: told,
});
const lamps = makeLamps({
  scene,
  world,
  night,
  renderer: R,
  parked: autos.cars,
  fx: hushFx,
  api: told,
});
markJunk(scene);
const wreck = makeWreck({
  scene,
  world,
  G,
  city,
  D,
  facades,
  visibility,
  loose,
  boom,
  fx,
  audio,
  life,
  lite,
  home: { ...HOME, rings: homeRings, at: mainAt.o, n: mainAt.n },
  api: {
    p,
    say,
    cars: () => autos.cars,
    shadows: () => autos.api.shadows(),
    shake: (k) => {
      shake = Math.max(shake, k);
    },
    floor: (dx, dz, t) => {
      knocked(3.6, dx, dz);
      say(t);
    },
    tell: (...a) => broken?.tell(...a),
    quiet: () => broken?.quiet,
    wiped: (f) => guns.scars.wipe(f),
    lawn,
  },
});
broken = makeBroken({
  poke: () => net.poke(),
  crowd: () => (net.online ? net.others.size : 0),
  kinds: {
    0: smash.take,
    1: glass.take,
    3: lamps.take,
    4: lamps.takePost,
    5: breakable.take,
    6: (x, z, nx, nz, y) => glass.window(x, z, nx, nz, y, guns.cast),
    ...Object.fromEntries([0, 1, 2, 3, 4, 5].map((i) => [20 + i, wreck.takeHole(i)])),
    30: wreck.takePit,
    31: wreck.takeHouse,
    32: wreck.takeSweep,
  },
});
autos.api.plow = (o) => breakable.plow(o) * smash.plow(o) * glass.plow(o) * lamps.plow(o);
{
  const gc = {};
  for (const b of bins) {
    const c = b[3] || ['#3a4043', '#2f5a3c', '#34475a'][bins.indexOf(b) % 3],
      m = new THREE.Mesh(gc[c] ||= propInfo.binGeo(c), M.bare),
      y = G.height(b[0], b[1]);
    m.position.set(b[0], y + 0.64, b[1]);
    m.rotation.y = b[2] || 0;
    m.castShadow = true;
    m.receiveShadow = true;
    {
      const at = {};
      pack.bin(() => {
        at.x = m.position.x;
        at.y = m.position.y - 0.64;
        at.z = m.position.z;
        return at;
      });
    }
    loose.add(m, { h: [0.6, 0.64, 0.43], m: 3.2, solid: true, burn: 2.2, cy: 0.64, mu: 0.42, snd: 'thump' });
  }
  const bg = new THREE.IcosahedronGeometry(0.115, 4),
    A = bg.attributes.position,
    C = new Float32Array(A.count * 3),
    f5 = new THREE.IcosahedronGeometry(1, 0).attributes.position,
    u = new THREE.Vector3(),
    w = new THREE.Vector3();
  for (let i = 0; i < A.count; i++) {
    u.fromBufferAttribute(A, i).normalize();
    let d = 0;
    for (let k = 0; k < f5.count; k++) d = Math.max(d, u.dot(w.fromBufferAttribute(f5, k).normalize()));
    C.fill(d > 0.945 ? 0.035 : 0.62, i * 3, i * 3 + 3);
  }
  bg.setAttribute('color', new THREE.BufferAttribute(C, 3));
  const ball = new THREE.Mesh(bg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 })),
    q0 = { x: 15.5, y: 0, z: -60.5 };
  world.resolve(q0, 0.5);
  ball.position.set(q0.x, G.height(q0.x, q0.z) + 0.115, q0.z);
  loose.add(ball, { h: [0.115, 0.115, 0.115], m: 0.12, round: true, e: 0.62, mu: 0.5, snd: 'punch' });
  // мяч для футбола на коробке и рыжий для колец во дворе
  const B = { h: [0.115, 0.115, 0.115], m: 0.12, round: true, e: 0.68, mu: 0.5, snd: 'punch' },
    foot = ball.clone(),
    og = new THREE.SphereGeometry(0.122, 20, 14),
    P = og.attributes.position,
    oc = new Float32Array(P.count * 3);
  for (let i = 0; i < P.count; i++) {
    u.fromBufferAttribute(P, i).normalize();
    const seam = Math.min(Math.abs(u.x), Math.abs(u.y), Math.abs(Math.abs(u.z) - 0.5 - u.y * u.y * 0.35)) < 0.05;
    oc.set(seam ? [0.03, 0.02, 0.015] : [0.55, 0.17, 0.045], i * 3);
  }
  og.setAttribute('color', new THREE.BufferAttribute(oc, 3));
  const hoop = new THREE.Mesh(og, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }));
  hoop.position.set(-38.9, G.height(-38.9, 25.3) + 0.13, 25.3);
  const lad = (k, coat, leg, face) => ({
    ...PEOPLE[k],
    face,
    k: 'nylon',
    coat,
    top: coat,
    leg,
    stripe: 1,
    hat: 'none',
    shoe: '#d9d7d0',
    job: '',
    bag: 0,
    belly: 0,
    kind: '',
    v: 1.4,
  });
  for (const o of [foot, hoop]) o.castShadow = true;
  const sk8 = (face, top, coat, leg, k, hat, hc) => ({
    ...lad(4, coat, leg, face),
    k,
    sk: 'tee',
    top,
    hat,
    hc,
    lk: 'denim',
    stripe: 0,
    w: 0.9,
    v: 1.5,
  });
  skaters = makeSkaters({
    life,
    skate,
    world,
    audio,
    talk: () => talk,
    lite,
    people: [
      sk8(2, '#17181a', '#2c2f33', '#2b3344', 'denim', 'cap', '#8f2a26'),
      sk8(6, '#d9d7d0', '#5b6247', '#17181b', 'knit', 'beanie', '#c7a24a'),
      sk8(0, '#6d2f3a', '#3a3036', '#6d6252', 'plaid', 'none', '#17181a'),
      sk8(8, '#27477f', '#20242a', '#3f4a5c', 'nylon', 'cap', '#17181b'),
      sk8(4, '#4b5a3c', '#6f5a3c', '#22252c', 'denim', 'beanie', '#30343c'),
    ],
    api: { p, dark: () => N.n.value > 0.55, near: (q, d) => Math.hypot(q.x - p.x, q.z - p.z) < d },
  });
  sport = makeSport({
    scene,
    world,
    G,
    M,
    loose,
    life,
    audio,
    talk: () => talk,
    near,
    lite,
    people: [
      lad(4, '#c9a227', '#17181b', 4),
      lad(10, '#3c6b45', '#17181b', 8),
      lad(4, '#8f2a26', '#22252c', 6),
      lad(10, '#27477f', '#d9d7d0', 0),
    ].slice(0, lite ? 3 : 4),
    api: {
      p,
      touch,
      ball: loose.add(foot, B),
      orange: loose.add(hoop, { ...B, h: [0.122, 0.122, 0.122], e: 0.74 }),
      dir: () => dir,
      speed: () => speed,
      say,
      dark: () => N.n.value > 0.55,
      near: (q) => Math.hypot(q.x - p.x, q.z - p.z) < 20,
      kick: (throwing) => hero[throwing ? 'lob' : 'kick'] = 1,
      step: (k) => jobs.step(k),
      best: (v) => {
        try {
          if (v) localStorage.setItem('bar', v);
          return +localStorage.getItem('bar') || 0;
        } catch {
          return v || 0;
        }
      },
      grip: (b) => {
        hero.bar = b;
        if (b) {
          viewWas = third;
          third = true;
          p.x = b.x;
          p.z = b.z;
          // лицом к площадке
          const s = Math.sign(Math.sin(b.a) * (-38.9 - b.x) + Math.cos(b.a) * (25.3 - b.z)) || 1;
          face = s > 0 ? b.a : b.a + Math.PI;
          vel.set(0, 0, 0);
        } else third = viewWas;
      },
    },
  });
}
// канистра: в багажнике чёрной машины и у Audi
for (const o of autos.cars.filter((c) => c === blackCar || c.tag === 'audi' || c.tag === 'dad')) {
  const at = new THREE.Vector3(), g = () => autos.W(o, o.S.r - 0.55, 0, 0, at);
  life.spots.push({
    get x() {
      return g().x;
    },
    get z() {
      return g().z;
    },
    y: () => o.pos.y,
    rad: 0.95,
    label: () => 'бензин из багажника: сделать молотов',
    test: () => !life.ride && !o.by && !o.wreck && !o.burning,
    act: () => hands.brew(),
  });
}
// ── квартиры подъезда: дверь, выключатель и то, что плохо лежит ──
{
  const seen = new Set();
  for (const h of homes.list) {
    const t = homes.tenant(h), y = () => h.y, D = stair.W(...h.at), L = stair.W(...h.lamps);
    life.spots.push({
      x: D[0],
      z: D[1],
      y,
      rad: 1.15,
      // в тамбуре две двери рядом: звоним в ту, на которую смотрим
      test: () => {
        const x = D[0] - p.x, z = D[1] - p.z;
        return -(x * Math.sin(yaw) + z * Math.cos(yaw)) > 0.55 * Math.hypot(x, z);
      },
      label: () => (h.on ? 'закрыть дверь' : `позвонить: ${t.name}`),
      act: () => {
        homes.flip(h);
        audio.hit(h.on ? 'creak' : 'slam', p);
        if (!h.on || seen.has(h)) return;
        seen.add(h);
        say(`${t.name}: ${t.say}`);
        talk.voice(t.say, t.who, { x: D[0], y: h.y + 1.5, z: D[1] });
      },
    }, {
      x: L[0],
      z: L[1],
      y,
      rad: 0.7,
      label: () => (h.lit ? 'выключить свет' : 'включить свет'),
      test: () => !!h.g,
      act: () => {
        homes.light(h, !h.lit);
        audio.hit('click', p);
      },
    }, {
      get x() {
        return h.stash?.[0] ?? 1e6;
      },
      get z() {
        return h.stash?.[1] ?? 1e6;
      },
      y,
      rad: 1.35,
      label: () => 'пошарить',
      test: () => !!h.g && !h.empty && !life.ride,
      act: () => {
        h.empty = true;
        const [k, n] = t.find;
        if (k === 'rub') talk.bag.rub += n;
        else talk.bag[k] = Math.min(99, (talk.bag[k] | 0) + n);
        talk.save();
        audio.hit('rustle', p);
        say(k === 'rub' ? `нашёл ${n} р` : `нашёл: ${THINGS[k][0]}${n > 1 ? ', ' + n + ' шт.' : ''}`);
      },
    });
  }
  // стены комнат ловят пули и краску, пока квартира собрана
  homes.built = (h) => solids.push(h.g);
  homes.gone = (h) => solids.splice(solids.indexOf(h.g), 1);
  for (const h of cottages) {
    h.built = (g) => solids.push(g);
    h.gone = (g) => solids.splice(solids.indexOf(g), 1);
    let H = null; // этот же дом в разрушениях: рухнул, значит комнат больше нет
    h.fallen = () => (H ||= wreck.houses.find((q) => Math.hypot(q.x - h.at[0], q.z - h.at[1]) < 3))?.down;
    h.sound = (k, [x, z]) => audio.hit(k, { x, y: 1.5, z });
  }
}
for (const s of yard.spots) {
  let k = 0;
  life.spots.push({
    ...s,
    act: () => {
      if (s.talk) {
        talk.open(s.talk);
        return;
      }
      if (s.snd) audio.hit(s.snd, p);
      say(s.say[k++ % s.say.length]);
    },
  });
}
// ── времена года ──
const seasonRow = who.querySelector('[data-season]'),
  seasonB = Object.entries(SEASONS).map(([k, q]) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = q.name;
    b.onclick = () => {
      setSeason(k);
      b.blur();
    };
    seasonRow.append(b);
    return [k, b];
  });
const season = (k, first = false) => {
  S.set(k);
  post.uniforms.uS.value = S.q.sat;
  post.uniforms.uG.value = S.q.grain * cfg.grain / 60;
  for (const [n, b] of seasonB) b.setAttribute('aria-pressed', n === k);
  try {
    localStorage.setItem('rayon.season', k);
  } catch { /* хранилища нет */ }
  if (!first) {
    mirror();
    autos.api.shadows();
    say(S.q.name);
  }
};
{
  let k = 'winter';
  try {
    k = localStorage.getItem('rayon.season') || k;
  } catch { /* хранилища нет */ }
  const u = new URLSearchParams(location.search).get('season');
  if (SEASONS[u]) k = u;
  if (SEASONS[k]) season(k, true);
  const h = new URLSearchParams(location.search).get('h');
  if (h) dayPart.hour = +h;
}
const nameEl = $('name');
nameEl.value = me.name;
nameEl.oninput = () => {
  me.name = cleanName(nameEl.value);
  saveChars(chars);
};
nameEl.onkeydown = (e) => {
  if (e.key === 'Enter') enter();
};
// ── свой персонаж: собрать, сохранить, переделать ──
let edBack = false;
const editor = makeEditor({
  box: $('edit'),
  chars,
  say,
  change: (d) => {
    if (d) dress();
    nameEl.value = me.name;
  },
  close: () => {
    nameEl.value = me.name;
    cam.fov = PLAYER.fov;
    cam.clearViewOffset();
    if (edBack) enter();
  },
});
lateChars(chars, () => {
  dress();
  nameEl.value = me.name;
  if (editor.on) editor.draw();
});
// ── настройки ──
const lookCfg = (k) => { // всё, что крутят в «графике», меняется на глазах
  const U = post.uniforms, all = k === 'all';
  if (all || ['res', 'auto', 'draw', 'grass', 'shadow'].includes(k)) {
    resolution?.reset();
    pr = cap();
    size();
  }
  document.documentElement.classList.toggle('nofire2', !cfg.fire2);
  for (let i = 0; i < 3; i++) document.documentElement.classList.toggle('drv' + i, cfg.drv === i);
  U.uK.value = cfg.sharp / 100;
  U.uA.value = cfg.blur / 100;
  U.uB.value = cfg.bright / 100;
  U.uG.value = S.q.grain * cfg.grain / 60;
  PLAYER.fov = cfg.fov;
  if (all || k === 'fov') {
    cam.fov = cfg.fov;
    cam.updateProjectionMatrix();
  }
  $('fps').hidden = !cfg.fps;
  lawn.show(grassOn());
  net.setVox(cfg.vox / 100);
  if (all || k === 'shadow' || k === 'auto') {
    const n = shadowSizes[cfg.shadow];
    if (sun.castShadow !== !!n || (n && sun.shadow.mapSize.x !== n)) {
      sun.castShadow = !!n;
      if (n) sun.shadow.mapSize.setScalar(n);
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
      sun.shadow.mapPass?.dispose();
      sun.shadow.mapPass = null;
      autos.api.shadows();
    }
  }
  if (k === 'cops' && !cfg.cops && boss.on) law.peace();
  if (k === 'arsenal' || k === 'money') riches();
};
net.live = () => playing;
let setBack = false;
const both = (k, d) => k + (d ? '|' + d : ''); // приказ о погоде: время года и, если выбрано, время суток
const riches = () => { // всё оружие, патроны и деньги: только у главного
  const had = hands.rich;
  hands.allArms(boss.on && !!cfg.arsenal);
  if (hands.rich && !had) hands.pick(15); // чтобы сразу было видно: базука уже в руках
  talk.allMoney(boss.on && !!cfg.money);
  $('king').hidden = !boss.on;
};
let kingK = -1;
for (const b of $('king').children) {
  const k = +b.dataset.g;
  b.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!hands.rich) menu.set('arsenal', 1);
    hands.pick(hands.mode === k ? 0 : k);
  });
}
const order = (kind) => boss.say(both(S.k, dayPart.now), kind, [p.x, p.y, p.z]);
const boss = makeBoss({
  seasons: PARTS.flatMap((d) => Object.keys(SEASONS).map((k) => both(k, d))),
  changed: () => {
    document.documentElement.classList.toggle('boss', boss.on);
    riches();
    menu?.refresh();
    net.poke();
  },
  act: (kind, at, mine) => {
    if (kind === 1) {
      say(mine ? 'перезапускаю у всех' : 'главный перезапускает сервер');
      setTimeout(() => location.reload(), mine ? 2500 : 1200);
    }
    if (kind === 2) {
      law.peace();
      say('главный снял розыск со всех');
    }
    if (kind === 3 && !mine) {
      life.leave();
      if (life.locked) return;
      const a = Math.random() * 6.28;
      pose(at[0] + Math.sin(a) * 1.8, at[1], at[2] + Math.cos(a) * 1.8, a, 0, false);
      say('главный собрал всех у себя');
    }
  },
});
const menu = makeMenu({
  box: $('setup'),
  touch,
  apply: lookCfg,
  audio,
  sound,
  music: {
    get on() {
      return tunes.on;
    },
    set: music,
  },
  speech: {
    name: () => talk.voiceName(),
    test: () => talk.voice('Здарова, братан! Слышно меня?', 'me', p),
  },
  mic: {
    can: () => voice && !!navigator.mediaDevices?.getUserMedia,
    get on() {
      return net.mic;
    },
    toggle: () => micKeep(),
  },
  net,
  boss: {
    get on() {
      return boss.on;
    },
    enter: (c) => boss.enter(c),
    go: order,
  },
  pad: () => padEdit.open(),
  keysHelp: () => document.querySelector(touch ? '#start dl.t' : '#start dl:not(.t)').cloneNode(true),
  style: { on: TOON, can: !Q.direct, set: setStyle },
  quality: {
    name: ['полная графика', 'лёгкая графика', 'слабое устройство', '«картошка»'][Q.grade],
    get: () => {
      try {
        return localStorage.getItem('rayon.quality') || '';
      } catch {
        return '';
      }
    },
    set: (v) => {
      try {
        localStorage.setItem('rayon.quality', v);
        localStorage.setItem('rayon.boot', 0);
      } catch { /* хранилища нет */ }
      Q.forget(); // человек выбрал сам: то, что запомнил замер скорости, больше не в счёт
      setTimeout(() => location.reload(), 900);
    },
  },
  close: () => {
    if (hub.tab === 'настройки') hub.close();
    else if (setBack) enter();
  },
});
// ── меню паузы: вкладки как в GTA ──
const jobs = makeJobs({
  box: $('jobs'),
  talk,
  nav,
  life,
  zoo,
  hands,
  api: {
    touch,
    bar: () => sport.bar,
    goal: (s) => {
      const o = $('goal');
      if (o.textContent !== s) o.textContent = s;
    },
    done: (j) => {
      const o = $('passed');
      o.firstElementChild.textContent = j.t;
      o.lastElementChild.textContent = j.pay;
      o.classList.remove('on');
      void o.offsetWidth;
      o.classList.add('on');
      audio.hit('pass', p);
    },
  },
});
const wheel = makeWheel({
  box: $('wheel'),
  hands,
  face: (v) => pack.face(v),
  pick: (k) => {
    hands.slot(k);
    audio.hit('tick', p);
  },
});
let force = null;
{
  const ready = () => {
    if (life.locked || !playing) return false;
    if (life.ride) life.leave();
    if (fly) {
      fly = false;
      flyB(false);
    }
    flop = 0;
    talk?.close();
    return !life.ride;
  };
  const eye = new THREE.Vector3(), look = new THREE.Vector3();
  const E = () => eye.set(p.x, eyeY + PLAYER.eye - low * 0.72, p.z),
    D = () => look.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
  let told = 0;
  force = makePowers({
    boss,
    net,
    box: $('power'),
    touch,
    say,
    body: { // со мной делают это
      hold(x, y, z) {
        if (!grab.k && !ready()) return;
        if (t - told > 6) say('тебя держит главный');
        told = t;
        Object.assign(grab, { k: 1, t: 0.9, x, y, z });
      },
      toss(vx, vy1, vz) {
        if (!grab.k && !ready()) return;
        grab.k = 0;
        grab.flung = 6;
        vel.set(vx, 0, vz);
        vy = vy1;
        air = true;
        audio.hit('swing', p);
        say('полетел!');
      },
      ice(s) {
        if (!grab.k && !ready()) return;
        Object.assign(grab, { k: 2, t: s });
        say('главный тебя заморозил');
      },
      free() {
        if (grab.k) grab.t = 0;
      },
    },
    api: {
      p: () => p,
      eye: E,
      dir: D,
      live: () => playing && !fly && !flop,
      lift: (x, z) => relief.at(x, z) - relief.at(p.x, p.z),
      sound: (k) => audio.hit(k, p),
      // точка перед глазами, где висит взятый: не в стене и не под землёй
      spot(d) {
        const e = E(), v = D(), h = Math.hypot(v.x, v.z), x0 = e.x + v.x * d, z0 = e.z + v.z * d;
        const k = Math.max(1.6 / Math.max(d * h, 1.6), world.ray(e.x, e.z, x0, z0, e.y) * 0.94);
        const x = e.x + v.x * d * k, z = e.z + v.z * d * k, up = relief.at(x, z) - relief.at(p.x, p.z);
        return { x, z, y: Math.max(world.height(x, z, p.y + 1) + 0.35, e.y + v.y * d * k - 0.45 - up) };
      },
      wave(q) {
        audio.hit('bigboom', q);
        shake = Math.max(shake, 1);
        for (const f of life.folk) {
          if (f.gone || f.down) continue;
          const dx = f.g.position.x - q.x, dz = f.g.position.z - q.z, d = Math.hypot(dx, dz);
          if (d < 16 && Math.abs(f.g.position.y - q.y) < 3) life.knock(f, (dx / (d || 1)) * 6, (dz / (d || 1)) * 6);
        }
      },
    },
  });
  const use = hands.use; // удар и выстрел, пока кого-то держу, означают «швырнуть»
  hands.use = () => (force.cur ? force.toss() : use());
}
const players = makePlayers({
  box: $('players'),
  touch,
  net,
  me,
  voice,
  at: () => p,
  force: {
    get on() {
      return boss.on;
    },
    take: (o) => {
      players.close();
      hub.close?.();
      force.take(o);
    },
  },
});
const phone = makePhone({
  box: $('phone'),
  audio,
  talk,
  nav,
  say,
  bus: { buses: busRide.buses, halts: () => traffic.halts, eta: busRide.eta, name: busRide.name },
  api: {
    p,
    touch,
    stars: () => law.stars,
    hp: () => health,
    heal: (n) => {
      health = Math.min(100, health + n);
    },
    alive: () => playing && !flop && !fly,
    free: () => !life.ride && !life.locked && !life.load && !flop,
    friends: () =>
      [...net.others.values()].map((o) => ({
        name: o.name || 'без имени',
        x: o.x,
        z: o.z,
        d: Math.round(Math.hypot(o.x - p.x, o.z - p.z)),
      })),
    hub: (k) => (k === 'фонарик' ? torch() : hub.open(k)),
    hour: () => glow.hour,
    music: (v) => {
      if (v !== undefined) music(v);
      return tunes.on;
    },
    track: () => String(tunes.now || ''),
    skip: () => {
      const L = tunes.names.filter((k) => !tunes.rage.includes(k) && k !== tunes.now);
      if (!tunes.on) music(true);
      tunes.force(L[Math.floor(Math.random() * L.length)]);
    },
    photo: (self) => {
      frame(0.001);
      if (self) selfie();
      return R.domElement;
    },
    taxi: (x, z) => {
      const f = $('fade');
      f.classList.add('on');
      audio.hit('slam', p);
      setTimeout(() => {
        const q = { x: x + 1.5, y: 0, z: z + 1.5 };
        world.resolve(q, 0.4);
        q.y = world.height(q.x, q.z, 1);
        pose(q.x, q.y, q.z, yaw, 0, false);
        f.classList.remove('on');
        audio.hit('slam', p);
        say('приехали. с тебя 10 р, без сдачи');
      }, 900);
    },
  },
});
// телефон: полоса стволов и раскладка кнопок
const padEdit = makePadEditor({
    box: $('padedit'),
    pt: (e) => TP(e),
    size: () => [TW(), TH()],
    onOpen: () => {
      hub.close(false);
      freeze();
    },
  }),
  gunBar = touch && makeGunBar({
    paint: (k) => paintUp(k),
    box: $('gunbar'),
    hands,
    pack,
    wheel,
    health: () => health,
    playing: () => playing && !hub.on && !padEdit.on,
  });
{ // быстрое перемещение: ряд кнопок над большой картой
  const o = document.createElement('nav'), t = document.createElement('span');
  o.id = 'trip';
  o.setAttribute('aria-label', 'Быстрое перемещение');
  t.textContent = 'поехать';
  o.append(t);
  const go = (k, title, at = null, yaw = 0) => {
    if (k === PLACE && !at) return home();
    fade.textContent = k === 'home' ? 'едем домой' : 'едем: ' + title;
    fade.classList.add('on');
    setTimeout(() => {
      if (k !== PLACE) return travel(k, at, yaw);
      life.leave();
      pose(at[0], world.height(at[0], at[1], 0), at[1], yaw, 0.1, false);
      nav.close?.();
      fade.classList.remove('on');
    }, 500);
  };
  // кнопка, которая раскрывает под рядом свой список; открыт всегда только один
  const lists = [];
  const drawer = (id, title, n) => {
    const list = document.createElement('div'), b = document.createElement('button');
    list.id = id;
    list.className = 'plan';
    list.hidden = true;
    list.style.setProperty('--n', n);
    b.type = 'button';
    b.textContent = title;
    b.setAttribute('aria-expanded', 'false');
    b.setAttribute('aria-controls', id);
    b.onclick = () => {
      const open = list.hidden;
      for (const [l, e] of lists) l.hidden = true, e.setAttribute('aria-expanded', 'false');
      list.hidden = !open;
      b.setAttribute('aria-expanded', open);
    };
    lists.push([list, b]);
    return [list, b];
  };
  const button = (to, text, label, on, f) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = text;
    b.setAttribute('aria-label', label);
    if (on !== null) b.setAttribute('aria-pressed', on);
    b.onclick = f;
    to.append(b);
  };
  const [plan, all] = drawer('plan', 'весь город', GRID.nx);
  for (const [k, q] of Object.entries(PLACES)) {
    if ((q.file && !q.main) || (q.of && q.of !== k) || q.near) continue;
    if (q.file) {
      const on = q.file === PLACES[PLACE].file;
      button(
        plan,
        q.title.replace(/^(улица|проспект) | (улица|проспект|тракт)$/, ''),
        q.title,
        on,
        () => go(k, q.title),
      );
      continue;
    }
    // у города есть свои точки: сначала список, а в нём «центр» и улицы
    const own = SPOTS.filter((s) => s.k === k || PLACES[s.k].of === k || PLACES[s.k].near === k);
    const here = k === PLACE || PLACES[PLACE].of === k || PLACES[PLACE].near === k;
    if (own.length) {
      const [list, b] = drawer('spots-' + k, q.title, 4);
      if (here) b.setAttribute('aria-current', 'true');
      button(list, 'центр', q.title + ', центр', null, () => go(k, q.title));
      for (const s of own) {
        button(
          list,
          s.title,
          s.title,
          null,
          () => go(s.k, s.title, s.at, Math.atan2(s.at[0] - s.to[0], s.at[1] - s.to[1])),
        );
      }
      o.append(b);
    } else button(o, q.title, q.title, here, () => k !== PLACE && go(k, q.title));
    if (k === 'home') o.append(all);
  }
  for (const [l] of lists) o.append(l);
  $('map').append(o);
}
// закрыли меню: вернуть мышь в игру
const back = (go) => {
  document.activeElement?.blur?.();
  keys.clear();
  if (!go || !playing || touch) return;
  lock();
  setTimeout(() => {
    if (playing && !locked && !hub.on && !armory.on && !tuning.on && !inks.on) say('кликни, чтобы смотреть мышкой');
  }, 500);
};
// мастерская в железном гараже: заехал, и открылось меню
const NEAR0 = cam.near;
const tuning = makeTuneShop({
  box: $('tune'),
  autos,
  world,
  bag: talk.bag,
  life,
  law,
  audio,
  say,
  api: {
    p,
    save: () => talk.save(),
    nitro: (o) => nitro.fit(o),
    shut: () => hub.on && hub.close(),
    freeze,
    back,
    uncam: () => {
      cam.near = NEAR0;
      cam.clearViewOffset();
      cam.fov = PLAYER.fov;
      cam.updateProjectionMatrix();
    },
  },
});
const inks = makePaintPanel({
  box: $('paints'),
  hands,
  graf: () => hands.graf,
  audio,
  say,
  api: { p, touch, freeze, back },
});
{ // пешком у машины в мастерской
  const near = () =>
    autos.cars.find((c) => c.live && !c.by && Math.hypot(c.pos.x - world.bay.x, c.pos.z - world.bay.z) < 2);
  life.spots.push({
    x: world.bay.x,
    z: world.bay.z,
    y: () => 0,
    rad: 3.1,
    label: () => 'открыть мастерскую',
    test: () => !life.ride && !!near() && Math.hypot(p.x - world.bay.x, p.z - world.bay.z) > 1.4,
    act: () => tuning.open(near()),
  });
}
// оружейный: прилавок и то, что висит на стенах
const scopeEl = $('scope');
let scopeK = 0;
const armory = makeArmory({
  box: $('armory'),
  bag: talk.bag,
  hands,
  audio,
  say,
  api: {
    p,
    touch,
    save: () => talk.save(),
    armor: () => armor,
    vest: () => {
      armor = 100;
    },
    freeze,
    back,
  },
});
// стволы на стене вешаем, когда зашли первый раз: свет в подвале свой, от улицы не зависит
const hang = () => {
  const [c, g] = canvas(128, 128), q = g.createRadialGradient(48, 34, 2, 64, 64, 70);
  q.addColorStop(0, '#ffffff');
  q.addColorStop(0.25, '#d9d4c8');
  q.addColorStop(0.7, '#8a857a');
  q.addColorStop(1, '#3a3833');
  g.fillStyle = q;
  g.fillRect(0, 0, 128, 128);
  const M = new THREE.MeshMatcapMaterial({ vertexColors: true, matcap: tex(c, { repeat: false }), fog: false });
  M.color.setScalar(1.7);
  for (const q of shops.racks.splice(0)) {
    const m = guns.model(q.k);
    m.material = M;
    m.castShadow = false;
    m.position.set(...q.at);
    m.rotation.set(0, q.ry, q.rz);
    q.g.add(m);
  }
};
const crowdPage = page($('online')), gamePage = page($('game'));
let rollI = 0;
const hub = makeHub({
  bar: $('hub'),
  info: () => `${me.name || 'без имени'}, ${talk.bag.rub} р`,
  onClose: back,
  tabs: {
    карта: {
      show: () => nav.show(p, yaw, { touch, turned: () => turned, car: () => !!life.ride?.car }),
      hide: () => nav.hide(),
    },
    задания: jobs,
    инвентарь: { show: () => pack.show(), hide: () => pack.hide() },
    онлайн: {
      show: () => {
        const L = players.rows(crowdPage.box('кто на сервере')), f = () => L.draw();
        f();
        rollI = setInterval(f, 700);
        if (voice) {
          crowdPage.side([net.mic ? 'выключить микрофон' : 'включить микрофон', () => {
            micKeep();
            setTimeout(() => hub.on && hub.tab === 'онлайн' && (clearInterval(rollI), hub.redo()), 1200);
          }]);
        }
        crowdPage.side(['скопировать ссылку для пацанов', async (b) => {
          try {
            await navigator.clipboard.writeText('https://pvrhs.github.io/rayon/');
            b.textContent = 'скопировано';
          } catch {
            b.textContent = 'pvrhs.github.io/rayon';
          }
        }]);
        crowdPage.on();
      },
      hide: () => {
        clearInterval(rollI);
        crowdPage.off();
      },
    },
    игра: {
      show: () => {
        const Q = Object.entries(SEASONS);
        gamePage.seg('время года', Q.map(([k, q]) => [k, q.name]), S.k, (k) => {
          setSeason(k);
          setTimeout(() => hub.tab === 'игра' && hub.redo(), 50);
        });
        gamePage.seg('время суток', PARTS.map((d) => [d, d || 'идёт само']), dayPart.now, (d) => {
          setSeason(S.k, d);
          setTimeout(() => hub.tab === 'игра' && hub.redo(), 50);
        });
        gamePage.seg('камера', [[0, 'от первого лица'], [1, 'от третьего лица']], third ? 1 : 0, (v) => {
          third = !!v;
          hub.redo();
        });
        for (
          const [t, f] of [
            ['персонаж: одежда и лицо', () => {
              hub.close(false);
              toEdit(true);
            }],
            [TOWN ? 'вернуться в центр' : 'вернуться к подъезду', () => {
              hub.close();
              home();
            }],
            [fly ? 'спуститься на землю' : 'летать над районом', () => {
              hub.close();
              toFly();
            }],
            ...(boss.on
              ? [['сбросить звёзды', () => {
                hub.close();
                giveUp();
              }], ['базуку в руки', () => {
                hub.close();
                if (!hands.rich) menu.set('arsenal', 1);
                hands.pick(15);
                say('базука: патроны не кончаются');
              }], ['уронить всех вокруг', () => {
                hub.close();
                force.wave();
              }]]
              : []),
            ['на главный экран', () => pause()],
          ]
        ) gamePage.side([t, f]);
        gamePage.on();
      },
      hide: () => gamePage.off(),
    },
    настройки: {
      show: () => {
        setBack = false;
        menu.open();
      },
      hide: () => menu.close(),
    },
  },
});
{
  const o = hub.open;
  hub.open = (k) => {
    if (!playing) return;
    if (!hub.on) freeze();
    o(k);
  };
  hub.redo = () => {
    const c = { онлайн: 1, игра: 1 }[hub.tab];
    if (c) {
      const k = hub.tab;
      hub.pages[k].hide();
      hub.pages[k].show();
    }
  };
}
const toSet = (back) => {
  if (menu.on || editor.on) return;
  setBack = back;
  if (playing) {
    pause();
    if (document.pointerLockElement) document.exitPointerLock();
  }
  keys.clear();
  menu.open();
};
$('toSet').onclick = () => toSet(false);
lookCfg('all');
boss.ready.then((ok) => {
  if (ok && boss.fresh) say('теперь ты главный');
});
// погода общая: ставит главный, остальные видят то же самое
const setSeason = (k, d = dayPart.now) => {
  if (boss.on) boss.say(both(k, d));
  else if (boss.season && net.others.size) {
    say('погоду ставит главный');
    return;
  }
  const same = k === S.k && d === dayPart.now;
  dayPart.now = d;
  if (k !== S.k) season(k);
  if (same) return;
  const what = S.q.name + (d ? ', ' + d : '');
  if (boss.on) say(what + ': у всех на сервере');
  else say(what + ': только у тебя. Для всех: код главного в настройках, раздел «район»');
};
setInterval(() => {
  if (!ready || !boss.season || !(boss.on || net.others.size)) return;
  const [k, d = ''] = boss.season.split('|');
  const was = dayPart.now;
  dayPart.now = d;
  if (S.k !== k) season(k);
  else if (was === d) return;
  if (!boss.on && playing) say('главный поставил: ' + S.q.name + (d ? ', ' + d : ''));
}, 1000);
const giveUp = () => {
  if (!playing || !boss.on) return;
  jobs.peace();
  if (law.peace()) say('звёзды сброшены, патруль отстал');
  else say('тебя и так никто не ищет');
};
const toEdit = (back) => {
  if (editor.on) return;
  if (life.ride || life.locked || flop > 0) {
    say(life.ride ? 'сначала слезь' : 'сейчас не до шмоток');
    return;
  }
  edBack = back;
  if (playing) {
    pause();
    if (document.pointerLockElement) document.exitPointerLock();
  }
  keys.clear();
  editor.open();
};
$('toEdit').onclick = () => toEdit(false);

scene.updateMatrixWorld(true);
// Корень мира неподвижен. Иначе он заставляет пересчитывать даже статичные дочерние матрицы.
scene.matrixAutoUpdate = false;
splitShared(scene, M);
scene.traverse((o) => {
  if (o.userData.lod) lods.push(o);
  // У пачки двигаются экземпляры, а сама она стоит на месте: её матрицу незачем считать каждый кадр.
  // Это касается и деревьев с машинами (live): их сотни, и каждая заставляла пересчитывать свою матрицу.
  if (
    o.isInstancedMesh && (o.parent === scene || (!o.userData.live && o.instanceMatrix.usage === THREE.StaticDrawUsage))
  ) {
    o.matrixAutoUpdate = false;
  }
});
const treeV = new THREE.Vector3();
if (touch) {
  pads = touchControls({
    get fly() {
      return fly;
    },
    set fly(v) {
      fly = v;
    },
    get pitch() {
      return pitch;
    },
    set pitch(v) {
      pitch = v;
    },
    get playing() {
      return playing;
    },
    set playing(v) {
      playing = v;
    },
    get third() {
      return third;
    },
    set third(v) {
      third = v;
    },
    get wantJump() {
      return wantJump;
    },
    set wantJump(v) {
      wantJump = v;
    },
    phone: () => phone.toggle(),
    grip: () => boss.on && force.grip(),
    board,
    get wantTurn() {
      return wantTurn;
    },
    set wantTurn(v) {
      wantTurn = v;
    },
    get yaw() {
      return yaw;
    },
    set yaw(v) {
      yaw = v;
    },
  }, {
    $,
    TP,
    TW,
    beam,
    cv,
    giveUp,
    hands,
    home,
    hub,
    keys,
    say,
    size,
    stick,
    swear,
    toFly,
    turn,
    wide,
    reach: () => padEdit.scale('stick'),
  });
}

const crowd = makeCrowd(life);
// Люди, звери и всё, что едет: в неподвижную карту теней им нельзя. Кто из них кто, узнаём по костям и дороге
const alive = new WeakMap(),
  bony = (o) => {
    if (!alive.has(o)) {
      let k = false;
      o.traverse((m) => k ||= !!(m.isBone || m.isSkinnedMesh));
      alive.set(o, k);
    }
    return alive.get(o);
  };
// кому положить тень под ноги: всем, кто ходит сам
const walkers = [], bodyAt = new THREE.Vector3(), feetL = [];
let walkN = 0;
const feet = makeFeetShade({
  scene,
  sun,
  list: () => {
    if (walkN++ % 40 === 0) {
      const cars = new Set(autos.cars.map((o) => o.live?.root).concat(traffic.all.map((c) => c.bus?.g)));
      const beasts = new Set(zoo.all.map((o) => o.g)), wings = new Set(birds.all.map((o) => o.g || o.o));
      walkers.length = 0;
      for (const g of scene.children) {
        if (g.isMesh || g === hero.obj || !g.children.length || cars.has(g) || wings.has(g) || !bony(g)) continue;
        let b = null;
        g.traverse((m) => b ||= m.isBone ? m : null);
        if (b) walkers.push({ g, b, beast: beasts.has(g) });
      }
    }
    feetL.length = 0;
    for (const { g, b, beast } of walkers) {
      if (!g.visible || !g.parent) continue;
      const e = b.matrixWorld.elements, P = g.position;
      if (beast) feetL.push({ at: P, flat: true, a: g.rotation.y, w: 0.3 * g.scale.x, l: 0.75 * g.scale.x });
      else if (e[5] > 0.55 * g.scale.y) feetL.push({ at: P, h: g.scale.y });
      else {
        bodyAt.setFromMatrixPosition(b.matrixWorld);
        const y = world.height(bodyAt.x, bodyAt.z, bodyAt.y + 0.2);
        if (bodyAt.y - y < 0.8) {
          feetL.push({ at: { x: bodyAt.x, y, z: bodyAt.z }, flat: true, a: Math.atan2(e[4], e[6]), w: 0.9, l: 1.9 });
        }
      }
    }
    if (playing && !fly && !life.ride && flop <= 0 && !editor.on) feetL.push({ at: p, h: hero.obj.scale.y });
    return feetL;
  },
});
const roamShade = makeRoamingShade({
  sun,
  trees: forest,
  moving: () => {
    const L = scene.children.filter((o) => !o.isMesh && o.children.length && bony(o));
    for (const o of autos.cars) if (o.live && (o.by || Math.abs(o.v) > 0.05)) L.push(o.live.root);
    for (const c of traffic.all) for (const g of [c.o?.live?.root, c.bus?.g]) if (g) L.push(g);
    return L;
  },
  bake: () => autos.api.shadows(),
});
const tiny = makeTiny(scene, Q.by(touch ? 6 : 5, 6, 7, 9)); // чем слабее устройство, тем раньше прячем мелочь
const lodUpdate = (shadows) => {
  const range = cfg.auto ? LK[tier] : cfg.draw / 100, leafy = S.leaf.value > 0;
  for (const o of lods) {
    const b = o.userData.ball || o.boundingSphere, [near, far] = o.userData.lod;
    const dx = b.center.x - cam.position.x, dz = b.center.z - cam.position.z;
    const d2 = dx * dx + dz * dz, end = b.radius + far * (far > 100 ? range : 1);
    o.visible = (leafy ? !o.userData.bare : !o.userData.leaf) &&
      (shadows ? near === 0 : end > 0 && d2 < end * end && (!near || d2 >= (near + b.radius) ** 2));
  }
};

const GEAR = [0, 5, 10, 16, 23, 40],
  engine = (o) => {
    if (!o || o.kind === 'bike' || o.drive) return null;
    const v = Math.abs(o.v);
    if (!o.car) return { f: 38 + v * 8.5, c: 420 + v * 60, g: 0.07 + v * 0.004 };
    let g = 0;
    while (g < 4 && v > GEAR[g + 1]) g++;
    const k = (v - GEAR[g] * 0.7) / (GEAR[g + 1] - GEAR[g] * 0.7);
    return { f: 30 + k * 46 + g * 3, c: 230 + k * 300, g: 0.13 };
  };
let flashK = 0, t = 0, last = 0, ready = false, slow = 0.016, heavy = 0, frames = 0;
const heroLod = slimmer(Q.by(0, 0, 1, 2)); // свой персонаж на слабом устройстве попроще
let peek = false, aimed = false; // peek: на время прицела перешли в первое лицо
function frame(dt) {
  if (hands.optics && third) {
    third = false;
    peek = true;
  } else if (peek && !hands.optics) {
    third = true;
    peek = false;
  }
  if (touch && aimed !== hands.aiming) $('tAim').setAttribute('aria-pressed', aimed = hands.aiming);
  t += dt;
  move(dt);
  swayStep(dt);
  const inBus = life.ride?.bus ? life.ride : null,
    ins = !fly && (!!inBus || life.inside(p.x, p.z, p.y)),
    ride = inBus ? null : life.ride;
  flat2.update(fly ? { x: p.x, y: -99, z: p.z } : p);
  homes.update(fly ? { x: p.x, y: -99, z: p.z } : p, dt);
  for (const h of cottages) h.update(p, dt);
  shops.update(fly ? { x: p.x, y: -99, z: p.z } : p);
  // сначала меняем готовые модели, затем задаём им позу. Пока игрок на стартовом экране, лепим дальних людей
  // во всю силу: там заминок не видно, а к входу в игру очередь уже пуста
  work(playing ? (touch ? 3 : 4) : 24, playing ? 300 : 0);
  pageStep(t); // листы одежды и лица: полные только у тех, кто рядом (render/paging.js)
  heroLod(hero.obj, !editor.on && playing); // в примерочной и на стартовом экране модель полная
  life.update(dt, t, playing, fly);
  law.update(dt, t);
  medics?.update(dt);
  for (const o of lawCars) crews.seat(o, law.aboard(o), t);
  if (medics) crews.seat(medCar, medics.aboard(), t);
  corpses.update(dt);
  farFolk.update(cam.position);
  guns.update(dt, p, cam.position);
  armT -= dt;
  {
    const o = life.ride?.car && !life.seat ? life.ride : null;
    nitro.update(dt, o, playing && keys.has('KeyX'));
  }
  autos.update(dt, cam.position);
  fx.update(dt);
  loose.update(dt, p, speed, cam.position);
  sport.update(dt);
  skaters.update(dt);
  skate.update(dt);
  wreck.update(dt);
  breakable.update(dt, p);
  smash.update(dt, p);
  glass.update(dt, p);
  lamps.update(dt, p);
  broken.update();
  orchard.update(dt);
  boom.update(dt, cam.position, scene.fog, (S.q.win ? 1 : 1.15) * (1 - 0.9 * N.n.value));
  {
    const o = blackCar;
    autos.W(o, o.S.r - 0.16, o.wreck ? -40 : 0.27, -0.5, ex);
    fwd.set(Math.sin(o.a), 0, Math.cos(o.a));
    steams[0].uniforms.uD.value.copy(fwd).multiplyScalar(-1.15);
    audio.motorAt(o.pos.x, o.wreck ? -900 : o.pos.y + 0.6, o.pos.z);
  }
  if (!fly && !air && !ride && speed > 0.4) {
    bob += dt * (speed > 3.6 ? 9.6 : 3.2 + speed * 1.55);
    stepAcc += speed * dt;
    const L = speed > 3.6 ? 1.25 : 0.78;
    if (stepAcc > L) {
      stepAcc = 0;
      const w = relief.depth(p.x, p.z);
      if (w > 0.05) {
        audio.hit('splash', p, 0.35);
        fx.burst({ x: p.x, y: p.y + w + 0.02, z: p.z }, 7, { color: '#a9b8b8', kick: 1.1, size: 0.02 });
      } else audio.step(speed > 3.6, ins || G.roadAt(p.x, p.z) > 0.6);
    }
  }
  net.update(dt, t, cam.position, dir);
  if (life.seat && life.ride) {
    life.follow();
    eyeY = p.y;
  }
  eyeY = air || ride?.air || ride?.grind ? p.y : eyeY + (p.y - eyeY) * Math.min(1, dt * (ride?.pose ? 34 : 14));
  dip *= Math.exp(-dt * 3.2);
  const cp = Math.cos(pitch);
  dir.set(-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp);
  if (ready) {
    jobs.update(dt, {
      y: p.y,
      air,
      fly,
      ride: life.ride,
      inside: life.inside(p.x, p.z, p.y),
      stars: law.stars,
      hp: health,
      med: medCar,
    });
  }
  const tp = third || flop > 0 || !!hero.down; // встал: ещё кадр, чтобы закончить падение, иначе следующее начнётся со старого места
  if ((hpT -= dt) <= 0 && health < 100) health = Math.min(100, health + dt * 11);
  warHud();
  if (gunBar) gunBar();
  if (boss.on && kingK !== hands.mode) {
    kingK = hands.mode;
    for (const b of $('king').children) b.setAttribute('aria-pressed', +b.dataset.g === kingK);
  }
  nav.guide(t, p, !!life.ride?.car);
  if (!hub.on) nav.radar(t, p, yaw, speed, { n: law.stars });
  city.update(p, cam.position, scene.fog.density, cam);
  if (playing && lookN++ % 60 === 0) lookAhead(p.x, p.z);
  if (playing && !leaving && !globalThis.STAY && !life.inside(p.x, p.z, p.y)) { // дошёл до края: дальше следующий кусок города
    const q = beyond(p.x, p.z);
    if (q) {
      leaving = true;
      fade.textContent = 'дальше: ' + PLACES[q.k].title;
      fade.classList.add('on');
      const o = life.ride?.car && !life.seat ? life.ride : null; // машина едет дальше вместе с тобой
      setTimeout(() => travel(q.k, q.at, yaw, o && { type: o.type, color: o.color, a: o.a }), 500);
    }
  }
  if (Q.advanced && !Q.weak) roamShade.update(p);
  signs.update(cam.position);
  median.update(cam.position);
  players.update(t);
  tunes.update(
    t,
    audio.on && !!audio.tap.c && document.visibilityState === 'visible' && party.near > 62,
    law.stars > 0 && law.hot,
    !!ride?.car && !third,
  );
  hero.obj.visible = (!fly && tp) || startShow;
  if (fly) cam.position.copy(p);
  else if (tp) {
    if (ride) face = ride.a;
    else if (((hero.gun && hero.aim) || hero.pee) && !flop) face = yaw + Math.PI;
    else if (speed > 0.3 && sway.stun <= 0) {
      const a = Math.atan2(vel.x, vel.z);
      let d = a - face;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      face += d * Math.min(1, dt * 10);
    }
    hero.obj.position.set(p.x, eyeY, p.z);
    hero.obj.rotation.y = face;
    hero.climb = climb.on;
    if (climb.on) hero.obj.rotation.y = face = Math.atan2(climb.on.dx, climb.on.dz);
    if (!hero.down) {
      hero.update(
        dt,
        speed,
        t,
        low,
        air,
        ride && life.seat ? { car: true, pas: life.seat, K: autos.seatK(ride, life.seat), a: ride.a, st: 0 } : ride,
      );
    }
    if (flop > 0) {
      if (!hero.down) {
        hero.obj.rotation.order = 'YXZ';
        hero.down = life.rag.begin(hero.rig, fallV[0], 1.2 + Math.hypot(...fallV) * 0.22, fallV[1], 'punch');
        if (air && vy < -4) life.rag.plunge(hero.down, fallV[0], vy, fallV[1]);
        cut = maim ? hands.maim(hero.rig, maim, fallV[0], fallV[1]) : null;
      }
      const d = hero.down;
      life.rag.step(d, dt);
      if (d.hit > 2.2 && d.t - (d.snd || -1) > 0.25) {
        d.snd = d.t;
        audio.hit('fall', p);
      }
      // нажал прыжок лёжа: вскакивает раньше
      if (wantJump && d.up < 0 && d.t > 0.5 && !air) {
        brisk = 1.9;
        flop = life.rag.RISE / brisk;
      }
      wantJump = false;
      const need = life.rag.RISE / brisk;
      // пока летит или катится, вставать рано
      if (d.up < 0 && flop < need + 0.1 && d.calm < 0.12 && d.v > (brisk > 1 ? 2.6 : 0.9) && d.t < 12) {
        flop = need + 0.1;
      }
      if (flop < need + 0.05 && d.up < 0) {
        d.brisk = brisk;
        life.rag.rise(d);
      }
      if (d.up >= 0) {
        if (cut) cut.dead = false;
        cut = null;
        p.x = d.at.x;
        p.z = d.at.z;
      } else {
        p.x = (d.p[3].x + d.p[4].x) / 2;
        p.z = (d.p[3].z + d.p[4].z) / 2;
      }
    } else if (hero.down) {
      face = hero.down.yaw ?? face; // если подняли раньше, чем он начал вставать, смотрит как смотрел
      hero.down = null;
      if (cut) cut.dead = false;
      cut = null;
      for (const o of [...hero.rig.arms, ...hero.rig.el, ...hero.rig.l, ...hero.rig.kn, hero.rig.head, hero.rig.body]) {
        o.rotation.set(0, 0, 0);
      }
      hero.obj.rotation.set(0, face, 0);
      hero.obj.position.set(p.x, eyeY, p.z);
      hero.update(dt, 0, t, 0, false, null);
    }
    const want = life.locked ? 0.45 : ins ? 1.7 : ride ? (ride.big ? 11.5 : ride.car ? 6.2 : 4) : 3.1,
      off = ins ? 0.2 : ride ? 0.42 : 0.66,
      tx = p.x + Math.cos(yaw) * off,
      tz = p.z - Math.sin(yaw) * off,
      ty = eyeY + (ride?.big ? 2.7 : ride?.car ? 1.45 : 1.56) - low * 0.45;
    if (inBus) camD = Math.min(camD, busRide.limit(-dir.x, -dir.z, 1.7));
    const bx = tx - dir.x * want,
      bz = tz - dir.z * want,
      k = inBus ? 1 : world.ray(p.x, p.z, bx, bz, p.y + 1),
      dd = inBus ? busRide.limit(-dir.x, -dir.z, 1.7) : want * Math.max(0.16, k * 0.9);
    camD += (dd - camD) * Math.min(1, dt * (dd < camD ? 30 : 5));
    cam.position.set(tx - dir.x * camD, ty - dir.y * camD, tz - dir.z * camD);
    cam.position.y = Math.max(
      cam.position.y,
      (ins
        ? eyeY
        : G.height(cam.position.x, cam.position.z) + relief.at(cam.position.x, cam.position.z) - relief.at(p.x, p.z)) +
        0.25,
    );
    if (ins) cam.position.y = Math.min(cam.position.y, eyeY + 1.95);
  } else {
    const A = ride ? 0.004 : Math.min(1, speed / 2) * (speed > 3.6 ? 0.045 : 0.022);
    cam.position.set(
      p.x + Math.cos(yaw) * Math.sin(bob) * A * 0.6,
      eyeY + (ride ? 1.62 + ride.K.seat : PLAYER.eye) - low * 0.72 - dip -
        (flop > 0 ? Math.min(1, flop * 1.4) * 1.15 : 0) + Math.abs(Math.cos(bob)) * A + Math.sin(t * 1.4) * 0.004,
      p.z - Math.sin(yaw) * Math.sin(bob) * A * 0.6,
    );
    if (ride?.car) autos.W(ride, ...autos.seatK(ride, life.seat).eye, cam.position);
    if (ride) {
      hero.fp = true;
      hero.obj.visible = playing;
      hero.obj.position.set(p.x, eyeY, p.z);
      hero.obj.rotation.y = face = ride.a;
      hero.update(
        dt,
        speed,
        t,
        low,
        air,
        life.seat ? { car: true, pas: life.seat, K: autos.seatK(ride, life.seat), a: ride.a, st: 0 } : ride,
      );
      hero.fp = false;
    }
  }
  if (!playing && !fly && !third && !q) { // на стартовом экране твой чувак стоит перед камерой
    const fx = -Math.sin(yaw),
      fz = -Math.cos(yaw),
      k = world.ray(p.x, p.z, p.x + fx * 4.4, p.z + fz * 4.4, p.y + 1),
      d = 4.4 * k * 0.85,
      side = innerWidth > 900 ? 0.25 : 0,
      x = p.x + fx * d + Math.cos(yaw) * side,
      z = p.z + fz * d - Math.sin(yaw) * side;
    hero.obj.visible = d > 2.6 && !life.locked;
    hero.obj.position.set(x, world.height(x, z, p.y), z);
    hero.obj.rotation.y = yaw + Math.sin(t * 0.5) * 0.35;
    hero.update(dt, 0, t, 0, false, null);
  }
  if (editor.on) { // примерочная: камера стоит перед персонажем
    const fx = -Math.sin(yaw),
      fz = -Math.cos(yaw),
      port = TW() < 760 && TH() > TW(),
      k0 = third || fly ? 0 : 4.4 * world.ray(p.x, p.z, p.x + fx * 4.4, p.z + fz * 4.4, p.y + 1) * 0.85,
      X = p.x + fx * k0,
      Z = p.z + fz * k0,
      Y = fly ? G.height(X, Z) : world.height(X, Z, p.y),
      hy = Y + (editor.face ? 1.6 : 0.93) * hero.obj.scale.y;
    const want = editor.face ? 1.3 : port ? 4.4 : 3.4,
      d = Math.min(want, Math.max(0.9, want * world.ray(X, Z, X - fx * want, Z - fz * want, Y + 1) * 0.95)),
      need = editor.face ? (port ? 1 : 0.62) : port ? 5 : 2.35,
      w = TW(),
      h = TH(),
      pw = Math.min(430, w * 0.52);
    hero.obj.visible = true;
    hero.obj.position.set(X, Y, Z);
    hero.obj.rotation.set(0, yaw + editor.rot, 0);
    hero.update(dt, 0, t, 0, false, null);
    cam.fov = 2 * Math.atan(need / 2 / d) * 180 / Math.PI;
    cam.setViewOffset(w, h, port ? 0 : pw / 2, port ? h * 0.275 : 0, w, h);
    cam.position.set(X - fx * d, hy, Z - fz * d);
    dir.set(fx, 0, fz);
  }
  const bagV = !ride && !fly && !editor.on && pack.view;
  if (bagV) { // инвентарь: камера встаёт спереди, чувак посередине
    const w = TW(), h = TH(), sx = sun.position.x - sun.target.position.x, sz = sun.position.z - sun.target.position.z;
    const sl = Math.hypot(sx, sz) || 1;
    if (!wasBag) { // где просторно и лицо на свету
      let top = -9;
      for (let i = 0; i < 8; i++) {
        const b = yaw + i * Math.PI / 4, fx = -Math.sin(b), fz = -Math.cos(b);
        const l = 3.3 * world.ray(p.x, p.z, p.x + fx * 3.3, p.z + fz * 3.3, p.y + 1);
        const v = l + (fx * sx + fz * sz) / sl * 0.8;
        if (v > top) {
          top = v;
          bagA = b;
        }
      }
    }
    const a = bagA;
    let d = 3.3 * world.ray(p.x, p.z, p.x - Math.sin(a) * 3.3, p.z - Math.cos(a) * 3.3, p.y + 1);
    d = Math.max(0.9, d * 0.92);
    const need = 2.15 * h / Math.max(60, bagV.y1 - bagV.y0);
    hero.obj.visible = true;
    hero.obj.position.set(p.x, eyeY, p.z);
    hero.obj.rotation.set(0, a + Math.PI + bagV.rot, 0);
    if (!tp) hero.update(dt, 0, t, 0, false, null);
    cam.fov = 2 * Math.atan(need / 2 / d) * 180 / Math.PI;
    cam.setViewOffset(w, h, w / 2 - bagV.x, h / 2 - (bagV.y0 + bagV.y1) / 2, w, h);
    cam.position.set(p.x - Math.sin(a) * d, eyeY + 0.95 * hero.obj.scale.y, p.z - Math.cos(a) * d);
    dir.set(Math.sin(a), 0, Math.cos(a));
    wasBag = true;
  } else if (wasBag) {
    wasBag = false;
    cam.clearViewOffset();
    cam.fov = PLAYER.fov;
    cam.updateProjectionMatrix();
    if (!tp) hero.obj.visible = false;
  }
  autos.inside(ride?.car && !third && !fly && !tuning.on ? ride : null);
  force.update(dt);
  handsAt = playing && !fly && (!ride || (hands.mode > 6 && ((!!ride.car && hands.mode < 19) || !!ride.pose))) &&
    !flop && !life.locked &&
    !grab.k && !climb.on;
  if (shake > 0.01) {
    const k = shake * 0.07;
    cam.position.x += Math.sin(t * 91) * k;
    cam.position.y += Math.sin(t * 77) * k;
    cam.position.z += Math.sin(t * 83) * k;
    shake *= Math.exp(-dt * 7);
  }
  tuning.update(dt);
  const shopV = tuning.cam(cam, dir, dt);
  if (shopV) hero.obj.visible = false;
  cam.lookAt(tmp.copy(cam.position).add(dir));
  if (!tp && !fly && !editor.on && !bagV && (hero.jolt || sway.roll > 0)) { // от первого лица качает взгляд
    const s = Math.sin(yaw), c = Math.cos(yaw), k = Math.sin(sway.roll * Math.PI);
    cam.rotateX((sway.x * s + sway.z * c) * 0.3 - k * 0.55);
    cam.rotateZ((sway.x * c - sway.z * s) * -0.32 + k * 0.4);
  }
  let tripFov = 0;
  if (party.trip.drunk + party.trip.high > 0 || wasTrip) { // выпил или дунул: мир плывёт
    const q = party.sway(t), on = party.trip.drunk + party.trip.high > 0;
    if (playing && !flop && !life.locked && !bagV && !shopV) {
      yaw += q.yaw * dt;
      pitch = clamp(pitch + q.pitch * dt, -1.45, 1.45);
      cam.rotateZ(q.roll);
      tripFov = q.fov;
    }
    post.uniforms.uA.value = on ? Math.max(cfg.blur / 100, q.blur) : cfg.blur / 100;
    post.uniforms.uS.value = S.q.sat * (on ? q.sat : 1);
    wasTrip = on;
  }
  const fov = PLAYER.fov + tripFov +
    (ride?.car ? Math.min(12, speed * 0.5) + (nitro.on ? 9 : 0) : speed > 3.6 && !third ? 4 : 0) -
    hands.narrow;
  if (!editor.on && !bagV && !shopV && Math.abs(cam.fov - fov) > 0.05) {
    cam.fov += (fov - cam.fov) * Math.min(1, dt * 6);
    cam.updateProjectionMatrix();
  }
  hero.rig.head.visible = !(ride && !tp && !fly && playing);
  cam.updateMatrixWorld();
  if (shops.racks.length && p.y > 127) hang();
  hands.update(dt, t, handsAt, !third && !bagV);
  hands.graf.update(dt, cam.position);
  const sc = handsAt ? hands.scope : 0;
  if (sc !== scopeK) {
    scopeEl.style.opacity = scopeK = sc;
    document.documentElement.classList.toggle('aimed', sc > 0.5);
  }
  pack.update(dt, S.q.win > 0);
  {
    cam.getWorldDirection(treeV);
    forest.see.k = Math.min(1, cfg.auto ? LK[tier] : cfg.draw / 100);
    forest.update(
      cam.position.x,
      cam.position.z,
      Math.atan2(-treeV.x, -treeV.z),
      Math.asin(clamp(treeV.y, -1, 1)),
      Math.atan(Math.tan((cam.fov * Math.PI) / 360) * cam.aspect),
    );
  }
  lawn.show(grassOn() && !inBus); // в салоне трава не лезет сквозь пол
  if (grassOn()) lawn(cam.position, t);
  air0.tick(t, dt, ins);
  audio.rain(air0.wet);
  air0.o.visible = !ins;
  air0.u.uT.value = t;
  air0.u.uPx.value = TH() * pr * 0.8;
  fete.update(t, cam.position);
  sky.uniforms.uT.value = t;
  for (const s of steams) s.uniforms.uT.value = t;
  talk.update(dt, p, life.sitters);
  yard.update(t, p, cam.position, talk, audio);
  loaded();
  crew.update(dt, t);
  party.update(dt, t, cam.position, N.n.value, ins);
  zoo.update(dt, t);
  settlers?.(dt);
  spook(dt, t, ins && !inBus);
  feet.update(ins && !inBus ? 0 : sun.intensity, scene.environmentIntensity, cam.position);
  traffic.update(dt, t);
  busRide.carry(dt, cam.position, hero.obj.position);
  phone.update(dt);
  birds.update(dt, t, p);
  audio.update(cam.position, dir, ins, birds.takeoff, engine(ride));
  audio.duck(net.talking > 0.15 ? 1 : 0);
  for (const b of beacons) b(t);
  shineAll(t);
  blue.forEach((o, i) => o && audio.siren(o.beam === 2 && !o.wreck, o.pos, t, i));
  flashK *= Math.exp(-dt * 6);
  const e = post.uniforms.uE;
  e.value += (glow.exposure * (ins && !inBus ? (S.q.win ? 1.55 : 1.4) : 1) * (1 - 0.42 * woods.dread) - e.value) *
      Math.min(1, dt * 1.6) +
    flashK * dt * 14;
  post.uniforms.uT.value = Math.floor(t * 24) / 24;
  if (TOON) {
    const k = Math.tan((cam.fov * Math.PI) / 360);
    post.uniforms.uTn.value.set(k * cam.aspect, k);
  }
  relief.e0 = relief.at(p.x, p.z);
  cam.updateMatrixWorld(); // иначе при резком повороте машины отстают на кадр
  paint();
}
function paint() {
  if (Q.weak) drain(R, 1.5);
  if (tiny.list.length) tiny.update(cam.position, film.h / 2 / Math.tan((cam.fov * Math.PI) / 360));
  const shadows = sun.castShadow && R.shadowMap.needsUpdate ? sun.shadow.getFrustum() : null;
  if (shadows || lodN++ % 8 === 0) lodUpdate(shadows);
  if (shadows) lodN = 0; // на следующем кадре сразу вернём видимость для камеры
  const view = visibility(cam, cfg.auto ? LK[tier] : cfg.draw / 100, shadows);
  treeFilter.refresh(view);
  autos.cull(view);
  // Новая модель машины могла запросить обновление уже после отбора по солнцу.
  // Во всех режимах ждём кадра, когда собраны и объекты за спиной.
  const deferShadow = !shadows && R.shadowMap.needsUpdate;
  if (deferShadow) R.shadowMap.needsUpdate = false;
  try {
    crowd.hide(view);
    if (shadows) roamShade.before();
    film.draw(scene, cam);
  } finally {
    if (shadows) roamShade.after();
    if (deferShadow) R.shadowMap.needsUpdate = true;
    crowd.restore();
  }
}
// селфи: камера на вытянутой руке смотрит в лицо
function selfie() {
  const a = yaw + Math.PI, s = Math.sin(a), c = Math.cos(a), was = [hero.obj.visible, hero.rig.head.visible, cam.fov];
  hero.obj.visible = hero.rig.head.visible = true;
  hero.obj.position.set(p.x, eyeY, p.z);
  hero.obj.rotation.set(0, a, 0);
  hero.update(0.001, 0, t, 0, false, null);
  hero.rig.arms[0].rotation.set(-1.35, 0, 0.25);
  hero.rig.el[0].rotation.set(-0.15, 0, 0);
  hero.rig.head.rotation.z = 0.14;
  const h = eyeY + 1.66 * hero.obj.scale.y;
  cam.position.set(p.x + s * 0.95 + c * 0.22, h + 0.1, p.z + c * 0.95 - s * 0.22);
  cam.fov = 52;
  cam.updateProjectionMatrix();
  cam.lookAt(p.x - c * 0.05, h - 0.06, p.z + s * 0.05);
  cam.updateMatrixWorld();
  hands.hide?.(true);
  paint();
  hands.hide?.(false);
  [hero.obj.visible, hero.rig.head.visible, cam.fov] = was;
  cam.updateProjectionMatrix();
}
const view = (a, d, h) => {
  third = false;
  fly = true;
  startShow = true;
  playing = false;
  const o = hero.obj.position;
  pose(
    o.x + Math.sin(hero.obj.rotation.y + a) * d,
    o.y + h,
    o.z + Math.cos(hero.obj.rotation.y + a) * d,
    hero.obj.rotation.y + a,
    0,
  );
};
const q = new URLSearchParams(location.search).get('cam'); // ?cam=x,y,z,yaw,pitch для повторяемых ракурсов
const pose = (x, y, z, a, b, fl = true) => {
  fly = fl;
  p.set(x, y, z);
  yaw = a;
  pitch = b;
  eyeY = y;
  vy = 0;
  air = false;
  vel.set(0, 0, 0);
};
if (q) pose(...q.split(',').map(Number));
const profile = makeProfile(R);
let errN = 0;
function loop(ms) {
  requestAnimationFrame(loop);
  if (!playing && !touch && !editor.on && ms - last < 45) return; // на стартовом экране и в паузе хватает 20 кадров: вкладка в фоне не должна греть компьютер
  const raw = (ms - last) / 1000;
  last = ms;
  const started = resolution && cfg.auto ? performance.now() : 0;
  profile?.begin(raw);
  try {
    frame(clamp(raw, 0.001, 0.05));
  } catch (e) {
    if (errN++ < 5) console.error(e);
    film.draw(scene, cam);
  } finally {
    profile?.end();
  } // одна ошибка не должна останавливать картинку
  if (playing && document.visibilityState === 'visible' && raw < 1.5) {
    slow += (raw - slow) * Math.min(0.5, raw * 1.8);
    if (cfg.auto && resolution) {
      const next = resolution.step(raw, (performance.now() - started) / 1000, pr, cap());
      if (next !== pr) {
        pr = next;
        size();
      }
    }
    heavy += raw;
    frames++;
    if (heavy > 3.5 && frames > 8) {
      if (cfg.fps) $('fps').textContent = `${Math.round(1 / slow)} FPS, ${film.w}×${film.h}`;
      if (!cfg.auto) {
        heavy = frames = 0;
        return;
      }
      const low0 = touch ? 0.8 : 0.95;
      if (slow > 0.036) {
        if (!lower() && slow > 0.05) regrade();
        lawn.show(grassOn());
      } else {
        stuck = Math.min(stuck, 0);
        if (!resolution && slow > 0.02 && pr > low0) {
          pr = Math.max(low0, pr - 0.15);
          size();
        }
      }
      easy = slow < 0.0175 ? easy + heavy : 0;
      if (easy > 14) {
        easy = 0;
        raise();
      }
      heavy = 0;
      frames = 0;
    }
  } else resolution?.reset();
}
if (touch) { // картинки на видеокарту по одной, иначе память скачет вдвое
  const L = new Set();
  scene.traverseVisible((o) => {
    for (const m of [].concat(o.material || [])) {
      for (const k in m) if (m[k]?.isTexture) L.add(m[k]);
      for (const k in m.uniforms || {}) if (m.uniforms[k].value?.isTexture) L.add(m.uniforms[k].value);
    }
  });
  let sum = 0;
  for (const q of L) {
    const im = q.source.data;
    if (q.isRenderTargetTexture || !q.version || !im || im.gone) continue;
    R.initTexture(q);
    sum += (im.width || 0) * (im.height || 0) * (im.depth || 1) * 4;
    if (sum > 9e6) {
      sum = 0;
      await breath(99, 70);
    }
  }
  await breath(99, 250);
  // и двор показываем видеокарте кусками
  const C = scene.children.filter((o) => o.visible && !o.isLight), N = Math.ceil(C.length / (weak ? 14 : 7));
  relief.e0 = relief.at(p.x, p.z);
  R.shadowMap.needsUpdate = false;
  for (const o of C) o.visible = false;
  if (film.direct) { // куски двора не должны мелькать на экране: рисуем их в одну точку
    R.setScissor(0, 0, 1, 1);
    R.setScissorTest(true);
  }
  for (let i = 0; i < C.length; i += N) {
    const B = C.slice(i, i + N);
    for (const o of B) o.visible = true;
    if (film.direct) R.render(scene, cam); // шейдеры и буферы те же, что у настоящего кадра; на экране одна точка
    else {
      R.setRenderTarget(film.rt);
      R.render(scene, cam);
      R.setRenderTarget(null);
    }
    for (const o of B) o.visible = false;
    await breath(99, 80);
  }
  for (const o of C) o.visible = true;
  R.setScissorTest(false);
  R.shadowMap.needsUpdate = sun.castShadow;
}
// модели машин, что стоят рядом, лепим до входа: чем слабее устройство, тем меньше, остальные дошьются на ходу
for (let n = Q.by(40, 40, 12, 8);;) {
  const made = autos.soon(p, n); // 0 больше нечего, 1 слепили, 2 модель ещё считает фоновый поток
  if (!made) break;
  if (made === 1) n--;
  await breath(89);
}
{
  // шейдеры видеокарта собирает сама, а машины и полные листы тех, кто стоит у входа, досчитывают фоновые потоки:
  // ждём то и другое разом
  const shaders = warm(90, 98);
  await settled();
  await shaders;
}
tiny.gather();
const drawn = performance.now();
frame(0.016);
// Отражение двора на машинах это ещё шесть кадров подряд. Первый кадр прошёл быстро: снимем его, когда приглашение
// войти уже на экране. Шёл долго (шейдеры собираются впервые или машина слабая): снимаем сейчас, иначе замрёт уже игра
const swift = performance.now() - drawn < 700;
if (!swift) {
  await breath(99);
  mirror();
}
R.shadowMap.needsUpdate = false;
if (touch) await breath(99, 250);
ready = true;
boot.on = false;
if (touch) {
  setTimeout(() => {
    try {
      localStorage.setItem('rayon.boot', 0);
    } catch { /* хранилища нет */ }
  }, 6000);
}
$('go').textContent = (TOWN ? PLACES[PLACE].title + ': ' : '') + (touch ? 'нажми, чтобы войти' : 'кликни, чтобы войти');
requestAnimationFrame(loop);
if (swift) {
  setTimeout(() => {
    mirror();
    autos.api.shadows();
  }, 120);
}
// видеокарта отвалилась (на телефонах от нехватки памяти): не висим, а перезагружаемся полегче
cv.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  lower();
  if (Q.auto && Q.grade < 3) Q.remember(Q.grade + 1); // памяти не хватило: в следующий раз класс устройства ниже
  say('видеокарта не тянет, перезагружаю полегче');
  let n = 0;
  try {
    n = +(sessionStorage.getItem('rayon.lost') || 0);
    sessionStorage.setItem('rayon.lost', n + 1);
  } catch { /* хранилища нет */ }
  if (n < 3) setTimeout(() => location.reload(), 1600);
});
window.district = {
  wreck,
  party,
  glass,
  lamps,
  broken,
  profile,
  passes: passes?.stats,
  treeStats: treeFilter.stats,
  get skippedPeople() {
    return crowd.skipped;
  },
  remote,
  pageInfo,
  homes,
  force,
  grab,
  streets,
  signs,
  median,
  corpses,
  hub,
  wheel,
  players,
  armory,
  tuning,
  nitro,
  padEdit,
  jobs,
  crew,
  zoo,
  woods,
  traffic,
  birds,
  medics,
  cfg,
  lookCfg,
  menu,
  boss,
  giveUp,
  setSeason,
  sport,
  skaters,
  dayPart,
  night,
  N,
  torch: () => torch(),
  sun,
  pack,
  skate,
  tunes,
  city,
  mapOn,
  mapOff,
  law,
  nav,
  guns,
  shot,
  get hp() {
    return health;
  },
  set hp(v) {
    health = v;
  },
  air0,
  fete,
  editor,
  chars,
  toEdit,
  audio,
  lower,
  farFolk,
  tiny,
  roamShade,
  feet,
  get tier() {
    return tier;
  },
  loose,
  breakable,
  smash,
  garden,
  knock: (s, x, z) => knocked(s, x, z),
  jolt,
  sway,
  phone,
  busRide,
  land: (v) => land(v),
  get flop() {
    return flop;
  },
  boom,
  relief,
  turnTo: (a) => {
    yaw = a;
  },
  talk,
  yard,
  swear,
  hurt,
  pose,
  frame,
  R,
  scene,
  cam,
  world,
  p,
  G,
  mainAt,
  carP,
  keys,
  trees,
  life,
  stair,
  autos,
  fx,
  hands,
  knocked,
  season,
  S,
  home,
  enter,
  view,
  net,
  get hero() {
    return hero;
  },
  set: (o) => {
    if ('third' in o) third = o.third;
    if ('fly' in o) fly = o.fly;
  },
  state: () => ({ x: p.x, y: p.y, z: p.z, yaw, pitch, third, fly, speed, pr, fps: 1 / slow, grade: Q.grade }),
};
