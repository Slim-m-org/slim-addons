import { TEAM_DEFS } from '../teamdefs.ts';
import { teamMark } from '../ui/teamhud.ts';
import type { BombLayout } from './layout.ts';
import { PH_BUY, PH_OVER, PH_PLANTED, type BombFrame } from './pack.ts';
import { endLines, money, phaseLine, SIDE_NAMES, sideIn } from './view.ts';
import type { Kit5 } from './shop.ts';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};

const setText = (e: HTMLElement, t: string): void => {
  if (e.textContent !== t) e.textContent = t;
};

export interface HudState {
  // The scoreboard is up, and covers the middle of the screen.
  boardUp: boolean;
  frame: BombFrame;
  myTeam: number;
  clockMs: number;
  // Living players of each team, and how many each has.
  alive: [number, number];
  size: [number, number];
  kit: Kit5 | null;
  carrying: boolean;
  // Seconds left to buy here, 0 when shut, and whether the menu is open.
  buyLeft: number;
  menuOpen: boolean;
  action: 'plant' | 'defuse' | null;
  // This player's or a teammate's work on the charge; the other team's is never shown.
  work: { label: string; pct: number; who: 'mine' | 'team' } | null;
  placed: boolean;
  layout: BombLayout;
}

export interface Mark { x: number; y: number; kind: 'site' | 'charge'; label: string; color: string; note: string }

// The parts of the 5v5 screen that are not the buy menu or the board: the score line, money, prompts and world marks.
export class BombHud {
  readonly root = el('div', 'bz');
  readonly top = el('div', 'bz-top');
  readonly money = el('div', 'bz-money');
  private readonly teams: Array<{ box: HTMLElement; score: HTMLElement; side: HTMLElement; pips: HTMLElement }> = [];
  private readonly clock = el('b');
  private readonly line = el('small');
  private readonly cash = el('b');
  private readonly gear = el('small');
  private readonly carry = el('small', 'carry', 'You carry the charge');
  private readonly work = el('div', 'bz-work');
  private readonly workText = el('span');
  private readonly workBar = el('i');
  private readonly prompt = el('div', 'bz-prompt');
  readonly buyBtn = el('button', 'bz-buybtn');
  private readonly buyKey = el('small');
  private readonly end = el('div', 'bz-end');
  private readonly marks = el('div', 'bz-marks');
  private readonly markEls: HTMLElement[] = [];

  constructor(top: HTMLElement, corner: HTMLElement) {
    const clock = el('div', 'bz-clock');
    clock.append(this.clock, this.line);
    for (const t of [0, 1]) {
      const box = el('div', 'bz-team');
      const row = el('div', 'row');
      const score = el('b', '', '0');
      row.append(...(t === 0 ? [teamMark(0), score] : [score, teamMark(1)]));
      const side = el('span');
      const pips = el('div', 'bz-pips');
      pips.style.color = TEAM_DEFS[t].css;
      box.append(row, side, pips);
      this.teams.push({ box, score, side, pips });
    }
    this.top.append(this.teams[0].box, clock, this.teams[1].box);
    this.top.dataset.slot = 'rounds';
    top.prepend(this.top);
    this.money.append(this.cash, this.gear, this.carry);
    this.money.dataset.slot = 'money';
    corner.prepend(this.money);
    const bar = el('div');
    bar.append(this.workBar);
    this.work.append(this.workText, bar);
    this.prompt.dataset.btn = 'use';
    this.buyBtn.type = 'button';
    this.buyBtn.append(el('kbd', '', 'B'), 'Buy', this.buyKey);
    this.root.append(this.marks, this.work, this.prompt, this.buyBtn, this.end);
    this.show(false);
  }

  show(on: boolean): void {
    this.root.hidden = !on;
    this.top.hidden = !on;
    this.money.hidden = !on;
  }

  update(s: HudState): void {
    const f = s.frame;
    this.teams.forEach((t, i) => {
      setText(t.score, String(f.sc[i]));
      setText(t.side, SIDE_NAMES[sideIn(f, i)] ?? '');
      t.box.classList.toggle('mine', s.myTeam === i);
      const want = Math.max(s.size[i], 1);
      while (t.pips.children.length < want) t.pips.append(el('i'));
      while (t.pips.children.length > want) t.pips.lastChild?.remove();
      [...t.pips.children].forEach((p, k) => p.classList.toggle('out', k >= s.alive[i]));
    });
    const secs = Math.ceil(s.clockMs / 1000);
    setText(this.clock, `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`);
    this.clock.classList.toggle('hot', f.ph === PH_PLANTED || (f.ph !== PH_BUY && f.ph !== PH_OVER && secs <= 10));
    setText(this.line, phaseLine(f, s.layout));
    this.line.classList.toggle('planted', f.ph === PH_PLANTED);
    this.money.hidden = !s.kit;
    if (s.kit) {
      setText(this.cash, money(s.kit.money));
      const bits = [s.kit.armor > 0 ? `Armour ${Math.round(s.kit.armor)}${s.kit.helmet ? ' + helmet' : ''}` : 'No armour', ...(s.kit.defuser ? ['Defuse kit'] : [])];
      setText(this.gear, bits.join('  -  '));
    }
    this.carry.hidden = !s.carrying;
    this.work.hidden = !s.work;
    if (s.work) {
      setText(this.workText, s.work.label);
      this.workBar.style.width = `${s.work.pct}%`;
    }
    const verb = s.action === 'plant' ? 'Hold to plant the charge' : s.action === 'defuse' ? 'Hold to defuse' : '';
    this.prompt.hidden = !s.action || (s.work?.who === 'mine');
    if (s.action) {
      this.prompt.textContent = '';
      this.prompt.append(el('kbd', '', 'V'), verb);
    }
    this.buyBtn.hidden = s.buyLeft <= 0 || s.menuOpen || !s.placed || s.boardUp;
    setText(this.buyKey, `${s.buyLeft}s`);
    const end = f.ph === PH_OVER ? endLines(f) : null;
    this.end.hidden = !end;
    if (end) {
      this.end.textContent = '';
      const b = el('b', '', end.title);
      b.style.color = TEAM_DEFS[end.team].css;
      this.end.append(b, el('span', '', end.why));
    }
  }

  // Labels drawn over the world, already projected to the screen.
  drawMarks(list: Mark[]): void {
    while (this.markEls.length < list.length) {
      const m = el('div', 'bz-mark');
      this.marks.append(m);
      this.markEls.push(m);
    }
    this.markEls.forEach((m, i) => {
      const k = list[i];
      m.hidden = !k;
      if (!k) return;
      m.className = `bz-mark ${k.kind}`;
      m.style.left = `${k.x}px`;
      m.style.top = `${k.y}px`;
      m.style.color = k.color;
      const key = `${k.kind}|${k.label}|${k.note}`;
      if (m.dataset.key === key) return;
      m.dataset.key = key;
      m.textContent = '';
      if (k.kind === 'charge') m.append(el('i'));
      else m.append(el('span', 'ring', k.label));
      if (k.note) m.append(el('small', '', k.note));
    });
  }
}

export const siteColor = (layout: BombLayout, i: number): string => `#${layout.sites[i].color.toString(16).padStart(6, '0')}`;
