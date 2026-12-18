// Rewards offered between waves: three cards, take one, and every one of them costs something.

export interface CardDef { id: number; name: string; gain: string; cost: string }

export const CARDS: CardDef[] = [
  { id: 0, name: 'Glass Edge', gain: 'Hit 40% harder', cost: 'take 25% more' },
  { id: 1, name: 'Thick Hide', gain: 'Take 30% less', cost: 'reload 25% slower' },
  { id: 2, name: 'Scavenger', gain: 'Kills pay 40% more', cost: 'ammo costs 50% more' },
  { id: 3, name: 'Field Medic', gain: 'Revive twice as fast, +100 each', cost: 'repair 40% slower' },
  { id: 4, name: 'Quick Hands', gain: 'Reload 35% faster', cost: 'guns hit 10% softer' },
  { id: 5, name: "Hunter's Eye", gain: 'Weak spots hit 50% harder', cost: 'body shots 15% softer' },
  { id: 6, name: 'Trapper', gain: 'Traps reset twice as fast and pay double', cost: 'guns hit 15% softer' },
  { id: 7, name: 'Second Skin', gain: 'One more Last Stand', cost: 'earn 20% fewer points' },
];

export const CARD_COUNT = CARDS.length;
export const OFFER_EVERY = 2;
export const MAX_LIVES = 3;

const has = (cards: number, id: number): boolean => (cards & (1 << id)) !== 0;

// What the cards held do to each number the game computes.
export const damageDealt = (cards: number, weak: boolean): number =>
  (has(cards, 0) ? 1.4 : 1) * (has(cards, 4) ? 0.9 : 1) * (has(cards, 6) ? 0.85 : 1) * (has(cards, 5) ? (weak ? 1.5 : 0.85) : 1);
export const damageTaken = (cards: number): number => (has(cards, 0) ? 1.25 : 1) * (has(cards, 1) ? 0.7 : 1);
export const reloadMul = (cards: number): number => (has(cards, 1) ? 1.25 : 1) * (has(cards, 4) ? 0.65 : 1);
export const ammoMul = (cards: number): number => (has(cards, 2) ? 1.5 : 1);
export const killMul = (cards: number): number => (has(cards, 2) ? 1.4 : 1) * (has(cards, 7) ? 0.8 : 1);
export const reviveMul = (cards: number): number => (has(cards, 3) ? 0.5 : 1);
export const repairMul = (cards: number): number => (has(cards, 3) ? 1.4 : 1);
export const trapCooldownMul = (cards: number): number => (has(cards, 6) ? 0.5 : 1);
export const trapPayMul = (cards: number): number => (has(cards, 6) ? 2 : 1);
export const hasCard = has;

// Three different cards the player does not hold yet; fewer when there are not three left.
export function dealOffer(cards: number, rnd: () => number): number[] {
  const left = CARDS.filter((c) => !has(cards, c.id)).map((c) => c.id);
  const out: number[] = [];
  while (out.length < 3 && left.length > 0) out.push(left.splice(Math.floor(rnd() * left.length), 1)[0]);
  return out;
}

// Offers pack into one number for the wire: a count in the low two bits and three card ids of three bits each above it.
export const packOffer = (offer: number[]): number => offer.reduce((acc, id, i) => acc | ((id & 7) << (2 + 3 * i)), offer.length & 3);
export const unpackOffer = (v: number): number[] => Array.from({ length: v & 3 }, (_, i) => (v >> (2 + 3 * i)) & 7);
