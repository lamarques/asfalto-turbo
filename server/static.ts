// Entrega os arquivos do jogo a partir da memória: nenhuma leitura de disco por requisição
// e nenhum caminho vindo do cliente chega ao sistema de arquivos.

export interface Asset { body: Uint8Array; type: string }
interface Req { method?: string; url?: string }
interface Res { writeHead(status: number, headers: Record<string, string | number>): unknown; end(body?: Uint8Array): unknown }

const TYPES: Record<string, string> = {
  html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8',
  json: 'application/json; charset=utf-8', svg: 'image/svg+xml', png: 'image/png', ico: 'image/x-icon',
  webmanifest: 'application/manifest+json', txt: 'text/plain; charset=utf-8',
};

/** Tipo de conteúdo pela extensão do arquivo. */
export const typeOf = (path: string) => TYPES[path.split('.').pop() ?? ''] ?? 'application/octet-stream';

// O jogo só carrega scripts, estilos e imagens da própria origem e fala com o servidor por WebSocket.
const SECURITY = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'content-security-policy':
    "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' ws: wss:; " +
    "frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
};

/** Responde GET e HEAD de um arquivo conhecido; devolve false se o caminho não existe. */
export function serve(assets: Map<string, Asset>, req: Req, res: Res): boolean {
  if (req.method !== 'GET' && req.method !== 'HEAD') return false;
  const path = (req.url ?? '/').split('?')[0];
  const asset = assets.get(path === '/' ? '/index.html' : path);
  if (!asset) return false;
  res.writeHead(200, {
    ...SECURITY,
    'content-type': asset.type,
    'content-length': asset.body.length,
    // arquivos de /assets/ levam hash no nome; a página principal sempre é revalidada
    'cache-control': path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
  });
  res.end(req.method === 'HEAD' ? undefined : asset.body);
  return true;
}
