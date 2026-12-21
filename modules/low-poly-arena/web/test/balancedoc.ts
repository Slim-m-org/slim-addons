// Rewrites the generated table in WEAPON-BALANCE.md: node --experimental-transform-types test/balancedoc.ts
import { readFileSync, writeFileSync } from 'node:fs';
import { ANVIL, CINDER, COMET, HUSH, PISTOL, SHOTGUN, SNIPER, SUNLANCE } from '../src/combat.ts';
import { PRIMARIES } from '../src/loadout.ts';
import { tableRows } from './balancetable.ts';

const FILE = new URL('../../WEAPON-BALANCE.md', import.meta.url);
const START = '<!-- table:start -->';
const END = '<!-- table:end -->';
const doc = readFileSync(FILE, 'utf8');
const rows = tableRows([...PRIMARIES, SNIPER, SHOTGUN, PISTOL, ANVIL, HUSH, CINDER, COMET, SUNLANCE]);
writeFileSync(FILE, `${doc.slice(0, doc.indexOf(START) + START.length)}\n${rows.join('\n')}\n${doc.slice(doc.indexOf(END))}`);
