// Комната без своего сервера: открытые ретрансляторы MQTT через WebSocket. Ходят только ник, вид и место в игре, зашифровано ключом из этой страницы.
// Сидим сразу на двух: один отвалится или закрыт в чьей-то стране, люди всё равно увидят друг друга.
const enc = new TextEncoder(), dec = new TextDecoder(), LIVE = 9000, GAP = 105;
const str = (s) => {
  const b = enc.encode(s);
  return [b.length >> 8, b.length & 255, ...b];
};
const packet = (h, body) => {
  const L = [];
  let n = body.length;
  do {
    L.push((n % 128) | (n > 127 ? 128 : 0));
    n = Math.floor(n / 128);
  } while (n);
  const o = new Uint8Array(1 + L.length + body.length);
  o[0] = h;
  o.set(L, 1);
  o.set(body, 1 + L.length);
  return o;
};

function broker(url, base, id, onMsg, onState) {
  let ws = null, up = false, wait = 1500, buf = new Uint8Array(0), beat = 0, stop = false;
  const send = (b) => {
    try {
      if (ws?.readyState === 1 && ws.bufferedAmount < 60000) ws.send(b);
    } catch { /* закрылся */ }
  };
  const eat = () => { // пакеты могут прийти склеенными или по кускам
    for (;;) {
      if (buf.length < 2) return;
      let n = 0, m = 1, i = 1;
      for (;; i++) {
        if (i >= buf.length) return;
        n += (buf[i] & 127) * m;
        m *= 128;
        if (!(buf[i] & 128)) break;
        if (i > 4) {
          ws.close();
          return;
        }
      }
      i++;
      if (n > 65536) {
        ws.close();
        return;
      }
      if (buf.length < i + n) return;
      const h = buf[0] >> 4, q = buf.subarray(i, i + n);
      buf = buf.slice(i + n);
      if (h === 2) {
        if (q[1]) {
          ws.close();
          return;
        }
        up = true;
        wait = 1500;
        send(packet(0x82, [0, 1, ...str(base + '/+'), 0]));
        onState();
      } else if (h === 3) {
        const l = (q[0] << 8) | q[1], t = dec.decode(q.subarray(2, 2 + l));
        if (t.startsWith(base + '/')) onMsg(t.slice(base.length + 1), q.slice(2 + l));
      }
    }
  };
  const open = () => {
    if (stop) return;
    try {
      ws = new WebSocket(url, 'mqtt');
    } catch {
      return;
    }
    ws.binaryType = 'arraybuffer';
    const slow = setTimeout(() => {
      if (!up) ws.close();
    }, 9000);
    ws.onopen = () => {
      buf = new Uint8Array(0);
      send(packet(0x10, [...str('MQTT'), 4, 6, 0, 40, ...str('r' + id), ...str(`${base}/${id}`), 0, 0]));
    }; // завещание: пустая посылка, значит вышел
    ws.onmessage = (e) => {
      const a = new Uint8Array(e.data), o = new Uint8Array(buf.length + a.length);
      o.set(buf);
      o.set(a, buf.length);
      buf = o;
      eat();
    };
    ws.onclose = () => {
      clearTimeout(slow);
      const was = up;
      up = false;
      if (was) onState();
      if (!stop) {
        setTimeout(open, wait * (0.7 + Math.random() * 0.6));
        wait = Math.min(40000, wait * 1.9);
      }
    };
  };
  open();
  beat = setInterval(() => {
    if (up) send(packet(0xc0, []));
  }, 25000);
  return {
    get up() {
      return up;
    },
    pub(b) {
      if (up) {
        const t = str(`${base}/${id}`), o = new Uint8Array(t.length + b.length);
        o.set(t);
        o.set(b, t.length);
        send(packet(0x30, o));
      }
    },
    close() {
      stop = true;
      clearInterval(beat);
      send(packet(0xe0, []));
      ws?.close();
    },
  };
}

async function makeRelay({ urls, name }) {
  if (!globalThis.crypto?.subtle || !globalThis.WebSocket) return null;
  const H = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode('rayon:' + name))),
    hex = (a) => [...a].map((b) => b.toString(16).padStart(2, '0')).join(''),
    base = 'rn/' + hex(H.slice(0, 10)),
    key = await crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', H), 'AES-GCM', false, [
      'encrypt',
      'decrypt',
    ]);
  const id = hex(crypto.getRandomValues(new Uint8Array(6))), peers = new Map();
  let state = {}, seq = Date.now(), last = 0, timer = 0, cb = null, off = null, left = [], flushT = 0, was = false;
  const flush = () => {
    flushT ||= setTimeout(() => {
      flushT = 0;
      const l = left;
      left = [];
      cb?.({
        peers: [...peers].map(([peer, q]) => ({ peer, kind: 'viewer', sameTab: false, presence: q.p })),
        left: l,
      });
    }, 30);
  };
  const gone = (k) => {
    const q = peers.get(k);
    if (!q) return;
    peers.delete(k);
    left.push({ peer: k, kind: 'viewer', presence: q.p });
    flush();
  };
  const got = (i) => async (from, b) => {
    if (from === id || !/^[0-9a-f]{12}$/.test(from)) return;
    if (!b.length) {
      const q = peers.get(from);
      if (q) {
        q.via[i] = 0;
        if (!q.via.some((t) => Date.now() - t < 3000)) gone(from);
      }
      return;
    }
    if (b.length < 30 || b.length > 6000) return;
    let m;
    try {
      m = JSON.parse(
        dec.decode(
          await crypto.subtle.decrypt(
            { name: 'AES-GCM', iv: b.subarray(0, 12), additionalData: enc.encode(from) },
            key,
            b.subarray(12),
          ),
        ),
      );
    } catch {
      return;
    } // чужое и битое пропускаем
    if (!m || typeof m !== 'object' || typeof m.s !== 'number' || !m.p || typeof m.p !== 'object') return;
    let q = peers.get(from);
    if (!q) {
      if (peers.size > 30) return;
      peers.set(from, q = { s: 0, via: urls.map(() => 0), p: null });
      setTimeout(() => out(true), Math.random() * 400);
    }
    q.via[i] = q.at = Date.now();
    if (m.s <= q.s) return;
    q.s = m.s;
    q.p = m.p;
    flush();
  };
  // вторую линию полной скоростью нагружаем, только если кто-то не слышен по первой
  let busy = false, more = false, said = 0;
  async function out(all) {
    if (!state.g) return;
    if (busy) {
      more = true;
      return;
    }
    busy = true;
    last = Date.now();
    const iv = crypto.getRandomValues(new Uint8Array(12)),
      c = new Uint8Array(
        await crypto.subtle.encrypt(
          { name: 'AES-GCM', iv, additionalData: enc.encode(id) },
          key,
          enc.encode(JSON.stringify({ s: ++seq, p: fresh() })),
        ),
      ),
      b = new Uint8Array(12 + c.length);
    b.set(iv);
    b.set(c, 12);
    const now = Date.now(), first = B.findIndex((q) => q.up);
    B.forEach((q, i) => {
      if (
        q.up &&
        (all || i === first || [...peers.values()].some((o) => !o.via.some((t, j) => j <= first && now - t < 3000)))
      ) q.pub(b);
    });
    busy = false;
    if (more) {
      more = false;
      plan();
    }
  }
  // голос: линия ничего не теряет, поэтому каждый кусочек шлём один раз
  const fresh = () => {
    const { a, ...q } = state;
    if (!a) return q;
    const n = Math.min(a.length - 1, a[0] - said);
    if (n < 1) return q;
    said = a[0];
    return { ...q, a: [a[0], ...a.slice(a.length - n)] };
  };
  const plan = () => {
    if (timer) return;
    timer = setTimeout(() => {
      timer = 0;
      out(false);
    }, Math.max(0, GAP - (Date.now() - last)));
  };
  const onState = () => {
    const up = B.some((q) => q.up);
    if (up) out(true);
    if (was && !up) { for (const k of [...peers.keys()]) gone(k); }
    was = up;
    room.onLine?.(up);
  };
  const room = {
    id,
    peers,
    get up() {
      return B.some((q) => q.up);
    },
    get lines() {
      return B.map((q) => q.up);
    },
    onLine: null,
    presence(o) {
      state = { ...state, ...o };
      for (const k of Object.keys(state)) if (state[k] === null) delete state[k];
      plan();
      return Promise.resolve();
    },
    onPeers(f, g) {
      cb = f;
      off = g;
      flush();
    },
    close() {
      clearInterval(tick);
      for (const q of B) q.close();
      off?.();
    },
  };
  const B = [];
  urls.forEach((u, i) => B.push(broker(u, base, id, got(i), onState)));
  const tick = setInterval(() => {
    const n = Date.now();
    for (const [k, q] of peers) if (n - q.at > LIVE) gone(k);
    out(true);
  }, 2500);
  addEventListener('pagehide', () => B.forEach((q) => q.pub(new Uint8Array(0))));
  return room;
}
export { makeRelay };
