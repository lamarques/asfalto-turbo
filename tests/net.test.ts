import { describe, expect, it } from 'vitest';
import { GIVE_UP_MS, NO_RETRY, SAME_ORIGIN, backoff, socketUrl } from '../src/online/net';

describe('socketUrl', () => {
  it('monta o endereço do WebSocket', () => {
    expect(socketUrl('exemplo.trycloudflare.com')).toBe('wss://exemplo.trycloudflare.com/ws');
    expect(socketUrl('http://localhost:8080')).toBe('ws://localhost:8080/ws');
  });
  it('rejeita valores vazios, inválidos e de outros protocolos', () => {
    expect(socketUrl(null)).toBeNull();
    expect(socketUrl('')).toBeNull();
    expect(socketUrl('ftp://exemplo.com')).toBeNull();
  });
  it('usa a origem da própria página quando pedido', () => {
    expect(socketUrl(SAME_ORIGIN, 'https://asfalto-turbo.lamarques.cloud')).toBe('wss://asfalto-turbo.lamarques.cloud/ws');
    expect(socketUrl(SAME_ORIGIN, 'http://localhost:8080')).toBe('ws://localhost:8080/ws');
    expect(socketUrl(SAME_ORIGIN)).toBeNull();
  });
});

describe('reconexão', () => {
  it('espera mais a cada falha, até o teto de 8 s', () => {
    expect([0, 1, 2, 3, 4, 5, 10].map(backoff)).toEqual([500, 1000, 2000, 4000, 8000, 8000, 8000]);
  });
  it('desiste depois que o servidor já teria liberado a vaga (20 s)', () => {
    expect(GIVE_UP_MS).toBeGreaterThan(20_000);
  });
  it('não tenta de novo quando o servidor recusou de propósito', () => {
    expect(NO_RETRY.has(1008)).toBe(true);
    expect(NO_RETRY.has(1001)).toBe(false);
    expect(NO_RETRY.has(1006)).toBe(false);
  });
});
