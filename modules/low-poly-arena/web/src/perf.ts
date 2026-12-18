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
    // A single long frame, such as a map change, says little about how the game runs.
    this.autoAcc = this.autoAcc * 0.97 + Math.min(dtMs, 40) * 0.03;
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
  shouldStepDown(timeMs: number): boolean {
    if (timeMs - this.autoSince < 4000) return false;
    if (this.filled >= 90 && this.autoAcc > 24) {
      this.autoSince = timeMs;
      this.autoAcc = 16;
      return true;
    }
    return false;
  }

  // Gives a change in what is drawn time to settle before the frames are judged again.
  holdOff(timeMs: number): void {
    this.autoAcc = 16;
    this.autoSince = timeMs;
  }

  reset(timeMs: number): void {
    this.filled = 0;
    this.autoAcc = 16;
    this.autoSince = timeMs;
  }
}

// Pixel scales the picture is drawn at, as a fraction of what the quality level asks for.
export const SCALE_STEPS = [1, 0.85, 0.72, 0.6, 0.5] as const;

const WINDOW_MS = 1000;
const MIN_FRAMES = 20;
const SLOW_MS = 20;
const SETTLE_MS = 2000;
const HOLD_MS = 15000;
const MAX_HOLD_MS = 120000;
const REGRET_MS = 12000;
// Under this share of a 60 Hz frame is where a bigger picture is expected to still fit.
const ROOM_MS = 11;
// Lowering the resolution cannot help when the graphics card is not what the frame waits for.
const GPU_SHARE = 0.45;

// Moves the drawn pixel scale down in small steps when frames run long and back up when there is room.
// A step is judged over whole seconds and is followed by a pause, so the picture never pumps.
export class Adaptive {
  step = 0;
  // True when lowering the resolution has nothing more to give, so the quality level may give way instead.
  exhausted = false;
  private winStart = 0;
  private winSum = 0;
  private winFrames = 0;
  private cpuSum = 0;
  private gpuSum = 0;
  private gpuN = 0;
  private slowRun = 0;
  private changedAt = 0;
  private raisedAt = -Infinity;
  private regrets = 0;

  get scale(): number {
    return SCALE_STEPS[this.step];
  }

  // `cpuMs` is the page's own work in the frame; `gpuMs` is the card's time for it, or null where it cannot be measured.
  push(dtMs: number, cpuMs: number, gpuMs: number | null): void {
    this.winSum += Math.min(dtMs, 50);
    this.winFrames++;
    this.cpuSum += cpuMs;
    if (gpuMs !== null) {
      this.gpuSum += gpuMs;
      this.gpuN++;
    }
  }

  // Called each frame: returns 1 after the scale was lowered, -1 after it was raised, otherwise 0.
  update(nowMs: number): -1 | 0 | 1 {
    if (this.winStart === 0) this.winStart = nowMs;
    if (nowMs - this.winStart < WINDOW_MS) return 0;
    const frames = this.winFrames;
    const avg = this.winSum / Math.max(1, frames);
    const cpu = this.cpuSum / Math.max(1, frames);
    const gpu = this.gpuN > 4 ? this.gpuSum / this.gpuN : null;
    this.clearWindow(nowMs);
    if (frames < MIN_FRAMES || nowMs - this.changedAt < SETTLE_MS) return 0;
    if (avg > SLOW_MS) {
      const helps = gpu === null ? cpu < avg * 0.8 : gpu >= avg * GPU_SHARE;
      this.exhausted = !helps || this.step === SCALE_STEPS.length - 1;
      if (++this.slowRun < 2 || !helps || this.step === SCALE_STEPS.length - 1) return 0;
      return this.move(1, nowMs);
    }
    this.slowRun = 0;
    this.exhausted = false;
    if (this.step === 0 || nowMs - this.changedAt < this.hold() || avg > 18.5) return 0;
    const next = SCALE_STEPS[this.step - 1] / SCALE_STEPS[this.step];
    if (gpu !== null && Math.max(gpu, cpu) * next * next > ROOM_MS) return 0;
    return this.move(-1, nowMs);
  }

  private hold(): number {
    return Math.min(MAX_HOLD_MS, HOLD_MS * 2 ** this.regrets);
  }

  private move(dir: 1 | -1, nowMs: number): 1 | -1 {
    if (dir === 1 && nowMs - this.raisedAt < REGRET_MS) this.regrets = Math.min(this.regrets + 1, 3);
    if (dir === -1) this.raisedAt = nowMs;
    this.step += dir;
    this.changedAt = nowMs;
    this.slowRun = 0;
    this.exhausted = false;
    return dir === 1 ? 1 : -1;
  }

  private clearWindow(nowMs: number): void {
    this.winStart = nowMs;
    this.winSum = this.winFrames = this.cpuSum = this.gpuSum = this.gpuN = 0;
  }

  // A new quality level or map starts the judging again, at full size.
  reset(nowMs: number): void {
    this.step = 0;
    this.exhausted = false;
    this.slowRun = 0;
    this.regrets = 0;
    this.raisedAt = -Infinity;
    this.changedAt = nowMs;
    this.clearWindow(nowMs);
  }
}
