import type { Audio3, Spot } from '../audio.ts';

// One plain function per cue of the Tramway Square rework, so the game state can call them without holding the audio engine.
let audio: Audio3 | null = null;
let ticking = 0;
let freezeTimer = 0;

export function bindCues(a: Audio3): void {
  audio = a;
}

// The tower's one deep bell. The caller says where it is only if it is not simply everywhere.
export function toll(at?: Spot): void {
  audio?.play('toll', { gain: 1.35, at, near: 70, echo: 1.3, exact: true });
}

// All creature voices cut for the toll; the 3 s freeze is the caller's, and a timer opens them again if the caller forgets.
export function tollFreeze(on: boolean): void {
  window.clearTimeout(freezeTimer);
  audio?.gateVoices(!on, on ? 0.05 : 0.4);
  if (on) freezeTimer = window.setTimeout(() => audio?.gateVoices(true, 0.4), 4000);
}

// The clock above the square, once a second, until told to stop (a boss is coming).
export function clockTick(on: boolean): void {
  window.clearInterval(ticking);
  ticking = 0;
  if (!on) return;
  ticking = window.setInterval(() => audio?.play('clock-tick', { gain: 0.5, at: [0, 9, 0], near: 14, echo: 0.5 }), 1000);
}

// Pull cord, a cough, then the engine taking hold and settling into its hum.
export function generatorStart(at?: Spot): void {
  if (!audio) return;
  audio.play('gen-start', { gain: 0.95, at, near: 9, echo: 0.5 });
  audio.bedLevel('hum', 0, 0.1);
  window.setTimeout(() => audio?.bedLevel('hum', 1.2, 3), 4500);
}

export function generatorStop(): void {
  audio?.bedLevel('hum', 0, 1);
}

// Two small dings from the tram, a little apart.
export function tramDing(at?: Spot): void {
  audio?.play('tram-ding', { gain: 0.9, at, near: 10, echo: 0.6 });
  audio?.play('tram-ding', { gain: 0.8, at, near: 10, echo: 0.6, delay: 0.85, rate: 1.04 });
}

// A music box that slows as it runs down.
export function musicBox(at?: Spot): void {
  const v = audio?.voice('musicbox', { gain: 0.8, at, near: 5, echo: 0.6, exact: true });
  if (!v || !audio) return;
  const t = audio.now;
  v.src.playbackRate.setValueAtTime(1, t);
  v.src.playbackRate.linearRampToValueAtTime(0.45, t + 2.2);
}
