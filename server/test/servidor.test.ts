// Testes do servidor de verdade: HTTP, WebSocket, limites, desligamento e SIGTERM.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, it } from 'node:test';
import WebSocket from 'ws';
import { createApp } from '../app.ts';

type Message = Record<string, any>;
const ORIGIN = 'https://jogo.exemplo';
const apps: { shutdown(): Promise<void> }[] = [];
after(async () => { for (const app of apps) await app.shutdown(); });

const site = mkdtempSync(join(tmpdir(), 'jogo-'));
mkdirSync(join(site, 'assets'));
writeFileSync(join(site, 'index.html'), '<canvas></canvas>');
writeFileSync(join(site, 'assets', 'app-1a2b.js'), 'console.log(1)');

async function start(extra: Record<string, unknown> = {}) {
  const app = createApp({ origins: [ORIGIN], staticDir: site, ...extra });
  apps.push(app);
  const port = await app.listen();
  return { app, base: `http://127.0.0.1:${port}`, url: `ws://127.0.0.1:${port}/ws` };
}

/** Conexão de teste com a caixa de entrada já ligada. */
function connect(url: string, origin: string | undefined = ORIGIN, options: Record<string, unknown> = {}) {
  const ws = new WebSocket(url, { origin, ...options });
  const inbox: Message[] = [];
  const waiting: { type: string; resolve(m: Message): void }[] = [];
  ws.on('message', (data) => {
    const message = JSON.parse(String(data));
    inbox.push(message);
    for (const w of [...waiting]) if (w.type === message.t) { waiting.splice(waiting.indexOf(w), 1); w.resolve(message); }
  });
  const opened = new Promise<void>((resolve, reject) => { ws.once('open', resolve); ws.once('error', reject); });
  const closed = new Promise<{ code: number; reason: string }>((resolve) => ws.once('close', (code, reason) => resolve({ code, reason: String(reason) })));
  const next = (type: string, ms = 3000) => new Promise<Message>((resolve, reject) => {
    const found = inbox.find((m) => m.t === type);
    if (found) return resolve(found);
    waiting.push({ type, resolve });
    setTimeout(() => reject(new Error(`sem mensagem "${type}"`)), ms).unref();
  });
  const send = (message: object) => ws.send(JSON.stringify(message));
  return { ws, inbox, opened, closed, next, send };
}

/** Status HTTP devolvido quando o servidor recusa a conexão. */
function refusal(url: string, origin: string | undefined) {
  return new Promise<number>((resolve, reject) => {
    const ws = new WebSocket(url, { origin });
    ws.once('unexpected-response', (_req, res) => { resolve(res.statusCode ?? 0); res.resume(); });
    ws.once('open', () => { ws.close(); reject(new Error('conexão aceita')); });
    ws.once('error', () => {});
  });
}

describe('HTTP', () => {
  it('responde /healthz e /health', async () => {
    const { base } = await start();
    for (const path of ['/healthz', '/health']) {
      const res = await fetch(base + path);
      assert.equal(res.status, 200);
      assert.equal(await res.text(), 'ok');
    }
  });
  it('entrega o jogo com cabeçalhos de segurança e cache por tipo', async () => {
    const { base } = await start();
    const page = await fetch(base + '/');
    assert.equal(page.status, 200);
    assert.equal(await page.text(), '<canvas></canvas>');
    assert.match(page.headers.get('content-security-policy')!, /default-src 'self'/);
    assert.equal(page.headers.get('cache-control'), 'no-cache');
    const script = await fetch(base + '/assets/app-1a2b.js');
    assert.match(script.headers.get('cache-control')!, /immutable/);
  });
  it('mantém a página de latência e recusa caminhos desconhecidos', async () => {
    const { base } = await start();
    assert.equal((await fetch(base + '/latencia')).status, 200);
    for (const path of ['/segredo', '/%2e%2e/server.ts', '/assets/']) assert.equal((await fetch(base + path)).status, 404);
    assert.equal((await fetch(base + '/', { method: 'POST' })).status, 404);
  });
});

describe('origem do WebSocket', () => {
  it('aceita só a origem da lista', async () => {
    const { url } = await start();
    const ok = connect(url);
    await ok.opened; ok.ws.close();
    assert.equal(await refusal(url, 'https://outro.exemplo'), 403);
    assert.equal(await refusal(url, undefined), 403);
  });
  it('não aceita a própria origem do servidor, a menos que seja ligado', async () => {
    const strict = await start();
    assert.equal(await refusal(strict.url, strict.base), 403);
    const open = await start({ sameOrigin: true });
    const ok = connect(open.url, open.base);
    await ok.opened; ok.ws.close();
  });
});

describe('partida pelo WebSocket', () => {
  it('cria sala, entra, larga e troca mensagens nos dois sentidos', async () => {
    const { url } = await start();
    const a = connect(url), b = connect(url);
    await Promise.all([a.opened, b.opened]);
    a.send({ t: 'create', name: 'Ana', model: 0, track: 0, npcs: false });
    const lobby = await a.next('lobby');
    b.send({ t: 'join', code: lobby.code, name: 'Bia', model: 1 });
    await b.next('lobby');
    a.send({ t: 'start' });
    const [startA, startB] = await Promise.all([a.next('start'), b.next('start')]);
    assert.equal(startA.drivers.length, 2);
    assert.notEqual(startA.you, startB.you);
    await Promise.all([a.next('state'), b.next('state')]);
    a.send({ t: 'input', left: false, right: false, gas: true, brake: false });
    a.send({ t: 'ping', n: 7 });
    assert.equal((await a.next('pong')).n, 7);
    a.ws.close(); b.ws.close();
  });
});

describe('reconexão', () => {
  /** Duas conexões na corrida; devolve a de Bia já largada, e o que a Ana viu. */
  async function race(extra: Record<string, unknown> = {}) {
    const { url } = await start(extra);
    const a = connect(url), b = connect(url);
    await Promise.all([a.opened, b.opened]);
    a.send({ t: 'create', name: 'Ana', model: 0, track: 0, npcs: false });
    const lobby = await a.next('lobby');
    b.send({ t: 'join', code: lobby.code, name: 'Bia', model: 1 });
    const joined = await b.next('lobby');
    a.send({ t: 'start' });
    const [first] = await Promise.all([b.next('start'), a.next('start')]);
    return { url, a, b, token: joined.token as string, you: first.you as number };
  }

  it('entrega a cada jogador só o próprio segredo', async () => {
    const { a, b, token } = await race();
    const mine = (await a.next('lobby')).token;
    assert.match(token, /^[0-9a-f]{32}$/);
    assert.notEqual(mine, token);
    a.ws.close(); b.ws.close();
  });

  it('devolve a vaga e a largada a quem volta dentro do prazo', async () => {
    const { url, a, b, token, you } = await race();
    b.ws.terminate();
    await b.closed;
    const back = connect(url);
    await back.opened;
    back.send({ t: 'resume', token });
    const again = await back.next('start');
    assert.equal(again.you, you);
    assert.equal(again.drivers.length, 2);
    await back.next('state');
    // a Ana vê Bia de volta, sem marca de ausência
    await new Promise((resolve) => setTimeout(resolve, 100));
    const last = a.inbox.filter((m) => m.t === 'lobby').at(-1)!;
    assert.deepEqual(last.players.map((p: Message) => p.away), [false, false]);
    a.ws.close(); back.ws.close();
  });

  it('marca o jogador como ausente enquanto a vaga espera', async () => {
    const { a, b } = await race();
    b.ws.terminate();
    await b.closed;
    await new Promise((resolve) => setTimeout(resolve, 100));
    const last = a.inbox.filter((m) => m.t === 'lobby').at(-1)!;
    assert.deepEqual(last.players.map((p: Message) => p.away), [false, true]);
    a.ws.close();
  });

  it('retoma por uma nova conexão mesmo se a antiga ainda não caiu', async () => {
    const { url, a, b, token } = await race();
    const back = connect(url);
    await back.opened;
    back.send({ t: 'resume', token });
    await back.next('start');
    assert.equal((await b.closed).code, 4000);
    a.ws.close(); back.ws.close();
  });

  it('recusa segredo desconhecido e fecha quem insiste', async () => {
    const { url } = await start();
    const c = connect(url);
    await c.opened;
    c.send({ t: 'resume', token: 'x'.repeat(32) });
    assert.equal((await c.next('error')).message, 'Sessão expirada.');
    for (let i = 0; i < 6; i++) c.send({ t: 'resume', token: String(i) });
    assert.equal((await c.closed).code, 1008);
  });

  it('libera a vaga depois do prazo e invalida o segredo', async () => {
    const { url, a, b, token } = await race({ resumeSeconds: 0.2 });
    b.ws.terminate();
    await b.closed;
    await new Promise((resolve) => setTimeout(resolve, 600));
    const last = a.inbox.filter((m) => m.t === 'lobby').at(-1)!;
    assert.equal(last.players.length, 1);
    const late = connect(url);
    await late.opened;
    late.send({ t: 'resume', token });
    assert.equal((await late.next('error')).message, 'Sessão expirada.');
    a.ws.close(); late.ws.close();
  });

  it('quem sai de propósito perde a vaga na hora', async () => {
    const { url, a, b, token } = await race();
    b.send({ t: 'leave' });
    b.ws.close();
    await b.closed;
    const late = connect(url);
    await late.opened;
    late.send({ t: 'resume', token });
    assert.equal((await late.next('error')).message, 'Sessão expirada.');
    a.ws.close(); late.ws.close();
  });
});

describe('limites', () => {
  it('fecha mensagem grande demais (1009) e JSON inválido (1007)', async () => {
    const { url } = await start();
    const big = connect(url); await big.opened;
    big.ws.send(JSON.stringify({ t: 'ping', n: 'x'.repeat(300) }));
    assert.equal((await big.closed).code, 1009);
    const bad = connect(url); await bad.opened;
    bad.ws.send('isto não é json');
    assert.equal((await bad.closed).code, 1007);
  });
  it('fecha quem passa do limite de mensagens por segundo', async () => {
    const { url } = await start({ messagesPerSecond: 5 });
    const c = connect(url); await c.opened;
    for (let i = 0; i < 10; i++) c.send({ t: 'ping', n: i });
    assert.equal((await c.closed).code, 1008);
  });
  it('fecha quem tenta adivinhar códigos de sala', async () => {
    const { url } = await start();
    const c = connect(url); await c.opened;
    for (let i = 0; i < 5; i++) c.send({ t: 'join', code: 'ZZZZ', name: 'x' });
    const { code, reason } = await c.closed;
    assert.equal(code, 1008);
    assert.equal(reason, 'muitas tentativas');
  });
  it('fecha quem cria e entra em salas em ciclo', async () => {
    const { url } = await start();
    const c = connect(url); await c.opened;
    for (let i = 0; i < 11; i++) c.send({ t: 'create', name: 'x', track: 0 });
    const { code, reason } = await c.closed;
    assert.equal(code, 1008);
    assert.equal(reason, 'limite de salas');
  });
  it('recusa conexões além do limite de clientes (503) e de novas conexões por segundo (429)', async () => {
    const full = await start({ maxClients: 1 });
    const first = connect(full.url); await first.opened;
    assert.equal(await refusal(full.url, ORIGIN), 503);
    first.ws.close();
    const busy = await start({ connectionsPerSecond: 2 });
    const a = connect(busy.url), b = connect(busy.url);
    await Promise.all([a.opened, b.opened]);
    assert.equal(await refusal(busy.url, ORIGIN), 429);
    a.ws.close(); b.ws.close();
  });
  it('derruba conexão que não responde ao heartbeat', async () => {
    const { url } = await start({ heartbeatMs: 100 });
    const mute = connect(url, ORIGIN, { autoPong: false });
    await mute.opened;
    const started = Date.now();
    await mute.closed;
    assert.ok(Date.now() - started < 1500);
  });
});

describe('desligamento', () => {
  it('avisa os jogadores com o código 1001', async () => {
    const { app, url } = await start();
    const c = connect(url); await c.opened;
    const started = Date.now();
    await app.shutdown();
    const { code, reason } = await c.closed;
    assert.equal(code, 1001);
    assert.equal(reason, 'servidor reiniciando');
    assert.ok(Date.now() - started < 2500);
  });
  it('trata SIGTERM no processo: avisa o jogador e sai com código 0', async () => {
    const child = spawn(process.execPath, ['server.ts'], {
      cwd: new URL('..', import.meta.url),
      env: { ...process.env, PORT: '0', ALLOWED_ORIGINS: ORIGIN, STATIC_DIR: site },
      stdio: ['ignore', 'pipe', 'inherit'],
    });
    const port = await new Promise<number>((resolve, reject) => {
      let output = '';
      child.stdout.on('data', (d) => { output += d; const m = output.match(/porta (\d+)/); if (m) resolve(Number(m[1])); });
      child.once('exit', () => reject(new Error('o servidor encerrou antes de subir')));
    });
    const c = connect(`ws://127.0.0.1:${port}/ws`); await c.opened;
    const exited = new Promise<number | null>((resolve) => child.once('exit', (code) => resolve(code)));
    const started = Date.now();
    child.kill('SIGTERM');
    assert.equal((await c.closed).code, 1001);
    assert.equal(await exited, 0);
    assert.ok(Date.now() - started < 5000);
  });
});
