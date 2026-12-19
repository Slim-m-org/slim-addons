import { clamp } from './util.ts';

type Wave = OscillatorType;

const PENTA = [0, 3, 5, 7, 10, 12, 15];

// Sound made from oscillators and noise, so no audio files ship; a game extends it with its own `play` and chord roots.
export class Synth {
  protected ctx: AudioContext | null = null;
  protected sfx!: GainNode;
  protected music!: GainNode;
  private noise!: AudioBuffer;
  private sfxVol = 0.8;
  private musicVol = 0.5;
  private timer: ReturnType<typeof setInterval> | null = null;
  private nextAt = 0;
  private step = 0;
  private intensity = 0;
  protected muted = false;
  private rng = 12345;

  constructor(private readonly prog: number[]) {}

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
    this.music.gain.setTargetAtTime(this.musicVol * 0.34 * k, this.ctx.currentTime, 0.05);
  }

  protected tone(freq: number, dur: number, type: Wave, gain: number, to = 0, at = 0, bus: GainNode = this.sfx, pan = 0): void {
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
    this.route(g, bus, pan);
    o.start(t0);
    o.stop(t0 + dur + 0.05);
  }

  private route(node: AudioNode, bus: GainNode, pan: number): void {
    const c = this.ctx!;
    if (pan !== 0 && c.createStereoPanner) {
      const p = c.createStereoPanner();
      p.pan.value = clamp(pan, -1, 1);
      node.connect(p);
      p.connect(bus);
    } else node.connect(bus);
  }

  protected hiss(dur: number, type: BiquadFilterType, f0: number, f1: number, gain: number, at = 0, pan = 0, bus: GainNode = this.sfx): void {
    const c = this.ctx;
    if (!c) return;
    const t0 = c.currentTime + at;
    const src = c.createBufferSource();
    src.buffer = this.noise;
    const f = c.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(f0, t0);
    f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
    f.Q.value = type === 'bandpass' ? 1.4 : 0.7;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f);
    f.connect(g);
    this.route(g, bus, pan);
    src.start(t0, Math.random() * 0.5);
    src.stop(t0 + dur + 0.05);
  }

  setIntensity(v: number): void { this.intensity = clamp(v, 0, 1); }

  startMusic(): void {
    if (!this.ctx || this.timer) return;
    this.nextAt = this.ctx.currentTime + 0.1;
    this.timer = setInterval(() => this.pump(), 90);
  }

  stopMusic(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  protected rand(): number {
    this.rng = (Math.imul(this.rng, 1664525) + 1013904223) >>> 0;
    return this.rng / 4294967296;
  }

  private pump(): void {
    const c = this.ctx;
    if (!c) return;
    const beat = 60 / (100 + this.intensity * 24) / 2;
    while (this.nextAt < c.currentTime + 0.35) {
      this.note(this.step, this.nextAt - c.currentTime);
      this.nextAt += beat;
      this.step++;
    }
  }

  private note(step: number, at: number): void {
    const bar = Math.floor(step / 8) % 4;
    const s = step % 8;
    const root = this.prog[bar];
    const hz = (m: number): number => 440 * 2 ** ((m - 69) / 12);
    if (s === 0 || s === 3 || s === 4 || s === 7) this.tone(hz(root - 12), 0.28, 'triangle', 0.5, 0, Math.max(0, at), this.music);
    if (s === 0) {
      for (const iv of [0, 7, 12]) this.tone(hz(root + iv), 1.5, 'sine', 0.12, 0, Math.max(0, at), this.music);
    }
    this.hiss(0.04, 'highpass', 7000, 6000, s % 2 === 1 ? 0.06 : 0.03, Math.max(0, at), 0, this.music);
    if (s === 4) this.hiss(0.1, 'bandpass', 1800, 900, 0.07, Math.max(0, at), 0, this.music);
    if (this.rand() < 0.45 + this.intensity * 0.4 && s % 2 === 0) {
      const n = root + 12 + PENTA[Math.floor(this.rand() * PENTA.length)];
      this.tone(hz(n), 0.22, 'triangle', 0.22, 0, Math.max(0, at), this.music);
    }
  }
}
