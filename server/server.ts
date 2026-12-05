// Servidor das corridas online: HTTP, WebSocket e o relógio das salas.
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { WebSocketServer } from 'ws';
import { createHub, type Client } from './rooms.ts';

const PORT = Number(process.env.PORT ?? 8080);
const ORIGINS = (process.env.ALLOWED_ORIGINS ?? 'https://lamarques.github.io').split(',');
const MAX_CLIENTS = 60, MAX_PER_SECOND = 60, MAX_FAILED_JOINS = 5;
const hub = createHub();
const page = readFileSync(new URL('./latencia.html', import.meta.url));

const http = createServer((req, res) => {
  if (req.url === '/health') return void res.end('ok');
  if (req.url !== '/') return void res.writeHead(404).end();
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(page);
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

http.listen(PORT, () => console.log(`ouvindo na porta ${PORT}`));
process.on('SIGTERM', () => process.exit(0));
