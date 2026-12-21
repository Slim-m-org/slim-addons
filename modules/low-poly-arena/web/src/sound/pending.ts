// Sounds that have been scheduled but may still be called off, such as a reload when the weapon is put away.
export interface Stoppable { stop(): void; addEventListener?(type: 'ended', fn: () => void): void }

export class Pending<T extends Stoppable> {
  private list: T[] = [];

  add(src: T | null): void {
    if (!src) return;
    this.list.push(src);
    src.addEventListener?.('ended', () => {
      const at = this.list.indexOf(src);
      if (at >= 0) this.list.splice(at, 1);
    });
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
