import { clamp } from '../../../../web-shared/src/util.ts';
import { Synth } from '../../../../web-shared/src/synth.ts';

type Wave = OscillatorType;

const PROG = [57, 53, 60, 55];

// All sound is made here from oscillators and noise, so the page carries no audio files.
export class Audio extends Synth {
  constructor() {
    super(PROG);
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
}
