import { clamp } from './util.ts';

type Wave = OscillatorType;

const PENTA = [0, 3, 5, 7, 10, 12, 15];
const PROG = [57, 53, 60, 55];

// All sound is made here from oscillators and noise, so the page carries no audio files.
export class Audio {
  private ctx: AudioContext | null = null;
  private sfx!: GainNode;
  private music!: GainNode;
  private noise!: AudioBuffer;
  private sfxVol = 0.8;
  private musicVol = 0.5;
  private timer: ReturnType<typeof setInterval> | null = null;
  private nextAt = 0;
  private step = 0;
  private intensity = 0;
  private muted = false;
  private rng = 12345;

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

  private tone(freq: number, dur: number, type: Wave, gain: number, to = 0, at = 0, bus: GainNode = this.sfx, pan = 0): void {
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

  private hiss(dur: number, type: BiquadFilterType, f0: number, f1: number, gain: number, at = 0, pan = 0, bus: GainNode = this.sfx): void {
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

  play(name: string, power = 1, x = 0): void {
    if (!this.ctx || this.muted) return;
    const pan = clamp(x / 22, -0.8, 0.8);
    switch (name) {
      case 'bump': this.bump(power, pan); break;
      case 'hop':
        this.tone(300, 0.16, 'sine', 0.22, 640, 0, this.sfx, pan);
        this.hiss(0.1, 'bandpass', 1500, 3200, 0.1, 0, pan);
        break;
      case 'land':
        this.tone(150 - power * 30, 0.16, 'sine', 0.3 + power * 0.2, 60, 0, this.sfx, pan);
        this.hiss(0.25, 'lowpass', 3000, 400, 0.3 + power * 0.2, 0, pan);
        break;
      case 'blast':
        this.tone(120, 0.5, 'sine', 0.7, 38, 0, this.sfx, pan);
        this.hiss(0.6, 'lowpass', 5000, 300, 0.6, 0, pan);
        this.tone(520, 0.4, 'triangle', 0.18, 140, 0.02, this.sfx, pan);
        break;
      case 'buoy':
        [523, 784, 1047].forEach((f, i) => this.tone(f, 0.22, 'triangle', 0.26, 0, i * 0.07, this.sfx, pan));
        break;
      case 'anchor':
        this.tone(95, 0.35, 'square', 0.18, 50, 0, this.sfx, pan);
        this.hiss(0.2, 'bandpass', 700, 250, 0.3, 0, pan);
        break;
      case 'dodge':
        this.tone(880, 0.12, 'triangle', 0.22, 1320, 0, this.sfx, pan);
        this.hiss(0.14, 'bandpass', 2600, 5200, 0.12, 0, pan);
        break;
      case 'rock':
        this.hiss(0.08, 'highpass', 3500, 1500, 0.2 + power * 0.3, 0, pan);
        this.tone(240, 0.1, 'triangle', 0.2 + power * 0.3, 110, 0, this.sfx, pan);
        break;
      case 'dash':
        this.hiss(0.28, 'bandpass', 500, 2600, 0.3, 0, pan);
        this.tone(220, 0.2, 'sawtooth', 0.06, 520, 0, this.sfx, pan);
        break;
      case 'splash':
        this.hiss(0.7, 'lowpass', 3600, 260, 0.7, 0, pan);
        this.tone(360, 0.35, 'sine', 0.3, 70, 0, this.sfx, pan);
        this.hiss(0.25, 'highpass', 4200, 2000, 0.2, 0.08, pan);
        break;
      case 'pick':
        this.tone(660, 0.14, 'triangle', 0.3, 0, 0, this.sfx, pan);
        this.tone(990, 0.2, 'triangle', 0.3, 0, 0.07, this.sfx, pan);
        break;
      case 'pad':
        this.tone(180, 0.22, 'sine', 0.4, 480, 0, this.sfx, pan);
        break;
      case 'launch':
        this.tone(260, 0.2, 'sine', 0.5, 980, 0, this.sfx, pan);
        this.hiss(0.18, 'bandpass', 900, 3000, 0.25, 0, pan);
        break;
      case 'tick': this.tone(520, 0.1, 'square', 0.12); break;
      case 'go':
        this.tone(880, 0.35, 'square', 0.13);
        this.tone(1320, 0.4, 'triangle', 0.18, 0, 0.02);
        break;
      case 'roundwin': [523, 659, 784].forEach((f, i) => this.tone(f, 0.28, 'triangle', 0.3, 0, i * 0.1)); break;
      case 'draw': [330, 247].forEach((f, i) => this.tone(f, 0.35, 'triangle', 0.28, 0, i * 0.16)); break;
      case 'matchwin': [523, 659, 784, 1047, 784, 1047].forEach((f, i) => this.tone(f, 0.4, 'triangle', 0.3, 0, i * 0.13)); break;
      case 'shrink': [392, 330, 262].forEach((f, i) => this.tone(f, 0.3, 'sawtooth', 0.16, 0, i * 0.14)); break;
      case 'click': this.tone(760, 0.05, 'triangle', 0.14); break;
      case 'join': this.tone(600, 0.08, 'sine', 0.2, 900); break;
      default:
    }
  }

  // A thump that drops in pitch, a crack on top, and a slap of water; the harder the hit the lower and longer it is.
  private bump(power: number, pan: number): void {
    const v = 1 + (this.rand() - 0.5) * 0.14;
    this.tone((210 - power * 60) * v, 0.12 + power * 0.18, 'sine', 0.4 + power * 0.6, 48, 0, this.sfx, pan);
    this.tone(1250 * v, 0.045, 'square', 0.06 + power * 0.1, 320, 0, this.sfx, pan);
    this.hiss(0.09 + power * 0.07, 'bandpass', 2400, 450, 0.2 + power * 0.45, 0, pan);
    this.hiss(0.22 + power * 0.2, 'lowpass', 2600, 300, 0.12 + power * 0.3, 0.03, pan);
    if (power > 0.55) this.tone(78, 0.34, 'triangle', 0.5, 34, 0.015, this.sfx, pan);
    if (power > 0.8) this.tone(1900 * v, 0.07, 'square', 0.07, 700, 0.005, this.sfx, pan);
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

  private rand(): number {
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
    const root = PROG[bar];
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
