import { LEVEL_LABELS } from '../botlevel.ts';
import { WEAPONS } from '../combat.ts';
import { DEFAULT_KIT, PRIMARIES, SECONDARIES, type Kit } from '../loadout.ts';
import { MODES } from '../modes.ts';
import { Choice, type ChoiceItem } from './choice.ts';

export interface ModeInfo { id: number; title: string; line: string }
export interface MapInfo { id: number; title: string; line: string }

// Shown in this order. The ids are the wire ids of MODES.
export const MODE_INFO: ModeInfo[] = [
  { id: 0, title: 'Free for all', line: 'Everyone for themselves. Most kills wins.' },
  { id: 3, title: 'Team deathmatch', line: 'Two teams, no friendly fire. First to 40.' },
  { id: 1, title: 'Arms race', line: 'One kill a weapon. Finish with the blade.' },
  { id: 2, title: 'Long Night', line: 'Co-op. Hold the station against waves.' },
];

export const MAP_INFO: MapInfo[] = [
  { id: 0, title: 'Arena', line: 'Ramps and cover. Fast fights.' },
  { id: 1, title: 'Pine Ridge', line: 'A forest for 1v1 sniper duels.' },
  { id: 2, title: 'Brine Works', line: 'Three levels and ziplines.' },
  { id: 3, title: 'Frostline Station', line: 'A night station, co-op only.' },
];

// Maps that seat two at a time; a test checks this against the maps themselves.
export const DUEL_MAPS: readonly number[] = [1];

export const BOT_INFO: ChoiceItem[] = [
  { value: 0, title: 'Off' },
  { value: 1, title: 'When alone' },
  { value: 2, title: 'Fill empty spots' },
];

export const WEAPON_LINES: Record<number, string> = {
  0: 'Steady all-rounder.',
  1: 'Devastating up close.',
  3: 'Quick and accurate.',
  4: 'Fast fire for close fights.',
  5: 'Slow, hard shots at range.',
  6: 'Big magazine, slow reload.',
  7: 'Two hits, but only at arm reach.',
};

// What the game accepts: a mode with its own map needs that map, and a map that belongs to a mode only hosts it.
export function works(mode: number, map: number): boolean {
  const rules = MODES[mode];
  if (!rules) return false;
  if (DUEL_MAPS.includes(map) && rules.noDuel) return false;
  const owner = MODES.findIndex((m) => m.map === map);
  return rules.map !== undefined ? rules.map === map : owner < 0;
}

export function mapsFor(mode: number): MapInfo[] {
  return MAP_INFO.filter((m) => works(mode, m.id));
}

// The map to move to first, when the one in play cannot host the mode; undefined when it can, or the host moves it itself.
export function mapBefore(mode: number, map: number): number | undefined {
  if (works(mode, map) || MODES[mode]?.map !== undefined) return undefined;
  return mapsFor(mode)[0]?.id;
}

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};

export interface StartHandlers {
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
  private map = 0;
  private kit: Kit = [...DEFAULT_KIT];

  constructor(private readonly on: StartHandlers) {
    this.modes = new Choice('Mode', (v) => this.pickMode(v), 'cards');
    this.maps = new Choice('Map', (v) => on.option('map', v), 'cards3');
    this.bots = new Choice('Bots', (v) => on.option('bots', v), 'seg');
    this.skill = new Choice('Bot skill', (v) => on.option('level', v), 'seg');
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
    this.kitBox.append(make('h3', '', 'Weapons'), kitRows, this.kitLine);
    const botRows = make('div', 'kitrows');
    botRows.append(make('span', '', 'Play'), this.bots.root, make('span', '', 'Skill'), this.skill.root);
    this.root.append(
      section(make('h3', '', 'Mode'), this.modes.root),
      section(this.mapTitle, this.maps.root),
      section(make('h3', '', 'Bots'), botRows),
      this.kitBox,
    );
  }

  private pickMode(mode: number): void {
    const first = mapBefore(mode, this.map);
    if (first !== undefined) this.on.option('map', first);
    this.on.option('mode', mode);
  }

  private pickKit(primary: number, secondary: number): void {
    this.kit = [primary, secondary];
    this.on.kit(this.kit);
    this.describe();
  }

  private describe(): void {
    this.kitLine.textContent = `${WEAPONS[this.kit[0]].name}: ${WEAPON_LINES[this.kit[0]]}  ${WEAPONS[this.kit[1]].name}: ${WEAPON_LINES[this.kit[1]]}  Held from your next spawn.`;
  }

  // Follows what the host says is in play; a game that cannot be changed from here leaves every choice disabled.
  sync(map: number, mode: number, bots: number, enabled: boolean, level = 1): void {
    this.map = map;
    const maps = mapsFor(mode);
    this.maps.setItems(maps.map((m) => ({ value: m.id, title: m.title, line: m.line })));
    this.mapTitle.textContent = maps.length > 1 ? 'Map' : 'Map (this mode has one)';
    this.modes.setValue(mode, enabled);
    this.maps.setValue(map, enabled && maps.length > 1);
    this.bots.setValue(bots, enabled && MODES[mode]?.noBots !== true);
    this.skill.setValue(level, enabled && bots !== 0 && MODES[mode]?.noBots !== true);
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
