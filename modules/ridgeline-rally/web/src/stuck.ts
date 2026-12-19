const STUCK_KMH = 5;
const STUCK_AFTER_S = 3;

// Tells once when a kart has sat still for a few seconds with the gas on.
export class StuckHint {
  private still = 0;
  private told = false;

  update(dt: number, kmh: number, gas: boolean, racing: boolean): boolean {
    if (!racing || !gas || kmh >= STUCK_KMH) {
      this.still = 0;
      this.told = false;
      return false;
    }
    this.still += dt;
    if (this.told || this.still < STUCK_AFTER_S) return false;
    this.told = true;
    return true;
  }
}
