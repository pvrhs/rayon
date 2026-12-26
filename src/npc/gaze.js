import { clamp, lerp, smooth } from '../core/utils.js';
export function gaze(api, f, dt, dx, dz, D, same) {
  const neighbour = f.sit && f.no === 5, face = f.head.portrait;
  f.gazeTime = (f.gazeTime || 0) + dt;
  const t = f.gazeTime, phase = f.ph + f.no * 1.63;
  const look = same && D < 5 && D > .2;
  const a = Math.atan2(dx, dz) - f.a, yaw = Math.atan2(Math.sin(a), Math.cos(a));
  const hold = look && Math.abs(yaw) < 1.9;
  const up = f.g.position.y + f.h * (f.sit ? 1.595 : 1.647);
  const pitch = clamp(Math.atan2(up - api.eye(), Math.max(D, .3)), -.62, .52);
  let y = f.sit ? (neighbour ? -.43 : .30) : f.stand ? Math.sin(phase * .21) * .3 : 0;
  let x = f.job === 'phone' && (f.stand || f.m > .5) ? .42 : .018;
  const replying = f.speech && f.speech.left > 0;
  if (hold) {
    f.stare = neighbour ? .69 : .19;
    f.focusAz = yaw;
    f.focusEl = pitch;
  } else if (f.stare > 0) f.stare -= dt;
  const focus = f.stare > 0;
  if (focus) {
    const az = f.focusAz, el = f.focusEl;
    const residual = neighbour ? -.17 : .033;
    y = clamp(az * .83 + residual, -1.02, 1.02);
    x = el * .77 + (f.sit ? .014 : 0);
    if (f.sit && f.no === 1 && replying && f.speech.text.includes('Людка')) {
      const u = 1 - f.speech.left / f.speech.duration;
      y += .50 * smooth(.28, .39, u) * smooth(.62, .49, u);
    }
  }
  // Let the two women break eye contact at different beats of the same exchange.
  if (f.sit && focus && !replying && !f.talking) {
    const distracted = smooth(.82, .99, Math.sin(t * .57 + (neighbour ? 3.4 : 0)));
    y = lerp(y, neighbour ? -.56 : .29, distracted);
    x += distracted * .12;
  }
  const sign = neighbour ? -1 : 1, k = 1 - Math.exp(-dt * (neighbour ? 3.15 : 5.7));
  f.hy += (y + .018 * Math.sin(phase * .87) - f.hy) * k;
  f.hx += (x + .014 * Math.sin(phase * 1.36) + (replying ? .038 * Math.sin(phase * 5) : 0) - f.hx) * k;
  const torso = f.body?.rotation;
  f.head.rotation.set(
    f.hx - (torso?.x || 0) * .81,
    f.hy - (torso?.y || 0) * .78,
    (f.sit ? .073 * sign : 0) + .019 * Math.sin(phase * .53) - (torso?.z || 0) * .68,
    'YXZ',
  );
  if (face) face.update(dt, t, focus ? f.focusAz - f.hy : 0, focus ? f.focusEl - f.hx : 0, D, f.speech, focus);
}

export function updateSpeech(api, all, dt, t) {
  for (const f of all) {
    if (f.speech && (f.speech.left -= dt) <= 0) f.speech = null;
    const portrait = f.head?.portrait;
    if (!portrait) continue;
    if (f.down || f.gone) {
      f.speech = null;
      portrait.face.morphTargetInfluences.fill(0);
      continue;
    }
    if (f.task || f.mood) {
      const d = Math.hypot(api.cam.x - f.g.position.x, api.cam.z - f.g.position.z);
      portrait.update(dt, t, 0, 0, d, f.speech, false);
    }
  }
}
