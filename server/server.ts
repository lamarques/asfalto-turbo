// Ponto de entrada: lê o ambiente, sobe o servidor e trata SIGTERM/SIGINT.
import { fileURLToPath } from 'node:url';
import { createApp } from './app.ts';

// Sem variáveis de ambiente, só a origem oficial pode abrir o WebSocket.
const origins = (process.env.ALLOWED_ORIGINS ?? 'https://asfalto-turbo.lamarques.cloud').split(',').map((o) => o.trim()).filter(Boolean);
const sameOrigin = process.env.ALLOW_SAME_ORIGIN === '1'; // só para teste: aceita quem abre o servidor pelo próprio endereço

const app = createApp({
  port: Number(process.env.PORT ?? 8080),
  origins,
  sameOrigin,
  // jogo compilado (npm run build); servido pela mesma origem do WebSocket
  staticDir: process.env.STATIC_DIR ?? fileURLToPath(new URL('../dist', import.meta.url)),
});
const port = await app.listen();
console.log(`ouvindo na porta ${port} (${app.assets.size} arquivos do jogo; origens: ${origins.join(', ')}; mesma origem: ${sameOrigin ? 'sim' : 'não'})`);

let stopping = false;
async function stop() {
  if (stopping) return;
  stopping = true;
  setTimeout(() => process.exit(1), 5000).unref(); // trava de segurança, bem abaixo do prazo de 30 s da plataforma
  await app.shutdown();
  process.exit(0);
}
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
