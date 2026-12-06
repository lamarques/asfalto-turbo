import type { Input } from './game/sim';

/** Botões de toque: o dedo pode deslizar entre os dois botões do mesmo grupo sem levantar. */
export function setupPad(input: Input) {
  const held = new Map<number, HTMLButtonElement>();
  const buttons = [...document.querySelectorAll<HTMLButtonElement>('button[data-key]')];
  const sync = (b: HTMLButtonElement) => {
    const on = [...held.values()].includes(b);
    input[b.dataset.key as keyof Input] = on;
    b.classList.toggle('on', on);
  };
  const press = (id: number, next?: HTMLButtonElement) => {
    const prev = held.get(id);
    if (prev === next) return;
    if (next) held.set(id, next); else held.delete(id);
    if (prev) sync(prev);
    if (next) sync(next);
  };
  const nearest = (group: Element, x: number, y: number) => {
    const distance = (b: Element) => {
      const r = b.getBoundingClientRect();
      return Math.hypot(x - (r.left + r.width / 2), y - (r.top + r.height / 2));
    };
    return [...group.querySelectorAll('button')].sort((a, b) => distance(a) - distance(b))[0];
  };
  for (const b of buttons) {
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); press(e.pointerId, b); });
    b.addEventListener('pointermove', (e) => {
      if (held.has(e.pointerId)) press(e.pointerId, nearest(b.parentElement!, e.clientX, e.clientY));
    });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      b.addEventListener(t, (e) => press(e.pointerId));
    }
    b.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  addEventListener('blur', () => { for (const id of [...held.keys()]) press(id); });
}
