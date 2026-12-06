// Regras das salas, sem rede: o server.ts liga isto aos WebSockets.
import { MIN_PLAYERS, MODELS, createRoom, roomPosition, shift, stepRoom, type Input, type Room } from '../src/game/sim.ts';
import { TRACKS } from '../src/game/tracks.ts';

export const MAX_ROOMS = 10, MAX_PLAYERS = 20;
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // sem caracteres que se confundem
const TICK = 1 / 60;
/** depois do primeiro a chegar, quanto os outros têm para completar */
const GRACE = 60, MAX_RACE = 600, LOBBY_LIMIT = 15 * 60;
/** tempo que a vaga espera por quem caiu da conexão */
export const RESUME_SECONDS = 20;

/** `close` é opcional: o hub o usa para derrubar a conexão antiga quando o jogador retoma por outra. */
export interface Client { send(message: object): void; close?(): void }
/** Cliente de quem perdeu a conexão: descarta tudo até ele voltar. */
const AWAY: Client = { send() {} };
interface Member {
  client: Client; name: string; model: number; manual: boolean;
  input: Input; /** índice do carro na corrida em andamento, ou -1 */ car: number;
  /** segredo para retomar a vaga depois de uma queda; só este jogador o recebe */ token: string;
  /** segundos desde a queda da conexão, ou null se está conectado */ away: number | null;
}
interface Lobby {
  code: string; track: number; npcs: boolean; members: Member[];
  race: Room | null; names: string[]; ticks: number; firstFinish: number | null; idle: number;
  /** mensagem `start` da corrida em andamento, reenviada a quem retoma */ begin: Record<string, unknown> | null;
}

const idleInput = (): Input => ({ left: false, right: false, gas: false, brake: false });
const isIndex = (v: unknown, length: number): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < length;

/** Apelido curto, só com letras, números, espaço, hífen e sublinhado. */
export function cleanName(value: unknown): string {
  const text = typeof value === 'string' ? value.replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 12) : '';
  return text || 'Piloto';
}

function randomBelow(n: number): number {
  return crypto.getRandomValues(new Uint32Array(1))[0] % n;
}

export interface HubOptions {
  /** quanto tempo a vaga espera por quem perdeu a conexão */ resumeSeconds?: number;
}

export function createHub({ resumeSeconds = RESUME_SECONDS }: HubOptions = {}) {
  const lobbies = new Map<string, Lobby>();
  const where = new Map<Client, Lobby>();
  const tokens = new Map<string, { lobby: Lobby; member: Member }>();

  const memberOf = (lobby: Lobby, client: Client) => lobby.members.find((m) => m.client === client)!;
  const fail = (client: Client, message: string) => client.send({ t: 'error', message });

  function announce(lobby: Lobby) {
    const players = lobby.members.map((m) => ({ name: m.name, model: m.model, away: m.away !== null }));
    lobby.members.forEach((m, you) => m.client.send({
      t: 'lobby', code: lobby.code, you, host: you === 0, track: lobby.track, npcs: lobby.npcs,
      racing: lobby.race !== null, min: MIN_PLAYERS, players, token: m.token,
    }));
  }

  function member(client: Client, msg: Record<string, unknown>): Member {
    return {
      client, name: cleanName(msg.name), model: isIndex(msg.model, MODELS.length) ? msg.model : 0,
      manual: msg.manual === true, input: idleInput(), car: -1,
      token: Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join(''), away: null,
    };
  }

  function enter(lobby: Lobby, client: Client, msg: Record<string, unknown>) {
    const joined = member(client, msg);
    lobby.members.push(joined);
    tokens.set(joined.token, { lobby, member: joined });
    lobby.idle = 0;
    where.set(client, lobby);
    announce(lobby);
  }

  function remove(lobby: Lobby, gone: Member) {
    lobby.members.splice(lobby.members.indexOf(gone), 1);
    tokens.delete(gone.token);
    if (lobby.race && gone.car >= 0) {
      // tira o carro abandonado da pista para não travar quem vem atrás
      Object.assign(lobby.race.drivers[gone.car].player, { x: 2, z: 0, speed: 0 }); // e fica em último
    }
    if (!lobby.members.length) lobbies.delete(lobby.code);
    else announce(lobby);
  }

  function leave(client: Client) {
    const lobby = where.get(client);
    if (!lobby) return;
    where.delete(client);
    remove(lobby, memberOf(lobby, client));
  }

  /** A conexão caiu sem o jogador pedir para sair: a vaga espera `resumeSeconds` por ele. */
  function detach(client: Client) {
    const lobby = where.get(client);
    if (!lobby) return;
    where.delete(client);
    const me = memberOf(lobby, client);
    me.client = AWAY;
    me.away = 0;
    me.input = idleInput(); // sem comandos o carro apenas rola
    announce(lobby);
  }

  /** Devolve a vaga a quem mostra o segredo recebido antes da queda. */
  function resume(client: Client, msg: Record<string, unknown>): boolean {
    const found = typeof msg.token === 'string' ? tokens.get(msg.token) : undefined;
    if (!found) { fail(client, 'Sessão expirada.'); return false; }
    const { lobby, member: me } = found;
    leave(client);
    if (me.client !== AWAY) { where.delete(me.client); me.client.close?.(); } // a queda ainda não tinha sido notada
    me.client = client;
    me.away = null;
    where.set(client, lobby);
    announce(lobby);
    if (lobby.race && me.car >= 0 && lobby.begin) client.send({ ...lobby.begin, you: me.car });
    return true;
  }

  function create(client: Client, msg: Record<string, unknown>) {
    leave(client);
    if (lobbies.size >= MAX_ROOMS) return fail(client, 'Servidor cheio. Tente mais tarde.');
    let code: string;
    do code = Array.from({ length: 4 }, () => ALPHABET[randomBelow(ALPHABET.length)]).join('');
    while (lobbies.has(code));
    const lobby: Lobby = {
      code, track: isIndex(msg.track, TRACKS.length) ? msg.track : 0, npcs: msg.npcs !== false,
      members: [], race: null, names: [], ticks: 0, firstFinish: null, idle: 0, begin: null,
    };
    lobbies.set(code, lobby);
    enter(lobby, client, msg);
  }

  function join(client: Client, msg: Record<string, unknown>): boolean {
    const lobby = lobbies.get(String(msg.code).toUpperCase());
    if (!lobby) { fail(client, 'Sala não encontrada.'); return false; }
    if (where.get(client) === lobby) return true;
    if (lobby.race) { fail(client, 'A corrida já começou.'); return false; }
    if (lobby.members.length >= MAX_PLAYERS) { fail(client, 'Sala cheia.'); return false; }
    leave(client);
    enter(lobby, client, msg);
    return true;
  }

  function start(client: Client) {
    const lobby = where.get(client);
    if (!lobby || lobby.race) return;
    if (lobby.members[0].client !== client) return fail(client, 'Só quem criou a sala pode largar.');
    if (lobby.members.length < MIN_PLAYERS) return fail(client, `São necessários ${MIN_PLAYERS} jogadores.`);
    // sorteia a ordem do grid
    const order = [...lobby.members];
    for (let i = order.length - 1; i > 0; i--) {
      const j = randomBelow(i + 1);
      [order[i], order[j]] = [order[j], order[i]];
    }
    order.forEach((m, i) => { m.car = i; m.input = idleInput(); });
    lobby.race = createRoom(order.map((m) => ({ model: MODELS[m.model], manual: m.manual })), TRACKS[lobby.track], lobby.npcs);
    lobby.names = order.map((m) => m.name);
    lobby.ticks = 0;
    lobby.firstFinish = null;
    const drivers = order.map((m) => ({ name: m.name, model: m.model, manual: m.manual }));
    lobby.begin = { t: 'start', track: lobby.track, npcs: lobby.npcs, drivers };
    for (const m of lobby.members) m.client.send({ ...lobby.begin, you: m.car });
  }

  function snapshot(race: Room) {
    return {
      t: 'state', countdown: race.countdown, time: race.time,
      d: race.drivers.map((d) => [Math.round(d.player.z), +d.player.x.toFixed(3), Math.round(d.player.speed),
        d.gear, d.lapsDone, d.steer, d.braking ? 1 : 0, d.player.finished, d.bestLap]),
      r: race.rivals.map((c) => [Math.round(c.z), c.x]),
    };
  }

  function finish(lobby: Lobby) {
    const race = lobby.race!;
    const results = race.drivers
      .map((d, i) => ({ car: i, name: lobby.names[i], position: roomPosition(race, i), time: d.player.finished }))
      .sort((a, b) => a.position - b.position);
    lobby.race = null;
    lobby.begin = null;
    lobby.idle = 0;
    for (const m of lobby.members) { m.car = -1; m.client.send({ t: 'results', results }); }
    announce(lobby);
  }

  return {
    leave,
    detach,
    /** Trata uma mensagem já convertida de JSON. Devolve false em tentativa de entrada recusada. */
    receive(client: Client, msg: unknown): boolean {
      if (typeof msg !== 'object' || msg === null) return true;
      const m = msg as Record<string, unknown>;
      if (m.t === 'ping') client.send({ t: 'pong', n: typeof m.n === 'number' ? m.n : 0 });
      else if (m.t === 'create') create(client, m);
      else if (m.t === 'join') return join(client, m);
      else if (m.t === 'start') start(client);
      else if (m.t === 'resume') return resume(client, m);
      else if (m.t === 'leave') leave(client);
      else {
        const lobby = where.get(client);
        if (!lobby?.race) return true;
        const me = memberOf(lobby, client);
        if (me.car < 0) return true;
        if (m.t === 'input') {
          me.input = { left: m.left === true, right: m.right === true, gas: m.gas === true, brake: m.brake === true };
        } else if (m.t === 'shift' && (m.delta === 1 || m.delta === -1)) {
          const driver = lobby.race.drivers[me.car];
          if (driver.manual) shift(driver, m.delta);
        }
      }
      return true;
    },
    /** Avança um passo de 1/60 s em todas as salas. */
    tick() {
      for (const lobby of lobbies.values()) {
        for (const m of [...lobby.members]) {
          if (m.away === null) continue;
          m.away += TICK;
          if (m.away > resumeSeconds) remove(lobby, m);
        }
        if (!lobbies.has(lobby.code)) continue;
        const race = lobby.race;
        if (!race) {
          lobby.idle += TICK;
          if (lobby.idle > LOBBY_LIMIT) {
            for (const m of [...lobby.members]) { fail(m.client, 'Sala encerrada por inatividade.'); leave(m.client); }
          }
          continue;
        }
        const inputs: Input[] = [];
        for (const m of lobby.members) if (m.car >= 0) inputs[m.car] = m.input;
        stepRoom(race, inputs, TICK);
        lobby.ticks++;
        const present = lobby.members.filter((m) => m.car >= 0);
        const done = present.filter((m) => race.drivers[m.car].player.finished !== null).length;
        if (done && lobby.firstFinish === null) lobby.firstFinish = race.time;
        const over = done === present.length || race.time > MAX_RACE
          || (lobby.firstFinish !== null && race.time - lobby.firstFinish > GRACE);
        // 20 atualizações por segundo, e sempre a última
        if (lobby.ticks % 3 === 0 || over) {
          const state = snapshot(race);
          for (const m of lobby.members) m.client.send(state);
        }
        if (over) finish(lobby);
      }
    },
    get rooms() { return lobbies.size; },
  };
}
