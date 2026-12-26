// Фоновая музыка: свои мелодии, всё играет синтезатор прямо в браузере. Гуляешь: дурашливый лаунж. Замес: злой сёрф.
const NN = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 },
  hz = (n) => 440 * Math.pow(2, (n - 69) / 12);
const note = (s) => {
  const m = /^([A-G]#?)(\d)$/.exec(s);
  return m ? NN[m[1]] + 12 * (+m[2] + 1) : null;
};
// строка по восьмым: нота, «-» тянем, «.» молчим, «|» для глаз
const line = (s) => {
  const L = [], T = s.trim().split(/[\s|]+/).filter(Boolean);
  T.forEach((q, i) => {
    const n = note(q);
    if (n === null) return;
    let k = 1;
    while (T[i + k] === '-') k++;
    L.push([i, n, k]);
  });
  L.len = T.length;
  return L;
};
const CH = {
    m7: [0, 3, 7, 10],
    7: [0, 4, 7, 10],
    M7: [0, 4, 7, 11],
    h: [0, 3, 6, 10],
    M: [0, 4, 7, 12],
    m: [0, 3, 7, 12],
    9: [0, 4, 10, 14],
  },
  chord = (s) => {
    const m = /^([A-G]#?)(.*)$/.exec(s);
    return { r: NN[m[1]], t: CH[m[2] || 'M'] };
  };
const SONGS = {
  tapki: {
    v: 0.17,
    bpm: 126,
    sw: 0.1,
    drums: 'bossa',
    bass: 'bossa',
    comp: 'bossa',
    lead: ['whistle', 'vibe'],
    ch: 'Am7 D7 GM7 CM7 F#h B7 Em7 E7'.split(' '),
    a: 'E5 - . C5 B4 A4 . C5 | D5 - - C5 A4 . F#4 . | B4 - . A4 G4 F#4 . G4 | E4 - - - . . G4 A4 | C5 - . A4 F#4 A4 . C5 | B4 - A4 G4 F#4 . D#4 . | G4 - F#4 E4 - . B4 . | G#4 - B4 D5 - - . .',
    b: 'A5 - G5 E5 . C5 . E5 | F#5 - E5 D5 . A4 . . | G5 - F#5 D5 . B4 . D5 | E5 - D5 B4 . G4 . . | A4 . C5 . E5 . D#5 E5 | D#5 - B4 . A4 . F#4 . | E4 . G4 . B4 . D5 - | E5 - - - . . . .',
  },
  sosed: {
    v: 0.32,
    bpm: 104,
    sw: 0.16,
    drums: 'polka',
    bass: 'oompa',
    comp: 'oompa',
    lead: ['reed', 'whistle'],
    ch: 'C C F C A7 D7 G7 C'.split(' '),
    a: 'E4 F4 F#4 G4 . E5 . C5 | G4 . E4 . C4 - . . | A4 A#4 B4 C5 . A4 . F4 | G4 . E4 . C4 - . . | C#5 . E5 . G5 . E5 C#5 | D5 . F#4 . A4 . D5 . | B4 C5 C#5 D5 . F4 . B4 | C5 . G4 . C4 - . .',
    b: 'G5 . G5 F#5 G5 . E5 . | C5 . E5 . G5 - . . | A5 . A5 G#5 A5 . F5 . | E5 . D5 . C5 - . . | E5 . C#5 . A4 . B4 C#5 | D5 . C5 . A4 . F#4 . | G4 . A4 . B4 . D5 F5 | E5 . D5 B4 C5 - . .',
  },
  larek: {
    v: 0.25,
    bpm: 98,
    sw: 0.12,
    drums: 'funk',
    bass: 'funk',
    comp: 'funk',
    lead: ['organ', 'vibe'],
    ch: 'E9 E9 A9 E9 G9 A9 C9 B7'.split(' '),
    a: '. . E5 . G5 E5 . D5 | B4 - . . . D5 E5 . | . . C#5 . E5 G5 . E5 | D5 B4 . G4 E4 - . . | . . D5 . F5 D5 . B4 | C#5 - . A4 . G4 . E4 | . E4 G4 . A#4 . C5 D5 | D#5 - . B4 . . . .',
    b: 'E5 E5 . D5 . B4 . D5 | E5 . G5 . E5 - . . | E5 E5 . C#5 . A4 . C#5 | B4 . D5 . E4 - . . | G5 . F5 . D5 . B4 . | A5 . G5 . E5 . C#5 . | C5 . E5 . G5 . A#5 . | B5 - - A5 F#5 D#5 B4 .',
  },
};
const RAGE = {
  zames: {
    bpm: 172,
    drums: 'surf',
    ch: 'E E F E G F E B'.split(' '),
    riff: 'E2 E2 E3 E2 E2 D3 E2 C3',
    lead:
      'E5 - F5 E5 D#5 E5 . B4 | C5 - B4 A4 G#4 - . . | F5 - G5 F5 E5 F5 . C5 | B4 - C5 B4 G#4 - . . | G5 - A5 G5 F5 G5 . D5 | F5 - E5 D5 C5 - . . | E5 F5 E5 D#5 E5 B4 C5 A4 | B4 - - - D#5 - F#5 -',
  },
  pogonya: {
    bpm: 188,
    drums: 'punk',
    ch: 'A A C D A F E E'.split(' '),
    riff: 'A2 A2 A2 C3 A2 A2 D3 D#3',
    lead:
      'A4 . C5 . D5 D#5 D5 C5 | A4 . G4 . A4 - . . | C5 . E5 . G5 F#5 G5 E5 | D5 . F5 . A5 - . . | A5 G5 E5 . C5 D5 C5 A4 | F4 . A4 . C5 - A4 . | E5 . E5 F5 E5 D5 B4 G#4 | E4 - - - . . . .',
  },
};
export function makeTunes(tap) {
  let c = null,
    bus,
    wah,
    drive,
    white,
    on = true,
    timer = null,
    cur = null,
    kind = '',
    i = 0,
    next = 0,
    rest = 0,
    order = [],
    R = 7,
    radio = 0;
  const rnd = () => ((R = (R * 16807) % 2147483647) - 1) / 2147483646,
    names = Object.keys(SONGS),
    rage = Object.keys(RAGE),
    data = {};
  for (const [k, s] of Object.entries(SONGS)) data[k] = { ...s, k, C: s.ch.map(chord), A: line(s.a), B: line(s.b) };
  for (const [k, s] of Object.entries(RAGE)) {
    data[k] = { ...s, k, C: s.ch.map(chord), L: line(s.lead), F: line(s.riff) };
  }
  function init() {
    const t = tap();
    c = t.c;
    bus = c.createGain();
    bus.gain.value = 0;
    wah = c.createBiquadFilter();
    wah.type = 'highpass';
    wah.frequency.value = 30;
    const g = c.createDynamicsCompressor();
    g.threshold.value = -20;
    g.ratio.value = 4;
    bus.connect(wah).connect(g).connect(t.song);
    drive = c.createWaveShaper();
    const V = new Float32Array(513);
    for (let k = 0; k < 513; k++) V[k] = Math.tanh((k / 256 - 1) * 9) * 0.6;
    drive.curve = V;
    const lp = c.createBiquadFilter(), dg = c.createGain();
    lp.type = 'lowpass';
    lp.frequency.value = 3100;
    dg.gain.value = 0.3;
    drive.connect(lp).connect(dg).connect(bus);
    white = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const D = white.getChannelData(0);
    for (let k = 0; k < D.length; k++) D[k] = Math.random() * 2 - 1;
  }
  const osc = (type, f, t, d, g, dst = bus, at = 0.006, rel = 0.06) => {
    const o = c.createOscillator(), G = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    G.gain.setValueAtTime(0, t);
    G.gain.linearRampToValueAtTime(g, t + at);
    G.gain.setValueAtTime(g, Math.max(t + at, t + d - rel));
    G.gain.linearRampToValueAtTime(0, t + d);
    o.connect(G).connect(dst);
    o.start(t);
    o.stop(t + d + 0.02);
    return o;
  };
  const ping = (type, f, t, d, g, dst = bus) => {
    const o = c.createOscillator(), G = c.createGain();
    o.type = type;
    o.frequency.value = f;
    G.gain.setValueAtTime(0, t);
    G.gain.linearRampToValueAtTime(g, t + 0.004);
    G.gain.exponentialRampToValueAtTime(0.0005, t + d);
    o.connect(G).connect(dst);
    o.start(t);
    o.stop(t + d + 0.02);
    return o;
  };
  const nz = (t, d, g, f, type = 'highpass', q = 0.7) => {
    const s = c.createBufferSource(), F = c.createBiquadFilter(), G = c.createGain();
    s.buffer = white;
    F.type = type;
    F.frequency.value = f;
    F.Q.value = q;
    G.gain.setValueAtTime(g, t);
    G.gain.exponentialRampToValueAtTime(0.0005, t + d);
    s.connect(F).connect(G).connect(bus);
    s.start(t, Math.random() * 0.7, d + 0.02);
  };
  const filt = (type, f0, f1, t, d, q = 1) => {
    const F = c.createBiquadFilter();
    F.type = type;
    F.Q.value = q;
    F.frequency.setValueAtTime(f0, t);
    F.frequency.exponentialRampToValueAtTime(f1, t + d);
    F.connect(bus);
    return F;
  };
  const D = {
    kick(t, g = 0.5) {
      const o = ping('sine', 120, t, 0.2, g);
      o.frequency.setValueAtTime(130, t);
      o.frequency.exponentialRampToValueAtTime(44, t + 0.09);
    },
    snare(t, g = 0.2) {
      nz(t, 0.14, g, 1700, 'bandpass', 0.6);
      ping('triangle', 190, t, 0.09, g * 0.9);
    },
    brush(t, g = 0.07) {
      nz(t, 0.16, g, 3400, 'bandpass', 0.5);
    },
    hat(t, g = 0.05, d = 0.04) {
      nz(t, d, g, 7600);
    },
    rim(t, g = 0.12) {
      ping('square', 820, t, 0.03, g * 0.4);
      nz(t, 0.02, g, 2600, 'bandpass', 3);
    },
    crash(t, g = 0.13) {
      nz(t, 1.1, g, 5200);
    },
    tom(t, f, g = 0.3) {
      const o = ping('sine', f, t, 0.2, g);
      o.frequency.exponentialRampToValueAtTime(f * 0.6, t + 0.18);
    },
  };
  const bass = (n, t, d, g = 0.24) => {
    const F = filt('lowpass', 900, 260, t, d);
    osc('sawtooth', hz(n), t, d, g * 0.6, F);
    osc('triangle', hz(n), t, d, g);
  };
  const LEAD = {
    whistle(n, t, d) {
      const o = osc('sine', hz(n + 12), t, d, 0.075, bus, 0.035, 0.08), l = c.createOscillator(), k = c.createGain();
      l.frequency.value = 5.6;
      k.gain.setValueAtTime(0, t);
      k.gain.linearRampToValueAtTime(hz(n + 12) * 0.012, t + Math.min(d, 0.3));
      l.connect(k).connect(o.frequency);
      l.start(t);
      l.stop(t + d);
      o.frequency.setValueAtTime(hz(n + 12) * 0.955, t);
      o.frequency.exponentialRampToValueAtTime(hz(n + 12), t + 0.05);
      nz(t, Math.min(d, 0.12), 0.006, hz(n + 12), 'bandpass', 6);
    },
    vibe(n, t, d) {
      const e = Math.max(0.5, d + 0.5);
      ping('sine', hz(n), t, e, 0.13);
      ping('sine', hz(n) * 4, t, e * 0.35, 0.03);
      ping('sine', hz(n) * 10, t, 0.04, 0.012);
    },
    reed(n, t, d) {
      const F = filt('lowpass', 1500, 900, t, d, 2);
      osc('square', hz(n), t, d * 0.86, 0.085, F, 0.02, 0.04);
      osc('triangle', hz(n) * 1.003, t, d * 0.86, 0.06, bus, 0.02, 0.04);
    },
    organ(n, t, d) {
      for (const [m, g] of [[1, 0.06], [2, 0.04], [3, 0.022], [4, 0.014]]) {
        osc('sine', hz(n) * m, t, d * 0.94, g, bus, 0.008, 0.03);
      }
      nz(t, 0.012, 0.02, 2600, 'bandpass', 2);
    },
  };
  const up = (b, k, lo) => {
    let n = b.r + b.t[k];
    while (n < lo) n += 12;
    return n;
  };
  function calm(S, s, t, e) { // s: восьмая от начала, e: её длина
    const bar = Math.floor(s / 8),
      q = s % 8,
      b = S.C[bar % 8],
      nb = S.C[(bar + 1) % 8],
      form = Math.floor(bar / 8),
      root = up(b, 0, 33) > 44 ? up(b, 0, 33) - 12 : up(b, 0, 33),
      fifth = root + b.t[2];
    if (S.bass === 'bossa') {
      if (q === 0) bass(root, t, e * 2.7);
      if (q === 3) bass(fifth, t, e * 0.9, 0.17);
      if (q === 4) bass(fifth, t, e * 2.7);
      if (q === 7) bass(up(nb, 0, 32) - 1, t, e * 0.9, 0.17);
    }
    if (S.bass === 'oompa') {
      if (q === 0 || q === 4) {
        const n = q ? fifth - 12 : root;
        bass(n < 31 ? n + 12 : n, t, e * 1.3, 0.3);
      }
      if (q === 6 && bar % 4 === 3) bass(up(nb, 0, 33) - 2, t, e, 0.22), bass(up(nb, 0, 33) - 1, t + e, e, 0.22);
    }
    if (S.bass === 'funk') {
      const F = [0, null, 0, 10, null, 0, 12, 10][q];
      if (F !== null) bass(root + F, t, e * (q === 0 ? 1.4 : 0.6), q === 0 ? 0.3 : 0.2);
    }
    const lows = b.t.map((_, k) => up(b, k, 55));
    if (S.comp === 'bossa' && [0, 3, 6].includes((q + (bar % 2) * 4) % 8)) {
      for (const n of lows) {
        const F = filt('lowpass', 1700, 500, t, 0.3);
        ping('triangle', hz(n), t, 0.36, 0.055, F);
      }
    }
    if (S.comp === 'oompa' && (q === 2 || q === 6)) {
      for (const n of lows.slice(0, 3)) osc('sawtooth', hz(n), t, e * 0.55, 0.03, filt('lowpass', 1300, 700, t, 0.1));
    }
    if (S.comp === 'funk' && [2, 5, 7].includes(q)) {
      for (const n of lows.slice(1)) {
        osc('sawtooth', hz(n), t, e * 0.32, 0.034, filt('bandpass', 500 + (q % 3) * 500, 2300, t, 0.09, 4));
      }
    }
    if (S.drums === 'bossa') {
      D.hat(t, q % 2 ? 0.022 : 0.034);
      if (q === 0 || q === 4) D.kick(t, 0.3);
      if (q === 3 || q === 7) D.kick(t, 0.15);
      if ([0, 3, 6, 10, 13].includes(s % 16)) D.rim(t, 0.085);
    }
    if (S.drums === 'polka') {
      if (q % 4 === 0) D.kick(t, 0.34);
      if (q % 4 === 2) D.brush(t, 0.13);
      if (q % 2) D.hat(t, 0.018);
      if (bar % 8 === 7 && q > 4) D.rim(t, 0.16);
    }
    if (S.drums === 'funk') {
      if ([0, 3, 5].includes(q)) D.kick(t, q ? 0.3 : 0.45);
      if (q === 2 || q === 6) D.snare(t, 0.17);
      D.hat(t, q % 2 ? 0.03 : 0.045, q === 7 ? 0.12 : 0.035);
      D.hat(t + e / 2, 0.014);
    }
    // форма: вступление 2 такта входит в первый круг без мелодии, потом A, B, соло, A
    const part = ['A', 'B', 'S', 'A'][form] || 'A',
      L = part === 'B' ? S.B : S.A,
      who = LEAD[S.lead[part === 'A' ? 0 : 1]],
      k = s % 64;
    if (form === 0 && bar < 0) return;
    if (part === 'S') {
      if (rnd() < (q % 2 ? 0.5 : 0.72)) {
        const T = b.t.map((_, j) => up(b, j, 64));
        let n = T[Math.floor(rnd() * T.length)] + (rnd() < 0.3 ? 12 : 0);
        if (q % 2 && rnd() < 0.35) n += rnd() < 0.5 ? 1 : -1;
        who(n, t, e * (rnd() < 0.3 ? 1.8 : 0.9));
      }
    } else for (const [at, n, d] of L) if (at === k) who(n, t, e * d);
  }
  const gtr = (n, t, d, g = 0.32) => {
    for (const [m, k] of [[0, 1], [7, 0.8], [12, 0.45]]) {
      osc('sawtooth', hz(n + m) * (1 + m * 0.0002), t, d, g * k, drive, 0.003, 0.02);
    }
  };
  function war(S, s, t, e) {
    const bar = Math.floor(s / 8),
      q = s % 8,
      b = S.C[bar % 8],
      form = Math.floor(bar / 8) % 4,
      base = S.F[0][1],
      shift = ((b.r - (base % 12) + 18) % 12) - 6,
      fill = bar % 8 === 7 && q > 3;
    for (const [at, n] of S.F) {
      if (at === q) {
        gtr(n + shift, t, e * (q % 2 ? 0.55 : 0.8), q % 4 === 0 ? 0.34 : 0.22);
        bass(n + shift, t, e * 0.85, 0.24);
      }
    }
    if (S.drums === 'surf') {
      if ([0, 3, 4].includes(q)) D.kick(t, 0.5);
      if (q === 2 || q === 6) D.snare(t, 0.25);
      if (q === 3 && bar % 2) D.snare(t, 0.12);
    } else {if (q % 2 === 0) D.kick(t, 0.5);
      else D.snare(t, 0.22);}
    D.hat(t, q % 2 ? 0.035 : 0.06);
    if (bar % 8 === 0 && q === 0) D.crash(t);
    if (fill) {
      D.tom(t, 240 - q * 18, 0.32);
      D.tom(t + e / 2, 225 - q * 18, 0.26);
    }
    if (form > 0) {
      for (const [at, n, d] of S.L) {
        if (at === s % 64) {
          const g = form === 2 ? 12 : 0;
          for (let k = 0, m = d * 2; k < m; k++) {
            const F = c.createBiquadFilter();
            F.type = 'highpass';
            F.frequency.value = 500;
            F.connect(bus);
            osc('sawtooth', hz(n + g), t + (k * e) / 2, e * 0.42, 0.1, F, 0.003, 0.02);
            osc('square', hz(n + g) * 1.005, t + (k * e) / 2, e * 0.42, 0.045, F, 0.003, 0.02);
          }
        }
      }
    }
  }
  const pick = (w) => {
    if (w === 'war') return data[rage[Math.floor(Math.random() * rage.length)]];
    if (!order.length) order = [...names].sort(() => Math.random() - 0.5);
    return data[order.shift()];
  };
  const start = (w, gap = 0) => {
    kind = w;
    cur = pick(w);
    i = 0;
    R = 1 + Math.floor(Math.random() * 1e6);
    next = c.currentTime + 0.12 + gap;
    bus.gain.cancelScheduledValues(c.currentTime);
    bus.gain.setTargetAtTime(w === 'war' ? 0.3 : cur.v, c.currentTime, 0.08);
    if (w === 'war') {
      for (let k = 0; k < 4; k++) D.snare(next + k * 0.09, 0.14 + k * 0.05);
      next += 0.36;
    }
  };
  const stop = (d = 0.15) => {
    if (!c || !cur) return;
    cur = null;
    bus.gain.cancelScheduledValues(c.currentTime);
    bus.gain.setTargetAtTime(0, c.currentTime, d);
  };
  function tick() {
    if (!cur) return;
    if (document.hidden) {
      stop(0.05);
      return;
    }
    if (next < c.currentTime - 0.4) next = c.currentTime + 0.05;
    const end = kind === 'war' ? 1e9 : 256;
    while (cur && next < c.currentTime + 0.32) {
      const e = 30 / cur.bpm, sw = (i % 2 ? cur.sw || 0 : 0) * e;
      (kind === 'war' ? war : calm)(cur, i, next + sw, e);
      next += e;
      if (++i >= end) {
        const n = up(cur.C[0], 0, 45);
        LEAD.vibe(n + 12, next, 1.2);
        D.kick(next, 0.3);
        cur = null;
        rest = c.currentTime + 9 + Math.random() * 14;
      }
    }
  }
  const T = {
    get on() {
      return on;
    },
    set on(v) {
      on = v;
      if (!v) stop();
    },
    get now() {
      return cur?.k || '';
    },
    get bus() {
      return bus;
    },
    names,
    rage,
    force(k) {
      if (!c) init();
      const w = rage.includes(k) ? 'war' : 'calm';
      start(w);
      cur = data[k];
      if (cur.v) bus.gain.setTargetAtTime(cur.v, c.currentTime, 0.05);
    },
    calmT: 0,
    // war: идёт ли замес, car: играет из магнитолы
    update(t, live, war1, car) {
      if (!on || !live) {
        if (cur) stop(0.3);
        if (timer) {
          clearInterval(timer);
          timer = null;
        }
        return;
      }
      if (!c) {
        init();
        rest = c.currentTime + 2.5;
      }
      timer ||= setInterval(tick, 90);
      if (war1) T.calmT = t + 5;
      const w = t < T.calmT;
      if (w && kind !== 'war') {
        stop(0.05);
        start('war', 0.15);
      } else if (!w && kind === 'war') {
        stop(0.5);
        kind = '';
        rest = c.currentTime + 3;
      } else if (!w && !cur && c.currentTime > rest) start('calm');
      if (car !== radio) {
        radio = car;
        wah.frequency.setTargetAtTime(car ? 260 : 30, c.currentTime, 0.1);
      }
    },
  };
  return T;
}
