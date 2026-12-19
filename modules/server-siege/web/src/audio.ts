import { clamp } from '../../../../web-shared/src/util.ts';
import { Synth } from '../../../../web-shared/src/synth.ts';

type Wave = OscillatorType;

const PROG = [60, 57, 53, 55];

// All sound is made here from oscillators and noise, so the page carries no audio files.
export class Audio extends Synth {
  constructor() {
    super(PROG);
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
}
