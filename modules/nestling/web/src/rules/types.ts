export type Food = 'seed' | 'berry' | 'grub' | 'fish';
export const FOODS: readonly Food[] = ['seed', 'berry', 'grub', 'fish'];
export type Hab = 'canopy' | 'reeds' | 'heath' | 'crag';
export const HABS: readonly Hab[] = ['canopy', 'reeds', 'heath', 'crag'];
export type Size = 'S' | 'M' | 'L';
export const SLOTS = 4;

export const FOOD_NAME: Record<Food, string> = { seed: 'Seed', berry: 'Berry', grub: 'Grub', fish: 'Fish' };
export const HAB_NAME: Record<Hab, string> = { canopy: 'Canopy', reeds: 'Reeds', heath: 'Heath', crag: 'Crag' };
export const SIZE_NAME: Record<Size, string> = { S: 'Small', M: 'Medium', L: 'Large' };

// 'a' is a wild slot that any food can pay.
export type Cost = Partial<Record<Food | 'a', number>>;
export type Stock = Record<Food, number>;

export type EvName = 'play' | 'forage' | 'welcome' | 'nest' | 'study' | 'egg' | 'dusk';

export type Cond =
  | { c: 'row'; hab: Hab; min: number }
  | { c: 'eggs'; min: number }
  | { c: 'hand'; min: number }
  | { c: 'birds'; min: number }
  | { c: 'food'; min: number };

export type Fx =
  | { k: 'food'; of: Food | 'any'; n: number }
  | { k: 'take'; n: number }
  | { k: 'egg'; n: number; at: 'self' | 'row' | 'any' | 'sweep' }
  | { k: 'draw'; n: number }
  | { k: 'pts'; n: number }
  | { k: 'echo' }
  | { k: 'swap'; give: Food | 'any'; get: Fx }
  | { k: 'sell'; get: Fx }
  | { k: 'all'; fx: Fx }
  | { k: 'if'; c: Cond; then: Fx[] }
  | { k: 'extra' };

export interface Ability {
  on: EvName;
  who?: 'me' | 'other' | 'any';
  hab?: Hab;
  size?: Size;
  food?: Food;
  self?: boolean;
  fx: Fx[];
}

export type EndRule =
  | { e: 'row'; hab: Hab; each: number }
  | { e: 'size'; size: Size; each: number }
  | { e: 'family'; each: number }
  | { e: 'habs'; each: number }
  | { e: 'food'; per: number; each: number }
  | { e: 'eggsRow'; hab: Hab; per: number }
  | { e: 'full'; each: number }
  | { e: 'cheap'; each: number };

export interface BirdDef {
  id: string;
  name: string;
  latin: string;
  fam: string;
  size: Size;
  habs: Hab[];
  cost: Cost;
  pts: number;
  cap: number;
  blurb: string;
  ab?: Ability;
  end?: EndRule;
}

export interface BirdOn { c: number; eggs: number }

export interface Mods {
  forage: number;
  nest: number;
  study: number;
  discount: number;
  turns: number;
  dusk: number;
  doubleHab: Hab | '';
}

export interface WeatherDef { id: string; name: string; text: string; mods: Partial<Mods> }
export interface GoalDef { id: string; name: string; text: string }
export type Tiers = Array<[number, number]>;
export interface PrivDef { id: string; name: string; text: string; tiers: Tiers; full?: Tiers }
