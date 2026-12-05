/** Endereço do WebSocket a partir do que veio em ?servidor=; null se não for válido. */
export function socketUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  const text = value.includes('://') ? value : `https://${value}`;
  if (!URL.canParse(text)) return null;
  const url = new URL(text);
  if (!['http:', 'https:', 'ws:', 'wss:'].includes(url.protocol)) return null;
  return `${url.protocol === 'http:' || url.protocol === 'ws:' ? 'ws' : 'wss'}://${url.host}/ws`;
}
