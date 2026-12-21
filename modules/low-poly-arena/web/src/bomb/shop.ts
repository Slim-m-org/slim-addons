import { ANVIL, HUSH, MARKSMAN, PISTOL, RIFLE, SHOTGUN, SMG, SNIPER, TRIAD, WEAPONS } from '../combat.ts';
import { ATTACK, DEFEND, money } from './rules.ts';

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

// A gun's row is named by the weapon table, so the two cannot disagree.
const gun = (row: Omit<Item, 'name'> & { weapon: number }): Item => ({ ...row, name: WEAPONS[row.weapon].name });

// The buy menu, in the order it is drawn. Each row has its own key, so a keyboard can buy without the mouse.
export const ITEMS: readonly Item[] = [
  gun({ price: 600, kind: 'sec', weapon: ANVIL, key: '1' }),
  gun({ price: 900, kind: 'sec', weapon: HUSH, key: '2' }),
  gun({ price: 1200, kind: 'prim', weapon: SMG, key: '3' }),
  gun({ price: 1300, kind: 'prim', weapon: SHOTGUN, key: '4' }),
  gun({ price: 2000, kind: 'prim', weapon: TRIAD, key: '5' }),
  gun({ price: 2700, kind: 'prim', weapon: RIFLE, key: '6' }),
  gun({ price: 3100, kind: 'prim', weapon: MARKSMAN, key: '7' }),
  gun({ price: 4700, kind: 'prim', weapon: SNIPER, key: '8' }),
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
  const cost = item.kind === 'helmet' && k.armor < ARMOR_MAX ? item.price + ITEMS[ARMOR_ITEM].price : item.price;
  return k.money < cost ? `Need ${money(cost - k.money)}` : '';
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

const RIFLES = [RIFLE, MARKSMAN, TRIAD];
const itemOf = (weapon: number): number => ITEMS.findIndex((i) => i.weapon === weapon);
// A team whose average purse is under this saves: a round of pistols now buys a full set the next.
export const ECO_LINE = 2000;

// A cautious player's buys, in order: rifle and armour when rich, a cheap gun and armour mid-way, little while the team is broke (`teamCash` is its average purse).
export function botShopping(k: Kit5, side: number, rnd: () => number, teamCash = k.money): number[] {
  const sim = { ...k };
  const want: number[] = [];
  const take = (index: number): boolean => {
    const ok = index >= 0 && buy(sim, index, side);
    if (ok) want.push(index);
    return ok;
  };
  const broke = teamCash < ECO_LINE;
  if (sim.prim < 0) {
    const afford = (index: number, reserve: number): boolean => ITEMS[index].price + reserve <= sim.money;
    const pool = (side === DEFEND && rnd() < 0.2 ? [SNIPER, ...RIFLES] : RIFLES).map(itemOf).filter((i) => afford(i, ITEMS[ARMOR_ITEM].price));
    if (pool.length > 0) {
      take(pool[Math.floor(rnd() * Math.min(2, pool.length))]);
      take(HELMET_ITEM);
      take(ARMOR_ITEM);
    } else if (afford(itemOf(SMG), ITEMS[ARMOR_ITEM].price) && !(broke && sim.money < ECO_LINE)) {
      take(rnd() < 0.5 ? itemOf(SMG) : itemOf(SHOTGUN));
      take(ARMOR_ITEM);
    } else if (!broke && sim.money >= 1250 && rnd() < 0.5) {
      take(itemOf(ANVIL));
      take(ARMOR_ITEM);
    }
  } else {
    take(HELMET_ITEM);
    take(ARMOR_ITEM);
  }
  const saving = sim.prim < 0 && broke;
  if (!saving && side === DEFEND) take(KIT_ITEM);
  if (!saving && sim.money >= 300 && rnd() < 0.5) take(NADE_ITEM);
  if (!saving && sim.money >= 1500 && rnd() < 0.5) take(NADE_ITEM);
  return want;
}
