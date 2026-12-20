import { MAP_LABELS } from '../maps.ts';
import type { Ranked } from '../stats.ts';
import { SURVIVAL_MAPS } from '../survival/layout.ts';
import { CREWS, clock, fastest, furthest, type NightRow } from '../survival/nights.ts';

const HEADS: Array<[string, string, (r: Ranked) => string]> = [
  ['Kills', 'Players eliminated', (r) => String(r.kills)],
  ['K/D', 'Player and bot kills for each death', (r) => ((r.kills + r.bots) / Math.max(1, r.deaths)).toFixed(2)],
  ['Wins', 'Matches won', (r) => String(r.wins)],
  ['Streak', 'Most kills in one life', (r) => String(r.streak)],
  ['Longest', 'Farthest kill', (r) => `${r.longest} m`],
  ['Bots', 'Bots eliminated', (r) => String(r.bots)],
];
const SHOWN = 10;
const NIGHTS_SHOWN = 5;

const BOARDS: Array<[string, string]> = [['players', 'Players'], ...SURVIVAL_MAPS.map((id): [string, string] => [String(id), MAP_LABELS[id].replace(/ \(.*/, '')])];

function table(heads: Array<[string, string]>, rows: Array<{ me: boolean; cells: string[] }>, cls = ''): HTMLTableElement {
  const t = document.createElement('table');
  t.className = cls;
  const head = t.createTHead().insertRow();
  for (const [text, hint] of heads) {
    const th = document.createElement('th');
    th.textContent = text;
    th.title = hint;
    head.append(th);
  }
  const body = t.createTBody();
  for (const r of rows) {
    const tr = body.insertRow();
    if (r.me) tr.className = 'me';
    for (const text of r.cells) {
      const cell = tr.insertCell();
      cell.textContent = text;
      cell.title = text;
    }
  }
  return t;
}

// The first rows, and a viewer's own when it is further down.
function top<T extends { me: boolean }>(rows: T[], shown: number): Array<readonly [T, number]> {
  const out = rows.slice(0, shown).map((r, i) => [r, i] as const);
  const mine = rows.findIndex((r) => r.me);
  return mine >= shown ? [...out, [rows[mine], mine] as const] : out;
}

function say(text: string): HTMLParagraphElement {
  const p = document.createElement('p');
  p.className = 'hint';
  p.textContent = text;
  return p;
}

// The lifetime leaderboard and the records of Long Night. Names come from other members, so everything is set as text.
export class Board {
  readonly box = document.createElement('div');
  private rows: Ranked[] = [];
  private nights: NightRow[] = [];
  private tab = 'players';
  private crew = 1;
  private drawn = '';

  constructor() {
    this.box.id = 'board';
    this.box.hidden = true;
  }

  show(rows: Ranked[] | null, nights: NightRow[] = []): void {
    this.box.hidden = rows === null;
    if (rows === null) return;
    const data = JSON.stringify([rows, nights]);
    if (data === this.drawn) return;
    this.drawn = data;
    this.rows = rows;
    this.nights = nights;
    this.draw();
  }

  private pick(list: Array<[string, string]>, now: string, label: string, set: (v: string) => void): HTMLDivElement {
    const row = document.createElement('div');
    row.className = 'picks';
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', label);
    for (const [value, text] of list) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'ui-btn ui-btn--sm';
      b.textContent = text;
      b.setAttribute('aria-pressed', String(value === now));
      b.addEventListener('click', () => {
        set(value);
        this.draw();
        this.focus(label);
      });
      row.append(b);
    }
    return row;
  }

  private focus(label: string | undefined | null): void {
    if (label) this.box.querySelector<HTMLButtonElement>(`.picks[aria-label="${label}"] [aria-pressed="true"]`)?.focus();
  }

  // A redraw keeps the keyboard in the group it was in.
  private draw(): void {
    const held = this.box.contains(document.activeElement) ? document.activeElement?.closest('.picks')?.getAttribute('aria-label') : null;
    const title = document.createElement('h3');
    title.textContent = 'Leaderboard';
    const tabs = this.pick(BOARDS, this.tab, 'Leaderboard', (v) => (this.tab = v));
    this.box.replaceChildren(title, tabs, ...(this.tab === 'players' ? this.players() : this.night(Number(this.tab))));
    this.focus(held);
  }

  private players(): HTMLElement[] {
    if (this.rows.length === 0) return [say('Nobody has finished a fight yet. Your lifetime stats will show here.')];
    return [table([['Player', ''], ...HEADS.map(([h, hint]): [string, string] => [h, hint])], top(this.rows, SHOWN).map(([r, i]) => ({ me: r.me, cells: [`${i + 1}. ${r.name}`, ...HEADS.map(([, , f]) => f(r))] })))];
  }

  private night(map: number): HTMLElement[] {
    const crews = this.pick(CREWS.map((n): [string, string] => [String(n), n === 1 ? 'Solo' : `${n} players`]), String(this.crew), 'Team size', (v) => (this.crew = Number(v)));
    const fast = top(fastest(this.nights, map, this.crew), NIGHTS_SHOWN).map(([e, i]) => ({ me: e.me, cells: [`${i + 1}. ${e.names.join(', ')}`, clock(e.time)] }));
    const far = top(furthest(this.nights, map, this.crew), NIGHTS_SHOWN).map(([e, i]) => ({ me: e.me, cells: [`${i + 1}. ${e.names.join(', ')}`, String(e.wave)] }));
    return [
      crews,
      fast.length ? table([['Fastest escape', 'From the first wave until the way out leaves'], ['Time', '']], fast, 'night') : say('No escapes yet. The clock runs from the first wave until you leave.'),
      ...(far.length ? [table([['Furthest night', 'The last wave reached'], ['Wave', '']], far, 'night')] : []),
    ];
  }
}
