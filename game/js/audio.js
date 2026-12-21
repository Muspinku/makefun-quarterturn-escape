// audio.js — small synthesized sounds, no files: clicks with weight, the
// vault's deep turn, a lock's clunk, the keypad's buzz and green chime.

let audioCtx = null;

export function ensureAudio() {
  if (!audioCtx && typeof window !== 'undefined' && window.AudioContext) {
    audioCtx = new window.AudioContext();
  }
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}

function tone(freq, dur, type = 'sine', gain = 0.08, slideTo = null, delay = 0) {
  const ctx = ensureAudio();
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

export function playClick() { tone(660, 0.06, 'triangle', 0.05); }
export function playHoverTick() { tone(880, 0.03, 'sine', 0.015); }
export function playPickup() { tone(523, 0.09, 'triangle', 0.06); tone(784, 0.12, 'triangle', 0.06, null, 0.07); }
export function playError() { tone(150, 0.22, 'sawtooth', 0.05, 110); }
export function playClunk() { tone(90, 0.3, 'sine', 0.16, 55); tone(320, 0.08, 'square', 0.03); }
export function playChime() { tone(784, 0.14, 'sine', 0.07); tone(1046, 0.2, 'sine', 0.07, null, 0.1); }
export function playVaultTurn() {
  tone(64, 0.9, 'sine', 0.18, 48);
  tone(128, 0.9, 'triangle', 0.05, 96);
  for (let i = 0; i < 5; i++) tone(240 + i * 40, 0.05, 'square', 0.02, null, 0.12 * i);
}
export function playEscape() {
  [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.32, 'triangle', 0.08, null, i * 0.13));
}
