/** Valor que manda usar o servidor que entregou a própria página. */
export const SAME_ORIGIN = 'mesma-origem';

/** Endereço do WebSocket a partir do que veio em ?servidor=; null se não for válido. */
export function socketUrl(value: string | null | undefined, origin = ''): string | null {
  if (!value) return null;
  const text = value === SAME_ORIGIN ? origin : value.includes('://') ? value : `https://${value}`;
  if (!URL.canParse(text)) return null;
  const url = new URL(text);
  if (!['http:', 'https:', 'ws:', 'wss:'].includes(url.protocol)) return null;
  return `${url.protocol === 'http:' || url.protocol === 'ws:' ? 'ws' : 'wss'}://${url.host}/ws`;
}

/** Quanto esperar antes da tentativa `attempt` (0, 1, 2...) de reconexão: dobra a cada falha, até 8 s. */
export function backoff(attempt: number): number {
  return Math.min(8000, 500 * 2 ** attempt);
}

/** Depois de tanto tempo sem conexão (um pouco acima do que o servidor guarda a vaga) desistimos. */
export const GIVE_UP_MS = 25_000;

/** Códigos em que o servidor recusou o cliente de propósito: tentar de novo só repetiria o problema. */
export const NO_RETRY = new Set([1007, 1008, 1009]);
