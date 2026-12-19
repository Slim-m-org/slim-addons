// Whether the touch pad is showing. A phone starts with it; a laptop with a touch screen starts without it, shows it after
// a real touch, and drops it again as soon as the mouse or the keyboard is used.
export class TouchMode {
  private shown: boolean;

  constructor(coarse: boolean, private readonly onChange: (on: boolean) => void = () => undefined) {
    this.shown = coarse;
  }

  get on(): boolean {
    return this.shown;
  }

  private set(on: boolean): void {
    if (on === this.shown) return;
    this.shown = on;
    this.onChange(on);
  }

  pointer(type: string): void {
    if (type === 'touch') this.set(true);
    else if (type === 'mouse') this.set(false);
  }

  key(): void {
    this.set(false);
  }

  // The browser's main-pointer query changed, as when a tablet is docked or undocked.
  coarse(c: boolean): void {
    this.set(c);
  }
}
