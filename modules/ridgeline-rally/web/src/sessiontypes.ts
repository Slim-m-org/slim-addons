export interface Fx {
  count?(n: number): void;
  go?(perfect: boolean): void;
  pick?(item: number): void;
  use?(slot: number, item: number, mine: boolean): void;
  hit?(slot: number, mine: boolean, kind: number, x: number, z: number, by: string): void;
  boom?(kind: number, x: number, z: number): void;
  lap?(lap: number, ms: number, best: boolean): void;
  finished?(place: number, ms: number): void;
  someoneFinished?(name: string, place: number): void;
  wall?(speed: number): void;
  driftStart?(): void;
  turbo?(level: number): void;
  pad?(): void;
  respawned?(): void;
  phase?(phase: number, was: number): void;
  notice?(text: string): void;
  shieldBlock?(): void;
  bump?(): void;
}

export interface Standing { slot: number; id: string; name: string; color: number; bot: boolean; place: number; lap: number; finishMs: number; best: number; me: boolean; prog: number; present: boolean }

export type { Tally } from './championship.ts';
