// All sound is made here from oscillators, so the page ships no audio files.

type Wave = OscillatorType;

interface Note { f: number; at: number; len: number; wave?: Wave; vol?: number }

const CUES: Record<string, Note[]> = {
  click: [{ f: 880, at: 0, len: 0.05, wave: 'triangle', vol: 0.5 }],
  pick: [{ f: 523, at: 0, len: 0.08 }, { f: 784, at: 0.07, len: 0.12 }],
  ding: [{ f: 988, at: 0, len: 0.12 }, { f: 1319, at: 0.09, len: 0.22 }],
  mine: [{ f: 523, at: 0, len: 0.12 }, { f: 659, at: 0.09, len: 0.12 }, { f: 784, at: 0.18, len: 0.12 }, { f: 1047, at: 0.27, len: 0.4 }],
  tick: [{ f: 1200, at: 0, len: 0.04, wave: 'square', vol: 0.25 }],
  hint: [{ f: 1568, at: 0, len: 0.08, wave: 'sine' }, { f: 2093, at: 0.07, len: 0.18, wave: 'sine' }],
  'phase-choose': [{ f: 392, at: 0, len: 0.15, wave: 'triangle' }, { f: 587, at: 0.12, len: 0.25, wave: 'triangle' }],
  'phase-draw': [{ f: 330, at: 0, len: 0.07, wave: 'triangle', vol: 0.6 }, { f: 494, at: 0.08, len: 0.15, wave: 'triangle', vol: 0.6 }],
  'phase-reveal': [{ f: 220, at: 0, len: 0.4, wave: 'sine', vol: 0.9 }, { f: 330, at: 0.05, len: 0.4, wave: 'sine', vol: 0.5 }],
  'phase-results': [{ f: 523, at: 0, len: 0.15 }, { f: 659, at: 0.14, len: 0.15 }, { f: 784, at: 0.28, len: 0.15 }, { f: 1047, at: 0.42, len: 0.15 }, { f: 784, at: 0.56, len: 0.1 }, { f: 1047, at: 0.66, len: 0.6 }],
  'phase-lobby': [],
  nope: [{ f: 196, at: 0, len: 0.12, wave: 'sawtooth', vol: 0.3 }],
};

// A slow four chord loop with a soft arpeggio on top.
const CHORDS: number[][] = [[220, 261.6, 329.6], [174.6, 220, 261.6], [261.6, 329.6, 392], [196, 246.9, 293.7]];
const BEAT_S = 0.62;

export class Sound {
  private ctx: AudioContext | null = null;
  private sfxBus: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private nextAt = 0;
  private step = 0;
  sfx = 0.8;
  music = 0.35;

  // Browsers only let sound start after a click, so this is called from one.
  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    try {
      const ctx = new AudioContext();
      this.ctx = ctx;
      this.sfxBus = ctx.createGain();
      this.musicBus = ctx.createGain();
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1800;
      this.musicBus.connect(lp).connect(ctx.destination);
      this.sfxBus.connect(ctx.destination);
      this.apply();
      this.nextAt = ctx.currentTime + 0.2;
      this.timer = setInterval(() => this.schedule(), 250);
    } catch {
      this.ctx = null;
    }
  }

  apply(): void {
    if (this.sfxBus) this.sfxBus.gain.value = this.sfx * this.sfx * 0.6;
    if (this.musicBus) this.musicBus.gain.value = this.music * this.music * 0.35;
  }

  set(sfx: number, music: number): void {
    this.sfx = sfx;
    this.music = music;
    this.apply();
  }

  cue(name: string): void {
    const ctx = this.ctx;
    const bus = this.sfxBus;
    const notes = CUES[name];
    if (!ctx || !bus || !notes || this.sfx <= 0) return;
    const t0 = ctx.currentTime + 0.01;
    for (const n of notes) this.tone(bus, n.f, t0 + n.at, n.len, n.wave ?? 'sine', n.vol ?? 0.8);
  }

  private tone(bus: AudioNode, f: number, at: number, len: number, wave: Wave, vol: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = wave;
    o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vol, at + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, at + len);
    o.connect(g).connect(bus);
    o.start(at);
    o.stop(at + len + 0.05);
  }

  private schedule(): void {
    const ctx = this.ctx;
    const bus = this.musicBus;
    if (!ctx || !bus || this.music <= 0 || ctx.state !== 'running') return;
    while (this.nextAt < ctx.currentTime + 0.6) {
      const chord = CHORDS[Math.floor(this.step / 8) % CHORDS.length];
      if (this.step % 8 === 0) for (const f of chord) this.tone(bus, f / 2, this.nextAt, BEAT_S * 7.5, 'triangle', 0.35);
      const arp = chord[(this.step * 5) % chord.length] * (this.step % 4 === 3 ? 4 : 2);
      if (this.step % 2 === 0) this.tone(bus, arp, this.nextAt, BEAT_S * 1.6, 'sine', 0.3);
      this.nextAt += BEAT_S;
      this.step++;
    }
  }

  close(): void {
    if (this.timer) clearInterval(this.timer);
    void this.ctx?.close();
    this.ctx = null;
  }
}
