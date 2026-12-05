export const SEG = 200;
export const LAPS = 3;
export const MAX_SPEED = 12000;

export interface Input { left: boolean; right: boolean; gas: boolean; brake: boolean }
export interface Car { z: number; x: number; speed: number; color: string; finished: number | null }
export interface Race { player: Car; rivals: Car[]; time: number; length: number; curves: number[] }

export function buildCurves(): number[] {
  const parts: [number, number][] = [[80, 0], [60, 2], [40, 0], [70, -3], [50, 0], [60, 4], [40, -2], [100, 0]];
  return parts.flatMap(([n, c]) => Array.from({ length: n }, (_, i) => c * Math.sin((Math.PI * i) / n)));
}

const car = (z: number, x: number, color: string, speed = 0): Car => ({ z, x, color, speed, finished: null });

export function createRace(rivalCount = 19): Race {
  const curves = buildCurves();
  const colors = ['#2d7ff9', '#f5c518', '#9b4dff', '#18b36b', '#ff7a1a'];
  const rivals = Array.from({ length: rivalCount }, (_, i) =>
    car(400 + i * 300, i % 2 ? 0.5 : -0.5, colors[i % colors.length], MAX_SPEED * (0.7 + (i % 7) * 0.035)));
  return { player: car(0, 0, '#e5322d'), rivals, time: 0, length: curves.length * SEG, curves };
}

export function step(r: Race, input: Input, dt: number): void {
  r.time += dt;
  const p = r.player;
  const goal = r.length * LAPS;
  const ratio = p.speed / MAX_SPEED;
  const done = p.finished !== null;
  const accel = done || input.brake ? -MAX_SPEED : input.gas ? MAX_SPEED / 4 : -MAX_SPEED / 6;
  p.speed = Math.min(MAX_SPEED, Math.max(0, p.speed + accel * dt));
  const curve = r.curves[Math.floor(p.z / SEG) % r.curves.length];
  p.x += ((input.right ? 1 : 0) - (input.left ? 1 : 0)) * 2 * dt * ratio - curve * ratio * ratio * dt * 0.35;
  p.x = Math.min(2, Math.max(-2, p.x));
  if (Math.abs(p.x) > 1 && p.speed > MAX_SPEED / 4) p.speed = Math.max(MAX_SPEED / 4, p.speed - MAX_SPEED * dt);
  p.z += p.speed * dt;
  for (const c of r.rivals) {
    c.z += c.speed * dt;
    if (c.finished === null && c.z >= goal) c.finished = r.time;
    const gap = c.z - p.z;
    if (gap > 0 && gap < SEG && Math.abs(c.x - p.x) < 0.35 && p.speed > c.speed) p.speed = c.speed * 0.6;
  }
  if (p.finished === null && p.z >= goal) p.finished = r.time;
}

export function position(r: Race): number {
  const p = r.player;
  return 1 + r.rivals.filter((c) =>
    p.finished !== null ? c.finished !== null && c.finished < p.finished : c.finished !== null || c.z > p.z).length;
}
