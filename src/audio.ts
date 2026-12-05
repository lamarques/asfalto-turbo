// Som sintetizado com Web Audio. A melodia é original deste projeto.
const BASS = [40, 40, 52, 40, 43, 43, 55, 43, 45, 45, 57, 45, 38, 38, 50, 47];
const LEAD = [64, 0, 67, 71, 0, 69, 67, 0, 69, 72, 0, 76, 74, 0, 71, 66];
const hz = (note: number) => 440 * 2 ** ((note - 69) / 12);

export function createAudio() {
  let ctx: AudioContext | null = null;
  let master: GainNode, engine: OscillatorNode, engineGain: GainNode;
  let timer: ReturnType<typeof setInterval> | undefined;
  let muted = false, beat = 0, lastCount = 0;

  function tone(note: number, length: number, volume: number, type: OscillatorType) {
    const osc = ctx!.createOscillator(), gain = ctx!.createGain(), t = ctx!.currentTime;
    osc.type = type; osc.frequency.value = hz(note);
    gain.gain.setValueAtTime(volume, t); gain.gain.exponentialRampToValueAtTime(0.001, t + length);
    osc.connect(gain).connect(master); osc.start(t); osc.stop(t + length);
  }

  return {
    start() {
      if (!ctx) {
        ctx = new AudioContext();
        master = ctx.createGain(); master.gain.value = muted ? 0 : 1; master.connect(ctx.destination);
        engine = ctx.createOscillator(); engine.type = 'sawtooth';
        engineGain = ctx.createGain(); engineGain.gain.value = 0;
        const filter = ctx.createBiquadFilter(); filter.frequency.value = 600;
        engine.connect(filter).connect(engineGain).connect(master); engine.start();
      }
      void ctx.resume();
      clearInterval(timer); beat = 0; lastCount = 0;
      timer = setInterval(() => {
        if (ctx!.state !== 'running' || lastCount > 0) return;
        const i = beat++ % BASS.length;
        tone(BASS[i], 0.14, 0.09, 'square');
        if (LEAD[i]) tone(LEAD[i], 0.2, 0.05, 'triangle');
      }, 150);
    },
    update(level: number, countdown: number) {
      if (!ctx) return;
      const count = Math.ceil(countdown);
      if (count !== lastCount) { tone(count ? 69 : 81, count ? 0.2 : 0.6, 0.2, 'square'); lastCount = count; }
      engine.frequency.setTargetAtTime(50 + level * 140, ctx.currentTime, 0.05);
      engineGain.gain.setTargetAtTime(0.06 + level * 0.06, ctx.currentTime, 0.1);
    },
    stop() { clearInterval(timer); if (ctx) engineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05); },
    pause(hidden: boolean) { if (ctx) void (hidden ? ctx.suspend() : ctx.resume()); },
    toggle() { muted = !muted; if (ctx) master.gain.value = muted ? 0 : 1; },
  };
}
