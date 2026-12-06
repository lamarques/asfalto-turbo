// Teste de carga: jogadores falsos em salas de até 20, correndo contra um servidor de verdade.
// Uso: node carga/carga.ts --url ws://127.0.0.1:8080/ws --origin http://localhost:8080 --jogadores 50 --segundos 600 [--pid 1234] [--saida resultado.json]
// Não faz parte da imagem do servidor: roda de fora, contra qualquer endereço que aceite a origem informada.
import { readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import WebSocket from 'ws';

const { values: o } = parseArgs({
  options: {
    url: { type: 'string', default: 'ws://127.0.0.1:8080/ws' },
    origin: { type: 'string', default: 'http://localhost:8080' },
    jogadores: { type: 'string', default: '10' },
    segundos: { type: 'string', default: '60' },
    pid: { type: 'string' },
    saida: { type: 'string' },
  },
});
const PLAYERS = Number(o.jogadores), SECONDS = Number(o.segundos), GROUP = 20;
const CONNECT_PER_SECOND = 10; // abaixo do limite de 20 novas conexões por segundo do servidor

const rtts: number[] = [];
const stat = { connected: 0, refused: {} as Record<string, number>, closed: 0, errors: {} as Record<string, number>, states: 0, stalls: 0, races: 0 };
const count = (bag: Record<string, number>, key: string) => { bag[key] = (bag[key] ?? 0) + 1; };
const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const percentile = (sorted: number[], p: number) => sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] : NaN;

let stopping = false;

/** Um jogador falso. O primeiro de cada grupo cria a sala e entrega o código aos demais. */
async function bot(index: number, size: number, shared: { code?: Promise<string>; resolve?(code: string): void }) {
  const leader = index % GROUP === 0;
  const ws = new WebSocket(o.url!, { origin: o.origin });
  const opened = await new Promise<boolean>((resolve) => {
    ws.once('open', () => resolve(true));
    ws.once('unexpected-response', (_req, res) => { count(stat.refused, String(res.statusCode)); res.resume(); resolve(false); });
    ws.once('error', (e) => { count(stat.refused, (e as NodeJS.ErrnoException).code ?? 'erro'); resolve(false); });
  });
  if (!opened) return;
  stat.connected++;
  let racing = false, lastState = 0, steer = { left: false, right: false }, you = -1;
  const send = (m: object) => { if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(m)); };
  const timers = [
    setInterval(() => send({ t: 'ping', n: performance.now() }), 2000),
    setInterval(() => {
      if (!racing) return;
      const r = Math.random();
      steer = { left: r < 0.25, right: r > 0.75 };
      send({ t: 'input', ...steer, gas: true, brake: false });
    }, 500),
  ];
  ws.on('close', () => { timers.forEach(clearInterval); if (!stopping) stat.closed++; });
  ws.on('message', (data) => {
    const m = JSON.parse(String(data));
    if (m.t === 'pong') rtts.push(performance.now() - m.n);
    else if (m.t === 'error') count(stat.errors, m.message);
    else if (m.t === 'lobby') {
      you = m.you;
      if (leader && shared.resolve) { shared.resolve(m.code); shared.resolve = undefined; }
      if (m.host && !m.racing && m.players.length >= size && size >= 2) setTimeout(() => send({ t: 'start' }), 500 + Math.random() * 500);
    } else if (m.t === 'start') { racing = true; lastState = 0; stat.races += you === 0 ? 1 : 0; }
    else if (m.t === 'results') racing = false;
    else if (m.t === 'state') {
      stat.states++;
      const now = performance.now();
      if (lastState && now - lastState > 200) stat.stalls++;
      lastState = now;
    }
  });
  const base = { name: `Bot${index}`, model: index % 4, track: index % 4, npcs: true };
  if (leader) send({ t: 'create', ...base });
  else send({ t: 'join', ...base, code: await shared.code });
  await new Promise<void>((resolve) => ws.once('close', () => resolve()));
}

/** CPU (%) e memória (MB) do processo do servidor, por /proc, se --pid foi informado. */
function sampler(pid: string | undefined) {
  const samples: { cpu: number; rss: number }[] = [];
  if (!pid) return { samples, stop() {} };
  const tick = Number(process.env.CLK_TCK ?? 100);
  const read = () => {
    const fields = readFileSync(`/proc/${pid}/stat`, 'utf8').split(') ')[1].split(' ');
    const rss = Number(/VmRSS:\s+(\d+)/.exec(readFileSync(`/proc/${pid}/status`, 'utf8'))?.[1] ?? 0) / 1024;
    return { cpu: (Number(fields[11]) + Number(fields[12])) / tick, rss };
  };
  let last = read(), at = performance.now();
  const timer = setInterval(() => {
    try {
      const now = read(), t = performance.now();
      samples.push({ cpu: ((now.cpu - last.cpu) / ((t - at) / 1000)) * 100, rss: now.rss });
      last = now; at = t;
    } catch { /* processo terminou */ }
  }, 5000);
  return { samples, stop: () => clearInterval(timer) };
}

const monitor = sampler(o.pid);
const started = performance.now();
const tasks: Promise<void>[] = [];
for (let first = 0; first < PLAYERS; first += GROUP) {
  const size = Math.min(GROUP, PLAYERS - first);
  const shared: { code?: Promise<string>; resolve?(code: string): void } = {};
  shared.code = new Promise<string>((resolve) => { shared.resolve = resolve; });
  for (let i = 0; i < size; i++) {
    tasks.push(bot(first + i, size, shared));
    await pause(1000 / CONNECT_PER_SECOND);
    if (i === 0) await pause(300); // dá tempo de a sala existir
  }
}
await pause(Math.max(0, SECONDS * 1000 - (performance.now() - started)));
stopping = true;
monitor.stop();
const elapsed = (performance.now() - started) / 1000;
const sorted = [...rtts].sort((a, b) => a - b);
const cpu = monitor.samples.map((s) => s.cpu);
const result = {
  jogadoresPedidos: PLAYERS, conectados: stat.connected, recusados: stat.refused, quedas: stat.closed, erros: stat.errors,
  corridasIniciadas: stat.races, segundos: Math.round(elapsed),
  atualizacoesPorSegundoPorJogador: +(stat.states / Math.max(1, stat.connected) / elapsed).toFixed(1),
  travadasAcima200ms: stat.stalls,
  rttMs: { p50: +percentile(sorted, 0.5).toFixed(1), p95: +percentile(sorted, 0.95).toFixed(1), p99: +percentile(sorted, 0.99).toFixed(1), max: +(sorted.at(-1) ?? NaN).toFixed(1) },
  servidor: o.pid ? { cpuMediaPct: +(cpu.reduce((a, b) => a + b, 0) / Math.max(1, cpu.length)).toFixed(1), cpuMaxPct: +Math.max(...cpu).toFixed(1), memoriaMaxMB: +Math.max(...monitor.samples.map((s) => s.rss)).toFixed(1) } : 'sem --pid',
};
console.log(JSON.stringify(result, null, 2));
if (o.saida) writeFileSync(o.saida, JSON.stringify(result, null, 2));
process.exit(0);
