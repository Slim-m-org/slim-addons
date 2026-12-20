import { ANVIL, HUSH, SNIPER, WEAPONS } from '../combat.ts';

// What a reload is made of: sound, when in the reload (0 to 1), and how loud.
export function reloadPlan(weapon: number, secs: number, shells: number): Array<[string, number, number]> {
  const shell = WEAPONS[weapon].shell;
  if (shell) {
    const out: Array<[string, number, number]> = [];
    for (let i = 0; i < shells; i++) out.push(['shell', (0.35 + i * shell) / secs, 0.34]);
    out.push(['pump', 0.93, 0.42]);
    return out;
  }
  if (weapon === ANVIL) return [['magOut', 0.1, 0.4], ['shell', 0.4, 0.22], ['shell', 0.5, 0.22], ['shell', 0.6, 0.22], ['magIn', 0.8, 0.46]];
  if (weapon === HUSH) return [['rack', 0.3, 0.3], ['magIn', 0.7, 0.3]];
  return [['magOut', 0.12, 0.36], ['magIn', 0.62, 0.46], [weapon === SNIPER ? 'bolt' : 'rack', 0.8, 0.42]];
}
