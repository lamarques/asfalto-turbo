import { describe, expect, it } from 'vitest';
import { createHub } from '../server/rooms';
import { socketUrl } from '../src/online/net';
import { createSession, type StateMessage } from '../src/online/session';

const gas = { left: false, right: false, gas: true, brake: false };

/** Liga o navegador às salas de verdade, com atraso nos dois sentidos. */
function race(oneWay: number, seconds: number) {
  const hub = createHub();
  const toClient: { at: number; m: any }[] = [], toServer: { at: number; m: any }[] = [];
  let time = 0, session: ReturnType<typeof createSession> | null = null, last: StateMessage | null = null;
  const a = { send: (m: object) => void toClient.push({ at: time + oneWay, m }) };
  const b = { send: () => {} };
  hub.receive(a, { t: 'create', npcs: false });
  const code = toClient[0].m.code;
  hub.receive(b, { t: 'join', code });
  hub.receive(a, { t: 'start' });
  toServer.push({ at: oneWay, m: { t: 'input', ...gas } });
  for (let i = 0; i < seconds * 60; i++) {
    time = i / 60;
    while (toServer[0]?.at <= time) hub.receive(a, toServer.shift()!.m);
    hub.tick();
    while (toClient[0]?.at <= time) {
      const { m } = toClient.shift()!;
      if (m.t === 'start') session = createSession(m);
      if (m.t === 'state') { last = m; session!.apply(m, time, oneWay * 2); }
    }
    session?.frame(gas, 1 / 60, time);
  }
  return { session: session!, last: last!, oneWay };
}

describe('corrida no navegador', () => {
  it('antecipa o próprio carro sem se afastar do servidor, com 90 ms de ida e volta', () => {
    const { session, last } = race(0.045, 12);
    const you = session.race.player;
    const server = last.d.find((d) => Math.abs(d[0] - you.z) < 3000)!;
    expect(you.z).toBeGreaterThan(20000);
    expect(server).toBeDefined();
    expect(Math.abs(server[0] + server[2] * 0.09 - you.z)).toBeLessThan(600);
  });
  it('mostra o outro jogador parado onde o servidor diz', () => {
    const { session } = race(0.045, 6);
    expect(session.race.rivals).toHaveLength(1);
    expect(session.race.rivals[0].z).toBeLessThanOrEqual(1);
  });
  it('aceita só endereços de servidor válidos', () => {
    expect(socketUrl('abc.trycloudflare.com')).toBe('wss://abc.trycloudflare.com/ws');
    expect(socketUrl('http://localhost:8080')).toBe('ws://localhost:8080/ws');
    expect(socketUrl('javascript://x')).toBeNull();
    expect(socketUrl(null)).toBeNull();
  });
});
