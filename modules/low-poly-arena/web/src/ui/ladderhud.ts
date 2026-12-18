import { WEAPONS } from '../combat.ts';
import type { ScoreRow } from '../session.ts';

const CSS = `
#ladderhud{position:absolute;left:16px;top:16px;width:236px;padding:9px 12px 10px;font-size:12px;line-height:1.35}
#ladderhud .top{display:flex;justify-content:space-between;align-items:baseline;gap:8px}
#ladderhud .top b{font:700 16px var(--mono);letter-spacing:.04em}
#ladderhud .top span{font-weight:600;color:var(--accent)}
#ladderhud .gun{display:flex;justify-content:space-between;gap:8px;margin-top:5px}
#ladderhud .gun em{font-style:normal;color:var(--muted)}
#ladderhud .gun strong{font-weight:600;color:var(--text);text-align:right}
#ladderhud .lead{margin-top:5px;color:var(--muted)}
#ladderhud .lead b{color:var(--warm);font-weight:600}
#ladderhud .strip{display:flex;gap:2px;margin-top:8px}
#ladderhud .strip i{flex:1;height:26px;border-radius:3px;background:rgba(255,255,255,.1);position:relative;display:flex;flex-direction:column-reverse;align-items:center;justify-content:flex-start;gap:1px;padding-bottom:2px;overflow:hidden}
#ladderhud .strip i.last{background:rgba(255,176,46,.22)}
#ladderhud .strip i.mine{box-shadow:inset 0 0 0 1px var(--accent)}
#ladderhud .strip u{display:block;width:6px;height:6px;border-radius:50%;background:#9aa4b5;text-decoration:none}
#ladderhud .strip u.me{background:var(--accent);box-shadow:0 0 0 1px #000}
#ladderhud .strip u.lead{background:var(--warm)}
`;

export interface Standing { level: number; total: number; place: number; players: number; leader: ScoreRow | null; leading: boolean; tied: boolean }

// The names of the weapons on the ladder, by level.
export const ladderWeaponName = (ladder: readonly number[], level: number): string => (level >= 0 && level < ladder.length ? WEAPONS[ladder[level]].name : '');

const playing = (rows: ScoreRow[]): ScoreRow[] => rows.filter((r) => !r.watching && !r.queued && r.level >= 0);

// Where you stand, from the scoreboard rows alone. Rows come sorted by level, then kills.
export function standings(rows: ScoreRow[], total: number): Standing | null {
  const live = playing(rows);
  const me = live.find((r) => r.me);
  if (!me) return null;
  const leader = live[0] ?? null;
  const place = 1 + live.filter((r) => r.level > me.level).length;
  const top = Math.max(...live.map((r) => r.level));
  const atTop = live.filter((r) => r.level === top);
  return { level: me.level, total, place, players: live.length, leader, leading: me.level === top && (atTop.length === 1 || leader?.me === true), tied: me.level === top && atTop.length > 1 };
}

export const ordinal = (n: number): string => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;

// Whoever is alone on the highest level; a tie has nobody.
function soleLeader(live: ScoreRow[]): ScoreRow | null {
  const top = Math.max(...live.map((r) => r.level));
  const at = live.filter((r) => r.level === top);
  return at.length === 1 ? at[0] : null;
}

// Watches the rows between frames and says when somebody reaches the last weapon or takes the lead.
export class LadderWatch {
  private last = new Map<number, number>();
  private leader = -1;
  private primed = false;

  notices(rows: ScoreRow[], total: number): string[] {
    const live = playing(rows);
    const out: string[] = [];
    if (this.primed) {
      for (const r of live) {
        const was = this.last.get(r.slot) ?? 0;
        if (r.level === total - 1 && was < total - 1) out.push(r.me ? 'You are on the blade' : `${r.name} is on the blade`);
      }
      const sole = soleLeader(live);
      if (sole && this.leader >= 0 && sole.slot !== this.leader) out.push(sole.me ? 'You take the lead' : `${sole.name} takes the lead`);
    }
    if (live.every((r) => r.level === 0)) this.leader = -1;
    this.last = new Map(live.map((r) => [r.slot, r.level]));
    const holder = soleLeader(live);
    if (holder && holder.level > 0) this.leader = holder.slot;
    this.primed = live.length > 0;
    return out;
  }

  reset(): void {
    this.last.clear();
    this.leader = -1;
    this.primed = false;
  }
}

function node<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

// An always-on panel for a ladder mode: your level, your weapon and the next, the leader, your place, and a strip of everybody.
export class LadderHud {
  private readonly box = node('div', 'panel hidden');
  private readonly count = node('b');
  private readonly place = node('span');
  private readonly now = node('strong');
  private readonly next = node('strong');
  private readonly lead = node('div', 'lead');
  private readonly strip = node('div', 'strip');
  private readonly shown = new Map<HTMLElement, string>();

  constructor(parent: HTMLElement) {
    this.box.id = 'ladderhud';
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);
    const top = node('div', 'top');
    top.append(this.count, this.place);
    const now = node('div', 'gun');
    now.append(node('em', '', 'Now'), this.now);
    const next = node('div', 'gun');
    next.append(node('em', '', 'Next'), this.next);
    this.box.append(top, now, next, this.lead, this.strip);
    parent.appendChild(this.box);
  }

  private set(e: HTMLElement, text: string): void {
    if (this.shown.get(e) === text) return;
    this.shown.set(e, text);
    e.textContent = text;
  }

  hide(): void {
    this.box.classList.add('hidden');
  }

  update(rows: ScoreRow[], ladder: readonly number[]): void {
    const s = standings(rows, ladder.length);
    this.box.classList.toggle('hidden', !s);
    if (!s) return;
    const lastLevel = ladder.length - 1;
    this.set(this.count, `${Math.min(s.level + 1, ladder.length)} / ${ladder.length}`);
    this.set(this.place, s.players > 1 ? `${ordinal(s.place)} of ${s.players}` : '');
    this.set(this.now, ladderWeaponName(ladder, s.level));
    this.set(this.next, s.level >= lastLevel ? 'a kill wins' : ladderWeaponName(ladder, s.level + 1));
    const lead = s.leader;
    this.lead.textContent = '';
    if (lead && s.players > 1) {
      if (s.leading && !s.tied) this.lead.append('You lead');
      else if (s.tied) this.lead.append(lead.me ? 'Tied for the lead' : 'Tied for the lead with ', ...(lead.me ? [] : [Object.assign(node('b'), { textContent: lead.name })]));
      else this.lead.append('Leader ', Object.assign(node('b'), { textContent: lead.name }), ` ${lead.level + 1} / ${ladder.length}`);
    }
    this.drawStrip(rows, ladder.length, s.level, lead?.slot ?? -1);
  }

  private drawStrip(rows: ScoreRow[], total: number, mine: number, leader: number): void {
    while (this.strip.children.length < total) this.strip.append(node('i'));
    for (let i = 0; i < this.strip.children.length; i++) {
      const cell = this.strip.children[i] as HTMLElement;
      cell.className = `${i === total - 1 ? 'last ' : ''}${i === mine ? 'mine' : ''}`;
      cell.title = `Level ${i + 1}`;
      const here = playing(rows).filter((r) => Math.min(r.level, total - 1) === i).sort((a, b) => Number(b.me) - Number(a.me)).slice(0, 4);
      const key = here.map((r) => `${r.slot}${r.me ? 'm' : r.slot === leader ? 'l' : ''}`).join(',');
      if (this.shown.get(cell) === key) continue;
      this.shown.set(cell, key);
      cell.textContent = '';
      for (const r of here) cell.append(node('u', r.me ? 'me' : r.slot === leader ? 'lead' : ''));
    }
  }
}
