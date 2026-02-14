// NaN/Infinity-safe math helpers

export function isValidNumber(v: number): boolean {
  return typeof v === 'number' && !isNaN(v) && isFinite(v);
}

export function safeNumber(v: number, fallback: number = 0): number {
  return isValidNumber(v) ? v : fallback;
}

export function lerp(a: number, b: number, t: number): number {
  // Clamp t to prevent extrapolation issues
  t = clamp(safeNumber(t, 0), 0, 1);
  a = safeNumber(a, 0);
  b = safeNumber(b, 0);
  return a + (b - a) * t;
}

export function clamp(v: number, min: number, max: number): number {
  v = safeNumber(v, min);
  min = safeNumber(min, 0);
  max = safeNumber(max, 1);
  if (min > max) [min, max] = [max, min];
  return v < min ? min : v > max ? max : v;
}

export function distance2D(x1: number, z1: number, x2: number, z2: number): number {
  x1 = safeNumber(x1, 0);
  z1 = safeNumber(z1, 0);
  x2 = safeNumber(x2, 0);
  z2 = safeNumber(z2, 0);
  const dx = x2 - x1;
  const dz = z2 - z1;
  return Math.sqrt(dx * dx + dz * dz);
}

export function angleDiff(a: number, b: number): number {
  a = safeNumber(a, 0);
  b = safeNumber(b, 0);
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function smoothDamp(current: number, target: number, smoothing: number, dt: number): number {
  current = safeNumber(current, 0);
  target = safeNumber(target, 0);
  smoothing = clamp(safeNumber(smoothing, 0.5), 0, 1);
  dt = Math.max(safeNumber(dt, 0), 0);
  return lerp(current, target, 1 - Math.pow(smoothing, dt));
}
