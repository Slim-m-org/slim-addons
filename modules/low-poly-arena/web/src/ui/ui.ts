import { CONTROLS } from './controls.ts';
import { flashGradient, whoOrder } from './hudparts.ts';
import { Board } from './board.ts';
import { CAMO_CSS } from './camostyles.ts';
import { HitMarker, type HitShape } from './hitmarker.ts';
import { SNIPER } from '../combat.ts';
import { GRENADE_KILL } from '../grenades.ts';
import type { Kit } from '../loadout.ts';
import { RANGES, type Settings } from '../prefs.ts';
import type { FeedEntry, ScoreRow } from '../session.ts';
import { TEAM_DEFS } from '../teamdefs.ts';
import { StartScreen } from './start.ts';
import { Menu } from './menu.ts';
import { leaveApp } from './leave.ts';
import { VOTE_CSS, VoteHud } from './votehud.ts';
import type { Plan } from '../ballot.ts';
import { SLIM_UI_CSS } from '../../../../../web-shared/src/slim-ui.css.js';
import { START_CSS } from './startstyles.ts';
import { CSS } from './styles.ts';
import { SLOTS_CSS } from './slots.ts';
import { cutRows, rowsThatFit, SMALL_CSS } from './smallstyles.ts';
import { ladderWeaponName } from './ladderhud.ts';
import type { Tag } from './nametags.ts';
import { drawMark, teamGroups, teamMark } from './teamhud.ts';
import { lensSvg, reflexSvg } from './reticle.ts';
import type { Optic } from '../weapons/spec.ts';

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, id = '', cls = '', text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (id) e.id = id;
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

function setText(e: HTMLElement, text: string): void {
  if (e.textContent !== text) e.textContent = text;
}


// What a vote takes from the list under it in a small pane.
const VOTE_PX = 84;

export class Ui {
  readonly root = el('div', 'app');
  readonly canvas = el('canvas');
  readonly names = el('canvas', 'names');
  private readonly cross = el('div', 'cross');
  private readonly scope = el('div', 'scope', 'hidden');
  private readonly reflex = el('div', 'reflex', 'hidden');
  private lens: Optic | null = null;
  private reflexLook = '';
  private readonly zoomTag = el('span');
  readonly board = new Board();
  private readonly start: StartScreen;
  readonly vote: VoteHud;
  // Where else to leave, once the app did not answer the button.
  private stuck = '';
  // Everything that wants the top left corner, stacked so nothing covers anything else.
  readonly leftCol = el('div', 'leftcol');
  readonly topCol = el('div', 'topcol');
  readonly cornerL = el('div', 'cornerL');
  readonly cornerR = el('div', 'cornerR');
  private readonly escHint = el('div', 'eschint');
  private readonly leaveBtn = el('button', 'leaveBtn', 'ui-btn ui-btn--sm', 'Quit game');
  private readonly keysPanel = el('div', 'keysPanel');
  private menu!: Menu;
  private readonly camoHost = el('div');
  private readonly cardBody = el('div', '', 'cardbody');
  private readonly vig = el('div', 'vig');
  private readonly prot = el('div', 'prot');
  private readonly vitals = el('div', 'vitals');
  readonly ammo = el('div', 'ammo');
  private readonly hpnum = el('div', 'hpnum');
  private readonly hpbar = el('div');
  private readonly ammonum = el('div', 'ammonum');
  private readonly wname = el('div', 'wname');
  private readonly rl = el('div');
  private readonly clock = el('div', 'clock');
  private readonly lead = el('div', 'lead');
  private readonly leadText = el('span');
  private readonly goal = el('span', '', 'goal');
  private readonly feed = el('div', 'feed');
  private readonly notice = el('div', 'notice');
  private readonly death = el('div', 'death', 'hidden');
  private readonly medal = el('div', 'medal');
  private medalTimer = 0;
  private readonly banner = el('div', 'banner', 'hidden');
  private readonly score = el('div', 'score', 'panel hidden');
  private readonly end = el('div', 'end', 'panel hidden');
  private readonly overlay = el('div', 'overlay');
  private readonly sub = el('div', 'sub');
  readonly play = el('button', 'play', 'ui-btn ui-btn--primary ui-btn--lg ui-btn--block', 'Click to play');
  private readonly who = el('div', 'who');
  private readonly perks = el('div', 'perklist');
  private readonly warn = el('div', 'warn');
  private readonly fatalBox = el('div', 'fatal', 'hidden');
  readonly perfBox = el('div', 'perf', 'panel hidden');
  readonly stressBtn = el('button', '', '', 'Stress: off');
  private readonly perfText = el('span');
  private hits!: HitMarker;
  private vigTimer = 0;
  private noticeTimer = 0;
  private readonly hud = el('div', '', 'hud');
  // Room for extra HUD parts that sit under the menu.
  readonly extras = el('div');
  private readonly ctx2d: CanvasRenderingContext2D | null;

  constructor(parent: HTMLElement, readonly settings: Settings, theme: string, onSettings: () => void, onOption: (c: 'map' | 'bots' | 'mode' | 'level', v: number) => void, onKit: (kit: Kit) => void, onSuggest: (plan: Plan) => void = () => undefined, onVote: (id: number, yes: boolean) => void = () => undefined) {
    this.start = new StartScreen({ option: onOption, kit: onKit, suggest: onSuggest });
    this.vote = new VoteHud(onVote, (text) => this.showNotice(text));
    const style = document.createElement('style');
    style.textContent = SLIM_UI_CSS + CSS + START_CSS + CAMO_CSS + VOTE_CSS + SLOTS_CSS + SMALL_CSS;
    document.head.appendChild(style);
    if (theme === 'light') document.documentElement.classList.add('light');
    parent.appendChild(this.root);
    this.root.append(this.canvas, this.names, this.hud);
    this.ctx2d = this.names.getContext('2d');
    this.cross.append(el('i'), el('i'), el('i'), el('i'));
    const vitals = this.vitals;
    vitals.append(this.hpnum, Object.assign(el('div', '', 'bar'), {}), el('span'));
    const bar = vitals.querySelector('.bar') as HTMLElement;
    bar.appendChild(this.hpbar);
    const ammo = this.ammo;
    const rlWrap = el('div', 'rl');
    rlWrap.appendChild(this.rl);
    ammo.append(this.wname, this.ammonum, rlWrap);
    const match = el('div', 'match');
    this.lead.append(this.leadText, this.goal);
    match.append(this.clock, this.lead);
    this.topCol.append(match, this.banner);
    this.cornerL.append(vitals);
    this.cornerR.append(ammo);
    this.scope.append(this.zoomTag);
    this.hud.append(this.scope, this.reflex, this.vig, this.prot, this.cross, this.topCol, this.cornerL, this.cornerR, this.feed, this.notice, this.death, this.medal, this.score, this.end);
    for (const [n, slot] of [[this.topCol, 'top'], [this.cornerL, 'vitals'], [this.cornerR, 'ammo'], [this.feed, 'feed'], [this.notice, 'notice'], [this.death, 'death'], [this.vitals, 'health'], [this.ammo, 'weapon'], [match, 'match'], [this.banner, 'banner']] as const) n.dataset.slot = slot;
    this.medal.dataset.layer = 'pop';
    this.hud.append(this.extras);
    this.hits = new HitMarker(this.hud);
    this.buildOverlay(onSettings);
    this.escHint.append(el('kbd', '', '', 'Esc'), 'Menu');
    this.escHint.dataset.slot = 'esc';
    this.vote.root.dataset.slot = 'vote';
    this.leftCol.append(this.escHint, this.vote.root);
    this.hud.append(this.leftCol, this.overlay, this.fatalBox, this.perfBox);
    this.perfBox.append(this.perfText, document.createElement('br'), this.stressBtn);
    this.hpnum.textContent = '100';
    this.setAmmo(30, 150, '7.62 Assault Rifle', 0);
  }

  private buildOverlay(onSettings: () => void): void {
    const card = el('div', 'card', 'panel');
    const head = el('div', '', 'cardhead');
    const h1 = el('h1', '', '', 'Poly ');
    h1.appendChild(el('span', '', '', 'Arena'));
    const leave = (): void => leaveApp(() => {
      this.stuck = 'To leave, use the back button at the top left of the window, or close this tab.';
    });
    this.leaveBtn.type = 'button';
    this.leaveBtn.addEventListener('click', leave);
    head.append(h1, this.leaveBtn);
    const keys = el('div', '', 'keys');
    for (const [k, v] of CONTROLS) keys.append(el('kbd', '', '', k), el('span', '', '', v));
    this.keysPanel.append(keys);
    const sets = el('div', '', 'pick menupage');
    this.slider(sets, 'Sensitivity', 0.05, 'sens', onSettings);
    this.slider(sets, 'Scope sens.', 0.05, 'zoomSens', onSettings);
    this.slider(sets, 'Touch look', 0.05, 'touchSens', onSettings);
    sets.lastElementChild?.classList.add('touchonly');
    this.slider(sets, 'Field of view', 1, 'fov', onSettings);
    this.slider(sets, 'Effects', 0.01, 'volume', onSettings);
    this.slider(sets, 'Ambience', 0.01, 'ambience', onSettings);
    this.slider(sets, 'Camera motion', 0.05, 'motion', onSettings);
    this.qualitySelect = this.select(sets, 'Quality', ['Low', 'Medium', 'High', 'Ultra', 'Ray traced'], this.settings.quality, (v) => {
      this.settings.quality = v;
      this.qualityPicked = true;
      onSettings();
    });
    this.adaptiveSelect = this.select(sets, 'Adaptive resolution', ['Off', 'On'], this.settings.adaptive ? 1 : 0, (v) => {
      this.settings.adaptive = v === 1;
      onSettings();
    });
    this.numbersSelect = this.select(sets, 'Damage numbers', ['Off', 'On'], this.settings.damageNumbers ? 1 : 0, (v) => {
      this.settings.damageNumbers = v === 1;
      onSettings();
    });
    this.camoHost.className = 'menupage';
    this.board.box.classList.add('menupage');
    this.keysPanel.classList.add('menupage');
    this.menu = new Menu({
      play: this.play, who: this.who, perks: this.perks, ask: this.start.askBar, modes: this.start.modeBox, maps: this.start.mapBox, gameRest: [this.start.root],
      settings: sets, board: this.board.box, camo: this.camoHost, controls: this.keysPanel, leave,
    });
    this.cardBody.append(this.sub, this.warn, this.menu.root);
    card.append(head, this.cardBody);
    card.addEventListener('click', (e) => e.stopPropagation());
    this.overlay.appendChild(card);
  }

  qualitySelect: HTMLSelectElement | null = null;
  private adaptiveSelect: HTMLSelectElement | null = null;
  private numbersSelect: HTMLSelectElement | null = null;
  private readonly sliders: Array<() => void> = [];

  // Shows settings that changed underneath the controls.
  syncSettings(qualityPicked: boolean): void {
    for (const show of this.sliders) show();
    if (this.qualitySelect) this.qualitySelect.value = String(this.settings.quality);
    if (this.adaptiveSelect) this.adaptiveSelect.value = this.settings.adaptive ? '1' : '0';
    if (this.numbersSelect) this.numbersSelect.value = this.settings.damageNumbers ? '1' : '0';
    if (qualityPicked) this.qualityPicked = true;
  }

  // Set once the player chooses, so the game stops choosing for them.
  qualityPicked = false;

  private slider(parent: HTMLElement, label: string, step: number, key: keyof typeof RANGES, onChange: () => void): void {
    const row = el('div', '', 'set');
    const input = el('input');
    input.type = 'range';
    const [min, max] = RANGES[key];
    input.min = String(min);
    input.max = String(max);
    input.step = String(step);
    const out = el('output');
    const show = (): void => {
      input.value = String(this.settings[key]);
      out.textContent = this.fmt(key, this.settings[key]);
    };
    show();
    this.sliders.push(show);
    input.addEventListener('input', () => {
      this.settings[key] = Number(input.value);
      out.textContent = this.fmt(key, this.settings[key]);
      onChange();
    });
    input.addEventListener('click', (e) => e.stopPropagation());
    row.append(el('span', '', '', label), input, out);
    parent.appendChild(row);
  }

  private fmt(key: string, v: number): string {
    return key === 'fov' ? `${Math.round(v)}` : key === 'volume' || key === 'ambience' || key === 'motion' ? `${Math.round(v * 100)}%` : v.toFixed(2);
  }

  private select(parent: HTMLElement, label: string, options: string[], value: number, onPick: (v: number) => void): HTMLSelectElement {
    const row = el('label', '', 'set');
    const sel = el('select', '', 'ui-select');
    options.forEach((text, i) => {
      const o = el('option', '', '', text);
      o.value = String(i);
      sel.appendChild(o);
    });
    sel.value = String(value);
    sel.addEventListener('change', () => onPick(Number(sel.value)));
    sel.addEventListener('click', (e) => e.stopPropagation());
    row.append(el('span', '', '', label), sel);
    parent.appendChild(row);
    return sel;
  }

  setMatchOptions(map: number, mode: number, bots: number, enabled: boolean, level = 1, people = 1, voting = false): void {
    this.start.sync(map, mode, bots, enabled, level, people, voting);
  }

  // The weapon choice, shown only where the mode and map hand out a choice.
  // A section under the match choices, for parts that live in their own files.
  addPick(section: HTMLElement): void {
    this.camoHost.appendChild(section);
  }

  setKit(kit: Kit, shown: boolean): void {
    this.start.syncKit(kit, shown);
  }

  // A magnified sight fills the screen with its lens; `null` puts it away.
  setScope(optic: 'scope' | 'sniper' | null, zoom: number, hideCross: boolean, fade = 1): void {
    this.scope.classList.toggle('hidden', !optic);
    this.scope.style.opacity = String(fade);
    this.cross.classList.toggle('hidden', hideCross);
    if (!optic) return;
    if (optic !== this.lens) {
      this.lens = optic;
      this.scope.querySelector('svg')?.remove();
      this.scope.insertAdjacentHTML('afterbegin', lensSvg(optic));
    }
    setText(this.zoomTag, `${zoom}x`);
  }

  // A reflex or holographic sight's mark, drawn sharp over the gun's own emitter as the sights come up.
  setReflex(optic: 'dot' | 'holo' | null, color: number, alpha: number): void {
    this.reflex.classList.toggle('hidden', !optic || alpha <= 0);
    if (!optic || alpha <= 0) return;
    this.reflex.style.opacity = alpha.toFixed(2);
    const look = `${optic}:${color}`;
    if (look === this.reflexLook) return;
    this.reflexLook = look;
    this.reflex.innerHTML = reflexSvg(optic, color);
  }

  onOverlayClick(fn: () => void): void {
    this.overlay.addEventListener('click', fn);
    this.play.addEventListener('click', fn);
  }

  showOverlay(sub: string, button: string, enabled: boolean, started: boolean, warning = ''): void {
    const fresh = this.overlay.classList.contains('hidden');
    this.overlay.classList.remove('hidden');
    this.menu.setKind(!started, fresh);
    if (fresh) {
      this.menu.show('home');
      this.play.focus({ preventScroll: true });
    }
    setText(this.sub, sub);
    setText(this.play, button);
    this.play.disabled = !enabled;
    setText(this.warn, warning || this.stuck);
    this.escHint.classList.add('hidden');
    if (this.vote.root.parentElement !== this.cardBody) this.warn.after(this.vote.root);
  }

  hideOverlay(): void {
    this.overlay.classList.add('hidden');
    this.escHint.classList.remove('hidden');
    this.stuck = '';
    if (this.vote.root.parentElement !== this.leftCol) this.leftCol.append(this.vote.root);
  }

  overlayVisible(): boolean {
    return !this.overlay.classList.contains('hidden');
  }

  // The perks held, each with its icon, name and effect; nothing held draws nothing.
  setPerks(rows: Array<{ icon: string; name: string; text: string }>): void {
    const html = rows.map((r) => `<div>${r.icon}<b>${r.name}</b><span>${r.text}</span></div>`).join('');
    if (this.perks.dataset.key === html) return;
    this.perks.dataset.key = html;
    this.perks.innerHTML = html;
    this.perks.hidden = rows.length === 0;
  }

  setWho(listed: Array<{ name: string; bot: boolean; color: string; team?: number; me?: boolean }>): void {
    const rows = whoOrder(listed);
    const key = rows.map((r) => r.name + r.bot + (r.team ?? -1) + (r.me ? '*' : '')).join('|');
    if (this.who.dataset.key === key) return;
    this.who.dataset.key = key;
    this.who.textContent = '';
    if (rows.length === 0) {
      this.who.textContent = 'Waiting for the arena...';
      return;
    }
    for (const r of rows) {
      const d = el('div');
      const sw = r.team !== undefined && r.team >= 0 ? teamMark(r.team) : el('i');
      if (!sw.style.background) sw.style.background = r.color;
      d.append(sw, document.createTextNode(r.me ? `${r.name} (you)` : r.name));
      if (r.bot) d.appendChild(el('span', '', 'tag', 'BOT'));
      this.who.appendChild(d);
    }
  }

  fatalVisible(): boolean {
    return !this.fatalBox.classList.contains('hidden');
  }

  fatal(title: string, text: string): void {
    this.hideOverlay();
    this.fatalBox.classList.remove('hidden');
    this.fatalBox.textContent = '';
    const box = el('div');
    box.append(el('h2', '', '', title), el('p', '', '', text));
    this.fatalBox.appendChild(box);
  }

  setBanner(text: string | null): void {
    if (text === null) this.banner.classList.add('hidden');
    else {
      this.banner.classList.remove('hidden');
      setText(this.banner, text);
    }
  }

  // Health and ammo mean nothing until the player is on the map.
  setPlaced(on: boolean): void {
    this.vitals.classList.toggle('hidden', !on);
    this.ammo.classList.toggle('hidden', !on);
  }

  setHealth(hp: number, protect: boolean): void {
    setText(this.hpnum, String(Math.max(0, Math.round(hp))));
    this.hpbar.style.width = `${Math.max(0, Math.min(100, hp))}%`;
    this.hpbar.className = hp <= 30 ? 'low' : '';
    this.prot.classList.toggle('on', protect);
  }

  setAmmo(mag: number, reserve: number, name: string, reloadFrac: number): void {
    this.ammonum.textContent = '';
    // A blade has no ammo, which comes in as -1, and shows its name alone.
    this.ammo.classList.toggle('blade', mag < 0);
    if (mag >= 0) this.ammonum.append(document.createTextNode(String(mag)), Object.assign(el('small'), { textContent: ` / ${reserve}` }));
    setText(this.wname, name);
    this.rl.style.width = `${Math.round(reloadFrac * 100)}%`;
  }

  // A mode with no clock or kill limit takes the panel away.
  showMatch(on: boolean): void {
    this.clock.parentElement?.classList.toggle('hidden', !on);
  }

  // `lead` says who is ahead and where you are, as one line.
  setMatch(clockMs: number, lead: string, alone: boolean, goal: string): void {
    const s = Math.ceil(clockMs / 1000);
    setText(this.clock, `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`);
    setText(this.leadText, alone ? 'Waiting for another player' : lead);
    setText(this.goal, alone ? '' : `  -  ${goal}`);
  }

  addFeed(f: FeedEntry): void {
    const row = el('div', '', f.mine ? 'fi mine' : 'fi');
    row.append(document.createTextNode(f.killer), el('em', '', '', `${f.weapon === GRENADE_KILL ? (f.killerSlot === f.victimSlot ? 'BLEW THEMSELVES UP' : 'GRENADE') : f.head ? 'HEADSHOT' : 'ELIMINATED'}${f.weapon === SNIPER ? ` ${Math.round(f.metres)} m` : ''}`), document.createTextNode(f.victim));
    this.feed.appendChild(row);
    while (this.feed.children.length > 5) this.feed.removeChild(this.feed.firstChild!);
    window.setTimeout(() => row.remove(), 7000);
  }

  hitMarker(shape: HitShape, guess = false, power = 1): void {
    this.hits.show(shape, guess, power);
  }

  praise(title: string, how: string): void {
    this.medal.textContent = '';
    this.medal.append(el('b', '', '', title));
    if (how) this.medal.append(el('span', '', '', how));
    this.medal.className = '';
    // Reading the size restarts the animation.
    void this.medal.offsetWidth;
    this.medal.className = 'on';
    window.clearTimeout(this.medalTimer);
    this.medalTimer = window.setTimeout(() => (this.medal.className = ''), 1900);
  }

  // The crosshair opens with movement and fire, as wide as the shot may stray.
  // The gap is the real cone a shot can land in, drawn at the size it has on screen.
  setSpread(deg: number, fov: number): void {
    const rad = Math.PI / 180;
    const px = 3 + ((Math.tan(deg * rad) / Math.tan((fov * rad) / 2)) * window.innerHeight) / 2;
    this.gap += (px - this.gap) * 0.4;
    this.cross.style.setProperty('--gap', `${this.gap.toFixed(1)}px`);
  }

  private gap = 6;
  // The weapons of a ladder mode, so the scoreboard can name each player's.
  ladder: readonly number[] = [];

  // The screen's edge flushes red, harder and for longer the more it hurt.
  // The glow sits on the side the blow came from; with no direction it is the old all-round edge.
  damageFlash(dmg = 20, bearing?: number): void {
    this.vig.classList.add('on');
    this.vig.style.opacity = String(Math.min(1, 0.45 + dmg / 55));
    this.vig.style.background = bearing === undefined ? '' : flashGradient(bearing);
    window.clearTimeout(this.vigTimer);
    this.vigTimer = window.setTimeout(() => {
      this.vig.classList.remove('on');
      this.vig.style.opacity = '';
    }, 90 + Math.min(dmg, 60) * 3);
  }

  showNotice(text: string): void {
    setText(this.notice, text);
    this.notice.classList.add('on');
    window.clearTimeout(this.noticeTimer);
    this.noticeTimer = window.setTimeout(() => this.notice.classList.remove('on'), 2600);
  }

  setDeath(by: string | null, secs: number): void {
    if (by === null) {
      this.death.classList.add('hidden');
      return;
    }
    this.death.classList.remove('hidden');
    this.death.textContent = '';
    this.death.append(el('h2', '', '', 'Eliminated'), el('p', '', '', by ? `by ${by}. Respawning in ${secs}` : `Respawning in ${secs}`));
  }

  private table(rows: ScoreRow[], into: HTMLElement, scores: number[]): void {
    const t = el('table');
    const groups = teamGroups(rows, scores);
    const ladder = rows.some((r) => r.level >= 0);
    const head = el('tr');
    for (const h of ladder ? ['Player', 'Level', 'Weapon', 'Kills', 'Deaths'] : ['Player', 'Kills', 'Deaths']) head.appendChild(el('th', '', h === 'Weapon' ? 'gun' : '', h));
    t.appendChild(head);
    for (const g of groups ?? [{ team: -1, score: 0, rows }]) {
      if (g.team >= 0) t.appendChild(this.teamRow(g.team, g.score, ladder ? 5 : 3));
      for (const r of g.rows) t.appendChild(this.scoreRow(r, ladder));
    }
    into.textContent = '';
    into.appendChild(t);
  }

  private fitted(rows: ScoreRow[], most: number, headPx: number, scores: number[]): ScoreRow[] {
    return cutRows(rows, Math.min(most, rowsThatFit(window.innerWidth, window.innerHeight, headPx + (this.vote.root.classList.contains('hidden') ? 0 : VOTE_PX), teamGroups(rows, scores)?.length ?? 0)));
  }

  private teamRow(team: number, score: number, span: number): HTMLElement {
    const tr = el('tr', '', 'teamrow');
    const td = el('td');
    td.colSpan = span;
    td.append(teamMark(team), document.createTextNode(`${TEAM_DEFS[team].name} team`), el('b', '', '', String(score)));
    tr.appendChild(td);
    return tr;
  }

  private scoreRow(r: ScoreRow, ladder: boolean): HTMLElement {
    const tr = el('tr', '', r.me ? 'me' : '');
    const name = el('td', '', '', r.name);
    if (r.bot) name.appendChild(el('span', '', 'tag', 'BOT'));
    if (r.watching) name.appendChild(el('span', '', 'tag', 'JOINING'));
    if (r.queued) name.appendChild(el('span', '', 'tag', 'NEXT UP'));
    if (ladder) tr.append(name, el('td', '', '', `${r.level + 1}`), el('td', '', 'gun', ladderWeaponName(this.ladder, r.level)));
    else tr.append(name);
    tr.append(el('td', '', '', String(r.kills)), el('td', '', '', String(r.deaths)));
    return tr;
  }

  setScoreboard(rows: ScoreRow[], visible: boolean, scores: number[] = []): void {
    this.score.classList.toggle('hidden', !visible);
    if (visible) this.table(this.fitted(rows, 16, 0, scores), this.score, scores);
  }

  // `team` is the winning team's name in a team game; with none it is a draw there.
  setEnd(show: boolean, winner: string, rows: ScoreRow[], secs: number, scores: number[] = [], draw = false): void {
    this.end.classList.toggle('hidden', !show);
    if (!show) return;
    this.end.textContent = '';
    const body = el('div');
    this.end.append(el('h2', '', '', draw ? 'Draw' : winner ? `${winner} wins` : 'Round over'), el('p', '', '', `Next round in ${secs}`), body);
    this.table(this.fitted(rows, 14, 46, scores), body, scores);
  }

  setPerf(text: string, visible: boolean, stress: boolean): void {
    this.perfBox.classList.toggle('hidden', !visible);
    if (visible) {
      setText(this.perfText, text);
      this.stressBtn.textContent = stress ? 'Stress: on (F4)' : 'Stress: off (F4)';
      this.stressBtn.classList.toggle('on', stress);
    }
  }

  drawNames(items: Tag[], w: number, h: number): void {
    const c = this.ctx2d;
    if (!c) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (this.names.width !== Math.round(w * dpr) || this.names.height !== Math.round(h * dpr)) {
      this.names.width = Math.round(w * dpr);
      this.names.height = Math.round(h * dpr);
    }
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, w, h);
    c.font = '600 13px system-ui, sans-serif';
    c.textAlign = 'center';
    for (const it of items) {
      c.globalAlpha = it.alpha;
      const marked = it.team >= 0;
      const tw = c.measureText(it.text).width + 14 + (marked ? 16 : 0);
      c.fillStyle = 'rgba(8,10,20,.62)';
      c.fillRect(it.x - tw / 2, it.y - 20, tw, 18);
      c.fillStyle = it.bot ? '#b9c2e0' : '#ffffff';
      c.fillText(it.text, it.x + (marked ? 8 : 0), it.y - 6);
      if (marked) drawMark(c, it.x - tw / 2 + 10, it.y - 11, it.team!);
      if (it.hp >= 0) {
        c.fillStyle = 'rgba(255,255,255,.2)';
        c.fillRect(it.x - tw / 2, it.y - 1, tw, 3);
        c.fillStyle = it.hp > 30 ? '#58b4d8' : '#ff5a4d';
        c.fillRect(it.x - tw / 2, it.y - 1, (tw * it.hp) / 100, 3);
      }
    }
    c.globalAlpha = 1;
  }
}
