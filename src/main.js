import { engine } from './audio/engine.js';
import { startLoop } from './core/loop.js';
import { bindSession } from './ui/session.js';
import { makeVisibility } from './render/visibility.js';
import { planPopulation } from './npc/population.js';
import { birdPickup, findBottles, placeInteractions, weaponPickup } from './gameplay/interactions.js';
import { makeDisplay } from './render/display.js';
import { makeAtmosphere } from './world/atmosphere.js';
import { makeCamera } from './render/camera.js';
import { bindMicrophone, bindSound } from './ui/sound.js';
import { buildDistrict } from './world/district.js';
import { makeReflection, prepareRenderer, uploadTextures } from './render/startup.js';
// Игра целиком: собирает мир, людей и меню, потом крутит главный цикл (frame и loop в конце файла).
import { $, boot, breath, touch, weak } from './core/boot.js';
import * as THREE from 'three';
import { PEOPLE } from './characters/cast.js';
import { portraitsReady } from './characters/portraits/index.js';
import { S, SEASONS } from './core/seasons.js';
import { EXTRA, NET, PLAYER } from './core/config.js';
import { box, clamp } from './core/utils.js';
import { makeHero } from './characters/hero.js';
import { makePack } from './gameplay/inventory.js';
import { loadChars } from './online/character-storage.js';
import { makeNet } from './online/net.js';
import { makeLoose } from './gameplay/loose-objects.js';
import { makeBoom } from './gameplay/explosions.js';
import { makeTraffic } from './vehicles/traffic.js';
import { makeZoo } from './npc/animals.js';
import { makeForest } from './npc/forest.js';
import { makeCrew } from './npc/crew.js';
import { makeHands } from './gameplay/hands.js';
import { makeGuns } from './gameplay/guns.js';
import { makeLaw } from './npc/police.js';
import { makeMedics } from './npc/ambulance.js';
import { makeCorpses } from './npc/corpses.js';
import { makeNav } from './ui/map.js';
import { makeLife } from './npc/life.js';
import { makeTalk, SWEAR, tough } from './npc/talk.js';
import { buildYard } from './world/yard-details.js';
import { makeAudio } from './audio/sound.js';
import { makeTunes } from './audio/music.js';
import { cfg, loadCfg } from './ui/settings.js';
import { makeSkate, SPOT } from './vehicles/skateboard.js';
import { inside } from './world/collision.js';
import { relief, rigid } from './world/terrain.js';
import { buildHotel } from './world/hotel.js';
import { buildStreetSigns, nameStreets } from './world/streets.js';
import { makeFilm } from './render/film.js';
import { makeSnap } from './ui/item-snapshots.js';

{
  let k = 'winter';
  try {
    k = localStorage.getItem('rayon.season') || k;
  } catch { /* хранилища нет */ }
  const u = new URLSearchParams(location.search).get('season');
  if (SEASONS[u]) k = u;
  if (SEASONS[k]) S.set(k);
}
const {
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
} = await buildDistrict({ breath, touch, weak });
await breath(59);
const { air0, birds, exhaust, updateWeather, spook } = makeAtmosphere({
  scene,
  carP,
  T,
  G,
  near,
  blackCar,
  autos,
  sky,
  sun,
  touch,
});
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
await portraitsReady;
let hero = makeHero(T, me.look);
scene.add(rigid(hero.obj));
await breath(60);
const audio = makeAudio(carP), tunes = makeTunes(() => audio.tap);
try {
  tunes.on = localStorage.getItem('rayon.music') !== '0';
} catch { /* хранилища нет */ }
let life = null;

const mirror = makeReflection({ R, scene, carP, autos, forest, G, player: () => hero });
const warm = prepareRenderer({ R, scene, cam });
await warm(60, 69);
mirror();
await breath(70);
let shake = 0;
Object.assign(autos.api, {
  mine: () => (life?.ride?.car && !life.seat ? life.ride : null),
  sound: (k, at, v) => audio.hit(k, at, v),
  shake: (k) => {
    shake = Math.max(shake, k);
  },
  shadows: () => {
    R.shadowMap.needsUpdate = true;
  },
});
R.shadowMap.needsUpdate = true;

const { pCam, pScene, post, rt, expose } = makeFilm({ cam, touch, weak });
loadCfg(touch);
const display = makeDisplay({ cam, rt, post, R, lawn, sun, autos });
const { size, lower, grassOn, turn, TH, TP } = display;
addEventListener('resize', () => {
  turn(playing);
  size();
});

// ── управление ──
const p = new THREE.Vector3(PLAYER.start[0], 0, PLAYER.start[1]);
p.y = world.height(p.x, p.z, 0);
let yaw = Math.atan2(-(PLAYER.look[0] - p.x), -(PLAYER.look[1] - p.z)),
  pitch = 0.1,
  playing = false,
  third = touch,
  fly = false,
  bob = 0,
  stepAcc = 0,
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
const { music, sound } = bindSound({ audio, tunes, snd });
const lock = async () => {
  try {
    await cv.requestPointerLock();
  } catch { /* без захвата мыши: смотрим, зажав кнопку */ }
};
let opening = true;
const enter = () => {
  if (!ready) return;
  opening = false;
  playing = true;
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
    if (display.wantTurn) await screen.orientation?.lock?.('landscape');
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
  wheel?.close(false);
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
  legend();
};
let locked = false;
document.addEventListener('pointerlockchange', () => {
  const l = document.pointerLockElement === cv;
  if (locked && !l && playing && !hub.on) hub.open('карта');
  locked = l;
});
const freeze = () => {
    keys.clear();
    vel.set(0, 0, 0);
    stick.f = stick.s = 0;
    hands.trig(false);
    hands.aimOn(false);
    wheel.close(false);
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

// мигалки: только маячки, с сиреной, выключить
const uazCar = autos.cars.find((q) => q.tag === 'uaz'),
  medCar = autos.cars.find((q) => q.tag === 'med'),
  beam = () => {
    const o = life.ride;
    if ((o !== uazCar && o !== medCar) || life.seat) return;
    o.beam = (o.beam + 1) % 3;
    audio.hit('tick', p);
    say(['мигалки выключены', 'мигалки', 'мигалки и сирена'][o.beam]);
  },
  horn = () => {
    const o = life.ride;
    if (o === uazCar || o === medCar) {
      beam();
      return;
    }
    audio.hit('horn', p);
    net.event([16, 0]);
  };
setInterval(() => {
  const H = document.documentElement.classList;
  H.toggle('uaz', !!life?.ride && (life.ride === uazCar || life.ride === medCar));
  H.toggle('ride', !!life?.ride);
  H.toggle('car', !!life?.ride?.car);
}, 150);
const dir = new THREE.Vector3(), tmp = new THREE.Vector3();
let flop = 0, sled = false, hinted = false;
function move(dt) {
  if (flop > 0) flop = Math.max(0, flop - dt);
  const k = (a, b) => flop > 0 ? 0 : +(keys.has(a) || keys.has(b)),
    live = playing && !flop,
    f = live ? k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown') + stick.f : 0,
    s = live ? k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft') + stick.s : 0,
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
  if (life.locked) {
    life.walk(f, s);
    speed = 0;
    wantJump = false;
    vel.set(0, 0, 0);
    return;
  }
  const n = Math.hypot(f, s) || 1,
    V = (fly ? (run ? 40 : 14) : duck ? 1.2 : run ? PLAYER.run : PLAYER.walk) * Math.min(1, Math.hypot(f, s)) *
      (f < 0 && !fly ? 0.75 : 1),
    sy = Math.sin(yaw),
    cy = Math.cos(yaw);
  tmp.set(((-sy * f + cy * s) / n) * V, 0, ((-cy * f - sy * s) / n) * V);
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
  } else vel.lerp(tmp, 1 - Math.exp(-dt * (fly ? 5 : air ? 2.2 : 11)));
  if (steep > 0.16 && out1 && S.win.value > 0.5 && !hinted) {
    hinted = true;
    say(touch ? 'горка: кнопка «присесть», и поехали' : 'горка: зажми C, и поехали');
  }
  if (fly) {
    p.addScaledVector(vel, dt);
    p.y = clamp(p.y, G.height(p.x, p.z) + 0.5, 140);
    speed = 0;
  } else {
    if (wantJump && !air) {
      vy = PLAYER.jump;
      air = true;
    }
    wantJump = false;
    if (air) {
      vy -= 15 * dt;
      p.y += vy * dt;
    }
    const ox = p.x, oz = p.z, N = Math.ceil((vel.length() * dt) / 0.12) || 1;
    for (let i = 0; i < N; i++) {
      p.x += (vel.x * dt) / N;
      p.z += (vel.z * dt) / N;
      world.resolve(p, PLAYER.radius);
      const h = world.height(p.x, p.z, p.y);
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
    speed = Math.hypot(p.x - ox, p.z - oz) / Math.max(dt, 1e-4);
  }
  if (fly || air) {
    p.y += eB - relief.at(p.x, p.z);
    if (!fly) p.y = Math.max(p.y, world.height(p.x, p.z, p.y + 0.4) - 0.02);
  }
  city.clamp(p);
}
let dip = 0;
const land = (v) => {
  if (v > 3) audio.step(true, false);
  if (v > 9) {
    dip = 0.9;
    low = 1;
    audio.thud();
    if (v > 11) knocked(3.2);
  }
};
let health = 100, hpT = 0, armT = 0, fallV = [0, 0];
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
  if (health > 0) return false;
  health = 45;
  knocked(3.6, dx * 4.2, dz * 4.2);
  say('тебя вырубили');
  return true;
};
// пуля: хп уходит, на нуле падаешь, но никогда не умираешь
const shot = (d, dx, dz, pal = false) => {
  if (flop > 0 || fly || !playing) return;
  health -= d;
  hpT = 6;
  shake = Math.max(shake, 0.55);
  red(0.5);
  audio.hit('flesh', p);
  if (health > 0) return;
  health = 45;
  if (life.ride) life.leave();
  knocked(6, dx * 3, dz * 3);
  say(pal ? 'тебя подстрелил игрок ' + (pal.name || 'без имени') : 'тебя подстрелили');
  if (pal?.j) died(pal);
};
// игрок бьёт игрока: кулак, бита, нож
const died = (o) => setTimeout(() => net.event([11, o.j % 1e6]), 200),
  beaten = (m, dx, dz, o) => {
    if (flop > 0 || fly || !playing || life.ride) return;
    health -= m === 6 ? 40 : m === 5 ? 36 : 20;
    hpT = 6;
    shake = Math.max(shake, 0.9);
    red(0.55);
    audio.hit(m === 6 ? 'stab' : 'punch', p);
    vel.x += dx * 3;
    vel.z += dz * 3;
    if (health > 0) return;
    health = 45;
    knocked(m === 5 ? 5 : 4, dx * 4.4, dz * 4.4);
    say('тебя уложил игрок ' + (o.name || 'без имени'));
    died(o);
  };
// обматерить: кто рядом и слышит, тот ответит
let swearT = 0;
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
  s = Math.max(s, 3.3);
  fallV = [vx, vz];
  talk?.close();
  flop = s;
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
  pose(PLAYER.start[0], world.height(PLAYER.start[0], PLAYER.start[1], 0), PLAYER.start[1], yaw0, 0.1, false);
  say('снова у подъезда');
};
const tmp2 = new THREE.Vector3();
const V0 = (run) => (run ? 22 : 8);

// дальние мелочи не рисуем: в тумане их не видно
// лифт, крыша, велик, скутер, соседи
const yaw0 = yaw,
  hp = (u, n) => [mainAt.o.x + mainAt.u.x * u + mainAt.n.x * n, mainAt.o.z + mainAt.u.z * u + mainAt.n.z * n],
  out = Math.atan2(mainAt.n.x, mainAt.n.z);
const { routes, seat, WALK, KIDS, standAt } = planPopulation({
  scene,
  D,
  city,
  G,
  world,
  touch,
  shops,
  autos,
  mainAt,
  hp,
  walks,
  benches,
});
const showingOpening = () => opening && seat && !fly && !editor.on && !q;
await breath(73);
const yard = buildYard({ scene, D, M, world, G, near, trees, hp, out, porches, benches, stair, touch });
await breath(77);
const talk = makeTalk({
  scene,
  cam: cam.position,
  audio,
  say,
  touch,
  hooks: {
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
  floor: (x, z, t) => {
    knocked(3.2, x, z);
    say(t);
  },
  say,
  event: (e) => net.event(e),
  leave: () => life.leave(),
  sound: (k, at) => audio.hit(k, at),
  roll: (v, h) => audio.roll(v, h),
  shake: (k) => {
    shake = Math.max(shake, k);
  },
});
life = await makeLife({
  breath,
  boards: skate.boards,
  autos,
  shops,
  scene,
  world,
  G,
  stair,
  flat,
  hero,
  paths: routes,
  lite: touch,
  seats: seat
    ? [[-0.335, 1], [0.335, 5]].map(([k, q]) => ({
      x: seat.x + Math.cos(seat.a) * k - Math.sin(seat.a) * 0.02,
      z: seat.z - Math.sin(seat.a) * k,
      a: seat.a,
      k: q,
    }))
    : [],
  stands: standAt(),
  kids: KIDS,
  rides: [['bike', 6.0, 3.3, 1.9], ['moped', 7.9, 4.0, 0.7]].map(([kind, u, n, a]) => {
    const [x, z] = hp(u, n);
    return { kind, x, z, a: out + a };
  }),
  api: {
    p,
    M,
    talk,
    observer: () => showingOpening() ? openingEye : p,
    eye: () => showingOpening() ? openingEye.y : fly ? p.y : p.y + PLAYER.eye - .72 * low,
    walkers: WALK,
    yaw: () => yaw,
    first: () => !third,
    flop: () => flop > 0 || !playing || fly,
    dir: () => new THREE.Vector3(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)),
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
let zoo = null, crew = null;
let startShow = false;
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
    a: life.ride ? life.ride.a : playing && !third ? yaw + Math.PI : face,
    low,
    air,
    fly,
    down: flop > 0,
    ride: life.rideNo(),
    st: life.ride ? life.ride.st : 0,
    look: me.look,
    name: me.name,
  }),
  onCount: (n) => {
    chip.textContent = n > 1 ? `онлайн: ${n}` : n ? 'онлайн, пока один' : 'играешь один';
    micB.hidden = !voice || !n || !navigator.mediaDevices?.getUserMedia;
  },
  onEvent: (
    e,
    o,
  ) => (e[0] === 16
    ? audio.hit('horn', { x: o.x, y: o.y, z: o.z })
    : e[0] > 12
    ? pack.remote(e, o)
    : e[0] === 12
    ? skate.heard(e, o, p)
    : hands.remote(e, o)),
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
const { micAuto, micKeep } = bindMicrophone({ net, micB, voice });
const dress = () => {
  pack?.stop();
  hero.free();
  hero = makeHero(T, me.look);
  scene.add(rigid(hero.obj));
  hands.dress();
};
// ── кулак, бутылки, спички ──
let handsAt = false;
const bottles = findBottles({ near, benches, bins, stair, shops });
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
    kick: (u, s) => {
      pitch = Math.min(1.45, pitch + u);
      yaw += s;
      armT = 25;
    },
    aim: (v, eye) => aimDir(v, eye),
    speed: () => speed,
    solids: [stair.g, ...(flat?.g ? [flat.g] : [])],
    hero: () => hero,
    sleeve: () => [me.look[1], me.look[4], me.look[12], me.look[16]],
    eye: () => tmp2.set(p.x, eyeY + PLAYER.eye - low * 0.72 - 0.06, p.z),
    dir: (v) => v.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)),
    shake: (k) => {
      shake = Math.max(shake, k);
    },
    event: (e) => net.event(e),
    mates: () => net.others.values(),
    tag: () => net.tag,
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
// ── физика и взрывы ──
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
    lite: touch,
    api: {
      p,
      say,
      red,
      zoo: () => zoo,
      birds: () => birds,
      event: (e) => setTimeout(() => net.event(e), 140),
      shake: (k) => {
        shake = Math.max(shake, k);
      },
      floor: (dx, dz, t) => {
        knocked(3.6, dx, dz);
        say(t);
      },
      flash: (d) => {
        flashK = Math.max(flashK, 1.6 / (1 + d * 0.06));
      },
    },
  });
// ── стволы, розыск, радар ──
const TG = { x: 0, y: 0, z: 0, low: 0, speed: 0, lying: false, car: false },
  solids = [stair.g, ...(flat?.g ? [flat.g] : [])];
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
    solids,
    snow: () => S.win.value > 0.5,
    crime: (...a) => law.crime(...a),
    calm: () => law.stars < 2,
    down: (f) => {
      if (f.o.gear) law.add(0.55);
    },
    take: (k, n) => !life.ride && !fly && playing && hands.give2(k, n),
    armed: () => hands.mode > 6 || armT > 0 || law.stars > 2,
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
// куда целимся: от третьего лица сперва смотрим, что под прицелом у камеры, потом стреляем туда из рук
const aimP = new THREE.Vector3(),
  aimDir = (v, eye) => {
    v.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
    if (third) {
      const k = camera.distance + 0.5;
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
  signs = buildStreetSigns({ scene, D, city, streets, world, height: G.height, inside, lite: touch });
const nav = makeNav({
    D,
    city,
    streets,
    homes: new Set(),
    places: [
      { x: mainAt.o.x, z: mainAt.o.z, kind: 'home' },
      ...(shops.portals[0] ? [{ x: shops.portals[0].a[0], z: shops.portals[0].a[2], kind: 'shop' }] : []),
      { x: SPOT.x, z: SPOT.z, kind: 'skate' },
    ],
  }),
  fade = $('fade'),
  war = $('war'),
  warS = war.querySelector('p'),
  warB = war.querySelector('div');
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
    mode: () => (boss.on ? cfg.cops : Math.max(1, cfg.cops)),
    live: () => playing && !fly,
    hidden: () => life.locked || pack.hidden(p) || !!flat?.inside(p.x, p.z, p.y),
    lying: () => flop > 0,
    dummy: new THREE.Vector3(),
    floor: (dx, dz, t) => {
      knocked(3.6, dx, dz);
      say(t);
    },
    news: (k) => {
      const t = { wanted: 'тебя ищут мусора', riot: 'вызвали подкрепление' }[k];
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
const corpses = makeCorpses({ scene, world, life, medics, talk, audio, player: () => p, lite: touch });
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
  api: {
    pet: (o) => {
      if (o.fur === 'ginger' && talk.bag.q.vas === 1) {
        talk.bag.q.vas = 2;
        talk.save();
        say('это Васька! расскажи бабе Люде');
      }
    },
    p,
    cam: cam.position,
    home: PLAYER.start,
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
      if (health <= 0) {
        health = 45;
        knocked(4, dx * 3, dz * 3);
        say(wolf ? 'загрызли волки' : 'загрызли собаки');
      }
    },
  },
});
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
  people: (touch ? [0, 9, 10] : [0, 9, 10, 3, 8, 30, 13]).map((k) => PEOPLE[k]),
  lite: touch,
  api: {
    p,
    cam: cam.position,
    live: () => playing && !fly,
    mine: () => (life.ride?.car && !life.seat ? life.ride : null),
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
birdPickup({ birds, life, p });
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
    lite: touch,
    armed: () => hands.mode >= 5,
    dir: () => new THREE.Vector3(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)),
    items: () => hands.refresh(),
    crime: (...a) => law.crime(...a),
  },
});
nav.blips = () =>
  [
    ...(nav.medic?.() ? [{ x: medCar.pos.x, z: medCar.pos.z, k: 'med' }] : []),
    ...life.folk.filter((f) => f.o.gear && !f.gone && !f.down).map((f) => ({
      x: f.g.position.x,
      z: f.g.position.z,
      k: 'cop',
    })),
    ...[...net.others.values()].map((o) => ({ x: o.x, z: o.z, k: 'mate', name: o.name })),
  ].filter((b) => law.stars || b.k === 'mate' || b.k === 'med' || Math.hypot(b.x - p.x, b.z - p.z) < 60);
weaponPickup({ life, autos, hands, law, p, time: () => t });
let warK = '';
const warHud = () => {
  const n = law.stars, k = [n, Math.ceil(health / 2), hands.mode > 6, law.hot].join();
  if (k === warK) return;
  warK = k;
  document.documentElement.classList.toggle('hunt', n > 0 && boss.on);
  war.classList.toggle('on', n > 0 || health < 100 || hands.mode > 6);
  warS.innerHTML = `<b>${'★'.repeat(n)}</b>${'★'.repeat(5 - n)}`;
  warS.style.visibility = n ? '' : 'hidden';
  warS.classList.toggle('far', n > 0 && !law.hot);
  warB.firstElementChild.style.width = Math.max(0, health) + '%';
  warB.classList.toggle('low', health < 35);
};
hands.link(boom, loose, guns);
// картинка вещи для карманов: снимаем саму модель
const { snap } = makeSnap({ R, scene });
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
  api: {
    snap,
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
            'Я всё участковому расскажу!',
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
autos.api.hurt = (o, d) => boom.hurt(o, d);
placeInteractions({
  bins,
  propInfo,
  M,
  G,
  world,
  pack,
  loose,
  autos,
  blackCar,
  life,
  hands,
  yard,
  talk,
  audio,
  p,
  say,
});
const controls = {
  get fallen() {
    return flop > 0;
  },
  get locked() {
    return locked;
  },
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
  get wantTurn() {
    return display.wantTurn;
  },
  set wantTurn(v) {
    display.wantTurn = v;
  },
  get yaw() {
    return yaw;
  },
  set yaw(v) {
    yaw = v;
  },
};
const { editor, menu, jobs, wheel, boss, hub, legend, roll, lookCfg, giveUp, toEdit, season, setSeason } = bindSession({
  controls,
  display,
  user: { me, chars, voice },
  scene: { cam, post, mirror, autos, p },
  actions: {
    music,
    sound,
    enter,
    lock,
    freeze,
    pause,
    home,
    toFly,
    beam,
    horn,
    wide,
    swear,
    pose: (...args) => pose(...args),
    dress,
    micKeep,
    say,
  },
  systems: { net, law, life, zoo, tunes, talk, nav, pack, audio, hands },
  input: { who, keys, stick, cv, snd },
});
const visibility = makeVisibility({ scene, cam, R, forest, display });
const camera = makeCamera({ seat, cam, world, G, p, autos, life, dir, audio, editor, hands, controls, display });
const { openingEye, frameBench } = camera;
let flashK = 0, t = 0, ready = false;
function frame(dt) {
  t += dt;
  move(dt);
  const intro = showingOpening();
  if (intro) frameBench();
  const ins = !fly && life.inside(p.x, p.z, p.y), ride = life.ride;
  shops.update(fly ? { x: p.x, y: -99, z: p.z } : p);
  life.update(dt, t, playing, fly);
  law.update(dt, t);
  medics?.update(dt);
  corpses.update(dt);
  guns.update(dt, p, cam.position);
  armT -= dt;
  autos.update(dt, cam.position);
  fx.update(dt);
  loose.update(dt, p, speed, cam.position);
  boom.update(dt, cam.position, scene.fog, S.q.win ? 1 : 1.15);
  exhaust(audio);
  if (!fly && !air && !ride && speed > 0.4) {
    bob += dt * (speed > 3.6 ? 9.6 : 3.2 + speed * 1.55);
    stepAcc += speed * dt;
    const L = speed > 3.6 ? 1.25 : 0.78;
    if (stepAcc > L) {
      stepAcc = 0;
      audio.step(speed > 3.6, ins || G.roadAt(p.x, p.z) > 0.6);
    }
  }
  net.update(dt, t, cam.position, dir);
  if (life.seat && life.ride) {
    life.follow();
    eyeY = p.y;
  }
  eyeY = air ? p.y : eyeY + (p.y - eyeY) * Math.min(1, dt * 14);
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
  const tp = third || flop > 0;
  if ((hpT -= dt) <= 0 && health < 100) health = Math.min(100, health + dt * 11);
  warHud();
  nav.guide(t, p, !!life.ride?.car);
  nav.radar(t, p, yaw, speed, { n: law.stars });
  city.update(p, cam.position, scene.fog.density);
  signs.update(cam.position);
  roll(t);
  tunes.update(
    t,
    audio.on && !!audio.tap.c && document.visibilityState === 'visible',
    law.stars > 0 && law.hot,
    !!ride?.car && !third,
  );
  ({ face, shake, handsAt } = camera.update({
    dt,
    t,
    tp,
    ins,
    ride,
    face,
    vel,
    speed,
    air,
    flop,
    fallV,
    low,
    eyeY,
    bob,
    dip,
    hero,
    startShow,
    intro,
    q,
    shake,
  }));
  hands.update(dt, t, handsAt, !third);
  pack.update(dt, S.q.win > 0);
  visibility();
  if (grassOn()) lawn(cam.position, t);
  updateWeather({ t, dt, ins, audio, pixels: TH() * display.ratio });
  talk.update(dt, p, life.sitters, !editor.on);
  yard.update(t, p, cam.position, talk, audio);
  loaded();
  crew.update(dt, t);
  zoo.update(dt, t);
  spook(woods, dt, t);
  traffic.update(dt, t);
  birds.update(dt, t, p);
  audio.update(cam.position, dir, ins, birds.takeoff, engine(ride));
  audio.duck(net.talking > 0.15 ? 1 : 0);
  for (const b of beacons) b(t);
  [uazCar, medCar].forEach((o, i) => audio.siren(o.beam === 2 && !o.wreck, o.pos, t, i));
  flashK *= Math.exp(-dt * 6);
  expose({ dt, t, ins, dread: woods.dread, flashK, closeUp: talk.on || editor.on || intro, display });
  relief.e0 = relief.at(p.x, p.z);
  autos.draw(cam, R.shadowMap.needsUpdate);
  R.setRenderTarget(rt);
  R.render(scene, cam);
  R.setRenderTarget(null);
  R.render(pScene, pCam);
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
await uploadTextures({ R, scene, cam, p });
await warm(90, 98);
frame(0.016);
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
$('go').textContent = touch ? 'нажми, чтобы войти' : 'кликни, чтобы войти';
startLoop({ controls, editor, frame, display, say, R, rt, scene, cam, pScene, pCam });
window.district = {
  streets,
  signs,
  corpses,
  hub,
  wheel,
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
  editor,
  chars,
  toEdit,
  audio,
  lower,
  get tier() {
    return display.tier;
  },
  loose,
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
  state: () => ({ x: p.x, y: p.y, z: p.z, yaw, pitch, third, fly, speed, pr: display.ratio, fps: display.fps }),
};
