import { clamp } from '../../../../web-shared/src/util.ts';

type Wave = OscillatorType;

// A minor pentatonic ladder in semitones; clears climb it as a run grows.
const LADDER = [0, 3, 5, 7, 10, 12, 15, 17, 19, 22, 24];
const CHORDS = [[45, 52, 57], [41, 48, 53], [48, 55, 60], [43, 50, 55]];

const midi = (n: number): number => 440 * 2 ** ((n - 69) / 12);

export type Sound = 'move' | 'rot' | 'hold' | 'drop' | 'lock' | 'clear' | 'rubble' | 'land' | 'dead' | 'win' | 'lose' | 'tick' | 'go' | 'click' | 'join' | 'warn' | 'aim';

// Every sound is made here from oscillators and noise; the page carries no audio files.
export class Audio {
  private ctx: AudioContext | null = null;
  private sfx!: GainNode;
  private music!: GainNode;
  private noise!: AudioBuffer;
  private sfxVol = 0.8;
  private musicVol = 0.5;
  private muted = false;
  private timer: ReturnType<typeof setInterval> | null = null;
  private nextAt = 0;
  private step = 0;
  private intensity = 0;
  private lastMove = 0;

  get ready(): boolean { return this.ctx !== null; }

  unlock(): void {
    if (!this.ctx) {
      const Ctor = globalThis.AudioContext ?? (globalThis as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      try {
        this.ctx = new Ctor();
      } catch {
        return;
      }
      const c = this.ctx;
      const master = c.createGain();
      master.gain.value = 0.9;
      const comp = c.createDynamicsCompressor();
      master.connect(comp);
      comp.connect(c.destination);
      this.sfx = c.createGain();
      this.music = c.createGain();
      this.sfx.connect(master);
      this.music.connect(master);
      this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.applyVolumes();
    }
    void this.ctx.resume();
  }

  setVolumes(sfx: number, music: number): void {
    this.sfxVol = sfx;
    this.musicVol = music;
    this.applyVolumes();
  }

  setMuted(m: boolean): void {
    this.muted = m;
    this.applyVolumes();
  }

  private applyVolumes(): void {
    if (!this.ctx) return;
    const k = this.muted ? 0 : 1;
    this.sfx.gain.setTargetAtTime(this.sfxVol * k, this.ctx.currentTime, 0.03);
    this.music.gain.setTargetAtTime(this.musicVol * 0.3 * k, this.ctx.currentTime, 0.05);
  }

  private tone(freq: number, dur: number, type: Wave, gain: number, to = 0, at = 0, bus: GainNode = this.sfx): void {
    const c = this.ctx;
    if (!c) return;
    const t0 = c.currentTime + at;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (to > 0) o.frequency.exponentialRampToValueAtTime(to, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g);
    g.connect(bus);
    o.start(t0);
    o.stop(t0 + dur + 0.05);
  }

  private burst(dur: number, gain: number, cutoff: number, at = 0, to = cutoff): void {
    const c = this.ctx;
    if (!c) return;
    const t0 = c.currentTime + at;
    const src = c.createBufferSource();
    src.buffer = this.noise;
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(cutoff, t0);
    f.frequency.exponentialRampToValueAtTime(Math.max(60, to), t0 + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f);
    f.connect(g);
    g.connect(this.sfx);
    src.start(t0);
    src.stop(t0 + dur + 0.05);
  }

  // `n` is the rows cleared for a clear, and the run length in `run`.
  play(name: Sound, n = 0, run = 0): void {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    switch (name) {
      case 'move':
        if (now - this.lastMove < 0.03) return;
        this.lastMove = now;
        this.tone(520, 0.03, 'square', 0.025);
        break;
      case 'rot': this.tone(700, 0.05, 'triangle', 0.06, 940); break;
      case 'hold': this.tone(380, 0.12, 'sine', 0.08, 640); break;
      case 'drop':
        this.tone(150, 0.14, 'sine', 0.22, 52);
        this.burst(0.1, 0.18, 1800, 0, 200);
        break;
      case 'lock': this.tone(260, 0.06, 'triangle', 0.07, 200); break;
      case 'clear': this.clear(n, run); break;
      case 'rubble':
        this.burst(0.45, 0.28, 700, 0, 90);
        this.tone(70, 0.4, 'sawtooth', 0.12, 40);
        break;
      case 'land': this.tone(95, 0.18, 'sine', 0.2, 50); break;
      case 'dead':
        this.tone(330, 0.7, 'sawtooth', 0.14, 70);
        this.burst(0.7, 0.3, 2400, 0, 80);
        break;
      case 'win': [0, 4, 7, 12, 16].forEach((s, i) => this.tone(midi(69 + s), 0.5, 'triangle', 0.14, 0, i * 0.09)); break;
      case 'lose': [0, -3, -7].forEach((s, i) => this.tone(midi(62 + s), 0.5, 'triangle', 0.12, 0, i * 0.14)); break;
      case 'tick': this.tone(660, 0.09, 'sine', 0.14); break;
      case 'go': this.tone(990, 0.3, 'triangle', 0.18, 1320); break;
      case 'click': this.tone(500, 0.04, 'triangle', 0.07); break;
      case 'join': this.tone(600, 0.1, 'sine', 0.1, 800); break;
      case 'warn': this.tone(190, 0.16, 'square', 0.07, 150); break;
      case 'aim': this.tone(840, 0.05, 'triangle', 0.07, 1050); break;
      default:
    }
  }

  private clear(rows: number, run: number): void {
    const base = 57 + LADDER[clamp(run, 0, LADDER.length - 1)];
    const notes = clamp(rows, 1, 5) + 1;
    for (let i = 0; i < notes; i++) this.tone(midi(base + LADDER[i % LADDER.length] - (i > 4 ? 12 : 0)), 0.22, 'triangle', 0.12, 0, i * 0.045);
    if (rows >= 4) {
      this.burst(0.5, 0.3, 3200, 0, 120);
      this.tone(midi(base - 12), 0.5, 'sawtooth', 0.12, midi(base - 24));
    } else this.burst(0.12, 0.08, 4000, 0, 800);
  }

  // Danger raises the tempo of the loop; 0 is calm and 1 is a stack near the top.
  setIntensity(v: number): void { this.intensity = clamp(v, 0, 1); }

  startMusic(): void {
    if (this.timer || !this.ctx) return;
    this.nextAt = this.ctx.currentTime + 0.1;
    this.timer = setInterval(() => this.schedule(), 90);
  }

  stopMusic(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  private schedule(): void {
    const c = this.ctx;
    if (!c) return;
    const beat = 0.5 - this.intensity * 0.16;
    while (this.nextAt < c.currentTime + 0.3) {
      const t = this.nextAt - c.currentTime;
      const chord = CHORDS[Math.floor(this.step / 8) % CHORDS.length];
      const i = this.step % 8;
      if (i === 0) for (const n of chord) this.tone(midi(n), beat * 7.6, 'sine', 0.05, 0, t, this.music);
      if (i % 2 === 0) this.tone(midi(chord[0] - 12), beat * 0.9, 'triangle', 0.1, 0, t, this.music);
      const arp = chord[(i * 2 + (i > 3 ? 1 : 0)) % 3] + 12 + (i % 4 === 3 ? 12 : 0);
      this.tone(midi(arp), beat * 0.6, 'triangle', 0.045 + this.intensity * 0.03, 0, t, this.music);
      this.step++;
      this.nextAt += beat;
    }
  }
}
