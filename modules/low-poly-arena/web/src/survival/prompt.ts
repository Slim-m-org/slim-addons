import { WEAPONS } from '../combat.ts';
import { ammoMul, MAX_LIVES } from './cards.ts';
import { WEAPON_LINES } from '../weaponlines.ts';
import { CRATE_COST, DOORS, LAMP_COST, OPENINGS, STATIONS, STRIKE_NONE, TRAPS, UPGRADES, doorGap, strikeState } from './layout.ts';
import { QUEST_ROPE } from './layoutdef.ts';
import { PHASE_PREP, type SvFrame, type SvPlayer } from './pack.ts';
import { ALL_LANTERNS, BELL_TOLLS } from './quest.ts';
import { BOX_NONE, BOX_ROLLING, FORGE_COSTS, LAST_STAND, ammoPrice, forgeCost, forgeLevel, swapsOut } from './shop.ts';
import { pickUse, type UseState } from './use.ts';

// What the use key would do here, in the three parts the screen shows: the action, its price, and why it cannot be done yet.
// `about` is a short line under it that says what the thing does.
// `idle` is the general offer to start the wave, which the screen leaves out; `full` keeps the key on this page, as the host may not know yet that the guns are full.
export interface Prompt { key: string; hold: boolean; action: string; price: number | null; why: string | null; ok: boolean; progress: number; text: string; at: { x: number; z: number } | null; idle: boolean; full: boolean; perk: number; about: string | null }

interface Extra { about?: string | null; price?: number | null; why?: string | null; ok?: boolean; progress?: number; hold?: boolean; at?: { x: number; z: number }; idle?: boolean; full?: boolean; perk?: number }

const make = (action: string, o: Extra = {}): Prompt => {
  const price = o.price ?? null;
  const key = o.hold ? 'Hold V' : 'V';
  return { key, hold: o.hold ?? false, action, price, why: o.why ?? null, ok: o.ok ?? true, progress: o.progress ?? 0, at: o.at ?? null, idle: o.idle ?? false, full: o.full ?? false, perk: o.perk ?? -1, about: o.about ?? null, text: `${key}: ${action}${price === null ? '' : ` for ${price}`}${o.why ? ` (${o.why})` : ''}` };
};

const afford = (me: SvPlayer, price: number): { ok: boolean; why: string | null } => (me.points >= price ? { ok: true, why: null } : { ok: false, why: `${price - me.points} more points` });

const NO_POWER = 'needs power';
const swapWhy = (out: number): string | null => (out >= 0 ? `swaps your ${WEAPONS[out].name}` : null);

// The bell rope and the red lanterns: what is left to do, until the bell is silent.
function questPrompt(item: number, f: SvFrame, at: { x: number; z: number }): Prompt | null {
  if (f.bell !== BELL_TOLLS) return null;
  if (item !== QUEST_ROPE) {
    if ((f.lanterns & (1 << (item - 1))) !== 0) return null;
    return make('Put out the lantern', { at, ok: f.power >= 1, why: f.power >= 1 ? null : NO_POWER });
  }
  const lit = [1, 2, 4].filter((b) => (f.lanterns & b) === 0).length;
  if (f.lanterns !== ALL_LANTERNS) return make('The rope will not move', { at, ok: false, why: `${lit} red lantern${lit === 1 ? '' : 's'} still lit` });
  const tolling = f.strike < STRIKE_NONE && strikeState(f.strike * 100) !== 'off';
  return tolling ? make('Hold the rope', { at, hold: true, progress: f.rope / 100 }) : make('Hold the rope', { at, hold: true, ok: false, why: 'wait for the toll', progress: f.rope / 100 });
}

export function promptFor(at: { x: number; z: number; y: number }, me: SvPlayer, f: SvFrame, use: UseState, name: (slot: number) => string, weapon: string, held: number, stocked = false): Prompt | null {
  const target = pickUse(at.x, at.z, at.y, use);
  if (!target) {
    if (f.phase !== PHASE_PREP) return null;
    const total = f.players.length;
    const ready = f.players.filter((p) => p.ready).length;
    return make(me.ready ? 'Waiting for the others' : 'Start the wave now', { why: `${ready} of ${total} ready`, ok: !me.ready, idle: true });
  }
  if (target.kind === 'revive') return make(`Revive ${name(target.slot)}`, { hold: true, progress: (f.players.find((p) => p.slot === target.slot)?.prog ?? 0) / 100, at: use.downed.find((d) => d.slot === target.slot) });
  if (target.kind === 'board') return make('Repair', { hold: true, at: OPENINGS[target.id] });
  if (target.kind === 'door') {
    const d = DOORS[target.id];
    const g = doorGap(d);
    return make(`Open ${d.label.toLowerCase()}`, { price: d.cost, at: { x: (g.x0 + g.x1) / 2, z: (g.z0 + g.z1) / 2 }, ...afford(me, d.cost) });
  }
  const s = STATIONS[target.id];
  const spot = { x: s.x, z: s.z };
  const buy = (action: string, price: number, perk = -1, note: string | null = null, about: string | null = null): Prompt => {
    const a = afford(me, price);
    return make(action, { price, at: spot, perk, about, ok: a.ok, why: a.why ?? note });
  };
  const no = (action: string, why: string | null = null, about: string | null = null): Prompt => make(action, { ok: false, at: spot, why, about });
  const full = (): Prompt => make('Your guns are full', { ok: false, at: spot, full: true });
  if (s.kind === 'quest') return questPrompt(s.item, f, spot);
  if (s.kind === 'forge') {
    const level = forgeLevel(me.wl, held);
    return level >= FORGE_COSTS.length ? no(`${weapon} maxed`) : buy(`Sharpen ${weapon} +${level + 1}`, forgeCost(level));
  }
  if (s.kind === 'ammo') return stocked ? full() : buy('Refill your guns', ammoPrice(me.owned, me.cards));
  if (s.kind === 'wall') {
    const have = (me.owned & (1 << s.item)) !== 0;
    if (have && WEAPONS[s.item].melee === true) return no(`${WEAPONS[s.item].name} owned`);
    if (have) return stocked ? full() : buy('Refill your guns', Math.round((s.cost / 2) * ammoMul(me.cards)));
    return buy(WEAPONS[s.item].name, s.cost, -1, swapWhy(swapsOut(me.owned, held, s.item)));
  }
  if (s.kind === 'crate') {
    if (me.box === BOX_ROLLING) return { ...make('The crate is picking', { at: spot }), key: '' };
    if (me.box === BOX_NONE) return buy('Mystery crate', CRATE_COST, -1, null, 'A gun no wall sells. Take it or leave it.');
    return make(`Take the ${WEAPONS[me.box].name}`, { at: spot, why: swapWhy(swapsOut(me.owned, held, me.box)), about: `${WEAPON_LINES[me.box]} Walk away to leave it, ${me.boxSec} s.` });
  }
  if (s.kind === 'plate') return f.iron ? no('Iron straps fitted') : buy('Iron straps', s.cost);
  if (s.kind === 'power') return f.power >= 1 ? null : buy('Start the generator', s.cost);
  if (s.kind === 'lamp') return f.power > 1 ? null : f.power < 1 ? no('Light the lamp', NO_POWER) : buy('Light the lamp', LAMP_COST);
  if (s.kind === 'trap') {
    const t = TRAPS[s.item];
    if (f.power < 1) return no(t.name, NO_POWER);
    const wire = f.traps[s.item];
    if (wire > 100) return no(`${t.name} running`);
    if (wire > 0) return no(t.name, `ready in ${wire} s`);
    return buy(t.name, s.cost);
  }
  const does = UPGRADES[s.item].text;
  if (s.item === LAST_STAND) return me.lives >= MAX_LIVES ? no('Last Stand full', null, does) : buy(s.label, s.cost, s.item, null, does);
  return (me.upg & (1 << s.item)) !== 0 ? no(`${s.label} owned`, null, does) : buy(s.label, s.cost, s.item, null, does);
}
