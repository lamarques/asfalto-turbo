// Corrida online vista pelo navegador. Sem DOM: recebe as atualizações do servidor,
// antecipa o próprio carro e interpola os outros.
import { LAPS, MODELS, createRoom, shift, step, type Car, type Input, type Race } from '../game/sim.ts';
import { TRACKS } from '../game/tracks.ts';

export interface StartMessage {
  track: number; npcs: boolean; you: number; drivers: { name: string; model: number; manual: boolean }[];
}
/** [z, x, speed, gear, lapsDone, steer, braking, finished, bestLap] */
export type DriverState = [number, number, number, number, number, -1 | 0 | 1, 0 | 1, number | null, number | null];
export interface StateMessage { countdown: number; time: number; d: DriverState[]; r: [number, number][] }

/** atraso com que os outros carros são desenhados, para sempre haver duas amostras */
const DELAY = 0.1;
const SNAP = 1500;

export function createSession(start: StartMessage) {
  const room = createRoom(start.drivers.map((d) => ({ model: MODELS[d.model], manual: d.manual })), TRACKS[start.track], start.npcs);
  const me = room.drivers[start.you];
  const others: Car[] = [...room.drivers.filter((_, i) => i !== start.you).map((d) => d.player), ...room.rivals];
  const race: Race = { ...room, ...me, rivals: others };
  const samples: { at: number; cars: [number, number][] }[] = [];
  let server: DriverState | null = null;
  let drivers: DriverState[] = [];

  const mine = () => {
    if (!server) return;
    // voltas e chegada quem decide é o servidor
    race.lapsDone = server[4];
    race.player.finished = server[7];
    race.bestLap = server[8];
  };

  return {
    race,
    /** now em segundos; rtt é o tempo de ida e volta medido */
    apply(state: StateMessage, now: number, rtt: number) {
      drivers = state.d;
      server = state.d[start.you];
      const [z, x, speed, gear] = server;
      race.countdown = state.countdown;
      race.time = state.time;
      const p = race.player;
      // onde o servidor deve estar quando os comandos de agora chegarem lá
      const goal = z + speed * (state.countdown > 0 ? 0 : rtt);
      const error = goal - p.z;
      p.z += Math.abs(error) > SNAP ? error : error * 0.1;
      p.x += (x - p.x) * 0.1;
      p.speed += (speed - p.speed) * 0.2;
      if (!race.manual) race.gear = gear;
      mine();
      const cars: [number, number][] = [
        ...state.d.filter((_, i) => i !== start.you).map((d): [number, number] => [d[0], d[1]]), ...state.r,
      ];
      samples.push({ at: now, cars });
      if (samples.length > 20) samples.shift();
    },
    shift(delta: number) { shift(race, delta); },
    /** Avança um quadro no navegador. */
    frame(input: Input, dt: number, now: number) {
      const rivals = race.rivals;
      race.rivals = []; // a antecipação move só o próprio carro
      step(race, input, dt);
      race.rivals = rivals;
      mine();
      if (!samples.length) return;
      const when = now - DELAY;
      let i = samples.length - 1;
      while (i > 0 && samples[i - 1].at >= when) i--;
      const b = samples[i], a = samples[i - 1] ?? b;
      const t = b.at === a.at ? 1 : Math.min(1, Math.max(0, (when - a.at) / (b.at - a.at)));
      const humans = drivers.filter((_, n) => n !== start.you);
      rivals.forEach((car, n) => {
        const from = a.cars[n], to = b.cars[n];
        if (!from || !to) return;
        car.z = from[0] + (to[0] - from[0]) * t;
        car.x = from[1] + (to[1] - from[1]) * t;
        // jogadores têm o tempo oficial; para os NPCs vale o momento em que cruzam a chegada
        if (humans[n]) car.finished = humans[n][7];
        else if (car.finished === null && car.z >= race.length * LAPS) car.finished = race.time;
      });
    },
  };
}
