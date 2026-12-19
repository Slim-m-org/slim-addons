import { LEVEL_LABELS } from '../botlevel.ts';
import { WEAPONS } from '../combat.ts';
import { DEFAULT_KIT, PRIMARIES, SECONDARIES, type Kit } from '../loadout.ts';
import { MODES, acceptsMap, mapOwner } from '../modes.ts';
import { RETRY_MS, samePlan, type Plan } from '../ballot.ts';
import { Choice, type ChoiceItem } from './choice.ts';

export interface ModeInfo { id: number; title: string; line: string }
export interface MapInfo { id: number; title: string; line: string }

// Shown in this order. The ids are the wire ids of MODES.
export const MODE_INFO: ModeInfo[] = [
  { id: 0, title: 'Free for all', line: 'Everyone for themselves. Most kills wins.' },
  { id: 3, title: 'Team deathmatch', line: 'Two teams, no friendly fire. First to 40.' },
  { id: 1, title: 'Arms race', line: 'One kill a weapon. Finish with the blade.' },
  { id: 2, title: 'Long Night', line: 'Co-op. Last ten waves, then reach the sled.' },
];

export const MAP_INFO: MapInfo[] = [
  { id: 0, title: 'Arena', line: 'Corner towers above, crawl tunnels below.' },
  { id: 1, title: 'Pine Ridge', line: '1v1 sniper duels. Logs, trenches, lookouts.' },
  { id: 2, title: 'Brine Works', line: 'Three levels, ziplines and a crawl pipe.' },
  { id: 4, title: 'Tramway Square', line: 'A hillside market under open sky, co-op only.' },
  { id: 3, title: 'Frostline Station', line: 'A frozen harbour town, co-op only.' },
];

// Maps that seat two at a time; a test checks this against the maps themselves.
export const DUEL_MAPS: readonly number[] = [1];

export const BOT_INFO: ChoiceItem[] = [
  { value: 0, title: 'Off' },
  { value: 1, title: 'When alone' },
  { value: 2, title: 'Fill empty spots' },
];

export const WEAPON_LINES: Record<number, string> = {
  0: 'Accurate at every range. Nothing to learn.',
  1: 'Devastating up close.',
  2: 'Hold the aim a moment to steady the scope.',
  3: 'Quickest draw.',
  4: 'Fastest on foot, quick to aim and reload. Best up close.',
  5: 'Rewards a measured pace: wait, then fire.',
  6: 'Steadies the longer you hold the trigger. Slow to draw.',
  7: 'Two hits, but only at arm reach.',
  11: 'Three round bursts, precise at range.',
  12: 'Two hits kill. Heavy kick, six rounds.',
  13: 'Silent. A head shot kills.',
  14: 'Spins up. Slow to start, hard to stop.',
};

// What the game accepts: a mode with its own map needs that map, and a map that belongs to a mode only hosts it.
export function works(mode: number, map: number): boolean {
  const rules = MODES[mode];
  if (!rules) return false;
  if (DUEL_MAPS.includes(map) && rules.noDuel) return false;
  return rules.map !== undefined ? acceptsMap(rules, map) : mapOwner(map) < 0;
}

export function mapsFor(mode: number): MapInfo[] {
  return MAP_INFO.filter((m) => works(mode, m.id));
}

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};

export interface StartHandlers {
  suggest(plan: Plan): void;
  option(c: 'map' | 'bots' | 'mode' | 'level', v: number): void;
  kit(kit: Kit): void;
}

// The match choices on the start and pause screen: what to play, where, and with which weapons.
export class StartScreen {
  readonly root = make('div', 'startpick');
  private readonly modes: Choice;
  private readonly maps: Choice;
  private readonly bots: Choice;
  private readonly skill: Choice;
  private readonly primary: Choice;
  private readonly secondary: Choice;
  private readonly kitBox = make('section', 'pick');
  private readonly kitLine = make('p', 'hint');
  private readonly mapTitle = make('h3', '', 'Map');
  private kit: Kit = [...DEFAULT_KIT];
  private readonly shared = make('p', 'hint');
  private readonly askRow = make('div', 'askrow');
  private readonly ask = make('button', 'ui-btn ui-btn--primary ui-btn--sm', 'Suggest to everyone');
  private readonly undo = make('button', 'ui-btn ui-btn--sm', 'Undo');
  // With company the choices are this player's own draft until they suggest it.
  private draft: Plan | null = null;
  private live: Plan = { mode: 0, map: 0, bots: 1, level: 1 };
  private people = 1;
  private enabled = false;
  private voting = false;
  private askedAt = -1e9;
  private asking = false;

  constructor(private readonly on: StartHandlers) {
    this.modes = new Choice('Mode', (v) => this.choose('mode', v), 'cards');
    this.maps = new Choice('Map', (v) => this.choose('map', v), 'cards3');
    this.bots = new Choice('Bots', (v) => this.choose('bots', v), 'seg');
    this.skill = new Choice('Bot skill', (v) => this.choose('level', v), 'seg');
    this.primary = new Choice('Primary weapon', (v) => this.pickKit(v, this.kit[1]), 'seg');
    this.secondary = new Choice('Secondary weapon', (v) => this.pickKit(this.kit[0], v), 'seg');
    this.modes.setItems(MODE_INFO.map((m) => ({ value: m.id, title: m.title, line: m.line })));
    this.bots.setItems(BOT_INFO);
    this.skill.setItems(LEVEL_LABELS.map((title, value) => ({ value, title })));
    const weapons = (ids: readonly number[]): ChoiceItem[] => ids.map((w) => ({ value: w, title: WEAPONS[w].name }));
    this.primary.setItems(weapons(PRIMARIES));
    this.secondary.setItems(weapons(SECONDARIES));
    const section = (title: HTMLElement, ...body: HTMLElement[]): HTMLElement => {
      const s = make('section', 'pick');
      s.append(title, ...body);
      return s;
    };
    const kitRows = make('div', 'kitrows');
    kitRows.append(make('span', '', 'Primary'), this.primary.root, make('span', '', 'Secondary'), this.secondary.root);
    this.kitBox.append(make('h3', '', 'Your weapons'), kitRows, this.kitLine);
    const botRows = make('div', 'kitrows');
    botRows.append(make('span', '', 'Play'), this.bots.root, make('span', '', 'Skill'), this.skill.root);
    this.ask.type = this.undo.type = 'button';
    this.ask.addEventListener('click', () => this.suggest());
    this.undo.addEventListener('click', () => {
      this.draft = null;
      this.render();
    });
    this.askRow.append(this.shared, this.undo, this.ask);
    this.root.append(
      this.askRow,
      section(make('h3', '', 'Mode'), this.modes.root),
      section(this.mapTitle, this.maps.root),
      section(make('h3', '', 'Bots'), botRows),
      this.kitBox,
    );
  }

  private pickKit(primary: number, secondary: number): void {
    this.kit = [primary, secondary];
    this.on.kit(this.kit);
    this.describe();
  }

  private describe(): void {
    this.kitLine.textContent = `${WEAPONS[this.kit[0]].name}: ${WEAPON_LINES[this.kit[0]]}  ${WEAPONS[this.kit[1]].name}: ${WEAPON_LINES[this.kit[1]]}  Held from your next spawn.`;
  }

  private choose(c: 'map' | 'bots' | 'mode' | 'level', v: number): void {
    if (this.people < 2) {
      this.on.option(c, v);
      return;
    }
    const next = { ...(this.draft ?? this.live), [c]: v };
    const maps = mapsFor(next.mode);
    if (!maps.some((m) => m.id === next.map)) next.map = maps[0].id;
    this.draft = samePlan(next, this.live) ? null : next;
    this.render();
  }

  private suggest(): void {
    if (!this.draft) return;
    this.askedAt = performance.now();
    this.asking = true;
    this.on.suggest(this.draft);
    this.draft = null;
    this.render();
  }

  // Follows what the host says is in play; a game that cannot be changed from here leaves every choice disabled.
  sync(map: number, mode: number, bots: number, enabled: boolean, level = 1, people = 1, voting = false): void {
    const live = { mode, map, bots, level };
    // The host counts the wait from the end of a vote that did not pass, so this does too.
    if (this.voting && !voting && this.asking) {
      this.asking = false;
      if (samePlan(live, this.live)) this.askedAt = performance.now();
    }
    // Somebody else's change wins over a draft made for the match before it.
    if (!samePlan(live, this.live) || people < 2) this.draft = null;
    this.live = live;
    this.people = people;
    this.enabled = enabled;
    this.voting = voting;
    this.render();
  }

  private render(): void {
    const { mode, map, bots, level } = this.draft ?? this.live;
    const company = this.people > 1;
    const enabled = this.enabled && !(company && this.voting);
    const maps = mapsFor(mode);
    this.maps.setItems(maps.map((m) => ({ value: m.id, title: m.title, line: m.line })));
    const title = maps.length > 1 ? 'Map' : 'Map (this mode has one)';
    if (this.mapTitle.textContent !== title) this.mapTitle.textContent = title;
    const own = company;
    this.modes.setValue(mode, enabled, own);
    this.maps.setValue(map, enabled && maps.length > 1, own);
    this.bots.setValue(bots, enabled && MODES[mode]?.noBots !== true, own);
    this.skill.setValue(level, enabled && bots !== 0 && MODES[mode]?.noBots !== true, own);
    this.askRow.hidden = !company;
    this.ask.hidden = this.undo.hidden = !this.draft;
    if (!company) return;
    const wait = Math.ceil((this.askedAt + RETRY_MS - performance.now()) / 1000);
    const words = this.voting
      ? 'A vote is open. Picks come back when it is done.'
      : this.draft
        ? 'Only you see these picks until you suggest them.'
        : `${this.people} people share this match. Pick what to play next and suggest it.`;
    if (this.shared.textContent !== words) this.shared.textContent = words;
    const label = wait > 0 && !this.voting && this.draft ? `Suggest again in ${wait} s` : 'Suggest to everyone';
    if (this.ask.textContent !== label) this.ask.textContent = label;
    this.ask.disabled = !this.draft || !enabled || wait > 0;
  }

  // The weapon choice only exists where the mode and map let players carry it.
  syncKit(kit: Kit, shown: boolean): void {
    this.kit = [kit[0], kit[1]];
    this.kitBox.hidden = !shown;
    this.primary.setValue(kit[0], true);
    this.secondary.setValue(kit[1], true);
    this.describe();
  }
}
