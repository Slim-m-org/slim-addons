// `tdas` is the repeat delay for the on-screen buttons: a finger rests longer than a key press.
export interface Handling { das: number; arr: number; sdf: number; tdas: number }
export const DEFAULT_HANDLING: Handling = { das: 0.15, arr: 0.03, sdf: 20, tdas: 0.22 };
export const SLIDE_ALL = 64;

// Left and right with a delay before they repeat and a rate once they do; the last one pressed wins.
export class Repeater {
  private readonly held: number[] = [];
  private since = 0;
  private rep = 0;
  private delay = 0;

  constructor(public handling: Handling = DEFAULT_HANDLING) {}

  get dir(): number { return this.held.length > 0 ? this.held[this.held.length - 1] : 0; }

  press(dir: number, touch = false): void {
    if (this.held.includes(dir)) return;
    this.delay = touch ? this.handling.tdas : this.handling.das;
    this.held.push(dir);
    this.since = 0;
    this.rep = 0;
  }

  release(dir: number): void {
    const i = this.held.indexOf(dir);
    if (i < 0) return;
    const wasActive = i === this.held.length - 1;
    this.held.splice(i, 1);
    if (wasActive) {
      this.since = 0;
      this.rep = 0;
    }
  }

  clear(): void {
    this.held.length = 0;
    this.since = 0;
    this.rep = 0;
  }

  // How many cells to shift this frame, past the first one that `press` already cost.
  update(dt: number): number {
    if (this.dir === 0) return 0;
    const { arr } = this.handling;
    const das = this.delay;
    const before = this.since;
    this.since += dt;
    if (this.since < das) return 0;
    let count = 0;
    if (before < das) {
      count = 1;
      this.rep = this.since - das;
    } else this.rep += dt;
    if (arr <= 0) return SLIDE_ALL;
    while (this.rep >= arr) {
      count++;
      this.rep -= arr;
    }
    return count;
  }
}
