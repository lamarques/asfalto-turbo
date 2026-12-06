import type { Input } from './game/sim';

/** Controles de toque: alavanca redonda para a direção e botões A/B, entre os quais o dedo pode deslizar. */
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
  const releaseStick = setupStick(input);
  addEventListener('blur', () => { for (const id of [...held.keys()]) press(id); releaseStick(); });
}

/** A alavanca acompanha o dedo; a direção liga ao passar da zona morta central. */
function setupStick(input: Input) {
  const stick = document.getElementById('stick')!;
  const knob = stick.firstElementChild as HTMLElement;
  let pointer: number | null = null;
  const set = (dx: number, dy: number, radius: number) => {
    const scale = Math.min(1, radius / (Math.hypot(dx, dy) || 1));
    knob.style.transform = `translate(${dx * scale}px, ${dy * scale}px)`;
    input.left = dx < -radius * 0.25;
    input.right = dx > radius * 0.25;
  };
  const move = (e: PointerEvent) => {
    if (e.pointerId !== pointer) return;
    const r = stick.getBoundingClientRect();
    set(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2), r.width * 0.3);
  };
  const release = () => { pointer = null; stick.classList.remove('on'); set(0, 0, 1); };
  stick.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (pointer !== null) return;
    pointer = e.pointerId;
    stick.setPointerCapture(e.pointerId);
    stick.classList.add('on');
    move(e);
  });
  stick.addEventListener('pointermove', move);
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
    stick.addEventListener(t, (e) => { if (e.pointerId === pointer) release(); });
  }
  stick.addEventListener('contextmenu', (e) => e.preventDefault());
  return release;
}
