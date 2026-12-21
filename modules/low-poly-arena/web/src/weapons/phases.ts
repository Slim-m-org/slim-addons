// The moments of a reload, in the fraction of it gone. The view model animates by these and the sounds are placed by them, so the two cannot drift apart.
import { SHELL_LEAD } from '../combat.ts';
import type { ReloadPlan, WeaponSpec, Cue } from './spec.ts';

// The magazine comes out over outStart..outEnd, stays away, goes back over inStart..inEnd, and the bolt is worked over pull*.
export const MAG = { outStart: 0.14, outEnd: 0.32, inStart: 0.5, inEnd: 0.68, pullStart: 0.8, pullPeak: 0.87, pullHold: 0.89, pullEnd: 0.95 } as const;

// The forend stroke that ends a one-at-a-time reload takes this long and finishes as the reload does.
export const PUMP_LEN = 0.15;

// The pulled-back action after a shot rises over the first part of its cycle and is home by the last.
export const CYCLE = { start: 0.32, top: 0.5, hold: 0.58, end: 0.8 } as const;

// When each of n rounds is heard going in, and the forend stroke that follows. A round goes in at the moment the sim credits it, and the last one just ahead of the stroke, which ends as the reload does. `scale` stretches the reload as the sim does.
export function shellTimes(shellSecs: number, secs: number, n: number, scale = 1): { rounds: number[]; strokeFrom: number; pump: number } {
  const len = PUMP_LEN * scale;
  const strokeFrom = Math.max(0, secs - len);
  const gap = Math.min(shellSecs, PUMP_LEN) * scale;
  const rounds = Array.from({ length: n }, (_, k) => Math.min((SHELL_LEAD + (k + 1) * shellSecs) * scale, strokeFrom - (n - 1 - k) * gap));
  if (n > 0) rounds[n - 1] = strokeFrom;
  return { rounds, strokeFrom, pump: strokeFrom + len / 2 };
}

// The same, as the fraction of the reload gone.
export function shellFracs(shellSecs: number, secs: number, n: number): { rounds: number[]; strokeFrom: number; pump: number } {
  const t = shellTimes(shellSecs, secs, n);
  return { rounds: t.rounds.map((x) => x / secs), strokeFrom: t.strokeFrom / secs, pump: t.pump / secs };
}

// Seconds after a shot when the worked action is at its furthest, which is when it is heard.
export const actionAt = (cycle: number): number => cycle * ((CYCLE.top + CYCLE.hold) / 2);

export function reloadCues(plan: ReloadPlan | null, secs: number, shells: number, shellSecs = 0, scale = 1): Cue[] {
  if (!plan) return [];
  if (plan.kind === 'cock') return [{ sound: 'rack', at: plan.cockAt * secs, gain: 0.3 }, { sound: 'magIn', at: plan.loadAt * secs, gain: 0.3 }];
  if (plan.kind === 'shells') {
    const t = shellTimes(shellSecs, secs, shells, scale);
    return [...t.rounds.map((at): Cue => ({ sound: plan.insert, at, gain: 0.34 })), { sound: plan.finish, at: t.pump, gain: 0.42 }];
  }
  const out: Cue[] = [{ sound: 'magOut', at: (MAG.outStart + 0.02) * secs, gain: 0.4 }];
  for (let i = 0; i < (plan.loose ?? 0); i++) out.push({ sound: 'shell', at: (MAG.outEnd + ((MAG.inStart - MAG.outEnd) * (i + 1)) / ((plan.loose ?? 0) + 1)) * secs, gain: 0.22 });
  out.push({ sound: 'magIn', at: (MAG.inEnd - 0.02) * secs, gain: 0.46 });
  if (plan.rack) out.push({ sound: plan.rack, at: MAG.pullPeak * secs, gain: 0.42 });
  return out;
}

// The sounds that follow a shot: the worked action, then the case.
export function shotCues(spec: WeaponSpec): Cue[] {
  const out: Cue[] = [];
  if (spec.action) out.push({ sound: spec.action.sound, at: actionAt(spec.action.cycle), gain: spec.action.gain });
  if (spec.brass) out.push({ sound: 'brass', at: spec.brass.at, gain: 0.1 });
  return out;
}

// The sound of bringing the weapon up, early enough that it is done by the time the gun can fire.
export const drawCue = (spec: WeaponSpec, drawSecs: number): Cue => ({ sound: spec.draw.sound, at: Math.min(0.12, drawSecs * 0.4), gain: spec.draw.gain });
