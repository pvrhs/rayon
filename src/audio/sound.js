import { S } from '../core/seasons.js';

// Весь звук синтезируется на месте, чужих файлов нет. Включается только по желанию.
// голоса зверей: [частота в начале, в середине, в конце, длина, громкость, задержка, волна, гласная, резкость]
const ZOO = {
  meow: (q) => [[520 + q * 90, 780 + q * 160, 430, 0.5 + q * 0.35, 0.55, 0, 'sawtooth', 1500, 2.4]],
  yowl: (
    q,
  ) => [[900, 1250 + q * 200, 620, 0.42, 1.1, 0, 'sawtooth', 2100, 1.6], [
    1100,
    980,
    500,
    0.35,
    0.8,
    0.3,
    'sawtooth',
    1900,
    2,
  ]],
  purr: () => Array.from({ length: 26 }, (_, i) => [54, 50, 46, 0.045, 0.5, i * 0.062, 'sawtooth', 260, 1]),
  bark: (q) =>
    [0, 0.26, 0.6].slice(0, 2 + (q > 0.5)).map((
      w,
    ) => [310 + q * 60, 430 + q * 50, 190, 0.13, 1.5, w, 'sawtooth', 900, 1.2]),
  yelp: (q) =>
    [0, 0.17, 0.33, 0.52].map((
      w,
      i,
    ) => [900 - i * 60, 1300 - i * 110 + q * 100, 620, 0.12, 0.9, w, 'triangle', 1500, 1]),
  growl: () => Array.from({ length: 12 }, (_, i) => [92, 104, 80, 0.06, 1, i * 0.055, 'sawtooth', 420, 1]),
  pant: () => Array.from({ length: 8 }, (_, i) => [190, 150, 120, 0.09, 0.14, i * 0.17, 'sawtooth', 1700, 0.7]),
  caw: (q) => [0, 0.34].slice(0, 1 + (q > 0.4)).map((w) => [560, 640, 450, 0.26, 0.8, w, 'sawtooth', 1500, 1.4]),
};
export function makeAudio(carPos) {
  let tp = null, c, out, on = false, motor, fireG = null, sirs = [], rol = null, nextCaw = 2, nextDrip = 0, muff;
  const noise = (sec, brown) => {
    const b = c.createBuffer(1, c.sampleRate * sec, c.sampleRate), d = b.getChannelData(0);
    let l = 0;
    for (let i = 0; i < d.length; i++) {
      const w = Math.random() * 2 - 1;
      l = brown ? (l + 0.02 * w) / 1.02 : w;
      d[i] = brown ? l * 3.4 : l;
    }
    return b;
  };
  const loop = (b, f, q, type, g, dst) => {
    const s = c.createBufferSource(), F = c.createBiquadFilter(), G = c.createGain();
    s.buffer = b;
    s.loop = true;
    F.type = type;
    F.frequency.value = f;
    F.Q.value = q;
    G.gain.value = g;
    s.connect(F).connect(G).connect(dst);
    s.start();
    return { F, G };
  };
  const lfo = (p, f, a) => {
    const o = c.createOscillator(), g = c.createGain();
    o.frequency.value = f;
    g.gain.value = a;
    o.connect(g).connect(p);
    o.start();
  };
  const pan = (x, y, z, ref = 3) => {
    const p = c.createPanner();
    p.panningModel = 'HRTF';
    p.distanceModel = 'inverse';
    p.refDistance = ref;
    p.rolloffFactor = 1.3;
    p.positionX.value = x;
    p.positionY.value = y;
    p.positionZ.value = z;
    p.connect(muff);
    return p;
  };
  let top, song;
  const vol = { fx: 1, mus: 1 };
  const lorry = [];
  let white,
    gloom = null,
    gale = null,
    wet = null,
    rainOn = 0,
    nextGust = 0,
    nextBird = 0,
    nextYard = 6,
    cricket = null,
    inn = 0;
  function init() {
    c = new AudioContext();
    top = c.createGain();
    top.gain.value = 0;
    top.connect(c.destination);
    out = c.createGain();
    out.gain.value = vol.fx;
    out.connect(top);
    song = c.createGain();
    song.gain.value = vol.mus;
    song.connect(top);
    muff = c.createBiquadFilter();
    muff.type = 'lowpass';
    muff.frequency.value = 18000;
    muff.connect(out);
    white = noise(3, false);
    const br = noise(6, true);
    // ветер только порывами: между ними тишина. Дождь из отдельных капель, а не из шипения
    gale = loop(br, 300, 0.4, 'lowpass', 0, muff);
    gale.w = loop(br, 520, 5, 'bandpass', 0, muff);
    {
      const n = c.sampleRate * 7, B = c.createBuffer(2, n, c.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const d = B.getChannelData(ch);
        for (let i = 0; i < 520; i++) {
          const at = Math.floor(Math.random() * n),
            f = 700 + Math.random() ** 2 * 3600,
            v = 0.03 + Math.random() ** 4 * 0.5,
            L = Math.floor(c.sampleRate * (0.006 + Math.random() * 0.02));
          for (let k = 0; k < L; k++) {
            d[(at + k) % n] += Math.sin((k / c.sampleRate) * f * 6.2832 * (1 + (k / L) * 0.35)) * v *
              Math.min(1, k / 14) * Math.exp((-5 * k) / L);
          }
        }
      }
      wet = loop(B, 4200, 0.3, 'lowpass', 0, muff);
    }
    motor = pan(carPos.x, 0.6, carPos.z, 1.5);
    motor.distanceModel = 'linear';
    motor.maxDistance = 7;
    motor.rolloffFactor = 1; // слышно только у самой машины
    const g = c.createGain(), ws = c.createWaveShaper(), lp = c.createBiquadFilter(), cv = new Float32Array(257);
    for (let i = 0; i < 257; i++) cv[i] = Math.tanh((i / 128 - 1) * 2.6);
    ws.curve = cv;
    lp.type = 'lowpass';
    lp.frequency.value = 170;
    g.gain.value = 0.03;
    for (const [f, a, t] of [[27, 0.6, 'sawtooth'], [54.3, 0.35, 'sawtooth'], [81, 0.12, 'square']]) {
      const o = c.createOscillator(), k = c.createGain();
      o.type = t;
      o.frequency.value = f;
      k.gain.value = a;
      o.connect(k).connect(ws);
      lfo(o.frequency, 1.7, f * 0.018);
      lfo(o.frequency, 0.31, f * 0.02);
      o.start();
    }
    ws.connect(lp).connect(g).connect(motor);
  }
  const caw = (x, y, z) => {
    const p = pan(x, y, z, 9), n = 2 + Math.floor(Math.random() * 3), f0 = 480 + Math.random() * 130;
    let t = c.currentTime + 0.05;
    for (let i = 0; i < n; i++) {
      const o = c.createOscillator(),
        m = c.createOscillator(),
        mg = c.createGain(),
        F = c.createBiquadFilter(),
        g = c.createGain(),
        d = 0.2 + Math.random() * 0.13;
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(f0 * 0.9, t);
      o.frequency.linearRampToValueAtTime(f0 * 1.12, t + 0.05);
      o.frequency.linearRampToValueAtTime(f0 * 0.78, t + d);
      m.type = 'sawtooth';
      m.frequency.value = 72;
      mg.gain.value = 170;
      m.connect(mg).connect(o.frequency);
      F.type = 'bandpass';
      F.frequency.value = 1450;
      F.Q.value = 1.3;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.42, t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.004, t + d);
      o.connect(F).connect(g).connect(p);
      o.start(t);
      m.start(t);
      o.stop(t + d + 0.05);
      m.stop(t + d + 0.05);
      t += d + 0.09 + Math.random() * 0.1;
    }
  };
  // короткий чистый тон со скольжением: из таких собраны все птицы
  const peep = (P, t, f0, f1, d, v, type = 'sine') => {
    const o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + d);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v * 1.7, t + Math.min(0.012, d * 0.3));
    g.gain.exponentialRampToValueAtTime(0.0006, t + d);
    o.connect(g).connect(P);
    o.start(t);
    o.stop(t + d + 0.02);
  };
  const around = (cam, r0, r1, y0, y1, ref) => {
    const a = Math.random() * 6.283, d = r0 + Math.random() * (r1 - r0);
    return pan(cam.x + Math.cos(a) * d, cam.y + y0 + Math.random() * (y1 - y0), cam.z + Math.sin(a) * d, ref);
  };
  const BIRD = {
      tit(P, t) {
        const f = 4100 + Math.random() * 500, n = 3 + Math.floor(Math.random() * 3);
        for (let i = 0; i < n; i++) {
          peep(P, t, f, f * 0.985, 0.13, 0.2);
          peep(P, t + 0.17, f * 0.78, f * 0.77, 0.17, 0.2);
          t += 0.4;
        }
      },
      sparrow(P, t) {
        const n = 3 + Math.floor(Math.random() * 7);
        for (let i = 0; i < n; i++) {
          const f = 2900 + Math.random() * 900;
          peep(P, t, f, f * 1.35, 0.04, 0.16, 'triangle');
          peep(P, t + 0.04, f * 1.35, f * 0.85, 0.055, 0.16, 'triangle');
          t += 0.14 + Math.random() * 0.22;
        }
      },
      finch(P, t) {
        let f = 4600;
        for (let i = 0; i < 12; i++) {
          peep(P, t, f, f * 0.72, 0.05, 0.15);
          t += 0.085 - i * 0.002;
          f *= 0.955;
        }
        peep(P, t, 2300, 3700, 0.09, 0.2);
        peep(P, t + 0.1, 3600, 2100, 0.16, 0.2);
      },
      black(P, t) {
        const n = 4 + Math.floor(Math.random() * 3);
        for (let i = 0; i < n; i++) {
          const f = 1500 + Math.random() * 900, d = 0.13 + Math.random() * 0.16;
          peep(P, t, f, f * (0.8 + Math.random() * 0.45), d, 0.2);
          t += d + 0.03 + Math.random() * 0.07;
        }
        for (let i = 0; i < 5; i++) {
          peep(P, t, 5200, 3900, 0.035, 0.05);
          t += 0.05;
        }
      },
      swift(P, t) {
        peep(P, t, 5100, 4500, 0.55, 0.07, 'triangle');
        peep(P, t + 0.06, 5600, 4800, 0.5, 0.05);
      },
      pigeon(P, t) {
        for (const [w, f, d] of [[0, 330, 0.24], [0.3, 390, 0.42], [0.8, 330, 0.24]]) {
          peep(P, t + w, f, f * 0.93, d, 0.32);
          peep(P, t + w, f * 2, f * 1.86, d, 0.03);
        }
      },
    },
    SONG = {
      winter: [['tit', 'sparrow'], 14, 26],
      spring: [['tit', 'finch', 'black', 'sparrow', 'black'], 1.2, 3.6],
      summer: [['sparrow', 'finch', 'swift', 'swift', 'pigeon', 'tit'], 0.9, 3],
      autumn: [['pigeon', 'tit', 'sparrow'], 8, 13],
    };
  const dog = (P) => {
    let t = c.currentTime + 0.05;
    const n = 2 + Math.floor(Math.random() * 3), f = 270 + Math.random() * 130;
    for (let i = 0; i < n; i++) {
      const o = c.createOscillator(), F = c.createBiquadFilter(), g = c.createGain();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(f * 0.8, t);
      o.frequency.linearRampToValueAtTime(f * 1.4, t + 0.04);
      o.frequency.exponentialRampToValueAtTime(f * 0.7, t + 0.15);
      F.type = 'bandpass';
      F.frequency.value = 850;
      F.Q.value = 1.1;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.7, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.17);
      o.connect(F).connect(g).connect(P);
      o.start(t);
      o.stop(t + 0.2);
      t += 0.28 + Math.random() * 0.25;
    }
  };
  function nature(cam, t) {
    const k = S.k, [set, a, b] = SONG[k] || SONG.winter;
    if (t > nextBird) {
      nextBird = t + a + Math.random() * (b - a);
      if (!(rainOn && Math.random() < 0.7)) {
        const n = set[Math.floor(Math.random() * set.length)];
        BIRD[n](n === 'swift' ? around(cam, 10, 40, 14, 30, 14) : around(cam, 7, 32, 2, 9, 7), t + 0.05);
      }
    }
    if (t > nextGust) {
      const w = { winter: 1, autumn: 0.55, spring: 0.22, summer: 0.14 }[k],
        up = 1.6 + Math.random() * 1.8,
        hold = 0.6 + Math.random() * 2,
        v = w * (0.45 + Math.random() * 0.55);
      nextGust = t + up + hold + 5 + Math.random() * (k === 'winter' ? 7 : 14);
      for (const [G, q] of [[gale.G.gain, 0.3], [gale.w.G.gain, k === 'winter' ? 0.2 : 0.03]]) {
        G.cancelScheduledValues(t);
        G.setTargetAtTime(v * q, t, up / 2.5);
        G.setTargetAtTime(0, t + up + hold, 0.9);
      }
      const f = gale.w.F.frequency;
      f.cancelScheduledValues(t);
      f.setTargetAtTime(430 + Math.random() * 330, t, up / 2);
      f.setTargetAtTime(330, t + up + hold, 1);
    }
    if (t > nextYard) {
      nextYard = t + 22 + Math.random() * 45;
      dog(around(cam, 45, 90, 0, 2, 10));
    }
    wet.G.gain.setTargetAtTime(rainOn * (inn ? 0.25 : 0.5), t, 0.6);
    if (k === 'summer' && !cricket) {
      const o = c.createOscillator(), g = c.createGain(), G = c.createGain();
      o.frequency.value = 4350;
      g.gain.value = 0;
      G.gain.value = 0;
      o.connect(g).connect(G).connect(muff);
      o.start();
      cricket = { g, G, n: 0 };
    }
    if (cricket) {
      cricket.G.gain.setTargetAtTime(k === 'summer' ? 0.018 : 0, t, 1);
      if (k === 'summer' && t > cricket.n - 0.4) {
        let q = Math.max(t + 0.05, cricket.n);
        for (let i = 0; i < 3; i++) {
          cricket.g.gain.setValueAtTime(0, q);
          cricket.g.gain.linearRampToValueAtTime(1, q + 0.012);
          cricket.g.gain.linearRampToValueAtTime(0, q + 0.034);
          q += 0.045;
        }
        cricket.n = q + 0.55 + Math.random() * 1.6;
      }
    }
  }
  return {
    rain(v) {
      rainOn = v;
    },
    // кто-то говорит: игра и музыка тише, чтобы было слышно
    duck(k) {
      if (!c || !on || Math.abs(k - (this.dk || 0)) < 0.05) return;
      this.dk = k;
      top.gain.setTargetAtTime(0.8 * (1 - 0.6 * k), c.currentTime, k > 0.5 ? 0.08 : 0.5);
    },
    get tap() {
      return { c, out: top, song };
    },
    vol,
    // k: 'fx' звуки игры, 'mus' музыка; v от 0 до 1
    setVol(k, v) {
      vol[k] = v;
      const g = k === 'mus' ? song : out;
      if (g) g.gain.setTargetAtTime(v, c.currentTime, 0.04);
    },
    get on() {
      return on;
    },
    toggle(v = !on) {
      on = v;
      if (on && !c) init();
      if (c) {
        if (on) c.resume();
        this.dk = 0;
        top.gain.setTargetAtTime(on ? 0.8 : 0, c.currentTime, 0.25);
      }
      return on;
    },
    step(run, hard) {
      if (!on) return;
      const t = c.currentTime;
      for (let i = 0; i < (hard ? 1 : 4); i++) {
        const s = c.createBufferSource(),
          F = c.createBiquadFilter(),
          g = c.createGain(),
          a = t + i * 0.026 + Math.random() * 0.012,
          d = hard ? 0.075 : 0.05 + Math.random() * 0.05;
        s.buffer = white;
        F.type = 'bandpass';
        F.frequency.value = hard ? 340 + Math.random() * 160 : 1300 + Math.random() * 1700;
        F.Q.value = hard ? 1.2 : 0.9;
        g.gain.setValueAtTime((run ? 0.15 : 0.085) * (hard ? 1.5 : 1), a);
        g.gain.exponentialRampToValueAtTime(0.0008, a + d);
        s.connect(F).connect(g).connect(out);
        s.start(a, Math.random() * 2, d + 0.05);
      }
    },
    // стекло, железо, глухой удар
    hit(kind, at, k = 5) {
      if (!on) return;
      const t = c.currentTime,
        P = pan(at.x, (at.y || 0) + 0.6, at.z, kind === 'shot' || kind === 'ak' ? 13 : 5),
        nz = (f, q, type, g0, d, w = 0) => {
          const s = c.createBufferSource(), F = c.createBiquadFilter(), g = c.createGain();
          s.buffer = white;
          F.type = type;
          F.frequency.value = f;
          F.Q.value = q;
          g.gain.setValueAtTime(g0, t + w);
          g.gain.exponentialRampToValueAtTime(0.001, t + w + d);
          s.connect(F).connect(g).connect(P);
          s.start(t + w, Math.random() * 2, d + 0.05);
        },
        ping = (f, g0, d, w = 0, type = 'sine') => {
          const o = c.createOscillator(), g = c.createGain();
          o.type = type;
          o.frequency.setValueAtTime(f, t + w);
          if (type !== 'sine') o.frequency.exponentialRampToValueAtTime(f * 0.6, t + w + d);
          g.gain.setValueAtTime(g0, t + w);
          g.gain.exponentialRampToValueAtTime(0.001, t + w + d);
          o.connect(g).connect(P);
          o.start(t + w);
          o.stop(t + w + d + 0.02);
        };
      if (kind === 'glass') {
        nz(4200, 0.7, 'highpass', 0.9, 0.16);
        nz(2600, 1.5, 'bandpass', 0.5, 0.3, 0.02);
        for (let i = 0; i < 14; i++) {
          ping(
            2400 + Math.random() * 5200,
            0.1 * Math.random() + 0.03,
            0.06 + Math.random() * 0.14,
            0.03 + Math.random() * 0.45,
          );
        }
      } else if (kind === 'crash') {
        const v = Math.min(1, 0.25 + k * 0.07);
        nz(300, 0.6, 'lowpass', 1.6 * v, 0.4);
        nz(1500, 0.9, 'bandpass', 0.7 * v, 0.22);
        ping(72, 0.9 * v, 0.3, 0, 'triangle');
        for (const f of [410, 655, 1130]) ping(f * (0.9 + Math.random() * 0.2), 0.1 * v, 0.35, 0, 'triangle');
      } else if (kind === 'pee') nz(2100 + Math.random() * 900, 1.4, 'bandpass', 0.16, 0.1);
      else if (kind === 'zip') { for (let i = 0; i < 9; i++) nz(2600 + i * 260, 3, 'bandpass', 0.3, 0.018, i * 0.017); }
      else if (kind === 'munch') {
        for (const w of [0, 0.2, 0.42]) {
          nz(1500, 1.2, 'bandpass', 0.4, 0.06, w);
          nz(3200, 1, 'highpass', 0.14, 0.04, w + 0.03);
        }
      } else if (kind === 'rustle') {
        for (let i = 0; i < 7; i++) {
          nz(1400 + Math.random() * 3200, 0.9, 'bandpass', 0.3, 0.07, i * 0.07 + Math.random() * 0.04);
        }
      } else if (kind === 'craft') {
        nz(3800, 1.4, 'bandpass', 0.35, 0.22);
        nz(900, 2, 'bandpass', 0.5, 0.05, 0.26);
        ping(1250, 0.12, 0.09, 0.32, 'triangle');
        ping(1870, 0.1, 0.14, 0.4, 'triangle');
      } else if (kind === 'swing') nz(620, 1.2, 'bandpass', 0.22, 0.13);
      else if (kind === 'match') {
        nz(3600, 0.8, 'highpass', 0.4, 0.09);
        nz(1900, 0.7, 'bandpass', 0.3, 0.5, 0.07);
      } else if (kind === 'spit') {
        nz(2300, 0.9, 'bandpass', 0.5, 0.07);
        nz(5200, 0.7, 'highpass', 0.35, 0.05, 0.05);
      } else if (kind === 'hork') {
        nz(520, 3.5, 'bandpass', 0.8, 0.3);
        nz(900, 5, 'bandpass', 0.5, 0.22, 0.05);
      } else if (kind === 'splat') nz(1100, 1, 'bandpass', 0.35, 0.05);
      else if (kind === 'boom') {
        nz(240, 0.4, 'lowpass', 3.2, 0.7);
        nz(2600, 0.5, 'highpass', 1.2, 0.09);
        ping(64, 1.8, 0.5, 0, 'triangle');
        nz(700, 0.5, 'lowpass', 0.7, 1.3, 0.08);
      } else if (kind === 'bigboom') {
        nz(110, 0.5, 'lowpass', 7, 2.4);
        nz(420, 0.4, 'lowpass', 4, 1.1, 0.02);
        nz(3000, 0.5, 'highpass', 2, 0.12);
        ping(46, 3, 1.1, 0, 'triangle');
        ping(31, 2.4, 1.6, 0.03, 'sine');
        nz(260, 0.5, 'lowpass', 1.6, 3.4, 0.35);
        for (let i = 0; i < 16; i++) {
          nz(1200 + Math.random() * 3000, 2, 'bandpass', 0.25, 0.09, 0.5 + Math.random() * 1.8);
          ping(500 + Math.random() * 1600, 0.09, 0.22, 0.6 + Math.random() * 1.5, 'triangle');
        }
      } else if (kind === 'shot') {
        nz(1700, 0.5, 'highpass', 1.5, 0.05);
        nz(820, 0.6, 'lowpass', 2.4, 0.13);
        ping(150, 1.2, 0.09, 0, 'triangle');
        nz(520, 0.5, 'lowpass', 0.4, 0.75, 0.05);
      } else if (kind === 'ak') {
        const v = 0.9 + Math.random() * 0.2;
        nz(1300 * v, 0.5, 'highpass', 1.5, 0.045);
        nz(560 * v, 0.6, 'lowpass', 3, 0.12);
        ping(105 * v, 1.5, 0.1, 0, 'triangle');
        nz(2900, 2.5, 'bandpass', 0.35, 0.03, 0.045);
        nz(380, 0.5, 'lowpass', 0.4, 0.6, 0.05);
      } else if (kind === 'dry') {
        nz(3400, 2, 'bandpass', 0.6, 0.025);
        ping(1900, 0.08, 0.04, 0, 'triangle');
      } else if (kind === 'load') {
        nz(2300, 2, 'bandpass', 0.6, 0.04);
        ping(900, 0.12, 0.05, 0, 'triangle');
        nz(1700, 2, 'bandpass', 0.8, 0.05, 0.42);
        nz(3000, 2, 'bandpass', 0.9, 0.05, 0.8);
        ping(1300, 0.12, 0.06, 0.84, 'triangle');
      } else if (kind === 'chip') {
        nz(3100, 1.1, 'bandpass', 0.6, 0.05);
        if (Math.random() < 0.35) ping(2100 + Math.random() * 900, 0.1, 0.35, 0.01);
      } else if (kind === 'whiz') {
        nz(2500, 6, 'bandpass', 0.9, 0.11);
        nz(5200, 3, 'bandpass', 0.4, 0.05);
      } else if (kind === 'flesh') {
        nz(480, 0.9, 'lowpass', 1.6, 0.09);
        nz(1500, 1.2, 'bandpass', 0.5, 0.04);
      } else if (kind === 'whoosh') {
        nz(4200, 0.7, 'highpass', 0.8, 0.15);
        for (let i = 0; i < 10; i++) ping(2400 + Math.random() * 5200, 0.08, 0.1, 0.02 + Math.random() * 0.3);
        nz(380, 0.5, 'lowpass', 2.6, 0.85, 0.04);
        nz(900, 0.6, 'bandpass', 0.8, 0.6, 0.06);
      } else if (kind === 'bat') {
        nz(520, 1.4, 'bandpass', 1.1, 0.12);
        ping(190, 0.7, 0.2, 0, 'triangle');
        ping(840, 0.18, 0.4, 0, 'triangle');
      } else if (kind === 'stab') {
        nz(1500, 1.2, 'bandpass', 0.7, 0.05);
        nz(300, 0.7, 'lowpass', 1.2, 0.11, 0.02);
      } else if (kind === 'steel') {
        ping(2650, 0.2, 0.3, 0, 'triangle');
        ping(4100, 0.1, 0.18, 0.01, 'triangle');
        nz(5200, 1.2, 'highpass', 0.35, 0.06);
      } else if (kind === 'horn') { for (const f of [392, 494]) ping(f, 0.2, 0.42, 0, 'sawtooth'); }
      else if (kind === 'pass') {
        for (const [f, w] of [[294, 0], [440, 0.09], [587, 0.18], [740, 0.3]]) ping(f, 0.13, 0.7, w, 'triangle');
      } else if (kind === 'ring') {
        for (const [f, w] of [[784, 0], [988, 0.12], [1175, 0.24], [988, 0.36]]) ping(f, 0.16, 0.16, w, 'triangle');
      } else if (kind === 'tick') ping(1500, 0.07, 0.04, 0, 'triangle');
      else if (kind === 'shutter') {
        nz(3200, 1.2, 'bandpass', 0.7, 0.03);
        nz(2100, 1.2, 'bandpass', 0.6, 0.045, 0.07);
      } else if (kind === 'radio') {
        nz(1900, 1.6, 'bandpass', 0.5, 0.35);
        ping(1240, 0.12, 0.12, 0.05, 'square');
        ping(930, 0.12, 0.14, 0.2, 'square');
      } else if (kind === 'flies') {
        for (let i = 0; i < 3; i++) {
          ping(165 + Math.random() * 90, 0.022, 0.5 + Math.random() * 0.5, Math.random() * 0.4, 'sawtooth');
        }
      } else if (kind === 'fall') {
        nz(210, 0.6, 'lowpass', 1.1, 0.14);
        nz(900, 0.7, 'bandpass', 0.22, 0.1);
      } else if (kind === 'take') {
        ping(880, 0.14, 0.1);
        ping(1320, 0.14, 0.22, 0.08);
      } else if (kind === 'creak') {
        for (let i = 0; i < 7; i++) ping(310 + i * 34 + Math.random() * 40, 0.06, 0.09, i * 0.06, 'sawtooth');
        nz(700, 1.4, 'bandpass', 0.18, 0.4);
      } else if (kind === 'slam') {
        nz(260, 0.8, 'lowpass', 1.5, 0.16, 0.42);
        ping(92, 0.7, 0.24, 0.42, 'triangle');
        nz(2600, 1.4, 'bandpass', 0.35, 0.04, 0.5);
      } else if (kind in ZOO) {
        for (const [f0, f1, f2, d, v, w = 0, ty = 'sawtooth', F = 1300, Q = 3] of ZOO[kind](Math.random())) {
          const o = c.createOscillator(), B = c.createBiquadFilter(), g = c.createGain(), a = t + w;
          o.type = ty;
          o.frequency.setValueAtTime(f0, a);
          o.frequency.linearRampToValueAtTime(f1, a + d * 0.35);
          o.frequency.linearRampToValueAtTime(f2, a + d);
          B.type = 'bandpass';
          B.Q.value = Q;
          B.frequency.setValueAtTime(F * 0.7, a);
          B.frequency.linearRampToValueAtTime(F * 1.25, a + d * 0.4);
          B.frequency.linearRampToValueAtTime(F * 0.6, a + d);
          g.gain.setValueAtTime(0.0001, a);
          g.gain.linearRampToValueAtTime(v, a + d * 0.18);
          g.gain.linearRampToValueAtTime(v * 0.7, a + d * 0.6);
          g.gain.linearRampToValueAtTime(0.0001, a + d);
          o.connect(B).connect(g).connect(P);
          o.start(a);
          o.stop(a + d + 0.02);
        }
      } else if (kind === 'clink') {
        ping(2900, 0.16, 0.18);
        ping(4300, 0.08, 0.12, 0.03);
      } else {
        nz(420, 0.8, 'lowpass', 0.9, 0.12);
        ping(120, 0.6, 0.16, 0, 'triangle');
        if (kind === 'thump') ping(330, 0.12, 0.3, 0, 'triangle');
      }
    },
    // свой голос, когда у компьютера нет русского: гласные по буквам, вместо согласных выдох
    mumble(at, [tone, throat, rasp, shake], words, rate = 1) {
      if (!on) return;
      const P = pan(at.x, (at.y || 0) + 1.5, at.z, 4), end = words.length;
      const src = c.createOscillator(), breath = c.createBufferSource(), body = c.createGain(), air = c.createGain();
      const rough = c.createOscillator(), roughG = c.createGain(), mix = c.createGain();
      let t = c.currentTime + 0.05;
      const t0 = t;
      src.type = 'sawtooth';
      breath.buffer = white;
      breath.loop = true;
      rough.type = 'square'; // хрип: связки дребезжат вполовину медленнее
      rough.frequency.value = tone * 0.5;
      roughG.gain.value = tone * 0.16 * rasp;
      rough.connect(roughG).connect(src.frequency);
      body.gain.value = air.gain.value = 0;
      const F = [[7, 1], [9, 0.55], [10, 0.22]].map(([q, k]) => {
        const f = c.createBiquadFilter(), g = c.createGain();
        f.type = 'bandpass';
        f.Q.value = q;
        g.gain.value = k * 2.2;
        body.connect(f).connect(g).connect(mix);
        return f;
      });
      const hiss = c.createBiquadFilter();
      hiss.type = 'bandpass';
      hiss.Q.value = 1.4;
      breath.connect(air).connect(hiss).connect(mix);
      src.connect(body);
      mix.connect(P);
      const VOW = {
        а: [720, 1240, 2500],
        я: [650, 1500, 2550],
        о: [480, 850, 2400],
        ё: [470, 1100, 2400],
        у: [310, 680, 2300],
        ю: [320, 1100, 2300],
        э: [530, 1750, 2550],
        е: [440, 2000, 2650],
        и: [290, 2200, 2950],
        ы: [330, 1550, 2400],
      };
      const HISS = {
        с: 5600,
        з: 5200,
        ц: 5200,
        ш: 2900,
        ж: 2600,
        щ: 3600,
        ч: 3400,
        ф: 1800,
        х: 1300,
        к: 1500,
        т: 3600,
        п: 900,
      };
      for (let i = 0; i < end; i++) {
        const l = words[i].toLowerCase(), v = VOW[l], f0 = tone * (1.12 - 0.26 * (i / end));
        if (v) {
          const d = (0.085 + Math.random() * 0.05) / rate, w = 1 + Math.sin(t * 34) * shake;
          v.forEach((h, k) => F[k].frequency.setTargetAtTime(h * throat, t, 0.018));
          src.frequency.setTargetAtTime(f0 * w * (0.95 + Math.random() * 0.12), t, 0.02);
          body.gain.setTargetAtTime(0.85, t, 0.012);
          air.gain.setTargetAtTime(0.03 + rasp * 0.1, t, 0.01);
          hiss.frequency.setTargetAtTime(1500 * throat, t, 0.01);
          t += d;
        } else if (/[а-я]/.test(l) && !'ьъ'.includes(l)) {
          const h = HISS[l], d = (h ? 0.055 : 0.045) / rate;
          body.gain.setTargetAtTime(h ? 0.02 : 0.3, t, 0.008);
          air.gain.setTargetAtTime(h ? 0.32 : 0.03, t, 0.006);
          if (h) hiss.frequency.setTargetAtTime(h * throat, t, 0.004);
          else F[0].frequency.setTargetAtTime(280 * throat, t, 0.01);
          t += d;
        } else {
          body.gain.setTargetAtTime(0, t, 0.015);
          air.gain.setTargetAtTime(0, t, 0.015);
          t += (l === ' ' ? 0.05 : 0.16) / rate;
        }
      }
      body.gain.setTargetAtTime(0, t, 0.02);
      air.gain.setTargetAtTime(0, t, 0.02);
      for (const o of [src, rough, breath]) {
        o.start(t0);
        o.stop(t + 0.2);
      }
    },
    // лес: гул нарастает с глубиной
    dread(v) {
      if (!on || !c) return;
      if (!gloom) {
        if (v < 0.02) return;
        const g = c.createGain(), F = c.createBiquadFilter();
        g.gain.value = 0;
        F.type = 'lowpass';
        F.frequency.value = 210;
        for (const [f, k] of [[49, 0.5], [51.4, 0.5], [73.6, 0.22], [98.9, 0.12]]) {
          const o = c.createOscillator(), q = c.createGain(), l = c.createOscillator(), lg = c.createGain();
          o.type = 'sawtooth';
          o.frequency.value = f;
          l.frequency.value = 0.05 + f * 0.0011;
          lg.gain.value = k * 0.4;
          q.gain.value = k * 0.6;
          l.connect(lg).connect(q.gain);
          o.connect(q).connect(F);
          o.start();
          l.start();
        }
        const s = c.createBufferSource(), W = c.createBiquadFilter(), wg = c.createGain();
        s.buffer = white;
        s.loop = true;
        W.type = 'bandpass';
        W.frequency.value = 420;
        W.Q.value = 2.5;
        wg.gain.value = 0.16;
        s.connect(W).connect(wg).connect(g);
        s.start();
        F.connect(g).connect(muff);
        gloom = g;
      }
      gloom.gain.setTargetAtTime(v * 0.16, c.currentTime, 0.8);
    },
    // голоса леса
    wild(kind, at) {
      if (!on) return;
      const P = pan(at.x, (at.y || 0) + 1, at.z, kind === 'howl' ? 16 : 7), t = c.currentTime + 0.01;
      const tone = (type, pts, v, dur, cut, q = 1, vib = 0) => {
        const o = c.createOscillator(), F = c.createBiquadFilter(), g = c.createGain();
        o.type = type;
        pts.forEach(([a, f], i) =>
          i ? o.frequency.linearRampToValueAtTime(f, t + a) : o.frequency.setValueAtTime(f, t + a)
        );
        F.type = 'bandpass';
        F.frequency.value = cut;
        F.Q.value = q;
        g.gain.setValueAtTime(0.0001, t + pts[0][0]);
        g.gain.linearRampToValueAtTime(v, t + pts[0][0] + dur * 0.2);
        g.gain.setValueAtTime(v, t + pts[0][0] + dur * 0.6);
        g.gain.linearRampToValueAtTime(0.0001, t + pts[0][0] + dur);
        if (vib) {
          const l = c.createOscillator(), lg = c.createGain();
          l.frequency.value = 5.2;
          lg.gain.value = vib;
          l.connect(lg).connect(o.frequency);
          l.start(t);
          l.stop(t + pts[0][0] + dur);
        }
        o.connect(F).connect(g).connect(P);
        o.start(t + pts[0][0]);
        o.stop(t + pts[0][0] + dur + 0.05);
      };
      const air = (a, d, f, v, q = 1.2) => {
        const s = c.createBufferSource(), F = c.createBiquadFilter(), g = c.createGain();
        s.buffer = white;
        s.loop = true;
        F.type = 'bandpass';
        F.frequency.value = f;
        F.Q.value = q;
        g.gain.setValueAtTime(0.0001, t + a);
        g.gain.linearRampToValueAtTime(v, t + a + d * 0.3);
        g.gain.exponentialRampToValueAtTime(0.001, t + a + d);
        s.connect(F).connect(g).connect(P);
        s.start(t + a, Math.random());
        s.stop(t + a + d + 0.05);
      };
      if (kind === 'howl') {
        const k = 0.9 + Math.random() * 0.25;
        for (const [a, m] of [[0, 1], [0.7, 1.19]]) {
          tone(
            'triangle',
            [[a, 260 * k * m], [a + 0.5, 520 * k * m], [a + 1.9, 500 * k * m], [a + 3, 300 * k * m]],
            0.5,
            3,
            640,
            1.4,
            7,
          );
        }
      } else if (kind === 'hoot') {
        for (const [a, d] of [[0, 0.32], [0.62, 0.16], [0.84, 0.16], [1.08, 0.5]]) {
          tone('sine', [[a, 395], [a + d, 355]], 0.7, d, 380, 1, 4);
        }
      } else if (kind === 'moan') {
        const f = 82 + Math.random() * 34;
        tone('sawtooth', [[0, f], [0.5, f * 1.22], [1.3, f * 0.78]], 0.9, 1.3, 520, 3, 5);
        air(0.05, 1.2, 760, 0.16);
      } else if (kind === 'growl') {
        tone('sawtooth', [[0, 58], [0.4, 74], [0.9, 50]], 1.1, 0.9, 310, 1.2, 14);
        air(0, 0.9, 430, 0.3);
      } else if (kind === 'whisper') {
        for (let i = 0; i < 7; i++) air(i * 0.17 + Math.random() * 0.05, 0.14, 1700 + Math.random() * 3200, 0.3, 3);
      } else if (kind === 'honk') {
        tone('square', [[0, 415], [0.5, 415]], 0.5, 0.5, 900, 0.7);
        tone('square', [[0, 523], [0.5, 523]], 0.4, 0.5, 1100, 0.7);
      } else if (kind === 'flap') {
        for (let i = 0; i < 7; i++) air(i * 0.12, 0.09, 380, 0.5, 0.8);
      } else {
        air(0, 0.05, 2300, 0.8, 0.9);
        air(0.07, 0.09, 1200, 0.5, 0.9);
      }
    },
    // перед словами: дед кашляет, бабка вздыхает, алкаш икает, гопник сплёвывает
    throat(at, kind) {
      if (!on) return;
      const cough = kind === 'ded' || kind === 'nar' || kind === 'baba2',
        sigh = kind === 'baba' || kind === 'zina',
        hic = kind === 'alk';
      if (!cough && !sigh && !hic && kind !== 'gop') return;
      const P = pan(at.x, (at.y || 0) + 1.5, at.z, 4), t = c.currentTime + 0.01;
      const puff = (a, d, f0, f1, v) => {
        const s = c.createBufferSource(), F = c.createBiquadFilter(), g = c.createGain();
        s.buffer = white;
        s.loop = true;
        F.type = 'bandpass';
        F.Q.value = 1.2;
        F.frequency.setValueAtTime(f0, a);
        F.frequency.exponentialRampToValueAtTime(f1, a + d);
        g.gain.setValueAtTime(0.0001, a);
        g.gain.linearRampToValueAtTime(v, a + d * 0.2);
        g.gain.exponentialRampToValueAtTime(0.001, a + d);
        s.connect(F).connect(g).connect(P);
        s.start(a, Math.random());
        s.stop(a + d + 0.02);
      };
      if (cough) { for (const a of [0, 0.24]) puff(t + a, 0.17, 900, 420, 0.9); }
      if (sigh) puff(t, 0.5, 700, 380, 0.22);
      if (kind === 'gop') puff(t, 0.09, 3200, 1400, 0.3);
      if (hic) {
        const o = c.createOscillator(), g = c.createGain();
        o.type = 'triangle';
        o.frequency.setValueAtTime(170, t);
        o.frequency.exponentialRampToValueAtTime(420, t + 0.09);
        g.gain.setValueAtTime(0.5, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
        o.connect(g).connect(P);
        o.start(t);
        o.stop(t + 0.14);
      }
    },
    // кассетник: свой бит, без чужих песен
    tape(at) {
      if (tp) {
        clearInterval(tp);
        tp = null;
        return false;
      }
      if (!on || !c) return null;
      const P = pan(at.x, at.y, at.z, 3.2),
        T = 60 / 132 / 4,
        B = [45, 45, 41, 43],
        M = [[69, 72, 76, 72], [69, 72, 76, 79], [65, 69, 72, 69], [67, 71, 74, 71]];
      let i = 0, next = c.currentTime + 0.1;
      const hz = (m) => 440 * 2 ** ((m - 69) / 12),
        tone = (f, t, d, type, v, cut) => {
          const o = c.createOscillator(), F = c.createBiquadFilter(), g = c.createGain();
          o.type = type;
          o.frequency.value = f;
          F.type = 'lowpass';
          F.frequency.value = cut;
          g.gain.setValueAtTime(v, t);
          g.gain.exponentialRampToValueAtTime(0.001, t + d);
          o.connect(F).connect(g).connect(P);
          o.start(t);
          o.stop(t + d + 0.02);
        },
        hat = (t, v, f, d) => {
          const s = c.createBufferSource(), F = c.createBiquadFilter(), g = c.createGain();
          s.buffer = white;
          F.type = 'highpass';
          F.frequency.value = f;
          g.gain.setValueAtTime(v, t);
          g.gain.exponentialRampToValueAtTime(0.001, t + d);
          s.connect(F).connect(g).connect(P);
          s.start(t, Math.random(), d + 0.02);
        };
      tp = setInterval(() => {
        while (next < c.currentTime + 0.3) {
          const s = i % 16, bar = Math.floor(i / 16) % 4;
          if (s % 4 === 0) {
            const o = c.createOscillator(), g = c.createGain();
            o.frequency.setValueAtTime(150, next);
            o.frequency.exponentialRampToValueAtTime(42, next + 0.13);
            g.gain.setValueAtTime(0.9, next);
            g.gain.exponentialRampToValueAtTime(0.001, next + 0.2);
            o.connect(g).connect(P);
            o.start(next);
            o.stop(next + 0.22);
          }
          if (s % 4 === 2) {
            hat(next, 0.22, 7000, 0.05);
            tone(hz(B[bar]), next, 0.16, 'sawtooth', 0.4, 480);
            tone(hz(B[bar] + 12), next, 0.1, 'square', 0.12, 900);
          }
          if (s === 4 || s === 12) hat(next, 0.4, 1700, 0.13);
          if (Math.floor(i / 64) % 2 || s % 8 < 6) {
            if ([0, 3, 6, 8, 11, 14].includes(s)) {
              tone(hz(M[bar][[0, 3, 6, 8, 11, 14].indexOf(s) % 4]), next, 0.2, 'square', 0.13, 2400);
            }
          }
          i++;
          next += T;
        }
      }, 90);
      return true;
    },
    fireAt(d) {
      if (!on || !c) return;
      if (!fireG) {
        if (d > 60) return;
        const s = c.createBufferSource(), F = c.createBiquadFilter();
        s.buffer = white;
        s.loop = true;
        F.type = 'lowpass';
        F.frequency.value = 420;
        fireG = c.createGain();
        fireG.gain.value = 0;
        s.connect(F).connect(fireG).connect(out);
        s.start();
      }
      const v = d > 45 ? 0 : 0.34 / (1 + d * 0.35);
      fireG.gain.setTargetAtTime(v, c.currentTime, 0.15);
      if (v > 0.02 && Math.random() < 0.22) {
        const s = c.createBufferSource(), F = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime;
        s.buffer = white;
        F.type = 'bandpass';
        F.frequency.value = 900 + Math.random() * 2600;
        F.Q.value = 3;
        g.gain.setValueAtTime(v * (0.6 + Math.random() * 2), t);
        g.gain.exponentialRampToValueAtTime(0.0005, t + 0.03 + Math.random() * 0.04);
        s.connect(F).connect(g).connect(out);
        s.start(t, Math.random() * 2, 0.09);
      }
    },
    // сирена: вой вверх и вниз, слышно, откуда едет
    siren(v, at, t, k = 0) {
      if (!on || !c) return;
      let sir = sirs[k];
      if (!sir) {
        if (!v) return;
        const o = c.createOscillator(), g = c.createGain(), F = c.createBiquadFilter(), P = pan(at.x, 1.8, at.z, 9);
        o.type = 'square';
        F.type = 'lowpass';
        F.frequency.value = 1700;
        g.gain.value = 0;
        o.connect(F).connect(g).connect(P);
        o.start();
        sir = sirs[k] = { o, g, P };
      }
      const w = c.currentTime;
      sir.g.gain.setTargetAtTime(v ? 0.16 : 0, w, 0.15);
      if (v) {
        sir.o.frequency.setTargetAtTime(k ? (t % 1.1 < 0.55 ? 960 : 720) : 820 + Math.sin(t * 2.4) * 330, w, 0.03);
        sir.P.positionX.value = at.x;
        sir.P.positionY.value = at.y + 1.8;
        sir.P.positionZ.value = at.z;
      }
    },
    // поток: два ближайших мотора, у троллейбуса вой, у автобуса дизель
    road(k, q) {
      if (!on || !c) return;
      let m = lorry[k];
      if (!m) {
        if (!q) return;
        const o = c.createOscillator(), F = c.createBiquadFilter(), g = c.createGain(), P = pan(q.x, 1, q.z, 6);
        const s = c.createBufferSource(), W = c.createBiquadFilter(), wg = c.createGain();
        o.type = 'sawtooth';
        F.type = 'lowpass';
        F.frequency.value = 260;
        s.buffer = white;
        s.loop = true;
        W.type = 'bandpass';
        W.frequency.value = 700;
        W.Q.value = 0.5;
        g.gain.value = wg.gain.value = 0;
        o.connect(F).connect(g).connect(P);
        s.connect(W).connect(wg).connect(P);
        o.start();
        s.start();
        m = lorry[k] = { o, F, g, wg, P };
      }
      const w = c.currentTime;
      if (!q) {
        m.g.gain.setTargetAtTime(0, w, 0.3);
        m.wg.gain.setTargetAtTime(0, w, 0.3);
        return;
      }
      const t = q.kind === 'trolley', big = !!q.bus;
      m.o.frequency.setTargetAtTime(t ? 70 + q.v * 34 : big ? 34 + q.v * 5 : 42 + q.v * 6, w, 0.2);
      m.F.frequency.setTargetAtTime(t ? 900 : big ? 240 : 320, w, 0.3);
      m.g.gain.setTargetAtTime(t ? 0.02 + q.v * 0.006 : big ? 0.4 : 0.14, w, 0.2);
      m.wg.gain.setTargetAtTime(Math.min(0.3, q.v * (big ? 0.022 : 0.016)), w, 0.2);
      m.P.positionX.setTargetAtTime(q.x, w, 0.05);
      m.P.positionZ.setTargetAtTime(q.z, w, 0.05);
    },
    motorAt(x, y, z) {
      if (motor) {
        motor.positionX.value = x;
        motor.positionY.value = y;
        motor.positionZ.value = z;
      }
    },
    // колёса по асфальту
    roll(v, hard) {
      if (!on || !c) return;
      if (!rol) {
        if (!v) return;
        const s = c.createBufferSource(), F = c.createBiquadFilter(), g = c.createGain();
        s.buffer = white;
        s.loop = true;
        F.type = 'bandpass';
        F.Q.value = 0.7;
        g.gain.value = 0;
        s.connect(F).connect(g).connect(out);
        s.start();
        rol = { F, g };
      }
      const t = c.currentTime;
      rol.g.gain.setTargetAtTime(v > 0.3 ? Math.min(0.13, 0.025 + v * 0.014) * (hard ? 1 : 0.5) : 0, t, 0.05);
      rol.F.frequency.setTargetAtTime(hard ? 420 + v * 95 : 190, t, 0.08);
    },
    thud() {
      if (!on) return;
      const t = c.currentTime, o = c.createOscillator(), g = c.createGain();
      o.frequency.setValueAtTime(95, t);
      o.frequency.exponentialRampToValueAtTime(32, t + 0.25);
      g.gain.setValueAtTime(0.7, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      o.connect(g).connect(out);
      o.start(t);
      o.stop(t + 0.4);
    },
    update(cam, dir, inside, takeoff, eng = null) {
      if (!on) return;
      if (eng && !this.mp) {
        const o = c.createOscillator(), F = c.createBiquadFilter(), g = c.createGain();
        o.type = 'sawtooth';
        F.type = 'lowpass';
        F.frequency.value = 520;
        g.gain.value = 0;
        o.connect(F).connect(g).connect(muff);
        o.start();
        this.mp = { o, g, F };
      }
      if (this.mp) {
        const t = c.currentTime;
        this.mp.g.gain.setTargetAtTime(eng ? eng.g : 0, t, 0.08);
        if (eng) {
          this.mp.o.frequency.setTargetAtTime(eng.f, t, 0.07);
          this.mp.F.frequency.setTargetAtTime(eng.c, t, 0.1);
        }
      }
      const l = c.listener, t = c.currentTime;
      if (l.positionX) {
        l.positionX.value = cam.x;
        l.positionY.value = cam.y;
        l.positionZ.value = cam.z;
        l.forwardX.value = dir.x;
        l.forwardY.value = dir.y;
        l.forwardZ.value = dir.z;
      } else {
        l.setPosition(cam.x, cam.y, cam.z);
        l.setOrientation(dir.x, dir.y, dir.z, 0, 1, 0);
      }
      muff.frequency.setTargetAtTime(inside ? 520 : 18000, t, 0.2);
      if (takeoff) caw(cam.x + dir.x * 7, 4, cam.z + dir.z * 7);
      inn = inside ? 1 : 0;
      nature(cam, t);
      if (t > nextCaw) {
        nextCaw = t + ({ winter: 9, autumn: 12 }[S.k] || 40) + Math.random() * 20;
        const a = Math.random() * 6.28, d = 14 + Math.random() * 40;
        caw(cam.x + Math.cos(a) * d, 14 + Math.random() * 14, cam.z + Math.sin(a) * d);
      }
    },
  };
}
