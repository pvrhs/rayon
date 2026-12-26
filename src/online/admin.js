// Главный на сервере: его приказы подписаны ключом, который есть только у него. Остальные проверяют подпись и слушаются.
const PUB = {
    kty: 'EC',
    crv: 'P-256',
    x: 'XoKircm7HHIQ_bPzPnivdvLm433DDNtsHlfMBAHkVJU',
    y: 'voBTYUHPLwv77Dmhfyf4I7COQYQgUn5byJFRAfVKlTs',
  },
  ALG = { name: 'ECDSA', namedCurve: 'P-256' },
  HASH = { name: 'ECDSA', hash: 'SHA-256' };
const get = (k) => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  put = (k, v) => {
    try {
      localStorage.setItem(k, v);
    } catch { /* хранилища нет */ }
  };
const text = (w) => new TextEncoder().encode('rayon|' + w.slice(0, 7).join('|'));
// приказ: [время года, номер дела, что сделать, x, y, z, когда, подпись]
export function makeBoss({ seasons, act, changed }) {
  let key = null, pub = null, now = null, busy = '', first = true;
  const bad = new Set(), num = (v, m) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= m;
  const good = (w) =>
    Array.isArray(w) && w.length === 8 && Number.isInteger(w[0]) && w[0] >= 0 && w[0] < seasons.length &&
    num(w[1], 1e14) && num(w[2], 9) && num(w[3], 2100) && num(w[4], 200) && num(w[5], 2100) && num(w[6], 1e14) &&
    w[6] < Date.now() + 36e5 && typeof w[7] === 'string' && w[7].length < 100;
  const sess = () => {
      try {
        return +(sessionStorage.getItem('rayon.act') || 0);
      } catch {
        return 0;
      }
    },
    apply = (w, mine = false) => {
      const old = now;
      now = w;
      if (boss.on) put('rayon.order', JSON.stringify(w));
      const seen = sess();
      if (w[1] && w[1] !== seen && (first ? Math.abs(Date.now() - w[1]) < 60000 : w[1] !== old?.[1])) {
        try {
          sessionStorage.setItem('rayon.act', w[1]);
        } catch { /* хранилища нет */ }
        act(w[2], w.slice(3, 6), mine);
      }
      first = false;
      changed();
    };
  const boss = {
    get on() {
      return !!key;
    },
    get order() {
      return now;
    },
    get season() {
      return now ? seasons[now[0]] : null;
    },
    async read(w) {
      if (!good(w) || (now && w[6] <= now[6]) || bad.has(w[7]) || busy === w[7]) return;
      busy = w[7];
      try {
        pub ||= await crypto.subtle.importKey('jwk', PUB, ALG, false, ['verify']);
        const ok = await crypto.subtle.verify(HASH, pub, Uint8Array.from(atob(w[7]), (c) => c.charCodeAt(0)), text(w));
        if (!ok) { if (bad.size < 500) bad.add(w[7]); }
        else if (!now || w[6] > now[6]) apply(w);
      } catch {
        bad.add(w[7]);
      }
      busy = '';
    },
    async enter(code) {
      try {
        const k = await crypto.subtle.importKey('jwk', { ...PUB, d: String(code).trim() }, ALG, false, ['sign']);
        pub ||= await crypto.subtle.importKey('jwk', PUB, ALG, false, ['verify']);
        const t = text([0]), s = await crypto.subtle.sign(HASH, k, t);
        if (!(await crypto.subtle.verify(HASH, pub, s, t))) return false;
        key = k;
        put('rayon.boss', String(code).trim());
        try {
          const w = JSON.parse(get('rayon.order') || 'null');
          if (w) await boss.read(w);
        } catch { /* старого приказа нет */ }
        changed();
        return true;
      } catch {
        return false;
      }
    },
    // kind: 0 только погода, 1 перезапуск, 2 снять розыск, 3 собрать ко мне
    async say(season, kind = 0, at = [0, 0, 0]) {
      if (!key) return;
      const w = [
        Math.max(0, seasons.indexOf(season)),
        kind ? Date.now() : now?.[1] || 0,
        kind || now?.[2] || 0,
        ...(kind ? at : now?.slice(3, 6) || at).map((v) => +v.toFixed(1)),
        Math.max(Date.now(), (now?.[6] || 0) + 1),
      ];
      w.push(btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign(HASH, key, text(w))))));
      first = false;
      apply(w, true);
    },
  };
  // ссылка с ключом: запоминаем и сразу убираем из адреса
  const m = /[#&]g=([\w-]{40,50})/.exec(location.hash);
  if (m) history.replaceState(null, '', location.pathname + location.search);
  const c = m?.[1] || get('rayon.boss');
  boss.ready = c && globalThis.crypto?.subtle ? boss.enter(c) : Promise.resolve(false);
  boss.fresh = !!m;
  return boss;
}
