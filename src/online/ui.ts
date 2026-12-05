// Menu, sala e resultados da corrida online.
import type { Input, Race } from '../game/sim.ts';
import { socketUrl } from './net.ts';
import { createSession, type StartMessage, type StateMessage } from './session.ts';

interface Options {
  /** carro, câmbio e pista escolhidos no menu */
  choice(): { model: number; manual: boolean; track: number };
  onStart(race: Race): void;
  onEnd(): void;
}
interface LobbyMessage {
  code: string; you: number; host: boolean; npcs: boolean; racing: boolean; min: number; players: { name: string }[];
}

export function setupOnline(options: Options) {
  const params = new URLSearchParams(location.search);
  const url = socketUrl(params.get('servidor') ?? import.meta.env.VITE_SERVER_URL);
  const $ = <T extends HTMLElement = HTMLButtonElement>(id: string) => document.getElementById(id) as T;
  const name = $<HTMLInputElement>('name'), code = $<HTMLInputElement>('code'), npcs = $<HTMLInputElement>('npcs');
  let socket: WebSocket | null = null;
  let session: ReturnType<typeof createSession> | null = null;
  let rtt = 0.1, sent = '', results = '', pinger: ReturnType<typeof setInterval> | undefined;

  const now = () => performance.now() / 1000;
  const send = (message: object) => { if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message)); };
  const status = (text: string) => { $<HTMLElement>('status').textContent = text; };
  const showRoom = (inRoom: boolean) => { $<HTMLElement>('room').hidden = !inRoom; $<HTMLElement>('local').hidden = inRoom; };

  if (!url) return { frame: () => false, shift: () => false, active: () => false };
  $<HTMLElement>('online').hidden = false;
  code.value = (params.get('sala') ?? '').slice(0, 4);
  try { name.value = localStorage.getItem('apelido') ?? ''; } catch { /* sem armazenamento */ }

  function close(reason: string) {
    clearInterval(pinger);
    const old = socket;
    socket = null;
    old?.close();
    const racing = session !== null;
    session = null;
    showRoom(false);
    status(reason);
    if (racing) options.onEnd();
  }

  function open(message: object) {
    try { localStorage.setItem('apelido', name.value); } catch { /* sem armazenamento */ }
    if (socket) return send(message);
    status('Conectando...');
    const ws = new WebSocket(url!);
    socket = ws;
    const ping = () => send({ t: 'ping', n: now() });
    ws.onopen = () => { ping(); pinger = setInterval(ping, 2000); send(message); };
    ws.onclose = () => { if (socket === ws) close('Conexão com o servidor perdida.'); };
    ws.onmessage = (e) => handle(JSON.parse(e.data));
  }

  function handle(m: { t: string } & Record<string, unknown>) {
    if (m.t === 'pong') rtt = Math.min(0.4, now() - (m.n as number));
    else if (m.t === 'error') status(m.message as string);
    else if (m.t === 'lobby') lobby(m as unknown as LobbyMessage);
    else if (m.t === 'start') {
      session = createSession(m as unknown as StartMessage);
      sent = results = '';
      status('');
      options.onStart(session.race);
    } else if (m.t === 'state') session?.apply(m as unknown as StateMessage, now(), rtt);
    else if (m.t === 'results') {
      results = (m.results as { name: string; position: number }[]).map((r) => `${r.position}º ${r.name}`).join(' · ');
      session = null;
      options.onEnd();
    }
  }

  function lobby(m: LobbyMessage) {
    showRoom(true);
    $<HTMLElement>('roomcode').textContent = m.code;
    $<HTMLElement>('players').replaceChildren(...m.players.map((p, i) => {
      const item = document.createElement('li');
      item.textContent = `${p.name}${i === m.you ? ' (você)' : ''}`;
      return item;
    }));
    $<HTMLElement>('mode').textContent = m.npcs ? 'NPCs completam o grid' : 'Racha: só os jogadores';
    $<HTMLElement>('results').textContent = results ? `Resultado: ${results}` : '';
    const go = $<HTMLButtonElement>('go');
    go.hidden = !m.host;
    go.disabled = m.players.length < m.min || m.racing;
    status(m.players.length < m.min ? `Esperando mais jogadores (mínimo ${m.min}).`
      : m.host ? 'Pode largar.' : 'Esperando quem criou a sala largar.');
    const invite = new URL(location.href);
    invite.searchParams.set('sala', m.code);
    $('invite').onclick = () => {
      navigator.clipboard.writeText(invite.href).then(() => status('Convite copiado.'), () => status(invite.href));
    };
  }

  const player = () => {
    const { model, manual } = options.choice();
    return { name: name.value, model, manual };
  };
  $('create').onclick = () => open({ t: 'create', ...player(), track: options.choice().track, npcs: npcs.checked });
  $('join').onclick = () => open({ t: 'join', ...player(), code: code.value.trim() });
  $('go').onclick = () => send({ t: 'start' });
  $('quit').onclick = () => { send({ t: 'leave' }); close(''); };

  const push = (input: Input) => {
    const next = JSON.stringify(input);
    if (next !== sent) { sent = next; send({ t: 'input', ...input }); }
  };
  // com a aba escondida os quadros param: solta os pedais no servidor
  addEventListener('blur', () => { if (session) push({ left: false, right: false, gas: false, brake: false }); });

  return {
    active: () => session !== null,
    /** Avança a corrida online; false se não há uma em andamento. */
    frame(input: Input, dt: number): boolean {
      if (!session) return false;
      push(input);
      session.frame(input, dt, now());
      return true;
    },
    shift(delta: number): boolean {
      if (!session) return false;
      if (session.race.manual) { session.shift(delta); send({ t: 'shift', delta }); }
      return true;
    },
  };
}
