import { describe, expect, it } from 'vitest';
import { TRACKS } from '../src/game/tracks';
import { SONGS } from '../src/songs';

describe('trilhas', () => {
  it('cada pista tem uma trilha com compassos completos', () => {
    for (const { theme } of TRACKS) {
      const s = SONGS[theme];
      expect(s.bass.length % 16).toBe(0);
      expect(s.lead.length).toBe(s.bass.length);
      for (const drum of [s.kick, s.snare, s.hat]) expect(drum).toMatch(/^[x.]{16}$/);
      expect([...s.bass, ...s.lead].every((n) => Number.isInteger(n) && n >= 0 && n < 128)).toBe(true);
    }
  });
});
