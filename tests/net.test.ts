import { describe, expect, it } from 'vitest';
import { SAME_ORIGIN, socketUrl } from '../src/online/net';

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
