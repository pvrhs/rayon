// Игра целиком: собирает мир, людей и меню, потом крутит главный цикл (frame и loop в конце файла).
import { $, boot, breath, touch, weak } from './core/boot.js';
import * as THREE from 'three';
import { PEOPLE } from './characters/residents.js';
import { makePerson } from './characters/figure.js';
import { S, SEASONS } from './core/seasons.js';
import { EXTRA, NET, PLAYER } from './core/config.js';
import { box, clamp, rng } from './core/utils.js';
import { buildGround } from './world/ground.js';
import { makeHero } from './characters/hero.js';
import { makePack } from './gameplay/inventory.js';
import { makeEditor } from './ui/character-editor.js';
import { lateChars, loadChars, saveChars } from './online/character-storage.js';
import { cleanName } from './characters/appearance.js';
import { makeNet } from './online/net.js';
import { makeLoose } from './gameplay/loose-objects.js';
import { makeBoom } from './gameplay/explosions.js';
import { makeTraffic } from './vehicles/traffic.js';
import { buildMarket } from './world/market.js';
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
import { crows, steam, weather } from './world/sky.js';
import { makeAudio } from './audio/sound.js';
import { makeTunes } from './audio/music.js';
import { makeJobs } from './gameplay/quests.js';
import { makeHub, makeWheel, page } from './ui/pause-menu.js';
import { cfg, loadCfg, makeMenu } from './ui/settings.js';
import { makeBoss } from './online/admin.js';
import { makeSkate, SPOT } from './vehicles/skateboard.js';
import { setStyle, TOON } from './render/comic-style.js';
import { inside } from './world/collision.js';
import { buildSteps, loadRelief, relief, rigid } from './world/terrain.js';
import { buildHouses } from './world/build-houses.js';
import { placeCars } from './world/place-cars.js';
import { plantTrees } from './world/plant-trees.js';
import { placeSmall } from './world/place-small.js';
import { buildHotel } from './world/hotel.js';
import { findShortcuts } from './world/shortcuts.js';
import { buildStreetSigns, nameStreets } from './world/streets.js';
import { makeFilm } from './render/film.js';
import { makeScene } from './render/scene.js';
import { makeSnap } from './ui/item-snapshots.js';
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
const D = globalThis.DISTRICT || await (await fetch('./data/district.json')).json();
D.relief ||= await (await fetch('./data/relief.json')).json();
D.city ||= await (await fetch('./data/city.json')).json();
await new Promise((r) => setTimeout(r, 30));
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
const air0 = weather(scene), birds = crows(scene, spots, G.height);
let hero = makeHero(T, me.look);
scene.add(rigid(hero.obj));
await breath(60);
const audio = makeAudio(carP), tunes = makeTunes(() => audio.tap);
try {
  tunes.on = localStorage.getItem('rayon.music') !== '0';
} catch { /* хранилища нет */ }
let life = null;

// отражения двора в чёрной машине: один раз
const mirror = () => {
  if (weak) return;
  const rt = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true }),
    cc = new THREE.CubeCamera(0.3, 260, rt);
  cc.position.set(carP.x, carP.y + 1.0, carP.z);
  autos.show(false);
  hero.obj.visible = false;
  scene.add(cc);
  const e1 = relief.e0;
  relief.e0 = relief.at(carP.x, carP.z);
  cc.update(R, scene);
  relief.e0 = e1;
  const e = new THREE.PMREMGenerator(R).fromCubemap(rt.texture).texture;
  scene.remove(cc);
  rt.dispose();
  autos.env = e;
  autos.show(true);
  hero.obj.visible = true;
};
// шейдеры собираем в фоне, все разом, и показываем проценты: по одному браузер собирает их вдвое дольше и кажется, что игра зависла
const tryReady = (q) => {
  try {
    return q.isReady();
  } catch {
    return true;
  }
};
const warm = async (a, b) => {
  if (touch) return;
  const t0 = performance.now(), q0 = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
  let done = false;
  R.setRenderTarget(q0);
  R.compileAsync(scene, cam).catch(() => {}).then(() => {
    done = true;
  });
  R.setRenderTarget(null);
  const L = R.info.programs || [], n = L.length || 1;
  while (!done && performance.now() - t0 < 60000) {
    await breath(a + Math.round(((b - a) * L.filter(tryReady).length) / n));
    await new Promise((q) => setTimeout(q, 40));
  }
  q0.dispose();
};
await warm(60, 69);
mirror();
await breath(70);
const lods = [];
let lodN = 0; // объявлены заранее: настройки теней трогают их ещё до первого кадра
let shake = 0;
Object.assign(autos.api, {
  mine: () => (life?.ride?.car && !life.seat ? life.ride : null),
  sound: (k, at, v) => audio.hit(k, at, v),
  shake: (k) => {
    shake = Math.max(shake, k);
  },
  shadows: () => {
    for (const o of lods) {
      o.visible = o.userData.lod[0] === 0 && (S.leaf.value > 0 ? !o.userData.bare : !o.userData.leaf);
    }
    lodN = 1;
    R.shadowMap.needsUpdate = true;
  },
});
R.shadowMap.autoUpdate = false;
R.shadowMap.needsUpdate = true;

const { pCam, pScene, post, rt } = makeFilm({ cam, touch });
// «само»: слабый комп или телефон получает картинку мельче, потом даль ближе и без травы. Запоминаем до следующего раза. Своё качество никто не трогает
loadCfg(touch);
const TK = touch ? 'rayon.tier' : 'rayon.tier2',
  PR = touch ? [1, 0.85, 0.7, 0.5] : [1.5, 1.2, 1, 0.85],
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
let pr = cap();
const lower = () => {
    if (tier > 2) return false;
    tier++;
    keepT();
    if (cfg.auto) {
      pr = Math.min(pr, cap());
      size();
    }
    return true;
  },
  grassOn = () => (cfg.auto ? tier < 3 : !!cfg.grass);
// тормоза прошли: возвращаем качество, но не больше трёх раз за заход, чтобы не скакало
let easy = 0, ups = 0;
const raise = () => {
  if (ups > 2) return;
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
};
function size() {
  const w = TW(), h = TH();
  if (!w || !h) return;
  R.setPixelRatio(touch || (cfg.auto && tier > 1) ? pr : Math.max(pr, Math.min(devicePixelRatio, cfg.auto ? 1.5 : 2)));
  R.setSize(w, h, false);
  rt.setSize(Math.round(w * pr), Math.round(h * pr));
  post.uniforms.uP.value.set(1 / rt.width, 1 / rt.height);
  post.uniforms.uR.value.set(w * Math.min(devicePixelRatio, 1.5), h * Math.min(devicePixelRatio, 1.5));
  cam.aspect = w / h;
  cam.updateProjectionMatrix();
}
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
};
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
$('tip').textContent = touch ? 'кнопки и графика в настройках' : 'Esc меню, Z все кнопки';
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
const enter = () => {
  if (!ready) return;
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
let locked = false, drag = false, wheelT = 0;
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
cv.addEventListener('mousedown', (e) => {
  if (playing) {
    if (locked && !fly && e.button === 0) hands.use();
    if (e.button === 2) hands.aimOn(true);
    drag = true;
    if (!locked) lock();
  }
});
addEventListener('wheel', (e) => {
  if (!playing || fly || hub.on || Math.abs(e.deltaY) < 4 || performance.now() - wheelT < 180) return;
  wheelT = performance.now();
  if (wheel.on) {
    wheel.turn(e.deltaY > 0 ? 1 : -1);
    return;
  }
  hands.next(e.deltaY > 0 ? 1 : -1);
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
  if (!playing || hub.on || !(locked || drag)) return;
  if (Math.abs(e.movementX) > 400) return;
  const sn = 0.0021 * (cfg.sens / 100) * (1 - hands.zoom * 0.45);
  yaw -= e.movementX * sn;
  pitch = clamp(pitch - e.movementY * sn * (cfg.invY ? -1 : 1), -1.45, 1.45);
});
addEventListener('keydown', (e) => {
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
  if (!e.repeat) {
    const dg = /^(?:Digit|Numpad)(\d)$/.exec(e.code);
    if (dg && talk.on) talk.choose(+dg[1] - 1);
    else if (dg && !life.locked) hands.slot(+dg[1] - 1);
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
    if (e.code === 'KeyL') beam();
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
      if (!fly && !life.locked && !life.load) wheel.open();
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
    if ((e.code === 'KeyT' || e.code === 'KeyN') && voice) micKeep();
    if (e.code === 'KeyV') {
      third = !third;
      say(third ? 'от третьего лица' : 'от первого лица');
    }
    if (e.code === 'Space' && !fly) wantJump = true;
    if (e.code === 'KeyY') toFly();
    if (e.code === 'KeyQ' && !fly) hands.next();
    if (e.code === 'KeyR') hands.reload();
    if (e.code === 'KeyX' && !fly) hands.spit();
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
  if (e.code === 'Tab') wheel.close();
  if (e.code === 'KeyZ') legend(false);
});
addEventListener('blur', () => {
  keys.clear();
  if (!boot.on) wheel.close(false);
});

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
// легенда кнопок: Tab показать, Tab убрать
const legendEl = $('legend'), legend = (v = !legendEl.classList.contains('on')) => legendEl.classList.toggle('on', v);
{
  const o = document.createElement('div');
  o.className = 'on';
  legendEl.append(o, document.querySelector('#start dl:not(.t)').cloneNode(true));
}
// кто сейчас на сервере: видно, пока держишь Tab, на телефоне по нажатию на «онлайн»
let rollT = 0;
const roll = (now, box = legendEl.firstChild, live = legendEl.classList.contains('on')) => {
  if (!live || now - rollT < 0.4 && now >= rollT) return;
  rollT = now;
  const L = [...net.others.values()].sort((a, b) =>
      Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z)
    ),
    row = (a, b, c) => {
      const o = document.createElement('p'), i = document.createElement('b'), j = document.createElement('span');
      i.textContent = a;
      j.textContent = b;
      if (c) o.className = 'loud';
      o.append(i, j);
      return o;
    },
    h = document.createElement('h3');
  h.textContent = 'на сервере: ' + (L.length + 1);
  box.replaceChildren(
    h,
    row(me.name || 'без имени', 'ты'),
    ...L.map((o) => {
      const d = Math.hypot(o.x - p.x, o.z - p.z);
      return row(
        o.name || 'без имени',
        d > 950 ? (d / 1000).toFixed(1).replace('.', ',') + ' км' : Math.round(d) + ' м',
        o.loud > 0.05,
      );
    }),
  );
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
const routes = [
  ...walks.filter((w) => w.p.length > 6).map((w) => w.p),
  ...D.roads.filter((q) => q.k === 'footway' && q.p.every((v) => Math.hypot(...v) < 175)).map((q) => q.p),
];
const seat =
  benches.filter((b) => !b.blue).map((b) => ({ ...b, d: Math.hypot(b.x - mainAt.o.x, b.z - mainAt.o.z) })).sort((
    a,
    b,
  ) => a.d - b.d)[0];
// кто стоит и болтает: у подъезда и у магазина, лицом друг к другу
// кто где стоит: гопники на кортах, нарики за гаражами, алкаши у магазина, садик на площадке
const market = buildMarket(scene, world, G, touch);
const WALK = touch
    ? [0, 29, 2, 22, 9, 31, 10, 45, 39, 40]
    : [0, 29, 2, 9, 22, 10, 8, 31, 11, 32, 12, 30, 13, 23, 45, 48, 38, 39, 40, 41, 42, 43, 44],
  KIDS = (touch ? [34, 35] : [34, 35, 36, 37]).map((k) => ({ x: 49, z: -36, r: 5, k }));
{ // школьники во дворе ближайшей школы
  const mid = (b) => [0, 1].map((i) => b.p.reduce((a, q) => a + q[i], 0) / b.p.length);
  const school = city.B.filter((b) => b.st === 2 && b.lv > 2).map(mid)
    .sort((a, b) => Math.hypot(...a) - Math.hypot(...b))[0];
  if (school) {
    const spot = { x: school[0], y: 0, z: school[1] + 30 };
    world.resolve(spot, 2);
    for (const k of touch ? [46, 47] : [45, 46, 47, 48, 49, 50]) KIDS.push({ x: spot.x, z: spot.z, r: 9, k });
  }
}
const crewAt = (L) => {
  const put = (x, z, k, to, pose) => {
    const q = { x, y: G.height(x, z), z };
    world.resolve(q, 0.5);
    L.push({ x: q.x, z: q.z, a: Math.atan2(to[0] - q.x, to[1] - q.z), k, pose });
  };
  const q = shops.portals[0], trio = [[6, -62], [7.5, -60.6], [5.6, -59.9]], C = [6.4, -60.8];
  trio.slice(0, touch ? 2 : 3).forEach(([x, z], i) => put(x, z, 26 + i, C, 'squat'));
  put(24, -88, 24, [25, -87]);
  if (!touch) put(25.4, -87, 25, [24, -88]);
  if (q) {
    const c = Math.cos(q.yaw), n = Math.sin(q.yaw), X = q.a[0] - c * 4, Z = q.a[2] + n * 4;
    put(X, Z, touch ? 23 : 5 + 17, [X + 1, Z]);
    if (!touch) L.at(-1).k = 23;
  }
  put(45.5, -32, 33, [49, -36]);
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
  market.spots.slice(0, touch ? 2 : 5).forEach((q, i) => {
    L.push({ x: q.x, z: q.z, a: q.a, k: [1, 5, 8, 7, 2][i], talk: 1 });
  });
  for (const [i, k] of [[0, 5], [1, 9], [4, 7], [7, 3], [9, 1], [12, 7], [13, 8]]) {
    const c = shops.clerks[i];
    if (c) L.push({ shop: c.shop, x: c.x, y: c.y, z: c.z, a: c.a, k: k === 9 ? 10 : k, talk: 1 });
  }
  crewAt(L);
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
    // ещё наряд у магазина и ОМОН, который появляется по розыску
    const s = shops.portals[0];
    if (s && !touch) {
      const c = Math.cos(s.yaw), n = Math.sin(s.yaw);
      for (const [e, k] of [[-3.4, 14], [-4.6, 15]]) {
        const q1 = { x: s.a[0] + c * e, y: 0, z: s.a[2] - n * e };
        world.resolve(q1, 0.45);
        L.push({ x: q1.x, z: q1.z, a: s.yaw + (k === 14 ? 0.5 : -0.4), k, talk: 1 });
      }
    }
    for (let i = 0; i < (touch ? 3 : 6); i++) L.push({ x: A.x, z: A.z, a: 0, k: 18 + (i % 2) });
    for (const k of [20, 21]) L.push({ x: A.x, z: A.z, a: 0, k });
  }
  return L;
};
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
{ // людей лепим по одному, чтобы проценты шли, а не висели
  const who = [
    ...new Set([...WALK, ...KIDS.map((q) => q.k), 1, 5, ...standAt().filter((q) => q.y || q.k > 4).map((q) => q.k)]),
  ];
  let i = 0;
  for (const k of who) {
    if (!PEOPLE[k].look) {
      makePerson(PEOPLE[k], { light: S.k === 'summer' && !PEOPLE[k].own, sit: k === 1 || k === 5, lite: touch });
    }
    await breath(80 + Math.round(((touch ? 18 : 9) * ++i) / who.length), 50);
  }
}
life = makeLife({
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
    ? [[-0.45, 1], [0.42, 5]].map(([k, q]) => ({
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
const GLOOM = new THREE.Color('#18211f'), gloomed = new THREE.Color();
let lastDread = 0;
function spook(dt, t) {
  woods.update(dt, t);
  const k = woods.dread;
  if (!k && !lastDread) return;
  lastDread = k;
  gloomed.set(S.q.fog).lerp(GLOOM, k * 0.86);
  scene.fog.color.copy(gloomed);
  scene.fog.density = S.q.dens * (touch ? 0.9 : 0.74) * (1 + 2.6 * k);
  sky.uniforms.uF.value.copy(gloomed);
  sky.uniforms.uTop.value.set(S.q.top).lerp(GLOOM, k * 0.8);
  sky.uniforms.uCl.value = S.q.cloud + (1 - S.q.cloud) * k;
  sun.intensity = S.q.sunI * (1 - 0.72 * k);
  scene.environmentIntensity = S.q.env * (1 - 0.4 * k);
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
// автомат лежит в милицейском УАЗе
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
{
  const gc = {};
  for (const b of bins) {
    const c = b[3] || ['#23282a', '#26352b', '#2a2d2f'][bins.indexOf(b) % 3],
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
}
// канистра: в багажнике чёрной машины и у Audi
for (const o of autos.cars.filter((c) => c === blackCar || c.tag === 'audi')) {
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
    pr = cap();
    size();
  }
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
    const n = [
      0,
      1024,
      weak ? 1536 : touch ? 2048 : 4096,
      touch ? 4096 : Math.min(8192, R.capabilities.maxTextureSize),
    ][cfg.shadow];
    if (sun.castShadow !== !!n || (n && sun.shadow.mapSize.x !== n)) {
      sun.castShadow = !!n;
      if (n) {
        sun.shadow.mapSize.setScalar(n);
        sun.shadow.map?.dispose();
        sun.shadow.map = null;
        sun.shadow.mapPass?.dispose();
        sun.shadow.mapPass = null;
      }
      autos.api.shadows();
    }
  }
  if (k === 'cops' && !cfg.cops && boss.on) law.peace();
};
net.live = () => playing;
let setBack = false;
const order = (kind) => boss.say(S.k, kind, [p.x, p.y, p.z]);
const boss = makeBoss({
  seasons: Object.keys(SEASONS),
  changed: () => {
    document.documentElement.classList.toggle('boss', boss.on);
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
  keysHelp: () => document.querySelector(touch ? '#start dl.t' : '#start dl:not(.t)').cloneNode(true),
  style: { on: TOON, set: setStyle },
  quality: {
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
const crowdPage = page($('online')), gamePage = page($('game'));
let rollI = 0;
const hub = makeHub({
  bar: $('hub'),
  info: () => `${me.name || 'без имени'}, ${talk.bag.rub} р`,
  onClose: (back) => {
    document.activeElement?.blur?.();
    keys.clear();
    if (back && playing && !touch) {
      lock();
      setTimeout(() => {
        if (playing && !locked && !hub.on) say('кликни, чтобы смотреть мышкой');
      }, 500);
    }
  },
  tabs: {
    карта: {
      show: () => nav.show(p, yaw, { touch, turned: () => turned, car: () => !!life.ride?.car }),
      hide: () => nav.hide(),
    },
    задания: jobs,
    инвентарь: { show: () => pack.show(), hide: () => pack.hide() },
    онлайн: {
      show: () => {
        const L = crowdPage.box('кто на сервере');
        const f = () => {
          rollT = 0;
          roll(performance.now() / 1000, L, true);
        };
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
            ['вернуться к подъезду', () => {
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
const setSeason = (k) => {
  if (boss.on) boss.say(k);
  else if (boss.season && net.others.size) {
    say('погоду ставит главный');
    return;
  }
  season(k);
};
setInterval(() => {
  if (ready && boss.season && S.k !== boss.season && (boss.on || net.others.size)) season(boss.season);
}, 1000);
const giveUp = () => {
  if (!playing || !boss.on) return;
  jobs.peace();
  if (law.peace()) say('звёзды сброшены, мусора отстали');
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
scene.traverse((o) => {
  if (o.userData.lod) lods.push(o);
  if (o.isInstancedMesh && !o.userData.live && o.instanceMatrix.usage === THREE.StaticDrawUsage) {
    o.matrixAutoUpdate = false;
  }
});
const treeV = new THREE.Vector3();
if (touch) {
  touchControls({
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
  }, { $, TP, TW, beam, cv, giveUp, hands, home, hub, keys, say, size, stick, swear, toFly, turn, wheel, wide });
}

const lodUpdate = () => {
  for (const o of lods) {
    const b = o.boundingSphere, d = Math.hypot(b.center.x - cam.position.x, b.center.z - cam.position.z) - b.radius;
    const far = o.userData.lod[0];
    o.visible = (S.leaf.value > 0 ? !o.userData.bare : !o.userData.leaf) &&
      d < o.userData.lod[1] * (o.userData.lod[1] > 100 ? (cfg.auto ? LK[tier] : cfg.draw / 100) : 1) &&
      (far === 0 || d >= far);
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
function frame(dt) {
  t += dt;
  move(dt);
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
  hero.obj.visible = (!fly && tp) || startShow;
  if (fly) cam.position.copy(p);
  else if (tp) {
    if (ride) face = ride.a;
    else if (((hero.gun && hero.aim) || hero.pee) && !flop) face = yaw + Math.PI;
    else if (speed > 0.3) {
      const a = Math.atan2(vel.x, vel.z);
      let d = a - face;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      face += d * Math.min(1, dt * 10);
    }
    hero.obj.position.set(p.x, eyeY, p.z);
    hero.obj.rotation.y = face;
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
      }
      const d = hero.down;
      life.rag.step(d, dt);
      if (d.hit > 2.2 && d.t - (d.snd || -1) > 0.25) {
        d.snd = d.t;
        audio.hit('fall', p);
      }
      if (flop < 1.75 && d.up < 0) life.rag.rise(d);
      if (d.up < 0) {
        p.x = (d.p[3].x + d.p[4].x) / 2;
        p.z = (d.p[3].z + d.p[4].z) / 2;
      }
    } else if (hero.down) {
      face = hero.down.yaw;
      hero.down = null;
      for (const o of [...hero.rig.arms, ...hero.rig.el, ...hero.rig.l, ...hero.rig.kn, hero.rig.head, hero.rig.body]) {
        o.rotation.set(0, 0, 0);
      }
      hero.obj.rotation.set(0, face, 0);
      hero.obj.position.set(p.x, eyeY, p.z);
      hero.update(dt, 0, t, 0, false, null);
    }
    const want = life.locked ? 0.45 : ins ? 1.7 : ride ? (ride.car ? 6.2 : 4) : 3.1,
      off = ins ? 0.2 : ride ? 0.42 : 0.66,
      tx = p.x + Math.cos(yaw) * off,
      tz = p.z - Math.sin(yaw) * off,
      ty = eyeY + (ride?.car ? 1.45 : 1.56) - low * 0.45;
    const bx = tx - dir.x * want,
      bz = tz - dir.z * want,
      k = world.ray(p.x, p.z, bx, bz, p.y + 1),
      dd = want * Math.max(0.16, k * 0.9);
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
  autos.inside(ride?.car && !third && !fly ? ride : null);
  handsAt = playing && !fly && !ride && !flop && !life.locked;
  if (shake > 0.01) {
    const k = shake * 0.07;
    cam.position.x += Math.sin(t * 91) * k;
    cam.position.y += Math.sin(t * 77) * k;
    cam.position.z += Math.sin(t * 83) * k;
    shake *= Math.exp(-dt * 7);
  }
  cam.lookAt(tmp.copy(cam.position).add(dir));
  const fov = PLAYER.fov + (ride?.car ? Math.min(12, speed * 0.5) : speed > 3.6 && !third ? 4 : 0) -
    hands.zoom * (hands.mode === 8 ? 26 : 18);
  if (!editor.on && Math.abs(cam.fov - fov) > 0.05) {
    cam.fov += (fov - cam.fov) * Math.min(1, dt * 6);
    cam.updateProjectionMatrix();
  }
  hero.rig.head.visible = !(ride && !tp && !fly && playing);
  cam.updateMatrixWorld();
  hands.update(dt, t, handsAt, !third);
  pack.update(dt, S.q.win > 0);
  if (lodN++ % 8 === 0) lodUpdate();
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
  if (grassOn()) lawn(cam.position, t);
  air0.tick(t, dt, ins);
  audio.rain(air0.wet);
  air0.o.visible = !ins;
  air0.u.uT.value = t;
  air0.u.uPx.value = TH() * pr * 0.8;
  sky.uniforms.uT.value = t;
  for (const s of steams) s.uniforms.uT.value = t;
  talk.update(dt, p, life.sitters);
  yard.update(t, p, cam.position, talk, audio);
  loaded();
  crew.update(dt, t);
  zoo.update(dt, t);
  spook(dt, t);
  traffic.update(dt, t);
  birds.update(dt, t, p);
  audio.update(cam.position, dir, ins, birds.takeoff, engine(ride));
  audio.duck(net.talking > 0.15 ? 1 : 0);
  for (const b of beacons) b(t);
  [uazCar, medCar].forEach((o, i) => audio.siren(o.beam === 2 && !o.wreck, o.pos, t, i));
  flashK *= Math.exp(-dt * 6);
  const e = post.uniforms.uE;
  e.value +=
    (S.q.exposure * (ins ? (S.q.win ? 1.55 : 1.4) : 1) * (1 - 0.42 * woods.dread) - e.value) * Math.min(1, dt * 1.6) +
    flashK * dt * 14;
  post.uniforms.uT.value = Math.floor(t * 24) / 24;
  if (TOON) {
    const k = Math.tan((cam.fov * Math.PI) / 360);
    post.uniforms.uTn.value.set(k * cam.aspect, k);
  }
  relief.e0 = relief.at(p.x, p.z);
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
let errN = 0;
function loop(ms) {
  requestAnimationFrame(loop);
  if (!playing && !touch && !editor.on && ms - last < 45) return; // на стартовом экране и в паузе хватает 20 кадров: вкладка в фоне не должна греть компьютер
  const raw = (ms - last) / 1000;
  last = ms;
  try {
    frame(clamp(raw, 0.001, 0.05));
  } catch (e) {
    if (errN++ < 5) console.error(e);
    R.setRenderTarget(rt);
    R.render(scene, cam);
    R.setRenderTarget(null);
    R.render(pScene, pCam);
  } // одна ошибка не должна останавливать картинку
  if (playing && document.visibilityState === 'visible' && raw < 1.5) {
    slow += (raw - slow) * Math.min(0.5, raw * 1.8);
    heavy += raw;
    frames++;
    if (heavy > 3.5 && frames > 8) {
      if (cfg.fps) $('fps').textContent = `${Math.round(1 / slow)} FPS, ${rt.width}×${rt.height}`;
      if (!cfg.auto) {
        heavy = frames = 0;
        return;
      }
      const low0 = touch ? 0.8 : 0.95;
      if (slow > 0.036) {
        lower();
        lawn.show(grassOn());
      } else if (slow > 0.02 && pr > low0) {
        pr = Math.max(low0, pr - 0.15);
        size();
      }
      easy = slow < 0.0175 ? easy + heavy : 0;
      if (easy > 14) {
        easy = 0;
        raise();
      }
      heavy = 0;
      frames = 0;
    }
  }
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
  for (const o of C) o.visible = false;
  for (let i = 0; i < C.length; i += N) {
    const B = C.slice(i, i + N);
    for (const o of B) o.visible = true;
    R.shadowMap.needsUpdate = true;
    R.setRenderTarget(rt);
    R.render(scene, cam);
    R.setRenderTarget(null);
    for (const o of B) o.visible = false;
    await breath(99, 80);
  }
  for (const o of C) o.visible = true;
  R.shadowMap.needsUpdate = true;
}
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
requestAnimationFrame(loop);
// видеокарта отвалилась (на телефонах от нехватки памяти): не висим, а перезагружаемся полегче
cv.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  lower();
  say('видеокарта не тянет, перезагружаю полегче');
  let n = 0;
  try {
    n = +(sessionStorage.getItem('rayon.lost') || 0);
    sessionStorage.setItem('rayon.lost', n + 1);
  } catch { /* хранилища нет */ }
  if (n < 3) setTimeout(() => location.reload(), 1600);
});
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
    return tier;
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
  state: () => ({ x: p.x, y: p.y, z: p.z, yaw, pitch, third, fly, speed, pr, fps: 1 / slow }),
};
