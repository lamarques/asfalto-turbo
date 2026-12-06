/** Janela deslizante: permite até `max` eventos a cada `windowMs`. O relógio é injetável para testes. */
export function createLimiter(max: number, windowMs: number, now: () => number = Date.now) {
  const times: number[] = [];
  return {
    allow(): boolean {
      const t = now();
      while (times.length && t - times[0] >= windowMs) times.shift();
      if (times.length >= max) return false;
      times.push(t);
      return true;
    },
  };
}
