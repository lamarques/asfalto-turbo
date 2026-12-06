import { describe, expect, it } from 'vitest';
import { TRACKS } from '../src/game/tracks';
import { COUNTDOWN, LAPS, SEG, createRace, formatTime, position, shift, step, trackOutline } from '../src/game/sim';

const idle = { left: false, right: false, gas: false, brake: false };

describe('simulação', () => {
  it('usa o número de voltas da pista', () => {
    const r = createRace(0, undefined, false, TRACKS[3]);
    expect(r.laps).toBe(5);
    expect(createRace().laps).toBe(LAPS);
    expect(r.length).toBeGreaterThan(createRace().length * 2);
    r.countdown = 0;
    r.player.z = r.length * LAPS;
    step(r, { left: false, right: false, gas: false, brake: false }, 0.001);
    expect(r.player.finished).toBeNull();
  });
  it('larga em último num grid de 20', () => expect(position(createRace())).toBe(20));
  it('acelera', () => {
    const r = createRace(0);
    r.countdown = 0;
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
    r.countdown = 0;
    r.player.z = r.length * LAPS;
    step(r, idle, 0.01);
    expect(r.player.finished).not.toBeNull();
  });
  it('segura o grid durante a contagem regressiva', () => {
    const r = createRace();
    step(r, { ...idle, gas: true }, COUNTDOWN - 0.1);
    expect(r.player.speed).toBe(0);
    expect(r.time).toBe(0);
    expect(r.rivals[0].z).toBe(400);
  });
  it('limita a velocidade pela marcha no câmbio manual', () => {
    const r = createRace(0, undefined, true);
    r.countdown = 0;
    for (let i = 0; i < 600; i++) step(r, { ...idle, gas: true }, 1 / 60);
    const first = r.player.speed;
    expect(first).toBeLessThan(3100);
    shift(r, 1);
    step(r, { ...idle, gas: true }, 0.5);
    expect(r.player.speed).toBeGreaterThan(first);
  });
  it('troca de marcha sozinho no automático', () => {
    const r = createRace(0);
    r.countdown = 0;
    for (let i = 0; i < 1200; i++) step(r, { ...idle, gas: true }, 1 / 60);
    expect(r.gear).toBe(5);
  });
  it('desenha um minimapa dentro dos limites', () => {
    const pts = trackOutline(createRace().curves);
    expect(pts.every(([x, y]) => x >= 0 && x <= 1 && y >= 0 && y <= 1)).toBe(true);
  });
  it('registra direção e freio para o desenho do carro', () => {
    const r = createRace(0);
    step(r, { ...idle, left: true, brake: true }, 0.01);
    expect([r.steer, r.braking]).toEqual([-1, true]);
    step(r, { ...idle, left: true, right: true }, 0.01);
    expect([r.steer, r.braking]).toEqual([0, false]);
  });
  it('guarda a melhor volta', () => {
    const r = createRace(0);
    r.countdown = 0;
    const lap = (seconds: number) => {
      r.time += seconds;
      r.player.z = r.length * (r.lapsDone + 1);
      step(r, idle, 0.001);
    };
    lap(12);
    lap(9);
    lap(11);
    expect(r.lapsDone).toBe(3);
    expect(r.bestLap).toBeCloseTo(9, 1);
  });
  it('formata o cronômetro com centésimos', () => {
    expect(formatTime(0)).toBe('00:00.00');
    expect(formatTime(75.456)).toBe('01:15.45');
  });
  it.each(TRACKS)('monta a pista $name com traçado próprio e minimapa válido', (track) => {
    const r = createRace(0, undefined, false, track);
    expect(r.curves.length).toBe(track.parts.reduce((n, [len]) => n + len, 0));
    expect(trackOutline(r.curves).every(([x, y]) => x >= 0 && x <= 1 && y >= 0 && y <= 1)).toBe(true);
  });
  it.each(TRACKS)('fecha o relevo de $name no nível zero', (track) => {
    const { heights } = createRace(0, undefined, false, track);
    expect(heights[0]).toBeCloseTo(0);
    expect(heights[heights.length - 1]).toBeCloseTo(0);
    expect(Math.max(...heights)).toBeGreaterThan(0);
  });
  it('perde velocidade na subida e ganha na descida', () => {
    const speedAt = (segment: number) => {
      const r = createRace(0);
      r.countdown = 0;
      r.gear = 5;
      r.manual = true;
      r.player.speed = 9000;
      r.player.z = segment * SEG;
      step(r, { ...idle, gas: true }, 0.1);
      return r.player.speed;
    };
    expect(speedAt(60)).toBeLessThan(speedAt(0)); // subindo o primeiro morro
    expect(speedAt(105)).toBeGreaterThan(speedAt(0)); // descendo
  });
});
