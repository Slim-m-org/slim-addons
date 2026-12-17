import type { Ranked } from '../stats.ts';

const HEADS: Array<[string, string, (r: Ranked) => string]> = [
  ['Kills', 'Players eliminated', (r) => String(r.kills)],
  ['K/D', 'Player and bot kills for each death', (r) => ((r.kills + r.bots) / Math.max(1, r.deaths)).toFixed(2)],
  ['Wins', 'Matches won', (r) => String(r.wins)],
  ['Streak', 'Most kills in one life', (r) => String(r.streak)],
  ['Longest', 'Farthest kill', (r) => `${r.longest} m`],
  ['Bots', 'Bots eliminated', (r) => String(r.bots)],
];
const SHOWN = 10;

// The lifetime leaderboard on the start screen. Names come from other members, so everything is set as text.
export class Board {
  readonly box = document.createElement('div');

  constructor() {
    this.box.id = 'board';
    this.box.hidden = true;
  }

  show(rows: Ranked[] | null): void {
    this.box.hidden = rows === null;
    if (rows === null) return;
    const title = document.createElement('h3');
    title.textContent = 'Leaderboard';
    if (rows.length === 0) {
      const none = document.createElement('p');
      none.className = 'hint';
      none.textContent = 'Nobody has finished a fight yet. Your lifetime stats will show here.';
      this.box.replaceChildren(title, none);
      return;
    }
    const table = document.createElement('table');
    const head = table.createTHead().insertRow();
    for (const [text, hint] of [['Player', ''], ...HEADS]) {
      const th = document.createElement('th');
      th.textContent = text as string;
      th.title = hint as string;
      head.append(th);
    }
    const body = table.createTBody();
    const mine = rows.findIndex((r) => r.me);
    const shown = rows.slice(0, SHOWN).map((r, i) => [r, i] as const);
    if (mine >= SHOWN) shown.push([rows[mine], mine]);
    for (const [r, i] of shown) {
      const tr = body.insertRow();
      if (r.me) tr.className = 'me';
      for (const text of [`${i + 1}. ${r.name}`, ...HEADS.map(([, , f]) => f(r))]) tr.insertCell().textContent = text;
    }
    this.box.replaceChildren(title, table);
  }
}
