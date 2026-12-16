export interface PerfSample {
  fps: number;
  low1: number;
  frameMs: number;
  worstMs: number;
}

const WINDOW = 240;

// A ring of frame times, so the readout shows the average and the 1% low rather than one instant.
export class Perf {
  private readonly times = new Float32Array(WINDOW);
  private n = 0;
  private filled = 0;
  private autoAcc = 0;
  private autoSince = 0;

  push(dtMs: number): void {
    this.times[this.n] = dtMs;
    this.n = (this.n + 1) % WINDOW;
    this.filled = Math.min(WINDOW, this.filled + 1);
  }

  sample(): PerfSample {
    const k = this.filled;
    if (k === 0) return { fps: 0, low1: 0, frameMs: 0, worstMs: 0 };
    const arr = Array.from(this.times.subarray(0, k)).sort((a, b) => a - b);
    const avg = arr.reduce((s, v) => s + v, 0) / k;
    const p99 = arr[Math.min(k - 1, Math.floor(k * 0.99))];
    return { fps: 1000 / avg, low1: 1000 / p99, frameMs: avg, worstMs: arr[k - 1] };
  }

  // Asks for one quality step down after a stretch of slow frames; never asks to go back up.
  shouldStepDown(dtMs: number, timeMs: number): boolean {
    this.autoAcc = this.autoAcc * 0.97 + dtMs * 0.03;
    if (timeMs - this.autoSince < 4000) return false;
    if (this.filled >= 90 && this.autoAcc > 24) {
      this.autoSince = timeMs;
      this.autoAcc = 16;
      return true;
    }
    return false;
  }

  reset(timeMs: number): void {
    this.filled = 0;
    this.autoAcc = 16;
    this.autoSince = timeMs;
  }
}
