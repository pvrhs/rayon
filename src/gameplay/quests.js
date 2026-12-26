// Журнал заданий: просьбы соседей и дела района. Состояние лежит в карманах (bag.q), так что сохраняется само.
export function makeJobs({ box, talk, nav, life, zoo, hands, api }) {
  const bag = talk.bag,
    q = bag.q,
    el = (t, c, s) => {
      const o = document.createElement(t);
      if (c) o.className = c;
      if (s !== undefined) o.textContent = s;
      return o;
    },
    btn = (t, f, c = '') => {
      const b = el('button', c, t);
      b.type = 'button';
      b.onclick = f;
      return b;
    };
  const who = (s) => {
      const f = [...life.folk, ...life.sitters].find((f) => !f.gone && !f.dead && talk.scriptOf(f) === s);
      return f ? f.g.position : null;
    },
    shop = () => nav.places.find((o) => o.kind === 'shop'),
    home = () => nav.places.find((o) => o.kind === 'home'),
    park = () => nav.places.find((o) => o.kind === 'skate');
  // 0 не взято, 1 в работе, 2 сделано
  const L = [
    {
      id: 'bread',
      t: 'хлеб для Зинаиды Петровны',
      from: 'Зинаида Петровна, лавка у подъезда',
      pay: '15 р и семки',
      st: () => (q.bread === 2 ? 2 : q.bread ? 1 : 0),
      d: () => (q.bread !== 1
        ? 'Ноги у бабки не ходят, а хлеба хочется. Спроси, не принести ли.'
        : bag.hleb
        ? 'Хлеб есть. Неси Зинаиде Петровне.'
        : 'Купи буханку в магазине или в ларьке.'),
      at: () => (q.bread === 1 && !bag.hleb ? shop() : who('zina')),
    },
    {
      id: 'vas',
      t: 'пропал кот Васька',
      from: 'баба Люда, лавка у подъезда',
      pay: '30 р и вкладыш',
      st: () => (q.vas === 3 ? 2 : q.vas ? 1 : 0),
      d: () => (q.vas === 2
        ? 'Васька нашёлся. Обрадуй бабу Люду.'
        : q.vas
        ? 'Рыжий, наглый, гуляет где-то рядом. Подойди и погладь.'
        : 'У бабы Люды третий день нет кота. Спроси, какого.'),
      at: () => (q.vas === 1 ? zoo.all.find((o) => o.fur === 'ginger')?.pos : who('luda')),
    },
    {
      id: 'sig',
      t: 'пачка для Толяна',
      from: 'Толян, у подъезда',
      pay: 'петарды',
      st: () => (q.sig ? 2 : 0),
      d: () => (bag.sigi
        ? 'Сигареты есть. Отдай Толяну.'
        : 'Толян без курева злой. Купи пачку в магазине или в ларьке.'),
      at: () => (bag.sigi ? who('tolyan') : shop()),
    },
    {
      id: 'kolya',
      t: 'пять рублей дяде Коле',
      from: 'дядя Коля',
      pay: 'вкладыш',
      st: () => (q.kolya ? 2 : 0),
      d: () => 'Человеку плохо. Найди дядю Колю и выручи пятёркой.',
      at: () => who('alk'),
    },
    {
      id: 'cans',
      t: 'санитар района',
      from: 'ларёк',
      pay: '40 р',
      n: () => [Math.min(10, q.cans | 0), 10],
      st: () => (q.cans >= 10 ? 2 : q.cans ? 1 : 0),
      d: () => 'Собери и сдай в ларёк 10 пустых бутылок. Валяются у лавок и гаражей.',
      at: () => who('alk') || shop(),
      rub: 40,
    },
    {
      id: 'vkl',
      t: 'полная коллекция',
      from: 'малой',
      pay: '500 р и 20 петард',
      n: () => [bag.vkl.length, talk.total],
      st: () => (bag.vkl.length >= talk.total ? 2 : bag.vkl.length ? 1 : 0),
      d: () => 'Собери все 20 вкладышей: лежат по району, бывают в жвачке, ещё их меняет малой.',
      at: () => null,
    },
    {
      id: 'till',
      t: 'касса',
      from: 'сам решил',
      pay: 'сколько вынесешь',
      st: () => (q.till ? 2 : 0),
      d: () => 'Возьми что-нибудь посерьёзнее кулака, подойди к прилавку и забери всю кассу. Мусора приедут быстро.',
      at: shop,
    },
    {
      id: 'rob',
      t: 'гоп-стоп',
      from: 'пацаны',
      pay: '50 р',
      n: () => [Math.min(5, q.rob | 0), 5],
      st: () => (q.rob >= 5 ? 2 : q.rob ? 1 : 0),
      d: () => 'Обчисти пятерых прохожих. Достань биту, нож или ствол и подойди вплотную.',
      at: () => who('man'),
      rub: 50,
    },
    {
      id: 'run',
      t: 'ушёл от мусоров',
      from: 'Толян',
      pay: '100 р',
      st: () => (q.run ? 2 : 0),
      d: () => 'Набери три звезды и уйди сам: спрячься, пока не отстанут.',
      at: () => null,
      rub: 100,
    },
    {
      id: 'med',
      t: 'скорая бывшая в употреблении',
      from: 'сам решил',
      pay: '60 р',
      st: () => (q.med ? 2 : 0),
      d: () => 'Скорая приезжает, когда кто-то лежит. Угони её и прокатись с сиреной.',
      at: () => null,
      rub: 60,
    },
    {
      id: 'roof',
      t: 'с крыши',
      from: 'малой',
      pay: '30 р',
      st: () => (q.roof ? 2 : 0),
      d: () => 'Малой не верит, что ты прыгаешь с крыши. Поднимись на лифте на седьмой, дальше по лестнице, и шагни.',
      at: home,
      rub: 30,
    },
    {
      id: 'flip',
      t: 'три кикфлипа',
      from: 'пацаны на рампе',
      pay: '40 р',
      n: () => [Math.min(3, q.flip | 0), 3],
      st: () => (q.flip >= 3 ? 2 : q.flip ? 1 : 0),
      d: () => 'Встань на скейт. Пробел это олли, ещё раз в воздухе кикфлип.',
      at: park,
      rub: 40,
    },
    {
      id: 'nbat',
      t: 'самоделка',
      from: 'дед Михалыч',
      pay: 'бита с гвоздями',
      st: () => (bag.nbat ? 2 : 0),
      d: () => 'Собери биту с гвоздями в инвентаре. Гвозди и изолента валяются в мусорках и багажниках.',
      at: () => null,
    },
  ];
  let sel = null, on = false, T = 0, first = true, top = 0, fell = 0, last = {}, flips = 0, peace = false;
  const step = (k, n = 1) => {
      q[k] = (q[k] | 0) + n;
      talk.save();
    },
    one = (k) => {
      if (!q[k]) {
        q[k] = 1;
        talk.save();
      }
    };
  const track = (j) => {
      q.trk = j ? j.id : '';
      talk.save();
      aim();
      draw();
    },
    cur = () => L.find((j) => j.id === q.trk && j.st() < 2) || null;
  const aim = () => {
    const j = cur(), a = j?.at();
    nav.job = a ? { x: a.x, z: a.z } : null;
    api.goal(j ? j.d() + (j.n ? ` ${j.n()[0]} из ${j.n()[1]}` : '') : '');
  };
  function draw() {
    if (!on) return;
    const l = el('div', 'list'), r = el('div', 'info'), y = box.querySelector('.list')?.scrollTop || 0;
    sel ||= cur() || L.find((j) => j.st() === 1) || L.find((j) => !j.st()) || L[0];
    for (const [s, name] of [[1, 'в работе'], [0, 'можно взять'], [2, 'сделано']]) {
      const G = L.filter((j) => j.st() === s);
      if (!G.length) continue;
      l.append(el('h3', '', name));
      for (const j of G) {
        const b = btn('', () => {
          sel = j;
          draw();
        }, s === 2 ? 'fin' : '');
        b.append(el('span', '', j.t));
        if (j.n && s < 2) b.append(el('i', '', j.n().join('/')));
        if (j === cur()) b.append(el('i', 'on', 'веду'));
        b.setAttribute('aria-pressed', j === sel);
        l.append(b);
      }
    }
    const s = sel.st();
    r.append(el('h2', '', sel.t), el('p', 'from', sel.from), el('p', '', s === 2 ? 'Сделано.' : sel.d()));
    if (sel.n) {
      const [a, b] = sel.n(), bar = el('div', 'bar'), i = el('i');
      i.style.width = (a / b) * 100 + '%';
      bar.append(i);
      r.append(bar, el('p', 'from', `${a} из ${b}`));
    }
    r.append(el('p', '', 'награда: ' + sel.pay));
    if (s < 2) {
      r.append(
        sel === cur()
          ? btn('не вести', () => track(null))
          : btn(sel.at() ? 'вести по карте' : 'взять', () => track(sel), 'go'),
      );
    }
    box.replaceChildren(l, r);
    l.scrollTop = y;
  }
  return {
    L,
    step,
    one,
    track,
    cur,
    get on() {
      return on;
    },
    show() {
      on = true;
      box.hidden = false;
      draw();
    },
    hide() {
      on = false;
      box.hidden = true;
    },
    peace() {
      peace = true;
    },
    // зовут каждый кадр, считает пару раз в секунду
    update(dt, s) {
      if (s.air && !s.fly && !s.ride) fell = Math.max(fell, s.y);
      else {
        if (!s.fly && fell - s.y > 15 && !s.inside) one('roof');
        fell = s.y;
      }
      const f = s.ride?.flips | 0;
      if (f > flips) step('flip', f - flips);
      flips = f;
      if (s.stars === 0) {
        if (top >= 3 && !peace && s.hp > 0) one('run');
        top = 0;
        peace = false;
      } else top = Math.max(top, s.stars);
      if (s.ride && s.ride === s.med && Math.abs(s.ride.v || 0) > 4) one('med');
      if ((T -= dt) > 0) return;
      T = 0.5;
      aim();
      for (const j of L) {
        const v = j.st();
        if (!first && v === 2 && last[j.id] !== 2) {
          if (j.rub) bag.rub += j.rub;
          if (q.trk === j.id) q.trk = '';
          talk.save();
          api.done(j);
        } else if (!first && v === 1 && !last[j.id] && !cur()) q.trk = j.id;
        last[j.id] = v;
      }
      first = false;
      if (on && document.activeElement?.closest?.('#jobs') === null) draw();
    },
  };
}
