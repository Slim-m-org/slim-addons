// Sounds that have been scheduled but may still be called off, such as a reload when the weapon is put away.
export interface Stoppable { stop(): void }

export class Pending<T extends Stoppable> {
  private list: T[] = [];

  add(src: T | null): void {
    if (src) this.list.push(src);
  }

  get size(): number {
    return this.list.length;
  }

  stopAll(): void {
    for (const src of this.list.splice(0)) {
      try {
        src.stop();
      } catch {
        // Already finished.
      }
    }
  }
}
