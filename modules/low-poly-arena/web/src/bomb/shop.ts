import { ANVIL, HUSH, MARKSMAN, PISTOL, SMG, SNIPER, TRIAD } from '../combat.ts';
import { ATTACK, DEFEND } from './rules.ts';

// What one player carries from round to round. `prim` is -1 with no main gun.
export interface Kit5 {
  money: number;
  prim: number;
  sec: number;
  armor: number;
  helmet: boolean;
  nades: number;
  defuser: boolean;
}

export const ARMOR_MAX = 100;
export const NADES_MAX = 2;
// Armour takes this share of a body hit, and of a head hit too with a helmet, until it is worn through.
export const ARMOR_SHARE = 0.5;

export type ItemKind = 'prim' | 'sec' | 'armor' | 'helmet' | 'nade' | 'kit';
export interface Item { name: string; price: number; kind: ItemKind; weapon?: number; side?: number; key: string }

// The buy menu, in the order it is drawn. Each row has its own key, so a keyboard can buy without the mouse.
export const ITEMS: readonly Item[] = [
  { name: 'Anvil', price: 600, kind: 'sec', weapon: ANVIL, key: '1' },
  { name: 'Hush Crossbow', price: 900, kind: 'sec', weapon: HUSH, key: '2' },
  { name: 'Wasp SMG', price: 1200, kind: 'prim', weapon: SMG, key: '3' },
  { name: 'Scatter', price: 1300, kind: 'prim', weapon: 1, key: '4' },
  { name: 'Triad', price: 2000, kind: 'prim', weapon: TRIAD, key: '5' },
  { name: 'VX-7 Rifle', price: 2700, kind: 'prim', weapon: 0, key: '6' },
  { name: 'Heron Marksman', price: 3100, kind: 'prim', weapon: MARKSMAN, key: '7' },
  { name: 'Longbow Sniper', price: 4700, kind: 'prim', weapon: SNIPER, key: '8' },
  { name: 'Armour', price: 650, kind: 'armor', key: '9' },
  { name: 'Helmet', price: 350, kind: 'helmet', key: '0' },
  { name: 'Grenade', price: 300, kind: 'nade', key: '-' },
  { name: 'Defuse kit', price: 400, kind: 'kit', side: DEFEND, key: '=' },
];

export const ARMOR_ITEM = 8;
export const HELMET_ITEM = 9;
export const NADE_ITEM = 10;
export const KIT_ITEM = 11;

export const freshKit = (money: number): Kit5 => ({ money, prim: -1, sec: PISTOL, armor: 0, helmet: false, nades: 0, defuser: false });

// What a player loses by dying: everything but their money.
export const afterDeath = (k: Kit5): Kit5 => freshKit(k.money);

export const loadoutOf = (k: Kit5): number[] => (k.prim >= 0 ? [k.prim, k.sec] : [k.sec]);

// Why an item cannot be bought now, or '' when it can.
export function refusal(k: Kit5, item: Item, side: number): string {
  if (item.side !== undefined && item.side !== side) return 'Defenders only';
  if (owned(k, item)) return 'Owned';
  if (item.kind === 'helmet' && k.armor < ARMOR_MAX && k.money < item.price + ITEMS[ARMOR_ITEM].price) return 'Too dear';
  if (k.money < item.price) return 'Too dear';
  return '';
}

export function owned(k: Kit5, item: Item): boolean {
  switch (item.kind) {
    case 'prim': return k.prim === item.weapon;
    case 'sec': return k.sec === item.weapon;
    case 'armor': return k.armor >= ARMOR_MAX;
    case 'helmet': return k.helmet && k.armor >= ARMOR_MAX;
    case 'nade': return k.nades >= NADES_MAX;
    case 'kit': return k.defuser;
  }
}

// A helmet bought with no armour brings the armour with it at both prices.
export function buy(k: Kit5, index: number, side: number): boolean {
  const item = ITEMS[index];
  if (!item || refusal(k, item, side) !== '') return false;
  let cost = item.price;
  switch (item.kind) {
    case 'prim': k.prim = item.weapon!; break;
    case 'sec': k.sec = item.weapon!; break;
    case 'armor': k.armor = ARMOR_MAX; break;
    case 'helmet':
      if (k.armor < ARMOR_MAX) cost += ITEMS[ARMOR_ITEM].price;
      k.armor = ARMOR_MAX;
      k.helmet = true;
      break;
    case 'nade': k.nades++; break;
    case 'kit': k.defuser = true; break;
  }
  k.money -= cost;
  return true;
}

// What armour leaves of a hit, and wears itself down by what it took.
export function absorb(k: Kit5, dmg: number, head: boolean): number {
  if (k.armor <= 0 || (head && !k.helmet)) return dmg;
  const taken = Math.min(k.armor, dmg * ARMOR_SHARE);
  k.armor = Math.max(0, k.armor - taken);
  if (k.armor === 0) k.helmet = false;
  return dmg - taken;
}

const RIFLES = [0, MARKSMAN, TRIAD];

// A bot spends like a cautious player: full buy when it can, a cheap gun and armour when it is close, and it saves otherwise.
export function botShopping(k: Kit5, side: number, rnd: () => number): number[] {
  const want: number[] = [];
  const at = (weapon: number): number => ITEMS.findIndex((i) => i.weapon === weapon);
  const rifle = k.prim >= 0 ? -1 : side === ATTACK || rnd() < 0.8 ? at(RIFLES[Math.floor(rnd() * RIFLES.length)]) : at(SNIPER);
  if (k.prim < 0 && rifle >= 0 && k.money >= ITEMS[rifle].price + 1000) want.push(rifle, HELMET_ITEM);
  else if (k.prim < 0 && k.money >= 2600) want.push(rnd() < 0.5 ? at(SMG) : at(1), ARMOR_ITEM);
  else if (k.prim < 0 && k.money >= 1400 && rnd() < 0.4) want.push(at(ANVIL), ARMOR_ITEM);
  else if (k.prim >= 0) want.push(HELMET_ITEM);
  if (side === DEFEND) want.push(KIT_ITEM);
  want.push(NADE_ITEM, NADE_ITEM);
  return want;
}
