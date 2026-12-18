import { ammoMul, MAX_LIVES } from './cards.ts';
import { BOARDS, CRATE_COST, DOORS, STATIONS, TRAPS, UPGRADES } from './layout.ts';
import { PHASE_PREP, type SvFrame, type SvPlayer } from './pack.ts';
import { FORGE_COSTS, forgeCost, forgeLevel } from './shop.ts';
import { LAST_STAND } from './shop.ts';
import { pickUse, type UseState } from './use.ts';

// What the use key would do here, in the three parts the screen shows: the action, its price, and why it cannot be done yet.
export interface Prompt { key: string; action: string; price: number | null; why: string | null; ok: boolean; progress: number; text: string }

const make = (action: string, o: { price?: number | null; why?: string | null; ok?: boolean; progress?: number; hold?: boolean } = {}): Prompt => {
  const price = o.price ?? null;
  const ok = o.ok ?? true;
  const key = o.hold ? 'Hold V' : 'V';
  return { key, action, price, why: o.why ?? null, ok, progress: o.progress ?? 0, text: `${key}: ${action}${price === null ? '' : ` for ${price}`}${o.why ? ` (${o.why})` : ''}` };
};

const afford = (me: SvPlayer, price: number): { ok: boolean; why: string | null } => (me.points >= price ? { ok: true, why: null } : { ok: false, why: `${price - me.points} more points` });

export function promptFor(at: { x: number; z: number; y: number }, me: SvPlayer, f: SvFrame, use: UseState, name: (slot: number) => string, weapon: string, held: number): Prompt | null {
  const target = pickUse(at.x, at.z, at.y, use);
  if (!target) {
    if (f.phase !== PHASE_PREP) return null;
    const total = f.players.length;
    const ready = f.players.filter((p) => p.ready).length;
    return make(me.ready ? 'Waiting for the others, press again to wait' : 'Start the wave now', { why: `${ready} of ${total} ready`, ok: !me.ready });
  }
  if (target.kind === 'revive') return make(`revive ${name(target.slot)}`, { hold: true, progress: (f.players.find((p) => p.slot === target.slot)?.prog ?? 0) / 100 });
  if (target.kind === 'board') return make(`repair the boards (${use.boards[target.id]} of ${BOARDS})`, { hold: true });
  if (target.kind === 'door') {
    const d = DOORS[target.id];
    return make(`open the ${d.label.toLowerCase()}`, { price: d.cost, ...afford(me, d.cost) });
  }
  const s = STATIONS[target.id];
  if (s.kind === 'forge') {
    const level = forgeLevel(me.wl, held);
    if (level >= FORGE_COSTS.length) return make(`${weapon} is as sharp as it gets`, { ok: false });
    return make(`sharpen the ${weapon} to +${level + 1}`, { price: forgeCost(level), ...afford(me, forgeCost(level)) });
  }
  if (s.kind === 'ammo') {
    const price = Math.round(s.cost * ammoMul(me.cards));
    return make('refill your ammunition', { price, ...afford(me, price) });
  }
  if (s.kind === 'wall') {
    const have = (me.owned & (1 << s.item)) !== 0;
    const price = have ? Math.round((s.cost / 2) * ammoMul(me.cards)) : s.cost;
    return make(have ? `refill ammunition for the ${s.label}` : `buy the ${s.label}`, { price, ...afford(me, price) });
  }
  if (s.kind === 'crate') return make('open the crate: a weapon you do not have', { price: CRATE_COST, ...afford(me, CRATE_COST) });
  if (s.kind === 'plate') return f.iron ? make('Iron straps: fitted, boards hold longer', { ok: false }) : make('fit iron straps: boards hold 70% longer, repairs pay double', { price: s.cost, ...afford(me, s.cost) });
  if (s.kind === 'trap') {
    const t = TRAPS[s.item];
    const wire = f.traps[s.item];
    if (wire > 100) return make(`${t.name} is running`, { ok: false });
    if (wire > 0) return make(`${t.name} resets`, { why: `${wire} s`, ok: false });
    return make(`pull the lever: ${t.name} ${t.text}`, { price: s.cost, ...afford(me, s.cost) });
  }
  if (s.item === LAST_STAND) return me.lives >= MAX_LIVES ? make('Last Stand: you hold as many as you can', { ok: false }) : make(`${s.label}: ${UPGRADES[s.item].text}`, { price: s.cost, ...afford(me, s.cost) });
  const have = (me.upg & (1 << s.item)) !== 0;
  return have ? make(`${s.label}: yours`, { ok: false }) : make(`${s.label}: ${UPGRADES[s.item].text}`, { price: s.cost, ...afford(me, s.cost) });
}

// The short label hung over a stand or lever: its name and what it costs this player, or why not.
export function tagOf(sid: number, me: SvPlayer, f: SvFrame, held: number): { name: string; sub: string; ok: boolean } {
  const s = STATIONS[sid];
  const price = (n: number): { sub: string; ok: boolean } => ({ sub: String(n), ok: me.points >= n });
  if (s.kind === 'wall') {
    const have = (me.owned & (1 << s.item)) !== 0;
    return { name: have ? `${s.label} ammo` : s.label, ...price(have ? Math.round((s.cost / 2) * ammoMul(me.cards)) : s.cost) };
  }
  if (s.kind === 'ammo') return { name: 'Ammo', ...price(Math.round(s.cost * ammoMul(me.cards))) };
  if (s.kind === 'forge') {
    const level = forgeLevel(me.wl, held);
    return level >= FORGE_COSTS.length ? { name: 'Whetstone', sub: 'maxed', ok: false } : { name: `Whetstone +${level + 1}`, ...price(forgeCost(level)) };
  }
  if (s.kind === 'crate') return { name: 'Mystery crate', ...price(CRATE_COST) };
  if (s.kind === 'plate') return f.iron ? { name: s.label, sub: 'fitted', ok: false } : { name: s.label, ...price(s.cost) };
  if (s.kind === 'trap') {
    const wire = f.traps[s.item];
    if (wire > 100) return { name: s.label, sub: 'running', ok: false };
    return wire > 0 ? { name: s.label, sub: `resets ${wire} s`, ok: false } : { name: s.label, ...price(s.cost) };
  }
  if (s.item === LAST_STAND) return me.lives >= MAX_LIVES ? { name: s.label, sub: 'full', ok: false } : { name: s.label, ...price(s.cost) };
  return (me.upg & (1 << s.item)) !== 0 ? { name: s.label, sub: 'yours', ok: false } : { name: s.label, ...price(s.cost) };
}
