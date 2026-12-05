import { describe, expect, it } from 'vitest';
import { MODELS, createRace, createRoom, roomPosition, step, stepRoom, type Input } from '../src/game/sim';

const idle: Input = { left: false, right: false, gas: false, brake: false };
const gas: Input = { ...idle, gas: true };
const entry = { model: MODELS[0], manual: false };

describe('sala com vários jogadores', () => {
  it('com um jogador, se comporta como a corrida solo', () => {
    const race = createRace();
    const room = createRoom([entry]);
    for (let i = 0; i < 1500; i++) {
      step(race, gas, 1 / 60);
      stepRoom(room, [gas], 1 / 60);
    }
    expect(room.drivers[0].player).toEqual(race.player);
    expect(room.rivals).toEqual(race.rivals);
  });
  it('completa o grid de 20 com a máquina, sem vagas repetidas', () => {
    const room = createRoom([entry, entry, entry]);
    expect(room.rivals.length).toBe(17);
    const cars = [...room.drivers.map((d) => d.player), ...room.rivals];
    expect(new Set(cars.map((c) => `${c.z}:${c.x}`)).size).toBe(20);
  });
  it('move cada jogador com o próprio comando', () => {
    const room = createRoom([entry, entry], undefined, false);
    room.countdown = 0;
    stepRoom(room, [undefined, gas], 0.5);
    expect(room.drivers[0].player.speed).toBe(0);
    expect(room.drivers[1].player.speed).toBeGreaterThan(0);
  });
  it('freia quem bate por trás em outro jogador', () => {
    const room = createRoom([entry, entry], undefined, false);
    room.countdown = 0;
    const [a, b] = room.drivers.map((d) => d.player);
    Object.assign(a, { z: 1000, x: 0, speed: 8000 });
    Object.assign(b, { z: 1150, x: 0, speed: 3000 });
    stepRoom(room, [idle, idle], 0.001);
    expect(a.speed).toBeLessThan(3000);
    expect(b.speed).toBeGreaterThan(2900);
  });
  it('permite um racha só entre os dois, largando emparelhados', () => {
    const room = createRoom([entry, entry], undefined, false);
    const [a, b] = room.drivers.map((d) => d.player);
    expect(room.rivals).toEqual([]);
    expect(a.z).toBe(b.z);
    expect(a.x).not.toBe(b.x);
    b.z += 100;
    expect([roomPosition(room, 0), roomPosition(room, 1)]).toEqual([2, 1]);
  });
});
