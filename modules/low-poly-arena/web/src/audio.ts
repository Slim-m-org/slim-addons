import { SNIPER } from './combat.ts';

// Every sound is synthesised here: noise bursts and short oscillators, so the page needs no audio files.

export class Audio3 {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  volume = 0.7;
  private stepLeft = 0;

  start(): void {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    try {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      const comp = this.ctx.createDynamicsCompressor();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume;
      this.master.connect(comp);
      comp.connect(this.ctx.destination);
      const len = this.ctx.sampleRate;
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    } catch {
      this.ctx = null;
    }
  }

  setVolume(v: number): void {
    this.volume = v;
    if (this.master) this.master.gain.value = v;
  }

  private out(gain: number, pan: number): { g: GainNode; end: AudioNode } | null {
    const c = this.ctx;
    if (!c || !this.master || gain < 0.01) return null;
    const g = c.createGain();
    g.gain.value = gain;
    if (c.createStereoPanner) {
      const p = c.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      g.connect(p);
      p.connect(this.master);
      return { g, end: p };
    }
    g.connect(this.master);
    return { g, end: g };
  }

  private burst(dur: number, freq: number, q: number, gain: number, pan: number, type: BiquadFilterType = 'lowpass', sweep = 0.4): void {
    const c = this.ctx;
    const o = this.out(gain, pan);
    if (!c || !o || !this.noise) return;
    const src = c.createBufferSource();
    src.buffer = this.noise;
    const f = c.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(freq, c.currentTime);
    f.frequency.exponentialRampToValueAtTime(Math.max(60, freq * sweep), c.currentTime + dur);
    o.g.gain.setValueAtTime(gain, c.currentTime);
    o.g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
    src.connect(f);
    f.connect(o.g);
    src.start(c.currentTime, Math.random() * 0.5);
    src.stop(c.currentTime + dur + 0.05);
  }

  private tone(freq: number, to: number, dur: number, gain: number, pan: number, type: OscillatorType = 'sine'): void {
    const c = this.ctx;
    const o = this.out(gain, pan);
    if (!c || !o) return;
    const osc = c.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, c.currentTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), c.currentTime + dur);
    o.g.gain.setValueAtTime(gain, c.currentTime);
    o.g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
    osc.connect(o.g);
    osc.start();
    osc.stop(c.currentTime + dur + 0.02);
  }

  shot(weapon: number, dist: number, pan: number): void {
    if (weapon === SNIPER) {
      // A rifle heard across the valley arrives after the bullet does.
      window.setTimeout(() => this.longShot(dist, pan), (dist / 343) * 1000);
      return;
    }
    const g = 1 / (1 + dist / 10);
    if (weapon === 0) {
      this.burst(0.16, 5200, 0.8, 0.5 * g, pan, 'lowpass', 0.12);
      this.tone(180, 55, 0.12, 0.45 * g, pan, 'triangle');
    } else {
      this.burst(0.34, 3200, 0.7, 0.8 * g, pan, 'lowpass', 0.07);
      this.tone(120, 38, 0.3, 0.7 * g, pan, 'sawtooth');
    }
  }

  private longShot(dist: number, pan: number): void {
    const g = 1 / (1 + dist / 70);
    this.burst(0.12, 7000, 0.7, 0.9 * g, pan, 'lowpass', 0.2);
    this.burst(0.9, 1500, 0.6, 0.5 * g, pan, 'lowpass', 0.08);
    this.tone(150, 34, 0.35, 0.7 * g, pan, 'triangle');
    if (dist < 1) window.setTimeout(() => this.bolt(), 420);
  }

  private bolt(): void {
    this.burst(0.05, 2600, 3, 0.3, 0.1, 'bandpass', 0.7);
    window.setTimeout(() => this.burst(0.05, 1900, 3, 0.34, 0.1, 'bandpass', 0.7), 260);
  }

  // Wind in the trees and a bird now and then.
  private wind: AudioBufferSourceNode | null = null;
  private birdLeft = 4;

  ambience(on: boolean, dt: number): void {
    const c = this.ctx;
    if (!c || !this.master || !this.noise) return;
    if (!on) {
      this.wind?.stop();
      this.wind = null;
      return;
    }
    if (!this.wind) {
      const src = c.createBufferSource();
      src.buffer = this.noise;
      src.loop = true;
      const f = c.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 320;
      const g = c.createGain();
      g.gain.value = 0.05;
      src.connect(f);
      f.connect(g);
      g.connect(this.master);
      src.start();
      this.wind = src;
    }
    this.birdLeft -= dt;
    if (this.birdLeft > 0) return;
    this.birdLeft = 5 + Math.random() * 9;
    const pan = Math.random() * 1.6 - 0.8;
    const pitch = 2300 + Math.random() * 1200;
    for (let i = 0; i < 3; i++) window.setTimeout(() => this.tone(pitch, pitch * (i & 1 ? 1.25 : 0.82), 0.09, 0.035, pan), i * 130);
  }

  hit(head: boolean, kill: boolean): void {
    this.tone(kill ? 1100 : head ? 1500 : 900, kill ? 1500 : head ? 1500 : 700, kill ? 0.18 : 0.06, 0.3, 0, 'square');
    if (kill) this.tone(1500, 1900, 0.2, 0.2, 0, 'triangle');
  }

  hurt(): void {
    this.burst(0.18, 700, 1.5, 0.5, 0, 'lowpass', 0.3);
    this.tone(140, 70, 0.2, 0.35, 0, 'sawtooth');
  }

  pickup(kind: number): void {
    this.tone(kind === 0 ? 520 : 380, kind === 0 ? 880 : 640, 0.16, 0.3, 0, 'triangle');
    window.setTimeout(() => this.tone(kind === 0 ? 880 : 640, kind === 0 ? 1320 : 900, 0.14, 0.25, 0, 'triangle'), 80);
  }

  reload(): void {
    this.burst(0.05, 2400, 3, 0.35, 0, 'bandpass', 0.7);
    window.setTimeout(() => this.burst(0.06, 1800, 3, 0.4, 0, 'bandpass', 0.6), 650);
    window.setTimeout(() => this.burst(0.05, 3000, 3, 0.35, 0, 'bandpass', 0.6), 1150);
  }

  death(): void {
    this.tone(260, 50, 0.7, 0.4, 0, 'sawtooth');
    this.burst(0.5, 900, 1, 0.3, 0, 'lowpass', 0.2);
  }

  spawn(): void {
    this.tone(300, 900, 0.3, 0.2, 0, 'sine');
  }

  round(win: boolean): void {
    const notes = win ? [523, 659, 784, 1047] : [392, 330, 262];
    notes.forEach((f, i) => window.setTimeout(() => this.tone(f, f, 0.22, 0.25, 0, 'triangle'), i * 140));
  }

  jump(): void {
    this.burst(0.08, 900, 1, 0.12, 0, 'bandpass', 0.7);
  }

  land(): void {
    this.burst(0.1, 500, 1, 0.3, 0, 'lowpass', 0.4);
  }

  footstep(dt: number, speed: number, grounded: boolean): void {
    if (!grounded || speed < 1) {
      this.stepLeft = 0.1;
      return;
    }
    this.stepLeft -= dt * speed;
    if (this.stepLeft <= 0) {
      this.stepLeft = 2.2;
      this.burst(0.07, 420 + Math.random() * 120, 1, 0.12, 0, 'lowpass', 0.5);
    }
  }
}
