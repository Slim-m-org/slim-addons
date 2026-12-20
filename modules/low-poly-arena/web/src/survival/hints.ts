const KEY = 'lpa.hints';
const SHOW_MS = 6000;

// A tutorial line shows for a few seconds the first time and never again; a page that may keep nothing shows it once per visit.
export class Hints {
  private readonly seen = new Set<string>();
  private readonly since = new Map<string, number>();

  constructor() {
    try {
      for (const k of (localStorage.getItem(KEY) ?? '').split(',')) if (k) this.seen.add(k);
    } catch {
      // Storage may be shut in a framed page.
    }
  }

  once(key: string, text: string, now = performance.now()): string {
    if (!this.since.has(key)) {
      if (this.seen.has(key)) return '';
      this.since.set(key, now);
      this.seen.add(key);
      try {
        localStorage.setItem(KEY, [...this.seen].join(','));
      } catch {
        // Not kept; fine.
      }
    }
    return now - (this.since.get(key) ?? 0) < SHOW_MS ? text : '';
  }
}
