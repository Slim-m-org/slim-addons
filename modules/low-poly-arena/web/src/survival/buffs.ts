import { FIELD_HALF } from './layout.ts';
import { BUFF_TYPES, MAX_DROPS, type Buff, type Drop } from './pack.ts';

// Gifts that foes sometimes leave behind. Walking over one gives the whole team the effect for a while.
export const BUFF_EMBER = 0;
export const BUFF_THAW = 1;
export const BUFF_LANTERN = 2;
export const BUFF_HEARTH = 3;

export interface BuffDef { name: string; text: string; secs: number; color: number }

export const BUFFS: BuffDef[] = [
  { name: 'Ember Tin', text: 'Everyone hits 50% harder', secs: 25, color: 0xff7a3a },
  { name: 'Thaw Bell', text: 'Foes move 45% slower', secs: 20, color: 0x7fe9ff },
  { name: 'Gold Lantern', text: 'Every point earned counts double', secs: 25, color: 0xffd36a },
  { name: 'Hearth Smoke', text: 'Everyone takes half damage', secs: 18, color: 0x8dff9a },
];

export const DROP_LIFE = 22;
export const PICKUP_RANGE = 1.3;
export const EMBER_MUL = 1.5;
export const THAW_SLOW = 0.55;
export const HEARTH_MUL = 0.5;

// What each kind of foe is worth as a source of gifts, as a chance out of one.
export const DROP_CHANCE = [0.05, 0.03, 0.4, 0.2, 1];

interface Lying extends Drop { id: number }

export class Gifts {
  private clock = 0;
  private readonly until = new Map<number, number>();
  private lying: Lying[] = [];
  private nextId = 0;

  reset(): void {
    this.clock = 0;
    this.until.clear();
    this.lying = [];
  }

  active(type: number): boolean {
    return (this.until.get(type) ?? 0) > this.clock;
  }

  get drops(): readonly Lying[] {
    return this.lying;
  }

  // The chance is rolled by the caller so that tests can force it.
  leave(type: number, x: number, z: number): void {
    const lim = FIELD_HALF - 1;
    if (this.lying.length >= MAX_DROPS) this.lying.shift();
    this.lying.push({ id: this.nextId++, type, x: Math.max(-lim, Math.min(lim, x)), z: Math.max(-lim, Math.min(lim, z)), sec: DROP_LIFE });
  }

  grant(type: number): void {
    this.until.set(type, this.clock + BUFFS[type].secs);
  }

  // `at` are the places the players stand; returns the kinds picked up this step.
  step(dt: number, at: Array<{ x: number; z: number }>): number[] {
    this.clock += dt;
    const got: number[] = [];
    this.lying = this.lying.filter((d) => {
      d.sec -= dt;
      if (d.sec <= 0) return false;
      if (!at.some((p) => Math.hypot(p.x - d.x, p.z - d.z) < PICKUP_RANGE)) return true;
      this.grant(d.type);
      got.push(d.type);
      return false;
    });
    return got;
  }

  buffs(): Buff[] {
    const out: Buff[] = [];
    for (let t = 0; t < BUFF_TYPES; t++) if (this.active(t)) out.push({ type: t, sec: Math.ceil((this.until.get(t) as number) - this.clock) });
    return out;
  }

  frame(): Drop[] {
    return this.lying.map((d) => ({ type: d.type, x: d.x, z: d.z, sec: Math.ceil(d.sec) }));
  }

  restore(buffs: Buff[], drops: Drop[]): void {
    this.reset();
    for (const b of buffs) this.until.set(b.type, b.sec);
    for (const d of drops) this.lying.push({ ...d, id: this.nextId++ });
  }
}
