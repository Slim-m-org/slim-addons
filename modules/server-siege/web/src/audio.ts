import { clamp } from './util.ts';

type Wave = OscillatorType;

const PENTA = [0, 3, 5, 7, 10, 12, 15];
const PROG = [60, 57, 53, 55];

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

  play(name: string, x = 7): void {
    if (!this.ctx || this.muted) return;
    const pan = clamp((x - 7) / 8, -0.8, 0.8);
    const t = (f: number, d: number, ty: Wave, g: number, to = 0, at = 0): void => this.tone(f, d, ty, g, to, at, this.sfx, pan);
    switch (name) {
      case 'throw': t(300, 0.16, 'sine', 0.22, 620); break;
      case 'thud':
        t(150, 0.16, 'sine', 0.4, 60);
        this.hiss(0.12, 'lowpass', 1400, 300, 0.25, 0, pan);
        break;
      case 'flex':
        t(90, 0.45, 'sawtooth', 0.34, 40);
        t(180, 0.3, 'triangle', 0.3, 70, 0.03);
        this.hiss(0.4, 'lowpass', 2400, 200, 0.4, 0, pan);
        break;
      case 'quake':
        t(60, 0.9, 'sawtooth', 0.5, 28);
        t(120, 0.5, 'square', 0.18, 45, 0.04);
        this.hiss(0.9, 'lowpass', 1800, 90, 0.7, 0, pan);
        break;
      case 'zap':
        t(900, 0.1, 'square', 0.1, 220);
        this.hiss(0.1, 'highpass', 5000, 2400, 0.16, 0, pan);
        break;
      case 'bonk':
        t(220, 0.16, 'square', 0.22, 80);
        t(110, 0.2, 'sine', 0.45, 45);
        break;
      case 'groan':
        t(130, 0.5, 'sawtooth', 0.14, 85);
        t(98, 0.5, 'triangle', 0.2, 70, 0.05);
        break;
      case 'whoosh': this.hiss(0.4, 'bandpass', 500, 2200, 0.3, 0, pan); break;
      case 'boom':
        t(110, 0.3, 'sine', 0.55, 36);
        this.hiss(0.3, 'lowpass', 2800, 160, 0.55, 0, pan);
        break;
      case 'pop': t(480 + (x * 37) % 160, 0.08, 'triangle', 0.14, 140); break;
      case 'bossdie':
        [330, 262, 196, 130].forEach((f, i) => t(f, 0.5, 'sawtooth', 0.22, f / 2, i * 0.12));
        this.hiss(0.9, 'lowpass', 2800, 100, 0.5, 0.1, pan);
        break;
      case 'leak':
        t(220, 0.3, 'square', 0.2, 110);
        t(165, 0.35, 'square', 0.18, 82, 0.1);
        break;
      case 'wave': [392, 523, 659].forEach((f, i) => this.tone(f, 0.22, 'triangle', 0.22, 0, i * 0.09)); break;
      case 'boss': [110, 98, 82].forEach((f, i) => this.tone(f, 0.6, 'sawtooth', 0.26, f * 0.7, i * 0.2)); break;
      case 'build':
        this.tone(330, 0.1, 'square', 0.12, 0, 0, this.sfx, pan);
        this.tone(495, 0.14, 'triangle', 0.2, 0, 0.07, this.sfx, pan);
        break;
      case 'upgrade': [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.16, 'triangle', 0.22, 0, i * 0.06, this.sfx, pan)); break;
      case 'sell': this.tone(700, 0.12, 'triangle', 0.2, 350); break;
      case 'deny': this.tone(180, 0.18, 'square', 0.14, 120); break;
      case 'win': [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => this.tone(f, 0.4, 'triangle', 0.3, 0, i * 0.13)); break;
      case 'lose': [330, 277, 233, 196].forEach((f, i) => this.tone(f, 0.5, 'triangle', 0.3, 0, i * 0.2)); break;
      case 'click': this.tone(760, 0.05, 'triangle', 0.14); break;
      case 'join': this.tone(600, 0.08, 'sine', 0.2, 900); break;
      default:
    }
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
