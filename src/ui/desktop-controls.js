import { $, boot } from '../core/boot.js';
import { cfg } from '../ui/settings.js';
import { clamp } from '../core/utils.js';
const T = { KeyP: 'карта', KeyM: 'инвентарь', KeyI: 'инвентарь', KeyJ: 'задания', KeyO: 'настройки' };
export function desktopControls(
  controls,
  {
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
  },
) {
  let drag = false, wheelT = 0;
  cv.addEventListener('mousedown', (e) => {
    if (controls.playing) {
      if (controls.locked && !controls.fly && e.button === 0) hands.use();
      if (e.button === 2) hands.aimOn(true);
      drag = true;
      if (!controls.locked) lock();
    }
  });
  addEventListener('wheel', (e) => {
    if (!controls.playing || controls.fly || hub.on || Math.abs(e.deltaY) < 4 || performance.now() - wheelT < 180) {
      return;
    }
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
    if (!controls.playing || hub.on || !(controls.locked || drag)) return;
    if (Math.abs(e.movementX) > 400) return;
    const sn = 0.0021 * (cfg.sens / 100) * (1 - hands.zoom * 0.45);
    controls.yaw -= e.movementX * sn;
    controls.pitch = clamp(controls.pitch - e.movementY * sn * (cfg.invY ? -1 : 1), -1.45, 1.45);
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
    if (!controls.playing) {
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
      if (e.code === 'KeyE' && !controls.fly) {
        if (life.ride?.car && !life.seat && !life.load) horn();
        else life.act();
      }
      if (e.code === 'KeyF' && !controls.fly) life.getIn();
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
        if (!controls.fly && !life.locked && !life.load) wheel.open();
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
        controls.third = !controls.third;
        say(controls.third ? 'от третьего лица' : 'от первого лица');
      }
      if (e.code === 'Space' && !controls.fly) controls.wantJump = true;
      if (e.code === 'KeyY') toFly();
      if (e.code === 'KeyQ' && !controls.fly) hands.next();
      if (e.code === 'KeyR') hands.reload();
      if (e.code === 'KeyX' && !controls.fly) hands.spit();
      if (e.code === 'KeyB' && !controls.fly) swear();
      if (e.code === 'Escape' && !controls.locked) {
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
}
