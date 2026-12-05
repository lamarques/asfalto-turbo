import { describe, expect, it } from 'vitest';
import { LAPS, createRace, position, step } from '../src/game/sim';

const idle = { left: false, right: false, gas: false, brake: false };

describe('simulação', () => {
  it('larga em último num grid de 20', () => expect(position(createRace())).toBe(20));
  it('acelera', () => {
    const r = createRace(0);
    step(r, { ...idle, gas: true }, 1);
    expect(r.player.speed).toBeGreaterThan(0);
  });
  it('não anda para trás ao frear parado', () => {
    const r = createRace(0);
    step(r, { ...idle, brake: true }, 1);
    expect(r.player.speed).toBe(0);
  });
  it('registra a chegada', () => {
    const r = createRace(0);
    r.player.z = r.length * LAPS;
    step(r, idle, 0.01);
    expect(r.player.finished).not.toBeNull();
  });
});
