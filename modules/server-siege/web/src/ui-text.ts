import { ENEMIES, TOWERS, statsOf } from './content.ts';
import type { Stats } from './content.ts';

const n1 = (v: number): string => (Math.round(v * 10) / 10).toString();
const tiles = (v: number): string => `${n1(v)} tiles`;
const pct = (v: number): string => `${Math.round(v * 100)}%`;

// What the stats panel shows for a tower: one short row per number that matters for its job.
export function statRows(kind: number, a: number, b: number): Array<[string, string]> {
  const s: Stats = statsOf(kind, a, b);
  const d = TOWERS[kind];
  const rows: Array<[string, string]> = [];
  const dps = (s.dmg * s.count) / s.cd;
  switch (d.attack) {
    case 'aura':
      rows.push(['Damage', `${n1(s.dmg)} every ${n1(s.cd)}s to all in range`], ['Range', tiles(s.range)]);
      if (s.shred) rows.push(['Exposes', `enemies take ${pct(s.shred)} more`]);
      if (s.slow) rows.push(['Slows', pct(s.slow)]);
      break;
    case 'lob':
      rows.push(['Damage', `${n1(s.dmg)}${s.count > 1 ? ` x${s.count}` : ''} every ${n1(s.cd)}s`], ['Range', tiles(s.range)], ['Splash', tiles(s.rad)], ['Lingers', `${n1(s.linger)}s, ${n1(s.zdps)} dps`]);
      rows.push(['Slows', pct(s.slow)]);
      if (s.stunT) rows.push(['Stuns', `${n1(s.stunT)}s on landing`]);
      break;
    case 'pulse':
      rows.push(['Shockwave', `${n1(s.dmg)} every ${n1(s.cd)}s`], ['Radius', tiles(s.range)], ['Knockback', `${n1(s.knock)} tiles`], ['Stun', `${n1(s.stunT)}s`]);
      if (s.buff) rows.push(['Nearby towers', `+${pct(s.buff)} speed${s.dbuff ? `, +${pct(s.dbuff)} damage` : ''}`]);
      break;
    case 'support':
      rows.push(['Income', `$${s.income} each wave`], ['Hype', `+${pct(s.buff)} speed${s.dbuff ? `, +${pct(s.dbuff)} damage` : ''}`], ['Range', tiles(s.range)]);
      break;
    case 'chain':
      rows.push(['Damage', `${n1(s.dmg)} every ${n1(s.cd)}s`], ['Range', tiles(s.range)], ['Jumps to', `${s.chain} more enemies`]);
      if (s.stunT) rows.push(['Stuns', `${n1(s.stunT)}s`]);
      if (s.shred) rows.push(['Exposes', `enemies take ${pct(s.shred)} more`]);
      break;
    case 'hammer':
      rows.push(['Damage', `${n1(s.dmg)} every ${n1(s.cd)}s`], ['Range', tiles(s.range)], ['Slam size', tiles(s.rad)], ['Bans', `below ${pct(s.exec)} health`], ['Slows', `${pct(s.slow)} for ${n1(s.slowT)}s`]);
      if (s.stunT) rows.push(['Freezes', `${n1(s.stunT)}s`]);
      break;
    case 'groan':
      rows.push(['Stun', `${n1(s.stunT)}s every ${n1(s.cd)}s`], ['Range', tiles(s.range)]);
      if (s.dmg) rows.push(['Damage', n1(s.dmg)]);
      if (s.zdps) rows.push(['Grill patch', `${n1(s.zdps)} dps for ${n1(s.ztime)}s`]);
      break;
    case 'mines':
      rows.push(['Mines', `up to ${s.mines}, one every ${n1(s.cd)}s`], ['Blast', `${n1(s.dmg)} in ${tiles(s.rad)}`], ['Range', tiles(s.range)]);
      if (s.stunT) rows.push(['Stuns', `${n1(s.stunT)}s`]);
      if (s.slow) rows.push(['Slows', pct(s.slow)]);
      break;
  }
  if (d.attack !== 'support' && d.attack !== 'groan' && dps > 0 && d.attack !== 'mines') rows.push(['About', `${Math.round(dps)} damage per second`]);
  rows.push(['Hits', s.air > 0 ? 'ground and air' : 'ground only']);
  return rows;
}

// The line under the result that gives the next game a number to beat; before is the best wave from earlier games, 0 when there were none.
export function bestLine(wave: number, before: number): string {
  if (before <= 0) return '';
  if (wave > before) return `New personal best: wave ${wave}, up from ${before}.`;
  return wave === before ? `That ties your best, wave ${before}.` : `Your best is wave ${before}.`;
}

export const SHORT: string[] = [
  'Stink aura that ignores armor',
  'Lobs plush that linger',
  'Shockwave and shove',
  'Income and haste for friends',
  'Chain lightning, hits fliers',
  'Slam, slow and ban weak ones',
  'Stuns crowds, grills the road',
  'Mines on the road',
];

// Money in the top bar must stay short: 974389 reads 974k and 1.2M stays 1.2M.
export function shortMoney(n: number): string {
  const v = Math.floor(n);
  if (v < 10000) return `${v}`;
  if (v < 1_000_000) return `${v < 100_000 ? (v / 1000).toFixed(1).replace(/\.0$/, '') : Math.floor(v / 1000)}k`;
  return `${(v / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
}

const FIELDS: Array<[keyof Stats, string, (v: number) => string]> = [
  ['dmg', 'Damage', n1], ['cd', 'Every', (v) => `${n1(v)}s`], ['range', 'Range', (v) => `${n1(v)} tiles`], ['rad', 'Size', (v) => `${n1(v)} tiles`],
  ['stunT', 'Stun', (v) => `${n1(v)}s`], ['slow', 'Slow', pct], ['chain', 'Jumps', n1], ['mines', 'Mines', n1], ['income', 'Income', (v) => `$${v}`],
  ['buff', 'Speed boost', pct], ['dbuff', 'Damage boost', pct], ['exec', 'Ban below', pct], ['knock', 'Knockback', (v) => `${n1(v)} tiles`],
  ['count', 'Thrown', n1], ['zdps', 'Burn dps', n1], ['linger', 'Lingers', (v) => `${n1(v)}s`],
];

// What an upgrade changes, as old and new numbers: "Every 1.5s to 1.1s".
export function upgradeDiff(kind: number, a: number, b: number, path: 0 | 1): string[] {
  const from = statsOf(kind, a, b);
  const to = statsOf(kind, path === 0 ? a + 1 : a, path === 1 ? b + 1 : b);
  const out: string[] = [];
  for (const [key, label, fmt] of FIELDS) {
    if (from[key] === to[key]) continue;
    out.push(`${label} ${fmt(from[key])} to ${fmt(to[key])}`);
  }
  return out.slice(0, 3);
}

export interface Advice { tags: string[]; strong: string[]; weak: string[]; tip: string }

const hitsAir = (kind: number): boolean => TOWERS[kind].attack !== 'support' && statsOf(kind, 0, 0).air > 0;
export const groundOnly = (kind: number): boolean => TOWERS[kind].attack !== 'support' && !hitsAir(kind);

// What an enemy is and what answers it, from the same numbers the rules use.
export function enemyAdvice(id: number): Advice {
  const e = ENEMIES[id];
  const tags: string[] = [];
  if (e.air) tags.push('Flier');
  if (e.armor >= 2) tags.push('Armored');
  if (e.speed >= 1.7) tags.push('Fast');
  if (e.boss) tags.push('Boss');
  const strong = TOWERS.filter((t) => (e.res[t.id] ?? 0) < 0).map((t) => t.name);
  const weak = TOWERS.filter((t) => (e.res[t.id] ?? 0) > 0).map((t) => t.name);
  let tip = '';
  if (e.air) tip = `Needs a tower that hits air: ${TOWERS.filter((t) => hitsAir(t.id)).map((t) => t.name).join(', ')}.`;
  else if (e.armor >= 2) tip = 'Armor soaks small hits. Armor-ignoring towers (Gamer, Hacker) and big hits work best.';
  else if (e.speed >= 1.7) tip = 'Slow it down: plush landings, mines and the mod slow what they hit.';
  else if (e.key === 'medic') tip = 'Heals the others around it. Kill it first, or ban it with the Mod.';
  else if (e.key === 'clone' || e.key === 'botnet') tip = 'Splits when it dies. Area damage clears the pieces.';
  return { tags, strong, weak, tip };
}

// What to say after a loss: the kinds that got through most, and what stops them.
export function leakAdvice(leaks: number[]): string {
  let worst = -1;
  let score = 0;
  leaks.forEach((n, i) => { const v = n * ENEMIES[i].leak; if (v > score) { score = v; worst = i; } });
  if (worst < 0) return '';
  const e = ENEMIES[worst];
  const a = enemyAdvice(worst);
  const best = a.strong.length ? ` ${a.strong.join(' and ')} answer it best.` : '';
  return `${leaks[worst]} ${e.name}${leaks[worst] === 1 ? '' : 's'} got through, the most uptime lost. ${a.tip}${best}`.trim();
}

export const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);
