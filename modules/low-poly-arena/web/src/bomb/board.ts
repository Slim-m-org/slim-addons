import type { ScoreRow } from '../session.ts';
import { TEAM_DEFS } from '../teamdefs.ts';
import { teamMark } from '../ui/teamhud.ts';
import { PH_OVER, type BombFrame } from './pack.ts';
import { HALF_ROUNDS, OT_HALF } from './rules.ts';
import { historyOf, kitIn, money, SIDE_NAMES, sideIn, WHY_MARKS } from './view.ts';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};

// The 5v5 board: the round score, every round so far as a strip, and each team's players with their money for teammates.
export class BombBoard {
  readonly root = el('div', 'bz-board panel');
  private key = '';

  constructor() {
    this.root.hidden = true;
  }

  show(on: boolean): void {
    this.root.hidden = !on;
  }

  update(f: BombFrame, rows: ScoreRow[], myTeam: number, alive: ReadonlySet<number>, carrier: number): void {
    const key = JSON.stringify([f.sc, f.h.length, f.r, rows.map((r) => [r.slot, r.kills, r.deaths, r.team, alive.has(r.slot)]), f.k.map((k) => [k.slot, k.kit.money]), myTeam, carrier]);
    if (key === this.key) return;
    this.key = key;
    this.root.textContent = '';
    const title = el('h2');
    title.append(teamMark(0), el('span', '', TEAM_DEFS[0].name), el('b', '', `${f.sc[0]}  -  ${f.sc[1]}`), el('span', '', TEAM_DEFS[1].name), teamMark(1));
    this.root.append(title, this.strip(f));
    const t = el('table');
    const head = el('tr');
    head.append(el('th', '', 'Player'), el('th', 'n', 'Money'), el('th', 'n', 'Kills'), el('th', 'n', 'Deaths'));
    t.append(head);
    for (const team of myTeam === 1 ? [1, 0] : [0, 1]) {
      const tr = el('tr', 'teamrow');
      const td = el('td');
      td.colSpan = 4;
      td.append(teamMark(team), ` ${TEAM_DEFS[team].name} team  -  ${SIDE_NAMES[sideIn(f, team)]}`);
      tr.append(td);
      t.append(tr);
      for (const r of rows.filter((x) => x.team === team && !x.watching)) t.append(this.row(f, r, team === myTeam, alive.has(r.slot), r.slot === carrier));
    }
    this.root.append(t);
  }

  private row(f: BombFrame, r: ScoreRow, mate: boolean, up: boolean, carrying: boolean): HTMLElement {
    const tr = el('tr', [r.me ? 'me' : '', up ? '' : 'dead'].filter(Boolean).join(' '));
    const name = el('td', '', r.name);
    if (r.bot) name.append(el('span', 'tag', 'BOT'));
    if (!up) name.append(el('span', 'tag', 'DOWN'));
    if (carrying && mate) name.append(el('span', 'tag', 'CHARGE'));
    if (mate && kitIn(f, r.slot)?.defuser) name.append(el('span', 'tag', 'KIT'));
    const kit = mate ? kitIn(f, r.slot) : null;
    tr.append(name, el('td', 'n', kit ? money(kit.money) : '-'), el('td', 'n', String(r.kills)), el('td', 'n', String(r.deaths)));
    return tr;
  }

  // One square per round in the winner's colour and the reason's letter, a gap at the half, and empty squares for the rounds still to come.
  private strip(f: BombFrame): HTMLElement {
    const box = el('div', 'bz-hist');
    const done = historyOf(f);
    const total = Math.max(HALF_ROUNDS * 2, done.length + (f.ph === PH_OVER ? 0 : 1));
    for (let i = 0; i < total; i++) {
      if (i === HALF_ROUNDS || (i >= HALF_ROUNDS * 2 && (i - HALF_ROUNDS * 2) % OT_HALF === 0)) box.append(el('i', 'gap'));
      const h = done[i];
      const cell = el('i', h ? '' : 'todo', h ? WHY_MARKS[h.why] : '');
      if (h) cell.style.background = TEAM_DEFS[h.team].css;
      box.append(cell);
    }
    return box;
  }
}
