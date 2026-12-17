import { Board } from './board.ts';
import { MODES } from '../modes.ts';
import { SNIPER } from '../combat.ts';
import { GRENADE_KILL } from '../grenades.ts';
import { MAP_LABELS, worldOf } from '../maps.ts';
import { RANGES, type Settings } from '../prefs.ts';
import type { FeedEntry, ScoreRow } from '../session.ts';
import { CSS } from './styles.ts';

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

const CONTROLS: Array<[string, string]> = [
  ['W A S D', 'Move'],
  ['Mouse', 'Look and fire'],
  ['Right button', 'Aim or scope'],
  ['Shift', 'Sprint'],
  ['Space', 'Jump, and climb ledges'],
  ['Ctrl or C', 'Crouch, or slide from a sprint'],
  ['1  2  Wheel', 'Weapon, or scope zoom'],
  ['R', 'Reload'],
  ['G', 'Grenade: hold to cook, let go to throw'],
  ['X', 'Grab or let go of a zipline'],
  ['V', 'Use: repair, revive, buy'],
  ['Tab', 'Scoreboard'],
  ['F3', 'Performance readout'],
  ['F4', 'Stress test'],
  ['Esc', 'Pause'],
];

const BOT_LABELS = ['Off', 'Only when you are alone', 'Fill empty spots'];

export class Ui {
  readonly root = el('div', 'app');
  readonly canvas = el('canvas');
  readonly names = el('canvas', 'names');
  private readonly cross = el('div', 'cross');
  private readonly scope = el('div', 'scope', 'hidden');
  private readonly zoomTag = el('span');
  private mapSelect: HTMLSelectElement | null = null;
  readonly board = new Board();
  private modeSelect: HTMLSelectElement | null = null;
  private botSelect: HTMLSelectElement | null = null;
  private readonly hitm = el('div', 'hitm');
  private readonly vig = el('div', 'vig');
  private readonly prot = el('div', 'prot');
  private readonly dmg = el('div', 'dmg');
  private readonly vitals = el('div', 'vitals', 'panel');
  private readonly ammo = el('div', 'ammo', 'panel');
  private readonly hpnum = el('div', 'hpnum');
  private readonly hpbar = el('div');
  private readonly ammonum = el('div', 'ammonum');
  private readonly wname = el('div', 'wname');
  private readonly rl = el('div');
  private readonly clock = el('div', 'clock');
  private readonly lead = el('div', 'lead');
  private readonly feed = el('div', 'feed');
  private readonly notice = el('div', 'notice', 'panel');
  private readonly death = el('div', 'death', 'panel hidden');
  private readonly medal = el('div', 'medal');
  private medalTimer = 0;
  private readonly banner = el('div', 'banner', 'hidden');
  private readonly score = el('div', 'score', 'panel hidden');
  private readonly end = el('div', 'end', 'panel hidden');
  private readonly overlay = el('div', 'overlay');
  private readonly sub = el('div', 'sub');
  readonly play = el('button', 'play', '', 'Click to play');
  private readonly who = el('div', 'who');
  private readonly warn = el('div', 'warn');
  private readonly fatalBox = el('div', 'fatal', 'hidden');
  readonly perfBox = el('div', 'perf', 'panel hidden');
  readonly stressBtn = el('button', '', '', 'Stress: off');
  private readonly perfText = el('span');
  private hitTimer = 0;
  private vigTimer = 0;
  private noticeTimer = 0;
  private readonly hud = el('div', '', 'hud');
  // Room for extra HUD parts that sit under the menu.
  readonly extras = el('div');
  private readonly ctx2d: CanvasRenderingContext2D | null;

  constructor(parent: HTMLElement, readonly settings: Settings, theme: string, onSettings: () => void, private readonly onOption: (c: 'map' | 'bots' | 'mode', v: number) => void) {
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);
    if (theme === 'light') document.documentElement.classList.add('light');
    parent.appendChild(this.root);
    this.root.append(this.canvas, this.names, this.hud);
    this.ctx2d = this.names.getContext('2d');
    this.cross.append(el('i'), el('i'), el('i'), el('i'));
    this.hitm.append(el('i'), el('i'), el('i'), el('i'));
    const vitals = this.vitals;
    vitals.append(this.hpnum, Object.assign(el('div', '', 'bar'), {}), el('span'));
    const bar = vitals.querySelector('.bar') as HTMLElement;
    bar.appendChild(this.hpbar);
    const ammo = this.ammo;
    const rlWrap = el('div', 'rl');
    rlWrap.appendChild(this.rl);
    ammo.append(this.wname, this.ammonum, rlWrap);
    const match = el('div', 'match', 'panel');
    match.append(this.clock, this.lead);
    this.scope.append(el('i'), el('i'), this.zoomTag);
    this.hud.append(this.scope, this.vig, this.prot, this.cross, this.hitm, this.dmg, vitals, ammo, match, this.feed, this.notice, this.death, this.medal, this.banner, this.score, this.end);
    this.hud.append(this.extras);
    this.buildOverlay(onSettings);
    this.hud.append(this.overlay, this.fatalBox, this.perfBox);
    this.perfBox.append(this.perfText, document.createElement('br'), this.stressBtn);
    this.hpnum.textContent = '100';
    this.setAmmo(30, 150, 'VX-7 Rifle', 0);
  }

  private buildOverlay(onSettings: () => void): void {
    const card = el('div', 'card', 'panel');
    const h1 = el('h1', '', '', 'Low Poly ');
    h1.appendChild(el('span', '', '', 'Arena'));
    const cols = el('div', '', 'cols');
    const left = el('div');
    left.appendChild(el('h3', '', '', 'Controls'));
    const keys = el('div', '', 'keys');
    for (const [k, v] of CONTROLS) {
      const kb = el('kbd', '', '', k);
      keys.append(kb, el('span', '', '', v));
    }
    left.appendChild(keys);
    const right = el('div');
    right.appendChild(el('h3', '', '', 'Match'));
    const match = el('div', 'matchset');
    this.mapSelect = this.select(match, 'Map', MAP_LABELS, 0, (v) => this.onOption('map', v));
    this.modeSelect = this.select(match, 'Mode', MODES.map((m) => m.label), 0, (v) => this.onOption('mode', v));
    this.botSelect = this.select(match, 'Bots', BOT_LABELS, 1, (v) => this.onOption('bots', v));
    match.appendChild(el('p', '', 'hint', 'These apply to everyone in the game.'));
    right.append(match, el('h3', '', '', 'Players'), this.who);
    const sets = el('div');
    sets.appendChild(el('h3', '', '', 'Settings'));
    this.slider(sets, 'Sensitivity', 0.05, 'sens', onSettings);
    this.slider(sets, 'Scope sens.', 0.05, 'zoomSens', onSettings);
    this.slider(sets, 'Field of view', 1, 'fov', onSettings);
    this.slider(sets, 'Volume', 0.01, 'volume', onSettings);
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
    cols.append(left, right, sets);
    card.append(h1, this.sub, this.play, this.warn, cols, this.board.box);
    card.addEventListener('click', (e) => e.stopPropagation());
    this.overlay.appendChild(card);
  }

  qualitySelect: HTMLSelectElement | null = null;
  private adaptiveSelect: HTMLSelectElement | null = null;
  private readonly sliders: Array<() => void> = [];

  // Shows settings that changed underneath the controls.
  syncSettings(qualityPicked: boolean): void {
    for (const show of this.sliders) show();
    if (this.qualitySelect) this.qualitySelect.value = String(this.settings.quality);
    if (this.adaptiveSelect) this.adaptiveSelect.value = this.settings.adaptive ? '1' : '0';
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
    return key === 'fov' ? `${Math.round(v)}` : key === 'volume' || key === 'motion' ? `${Math.round(v * 100)}%` : v.toFixed(2);
  }

  private select(parent: HTMLElement, label: string, options: string[], value: number, onPick: (v: number) => void): HTMLSelectElement {
    const row = el('label', '', 'set');
    const sel = el('select');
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

  setMatchOptions(map: number, mode: number, bots: number, enabled: boolean): void {
    for (const [sel, v] of [[this.mapSelect, map], [this.modeSelect, mode], [this.botSelect, bots]] as const) {
      if (!sel) continue;
      sel.disabled = !enabled;
      if (document.activeElement !== sel && sel.value !== String(v)) sel.value = String(v);
    }
    const duel = worldOf(map).duel;
    this.modeSelect?.querySelectorAll('option').forEach((o, i) => (o.disabled = duel && MODES[i].noDuel === true));
  }

  setScope(on: boolean, zoom: number, hideCross: boolean): void {
    this.scope.classList.toggle('hidden', !on);
    this.cross.classList.toggle('hidden', hideCross);
    if (on) setText(this.zoomTag, `${zoom}x`);
  }

  onOverlayClick(fn: () => void): void {
    this.overlay.addEventListener('click', fn);
    this.play.addEventListener('click', fn);
  }

  showOverlay(sub: string, button: string, enabled: boolean, warning = ''): void {
    this.overlay.classList.remove('hidden');
    setText(this.sub, sub);
    setText(this.play, button);
    this.play.disabled = !enabled;
    setText(this.warn, warning);
  }

  hideOverlay(): void {
    this.overlay.classList.add('hidden');
  }

  overlayVisible(): boolean {
    return !this.overlay.classList.contains('hidden');
  }

  setWho(rows: Array<{ name: string; bot: boolean; color: string }>): void {
    const key = rows.map((r) => r.name + r.bot).join('|');
    if (this.who.dataset.key === key) return;
    this.who.dataset.key = key;
    this.who.textContent = '';
    if (rows.length === 0) {
      this.who.textContent = 'Waiting for the arena...';
      return;
    }
    for (const r of rows) {
      const d = el('div');
      const sw = el('i');
      sw.style.background = r.color;
      d.append(sw, document.createTextNode(r.name));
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
    this.ammo.classList.toggle('low', (mag >= 0 && mag <= 1) || (mag <= 8 && name.startsWith('VX')));
    this.ammonum.textContent = '';
    // A blade has no ammo, which comes in as -1.
    if (mag < 0) this.ammonum.append(document.createTextNode('-'));
    else this.ammonum.append(document.createTextNode(String(mag)), Object.assign(el('small'), { textContent: ` / ${reserve}` }));
    setText(this.wname, name);
    this.rl.style.width = `${Math.round(reloadFrac * 100)}%`;
  }

  // A mode with no clock or kill limit takes the panel away.
  showMatch(on: boolean): void {
    this.clock.parentElement?.classList.toggle('hidden', !on);
  }

  setMatch(clockMs: number, leader: string, myKills: number, limit: number, alone: boolean, goal = `first to ${limit}`): void {
    const s = Math.ceil(clockMs / 1000);
    setText(this.clock, `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`);
    if (alone) setText(this.lead, 'Waiting for another player');
    else setText(this.lead, `${leader}  -  you ${myKills}  -  ${goal}`);
  }

  addFeed(f: FeedEntry): void {
    const row = el('div', '', f.mine ? 'fi mine' : 'fi');
    row.append(document.createTextNode(f.killer), el('em', '', '', `${f.weapon === GRENADE_KILL ? (f.killerSlot === f.victimSlot ? 'BLEW THEMSELVES UP' : 'GRENADE') : f.head ? 'HEADSHOT' : 'ELIMINATED'}${f.weapon === SNIPER ? ` ${Math.round(f.metres)} m` : ''}`), document.createTextNode(f.victim));
    this.feed.appendChild(row);
    while (this.feed.children.length > 5) this.feed.removeChild(this.feed.firstChild!);
    window.setTimeout(() => row.remove(), 7000);
  }

  hitMarker(head: boolean, kill: boolean): void {
    this.hitm.className = `on${head ? ' head' : ''}${kill ? ' kill' : ''}`;
    window.clearTimeout(this.hitTimer);
    this.hitTimer = window.setTimeout(() => (this.hitm.className = ''), 70);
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

  damageFlash(bearing: number): void {
    this.vig.classList.add('on');
    window.clearTimeout(this.vigTimer);
    this.vigTimer = window.setTimeout(() => this.vig.classList.remove('on'), 80);
    const b = el('b');
    b.style.transform = `rotate(${(-bearing * 180) / Math.PI}deg)`;
    this.dmg.appendChild(b);
    window.setTimeout(() => b.remove(), 900);
    while (this.dmg.children.length > 4) this.dmg.removeChild(this.dmg.firstChild!);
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

  private table(rows: ScoreRow[], into: HTMLElement): void {
    const t = el('table');
    const head = el('tr');
    const ladder = rows.some((r) => r.level >= 0);
    for (const h of ladder ? ['Player', 'Weapon', 'Kills', 'Deaths'] : ['Player', 'Kills', 'Deaths']) head.appendChild(el('th', '', '', h));
    t.appendChild(head);
    for (const r of rows) {
      const tr = el('tr', '', r.me ? 'me' : '');
      const name = el('td', '', '', r.name);
      if (r.bot) name.appendChild(el('span', '', 'tag', 'BOT'));
      if (r.watching) name.appendChild(el('span', '', 'tag', 'JOINING'));
      if (r.queued) name.appendChild(el('span', '', 'tag', 'NEXT UP'));
      if (ladder) tr.append(name, el('td', '', '', `${r.level + 1}`));
      else tr.append(name);
      tr.append(el('td', '', '', String(r.kills)), el('td', '', '', String(r.deaths)));
      t.appendChild(tr);
    }
    into.textContent = '';
    into.appendChild(t);
  }

  setScoreboard(rows: ScoreRow[], visible: boolean): void {
    this.score.classList.toggle('hidden', !visible);
    if (visible) this.table(rows.slice(0, 16), this.score);
  }

  setEnd(show: boolean, winner: string, rows: ScoreRow[], secs: number): void {
    this.end.classList.toggle('hidden', !show);
    if (!show) return;
    this.end.textContent = '';
    const body = el('div');
    this.end.append(el('h2', '', '', winner ? `${winner} wins` : 'Round over'), el('p', '', '', `Next round in ${secs}`), body);
    this.table(rows.slice(0, 12), body);
  }

  setPerf(text: string, visible: boolean, stress: boolean): void {
    this.perfBox.classList.toggle('hidden', !visible);
    if (visible) {
      setText(this.perfText, text);
      this.stressBtn.textContent = stress ? 'Stress: on (F4)' : 'Stress: off (F4)';
      this.stressBtn.classList.toggle('on', stress);
    }
  }

  drawNames(items: Array<{ x: number; y: number; text: string; hp: number; bot: boolean }>, w: number, h: number): void {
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
      const tw = c.measureText(it.text).width + 14;
      c.fillStyle = 'rgba(8,10,20,.62)';
      c.fillRect(it.x - tw / 2, it.y - 20, tw, 18);
      c.fillStyle = it.bot ? '#b9c2e0' : '#ffffff';
      c.fillText(it.text, it.x, it.y - 6);
      c.fillStyle = 'rgba(255,255,255,.2)';
      c.fillRect(it.x - tw / 2, it.y - 1, tw, 3);
      c.fillStyle = it.hp > 30 ? '#3fe0c0' : '#ff5a4d';
      c.fillRect(it.x - tw / 2, it.y - 1, (tw * it.hp) / 100, 3);
    }
  }
}
