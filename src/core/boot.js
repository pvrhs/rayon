// Загрузка: какое у человека устройство, проценты на экране и что делать, если игра упала на старте.
import { Q } from './quality.js';
import { PLACE, PLACES, TOWN } from '../world/area.js';
import * as old from './polyfill.js'; // чего не хватает старым браузерам

// страница ждёт этой отметки: если её нет, браузер не понял сам язык игры, и об этом надо сказать (см. src/index.html)
globalThis.RAYON_UP = 1;

export const $ = (id) => document.getElementById(id);
export const touch = Q.touch;
if (touch) document.body.classList.add('touch');
// слабое устройство: картинки меньше, тени проще. Как это решается, написано в core/quality.js
export const weak = Q.weak;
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
// Пауза без задержки: setTimeout внутри setTimeout браузер придерживает на 4 мс, а пауз при сборке города десятки
const gate = new MessageChannel(), waiting = [];
gate.port1.onmessage = () => waiting.shift()();
const pause = () =>
  new Promise((done) => {
    waiting.push(done);
    gate.port2.postMessage(0);
  });
let rested = 0;
export const breath = (n, ms = 90) => {
  $('go').textContent = `${TOWN ? 'едем: ' + PLACES[PLACE].title : 'собираю двор'}: ${n}%`;
  boot.tidy?.(); // готовые картинки сразу на видеокарту, пока их холсты не накопились в памяти
  if (!touch) return document.hidden ? null : pause();
  // только что уступали, работы с тех пор почти не было: ждать кадр ещё раз незачем
  const worked = performance.now() - rested;
  if (worked < 20) return null;
  // Оставляем браузеру время убрать временные холсты и отдать данные GPU.
  // На быстром устройстве продолжаем с кадром, в фоновой вкладке сработает таймер.
  return new Promise((done) => {
    const end = () => {
      rested = performance.now();
      done();
    };
    const id = setTimeout(end, ms);
    const next = () => {
      clearTimeout(id);
      end();
    };
    // слабому телефону после тяжёлого куска даём целый свободный кадр. После лёгкого хватает того, что кадр
    // с новой цифрой нарисован: продолжаем сразу за ним, а не ждём следующего
    requestAnimationFrame(weak ? () => (worked > 300 ? requestAnimationFrame(next) : setTimeout(next, 0)) : next);
  });
};
