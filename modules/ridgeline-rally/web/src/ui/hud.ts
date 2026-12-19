import { COLORS } from '../consts.ts';
import { DRIFT_T1, DRIFT_T2, DRIFT_T3 } from '../kart.ts';
import { fmtTime, ordinal } from '../util.ts';
import type { Standing } from '../session.ts';
import type { Track } from '../track.ts';
import type { Threat } from '../items.ts';
import { ITEM_NAMES } from '../wire.ts';
import { el, hex, icon, setText } from './dom.ts';
import { Minimap, type Dot } from './minimap.ts';

export interface HudData {
  speed: number;
  speedFrac: number;
  mph: boolean;
  lap: number;
  laps: number;
  place: number;
  total: number;
  lapMs: number;
  bestMs: number;
  raceMs: number;
  item: number;
  driftLevel: number;
  driftFrac: number;
  wrong: boolean;
  toast: string;
  standings: Standing[];
  dots: Dot[];
  spectating: string | null;
  needFocus: boolean;
  padHint: boolean;
  touchHint: boolean;
  alert: Threat | null;
  endText: string;
  endUrgent: boolean;
}

// Matches the sparks: white while charging, blue at the first tick, orange at the second.
const DRIFT_COLORS = ['#ffffff', '#ffffff', '#58b8ff', '#ffa030'];
const ITEM_ICONS = ['', 'boost', 'shield', 'slick', 'flare', 'seeker', 'mine', 'quake', 'comet'];
const ITEM_TINT = ['', '#ffd24a', '#59d8ff', '#c78bff', '#ff8a1f', '#e86aa8', '#ffb02e', '#c9a46a', '#9fd8ff'];

export class Hud {
  readonly root: HTMLElement;
  private readonly lap: HTMLElement;
  private readonly time: HTMLElement;
  private readonly best: HTMLElement;
  private readonly pos: HTMLElement;
  private readonly suffix: HTMLElement;
  private readonly posOf: HTMLElement;
  private readonly speed: HTMLElement;
  private readonly unit: HTMLElement;
  private readonly bar: HTMLElement;
  private readonly itembox: HTMLElement;
  private readonly itemName: HTMLElement;
  private itemIcon: SVGElement | null = null;
  private itemShown = -1;
  private readonly drift: HTMLElement;
  private readonly driftFill: HTMLElement;
  private readonly big: HTMLElement;
  private readonly pop: HTMLElement;
  private readonly toast: HTMLElement;
  private readonly wrong: HTMLElement;
  private readonly alert: HTMLElement;
  private readonly endclock: HTMLElement;
  private readonly board: HTMLElement;
  private readonly watch: HTMLElement;
  private readonly focus: HTMLElement;
  private readonly fin: HTMLElement;
  private readonly finB: HTMLElement;
  private readonly finS: HTMLElement;
  private readonly hint: HTMLElement;
  readonly tags: HTMLElement;
  private readonly mini: Minimap;
  private boardKey = '';
  private toastText = '';
  private hintKind = '';

  constructor(parent: HTMLElement, onItem: () => void = () => undefined, onWatch: () => void = () => undefined) {
    this.root = el('div', '', '', parent);
    this.root.id = 'hud';
    this.tags = el('div', 'tags', '', this.root);
    const tl = el('div', 'hud-tl', '', this.root);
    const lap = el('div', 'stat lap', '', tl);
    el('span', '', 'Lap', lap);
    this.lap = el('b', '', '1/3', lap);
    const t = el('div', 'stat', '', tl);
    el('span', '', 'Time', t);
    this.time = el('b', '', '0:00.000', t);
    const b = el('div', 'stat', '', tl);
    el('span', '', 'Best', b);
    this.best = el('b', '', '--:--.---', b);
    const pos = el('div', 'pos title', '', this.root);
    const num = el('b', '', '', pos);
    this.pos = el('span', '', '1', num);
    this.suffix = el('small', '', 'st', num);
    this.posOf = el('em', '', 'of 8', pos);
    const mini = el('div', 'mini panel', '', this.root);
    const canvas = el('canvas', '', '', mini);
    this.mini = new Minimap(canvas);
    this.board = el('div', 'board panel', '', this.root);
    const sp = el('div', 'speed', '', this.root);
    this.speed = el('b', '', '0', sp);
    this.unit = el('small', '', 'km/h', sp);
    const bar = el('div', 'bar', '', sp);
    this.bar = el('i', '', '', bar);
    this.itembox = el('div', 'itembox panel', '', this.root);
    this.itembox.addEventListener('pointerdown', () => onItem());
    this.itemName = el('small', '', 'Item', this.itembox);
    this.drift = el('div', 'drift', '', this.root);
    this.driftFill = el('i', '', '', this.drift);
    for (const t of [DRIFT_T1, DRIFT_T2]) el('b', '', '', this.drift).style.left = `${(t / DRIFT_T3) * 100}%`;
    this.big = el('div', 'big title', '', this.root);
    this.pop = el('div', 'boostpop', '', this.root);
    this.toast = el('div', 'toast', '', this.root);
    this.wrong = el('div', 'wrong', 'Wrong way', this.root);
    this.endclock = el('div', 'endclock', '', this.root);
    this.alert = el('div', 'alert', '', this.root);
    this.alert.setAttribute('role', 'alert');
    this.watch = el('div', 'watch panel', '', this.root);
    this.watch.addEventListener('pointerdown', () => onWatch());
    this.focus = el('div', 'focus panel', 'Click the game, then use the keyboard', this.root);
    this.fin = el('div', 'fin', '', this.root);
    this.finB = el('b', 'title', '', this.fin);
    this.finS = el('span', '', '', this.fin);
    this.hint = el('div', 'hud-hint', '', this.root);
  }

  setTrack(track: Track): void {
    this.mini.setTrack(track);
  }

  show(on: boolean): void {
    if (on && !this.root.classList.contains('show')) {
      this.hint.classList.remove('fade');
      void this.hint.offsetWidth;
      this.hint.classList.add('fade');
    }
    this.root.classList.toggle('show', on);
  }

  flash(text: string, color: string): void {
    this.big.textContent = text;
    this.big.style.color = color;
    this.big.classList.remove('show');
    void this.big.offsetWidth;
    this.big.classList.add('show');
  }

  finished(place: number, ms: number): void {
    this.finB.textContent = place === 1 ? 'WINNER' : ordinal(place);
    this.finB.style.color = place === 1 ? '#58b4d8' : '#ffffff';
    this.finS.textContent = `FINISHED  ${fmtTime(ms)}`;
    this.fin.classList.remove('on');
    void this.fin.offsetWidth;
    this.fin.classList.add('on');
  }

  // A small word over the kart when a drift pays out: blue for the first tick, orange for the second.
  boostPop(level: number): void {
    this.pop.textContent = level >= 2 ? 'Super boost' : 'Mini boost';
    this.pop.style.color = DRIFT_COLORS[level >= 2 ? 3 : 2];
    this.pop.classList.remove('show');
    void this.pop.offsetWidth;
    this.pop.classList.add('show');
  }

  hideFinish(): void {
    this.fin.classList.remove('on');
  }

  itemGot(): void {
    this.itembox.classList.remove('pop');
    void this.itembox.offsetWidth;
    this.itembox.classList.add('pop');
  }

  update(d: HudData): void {
    setText(this.lap, `${Math.min(d.laps, Math.max(1, d.lap + 1))}/${d.laps}`);
    setText(this.time, fmtTime(d.raceMs));
    setText(this.best, fmtTime(d.bestMs));
    setText(this.pos, String(d.place));
    setText(this.suffix, ordinal(d.place).replace(/^\d+/, ''));
    setText(this.posOf, d.spectating ? `of ${d.total} - ${d.spectating.replace(' (bot)', '')}` : `of ${d.total}`);
    setText(this.speed, String(Math.round(d.speed * (d.mph ? 2.237 : 3.6) * 1.15)));
    setText(this.unit, d.mph ? 'mph' : 'km/h');
    this.bar.style.width = `${Math.min(100, d.speedFrac * 100)}%`;
    this.setItem(d.item);
    this.drift.classList.toggle('on', d.driftLevel > 0);
    this.driftFill.style.width = `${Math.min(100, d.driftFrac * 100)}%`;
    this.driftFill.style.background = DRIFT_COLORS[Math.min(3, d.driftLevel)];
    this.wrong.classList.toggle('on', d.wrong);
    this.endclock.classList.toggle('on', d.endText !== '');
    this.endclock.classList.toggle('urgent', d.endUrgent);
    if (d.endText) setText(this.endclock, d.endText);
    this.showAlert(d.alert);
    if (d.toast !== this.toastText) {
      this.toastText = d.toast;
      if (d.toast) this.toast.textContent = d.toast;
      this.toast.classList.toggle('on', !!d.toast);
    }
    this.renderBoard(d.standings);
    const away = new Set(d.standings.filter((r) => !r.present).map((r) => r.slot));
    this.mini.render(d.dots, away);
    this.root.classList.toggle('spec', d.spectating !== null);
    this.watch.classList.toggle('on', d.spectating !== null);
    if (d.spectating !== null) this.watch.textContent = `Watching ${d.spectating.replace(' (bot)', '')}.  Tap here or press left and right to switch driver.  You join the next race.`;
    this.focus.classList.toggle('on', d.needFocus);
    const kind = d.touchHint ? 'touch' : d.padHint ? 'pad' : 'keys';
    if (this.hintKind !== kind) {
      this.hintKind = kind;
      this.hint.textContent = '';
      if (kind === 'touch') this.hint.append('Slide your thumb on the wheel to steer');
      const parts = kind === 'pad' ? [['RT', 'go'], ['LT', 'brake'], ['A', 'drift'], ['X', 'item'], ['Y', 'reset']] : kind === 'keys' ? [['W A S D', 'drive'], ['Space', 'drift'], ['E', 'item'], ['R', 'reset'], ['Tab', 'standings']] : [];
      for (const [k, t] of parts) {
        el('kbd', 'k', k, this.hint);
        this.hint.append(` ${t}   `);
      }
    }
  }

  private showAlert(a: Threat | null): void {
    this.alert.classList.toggle('on', a !== null);
    if (!a) return;
    setText(this.alert, a.text);
    this.alert.style.setProperty('--pulse', `${(0.9 - 0.65 * a.level).toFixed(2)}s`);
  }

  private setItem(item: number): void {
    if (item === this.itemShown) return;
    this.itemShown = item;
    this.itemIcon?.remove();
    this.itemIcon = null;
    this.itembox.classList.toggle('has', item > 0);
    if (item > 0) {
      this.itemIcon = icon(ITEM_ICONS[item], 46);
      this.itemIcon.style.color = ITEM_TINT[item];
      this.itembox.insertBefore(this.itemIcon, this.itemName);
      this.itemGot();
    }
    this.itemName.textContent = item > 0 ? ITEM_NAMES[item] : 'Item';
  }

  private renderBoard(rows: Standing[]): void {
    const key = rows.map((r) => `${r.slot}${r.me ? '*' : ''}${r.present ? '' : 'x'}`).join(',');
    if (key === this.boardKey) return;
    this.boardKey = key;
    this.board.textContent = '';
    for (const r of rows.slice(0, 8)) {
      const row = el('div', `${r.me ? 'me' : ''}${r.present ? '' : ' away'}`.trim(), '', this.board);
      el('i', '', String(r.place), row);
      const chip = el('span', 'chip', '', row);
      chip.style.cssText = `background:${hex(COLORS[r.color % COLORS.length])};flex:none;width:12px;height:12px;border-radius:4px`;
      el('span', '', r.name.replace(' (bot)', ''), row);
      if (!r.present) el('small', '', 'away', row);
    }
  }
}
