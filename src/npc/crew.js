import * as THREE from 'three';
import { box, clamp, merge, paint, rod } from '../core/utils.js';

// Народ района с характером: алкаши, нарики, гопники на кортах, мамы с колясками, дед с палкой, садик на прогулке.
// Плюс гоп-стоп: наличка с прохожих и касса магазина.
const pick = (L) => L[Math.floor(Math.random() * L.length)], V = (x, y, z) => new THREE.Vector3(x, y, z);
const M = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 }),
  GL = new THREE.MeshStandardMaterial({
    color: '#3f5a2c',
    roughness: 0.1,
    transparent: true,
    opacity: 0.85,
    envMapIntensity: 1.6,
  });
let pramG = [null, null];
// коляска: люлька с капюшоном, рама, четыре колеса, сетка снизу
const pram = (k) => (pramG[k] ||= (() => {
  const c = ['#5b2438', '#31475c'][k], d = new THREE.Color(c).multiplyScalar(0.62).getStyle(), P = [];
  const hull = (() => {
    const s = new THREE.Shape();
    s.moveTo(-0.37, 0.24);
    s.lineTo(0.37, 0.24);
    s.quadraticCurveTo(0.42, 0.06, 0.26, 0.0);
    s.lineTo(-0.26, 0.0);
    s.quadraticCurveTo(-0.42, 0.06, -0.37, 0.24);
    return new THREE.ExtrudeGeometry(s, {
      depth: 0.3,
      bevelThickness: 0.03,
      bevelSize: 0.03,
      bevelSegments: 3,
      curveSegments: 8,
    }).translate(0, 0, -0.15).rotateY(Math.PI / 2);
  })();
  P.push(paint(hull.translate(0, 0.56, 0), c));
  P.push(
    paint(
      new THREE.SphereGeometry(0.245, 20, 12, 0, 6.283, 0, 1.5).scale(0.82, 1.05, 1).rotateX(0.55).translate(
        0,
        0.8,
        0.17,
      ),
      d,
    ),
    paint(
      new THREE.SphereGeometry(0.2, 16, 8, 0, 6.283, 0, 1.3).scale(0.88, 0.42, 1.25).translate(0, 0.77, -0.12),
      '#d8cdbd',
    ),
    box(0.36, 0.03, 0.03, 0, 0.8, -0.33, d),
  );
  for (const s of [-1, 1]) {
    P.push(
      rod([s * 0.2, 0.17, 0.3], [s * 0.2, 0.58, -0.12], 0.011, '#c4c8ca'),
      rod([s * 0.2, 0.17, -0.3], [s * 0.2, 0.62, 0.14], 0.011, '#c4c8ca'),
      rod([s * 0.2, 0.6, -0.16], [s * 0.19, 0.98, -0.52], 0.011, '#c4c8ca'),
    );
    for (const z of [-0.3, 0.3]) {
      P.push(
        paint(
          new THREE.TorusGeometry(0.135, 0.02, 7, 22).rotateY(Math.PI / 2).translate(s * 0.225, 0.155, z),
          '#17181a',
        ),
        paint(
          new THREE.CylinderGeometry(0.03, 0.03, 0.035, 10).rotateZ(Math.PI / 2).translate(s * 0.225, 0.155, z),
          '#b8bcbe',
        ),
        ...[0, 1, 2].map((i) =>
          rod(
            [s * 0.225, 0.155 + Math.sin(i * 1.05) * 0.125, z + Math.cos(i * 1.05) * 0.125],
            [s * 0.225, 0.155 - Math.sin(i * 1.05) * 0.125, z - Math.cos(i * 1.05) * 0.125],
            0.004,
            '#b8bcbe',
          )
        ),
      );
    }
  }
  P.push(rod([-0.19, 0.98, -0.52], [0.19, 0.98, -0.52], 0.016, '#1c1d1f'), box(0.34, 0.1, 0.44, 0, 0.27, 0, '#26282b'));
  return merge(P);
})());
const caneG = () =>
    merge([rod([0, 0, 0], [0, -0.86, 0], 0.011, '#5a3a1f'), rod([0, 0, 0.05], [0, 0.01, -0.07], 0.013, '#3d2614')]),
  cartG = () =>
    merge([
      box(0.32, 0.5, 0.2, 0, 0.36, 0, '#4a5b3a'),
      box(0.33, 0.06, 0.21, 0, 0.62, 0, '#38462c'),
      rod([-0.13, 0.08, -0.1], [-0.11, 0.92, -0.2], 0.009, '#9aa0a2'),
      rod([0.13, 0.08, -0.1], [0.11, 0.92, -0.2], 0.009, '#9aa0a2'),
      rod([-0.11, 0.92, -0.2], [0.11, 0.92, -0.2], 0.011, '#1c1d1f'),
      ...[-1, 1].map((s) =>
        paint(new THREE.TorusGeometry(0.075, 0.017, 6, 16).rotateY(Math.PI / 2).translate(s * 0.18, 0.09, 0), '#17181a')
      ),
    ]),
  noteG = () =>
    merge(
      [0, 1, 2].map((i) =>
        paint(
          new THREE.BoxGeometry(0.13, 0.004, 0.062).rotateY(i * 0.7).translate(
            (i - 1) * 0.05,
            0.02 + i * 0.006,
            (i % 2) * 0.05,
          ),
          ['#6d8f6a', '#8c6a4e', '#5f7f94'][i],
        )
      ),
    );

export function makeCrew({ scene, world, life, talk, audio, say, rigid, api }) {
  const p = api.p,
    cash = [],
    ms = [],
    notes = noteG(),
    dist = (f) => Math.hypot(f.g.position.x - p.x, f.g.position.z - p.z);
  const gear = (f) => {
    const o = f.o,
      add = (g, m, par) => {
        const q = new THREE.Mesh(g, m);
        q.castShadow = !api.lite;
        par.add(q);
        return q;
      };
    if (o.pram) {
      f.pram = add(pram(o.pram - 1), M, f.g);
      f.pram.rotation.y = Math.PI;
      f.pram.position.z = 0.62 / o.h;
      f.pram.scale.setScalar(1 / o.h);
      f.pram.position.y = 0;
    }
    if (o.cane) f.cane = add(caneG(), M, f.g);
    if (o.cart) {
      f.cart = add(cartG(), M, f.g);
      f.cart.position.set(0.24, 0, -0.42);
      f.cart.rotation.set(0.42, Math.PI, 0);
    }
    if (o.bottle) {
      f.bot = add(new THREE.CylinderGeometry(0.031, 0.031, 0.19, 12), GL, f.g);
      const n = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.022, 0.07, 10).translate(0, 0.13, 0), GL);
      f.bot.add(n);
    }
  };
  // поза поверх обычной ходьбы
  function pose(f, dt, t) {
    const o = f.o, w = f.ph, walk = f.m;
    if (f.bot && f.botP !== f.el[1]) {
      f.botP = f.el[1];
      f.el[1].add(f.bot);
      f.bot.position.set(0, -0.36, 0.035);
    }
    if (o.pram) {
      for (const i of [0, 1]) {
        f.arms[i].rotation.set(-0.62, 0, (i ? 1 : -1) * -0.02);
        f.el[i].rotation.set(-0.72, 0, 0);
      }
      f.pram.visible = true;
      f.pram.position.y = -Math.abs(Math.cos(w)) * 0.025 * walk;
      if (f.stand) f.pram.position.z = 0.62 / o.h + Math.sin(t * 1.7) * 0.05;
      return;
    }
    if (o.cane) {
      f.arms[0].rotation.set(-0.28 + Math.sin(w) * 0.2 * walk, 0, -0.1);
      f.el[0].rotation.set(-0.35, 0, 0);
      f.cane.position.set(-0.27, 0.86, 0.3 + Math.sin(w) * 0.12 * walk);
      f.cane.rotation.x = -Math.sin(w) * 0.12 * walk;
      f.body?.rotation.set(0.2, 0, 0);
      return;
    }
    if (o.cart) {
      f.arms[1].rotation.set(0.4, 0, 0.12);
      f.el[1].rotation.set(-0.15, 0, 0);
      f.body?.rotation.set(0.12, 0, 0);
      return;
    }
    if (o.kind === 'alk') {
      const s = Math.sin(t * 0.9 + f.no * 2),
        q = Math.sin(t * 0.37 + f.no),
        sip = Math.max(0, Math.sin(t * 0.31 + f.no * 3) - 0.86) * 7;
      f.g.rotation.z = s * 0.075;
      f.g.rotation.x = 0.05 + q * 0.06;
      f.head.rotation.x += 0.18 + s * 0.1;
      f.head.rotation.z = -s * 0.14;
      if (sip > 0) {
        const k = Math.min(1, sip * 1.6);
        f.arms[1].rotation.set(-0.95 * k, 0, 0.35 * k);
        f.el[1].rotation.set(-2.0 * k, 0, -0.35 * k);
        f.head.rotation.x = -0.35 * k;
      }
      return;
    }
    if (o.kind === 'nar') {
      const n = (Math.sin(t * 0.42 + f.no * 1.7) + 1) / 2, tw = Math.sin(t * 9 + f.no) > 0.97 ? 0.12 : 0;
      f.body?.rotation.set(0.32 + n * 0.34, tw, Math.sin(t * 0.6) * 0.05);
      f.head.rotation.set(0.35 + n * 0.45, tw * 2, 0);
      f.arms[0].rotation.set(-0.35 - n * 0.2, 0, 0.3);
      f.el[0].rotation.set(-1.5, 0, 0.9);
      f.arms[1].rotation.set(-0.35 - n * 0.2, 0, -0.3);
      f.el[1].rotation.set(-1.45, 0, -0.9);
      return;
    }
    if (f.stand?.pose === 'squat' && walk < 0.05 && !f.back) {
      const b = Math.sin(t * 1.3 + f.no) * 0.015;
      f.sq = 1;
      f.g.position.y -= 0.5 * o.h;
      for (const i of [0, 1]) {
        const s = i ? 1 : -1;
        f.l[i].rotation.set(-1.95, 0, s * 0.42);
        f.kn[i].rotation.set(2.3, 0, 0);
        f.arms[i].rotation.set(-1.12 + b, 0, s * 0.1);
        f.el[i].rotation.set(-0.35, 0, s * -0.3);
      }
      f.body?.rotation.set(0.42 + b, 0, 0);
      f.head.rotation.x -= 0.3;
      if (f.job === 'smoke') {
        const k = Math.max(0, Math.sin(t * 0.6 + f.no)) ** 3;
        f.arms[0].rotation.x -= k * 0.1;
        f.el[0].rotation.set(-0.35 - k * 1.7, 0, 0.3 * k);
      }
    }
  }
  // ── деньги на земле: подбираются сами ──
  function drop(at, n, y) {
    if (n < 1) return;
    const m = new THREE.Mesh(notes, M), g = new THREE.Group();
    g.add(m);
    g.position.set(at.x + (Math.random() - 0.5) * 0.7, 0, at.z + (Math.random() - 0.5) * 0.7);
    g.position.y = world.height(g.position.x, g.position.z, (y ?? at.y) + 0.5);
    g.rotation.y = Math.random() * 6;
    scene.add(rigid(g));
    cash.push({ g, n, t: 0 });
    if (cash.length > 20) cash.shift().g.removeFromParent();
  }
  const RUB = {
      baba: [6, 28],
      ded: [5, 25],
      woman: [15, 70],
      man: [20, 90],
      alk: [0, 4],
      nar: [0, 2],
      gop: [30, 130],
      clerk: [40, 90],
      cop: [20, 80],
      tih: [20, 60],
    },
    purse = (f) => {
      const [a, b] = RUB[life.kindOf(f)] || [5, 40];
      return Math.round(a + Math.random() * (b - a));
    };
  const pocket = (n, t) => {
    talk.bag.rub += n;
    talk.save();
    audio.hit('take', p);
    say(t);
  };
  const LINE = {
    give: {
      baba: ['На, подавись, ирод!', 'Пенсию забрал, гад!'],
      ded: ['Бери, фашист.', 'Эх, были б руки помоложе…'],
      woman: ['Только не стреляй! Забирай всё!', 'Сумку оставь, там ключи!'],
      man: ['Тихо, тихо! Держи, братан.', 'Всё, всё, не дури, забирай!'],
      alk: ['Бра-атан… у меня самого пусто. На мелочь.', 'Я б сам тебя ограбил, да ноги не идут.'],
      nar: ['Чувак, у меня ваще ничего… серьёзно…', 'Сам ищу, кого бы.'],
      gop: ['Э, ты попутал… ладно, ладно, на!', 'Ты хоть знаешь, под кем мы ходим?'],
    },
    no: {
      baba: ['Я тебе сейчас дам кошелёк! По голове!'],
      ded: ['Чего? Я глухой. И нищий.'],
      woman: ['Отвали, я кричать буду!', 'Помогите! Грабят!'],
      man: ['Ты чё, попутал? С пустыми руками?', 'Гоп-стоп? Мне? Ну иди сюда!'],
      alk: ['Давай лучше ты мне на бутылку.'],
      nar: ['Да ты гонишь, брат…'],
      gop: ['Чё?! Пацаны, он нас грабит!', 'Слышь, это наша тема вообще-то!'],
    },
  };
  const armed = () => api.armed(),
    tgt = (f, d = 5.5) => {
      const q = f.g.position, dx = q.x - p.x, dz = q.z - p.z, l = Math.hypot(dx, dz) || 1, D = api.dir();
      return l < d && Math.abs(q.y - p.y) < 2 && (dx * D.x + dz * D.z) / l / (Math.hypot(D.x, D.z) || 1) > 0.9;
    };
  // руки вверх, пауза, деньги, бежать
  const surrender = (f, done, sec = 1.7) => {
    let q = 0;
    f.mood = null;
    f.talking = false;
    const was = f.task;
    f.task = (e, dt, t) => {
      q += dt;
      const g = e.g.position, a = Math.atan2(p.x - g.x, p.z - g.z);
      let d = a - e.a;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      e.a += d * Math.min(1, dt * 7);
      e.m *= Math.exp(-dt * 8);
      e.g.rotation.set(0, e.a, 0);
      life.gait(e, 0, 0);
      const k = Math.min(1, q * 4), sh = Math.sin(t * 22) * 0.02;
      for (const i of [0, 1]) {
        e.arms[i].rotation.set(-2.55 * k + sh, 0, (i ? 1 : -1) * 0.32 * k);
        e.el[i].rotation.set(-0.55 * k, 0, 0);
      }
      e.head.rotation.set(0.12, 0, 0);
      if (q > sec || Math.hypot(p.x - g.x, p.z - g.z) > 9) {
        e.task = was;
        done(q > sec);
      }
    };
  };
  function rob(f) {
    const k = life.kindOf(f), at = f.g.position;
    talk.close();
    if (f.o.kid) {
      say('мелких не трогаем');
      return;
    }
    if (f.o.safe) {
      talk.over(f, 'У меня тут ребёнок! Отойди!');
      life.mood(f, 'fear', 9);
      return;
    }
    if (k === 'clerk') {
      till(f);
      return;
    }
    if (f.o.gear) {
      api.crime('cop', at, f);
      talk.over(f, 'Ты кого грабишь, дурачок?');
      return;
    }
    if (f.sit) {
      talk.over(f, pick(LINE.no.baba));
      setTimeout(() => life.granny(f), 900);
      return;
    }
    if (f.robbed > performance.now()) {
      talk.over(f, pick(['Ты ж меня уже обчистил!', 'Всё, пусто! Карманы наизнанку!']));
      return;
    }
    const gun = armed(),
      brave = { man: 0.6, gop: 0.75, ded: 0.45, baba: 0.6, woman: 0.35, alk: 0.3, nar: 0.05 }[k] ?? 0.4,
      say1 = (w) => talk.over(f, pick(LINE[w][k] || LINE[w].man));
    if (Math.random() < (gun ? (k === 'gop' ? 0.2 : 0.04) : brave)) {
      say1('no');
      api.crime('hit', at, f);
      if (k === 'baba') setTimeout(() => life.granny(f), 700);
      else if (k === 'man' || k === 'gop' || k === 'ded') {
        life.mood(f, 'mad', 15);
        if (k === 'gop') {
          for (const e of life.folk) if (e !== f && e.o.kind === 'gop' && !e.down) life.mood(e, 'mad', 15);
        }
      } else life.mood(f, 'fear', 7);
      return;
    }
    f.robbed = performance.now() + 200000;
    say1('give');
    surrender(f, (ok) => {
      if (ok) {
        const n = purse(f);
        api.did('rob');
        if (n) pocket(n, `+${n} р`);
        else say('пусто, даже мелочи нет');
        if (Math.random() < 0.3 && k !== 'baba') {
          const q = pick(['sigi', 'semki', 'petard']);
          talk.bag[q] = (talk.bag[q] || 0) + 1;
          api.items();
          setTimeout(() => say({ sigi: 'и пачка сигарет', semki: 'и семечки', petard: 'и петарда' }[q]), 1500);
        }
        api.crime('rob', at, f);
        life.crowd(at.x, at.z, at.y, 'see', 13, f);
      }
      life.mood(f, 'fear', 9);
    });
  }
  // касса: продавщица отсчитывает, а кнопка уже нажата
  const tills = new Map();
  function till(f, name = f.stand?.shop || 'kiosk') {
    const at = f.g.position;
    if ((tills.get(f) || 0) > performance.now()) {
      talk.over(f, pick(['Касса пустая! Ты ж её и вычистил!', 'Инкассация была. Твоя.']));
      return;
    }
    if (!armed()) {
      talk.over(
        f,
        pick([
          'С пустыми руками? Иди проспись.',
          'Мальчик, у меня кнопка под прилавком.',
          'Сначала вырасти, потом грабь.',
        ]),
      );
      return;
    }
    tills.set(f, performance.now() + 240000);
    talk.over(
      f,
      pick(['Ой, мамочки! Не стреляйте! Сейчас, сейчас!', 'Забирай, забирай всё! Это не мои, это хозяина!']),
    );
    const sum = {
        food: [260, 520],
        coffee: [120, 240],
        flowers: [140, 300],
        post: [300, 640],
        boxes: [200, 480],
        kiosk: [150, 330],
        bank: [2600, 5200],
      }[name] || [150, 300],
      n = Math.round(sum[0] + Math.random() * (sum[1] - sum[0]));
    const part = (i, ok) => {
        if (!ok) {
          talk.over(f, 'Милиция! Грабят!');
          api.crime('till', at, null);
          return;
        }
        pocket(Math.round(n / 3), `касса: ${Math.round((n * i) / 3)} р из ${n}`);
        if (i === 1) {
          api.crime('till', at, null);
          audio.hit('ring', at);
        }
        if (i < 3) step(i + 1);
        else {
          api.did('till');
          talk.over(f, 'Всё! Больше нет! Уходи!');
        }
      },
      step = (
        i,
      ) => (f.kiosk
        ? setTimeout(() => part(i, Math.hypot(at.x - p.x, at.z - p.z) < 6), 1300)
        : surrender(f, (ok) => part(i, ok), 1.3));
    step(1);
  }
  life.kill1 = (f) => {
    if (!f.o.safe && !(f.robbed > performance.now())) {
      f.robbed = performance.now() + 150000;
      drop(f.g.position, purse(f));
    }
  };
  for (const f of life.folk) gear(f);
  return {
    rob,
    till,
    drop,
    cash,
    armed,
    tgt,
    canRob: (f) => armed() && tgt(f) && !f.o.kid && !f.o.gear && !f.o.med && !f.o.pram && !f.task,
    update(dt, t) {
      for (const f of life.folk) {
        if (f.gone || f.down || !f.g.visible) {
          if (f.cane) f.cane.visible = !f.down;
          continue;
        }
        if (f.pram && f.pram.parent !== f.g) f.g.add(f.pram);
        if (f.cane) f.cane.visible = true;
        if (f.task) continue;
        if (f.mood && !f.o.pram) continue;
        if (f.o.pram || f.o.kind || f.o.cane || f.o.cart || f.stand?.pose) pose(f, dt, t);
      }
      for (let i = cash.length - 1; i >= 0; i--) {
        const c = cash[i];
        c.t += dt;
        if (
          c.t > 0.8 && !life.ride && Math.hypot(c.g.position.x - p.x, c.g.position.z - p.z) < 0.95 &&
          Math.abs(c.g.position.y - p.y) < 1.2
        ) {
          pocket(c.n, `+${c.n} р`);
          c.g.removeFromParent();
          cash.splice(i, 1);
        } else if (c.t > 120) {
          c.g.removeFromParent();
          cash.splice(i, 1);
        }
      }
    },
  };
}
