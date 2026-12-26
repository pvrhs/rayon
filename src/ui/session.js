// Связи меню, редактора, настроек и игровых действий.
import { $, boot, touch } from '../core/boot.js';
import { PLAYER } from '../core/config.js';
import { S, SEASONS } from '../core/seasons.js';
import { lateChars, saveChars } from '../online/character-storage.js';
import { cfg, makeMenu } from './settings.js';
import { makeGameMenu } from './game-menu.js';
import { desktopControls } from './desktop-controls.js';
import { makeEditor } from './character-editor.js';
import { cleanName } from '../characters/appearance.js';
import { makeJobs } from '../gameplay/quests.js';
import { makeWheel } from './pause-menu.js';
import { makeBoss } from '../online/admin.js';
import { setStyle, TOON } from '../render/comic-style.js';
import { touchControls } from './touch-controls.js';

export function bindSession({ controls, display, user, scene, actions, systems, input }) {
  const { me, chars, voice } = user;
  const { cam, post, mirror, autos, p } = scene;
  const { music, sound, enter, lock, freeze, pause, home, toFly, beam, horn, wide, swear, pose, dress, micKeep, say } =
    actions;
  const { net, law, life, zoo, tunes, talk, nav, pack, audio, hands } = systems;
  const { who, keys, stick, cv, snd } = input;
  const { TP, TW, size, turn } = display;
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
    if (!first) S.set(k);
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
  season(S.k, true);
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
  const lookCfg = (k) => {
    display.lookCfg(k);
    net.setVox(cfg.vox / 100);
    if (k === 'cops' && !cfg.cops && boss.on) law.peace();
  };
  net.live = () => controls.playing;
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
  const { hub, legend, roll } = makeGameMenu({
    controls,
    display,
    keys,
    lock,
    freeze,
    say,
    me,
    net,
    talk,
    life,
    nav,
    p,
    jobs,
    pack,
    voice,
    micKeep,
    menu,
    boss,
    pause,
    home,
    toFly,
    toEdit: (v) => toEdit(v),
    setSeason: (k) => setSeason(k),
    giveUp: () => giveUp(),
    resetBack: () => {
      setBack = false;
    },
  });
  const toSet = (back) => {
    if (menu.on || editor.on) return;
    setBack = back;
    if (controls.playing) {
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
    if (!boot.on && boss.season && S.k !== boss.season && (boss.on || net.others.size)) season(boss.season);
  }, 1000);
  const giveUp = () => {
    if (!controls.playing || !boss.on) return;
    jobs.peace();
    if (law.peace()) say('звёзды сброшены, мусора отстали');
    else say('тебя и так никто не ищет');
  };
  const toEdit = (back) => {
    if (editor.on) return;
    if (life.ride || life.locked || controls.fallen) {
      say(life.ride ? 'сначала слезь' : 'сейчас не до шмоток');
      return;
    }
    edBack = back;
    if (controls.playing) {
      pause();
      if (document.pointerLockElement) document.exitPointerLock();
    }
    keys.clear();
    editor.open();
  };
  $('toEdit').onclick = () => toEdit(false);
  if (touch) {
    touchControls(controls, {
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
      wheel,
      wide,
    });
  }
  desktopControls(controls, {
    cv,
    hands,
    lock,
    hub,
    wheel,
    menu,
    snd,
    enter,
    talk,
    life,
    horn,
    home,
    beam,
    toEdit,
    giveUp,
    legend,
    pack,
    music,
    say,
    tunes,
    voice,
    micKeep,
    toFly,
    swear,
    keys,
  });
  return { editor, menu, jobs, wheel, boss, hub, legend, roll, lookCfg, giveUp, toEdit, season, setSeason };
}
