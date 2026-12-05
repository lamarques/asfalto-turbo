import { MODELS, createRace, rpm, shift, step, type Input } from './game/sim';
import { createAudio } from './audio';
import { TRACKS } from './game/tracks';
import { sideSprite } from './game/art';
import { render } from './game/render';
import { setupOnline } from './online/ui';

const canvas = document.querySelector('canvas')!;
const g = canvas.getContext('2d')!;
const input: Input = { left: false, right: false, gas: false, brake: false };
const keys: Record<string, keyof Input> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'gas', ArrowDown: 'brake' };
let race = createRace();
let model = MODELS[0];
let manual = false;
let trackIndex = 0;
let running = false;
const audio = createAudio();
const $ = <T extends HTMLElement = HTMLButtonElement>(id: string) => document.getElementById(id) as T;
const menu = $<HTMLElement>('menu');

const stars = (v: number, min: number, max: number) => '★'.repeat(1 + Math.round(((v - min) / (max - min)) * 4));
const range = (k: 'top' | 'accel' | 'grip') => [Math.min(...MODELS.map((m) => m[k])), Math.max(...MODELS.map((m) => m[k]))] as const;
for (const m of MODELS) {
  const b = document.createElement('button');
  b.innerHTML = `<b>${m.name}</b><br>Final ${stars(m.top, ...range('top'))}<br>Arranque ${stars(m.accel, ...range('accel'))}<br>Aderência ${stars(m.grip, ...range('grip'))}`;
  b.prepend(sideSprite(m.color));
  b.setAttribute('aria-pressed', String(m === model));
  b.onclick = () => {
    model = m;
    for (const other of $('cars').children) other.setAttribute('aria-pressed', String(other === b));
  };
  $('cars').append(b);
}
const showGears = () => { $('up').hidden = $('down').hidden = !manual; };
$('trans').onclick = () => {
  manual = !manual;
  $('trans').textContent = `Câmbio: ${manual ? 'manual' : 'automático'}`;
  showGears();
};
showGears();
const showTrack = () => {
  const t = TRACKS[trackIndex];
  $('track').textContent = `Pista: ${t.name} (${t.description})`;
};
$('track').onclick = () => {
  trackIndex = (trackIndex + 1) % TRACKS.length;
  showTrack();
  race = createRace(19, model, manual, TRACKS[trackIndex]); // prévia no fundo do menu
};
showTrack();
$('start').onclick = () => {
  race = createRace(19, model, manual, TRACKS[trackIndex]);
  running = true; menu.hidden = true;
  $('start').blur();
  audio.start(race.theme);
};
for (const id of ['create', 'join', 'go']) $(id).addEventListener('click', () => audio.unlock());
const online = setupOnline({
  choice: () => ({ model: MODELS.indexOf(model), manual, track: trackIndex }),
  onStart(next) {
    race = next;
    $('up').hidden = $('down').hidden = !next.manual;
    running = true; menu.hidden = true;
    (document.activeElement as HTMLElement | null)?.blur();
    audio.start(next.theme);
  },
  onEnd() { running = false; menu.hidden = false; showGears(); audio.stop(); },
});
const restart = () => {
  // no online a volta ao menu acontece quando o servidor encerra a corrida
  if (online.active()) return;
  if (running && race.player.finished !== null) { running = false; menu.hidden = false; audio.stop(); }
};
const gear = (delta: number) => { if (!online.shift(delta) && running && race.manual) shift(race, delta); };
$('up').onclick = () => gear(1);
$('down').onclick = () => gear(-1);
$('mute').onclick = () => audio.toggle();
addEventListener('keydown', (e) => {
  if (e.repeat || e.target instanceof HTMLInputElement) return;
  const k = e.key.toLowerCase();
  if (k === 'x') gear(1);
  if (k === 'z') gear(-1);
  if (k === 'm') audio.toggle();
});
document.addEventListener('visibilitychange', () => audio.pause(document.hidden));

for (const type of ['keydown', 'keyup'] as const) {
  addEventListener(type, (e) => {
    if (e.target instanceof HTMLInputElement) return;
    const k = keys[e.key];
    if (k) { input[k] = type === 'keydown'; e.preventDefault(); }
    if (e.key === 'Enter' && type === 'keydown') restart();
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
  if (running) {
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    if (!online.frame(input, dt)) step(race, input, dt);
    audio.update(rpm(race), race.countdown);
  }
  last = now;
  render(g, race);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
