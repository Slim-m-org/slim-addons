// Sounds worked out sample by sample, so the game ships without a single recording.
export type Rnd = () => number;
export type Wave = Float32Array<ArrayBuffer>;

const TAU = Math.PI * 2;

export class Sheet {
  readonly d: Wave;

  constructor(readonly rate: number, readonly secs: number, readonly rnd: Rnd) {
    this.d = new Float32Array(Math.ceil(rate * secs));
  }

  // Filtered noise that starts at `at` and dies away with time constant `fade`.
  noise(o: { at?: number; gain: number; fade: number; rise?: number; type?: 'low' | 'high' | 'band'; from: number; to?: number; q?: number; hold?: number }): this {
    const { at = 0, gain, fade, rise = 0.0006, type = 'band', from, to = from, q = 0.8, hold = 0 } = o;
    const start = Math.floor(at * this.rate);
    let low = 0;
    let band = 0;
    const damp = 1 / q;
    for (let i = start; i < this.d.length; i++) {
      const t = (i - start) / this.rate;
      const env = Math.min(1, t / rise) * Math.exp(-Math.max(0, t - hold) / fade);
      if (t > hold + fade * 9) break;
      const f = Math.min(0.9, 2 * Math.sin((Math.PI * Math.min(this.rate / 6.5, to + (from - to) * Math.exp(-t / (fade * 1.2)))) / this.rate));
      // A state variable filter, which stays stable while its pitch moves.
      const x = this.rnd() * 2 - 1;
      low += f * band;
      const high = x - low - damp * band;
      band += f * high;
      this.d[i] += (type === 'low' ? low : type === 'high' ? high : band) * env * gain;
    }
    return this;
  }

  tone(o: { at?: number; gain: number; fade: number; from: number; to?: number; bend?: number; rise?: number; shape?: 'sine' | 'tri' }): this {
    const { at = 0, gain, fade, from, to = from, bend = fade, rise = 0.001, shape = 'sine' } = o;
    const start = Math.floor(at * this.rate);
    let phase = 0;
    for (let i = start; i < this.d.length; i++) {
      const t = (i - start) / this.rate;
      if (t > fade * 9) break;
      phase += (to + (from - to) * Math.exp(-t / bend)) / this.rate;
      const s = shape === 'sine' ? Math.sin(phase * TAU) : Math.asin(Math.sin(phase * TAU)) * 0.64;
      this.d[i] += s * Math.min(1, t / rise) * Math.exp(-t / fade) * gain;
    }
    return this;
  }

  // Something struck: overtones that do not line up, over a short burst of noise.
  struck(at: number, gain: number, notes: number[], fade: number, grit: number): this {
    notes.forEach((f, i) => this.tone({ at, gain: gain / (1 + i * 0.55), fade: fade / (1 + i * 0.4), from: f * (0.985 + this.rnd() * 0.03), rise: 0.0004 }));
    return this.noise({ at, gain: gain * grit, fade: 0.006, from: notes[0] * 2.2, q: 0.6 });
  }

  // Many small random sounds, for gravel, leaves and water.
  grains(from: number, to: number, count: number, each: (at: number, k: number) => void): this {
    for (let i = 0; i < count; i++) {
      const k = this.rnd();
      each(from + (to - from) * k, k);
    }
    return this;
  }

  // Pushes the loud parts together, then sets the peak and rounds off the end.
  finish(peak: number, drive = 1): Wave {
    const d = this.d;
    let mean = 0;
    for (let i = 0; i < d.length; i++) mean += d[i];
    mean /= d.length;
    let top = 1e-6;
    for (let i = 0; i < d.length; i++) {
      d[i] = drive > 1 ? Math.tanh((d[i] - mean) * drive) : d[i] - mean;
      top = Math.max(top, Math.abs(d[i]));
    }
    const tail = Math.min(d.length, Math.floor(this.rate * 0.02));
    for (let i = 0; i < d.length; i++) d[i] *= (peak / top) * Math.min(1, (d.length - 1 - i) / tail) * Math.min(1, i / 12);
    return d;
  }

  // Folds the end over the start so that it repeats without a click.
  loop(peak: number, cross: number): Wave {
    const d = this.d;
    const n = Math.floor(cross * this.rate);
    const keep = new Float32Array(d.length - n);
    let top = 1e-6;
    for (let i = 0; i < keep.length; i++) {
      const k = i < n ? i / n : 1;
      keep[i] = d[i] * Math.sqrt(k) + (i < n ? d[keep.length + i] * Math.sqrt(1 - k) : 0);
      top = Math.max(top, Math.abs(keep[i]));
    }
    for (let i = 0; i < keep.length; i++) keep[i] *= peak / top;
    return keep;
  }
}

// The tail of sound a place leaves behind: early slaps off the walls, then a wash that loses its top first.
export function room(rate: number, secs: number, slaps: Array<[number, number]>, dull: number, rnd: Rnd): [Wave, Wave] {
  const n = Math.ceil(rate * secs);
  const out: [Wave, Wave] = [new Float32Array(n), new Float32Array(n)];
  out.forEach((d, ch) => {
    let low = 0;
    for (let i = 0; i < n; i++) {
      const t = i / n;
      const open = dull + (1 - dull) * Math.exp(-t * 7);
      low += ((rnd() * 2 - 1) - low) * open;
      d[i] = low * Math.exp(-t * 6.2) * Math.min(1, i / (rate * 0.012)) * 0.5;
    }
    for (const [at, gain] of slaps) {
      const s = Math.floor(rate * at * (1 + (ch ? 0.07 : -0.04)));
      for (let i = 0; i < rate * 0.004 && s + i < n; i++) d[s + i] += (rnd() * 2 - 1) * gain * (1 - i / (rate * 0.004));
    }
  });
  return out;
}
