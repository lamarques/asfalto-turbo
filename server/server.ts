// Servidor das corridas online: HTTP, WebSocket e o relógio das salas.
import { readdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { createHub, type Client } from './rooms.ts';
import { serve, typeOf, type Asset } from './static.ts';

const PORT = Number(process.env.PORT ?? 8080);
const ORIGINS = (process.env.ALLOWED_ORIGINS ?? 'https://lamarques.github.io,https://asfalto-turbo.lamarques.cloud').split(',');
// jogo compilado (npm run build); servido pela mesma origem do WebSocket
const DIST = process.env.STATIC_DIR ?? fileURLToPath(new URL('../dist', import.meta.url));
const MAX_CLIENTS = 60, MAX_PER_SECOND = 60, MAX_FAILED_JOINS = 5;
const hub = createHub();
const page = readFileSync(new URL('./latencia.html', import.meta.url));

/** Lê a pasta do jogo uma única vez, na largada; sem a pasta, o servidor só fala WebSocket. */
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
const assets = loadAssets(DIST);

const http = createServer((req, res) => {
  if (req.url === '/health' || req.url === '/healthz') return void res.end('ok');
  if (serve(assets, req, res)) return;
  // página de teste de latência; sem o jogo compilado ela também atende a raiz
  if (req.url === '/latencia' || (req.url === '/' && !assets.has('/index.html'))) {
    return void res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(page);
  }
  res.writeHead(404).end();
});

/** Aceita as origens configuradas e a própria página de teste. */
function allowed(origin: string | undefined, host: string | undefined): boolean {
  if (!origin) return false;
  if (ORIGINS.includes(origin)) return true;
  return URL.canParse(origin) && new URL(origin).host === host;
}

const wss = new WebSocketServer({
  server: http,
  path: '/ws',
  maxPayload: 256,
  verifyClient: ({ origin, req }: { origin: string; req: { headers: { host?: string } } }) =>
    allowed(origin, req.headers.host) && wss.clients.size < MAX_CLIENTS,
});

const alive = new WeakSet<object>();

wss.on('connection', (socket) => {
  let count = 0, failedJoins = 0;
  const reset = setInterval(() => { count = 0; }, 1000);
  const client: Client = {
    send(message) {
      // conexão lenta perde atualizações em vez de acumular memória
      if (socket.readyState === socket.OPEN && socket.bufferedAmount < 65536) socket.send(JSON.stringify(message));
    },
  };
  alive.add(socket);
  socket.on('pong', () => alive.add(socket));
  socket.on('message', (data) => {
    if (++count > MAX_PER_SECOND) return socket.close(1008, 'limite de mensagens');
    let message: unknown;
    try { message = JSON.parse(String(data)); } catch { return socket.close(1007, 'mensagem inválida'); }
    // limita quem tenta adivinhar códigos de sala
    if (!hub.receive(client, message) && ++failedJoins >= MAX_FAILED_JOINS) socket.close(1008, 'muitas tentativas');
  });
  socket.on('error', () => socket.terminate());
  socket.on('close', () => { clearInterval(reset); hub.leave(client); });
});

// derruba conexões que pararam de responder
setInterval(() => {
  for (const socket of wss.clients) {
    if (!alive.has(socket)) { socket.terminate(); continue; }
    alive.delete(socket);
    socket.ping();
  }
}, 15000);

// passo fixo: recupera o atraso do temporizador sem acumular além de 250 ms
let last = performance.now(), pending = 0;
setInterval(() => {
  const now = performance.now();
  pending = Math.min(0.25, pending + (now - last) / 1000);
  last = now;
  for (; pending >= 1 / 60; pending -= 1 / 60) hub.tick();
}, 1000 / 60);

http.listen(PORT, () => console.log(`ouvindo na porta ${PORT} (${assets.size} arquivos do jogo)`));

// desligamento: avisa os jogadores e sai logo depois
function shutdown() {
  for (const socket of wss.clients) socket.close(1001, 'servidor reiniciando');
  http.close();
  setTimeout(() => process.exit(0), 500);
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
