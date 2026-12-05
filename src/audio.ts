// Som sintetizado com Web Audio. As trilhas estão em songs.ts.
import type { Theme } from './game/tracks';
import { SONGS, type Song } from './songs';

const hz = (note: number) => 440 * 2 ** ((note - 69) / 12);

function tone(ctx: BaseAudioContext, out: AudioNode, t: number, freq: number, length: number, volume: number, type: OscillatorType, endFreq = freq) {
  const osc = ctx.createOscillator(), gain = ctx.createGain();
  osc.type = type; osc.frequency.setValueAtTime(freq, t);
  if (endFreq !== freq) osc.frequency.exponentialRampToValueAtTime(endFreq, t + length);
  gain.gain.setValueAtTime(volume, t); gain.gain.exponentialRampToValueAtTime(0.001, t + length);
  osc.connect(gain).connect(out); osc.start(t); osc.stop(t + length);
}

const noises = new WeakMap<BaseAudioContext, AudioBuffer>();

/** Ruído filtrado, para caixa, aro e chimbal/triângulo. */
function noise(ctx: BaseAudioContext, out: AudioNode, t: number, cutoff: number, length: number, volume: number) {
  let buffer = noises.get(ctx);
  if (!buffer) {
    buffer = ctx.createBuffer(1, ctx.sampleRate / 4, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    noises.set(ctx, buffer);
  }
  const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
  source.buffer = buffer; filter.type = 'highpass'; filter.frequency.value = cutoff;
  gain.gain.setValueAtTime(volume, t); gain.gain.exponentialRampToValueAtTime(0.001, t + length);
  source.connect(filter).connect(gain).connect(out); source.start(t); source.stop(t + length);
}

/** Agenda o passo i da música no instante t. */
export function playStep(ctx: BaseAudioContext, out: AudioNode, song: Song, i: number, t: number) {
  const n = i % song.bass.length, beat = i % 16;
  if (song.bass[n]) tone(ctx, out, t, hz(song.bass[n]), song.step * song.bassLength, 0.1, song.bassWave);
  if (song.lead[n]) tone(ctx, out, t, hz(song.lead[n]), song.step * song.leadLength, 0.045, song.leadWave);
  if (song.kick[beat] === 'x') tone(ctx, out, t, 130, 0.12, 0.16, 'sine', 45);
  if (song.snare[beat] === 'x') noise(ctx, out, t, 1800, 0.09, 0.06);
  if (song.hat[beat] === 'x') noise(ctx, out, t, 7000, 0.04, 0.035);
}

export function createAudio() {
  let ctx: AudioContext | null = null;
  let master: GainNode, engine: OscillatorNode, engineGain: GainNode;
  let timer: ReturnType<typeof setInterval> | undefined;
  let muted = false, beat = 0, lastCount = 0;

  function init() {
    if (!ctx) {
      ctx = new AudioContext();
      master = ctx.createGain(); master.gain.value = muted ? 0 : 1; master.connect(ctx.destination);
      engine = ctx.createOscillator(); engine.type = 'sawtooth';
      engineGain = ctx.createGain(); engineGain.gain.value = 0;
      const filter = ctx.createBiquadFilter(); filter.frequency.value = 600;
      engine.connect(filter).connect(engineGain).connect(master); engine.start();
    }
  }

  return {
    /** Chamar num toque: o navegador só libera o som assim. */
    unlock() { init(); void ctx!.resume(); },
    start(theme: Theme) {
      const song = SONGS[theme];
      init();
      void ctx!.resume();
      clearInterval(timer); beat = 0; lastCount = 0;
      timer = setInterval(() => {
        if (ctx!.state !== 'running' || lastCount > 0) return;
        playStep(ctx!, master, song, beat++, ctx!.currentTime);
      }, song.step * 1000);
    },
    update(level: number, countdown: number) {
      if (!ctx) return;
      const count = Math.ceil(countdown);
      if (count !== lastCount) { tone(ctx, master, ctx.currentTime, hz(count ? 69 : 81), count ? 0.2 : 0.6, 0.2, 'square'); lastCount = count; }
      engine.frequency.setTargetAtTime(50 + level * 140, ctx.currentTime, 0.05);
      engineGain.gain.setTargetAtTime(0.06 + level * 0.06, ctx.currentTime, 0.1);
    },
    stop() { clearInterval(timer); if (ctx) engineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05); },
    pause(hidden: boolean) { if (ctx) void (hidden ? ctx.suspend() : ctx.resume()); },
    toggle() { muted = !muted; if (ctx) master.gain.value = muted ? 0 : 1; },
  };
}
