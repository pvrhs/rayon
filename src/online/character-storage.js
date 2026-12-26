import { cleanLook, cleanName, fromCode, toCode } from '../characters/appearance.js';

// Персонажи хранятся сразу в нескольких местах: память браузера, запасная база, куки, на claude.ai ещё и личная ячейка игрока.
// Что-то одно почистили: берём из другого. Личная ссылка (#p=код) возвращает персонажа на любом телефоне.
const KEY = 'rayon.chars',
  MAX = 6,
  tryIt = (f, d = null) => {
    try {
      return f();
    } catch {
      return d;
    }
  };
const tidy = (
  q,
) => (Array.isArray(q?.list) && q.list.length
  ? {
    list: q.list.slice(0, MAX).map((c) => ({ name: cleanName(c?.name), look: cleanLook(c?.look) })),
    cur: Math.min(Math.min(q.list.length, MAX) - 1, Math.max(0, q.cur | 0)),
    t: +q.t || 0,
  }
  : null);
const idb = () =>
  new Promise((ok, no) => {
    const r = indexedDB.open('rayon', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
    r.onblocked = no;
  });
const idbDo = async (mode, f) => {
  const d = await idb();
  return new Promise((ok, no) => {
    const q = f(d.transaction('kv', mode).objectStore('kv'));
    q.onsuccess = () => {
      ok(q.result);
      d.close();
    };
    q.onerror = () => {
      no(q.error);
      d.close();
    };
  });
};
const cookie = {
  get: () => {
    const m = /(?:^|; )rayon=([^;]*)/.exec(document.cookie);
    if (!m) return null;
    const [t, cur, ...L] = decodeURIComponent(m[1]).split('|');
    return { t: +t, cur: +cur, list: L.map(fromCode).filter(Boolean) };
  },
  set: (C) => {
    document.cookie = `rayon=${
      encodeURIComponent([C.t, C.cur, ...C.list.map(toCode)].join('|'))
    }; max-age=34000000; path=${location.pathname.replace(/[^/]*$/, '')}; samesite=lax`;
  },
};
const linkOf = () => {
  const m = /[#&]p=([^&]+)/.exec(location.hash);
  return m ? tryIt(() => fromCode(decodeURIComponent(m[1]))) : null;
};
export const same = (a, b) => a.name === b.name && a.look.join() === b.look.join();
export const keep = { ok: false, cloud: null, link: !!linkOf(), fresh: true, first: '' };

export function loadChars() {
  const S = [tryIt(() => tidy(JSON.parse(localStorage.getItem(KEY)))), tryIt(() => tidy(cookie.get()))].filter(Boolean)
    .sort((a, b) => b.t - a.t);
  let C = S[0] || null;
  keep.fresh = !C;
  if (!C) {
    const q = tryIt(() => JSON.parse(localStorage.getItem('rayon.me')));
    if (q) C = { list: [{ name: cleanName(q.name), look: cleanLook(q.v ? q.look : [0, 0, 0]) }], cur: 0, t: 0 };
  }
  const L = linkOf();
  if (L) {
    if (!C) C = { list: [L], cur: 0, t: Date.now() };
    else {
      let i = C.list.findIndex((c) => same(c, L));
      if (i < 0) i = C.list.findIndex((c) => c.name && c.name === L.name);
      if (i < 0) {
        if (C.list.length >= MAX) C.list.pop();
        i = C.list.push(L) - 1;
        C.t = Date.now();
      }
      C.cur = i;
    }
    keep.fresh = false;
  }
  return C || { list: [{ name: '', look: cleanLook(null) }], cur: 0, t: 0 };
}
export const myLink = (c) => `${location.origin}${location.pathname}#p=${encodeURIComponent(toCode(c))}`;
let later = 0;
export function saveChars(C) {
  C.t = Date.now();
  keep.fresh = false;
  const s = JSON.stringify({ v: 2, t: C.t, cur: C.cur, list: C.list });
  const a = tryIt(() => {
      localStorage.setItem(KEY, s);
      return localStorage.getItem(KEY) === s;
    }, false),
    b = tryIt(() => {
      cookie.set(C);
      return document.cookie.includes('rayon=');
    }, false);
  keep.ok = a || b;
  if (keep.link) tryIt(() => history.replaceState(null, '', '#p=' + encodeURIComponent(toCode(C.list[C.cur]))));
  clearTimeout(later);
  later = setTimeout(() => {
    tryIt(() =>
      idbDo('readwrite', (o) => o.put(s, KEY)).then(() => {
        keep.ok = true;
      }).catch(() => {})
    );
    keep.cloud?.set({ s }).catch(() => {});
    tryIt(() => navigator.storage?.persist?.()?.catch?.(() => {}));
  }, 500);
  return keep.ok || !!keep.cloud;
}
// медленные хранилища отвечают позже: если там запись свежее, подставляем её на ходу
export const lateChars = async (C, use) => {
  const take = (s) => {
    const q = tryIt(() => tidy(JSON.parse(s)));
    if (!q || q.t <= C.t || keep.link) return false;
    C.list.splice(0, C.list.length, ...q.list);
    C.cur = q.cur;
    C.t = q.t;
    keep.fresh = false;
    use();
    return true;
  };
  try {
    take(await idbDo('readonly', (o) => o.get(KEY)));
  } catch { /* базы нет */ }
  try {
    const [db, user] = await Promise.all([globalThis.claude?.use?.('db'), globalThis.claude?.use?.('user')]),
      id = db && user && (await user.id());
    if (!id) return;
    const d = db.doc(`data/users/${id}/chars`), s = await d.get();
    keep.cloud = d;
    if (!(s.exists && take(s.data().s)) && C.t && !(s.exists && s.metadata?.fromCache)) saveChars(C);
  } catch { /* не на claude.ai */ }
};
