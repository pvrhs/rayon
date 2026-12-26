import { $, boot, touch, weak } from '../core/boot.js';
import { PLAYER } from '../core/config.js';
import { cfg } from '../ui/settings.js';
import { S } from '../core/seasons.js';
import { clamp } from '../core/utils.js';
import { TOON } from './comic-style.js';
export function makeDisplay({ cam, rt, post, R, lawn, sun, autos }) {
  // «само»: слабый комп или телефон получает картинку мельче, потом даль ближе и без травы. Запоминаем до следующего раза. Своё качество никто не трогает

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
    // The post pass runs at canvas resolution. Respect the same adaptive budget as the main target.
    R.setPixelRatio(touch || cfg.auto ? pr : Math.max(pr, Math.min(devicePixelRatio, 2)));
    R.setSize(w, h, false);
    rt.setSize(Math.round(w * pr), Math.round(h * pr));
    post.uniforms.uP.value.set(1 / rt.width, 1 / rt.height);
    post.uniforms.uR.value.set(R.domElement.width, R.domElement.height);
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
  }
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
  };
  let slow = .016, heavy = 0, frames = 0;
  function sample(raw) {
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

  return {
    size,
    lower,
    grassOn,
    turn,
    TW,
    TH,
    TP,
    lookCfg,
    sample,
    get fps() {
      return 1 / slow;
    },
    get tier() {
      return tier;
    },
    get ratio() {
      return pr;
    },
    get turned() {
      return turned;
    },
    get wantTurn() {
      return wantTurn;
    },
    set wantTurn(v) {
      wantTurn = v;
    },
    get distance() {
      return cfg.auto ? LK[tier] : cfg.draw / 100;
    },
  };
}
