import { TRACKS, type Theme, type Track } from './tracks.ts';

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
/** Tudo que é de um jogador: o carro, o câmbio e as voltas. */
export interface Driver {
  player: Car; model: CarModel; manual: boolean; gear: number;
  steer: -1 | 0 | 1; braking: boolean;
  lapsDone: number; lapStart: number; bestLap: number | null;
}
/** Tudo que é comum a quem corre junto; rivals são os carros da máquina. */
export interface World {
  rivals: Car[]; time: number; length: number; curves: number[]; heights: number[]; theme: Theme; countdown: number; laps: number;
}
/** Corrida solo. */
export interface Race extends World, Driver {}
/** Corrida com vários jogadores (usada pelo servidor). */
export interface Room extends World { drivers: Driver[] }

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

export function shift(r: Driver, delta: number): void {
  r.gear = Math.min(GEARS.length, Math.max(1, r.gear + delta));
}

/** Rotação do motor de 0 a 1 dentro da marcha atual. */
export function rpm(r: Driver): number {
  return Math.min(1, r.player.speed / (MAX_SPEED * r.model.top * GEARS[r.gear - 1]));
}

const GRID = 20;
const COLORS = ['#2d7ff9', '#f5c518', '#9b4dff', '#18b36b', '#ff7a1a'];

/** Vaga do grid: 0 é a última, as seguintes ficam à frente, alternando os lados. */
const slot = (k: number, color: string, speed = 0) =>
  car(k ? 400 + (k - 1) * 300 : 0, k ? ((k - 1) % 2 ? 0.5 : -0.5) : 0, color, speed);

/** Carro da máquina que ocupa a vaga k (a partir de 1). */
const bot = (k: number) => slot(k, COLORS[(k - 1) % COLORS.length], MAX_SPEED * (0.7 + ((k - 1) % 7) * 0.035));

const driver = (player: Car, model: CarModel, manual: boolean): Driver =>
  ({ player, model, manual, gear: 1, steer: 0, braking: false, lapsDone: 0, lapStart: 0, bestLap: null });

function world(rivals: Car[], track: Track): World {
  const curves = buildCurves(track.parts);
  return { rivals, time: 0, length: curves.length * SEG, curves, heights: buildHeights(curves.length, track.hills), theme: track.theme, countdown: COUNTDOWN, laps: track.laps ?? LAPS };
}

export function createRace(rivalCount = 19, model = MODELS[0], manual = false, track = TRACKS[0]): Race {
  const rivals = Array.from({ length: rivalCount }, (_, i) => bot(i + 1));
  return { ...world(rivals, track), ...driver(slot(0, model.color), model, manual) };
}

/** Mínimo de jogadores para largar uma corrida online; o servidor aplica a regra. */
export const MIN_PLAYERS = 2;

/** Move um carro para o grid em filas de dois, para os jogadores largarem emparelhados. */
const paired = (c: Car, k: number): Car => ({ ...c, z: Math.floor(k / 2) * 300, x: k % 2 ? 0.5 : -0.5 });

/** Sala online: jogadores no fundo do grid e, se npcs, a máquina completa as 20 vagas. */
export function createRoom(entries: { model: CarModel; manual: boolean }[], track = TRACKS[0], npcs = true): Room {
  const players = entries.slice(0, GRID);
  const place = (c: Car, k: number) => (players.length < MIN_PLAYERS ? c : paired(c, k));
  const drivers = players.map((e, k) => driver(place(slot(k, e.model.color), k), e.model, e.manual));
  const rivals = Array.from({ length: npcs ? GRID - players.length : 0 }, (_, i) =>
    place(bot(players.length + i), players.length + i));
  return { ...world(rivals, track), drivers };
}

/** Comandos, física e voltas de um jogador. */
function drive(w: World, d: Driver, input: Input, dt: number): void {
  const p = d.player;
  const top = MAX_SPEED * d.model.top;
  const done = p.finished !== null;
  if (!d.manual) {
    if (d.gear < GEARS.length && p.speed > top * GEARS[d.gear - 1] * 0.95) shift(d, 1);
    else if (d.gear > 1 && p.speed < top * GEARS[d.gear - 2] * 0.8) shift(d, -1);
  }
  const limit = top * GEARS[d.gear - 1];
  // marcha alta em baixa velocidade acelera menos
  const floor = d.gear > 1 ? top * GEARS[d.gear - 2] * 0.6 : 0;
  const torque = floor && p.speed < floor ? 0.35 : 1;
  let next = p.speed;
  if (done || input.brake) next -= MAX_SPEED * dt;
  else if (input.gas && p.speed <= limit) next = Math.min(limit, p.speed + (MAX_SPEED / 4) * d.model.accel * torque * (1.3 - d.gear * 0.1) * dt);
  else next -= (MAX_SPEED / (input.gas ? 3 : 6)) * dt; // freio-motor
  // subida segura o carro, descida embala
  const i = Math.floor(p.z / SEG) % w.heights.length;
  const slope = w.heights[(i + 1) % w.heights.length] - w.heights[i];
  if (next > 0) next = Math.min(top * 1.05, next - slope * 7 * dt);
  p.speed = Math.max(0, next);
  const ratio = p.speed / MAX_SPEED;
  const curve = w.curves[Math.floor(p.z / SEG) % w.curves.length];
  p.x += ((input.right ? 1 : 0) - (input.left ? 1 : 0)) * 2 * dt * ratio - (curve * ratio * ratio * dt * 0.35) / d.model.grip;
  p.x = Math.min(2, Math.max(-2, p.x));
  if (Math.abs(p.x) > 1 && p.speed > MAX_SPEED / 4) p.speed = Math.max(MAX_SPEED / 4, p.speed - MAX_SPEED * dt);
  p.z += p.speed * dt;
  if (d.lapsDone < w.laps && p.z >= w.length * (d.lapsDone + 1)) {
    const lapTime = w.time - d.lapStart;
    d.bestLap = d.bestLap === null ? lapTime : Math.min(d.bestLap, lapTime);
    d.lapStart = w.time;
    d.lapsDone++;
  }
}

/** Quem encosta por trás no carro da frente perde velocidade. */
function bump(behind: Car, ahead: Car): void {
  const gap = ahead.z - behind.z;
  if (gap > 0 && gap < SEG && Math.abs(ahead.x - behind.x) < 0.35 && behind.speed > ahead.speed) behind.speed = ahead.speed * 0.6;
}

/** Avança um quadro; inputs segue a ordem de drivers. */
function advance(w: World, drivers: Driver[], inputs: (Input | undefined)[], dt: number): void {
  const idle: Input = { left: false, right: false, gas: false, brake: false };
  drivers.forEach((d, n) => {
    const input = inputs[n] ?? idle;
    d.steer = input.right === input.left ? 0 : input.right ? 1 : -1;
    d.braking = input.brake;
  });
  if (w.countdown > 0) { w.countdown = Math.max(0, w.countdown - dt); return; }
  w.time += dt;
  const goal = w.length * w.laps;
  drivers.forEach((d, n) => drive(w, d, inputs[n] ?? idle, dt));
  for (const c of w.rivals) {
    c.z += c.speed * dt;
    if (c.finished === null && c.z >= goal) c.finished = w.time;
    for (const d of drivers) bump(d.player, c);
  }
  for (const a of drivers) for (const b of drivers) if (a !== b) bump(a.player, b.player);
  for (const { player } of drivers) if (player.finished === null && player.z >= goal) player.finished = w.time;
}

export function step(r: Race, input: Input, dt: number): void {
  advance(r, [r], [input], dt);
}

export function stepRoom(room: Room, inputs: (Input | undefined)[], dt: number): void {
  advance(room, room.drivers, inputs, dt);
}

export function formatTime(seconds: number): string {
  const cs = Math.floor(seconds * 100);
  const two = (n: number) => String(n).padStart(2, '0');
  return `${two(Math.floor(cs / 6000))}:${two(Math.floor(cs / 100) % 60)}.${two(cs % 100)}`;
}

const rank = (me: Car, others: Car[]) => 1 + others.filter((c) =>
  me.finished !== null ? c.finished !== null && c.finished < me.finished : c.finished !== null || c.z > me.z).length;

export function position(r: Race): number {
  return rank(r.player, r.rivals);
}

/** Posição do jogador de índice n na sala. */
export function roomPosition(room: Room, n: number): number {
  const me = room.drivers[n].player;
  return rank(me, [...room.rivals, ...room.drivers.filter((_, i) => i !== n).map((d) => d.player)]);
}
