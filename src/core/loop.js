import { clamp } from './utils.js';
export function startLoop({ controls, editor, frame, display, say, R, rt, scene, cam, pScene, pCam }) {
  let errN = 0, last = 0;
  function loop(ms) {
    requestAnimationFrame(loop);
    if (!controls.playing && !editor.on && ms - last < 45) return; // на стартовом экране и в паузе хватает 20 кадров: вкладка в фоне не должна греть компьютер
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
    if (controls.playing && document.visibilityState === 'visible' && raw < 1.5) display.sample(raw);
  }
  // видеокарта отвалилась (на телефонах от нехватки памяти): не висим, а перезагружаемся полегче
  R.domElement.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    display.lower();
    say('видеокарта не тянет, перезагружаю полегче');
    let n = 0;
    try {
      n = +(sessionStorage.getItem('rayon.lost') || 0);
      sessionStorage.setItem('rayon.lost', n + 1);
    } catch { /* хранилища нет */ }
    if (n < 3) setTimeout(() => location.reload(), 1600);
  });
  requestAnimationFrame(loop);
}
