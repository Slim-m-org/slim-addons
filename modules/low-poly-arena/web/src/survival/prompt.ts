import { ammoMul, MAX_LIVES } from './cards.ts';
import { CRATE_COST, LAMP_COST, POWER_COST, DOORS, OPENINGS, STATIONS, TRAPS, UPGRADES } from './layout.ts';
import { PHASE_PREP, type SvFrame, type SvPlayer } from './pack.ts';
import { ammoPrice, FORGE_COSTS, forgeCost, forgeLevel } from './shop.ts';
import { LAST_STAND } from './shop.ts';
import { WEAPONS } from '../combat.ts';
import { doorGap } from './layout.ts';
import { pickUse, type UseState } from './use.ts';

// What the use key would do here, in the three parts the screen shows: the action, its price, and why it cannot be done yet.
export interface Prompt { key: string; action: string; price: number | null; why: string | null; ok: boolean; progress: number; text: string; at: { x: number; z: number } | null; idle: boolean; perk: number }

const make = (action: string, o: { price?: number | null; why?: string | null; ok?: boolean; progress?: number; hold?: boolean; at?: { x: number; z: number }; idle?: boolean; perk?: number } = {}): Prompt => {
  const price = o.price ?? null;
  const ok = o.ok ?? true;
  const key = o.hold ? 'Hold V' : 'V';
  return { key, action, price, why: o.why ?? null, ok, progress: o.progress ?? 0, at: o.at ?? null, idle: o.idle ?? false, perk: o.perk ?? -1, text: `${key}: ${action}${price === null ? '' : ` for ${price}`}${o.why ? ` (${o.why})` : ''}` };
};

const afford = (me: SvPlayer, price: number): { ok: boolean; why: string | null } => (me.points >= price ? { ok: true, why: null } : { ok: false, why: `${price - me.points} more points` });

export function promptFor(at: { x: number; z: number; y: number }, me: SvPlayer, f: SvFrame, use: UseState, name: (slot: number) => string, weapon: string, held: number): Prompt | null {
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
  const buy = (action: string, price: number, perk = -1): Prompt => make(action, { price, at: spot, perk, ...afford(me, price) });
  const no = (action: string): Prompt => make(action, { ok: false, at: spot });
  if (s.kind === 'forge') {
    const level = forgeLevel(me.wl, held);
    return level >= FORGE_COSTS.length ? no(`${weapon} maxed`) : buy(`Sharpen ${weapon} +${level + 1}`, forgeCost(level));
  }
  if (s.kind === 'ammo') return buy(`Refill ${weapon}`, ammoPrice(held, me.cards));
  if (s.kind === 'wall') {
    const have = (me.owned & (1 << s.item)) !== 0;
    if (have && WEAPONS[s.item]?.melee === true) return no(`${s.label} owned`);
    return have ? buy(`${s.label} ammo`, Math.round((s.cost / 2) * ammoMul(me.cards))) : buy(s.label, s.cost);
  }
  if (s.kind === 'crate') return buy('Mystery crate', CRATE_COST);
  if (s.kind === 'plate') return f.iron ? no('Iron straps fitted') : buy('Iron straps', s.cost);
  if (s.kind === 'power') return f.power >= 1 ? null : buy('Start the generator', POWER_COST);
  if (s.kind === 'lamp') return f.power === 1 ? buy('Light the lamp', LAMP_COST) : null;
  if (s.kind === 'trap') {
    const t = TRAPS[s.item];
    if (f.power < 1) return make(t.name, { why: 'needs power', ok: false, at: spot });
    const wire = f.traps[s.item];
    if (wire > 100) return no(`${t.name} running`);
    if (wire > 0) return make(`${t.name} resets`, { why: `${wire} s`, ok: false, at: spot });
    return buy(t.name, s.cost);
  }
  if (s.item === LAST_STAND) return me.lives >= MAX_LIVES ? no('Last Stand full') : buy(s.label, s.cost, s.item);
  return (me.upg & (1 << s.item)) !== 0 ? no(`${s.label} owned`) : buy(s.label, s.cost, s.item);
}
