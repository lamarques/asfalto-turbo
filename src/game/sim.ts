import { TRACKS, type Theme, type Track } from './tracks';

export const SEG = 200;
export const LAPS = 3;
export const MAX_SPEED = 12000;

export const COUNTDOWN = 3;
export const GEARS = [0.24, 0.42, 0.62, 0.82, 1];

export interface CarModel { name: string; color: string; top: number; accel: number; grip: number }
export const MODELS: CarModel[] = [
  { name: 'Brasa', color: '#e5322d', top: 1.04, accel: 1, grip: 0.9 },
  { name: 'Garoa', color: '#dfe6ee', top: 1, accel: 0.95, grip: 1.2 },
  { name: 'Jabuticaba', color: '#8b2fb0', top: 1.08, accel: 0.85, grip: 1 },
  { name: 'Maré', color: '#1597b8', top: 0.95, accel: 1.2, grip: 1.05 },
];

export interface Input { left: boolean; right: boolean; gas: boolean; brake: boolean }
export interface Car { z: number; x: number; speed: number; color: string; finished: number | null }
export interface Race {
  player: Car; rivals: Car[]; time: number; length: number; curves: number[]; heights: number[]; theme: Theme;
  model: CarModel; manual: boolean; gear: number; countdown: number;
  steer: -1 | 0 | 1; braking: boolean;
  lapsDone: number; lapStart: number; bestLap: number | null;
}

export function buildCurves(parts: Track['parts'] = TRACKS[0].parts): number[] {
  return parts.flatMap(([n, c]) => Array.from({ length: n }, (_, i) => c * Math.sin((Math.PI * i) / n)));
}

/** Altura de cada segmento da pista. */
export function buildHeights(count: number, hills: Track['hills']): number[] {
  const heights = new Array<number>(count).fill(0);
  for (const [start, length, height] of hills) {
    for (let i = 0; i <= length && start + i < count; i++) heights[start + i] += (height * (1 - Math.cos((2 * Math.PI * i) / length))) / 2;
  }
  return heights;
}

const car = (z: number, x: number, color: string, speed = 0): Car => ({ z, x, color, speed, finished: null });

/** Contorno fechado da pista para o minimapa, em coordenadas de 0 a 1. */
export function trackOutline(curves: number[]): [number, number][] {
  let x = 0, y = 0, bend = 0;
  const pts: [number, number][] = curves.map((c, i) => {
    const here: [number, number] = [x, y];
    bend += c * 0.012;
    const heading = (i / curves.length) * Math.PI * 2 + bend;
    x += Math.cos(heading); y += Math.sin(heading);
    return here;
  });
  // distribui a sobra pelo percurso para o circuito fechar
  const closed = pts.map(([px, py], i): [number, number] => [px - (x * i) / pts.length, py - (y * i) / pts.length]);
  const xs = closed.map((p) => p[0]), ys = closed.map((p) => p[1]);
  const minX = Math.min(...xs), minY = Math.min(...ys);
  const size = Math.max(Math.max(...xs) - minX, Math.max(...ys) - minY);
  return closed.map(([px, py]) => [(px - minX) / size, (py - minY) / size]);
}

export function shift(r: Race, delta: number): void {
  r.gear = Math.min(GEARS.length, Math.max(1, r.gear + delta));
}

/** Rotação do motor de 0 a 1 dentro da marcha atual. */
export function rpm(r: Race): number {
  return Math.min(1, r.player.speed / (MAX_SPEED * r.model.top * GEARS[r.gear - 1]));
}

export function createRace(rivalCount = 19, model = MODELS[0], manual = false, track = TRACKS[0]): Race {
  const curves = buildCurves(track.parts);
  const colors = ['#2d7ff9', '#f5c518', '#9b4dff', '#18b36b', '#ff7a1a'];
  const rivals = Array.from({ length: rivalCount }, (_, i) =>
    car(400 + i * 300, i % 2 ? 0.5 : -0.5, colors[i % colors.length], MAX_SPEED * (0.7 + (i % 7) * 0.035)));
  return { player: car(0, 0, model.color), rivals, time: 0, length: curves.length * SEG, curves, heights: buildHeights(curves.length, track.hills), theme: track.theme, model, manual, gear: 1, countdown: COUNTDOWN, steer: 0, braking: false, lapsDone: 0, lapStart: 0, bestLap: null };
}

export function step(r: Race, input: Input, dt: number): void {
  r.steer = input.right === input.left ? 0 : input.right ? 1 : -1;
  r.braking = input.brake;
  if (r.countdown > 0) { r.countdown = Math.max(0, r.countdown - dt); return; }
  r.time += dt;
  const p = r.player;
  const goal = r.length * LAPS;
  const top = MAX_SPEED * r.model.top;
  const done = p.finished !== null;
  if (!r.manual) {
    if (r.gear < GEARS.length && p.speed > top * GEARS[r.gear - 1] * 0.95) shift(r, 1);
    else if (r.gear > 1 && p.speed < top * GEARS[r.gear - 2] * 0.8) shift(r, -1);
  }
  const limit = top * GEARS[r.gear - 1];
  // marcha alta em baixa velocidade acelera menos
  const floor = r.gear > 1 ? top * GEARS[r.gear - 2] * 0.6 : 0;
  const torque = floor && p.speed < floor ? 0.35 : 1;
  let next = p.speed;
  if (done || input.brake) next -= MAX_SPEED * dt;
  else if (input.gas && p.speed <= limit) next = Math.min(limit, p.speed + (MAX_SPEED / 4) * r.model.accel * torque * (1.3 - r.gear * 0.1) * dt);
  else next -= (MAX_SPEED / (input.gas ? 3 : 6)) * dt; // freio-motor
  // subida segura o carro, descida embala
  const i = Math.floor(p.z / SEG) % r.heights.length;
  const slope = r.heights[(i + 1) % r.heights.length] - r.heights[i];
  if (next > 0) next = Math.min(top * 1.05, next - slope * 7 * dt);
  p.speed = Math.max(0, next);
  const ratio = p.speed / MAX_SPEED;
  const curve = r.curves[Math.floor(p.z / SEG) % r.curves.length];
  p.x += ((input.right ? 1 : 0) - (input.left ? 1 : 0)) * 2 * dt * ratio - (curve * ratio * ratio * dt * 0.35) / r.model.grip;
  p.x = Math.min(2, Math.max(-2, p.x));
  if (Math.abs(p.x) > 1 && p.speed > MAX_SPEED / 4) p.speed = Math.max(MAX_SPEED / 4, p.speed - MAX_SPEED * dt);
  p.z += p.speed * dt;
  if (r.lapsDone < LAPS && p.z >= r.length * (r.lapsDone + 1)) {
    const lapTime = r.time - r.lapStart;
    r.bestLap = r.bestLap === null ? lapTime : Math.min(r.bestLap, lapTime);
    r.lapStart = r.time;
    r.lapsDone++;
  }
  for (const c of r.rivals) {
    c.z += c.speed * dt;
    if (c.finished === null && c.z >= goal) c.finished = r.time;
    const gap = c.z - p.z;
    if (gap > 0 && gap < SEG && Math.abs(c.x - p.x) < 0.35 && p.speed > c.speed) p.speed = c.speed * 0.6;
  }
  if (p.finished === null && p.z >= goal) p.finished = r.time;
}

export function formatTime(seconds: number): string {
  const cs = Math.floor(seconds * 100);
  const two = (n: number) => String(n).padStart(2, '0');
  return `${two(Math.floor(cs / 6000))}:${two(Math.floor(cs / 100) % 60)}.${two(cs % 100)}`;
}

export function position(r: Race): number {
  const p = r.player;
  return 1 + r.rivals.filter((c) =>
    p.finished !== null ? c.finished !== null && c.finished < p.finished : c.finished !== null || c.z > p.z).length;
}
