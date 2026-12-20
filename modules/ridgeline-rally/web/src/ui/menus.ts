import { isTouchDevice, touchFirst } from './touch.ts';
import { BOT_FILL, COLOR_NAMES, COLORS, LAP_CHOICES, PHASE_LOBBY, PHASE_RESULTS, POINTS, RESULTS_AUTO_MS } from '../consts.ts';
import type { Career, Ranked } from '../career.ts';
import { DEFAULTS, RANGES, type Settings } from '../prefs.ts';
import type { Session } from '../session.ts';
import { Track } from '../track.ts';
import { TRACKS } from '../trackdefs.ts';
import { fmtGap, fmtTime, ordinal } from '../util.ts';
import { plural } from '../../../../../web-shared/src/util.ts';
import { ITEM_NAMES } from '../wire.ts';
import { STUCK_TEXT, leaveApp } from '../../../../../web-shared/src/leave.js';
import { button, el, hex, icon, segmented, setText } from './dom.ts';
import { Minimap } from './minimap.ts';

export interface MenuApi {
  session: Session;
  settings(): Settings;
  set<K extends keyof Settings>(key: K, value: Settings[K]): void;
  sound: { click(): void; confirm(): void };
  enter(): void;
  career(): Career;
  // The lap time that beat the player's own record in the last race, or -1.
  newBest(): number;
  records(track: number): Promise<Ranked[]>;
  connection(): { text: string; kind: 'ok' | 'wait' | 'bad' };
}

const THUMBS = new Map<number, Track>();
const trackOf = (id: number): Track => {
  let t = THUMBS.get(id);
  if (!t) THUMBS.set(id, (t = new Track(TRACKS[id].ctl)));
  return t;
};

function modal(parent: HTMLElement, id: string): { root: HTMLElement; box: HTMLElement } {
  const root = el('div', 'modal', '', parent);
  root.id = id;
  const box = el('div', 'box panel', '', root);
  return { root, box };
}

function leaveButton(): HTMLButtonElement {
  const b: HTMLButtonElement = button('Leave game', '', () => leaveApp(() => setText(b.querySelector('span')!, STUCK_TEXT)), 'back');
  return b;
}

const HOW_ITEMS: Array<[number, string, string, string]> = [
  [1, 'A burst of speed. Use it on a straight.', 'boost', '#ffd24a'],
  [2, 'A bubble for a few seconds. It soaks up one hit.', 'shield', '#59d8ff'],
  [3, 'Drops an oil patch behind you. Whoever hits it spins out.', 'slick', '#c78bff'],
  [4, 'A fast shot down your lane. It spins out the first kart it hits.', 'flare', '#ff8a1f'],
  [5, 'Locks onto the kart ahead and follows the road. A warning shows when one is after you.', 'seeker', '#e86aa8'],
  [6, 'Drops a mine behind you. It arms after a moment and blasts whoever drives close.', 'mine', '#ffb02e'],
  [7, 'A shockwave that charges up, then spins out every kart close around you.', 'quake', '#c9a46a'],
  [8, 'A longer, stronger boost than the plain one.', 'comet', '#9fd8ff'],
];

export class Menus {
  readonly start: HTMLElement;
  readonly lobby: HTMLElement;
  readonly results: HTMLElement;
  readonly settings: HTMLElement;
  readonly how: HTMLElement;
  readonly records: HTMLElement;
  readonly banner: HTMLElement;
  private readonly statusEl: HTMLElement;
  private readonly playBtn: HTMLButtonElement;
  private readonly refreshers: Array<() => void> = [];
  private driversKey = '';
  private drivers!: HTMLElement;
  private dots!: HTMLElement;
  private startBtn!: HTMLButtonElement;
  private startNote!: HTMLElement;
  private resultsKey = '';
  private cards: HTMLButtonElement[] = [];

  constructor(private readonly root: HTMLElement, private readonly api: MenuApi) {
    this.banner = el('div', 'banner', '', root);
    this.start = el('div', 'screen', '', root);
    this.start.id = 'start';
    this.lobby = el('div', 'screen', '', root);
    this.lobby.id = 'lobby';
    this.results = el('div', 'screen', '', root);
    this.results.id = 'results';
    const s = modal(root, 'settings');
    const h = modal(root, 'how');
    const r = modal(root, 'records');
    this.settings = s.root;
    this.how = h.root;
    this.records = r.root;
    ({ status: this.statusEl, play: this.playBtn } = this.buildStart());
    this.buildLobby();
    this.buildSettings(s.box);
    this.buildHow(h.box);
    this.recordsBox = r.box;
  }

  private recordsBox: HTMLElement;
  private choosers: HTMLButtonElement[] = [];

  // ---- start ----

  private buildStart(): { status: HTMLElement; play: HTMLButtonElement } {
    el('div', 'stripe', '', this.start);
    const hero = el('div', 'hero', '', this.start);
    const logo = el('div', 'logo title', 'Ridgeline', hero);
    el('b', '', 'Rally', logo);
    el('p', 'tag', 'Low poly kart racing for two to eight. Drift the hairpins, grab a boost, drop a slick and take the line first.', hero);
    const menu = el('div', 'menu', '', hero);
    const play = button('Race', 'primary', () => { this.api.sound.confirm(); this.api.enter(); }, 'flag');
    menu.appendChild(play);
    menu.appendChild(button('How to play', '', () => this.open(this.how), 'help'));
    menu.appendChild(button('Records', '', () => this.openRecords(), 'trophy'));
    menu.appendChild(button('Settings', '', () => this.open(this.settings), 'settings'));
    menu.appendChild(leaveButton());
    const foot = el('div', 'foot', '', this.start);
    const status = el('div', 'status', '', foot);
    el('i', '', '', status);
    el('span', '', '', status);
    const hint = el('div', 'hint', '', foot);
    if (touchFirst()) hint.textContent = 'Touch: tap to choose. In a race, on screen buttons steer, drift and use items; the gas is automatic.';
    else hint.append('Arrows and ', Object.assign(el('kbd', '', 'Enter'), {}), ' to choose, or use the mouse or a controller');
    return { status, play };
  }

  // ---- lobby ----

  private buildLobby(): void {
    const a = this.api;
    const side = el('div', 'side panel', '', this.lobby);
    el('h3', '', 'Drivers', side);
    this.drivers = el('div', 'drivers', '', side);
    el('h3', '', 'Your colour', side);
    this.dots = el('div', 'dots', '', side);

    const main = el('div', 'main panel', '', this.lobby);
    el('h3', '', 'Track', main);
    const cards = el('div', 'cards', '', main);
    this.cards = TRACKS.map((def) => {
      const c = el('button', 'card', '', cards);
      c.type = 'button';
      const cv = el('canvas', '', '', c);
      cv.width = 360;
      cv.height = 220;
      Minimap.draw(cv, trackOf(def.id), 9, true);
      el('b', '', def.name, c);
      el('small', '', `${(trackOf(def.id).length / 1000).toFixed(1)} km. ${def.blurb}`, c);
      c.addEventListener('click', () => { a.sound.click(); a.session.sendCmd({ c: 'set', track: def.id }); });
      return c;
    });
    const opt = (label: string): HTMLElement => {
      const row = el('div', 'opt', '', main);
      el('label', '', label, row);
      return row;
    };
    const s = a.session;
    const laps = segmented(opt('Laps'), LAP_CHOICES.map((n) => ({ label: String(n), value: n })), () => s.meta?.laps ?? 3, (v) => { a.sound.click(); s.sendCmd({ c: 'set', laps: v }); });
    const bots = segmented(opt('Bots'), [{ label: 'Off', value: 0 }, { label: 'Fill to 4', value: 1 }, { label: 'Fill to 8', value: 2 }], () => s.meta?.bots ?? 1, (v) => { a.sound.click(); s.sendCmd({ c: 'set', bots: v }); });
    const level = segmented(opt('Bot level'), [{ label: 'Easy', value: 0 }, { label: 'Normal', value: 1 }, { label: 'Hard', value: 2 }], () => s.meta?.level ?? 1, (v) => { a.sound.click(); s.sendCmd({ c: 'set', level: v }); });
    this.refreshers.push(laps.refresh, bots.refresh, level.refresh);
    this.choosers = [...laps.buttons, ...bots.buttons, ...level.buttons, ...this.cards];
    const cta = el('div', 'cta', '', main);
    this.startBtn = button('Start race', 'primary', () => { a.sound.confirm(); s.sendCmd({ c: 'go' }); }, 'play');
    cta.appendChild(this.startBtn);
    this.startNote = el('div', 'hint', 'The host chooses the settings and starts the race.', cta);
    cta.appendChild(button('Back', 'ghost', () => this.api.enter(), 'back'));
  }

  private updateLobby(): void {
    const s = this.api.session;
    const m = s.meta;
    if (!m) return;
    this.cards.forEach((c, i) => c.classList.toggle('on', m.track === i));
    this.refreshers.forEach((f) => f());
    const bots = Math.max(0, BOT_FILL[m.bots] - m.people.length);
    const key = `${m.people.map((p) => `${p.id}${p.color}${p.name}`).join()}|${bots}|${s.hostId}|${m.bots}`;
    if (key !== this.driversKey) {
      this.driversKey = key;
      this.drivers.textContent = '';
      for (const p of m.people) {
        const row = el('div', `drv${p.id === s.selfId ? ' me' : ''}`, '', this.drivers);
        const chip = el('span', 'chip', '', row);
        chip.style.background = hex(COLORS[p.color % COLORS.length]);
        el('span', '', p.name + (p.id === s.selfId ? ' (you)' : ''), row);
        if (p.id === s.hostId) {
          const t = el('span', 'tagx', 'Host', row);
          t.prepend(icon('crown', 14));
        }
      }
      const used = new Set(m.people.map((p) => p.color));
      const free = COLORS.map((_, i) => i).filter((i) => !used.has(i));
      for (let b = 0; b < bots && m.people.length + b < 8; b++) {
        const row = el('div', 'drv bot', '', this.drivers);
        const chip = el('span', 'chip', '', row);
        chip.style.background = hex(COLORS[free[b % free.length] ?? 0]);
        el('span', '', 'Bot', row);
      }
      this.dots.textContent = '';
      const mine = m.people.find((p) => p.id === s.selfId)?.color ?? -1;
      COLORS.forEach((c, i) => {
        const d = el('button', 'dot', '', this.dots);
        d.type = 'button';
        d.title = COLOR_NAMES[i];
        d.setAttribute('aria-label', COLOR_NAMES[i]);
        d.style.background = hex(c);
        const taken = used.has(i) && mine !== i;
        d.classList.toggle('on', mine === i);
        d.classList.toggle('taken', taken);
        d.addEventListener('click', () => {
          if (taken) return;
          this.api.sound.click();
          this.api.set('color', i);
          s.setColorPref(i);
        });
      });
    }
    const total = Math.min(8, m.people.length + bots);
    setText(this.startBtn.querySelector('span') as HTMLElement, total > m.people.length ? `Start race  (${m.people.length} + ${total - m.people.length} bots)` : `Start race  (${m.people.length} ${m.people.length === 1 ? 'driver' : 'drivers'})`);
    const host = s.isHost;
    this.startBtn.disabled = m.phase !== PHASE_LOBBY || !host;
    for (const b of this.choosers) b.disabled = !host;
    this.lobby.classList.toggle('guest', !host);
    const hostName = m.people.find((p) => p.id === s.hostId)?.name ?? 'The host';
    const alone = m.people.length === 1 && bots === 0;
    setText(this.startNote, host ? (alone ? 'You are alone. Turn bots on, or wait for friends to join.' : 'You are the host. You choose the settings and start the race.') : `${hostName} is choosing`);
  }

  // ---- results ----

  private updateResults(): void {
    const s = this.api.session;
    const rows = s.standings();
    const key = rows.map((r) => `${r.slot}${r.place}${r.finishMs}${r.present}`).join() + s.races + s.isHost + s.hostId + this.api.newBest();
    const left = Math.max(0, Math.ceil((RESULTS_AUTO_MS - s.clockMs()) / 1000));
    if (key === this.resultsKey) {
      const note = this.results.querySelector('.auto');
      if (note) setText(note as HTMLElement, `Back to the lobby in ${left}s`);
      return;
    }
    this.resultsKey = key;
    this.results.textContent = '';
    const box = el('div', 'box panel', '', this.results);
    const me = rows.find((r) => r.me);
    el('h2', 'title', me && me.finishMs >= 0 ? (me.place === 1 ? 'You won' : `You finished ${ordinal(me.place)}`) : 'Race results', box);
    el('div', 'sub', `${TRACKS[s.meta?.track ?? 0].name}, ${plural(s.meta?.laps ?? 3, 'lap')}`, box);
    if (this.api.newBest() > 0) el('div', 'newbest', `New best lap  ${fmtTime(this.api.newBest())}`, box);
    const winner = rows.find((r) => r.finishMs >= 0);
    const table = el('table', '', '', box);
    const head = el('tr', '', '', table);
    for (const h of ['', 'Driver', 'Time', 'Best lap', 'Pts']) el('th', '', h, head);
    for (const r of rows) {
      const tr = el('tr', `${r.me ? 'me' : ''}${!r.present && r.finishMs < 0 ? ' gone' : ''}`.trim(), '', table);
      el('td', 'n', String(r.place), tr);
      const cell = el('td', 'nm', '', tr);
      const name = el('div', 'nmw', '', cell);
      const chip = el('span', 'chip', '', name);
      chip.style.cssText = `display:inline-block;vertical-align:middle;margin-right:9px;background:${hex(COLORS[r.color % COLORS.length])}`;
      name.append(r.name.replace(' (bot)', ''));
      if (r.bot) el('span', 'pill', 'Bot', name);
      const time = el('td', 't', r.finishMs >= 0 ? fmtTime(r.finishMs) : r.present ? 'DNF' : 'Left', tr);
      if (r.finishMs >= 0 && winner) el('small', 'gap', fmtGap(r.finishMs - winner.finishMs), time);
      el('td', 't', r.best >= 0 && (r.present || r.finishMs >= 0) ? fmtTime(r.best) : '-', tr);
      el('td', 't', r.finishMs >= 0 ? String(POINTS[r.place - 1] ?? 0) : '0', tr);
    }
    const room = s.roomTable();
    if (s.races >= 2 && room.length > 1) {
      el('div', 'sub', `Room standings after ${s.races} races`, box);
      const line = el('div', 'champ', '', box);
      room.slice(0, 6).forEach((t, i) => {
        const c = el('span', t.id === s.selfId ? 'me' : '', '', line);
        c.textContent = `${i + 1}. ${t.name} ${t.pts}`;
      });
    }
    const actions = el('div', 'actions', '', box);
    el('span', 'sub auto', `Back to the lobby in ${left}s`, actions);
    const again = button('Play again', 'primary', () => { this.api.sound.confirm(); s.sendCmd({ c: 'again' }); }, 'flag');
    again.disabled = !s.isHost;
    actions.appendChild(again);
    if (!s.isHost) el('div', 'hint choosing', `${s.meta?.people.find((p) => p.id === s.hostId)?.name ?? 'The host'} is choosing the next race`, box);
  }

  // ---- settings and help ----

  private buildSettings(box: HTMLElement): void {
    const a = this.api;
    el('h2', 'title', 'Settings', box);
    const row = (label: string, note = ''): HTMLElement => {
      const r = el('div', 'row', '', box);
      const l = el('label', '', label, r);
      if (note) el('small', '', note, l);
      return r;
    };
    const range = (label: string, key: 'fx' | 'music' | 'engine' | 'steer', note = ''): void => {
      const r = row(label, note);
      const inp = el('input', '', '', r);
      inp.type = 'range';
      const [lo, hi] = RANGES[key];
      inp.min = String(lo);
      inp.max = String(hi);
      inp.step = '0.05';
      inp.value = String(a.settings()[key]);
      inp.setAttribute('aria-label', label);
      inp.addEventListener('input', () => { a.set(key, Number(inp.value)); });
      this.refreshers.push(() => { if (document.activeElement !== inp) inp.value = String(a.settings()[key]); });
    };
    range('Effects volume', 'fx');
    range('Engine volume', 'engine');
    range('Music volume', 'music');
    const q = segmented(row('Graphics', 'Lower it if the game stutters'), [{ label: 'Low', value: 0 }, { label: 'Medium', value: 1 }, { label: 'High', value: 2 }, { label: 'Ultra', value: 3 }], () => a.settings().quality, (v) => { a.sound.click(); a.set('quality', v); q.refresh(); });
    const sh = segmented(row('Camera shake'), [{ label: 'On', value: true }, { label: 'Off', value: false }], () => a.settings().shake, (v) => { a.sound.click(); a.set('shake', v); sh.refresh(); });
    const un = segmented(row('Speed units'), [{ label: 'km/h', value: false }, { label: 'mph', value: true }], () => a.settings().mph, (v) => { a.sound.click(); a.set('mph', v); un.refresh(); });
    range('Keyboard steering', 'steer', 'How quickly the keys turn the wheel');
    this.refreshers.push(q.refresh, sh.refresh, un.refresh);
    const act = el('div', 'actions', '', box);
    act.appendChild(leaveButton());
    act.appendChild(button('Reset', 'ghost', () => { for (const k of Object.keys(DEFAULTS) as Array<keyof Settings>) if (k !== 'color') a.set(k, DEFAULTS[k] as never); this.refreshers.forEach((f) => f()); }));
    const done = button('Done', 'primary', () => this.close(this.settings));
    done.dataset.back = '1';
    act.appendChild(done);
  }

  private buildHow(box: HTMLElement): void {
    el('h2', 'title', 'How to play', box);
    const k = el('div', 'keys', '', box);
    const line = (keys: string[], text: string): void => {
      const c = el('span', 'k', '', k);
      keys.forEach((x) => c.appendChild(el('kbd', '', x)));
      el('span', '', text, k);
    };
    if (isTouchDevice()) {
      line(['<', '>'], 'Steer. The gas is on by itself.');
      line(['Drift'], 'Hold in a turn to drift. Let go to get a mini boost.');
      line(['Brake'], 'Slow down, or back up when stopped.');
      line(['Item'], 'Tap the item box to use what you hold.');
      line(['Reset'], 'Put yourself back on the road.');
    }
    if (!touchFirst()) {
      line(['W', 'A', 'S', 'D'], 'Gas, steer and brake. The arrow keys work too.');
      line(['Space'], 'Hold in a turn to drift. Shift, Z or a click on the game work too. Let go to get a mini boost.');
      line(['E'], 'Use your item. Ctrl and X work too.');
      line(['R'], 'Put yourself back on the road.');
      line(['Tab'], 'Hold to see the standings.');
      line(['Pad'], 'Stick steers, RT gas, LT brake, A drifts, X item, Y reset.');
    }
    el('div', 'hint', 'Drift for about a second for a blue boost, about two for an orange one. Press gas just before Go for a perfect start. Grass slows you down, so stay on the road.', box);
    const items = el('div', 'items', '', box);
    const item = (n: number, name: string, text: string, ico: string, tint: string): void => {
      const d = el('div', '', '', items);
      const b = el('b', '', '', d);
      const i = icon(ico, 20);
      i.style.color = tint;
      b.append(i, ITEM_NAMES[n] || name);
      d.append(text);
    };
    for (const [n, text, ico, tint] of HOW_ITEMS) item(n, ITEM_NAMES[n], text, ico, tint);
    const act = el('div', 'actions', '', box);
    const done = button('Got it', 'primary', () => this.close(this.how));
    done.dataset.back = '1';
    act.appendChild(done);
  }

  private async openRecords(): Promise<void> {
    const a = this.api;
    this.recordsBox.textContent = '';
    el('h2', 'title', 'Records', this.recordsBox);
    const c = a.career();
    el('div', 'sub', `${plural(c.races, 'race')}, ${plural(c.wins, 'win')}, ${plural(c.podiums, 'podium')}, ${plural(c.laps, 'lap')}, ${plural(c.turbos, 'mini turbo')}`, this.recordsBox);
    el('div', 'hint', 'Finish a lap in a race to set a time. Everyone in the space sees the best time on each track.', this.recordsBox);
    this.open(this.records);
    const rec = el('div', 'rec', '', this.recordsBox);
    const act = el('div', 'actions', '', this.recordsBox);
    const done = button('Close', 'primary', () => this.close(this.records));
    done.dataset.back = '1';
    act.appendChild(done);
    for (const def of TRACKS) {
      el('h3', '', def.name, rec);
      const list = el('ul', '', '', rec);
      const rows = await a.records(def.id);
      if (rows.length === 0) el('li', '', c.fast[def.id] > 0 ? `Your best: ${fmtTime(c.fast[def.id])}` : 'No lap times yet', list);
      rows.forEach((r, i) => {
        const li = el('li', r.me ? 'me' : '', '', list);
        el('span', '', `${i + 1}. ${r.name}`, li);
        el('span', '', fmtTime(r.ms), li);
      });
      if (c.best[def.id] > 0) el('li', '', `Older, slower karts: ${fmtTime(c.best[def.id])}`, list);
    }
    this.refocus(this.records);
  }

  // ---- showing and hiding ----

  open(m: HTMLElement): void {
    this.api.sound.click();
    this.refreshers.forEach((f) => f());
    m.classList.add('show');
    this.refocus(m);
  }

  close(m: HTMLElement): void {
    m.classList.remove('show');
    this.refocus(this.activeScreen());
  }

  get modalOpen(): HTMLElement | null {
    return [this.settings, this.how, this.records].find((m) => m.classList.contains('show')) ?? null;
  }

  private activeScreen(): HTMLElement | null {
    return [this.start, this.lobby, this.results].find((s) => s.classList.contains('show')) ?? null;
  }

  private refocus(root: HTMLElement | null): void {
    const t = root?.querySelector<HTMLElement>('.primary') ?? root?.querySelector<HTMLElement>('button');
    t?.focus({ preventScroll: true });
  }

  // Shows one screen and hides the others.
  show(which: 'start' | 'lobby' | 'results' | 'none'): void {
    if (which === 'none') for (const m of [this.how, this.records]) if (m.classList.contains('show')) m.classList.remove('show');
    const map = { start: this.start, lobby: this.lobby, results: this.results };
    for (const [k, v] of Object.entries(map)) {
      const on = k === which;
      if (on && !v.classList.contains('show')) {
        v.classList.add('show');
        if (!this.modalOpen) queueMicrotask(() => this.refocus(v));
      } else if (!on) {
        v.classList.remove('show');
        if (k === 'results') this.resultsKey = '';
      }
    }
  }

  update(): void {
    const c = this.api.connection();
    this.statusEl.className = `status ${c.kind === 'ok' ? '' : c.kind}`;
    setText(this.statusEl.querySelector('span') as HTMLElement, c.text);
    const s = this.api.session;
    setText(this.playBtn.querySelector('span') as HTMLElement, s.phase === PHASE_LOBBY ? 'Race' : 'Watch the race');
    if (this.lobby.classList.contains('show')) this.updateLobby();
    if (this.results.classList.contains('show') && s.phase === PHASE_RESULTS) this.updateResults();
    if (this.modalOpen === this.settings) this.refreshers.forEach((f) => f());
    this.playBtn.disabled = c.kind === 'bad';
    this.banner.classList.toggle('on', c.kind === 'bad');
    setText(this.banner, c.kind === 'bad' ? c.text : '');
  }
}
