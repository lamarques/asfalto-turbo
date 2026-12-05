import { describe, expect, it } from 'vitest';
import { cleanName, createHub, MAX_ROOMS, type Client } from '../server/rooms';

type Message = Record<string, any>;
const client = () => {
  const inbox: Message[] = [];
  return { inbox, send: (m: object) => void inbox.push(m as Message), last: (t: string) => inbox.filter((m) => m.t === t).at(-1)! };
};

function room(npcs = false) {
  const hub = createHub();
  const host = client(), guest = client();
  hub.receive(host, { t: 'create', name: 'Ana', track: 1, npcs });
  const code = host.last('lobby').code as string;
  hub.receive(guest, { t: 'join', code: code.toLowerCase(), name: 'Beto', model: 2 });
  return { hub, host, guest, code };
}
const run = (hub: ReturnType<typeof createHub>, seconds: number) => {
  for (let i = 0; i < seconds * 60; i++) hub.tick();
};

describe('salas', () => {
  it('cria a sala e deixa entrar pelo código', () => {
    const { guest, host } = room();
    expect(host.last('lobby').players.map((p: Message) => p.name)).toEqual(['Ana', 'Beto']);
    expect(guest.last('lobby').host).toBe(false);
  });
  it('não larga com um jogador só', () => {
    const hub = createHub(), host = client();
    hub.receive(host, { t: 'create' });
    hub.receive(host, { t: 'start' });
    expect(host.last('error').message).toContain('2 jogadores');
    expect(host.last('start')).toBeUndefined();
  });
  it('só quem criou pode largar', () => {
    const { hub, guest } = room();
    hub.receive(guest, { t: 'start' });
    expect(guest.last('start')).toBeUndefined();
  });
  it.each([[false, 0], [true, 18]])('com npcs=%s tem %i carros da máquina', (npcs, count) => {
    const { hub, host } = room(npcs);
    hub.receive(host, { t: 'start' });
    run(hub, 0.1);
    expect(host.last('state').r.length).toBe(count);
  });
  it('move o carro de quem acelerou, depois da contagem', () => {
    const { hub, host, guest } = room();
    hub.receive(host, { t: 'start' });
    hub.receive(guest, { t: 'input', gas: true });
    run(hub, 5);
    const { d } = guest.last('state');
    expect(d[guest.last('start').you][2]).toBeGreaterThan(0);
    expect(d[host.last('start').you][2]).toBe(0);
  });
  it('segue a corrida quando alguém cai e passa a sala adiante', () => {
    const { hub, host, guest } = room();
    hub.receive(host, { t: 'start' });
    hub.leave(host);
    run(hub, 4);
    expect(guest.last('state').time).toBeGreaterThan(0);
    expect(guest.last('lobby').host).toBe(true);
  });
  it('encerra com a classificação e volta para a sala', () => {
    const { hub, host, guest } = room();
    hub.receive(host, { t: 'start' });
    hub.receive(guest, { t: 'input', gas: true });
    hub.receive(host, { t: 'input', gas: true });
    run(hub, 200);
    expect(guest.last('results').results.map((r: Message) => r.position).length).toBe(2);
    expect(guest.last('lobby').racing).toBe(false);
  });
  it('ignora dados inválidos', () => {
    const { hub, host } = room();
    for (const bad of [null, 5, 'x', {}, { t: 'input', gas: 'sim' }, { t: 'shift', delta: 99 }]) hub.receive(host, bad);
    expect(cleanName('<b>Zé_1</b> muito comprido')).toBe('bZé_1b muito');
    expect(cleanName(42)).toBe('Piloto');
  });
  it('recusa código errado e limita o número de salas', () => {
    const hub = createHub();
    expect(hub.receive(client(), { t: 'join', code: 'ZZZZ' })).toBe(false);
    const hosts = Array.from({ length: MAX_ROOMS + 1 }, client);
    for (const h of hosts) hub.receive(h as Client, { t: 'create' });
    expect(hub.rooms).toBe(MAX_ROOMS);
    expect(hosts.at(-1)!.last('error').message).toContain('cheio');
  });
});
