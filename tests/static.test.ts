import { describe, expect, it } from 'vitest';
import { serve, typeOf, type Asset } from '../server/static';

const text = (s: string) => new TextEncoder().encode(s);
const assets = new Map<string, Asset>([
  ['/index.html', { body: text('<html></html>'), type: typeOf('index.html') }],
  ['/assets/app-1a2b.js', { body: text('1+1'), type: typeOf('app-1a2b.js') }],
]);

function call(method: string, url: string) {
  const out = { status: 0, headers: {} as Record<string, string | number>, body: undefined as Uint8Array | undefined };
  const handled = serve(assets, { method, url }, {
    writeHead: (status, headers) => { out.status = status; out.headers = headers; },
    end: (body) => { out.body = body; },
  });
  return { handled, ...out };
}

describe('serve', () => {
  it('entrega a página na raiz, sempre revalidada', () => {
    const r = call('GET', '/');
    expect(r.handled).toBe(true);
    expect(r.headers['content-type']).toBe('text/html; charset=utf-8');
    expect(r.headers['cache-control']).toBe('no-cache');
    expect(new TextDecoder().decode(r.body)).toBe('<html></html>');
  });
  it('guarda em cache por muito tempo os arquivos com hash', () => {
    const r = call('GET', '/assets/app-1a2b.js?x=1');
    expect(r.headers['content-type']).toBe('text/javascript; charset=utf-8');
    expect(r.headers['cache-control']).toContain('immutable');
  });
  it('envia os cabeçalhos de segurança', () => {
    const h = call('GET', '/').headers;
    expect(h['x-content-type-options']).toBe('nosniff');
    expect(String(h['content-security-policy'])).toContain("default-src 'self'");
    expect(String(h['content-security-policy'])).toContain("frame-ancestors 'none'");
  });
  it('responde HEAD sem corpo', () => {
    const r = call('HEAD', '/');
    expect(r.handled).toBe(true);
    expect(r.body).toBeUndefined();
    expect(r.headers['content-length']).toBe(13);
  });
  it('não entrega o que não está na lista, nem tenta sair da pasta', () => {
    for (const url of ['/segredo', '/../server.ts', '/assets/../index.html', '/%2e%2e/server.ts', '/assets/']) {
      expect(call('GET', url).handled).toBe(false);
    }
  });
  it('ignora métodos que não sejam GET e HEAD', () => {
    expect(call('POST', '/').handled).toBe(false);
  });
});
