// Servidor mínimo para medir latência. Ainda não há salas nem corrida.
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { WebSocketServer } from 'ws';

const PORT = Number(process.env.PORT ?? 8080);
const ORIGINS = (process.env.ALLOWED_ORIGINS ?? 'https://lamarques.github.io').split(',');
const MAX_CLIENTS = 50, MAX_PER_SECOND = 30;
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

wss.on('connection', (socket) => {
  let count = 0;
  const reset = setInterval(() => { count = 0; }, 1000);
  socket.on('message', (data, isBinary) => {
    if (++count > MAX_PER_SECOND) return socket.close(1008, 'limite de mensagens');
    socket.send(data, { binary: isBinary });
  });
  socket.on('error', () => socket.terminate());
  socket.on('close', () => clearInterval(reset));
});

http.listen(PORT, () => console.log(`ouvindo na porta ${PORT}`));
process.on('SIGTERM', () => process.exit(0));
