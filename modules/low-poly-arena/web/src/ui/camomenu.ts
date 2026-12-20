import { BOTS_PER_KILL, CAMOS, CAREER_CAMOS, crateComplete, crateOdds, crateReady, msToCrate, owns, unlocked, type CamoDef, type CamoSave } from '../camo.ts';
import { drawGun, gunShape } from './camopreview.ts';

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};

export function countdown(ms: number): string {
  const minutes = Math.max(1, Math.ceil(ms / 60000));
  return minutes >= 60 ? `${Math.floor(minutes / 60)} h ${minutes % 60} min` : `${minutes} min`;
}

// How a camo is got, or that it is yours.
export function howLine(def: CamoDef, points: number, mask: number): string {
  if (unlocked(def.id, points, mask)) return 'Yours';
  return def.track === 'career' ? `${def.need} kills` : 'Daily crate';
}

// What the preview says about the camo on show.
export function statusOf(def: CamoDef | null, ok: boolean, worn: boolean): string {
  if (!def) return 'The gun as it comes.';
  if (ok) return worn ? 'Equipped. Other players see it too.' : 'Yours.';
  return def.track === 'career' ? `Locked. Needs ${def.need} kills.` : 'Locked. Found in the daily crate.';
}

// What the crate section says before anything has been opened.
export function crateWords(loaded: boolean, ready: boolean, msLeft: number): string {
  if (!loaded) return 'Crates need the Space\'s saving, which has not answered yet.';
  if (ready) return 'One free crate a day, with a random camo. Nothing to buy.';
  return `Come back in ${countdown(msLeft)} for the next one.`;
}

export interface MenuState { weapon: number; points: number; save: CamoSave; loaded: boolean; nowMs: number; held: number }
export interface MenuHandlers { pick(id: number): void; open(): void }

// The camo part of the start screen: a preview, every camo, the kills toward the next one, and the daily crate.
export class CamoMenu {
  readonly root = make('details', 'pick camos');
  private readonly summary = make('summary', 'camosum');
  private readonly preview = make('canvas', 'camoview');
  private readonly name = make('b');
  private readonly status = make('span', 'hint');
  private readonly grid = make('div', 'camogrid');
  private readonly progress = make('p', 'hint');
  private readonly crate = make('div', 'camocrate');
  private readonly crateLine = make('p', 'hint');
  private readonly crateBtn = make('button', 'ui-btn ui-btn--primary ui-btn--sm', 'Open today\'s crate');
  private readonly odds = make('div', 'camoodds');
  private shown = 0;
  private key = '';
  private result = '';
  private opening = false;

  constructor(private readonly on: MenuHandlers) {
    this.root.open = true;
    this.preview.width = 360;
    this.preview.height = 120;
    this.preview.setAttribute('role', 'img');
    this.crateBtn.type = 'button';
    this.crateBtn.addEventListener('click', () => this.open());
    const info = make('div', 'camoinfo');
    info.append(this.name, this.status, this.progress);
    const top = make('div', 'camotop');
    top.append(this.preview, info);
    this.crate.append(make('h4', '', 'Daily crate'), this.crateLine, this.crateBtn);
    this.root.open = true;
    this.root.append(this.summary, this.crate, top, this.grid, this.odds);
  }

  private open(): void {
    if (this.opening) return;
    this.opening = true;
    this.on.open();
  }

  // The crate's answer: what was won, or why it was not opened.
  told(text: string, won = 0): void {
    this.opening = false;
    this.result = text;
    if (won > 0) this.shown = won;
    this.key = '';
  }

  update(s: MenuState): void {
    const odds = crateOdds(s.save.own);
    const key = JSON.stringify([s.weapon, s.points, s.save, s.loaded, Math.floor(s.nowMs / 60000), s.held, this.shown, this.result, this.opening, odds.length]);
    if (key === this.key) return;
    this.key = key;
    this.buildGrid(s);
    this.describe(s);
    this.buildCrate(s);
  }

  private buildGrid(s: MenuState): void {
    this.grid.textContent = '';
    for (const def of [{ id: 0, name: 'None' } as CamoDef, ...CAMOS]) {
      const ok = unlocked(def.id, s.points, s.save.own);
      const b = make('button', `ui-choice camocard${s.held === def.id ? ' on' : ''}${ok ? '' : ' locked'}`);
      b.type = 'button';
      b.setAttribute('aria-pressed', String(s.held === def.id));
      b.setAttribute('aria-label', `${def.name}. ${def.id === 0 ? 'No camo' : howLine(def, s.points, s.save.own)}`);
      const c = make('canvas');
      c.width = 120;
      c.height = 40;
      const ctx = c.getContext('2d');
      if (ctx) drawGun(ctx, gunShape(s.weapon, def.id), c.width, c.height);
      b.append(c, make('b', '', def.name), make('small', '', def.id === 0 ? 'Plain' : howLine(def, s.points, s.save.own)));
      b.addEventListener('click', () => {
        this.shown = def.id;
        this.result = '';
        if (ok) this.on.pick(def.id);
        this.key = '';
      });
      this.grid.append(b);
    }
  }

  private describe(s: MenuState): void {
    const id = this.shown;
    const def = CAMOS.find((c) => c.id === id) ?? null;
    const ctx = this.preview.getContext('2d');
    if (ctx) drawGun(ctx, gunShape(s.weapon, id), this.preview.width, this.preview.height);
    const ok = unlocked(id, s.points, s.save.own);
    this.name.textContent = def?.name ?? 'None';
    this.summary.textContent = `Weapon camo: ${CAMOS.find((c) => c.id === s.held)?.name ?? 'None'}`;
    this.preview.setAttribute('aria-label', `Preview of ${def?.name ?? 'no camo'}`);
    this.status.textContent = statusOf(def, ok, s.held === id);
    const next = CAREER_CAMOS.find((c) => c.need > s.points);
    const bots = `${BOTS_PER_KILL} bot kills count as one.`;
    this.progress.textContent = next ? `${s.points} kills so far, ${next.need - s.points} to ${next.name}. ${bots}` : `${s.points} kills. Every kill camo is yours. ${bots}`;
  }

  private buildCrate(s: MenuState): void {
    const ready = s.loaded && crateReady(s.save, s.nowMs);
    this.crateBtn.disabled = !ready || this.opening;
    this.crateLine.textContent = this.result || crateWords(s.loaded, ready, msToCrate(s.nowMs));
    this.odds.textContent = '';
    const done = crateComplete(s.save.own);
    const percent = new Map(crateOdds(s.save.own).map((o) => [o.id, o.percent]));
    this.odds.append(make('p', 'hint', done ? 'Set complete. A crate can now repeat one, with these odds.' : 'Odds for the next crate. Camos you own cannot come again until the set is complete.'));
    const list = make('ul');
    for (const def of CAMOS.filter((c) => c.track === 'crate')) {
      const have = owns(s.save.own, def.id);
      const text = have && !done ? 'owned' : `${(percent.get(def.id) ?? 0).toFixed(1)}%`;
      list.append(make('li', have ? 'have' : '', `${def.name}, ${def.tier}: ${text}`));
    }
    this.odds.append(list);
  }
}
