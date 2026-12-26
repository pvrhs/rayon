import { $, boot, touch } from '../core/boot.js';
export function bindSound({ audio, tunes, snd }) {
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
  return { music, sound };
}
export function bindMicrophone({ net, micB, voice }) {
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
  return { micAuto, micKeep };
}
