import * as THREE from 'three';
import { box, merge, rod } from '../core/utils.js';
import { S } from '../core/seasons.js';
import { later, together } from '../core/bits.js';
import { remote } from '../core/remote.js';
import { need } from '../render/paging.js';
import { Q } from '../core/quality.js';
import { makeHero, warmHero } from '../characters/hero.js';
import { makePerson, personSteps } from '../characters/figure.js';
import { backpack } from '../characters/backpack.js';

// персонаж со своим набором вещей в роли прохожего
function dressed(look) {
  const h = makeHero(null, look), { rig } = h;
  return { g: h.obj, l: rig.l, arms: rig.arms, kn: rig.kn, el: rig.el, head: rig.head, body: rig.body, hold3: h.hold3 };
}

// where(f): где человек окажется в начале игры, [x, z]
export async function prepareWardrobe(all, lite, progress, cam, where) {
  // одежда по сезону: летом легко, в остальное время тепло; второй набор шьётся, когда понадобится
  const things = {
      phone: () => merge([box(0.012, 0.13, 0.066, 0, 0, 0, '#0d0e10')]),
      smoke: () =>
        merge([rod([0, 0, 0], [0, 0, 0.055], 0.0036, '#e8e4da'), rod([0, 0, 0.055], [0, 0, 0.066], 0.0038, '#d8571c')]),
    },
    thingM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 });
  const summer = (f) => f.o.always ? f.o.always === 'light' : (S.k === 'summer' || !!f.stand?.y) && !f.o.own;
  const suit = (f, prepare = false, ready = null) => {
    if (f.o.look && !f.ready) {
      f.gone = true; // оденем позже, по одному, чтобы вход не тормозил
      return;
    }
    if (f.gone && !prepare) return;
    const light = summer(f), key = light ? 'light' : 'warm';
    let q = f.suits[key];
    if (!q) {
      q = f.suits[key] = ready ?? (f.o.look ? dressed(f.o.look) : makePerson(f.o, { light, sit: f.sit, lite }));
      if (f.o.pack) q.body?.add(backpack(f.o.pack, !!f.o.safe));
      if (things[f.job]) {
        const m = new THREE.Mesh(things[f.job](), thingM);
        m.position.set(0, -0.345, 0.04);
        q.el[0].add(m);
      }
    }
    // У падающего человека физика держит ссылки на текущие кости до конца подъёма.
    // Запасной костюм не должен попасть и в копию тела.
    if (q.g.parent !== f.g) q.g.visible = false;
    f.pendingSuit = !!f.down && q.g.parent !== f.g;
    if (f.gone || f.pendingSuit || q.g.parent === f.g) return;
    // Одежда другого сезона остаётся в запасе, но её скелет не обходим каждый кадр.
    for (const k in f.suits) {
      const g = f.suits[k].g;
      g.visible = g === q.g;
      if (!g.visible) g.removeFromParent();
    }
    f.g.add(q.g);
    f.l = q.l;
    f.arms = q.arms;
    f.kn = q.kn;
    f.ft = q.ft;
    f.el = q.el;
    f.head = q.head;
    f.body = q.body;
    f.grip = q.grip;
    f.hold3 = q.hold3;
  };
  // К входу лепим только тех, кого видно с порога: лепка людей была самой долгой частью загрузки.
  // Остальные появляются уже в игре, ближние раньше. Кого игра вводит сама (милиция, скорая), тех готовим сразу.
  const NEAR = Q.by(60, 50, 40, 32) ** 2, wait = [];
  // человек готов (или понадобился раньше очереди): ставим на место и одеваем
  const arrive = (f, ready = null) => {
    if (!f.late) return;
    f.late = false;
    Object.defineProperty(f, 'gone', { value: false, writable: true, enumerable: true, configurable: true });
    f.g.position.y = f.y0;
    if (f.c && f.stand) [f.c[0], f.c[1]] = [f.stand.x, f.stand.z];
    suit(f, true, ready);
  };
  for (const f of all) {
    // сидящих на лавках не откладываем: остальной код считает, что они есть всегда
    if (f.gone || f.o.look || f.sit) continue;
    const [x, z] = where(f);
    f.far0 = (x - cam.x) ** 2 + (z - cam.z) ** 2;
    if (f.far0 <= NEAR) continue;
    f.late = true;
    // пока человека нет, его нет нигде: ни под ногами (круг столкновений), ни среди «ближайших прохожих»
    f.y0 = f.g.position.y;
    f.g.position.y = -500;
    if (f.c) f.c[0] = 1e6;
    // Для остальной игры он «ушёл». Постовых милиция возвращает сама: тогда лепим сразу, не дожидаясь очереди.
    let gone = true;
    Object.defineProperty(f, 'gone', {
      enumerable: true,
      configurable: true,
      get: () => gone,
      set(v) {
        gone = v;
        if (!v) arrive(f);
      },
    });
    wait.push(f);
  }
  const first = all.filter((f) => !f.late);
  // Готовим сразу настоящие фигуры, всех разом: сетки и листы ткани считают фоновые потоки (core/remote.js),
  // каждый своего человека, а страница только собирает готовое. Без потоков то же самое идёт по очереди на месте.
  for (const f of first) if (f.o.look) suit(f, true);
  const mine = first.filter((f) => !f.o.look),
    made = await together(mine.map((f) => personSteps(f.o, { light: summer(f), sit: f.sit, lite })), progress);
  // кто стоит у самого входа, тому сразу полные листы ткани и лица (render/paging.js): в первом кадре он уже резкий
  const CLOSE = 26 ** 2;
  mine.forEach((f, i) => {
    suit(f, true, made[i]);
    if (f.far0 <= CLOSE) {
      made[i].g.traverse((o) => {
        if (o.material?.map?.page) need(o.material.map);
      });
    }
  });
  // Старый костюм остаётся в кадре до готовности нового. При быстром
  // переключении сезона отменяем ещё не завершённые задачи.
  let cancel = [];
  S.on(() => {
    for (const stop of cancel) stop();
    cancel = [];
    const queue = [];
    for (const f of all) {
      if (f.gone) continue;
      const light = summer(f);
      if (f.o.look || f.suits[light ? 'light' : 'warm']) suit(f);
      else queue.push(f);
    }
    const distance = (f) => f.g.position.distanceToSquared(cam);
    queue.sort((a, b) => distance(b) - distance(a));
    // потоков несколько: столько же людей переодеваем одновременно; i: номер такой цепочки
    const next = (i) => {
      const f = queue.pop();
      if (!f) {
        cancel[i] = () => {};
        return;
      }
      const it = personSteps(f.o, { light: summer(f), sit: f.sit, lite });
      cancel[i] = later(it, (ready) => {
        if (ready && !f.gone) suit(f, false, ready);
        next(i);
      });
    };
    for (let i = Math.max(1, remote.size); i--;) next(i);
  });
  // дальние: по одному, в свободное от кадра время (core/bits.js)
  // первым тот, кто ближе к игроку сейчас, а не к месту входа; компанию у магазина ждут, её считаем вдвое ближе
  const nearest = () => {
    let b = -1, m = Infinity;
    for (let i = wait.length; i--;) {
      const f = wait[i];
      if (!f.late) { // уже слепили по требованию
        wait.splice(i, 1);
        if (b > i) b--;
        continue;
      }
      const [x, z] = where(f), d = ((x - cam.x) ** 2 + (z - cam.z) ** 2) * (f.o.party ? 0.25 : 1);
      if (d < m) [m, b] = [d, i];
    }
    return b < 0 ? null : wait.splice(b, 1)[0];
  };
  const more = () => {
    const f = nearest();
    if (!f) return;
    const light = summer(f);
    later(personSteps(f.o, { light, sit: f.sit, lite }), (ready) => {
      if (ready && f.late && summer(f) !== light) wait.push(f); // пока шили, сменили время года
      else if (ready) arrive(f, ready);
      more();
    });
  };
  // потоков несколько: столько же людей шьём одновременно
  for (let i = Math.max(1, remote.size); i--;) more();
  const late = all.filter((f) => f.o.look);
  const dress = setInterval(() => {
    const f = late.shift();
    if (!f) return clearInterval(dress);
    later(warmHero(f.o.look), () => {
      f.ready = true;
      f.gone = false;
      suit(f);
    });
  }, 1700);
  // Кого игра выводит по ходу дела (футболисты, скейтеры, пассажиры), того сначала спрашиваем: готов ли костюм. Нет:
  // заказываем и выводим, когда сошьют. Одеть сразу тоже можно, но тогда кадр ждёт: четверо это 130 мс
  suit.ready = (f) => {
    const light = summer(f);
    if (f.o.look || f.suits[light ? 'light' : 'warm']) return true;
    if (f.sewing) return false;
    f.sewing = true;
    later(personSteps(f.o, { light, sit: f.sit, lite }), (ready) => {
      if (!ready) return; // не сшился: такой не выйдет
      f.sewing = false;
      if (summer(f) === light) suit(f, true, ready); // иначе сменилось время года: закажем заново
    });
    return false;
  };
  return suit;
}
