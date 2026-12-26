const GEAR = [0, 5, 10, 16, 23, 40];
export const engine = (o) => {
  if (!o || o.kind === 'bike' || o.drive) return null;
  const v = Math.abs(o.v);
  if (!o.car) return { f: 38 + v * 8.5, c: 420 + v * 60, g: 0.07 + v * 0.004 };
  let g = 0;
  while (g < 4 && v > GEAR[g + 1]) g++;
  const k = (v - GEAR[g] * 0.7) / (GEAR[g + 1] - GEAR[g] * 0.7);
  return { f: 30 + k * 46 + g * 3, c: 230 + k * 300, g: 0.13 };
};
