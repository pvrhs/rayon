import { $, boot, touch } from '../core/boot.js';
import { S, SEASONS } from '../core/seasons.js';
import { makeHub, page } from './pause-menu.js';
export function makeGameMenu(
  {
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
    toEdit,
    setSeason,
    giveUp,
    resetBack,
  },
) {
  // легенда кнопок: Tab показать, Tab убрать
  const legendEl = $('legend'), legend = (v = !legendEl.classList.contains('on')) => legendEl.classList.toggle('on', v);
  {
    const o = document.createElement('div');
    o.className = 'on';
    legendEl.append(o, document.querySelector('#start dl:not(.t)').cloneNode(true));
  }
  // кто сейчас на сервере: видно, пока держишь Tab, на телефоне по нажатию на «онлайн»
  let rollT = 0;
  const roll = (now, box = legendEl.firstChild, live = legendEl.classList.contains('on')) => {
    if (!live || now - rollT < 0.4 && now >= rollT) return;
    rollT = now;
    const L = [...net.others.values()].sort((a, b) =>
        Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z)
      ),
      row = (a, b, c) => {
        const o = document.createElement('p'), i = document.createElement('b'), j = document.createElement('span');
        i.textContent = a;
        j.textContent = b;
        if (c) o.className = 'loud';
        o.append(i, j);
        return o;
      },
      h = document.createElement('h3');
    h.textContent = 'на сервере: ' + (L.length + 1);
    box.replaceChildren(
      h,
      row(me.name || 'без имени', 'ты'),
      ...L.map((o) => {
        const d = Math.hypot(o.x - p.x, o.z - p.z);
        return row(
          o.name || 'без имени',
          d > 950 ? (d / 1000).toFixed(1).replace('.', ',') + ' км' : Math.round(d) + ' м',
          o.loud > 0.05,
        );
      }),
    );
  };
  const crowdPage = page($('online')), gamePage = page($('game'));
  let rollI = 0;
  const hub = makeHub({
    bar: $('hub'),
    info: () => `${me.name || 'без имени'}, ${talk.bag.rub} р`,
    onClose: (back) => {
      document.activeElement?.blur?.();
      keys.clear();
      if (back && controls.playing && !touch) {
        lock();
        setTimeout(() => {
          if (controls.playing && !controls.locked && !hub.on) say('кликни, чтобы смотреть мышкой');
        }, 500);
      }
    },
    tabs: {
      карта: {
        show: () => nav.show(p, controls.yaw, { touch, turned: () => display.turned, car: () => !!life.ride?.car }),
        hide: () => nav.hide(),
      },
      задания: jobs,
      инвентарь: { show: () => pack.show(), hide: () => pack.hide() },
      онлайн: {
        show: () => {
          const L = crowdPage.box('кто на сервере');
          const f = () => {
            rollT = 0;
            roll(performance.now() / 1000, L, true);
          };
          f();
          rollI = setInterval(f, 700);
          if (voice) {
            crowdPage.side([net.mic ? 'выключить микрофон' : 'включить микрофон', () => {
              micKeep();
              setTimeout(() => hub.on && hub.tab === 'онлайн' && (clearInterval(rollI), hub.redo()), 1200);
            }]);
          }
          crowdPage.side(['скопировать ссылку для пацанов', async (b) => {
            try {
              await navigator.clipboard.writeText('https://pvrhs.github.io/rayon/');
              b.textContent = 'скопировано';
            } catch {
              b.textContent = 'pvrhs.github.io/rayon';
            }
          }]);
          crowdPage.on();
        },
        hide: () => {
          clearInterval(rollI);
          crowdPage.off();
        },
      },
      игра: {
        show: () => {
          const Q = Object.entries(SEASONS);
          gamePage.seg('время года', Q.map(([k, q]) => [k, q.name]), S.k, (k) => {
            setSeason(k);
            setTimeout(() => hub.tab === 'игра' && hub.redo(), 50);
          });
          gamePage.seg('камера', [[0, 'от первого лица'], [1, 'от третьего лица']], controls.third ? 1 : 0, (v) => {
            controls.third = !!v;
            hub.redo();
          });
          for (
            const [t, f] of [
              ['персонаж: одежда и лицо', () => {
                hub.close(false);
                toEdit(true);
              }],
              ['вернуться к подъезду', () => {
                hub.close();
                home();
              }],
              [controls.fly ? 'спуститься на землю' : 'летать над районом', () => {
                hub.close();
                toFly();
              }],
              ...(boss.on
                ? [['сбросить звёзды', () => {
                  hub.close();
                  giveUp();
                }]]
                : []),
              ['на главный экран', () => pause()],
            ]
          ) gamePage.side([t, f]);
          gamePage.on();
        },
        hide: () => gamePage.off(),
      },
      настройки: {
        show: () => {
          resetBack();
          menu.open();
        },
        hide: () => menu.close(),
      },
    },
  });
  {
    const o = hub.open;
    hub.open = (k) => {
      if (!controls.playing) return;
      if (!hub.on) freeze();
      o(k);
    };
    hub.redo = () => {
      const c = { онлайн: 1, игра: 1 }[hub.tab];
      if (c) {
        const k = hub.tab;
        hub.pages[k].hide();
        hub.pages[k].show();
      }
    };
  }
  return { hub, legend, roll };
}
