// A weapon as data: how it sounds, how its action and reload are timed and how it is drawn. Stats stay in combat.ts, keyed by the same index.
import type { GunLook, V3 } from '../render/gunkit.ts';

export type WeaponClass = 'rifle' | 'carbine' | 'smg' | 'pistol' | 'revolver' | 'shotgun' | 'marksman' | 'sniper' | 'heavy' | 'lmg' | 'chaingun' | 'crossbow' | 'energy' | 'knife' | 'internal';

// The synthesised shot, used until the recording is decoded and for guns that have none.
export interface GunVoice {
  kind: 'gun';
  takes?: number;
  secs: number;
  crack: number;
  body: [number, number, number];
  thump: [number, number, number];
  tail: [number, number, number];
  drive: number;
  peak: number;
  action: boolean;
  more?: 'scatter' | 'ring';
}

export type Voice = GunVoice | { kind: 'crossbow' } | { kind: 'blade' };

// What the actions sound like after a shot, and how long the moving part takes to come home.
export interface ActionSpec { sound: 'pump' | 'bolt' | 'rack'; gain: number; cycle: number }

export type ReloadPlan =
  | { kind: 'mag'; rack: false | 'rack' | 'bolt'; loose?: number }
  | { kind: 'shells'; insert: 'shell'; finish: 'pump' }
  | { kind: 'cock'; cockAt: number; loadAt: number };

export interface WeaponSpec {
  id: number;
  cls: WeaponClass;
  // Never dealt by a crate: the starting gun, and what is never held.
  noCrate?: true;
  // What a kill with it pays in a mode of rounds, when its class would pay otherwise.
  killPay?: number;
  // Metres: a bot with this in hand swaps to its sidearm inside `closeBelow`, and only fires it within `fireWithin`.
  bot?: { closeBelow?: number; fireWithin?: number };
  voice: Voice;
  // How loud it is to its owner, the metres it carries at full strength, how much of the room it fills, and whether it arrives after the bullet.
  mix: { gain: number; near: number; echo: number; late?: boolean };
  action?: ActionSpec;
  brass?: { at: number };
  reload: ReloadPlan | null;
  draw: { sound: 'swap' | 'rack'; gain: number };
  // The pitch climbs as it spools up.
  spools?: boolean;
  view: { hip: V3; aimZ: number; heavy: number; flash?: number; optic: Optic; look: GunLook };
}

// What the eye looks through when aimed: the gun's own iron sights, a reflex dot, a holographic ring, a low magnified scope, or a sniper scope.
export type Optic = 'none' | 'irons' | 'dot' | 'holo' | 'scope' | 'sniper';

export interface Cue { sound: string; at: number; gain: number }
