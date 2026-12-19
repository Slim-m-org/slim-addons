const MIDI = (n: number): number => 440 * Math.pow(2, (n - 69) / 12);

interface Voice { osc: OscillatorNode; gain: GainNode; pan: StereoPannerNode }

// Everything you hear is made here from oscillators and noise, so the game ships no sound files.
export class Sound {
  private ctx: AudioContext | null = null;
  private fx!: GainNode;
  private music!: GainNode;
  private noise!: AudioBuffer;
  private engine: { a: OscillatorNode; b: OscillatorNode; filt: BiquadFilterNode; gain: GainNode } | null = null;
  private squeal: { gain: GainNode; filt: BiquadFilterNode } | null = null;
  private wind: { gain: GainNode; filt: BiquadFilterNode } | null = null;
  private readonly others: Voice[] = [];
  fxVol = 0.8;
  musicVol = 0.5;
  private timer: ReturnType<typeof setInterval> | null = null;
  private nextAt = 0;
  private step = 0;
  private mode: 'off' | 'menu' | 'race' = 'off';
  private theme = 0;

  // Browsers only allow sound after a key or click, so this is called from those.
  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    const ctx = new Ctor();
    this.ctx = ctx;
    this.fx = ctx.createGain();
    this.music = ctx.createGain();
    this.fx.connect(ctx.destination);
    this.music.connect(ctx.destination);
    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.setVolumes(this.fxVol, this.musicVol);
    this.buildEngine(ctx);
    if (this.mode !== 'off') this.startMusic(this.mode, this.theme);
  }

  setVolumes(fx: number, music: number): void {
    this.fxVol = fx;
    this.musicVol = music;
    if (!this.ctx) return;
    this.fx.gain.value = fx * 0.9;
    this.music.gain.value = music * 0.5;
  }

  private buildEngine(ctx: AudioContext): void {
    const gain = ctx.createGain();
    gain.gain.value = 0;
    const filt = ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.value = 600;
    const a = ctx.createOscillator();
    a.type = 'sawtooth';
    const b = ctx.createOscillator();
    b.type = 'square';
    const bg = ctx.createGain();
    bg.gain.value = 0.4;
    a.connect(filt);
    b.connect(bg).connect(filt);
    filt.connect(gain).connect(this.fx);
    a.start();
    b.start();
    this.engine = { a, b, filt, gain };
    const sg = ctx.createGain();
    sg.gain.value = 0;
    const sf = ctx.createBiquadFilter();
    sf.type = 'bandpass';
    sf.frequency.value = 2200;
    sf.Q.value = 6;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    src.connect(sf).connect(sg).connect(this.fx);
    src.start();
    this.squeal = { gain: sg, filt: sf };
    const wg = ctx.createGain();
    wg.gain.value = 0;
    const wf = ctx.createBiquadFilter();
    wf.type = 'highpass';
    wf.frequency.value = 900;
    const ws = ctx.createBufferSource();
    ws.buffer = this.noise;
    ws.loop = true;
    ws.connect(wf).connect(wg).connect(this.fx);
    ws.start();
    this.wind = { gain: wg, filt: wf };
    for (let i = 0; i < 4; i++) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      const g = ctx.createGain();
      g.gain.value = 0;
      const pan = ctx.createStereoPanner();
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 500;
      osc.connect(f).connect(g).connect(pan).connect(this.fx);
      osc.start();
      this.others.push({ osc, gain: g, pan });
    }
  }

  // The player's own engine: pitch follows speed, level follows the throttle.
  engineUpdate(speedFrac: number, throttle: number, boost: boolean, live: boolean): void {
    const c = this.ctx;
    if (!c || !this.engine) return;
    const t = c.currentTime;
    const f = 52 + speedFrac * 120 + (boost ? 26 : 0) + throttle * 8;
    this.engine.a.frequency.setTargetAtTime(f, t, 0.05);
    this.engine.b.frequency.setTargetAtTime(f * 0.5, t, 0.05);
    this.engine.filt.frequency.setTargetAtTime(380 + speedFrac * 1100 + throttle * 300, t, 0.08);
    if (this.wind) {
      this.wind.gain.gain.setTargetAtTime(live ? speedFrac * speedFrac * 0.16 + (boost ? 0.05 : 0) : 0, t, 0.12);
      this.wind.filt.frequency.setTargetAtTime(700 + speedFrac * 2600, t, 0.12);
    }
    this.engine.gain.gain.setTargetAtTime(live ? 0.1 + Math.max(0, throttle) * 0.06 + speedFrac * 0.05 : 0, t, 0.1);
  }

  othersUpdate(list: Array<{ dist: number; pan: number; speedFrac: number }>): void {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime;
    this.others.forEach((v, i) => {
      const o = list[i];
      if (!o) {
        v.gain.gain.setTargetAtTime(0, t, 0.1);
        return;
      }
      v.osc.frequency.setTargetAtTime(48 + o.speedFrac * 100 + i * 3, t, 0.08);
      v.pan.pan.setTargetAtTime(Math.max(-1, Math.min(1, o.pan)), t, 0.05);
      v.gain.gain.setTargetAtTime(0.07 / (1 + o.dist / 14), t, 0.1);
    });
  }

  driftUpdate(on: boolean, level: number): void {
    const c = this.ctx;
    if (!c || !this.squeal) return;
    this.squeal.gain.gain.setTargetAtTime(on ? 0.05 + level * 0.012 : 0, c.currentTime, 0.04);
    this.squeal.filt.frequency.setTargetAtTime(1900 + level * 500, c.currentTime, 0.05);
  }

  private tone(freq: number, len: number, type: OscillatorType, vol: number, when = 0, slide = 0, dest?: AudioNode): void {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime + when;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + len);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(dest ?? this.fx);
    o.start(t);
    o.stop(t + len + 0.05);
  }

  private burst(len: number, vol: number, freq: number, q: number, type: BiquadFilterType, sweep = 0, when = 0): void {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime + when;
    const src = c.createBufferSource();
    src.buffer = this.noise;
    const f = c.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(freq, t);
    if (sweep) f.frequency.exponentialRampToValueAtTime(Math.max(40, freq * sweep), t + len);
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    src.connect(f).connect(g).connect(this.fx);
    src.start(t, Math.random() * 0.5);
    src.stop(t + len + 0.05);
  }

  count(n: number): void {
    if (n >= 1 && n <= 3) this.tone(440, 0.22, 'square', 0.2);
  }
  go(perfect: boolean): void {
    this.tone(880, 0.5, 'square', 0.22);
    this.tone(1320, 0.5, 'triangle', 0.14, 0.02);
    if (perfect) this.burst(0.7, 0.3, 500, 1, 'bandpass', 5);
  }
  pick(): void {
    [660, 880, 1175].forEach((f, i) => this.tone(f, 0.16, 'triangle', 0.2, i * 0.06));
  }
  use(item: number, far = false): void {
    const g = far ? 0.45 : 1;
    if (item === 1) this.burst(0.8, 0.4 * g, 400, 0.8, 'bandpass', 8);
    else if (item === 2) [520, 780].forEach((f, i) => this.tone(f, 0.4, 'sine', 0.22 * g, i * 0.08, 1.4));
    else if (item === 4) {
      this.burst(0.4, 0.5 * g, 900, 2, 'bandpass', 4);
      this.tone(300, 0.28, 'sawtooth', 0.12 * g, 0, 3);
    } else if (item === 5) {
      this.tone(700, 0.12, 'square', 0.12 * g, 0, 1.5);
      this.tone(1050, 0.2, 'square', 0.12 * g, 0.1, 1.5);
      this.tone(90, 0.5, 'sine', 0.3 * g, 0, 1.6);
    } else if (item === 6) {
      this.tone(110, 0.2, 'sine', 0.4 * g, 0, 0.4);
      this.tone(1800, 0.04, 'square', 0.08 * g, 0.16);
    } else if (item === 7) {
      this.burst(0.9, 0.6 * g, 180, 1, 'lowpass', 0.4);
      this.tone(70, 0.9, 'sine', 0.5 * g, 0, 0.5);
    } else if (item === 8) {
      this.burst(1, 0.7 * g, 300, 1.2, 'bandpass', 10);
      this.tone(220, 0.8, 'sawtooth', 0.14 * g, 0, 4);
    } else this.burst(0.25, 0.3 * g, 1200, 2, 'bandpass', 0.3);
  }
  hit(kind = 3): void {
    if (kind === 6 || kind === 7) {
      this.burst(0.7, 0.7, 200, 1, 'lowpass', 0.3);
      this.tone(70, 0.55, 'sine', 0.5, 0, 0.4);
    } else if (kind === 5) this.tone(1200, 0.35, 'sawtooth', 0.18, 0, 0.3);
    this.tone(180, 0.5, 'sawtooth', 0.25, 0, 0.35);
    this.burst(0.5, 0.3, 2500, 3, 'bandpass', 0.3);
  }
  // A blast heard from `near` 0 (far) to 1 (on top of you).
  boom(near: number): void {
    this.burst(0.6, 0.15 + 0.5 * near, 220, 1, 'lowpass', 0.3);
    this.tone(80, 0.4, 'sine', 0.1 + 0.4 * near, 0, 0.4);
  }
  warn(level: number): void {
    this.tone(1300 + level * 700, 0.07, 'square', 0.11);
  }
  shieldBlock(): void {
    this.tone(900, 0.3, 'square', 0.15, 0, 0.5);
    this.burst(0.3, 0.25, 3000, 1, 'highpass');
  }
  wall(speed: number): void {
    this.burst(0.25, Math.min(0.5, 0.1 + speed * 0.02), 300, 1, 'lowpass');
    this.tone(90, 0.2, 'square', 0.12, 0, 0.5);
  }
  bump(): void {
    this.tone(140, 0.15, 'square', 0.14, 0, 0.6);
  }
  turbo(level: number): void {
    this.burst(0.5 + level * 0.15, 0.35, 700, 1, 'bandpass', 4);
    this.tone(300, 0.3, 'sawtooth', 0.1, 0, 2.5);
  }
  pad(): void {
    this.burst(0.5, 0.3, 600, 1, 'bandpass', 5);
    this.tone(400, 0.3, 'triangle', 0.15, 0, 2);
  }
  driftStart(): void {
    this.burst(0.18, 0.18, 2400, 4, 'bandpass');
  }
  lap(best: boolean): void {
    [784, 988, best ? 1319 : 1175].forEach((f, i) => this.tone(f, 0.22, 'triangle', 0.2, i * 0.09));
  }
  finish(place: number): void {
    const win = place === 1;
    const notes = win ? [523, 659, 784, 1047, 784, 1047, 1319] : [523, 659, 784, 1047];
    notes.forEach((f, i) => this.tone(f, 0.28, 'triangle', 0.22, i * 0.12));
  }
  respawn(): void {
    this.tone(300, 0.3, 'sine', 0.15, 0, 3);
  }
  click(): void {
    this.tone(700, 0.05, 'square', 0.07);
  }
  confirm(): void {
    this.tone(520, 0.07, 'square', 0.1);
    this.tone(780, 0.09, 'square', 0.1, 0.05);
  }

  // ---- music ----

  startMusic(mode: 'menu' | 'race', theme: number): void {
    if (this.mode === mode && this.theme === theme && this.timer) return;
    this.mode = mode;
    this.theme = theme;
    if (!this.ctx) return;
    if (this.timer) clearInterval(this.timer);
    this.step = 0;
    this.nextAt = this.ctx.currentTime + 0.1;
    this.timer = setInterval(() => this.schedule(), 40);
  }

  stopMusic(): void {
    this.mode = 'off';
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  private schedule(): void {
    const c = this.ctx;
    if (!c || c.state !== 'running') return;
    const bpm = this.mode === 'menu' ? 96 : this.theme === 0 ? 132 : 124;
    const dur = 60 / bpm / 4;
    while (this.nextAt < c.currentTime + 0.25) {
      this.playStep(this.step, this.nextAt - c.currentTime, dur);
      this.nextAt += dur;
      this.step++;
    }
  }

  private playStep(step: number, when: number, dur: number): void {
    const bar = Math.floor(step / 16) % 4;
    const i = step % 16;
    const roots = this.theme === 0 ? [57, 53, 48, 55] : [50, 48, 55, 50];
    const scale = this.theme === 0 ? [0, 3, 7, 12, 10, 7, 3, 7] : [0, 4, 7, 9, 12, 9, 7, 4];
    const root = roots[bar];
    const m = this.music;
    if (this.mode === 'menu') {
      if (i % 8 === 0) this.tone(MIDI(root - 12), dur * 8, 'sine', 0.5, when, 1, m);
      if (i % 4 === 0) this.tone(MIDI(root + 12 + scale[(i / 2) % 8]), dur * 3, 'triangle', 0.22, when, 1, m);
      return;
    }
    if (i % 4 === 0) this.tone(120, 0.14, 'sine', 0.7, when, 0.3, m);
    if (i % 4 === 2) this.noiseHat(when, 0.04, 0.12);
    if (i % 2 === 1) this.noiseHat(when, 0.02, 0.05);
    if (i % 4 === 0 || i % 8 === 6) this.tone(MIDI(root - 12), dur * 1.6, 'sawtooth', 0.28, when, 1, m);
    if (i % 2 === 0) this.tone(MIDI(root + 12 + scale[(i / 2 + bar) % 8]), dur * 1.4, 'square', 0.1, when, 1, m);
  }

  private noiseHat(when: number, len: number, vol: number): void {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime + when;
    const src = c.createBufferSource();
    src.buffer = this.noise;
    const f = c.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 7000;
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    src.connect(f).connect(g).connect(this.music);
    src.start(t, Math.random() * 0.5);
    src.stop(t + len + 0.02);
  }
}
