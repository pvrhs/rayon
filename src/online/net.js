import * as THREE from 'three';
import { rigid } from '../world/terrain.js';
import { canvas, clamp, tex } from '../core/utils.js';
import { makeHero } from '../characters/hero.js';
import { cleanLook } from '../characters/appearance.js';
import { makeRelay } from './relay.js';
import { NET } from '../core/config.js';

// Онлайн: у каждого, кто открыл страницу, своё тело. Позиция и голос идут через «комнату» claude.ai.
// Голос: 12 кГц, 4 бита на отсчёт, кадры по 50 мс, последние шесть всегда в посылке: потеря пары посылок не слышна.
const RATE = 12000, N = 600, KEEP = 6;
const STEP = [
    7,
    8,
    9,
    10,
    11,
    12,
    13,
    14,
    16,
    17,
    19,
    21,
    23,
    25,
    28,
    31,
    34,
    37,
    41,
    45,
    50,
    55,
    60,
    66,
    73,
    80,
    88,
    97,
    107,
    118,
    130,
    143,
    157,
    173,
    190,
    209,
    230,
    253,
    279,
    307,
    337,
    371,
    408,
    449,
    494,
    544,
    598,
    658,
    724,
    796,
    876,
    963,
    1060,
    1166,
    1282,
    1411,
    1552,
    1707,
    1878,
    2066,
    2272,
    2499,
    2749,
    3024,
    3327,
    3660,
    4026,
    4428,
    4871,
    5358,
    5894,
    6484,
    7132,
    7845,
    8630,
    9493,
    10442,
    11487,
    12635,
    13899,
    15289,
    16818,
    18500,
    20350,
    22385,
    24623,
    27086,
    29794,
    32767,
  ],
  NEXT = [-1, -1, -1, -1, 2, 4, 6, 8];
const nib = (st, c) => {
  const s = STEP[st.i];
  let d = s >> 3;
  if (c & 4) d += s;
  if (c & 2) d += s >> 1;
  if (c & 1) d += s >> 2;
  st.p = clamp(st.p + (c & 8 ? -d : d), -32768, 32767);
  st.i = clamp(st.i + NEXT[c & 7], 0, 88);
  return st.p;
};
export function pack(f, st) {
  const o = new Uint8Array(3 + N / 2), p = Math.round(st.p);
  o[0] = p & 255;
  o[1] = (p >> 8) & 255;
  o[2] = st.i;
  for (let k = 0; k < N; k++) {
    const d = clamp(f[k], -1, 1) * 32767 - st.p, s = STEP[st.i];
    let a = Math.abs(d), c = d < 0 ? 8 : 0;
    if (a >= s) {
      c |= 4;
      a -= s;
    }
    if (a >= s >> 1) {
      c |= 2;
      a -= s >> 1;
    }
    if (a >= s >> 2) c |= 1;
    nib(st, c);
    o[3 + (k >> 1)] |= k & 1 ? c << 4 : c;
  }
  return btoa(String.fromCharCode(...o));
}
export function unpack(b) {
  const s = atob(b);
  if (s.length !== 3 + N / 2) return null;
  const st = { p: ((s.charCodeAt(0) | (s.charCodeAt(1) << 8)) << 16) >> 16, i: clamp(s.charCodeAt(2), 0, 88) },
    o = new Float32Array(N);
  for (let k = 0; k < N; k++) {
    const c = s.charCodeAt(3 + (k >> 1));
    o[k] = nib(st, k & 1 ? c >> 4 : c & 15) / 32768;
  }
  return o;
}
const num = (v, a, b) => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, a, b) : null);
const nick = (v) => (typeof v === 'string' ? v.replace(/[^\p{L}\p{N} _.\-]/gu, '').trim().slice(0, 14) : '');

export function makeNet({ scene, T, life, autos, me, onCount, onMic, onEvent, say, boss }) {
  const others = new Map(), born = Date.now();
  let room = null,
    relay = null,
    sent = 0,
    ctx = null,
    mic = null,
    seq = 0,
    frames = [],
    talk = 0,
    lastKey = '',
    ev = null,
    vox = 1,
    evN = Date.now() % 1e6;
  const label = (o) => {
    if (o.tag) {
      o.tag.material.map.dispose();
      o.tag.material.dispose();
      o.tag.removeFromParent();
      o.tag = null;
    }
    if (!o.name) return;
    const [c, g] = canvas(512, 96);
    g.font = '600 52px "Helvetica Neue", Arial, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineWidth = 9;
    g.strokeStyle = 'rgba(8,9,10,.8)';
    g.lineJoin = 'round';
    g.strokeText(o.name, 256, 50);
    g.fillStyle = '#eceeee';
    g.fillText(o.name, 256, 50);
    o.tag = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: tex(c, { repeat: false }), transparent: true, depthWrite: false, fog: false }),
    );
    o.tag.scale.set(1.5, 0.28, 1);
    scene.add(o.tag);
  };
  const unseat = (o) => {
    const V = o.veh;
    if (!V) return;
    if (o.seat) { if (V.pax?.[o.seat] === o) V.pax[o.seat] = null; }
    else if (V.by === o) {
      V.by = null;
      if (V.car) V.st = 0;
      else if (V.drop) V.drop();
      else V.g.rotation.z = 0.14;
    }
    o.veh = null;
  };
  const drop = (id) => {
    const o = others.get(id);
    if (!o) return;
    others.delete(id);
    o.hero.free();
    if (o.tag) o.tag.removeFromParent();
    unseat(o);
    if (o.out) {
      o.out.disconnect();
      o.end.disconnect();
    }
  };
  const read = (q) => { // всё чужое проверяем: это просто данные
    const P = q.presence, g = P.g;
    if (q.sameTab || q.kind !== 'viewer' || !Array.isArray(g)) return;
    const v = [
      num(g[0], -2100, 2100),
      num(g[1], -20, 200),
      num(g[2], -2100, 2100),
      num(g[3], -1e4, 1e4),
      num(g[4], 0, 255),
      num(g[5], -1, 399),
      num(g[6], -2, 2),
    ];
    if (v.includes(null)) return;
    if (P.w) boss?.read(P.w);
    const L = cleanLook(P.l), key = L.join();
    let o = others.get(q.peer);
    if (!o) {
      if (others.size > 23) return;
      o = { x: v[0], y: v[1], z: v[2], a: v[3], sp: 0, low: 0, seq: -1, name: '', at: 0, loud: 0 };
      others.set(q.peer, o);
    }
    if (o.key !== key) {
      o.hero?.free();
      o.key = key;
      o.hero = makeHero(T, L);
      o.hero.obj.traverse((m) => {
        m.frustumCulled = true;
      });
      scene.add(rigid(o.hero.obj));
    }
    const nm = nick(P.n);
    if (nm !== o.name) {
      o.name = nm;
      label(o);
    }
    o.j = num(P.j, 0, 1e14) ?? 0;
    {
      const n = performance.now(), B = o.buf ||= [], l = B.at(-1);
      if (!l || l.v.some((q, i) => q !== v[i])) {
        if (l && n - l.t > 260) B.push({ t: n - 105, v: l.v });
        B.push({ t: n, v });
        if (B.length > 12) B.shift();
      }
    }
    o.v = v;
    if (!P.e && o.ev === undefined) o.ev = 0;
    if (Array.isArray(P.e) && P.e.length < 13) {
      const e = P.e.map((k) => num(k, -1e7, 1e7));
      if (!e.includes(null) && e[0] !== o.ev) {
        if (
          o.ev !== undefined &&
          (![1, 2, 4, 6, 7, 9].includes(e[1]) ||
            (Math.hypot(e[3] - v[0], e[5] - v[2]) < 8 &&
              (e[1] === 9 || Math.hypot(e[6] || 0, e[7] || 0, e[8] || 0) < 30)))
        ) onEvent?.(e.slice(1), o);
        o.ev = e[0];
      }
    }
    if (Array.isArray(P.a)) hear(o, P.a);
  };
  function hear(o, a) {
    const last = num(a[0], 0, 1e15);
    if (last === null || !ctx) return;
    const F = a.slice(1, 1 + KEEP), first = last - F.length + 1;
    if (o.seq < 0 || last < o.seq - 50) o.seq = last - 2;
    if (last <= o.seq) return;
    if (!o.out) { // как рация: громкость от расстояния не зависит, тихих подтягиваем, громких придерживаем
      const g = ctx.createGain(),
        c = ctx.createDynamicsCompressor(),
        m = ctx.createGain(),
        p = ctx.createStereoPanner?.();
      g.gain.value = 2.2;
      c.threshold.value = -30;
      c.knee.value = 14;
      c.ratio.value = 5;
      c.attack.value = 0.004;
      c.release.value = 0.2;
      m.gain.value = 1.25 * vox;
      o.vol = m;
      g.connect(c).connect(m);
      if (p) m.connect(p).connect(ctx.destination);
      else m.connect(ctx.destination);
      o.pan = p || null;
      o.out = g;
      o.end = p || m;
    }
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
    if (o.at < ctx.currentTime + 0.01) o.at = ctx.currentTime + 0.2;
    F.forEach((b, i) => {
      if (first + i <= o.seq || typeof b !== 'string' || b.length > 420) return;
      let s;
      try {
        s = unpack(b);
      } catch {
        return;
      }
      if (!s) return;
      const B = ctx.createBuffer(1, N, RATE), src = ctx.createBufferSource();
      B.copyToChannel(s, 0);
      src.buffer = B;
      src.connect(o.out);
      src.start(o.at);
      o.at += N / RATE;
      o.loud = 1;
      net.heard++;
    });
    o.seq = last;
    if (o.at > ctx.currentTime + 0.9) o.at = ctx.currentTime + 0.25;
  }
  // показываем чужих с задержкой 0,17 с и ведём ровно между двумя посылками, без рывков
  const past = (o) => {
    const B = o.buf, T = performance.now() - 170;
    if (!B?.length) return o.v;
    let i = B.length - 1;
    while (i > 0 && B[i].t > T) i--;
    const A = B[i], C = B[i + 1];
    if (!C || A.t > T) return A.v;
    const k = clamp((T - A.t) / (C.t - A.t || 1), 0, 1), q = [...C.v];
    if (Math.hypot(C.v[0] - A.v[0], C.v[2] - A.v[2]) > 9) return k < 1 ? A.v : C.v;
    for (const n of [0, 1, 2, 6]) q[n] = A.v[n] + (C.v[n] - A.v[n]) * k;
    q[3] = A.v[3] + Math.atan2(Math.sin(C.v[3] - A.v[3]), Math.cos(C.v[3] - A.v[3])) * k;
    return q;
  };
  const count = () => onCount(room && (!relay || relay.up) ? others.size + 1 : 0);
  async function toggleMic() {
    if (mic) {
      mic.stream.getTracks().forEach((t) => t.stop());
      mic.node.disconnect();
      mic.src.disconnect();
      mic = null;
      frames = [];
      room?.presence({ a: null }).catch(() => {});
      onMic(false);
      return;
    }
    if (!room) {
      say('голос работает, когда ты онлайн');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      wake();
      const src = ctx.createMediaStreamSource(stream),
        node = ctx.createScriptProcessor(1024, 1, 1),
        lp = ctx.createBiquadFilter(),
        k = ctx.sampleRate / RATE,
        buf = new Float32Array(N),
        st = { p: 0, i: 0 };
      let fill = 0, pos = 0, prev = 0, hush = 0.004, pre = [];
      lp.type = 'lowpass';
      lp.frequency.value = 5200;
      node.onaudioprocess = (e) => {
        const d = e.inputBuffer.getChannelData(0);
        while (pos < d.length) {
          const i = Math.floor(pos), a = i ? d[i - 1] : prev;
          buf[fill++] = a + (d[i] - a) * (pos - i);
          pos += k;
          if (fill === N) {
            fill = 0;
            let s = 0;
            for (const x of buf) s += x * x;
            s = Math.sqrt(s / N);
            hush = s < hush ? s : Math.min(0.02, hush * 1.004 + 1e-6);
            const b = pack(buf, st), was = talk;
            if (s > Math.max(0.0035, hush * 1.7)) talk = 18;
            else if (talk) talk--;
            if (talk) {
              const L = was ? [b] : [...pre, b];
              pre.length = 0;
              frames.push(...L);
              while (frames.length > KEEP) frames.shift();
              seq += L.length;
              push(true);
            } else {
              pre.push(b);
              if (pre.length > 3) pre.shift();
            }
          }
        }
        pos -= d.length;
        prev = d[d.length - 1];
      };
      const mute = ctx.createGain();
      mute.gain.value = 0;
      src.connect(lp).connect(node);
      node.connect(mute).connect(ctx.destination);
      mic = { stream, node, src };
      seq = Date.now();
      onMic(true);
      say('тебя слышат все в районе');
    } catch (e) {
      onMic(false);
      say(e?.name === 'NotFoundError' ? 'микрофон не найден' : 'микрофон не разрешён');
    }
  }
  // телефон глушит звук после звонка или блокировки: будим при первом касании
  for (const k of ['pointerdown', 'touchend', 'keydown']) {
    addEventListener(k, () => {
      if (ctx && ctx.state !== 'running') ctx.resume().catch(() => {});
    }, { capture: true, passive: true });
  }
  const wake = () => {
    try {
      ctx ||= new AudioContext();
      ctx.resume();
    } catch { /* без звука */ }
  };
  const push = (voice) => {
    if (!room) return;
    const m = me(),
      g = [
        +m.x.toFixed(2),
        +m.y.toFixed(2),
        +m.z.toFixed(2),
        +m.a.toFixed(2),
        (m.low > 0.5 ? 1 : 0) | (m.air ? 2 : 0) | (m.fly ? 4 : 0) | (m.down ? 8 : 0),
        m.ride,
        +m.st.toFixed(2),
      ],
      key = g.join() + m.look + m.name;
    if (!voice && key === lastKey) return;
    lastKey = key;
    sent = performance.now();
    room.presence({
      g,
      l: m.look,
      j: born,
      n: nick(m.name),
      ...(ev ? { e: ev } : {}),
      ...(voice ? { a: [seq, ...frames] } : {}),
      w: voice ? null : boss?.order || null,
    }).catch((e) => {
      net.err = e?.code || String(e);
    });
  };
  const net = {
    others,
    live: () => true,
    heard: 0,
    wake,
    setVox(v) {
      vox = v;
      for (const o of others.values()) if (o.vol) o.vol.gain.value = 1.25 * v;
    },
    poke() {
      lastKey = '';
      push(false);
    },
    tag: born % 1e6,
    byTag: (k) => [...others.values()].find((o) => (o.j || 0) % 1e6 === k),
    event(a) {
      ev = [++evN, ...a.map((k) => +k.toFixed(2))];
      lastKey = '';
      push(false);
    },
    toggleMic,
    get relay() {
      return relay;
    },
    get online() {
      return !!room;
    },
    get mic() {
      return !!mic;
    },
    get talking() {
      let m = 0;
      for (const o of others.values()) m = Math.max(m, o.loud);
      return m;
    },
    taken: () => [...others.values()].filter((o) => o.j < born).map((o) => +o.key.split(',')[0]),
    update(dt, t, cam, dir) {
      if (room && performance.now() - sent > 80) push(false);
      for (const o of others.values()) {
        const [x, y, z, a, f, r, st] = past(o),
          far = Math.hypot(x - o.x, y - o.y, z - o.z) > 9,
          k = far ? 1 : Math.min(1, dt * 22),
          ox = o.x,
          oz = o.z;
        o.x += (x - o.x) * k;
        o.y += (y - o.y) * k;
        o.z += (z - o.z) * k;
        const da = a - o.a;
        o.a += Math.atan2(Math.sin(da), Math.cos(da)) * Math.min(1, dt * 12);
        const sp = far ? 0 : Math.hypot(o.x - ox, o.z - oz) / Math.max(dt, 1e-3);
        o.sp += (sp - o.sp) * Math.min(1, dt * 8);
        o.low += ((f & 1) - o.low) * Math.min(1, dt * 10);
        const no = Math.round(r), seat = no > 99 ? Math.floor(no / 100) : 0, veh = life.vehAt(no < 0 ? -1 : no % 100);
        if (o.veh !== veh || o.seat !== seat) unseat(o);
        o.veh = veh;
        o.seat = seat;
        if (seat && veh?.car) {
          (veh.pax ||= [])[seat] = o;
          if (!veh.K) autos.promote(veh);
        }
        const H = o.hero.obj;
        if (!o.rag) {
          H.position.set(o.x, o.y, o.z);
          H.rotation.y = o.a;
        }
        const cd = Math.hypot(cam.x - o.x, cam.z - o.z);
        H.visible = cd < 170 && (cd > 1.6 || net.live()) && Math.abs(cam.y - o.y) < 45;
        o.hero.viewDistance = H.visible ? cd : Infinity;
        if (seat && veh) { /* пассажира ставим ниже, когда машина уже на месте */ }
        else if (veh?.car && (life.ride !== veh || life.seat)) {
          veh.by = o;
          const fw = ((o.x - ox) * Math.sin(o.a) + (o.z - oz) * Math.cos(o.a)) / Math.max(dt, 1e-3);
          autos.ghost(veh, o.x, o.y, o.z, o.a, st, dt, far ? 0 : clamp(fw, -40, 40));
        } else if (veh && life.ride !== veh) {
          veh.by = o;
          veh.a = o.a;
          veh.st = st;
          if (veh.pose) veh.pose(o.x, o.y, o.z, o.a, st);
          else {
            veh.g.position.set(o.x, o.y, o.z);
            veh.g.rotation.set(0, o.a, st * 0.2);
            const q = (o.sp * dt) / veh.R;
            veh.fw.rotation.x += q;
            veh.rw.rotation.x += q;
            if (veh.cr) veh.cr.rotation.x += q * 0.42;
            veh.f.rotation.y = -st * 0.35;
          }
        }
        // вырубили: падает по-настоящему, потом поднимается
        const lay = !!(f & 8) && !veh && life.rag;
        if (lay && !o.fell && !o.rag) {
          o.rag = life.rag.begin(o.hero.rig, (o.px || 0) * 3.5, 1.6, (o.pz || 0) * 3.5, 'punch');
          o.px = o.pz = 0;
        }
        o.fell = lay;
        if (o.rag) {
          const q = o.rag;
          life.rag.step(q, dt);
          if (!lay && q.up < 0) life.rag.rise(q);
          if (q.up >= 0 && (q.gone = (q.gone || 0) + dt) > 1.5) {
            o.rag = null;
            for (
              const l of [
                ...o.hero.rig.arms,
                ...o.hero.rig.el,
                ...o.hero.rig.l,
                ...o.hero.rig.kn,
                o.hero.rig.head,
                o.hero.rig.body,
              ]
            ) l.rotation.set(0, 0, 0);
            H.rotation.set(0, o.a, 0);
          }
        }
        if (!seat && !o.rag) o.hero.update(dt, veh ? 0 : o.sp, t, o.low, !!(f & 6), veh);
        o.loud *= Math.exp(-dt * 5);
        if (o.tag) {
          o.tag.position.set(o.x, o.y + 2.12 - o.low * 0.4, o.z);
          const s = 1 + o.loud * 0.18;
          o.tag.scale.set(1.5 * s, 0.28 * s, 1);
          o.tag.visible = H.visible;
        }
        if (o.pan) {
          const X = o.x - cam.x, Z = o.z - cam.z, D = Math.hypot(X, Z) || 1, near = clamp(1 - (D - 4) / 26, 0, 1);
          o.pan.pan.value = clamp((X * -dir.z + Z * dir.x) / D, -1, 1) * 0.4 * near * Math.min(1, D / 2);
        } // рядом чуть слышно, с какой стороны
      }
      for (const o of others.values()) {
        if (o.seat && o.veh?.car) {
          const V = o.veh, H = o.hero.obj;
          o.x = V.pos.x;
          o.y = V.pos.y;
          o.z = V.pos.z;
          o.a = V.a;
          H.position.copy(V.pos);
          H.rotation.y = V.a;
          o.hero.update(dt, 0, t, 0, false, { car: true, pas: o.seat, K: autos.seatK(V, o.seat), a: V.a, st: 0 });
        } else if (o.seat) o.hero.update(dt, 0, t, 0, false, null);
      }
    },
  };
  (async () => {
    const own = new URLSearchParams(location.search).get('k');
    try {
      room = own ? null : (await globalThis.claude?.use?.('room')) || null;
    } catch {
      room = null;
    }
    const inFrame = !/(^|\.)github\.io$|^localhost$|^127\.|^$/.test(location.hostname);
    if (!room && !inFrame && NET.relay) {
      try {
        room = await makeRelay({ ...NET.relay, name: own ? 'my-' + own.slice(0, 40) : NET.relay.name });
        if (room) {
          relay = room;
          relay.onLine = () => count();
        }
      } catch {
        room = null;
      }
    }
    count();
    if (!room) return;
    const off = () => {
      room = null;
      [...others.keys()].forEach(drop);
      if (mic) toggleMic();
      count();
    };
    room.onPeers((c) => {
      for (const q of c.left) drop(q.peer);
      for (const q of c.peers) read(q);
      const live = new Set(c.peers.map((q) => q.peer));
      for (const id of [...others.keys()]) if (!live.has(id)) drop(id);
      count();
      net.onRoster?.();
    }, off);
    push(false);
  })();
  return net;
}
