// Servidor das corridas online: HTTP, WebSocket e o relógio das salas.
// Sem leitura de ambiente aqui: server.ts monta a configuração e liga os sinais do sistema.
import { readdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, relative, sep } from 'node:path';
import { WebSocketServer } from 'ws';
import { createLimiter } from './limits.ts';
import { RESUME_SECONDS, createHub, type Client } from './rooms.ts';
import { serve, typeOf, type Asset } from './static.ts';

export interface Config {
  port: number;
  /** origens (protocolo e domínio) autorizadas a abrir o WebSocket */
  origins: string[];
  /** aceita também quem abriu a página neste mesmo servidor; só para teste e desenvolvimento */
  sameOrigin: boolean;
  /** pasta do jogo compilado; sem ela o servidor só fala WebSocket */
  staticDir?: string;
  maxClients: number;
  /** intervalo do ping que derruba conexões mortas */
  heartbeatMs: number;
  messagesPerSecond: number;
  connectionsPerSecond: number;
  /** quanto tempo a vaga espera por quem perdeu a conexão */
  resumeSeconds: number;
}

const MAX_FAILED_JOINS = 5;
const ROOM_ACTIONS_PER_MINUTE = 10, ROOM_CREATIONS_PER_MINUTE = 30;

/** Lê a pasta do jogo uma única vez, na largada. */
function loadAssets(dir: string): Map<string, Asset> {
  const assets = new Map<string, Asset>();
  const walk = (folder: string) => {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      const path = join(folder, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (entry.isFile()) assets.set('/' + relative(dir, path).split(sep).join('/'), { body: readFileSync(path), type: typeOf(extname(path)) });
    }
  };
  try { walk(dir); } catch { /* sem pasta do jogo */ }
  return assets;
}

export function createApp(options: Partial<Config> & Pick<Config, 'origins'>) {
  const config: Config = {
    port: 0, sameOrigin: false, maxClients: 60, heartbeatMs: 25_000, messagesPerSecond: 60, connectionsPerSecond: 20, resumeSeconds: RESUME_SECONDS,
    ...options,
  };
  const hub = createHub({ resumeSeconds: config.resumeSeconds });
  const assets = config.staticDir ? loadAssets(config.staticDir) : new Map<string, Asset>();
  const page = readFileSync(new URL('./latencia.html', import.meta.url));
  // limites globais: valem para todos, pois atrás do proxy ainda não há IP de cliente confiável
  const connections = createLimiter(config.connectionsPerSecond, 1000);
  const creations = createLimiter(ROOM_CREATIONS_PER_MINUTE, 60_000);
  let closing = false;

  const http = createServer((req, res) => {
    if (req.url === '/health' || req.url === '/healthz') return void res.end('ok');
    if (serve(assets, req, res)) return;
    // página de teste de latência; sem o jogo compilado ela também atende a raiz
    if (req.url === '/latencia' || (req.url === '/' && !assets.has('/index.html'))) {
      return void res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(page);
    }
    res.writeHead(404).end();
  });

  /** A origem precisa estar na lista; comparar com o Host só vale quando explicitamente ligado. */
  function allowed(origin: string | undefined, host: string | undefined): boolean {
    if (!origin) return false;
    if (config.origins.includes(origin)) return true;
    return config.sameOrigin && URL.canParse(origin) && new URL(origin).host === host;
  }

  const wss = new WebSocketServer({
    server: http,
    path: '/ws',
    maxPayload: 256,
    verifyClient: ({ origin, req }: { origin: string; req: { headers: { host?: string } } }, done: (ok: boolean, code?: number, reason?: string) => void) => {
      if (closing) return done(false, 503, 'Servidor reiniciando');
      if (!allowed(origin, req.headers.host)) return done(false, 403, 'Origem não permitida');
      if (wss.clients.size >= config.maxClients) return done(false, 503, 'Servidor cheio');
      if (!connections.allow()) return done(false, 429, 'Muitas conexões');
      done(true);
    },
  });

  const alive = new WeakSet<object>();

  wss.on('connection', (socket) => {
    let count = 0, failedJoins = 0;
    const roomActions = createLimiter(ROOM_ACTIONS_PER_MINUTE, 60_000);
    const reset = setInterval(() => { count = 0; }, 1000);
    const client: Client = {
      close() { socket.close(4000, 'substituída por nova conexão'); },
      send(message) {
        // conexão lenta perde atualizações em vez de acumular memória
        if (socket.readyState === socket.OPEN && socket.bufferedAmount < 65536) socket.send(JSON.stringify(message));
      },
    };
    alive.add(socket);
    socket.on('pong', () => alive.add(socket));
    socket.on('message', (data) => {
      if (++count > config.messagesPerSecond) return socket.close(1008, 'limite de mensagens');
      let message: unknown;
      try { message = JSON.parse(String(data)); } catch { return socket.close(1007, 'mensagem inválida'); }
      const type = typeof message === 'object' && message !== null ? (message as { t?: unknown }).t : undefined;
      if (type === 'create' || type === 'join' || type === 'resume') {
        // quem fica criando e entrando em salas em ciclo é derrubado
        if (!roomActions.allow()) return socket.close(1008, 'limite de salas');
        if (type === 'create' && !creations.allow()) return client.send({ t: 'error', message: 'Muitas salas criadas agora. Tente em instantes.' });
      }
      // limita quem tenta adivinhar códigos de sala
      if (!hub.receive(client, message) && ++failedJoins >= MAX_FAILED_JOINS) socket.close(1008, 'muitas tentativas');
    });
    socket.on('error', () => socket.terminate());
    socket.on('close', () => { clearInterval(reset); hub.detach(client); });
  });

  // derruba conexões que pararam de responder
  const heartbeat = setInterval(() => {
    for (const socket of wss.clients) {
      if (!alive.has(socket)) { socket.terminate(); continue; }
      alive.delete(socket);
      socket.ping();
    }
  }, config.heartbeatMs);

  // passo fixo: recupera o atraso do temporizador sem acumular além de 250 ms
  let last = performance.now(), pending = 0;
  const clock = setInterval(() => {
    const now = performance.now();
    pending = Math.min(0.25, pending + (now - last) / 1000);
    last = now;
    for (; pending >= 1 / 60; pending -= 1 / 60) hub.tick();
  }, 1000 / 60);

  return {
    hub,
    assets,
    /** Começa a escutar e devolve a porta (útil com porta 0). */
    listen: () => new Promise<number>((resolve) => http.listen(config.port, () => resolve((http.address() as { port: number }).port))),
    /** Avisa os jogadores (código 1001), espera até 2 s o fechamento e encerra tudo. */
    async shutdown() {
      closing = true;
      clearInterval(heartbeat);
      clearInterval(clock);
      for (const socket of wss.clients) socket.close(1001, 'servidor reiniciando');
      const deadline = Date.now() + 2000;
      while (wss.clients.size && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 25));
      for (const socket of wss.clients) socket.terminate();
      wss.close();
      await new Promise<void>((resolve) => { http.close(() => resolve()); http.closeAllConnections(); });
    },
  };
}
