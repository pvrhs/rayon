// Загрузка: какое у человека устройство, проценты на экране и что делать, если игра упала на старте.
export const $ = (id) => document.getElementById(id);
export const touch = matchMedia('(pointer: coarse)').matches;
if (touch) document.body.classList.add('touch');
// слабый телефон: старая модель по экрану, мало памяти, или в прошлый раз игра не догрузилась и вкладку закрыло. Хорошим телефонам качество не режем
export const weak = touch && (() => {
  let died = 0;
  try {
    died = +(localStorage.getItem('rayon.boot') || 0);
    localStorage.setItem('rayon.boot', died + 1);
  } catch { /* хранилища нет */ }
  const a = Math.min(screen.width, screen.height),
    b = Math.max(screen.width, screen.height),
    ios = /iPhone|iPod/.test(navigator.userAgent),
    old = ios && (b < 812 || (a === 414 && b === 896) || (a === 375 && b === 812)),
    u = new URLSearchParams(location.search).get('lite');
  let set = '';
  try {
    set = localStorage.getItem('rayon.quality') || '';
  } catch { /* хранилища нет */ }
  return u === '1' || set === 'lite' ||
    (u !== '0' && set !== 'full' && (died > 0 || old || (navigator.deviceMemory || 8) <= 4));
})();
// двор собираем частями с короткими паузами: видно, сколько осталось, а телефон успевает освобождать память
export const boot = { on: true };
for (const k of ['keydown', 'mousedown', 'click', 'wheel', 'pointerdown', 'touchstart', 'touchend']) {
  addEventListener(k, (e) => {
    if (boot.on) {
      e.stopImmediatePropagation();
    }
  }, true);
}
// упали при загрузке: показываем, на чём, и один раз пробуем зайти с обычными настройками графики (персонаж и карманы остаются)
{
  const trip = (e) => {
    if (!boot.on) return;
    const w = $('go').textContent, m = String(e.reason?.message || e.message || e.reason || 'ошибка').slice(0, 140);
    console.error(e.reason || e.error || e);
    setTimeout(() => {
      if (!boot.on || $('go').textContent !== w) return;
      let once = true;
      try {
        once = !sessionStorage.getItem('rayon.heal') && !!localStorage.getItem('rayon.cfg');
        if (once) {
          sessionStorage.setItem('rayon.heal', 1);
          localStorage.removeItem('rayon.cfg');
        }
      } catch {
        once = false;
      }
      if (once) {
        $('go').textContent = 'настройки графики сбились, запускаю с обычными';
        setTimeout(() => location.reload(), 1200);
      } else $('go').textContent = 'не загрузилось: ' + m;
    }, 6000);
  };
  addEventListener('error', trip);
  addEventListener('unhandledrejection', trip);
}
export const breath = (n, ms = 90) => {
  $('go').textContent = `собираю двор: ${n}%`;
  return !touch && document.hidden ? null : new Promise((q) => setTimeout(q, weak ? ms * 2.5 : touch ? ms : 0));
};
