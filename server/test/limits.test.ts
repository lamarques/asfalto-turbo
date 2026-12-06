import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createLimiter } from '../limits.ts';

describe('createLimiter', () => {
  it('permite até o máximo dentro da janela e libera depois dela', () => {
    let t = 0;
    const limiter = createLimiter(3, 1000, () => t);
    assert.deepEqual([limiter.allow(), limiter.allow(), limiter.allow(), limiter.allow()], [true, true, true, false]);
    t = 999;
    assert.equal(limiter.allow(), false);
    t = 1000;
    assert.equal(limiter.allow(), true);
  });
  it('conta cada janela de forma deslizante', () => {
    let t = 0;
    const limiter = createLimiter(2, 100, () => t);
    limiter.allow(); t = 60; limiter.allow();
    t = 110; // o primeiro já saiu, o segundo ainda conta
    assert.equal(limiter.allow(), true);
    assert.equal(limiter.allow(), false);
  });
});
