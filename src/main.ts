import { createRace, step, type Input } from './game/sim';
import { render } from './game/render';

const canvas = document.querySelector('canvas')!;
const g = canvas.getContext('2d')!;
const input: Input = { left: false, right: false, gas: false, brake: false };
const keys: Record<string, keyof Input> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'gas', ArrowDown: 'brake' };
let race = createRace();
const restart = () => { if (race.player.finished !== null) race = createRace(); };

for (const type of ['keydown', 'keyup'] as const) {
  addEventListener(type, (e) => {
    const k = keys[e.key];
    if (k) { input[k] = type === 'keydown'; e.preventDefault(); }
    if (e.key === 'Enter') restart();
  });
}
for (const b of document.querySelectorAll<HTMLButtonElement>('button[data-key]')) {
  const k = b.dataset.key as keyof Input;
  b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); input[k] = true; });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, () => { input[k] = false; });
}
canvas.addEventListener('pointerdown', restart);
addEventListener('blur', () => { input.left = input.right = input.gas = input.brake = false; });

let last = performance.now();
function frame(now: number) {
  step(race, input, Math.min(0.05, Math.max(0, (now - last) / 1000)));
  last = now;
  render(g, race);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
