import { BUFFS } from './buffs.ts';
import { KIND_BOSS, ST_DYING } from './foes.ts';
import { CSS, DETAIL_MS, POP_MS } from './hudcss.ts';
import { clearZones, declutter, downLine, facing, turnTo, type Box } from './hudlayout.ts';
import { marksOf, MARK_POOL, tornWindows } from './hudmarks.ts';
import { Hints } from './hints.ts';
import { heldPerks, perkIcon } from './icons.ts';
import { UPGRADES, bossName, exitName, exitPlaceName, placeName } from './layout.ts';
import type { Prompt, SvMirror } from './mirror.ts';
import { PHASE_ON, PHASE_OVER, PHASE_PREP, type SvFrame, type SvPlayer } from './pack.ts';
import { clock } from './nights.ts';
import { SPECIAL_BLACKOUT, SPECIAL_NAMES, SPECIAL_RUSH, SPECIAL_WHITEOUT, WIN_WAVE } from './waves.ts';

const el = (cls: string, parent?: HTMLElement, slot = ''): HTMLDivElement => {
  const d = document.createElement('div');
  d.className = cls;
  if (slot) d.dataset.slot = slot;
  parent?.appendChild(d);
  return d;
};

export interface HudFeed {
  mirror: SvMirror;
  slot: number;
  name: (slot: number) => string;
  where: (slot: number) => { x: number; y: number; z: number } | null;
  project: (x: number, y: number, z: number) => { x: number; y: number; visible: boolean };
  prompt: Prompt | null;
  summaryLeftSec: number;
  // True while the player uses a controller, whose arrows pick a reward.
  pad: boolean;
  // Where the camera looks, so a prompt can wait until its target is in front.
  yaw: number;
  // The line for somebody who is out and watching a teammate, or null.
  watch: string | null;
  // Tab is held: show the numbers.
  detail: boolean;
}

// Where the parts that share the screen with the rest of the game go.
export interface HudSlots { top: HTMLElement; team: HTMLElement; corner: HTMLElement }

const KEY_PICKS = ['1', '2', '3'];
const PAD_PICKS = ['Up', 'Left', 'Right'];
const hex = (n: number): string => `#${n.toString(16).padStart(6, '0')}`;

// Names come from other people, and these lines are set as HTML.
const plain = (s: string): string => s.replace(/[&<>"']/g, (c) => `&#${c.codePointAt(0)};`);

// What the team is trying to do, in a few words; shown on Tab and for a moment when the wave changes.
export function goalOf(z: SvFrame, me: SvPlayer | undefined): string {
  if (me && me.offer.length > 0) return 'Pick a reward';
  if (z.exit === 1) return `Everyone to the ${exitName()} pad`;
  if (z.wave >= WIN_WAVE) return `Endless night. The ${exitName()} waits at the ${exitPlaceName()}`;
  return `Reach wave ${WIN_WAVE}, then the ${exitName()}`;
}



// The survival screen: wave line, boss, status, the team, points, the reward strip, the prompt, labels in the world, and the end of the run.
export class SurvivalHud {
  private readonly root: HTMLDivElement;
  private readonly wave: HTMLDivElement;
  private readonly boss: HTMLDivElement;
  private readonly status: HTMLDivElement;
  private readonly detail: HTMLDivElement;
  private readonly team: HTMLDivElement;
  private readonly pts: HTMLDivElement;
  private readonly pops: HTMLDivElement;
  private readonly prompt: HTMLDivElement;
  private readonly world: HTMLDivElement;
  private readonly edges: HTMLDivElement[];
  private readonly over: HTMLDivElement;
  private readonly mood: HTMLDivElement;
  private readonly marks: HTMLDivElement[] = [];
  private readonly mine: HTMLElement[];
  private readonly hints = new Hints();
  private last = new Map<string, string>();
  private base = new Map<number, { kills: number; repairs: number; revives: number }>();
  private baseWave = -1;
  private changeKey = '';
  private detailUntil = 0;

  constructor(slots: HudSlots) {
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);
    this.root = el('sv');
    this.root.hidden = true;
    this.mood = el('mood', this.root);
    this.wave = el('svt-wave', slots.top, 'wave');
    this.boss = el('svt-boss', slots.top, 'boss');
    this.status = el('svt-status', slots.top, 'status');
    this.detail = el('svt-detail', slots.top, 'detail');
    this.team = el('svt-team', slots.team, 'team');
    this.pts = el('svt-pts', slots.corner, 'points');
    slots.corner.prepend(this.pts);
    this.mine = [this.wave, this.boss, this.status, this.detail, this.team, this.pts];
    this.pops = el('pops', this.root);
    this.pops.dataset.layer = 'pop';
    this.prompt = el('svt-prompt', this.root, 'prompt');
    this.world = el('', this.root);
    this.world.dataset.layer = 'world';
    for (let i = 0; i < MARK_POOL; i++) this.marks.push(el('tag', this.world));
    this.edges = [el('edge left', this.world), el('edge right', this.world)];
    this.over = el('over', this.root);
    this.over.dataset.layer = 'over';
    document.body.appendChild(this.root);
  }

  hide(): void {
    this.root.hidden = true;
    for (const n of [...this.mine, this.prompt]) n.style.display = 'none';
  }

  private text(key: string, node: HTMLElement, html: string): void {
    if (this.last.get(key) === html) return;
    this.last.set(key, html);
    node.innerHTML = html;
  }

  private shown(node: HTMLElement, on: boolean): void {
    node.style.display = on ? '' : 'none';
  }

  update(f: HudFeed): void {
    const z = f.mirror.frame;
    if (!z) {
      this.hide();
      return;
    }
    this.root.hidden = false;
    const me = f.mirror.players.get(f.slot);
    const over = z.phase === PHASE_OVER;
    const now = performance.now();
    this.noteChange(z, now);
    const showMore = f.detail || now < this.detailUntil;
    this.mood.className = `mood${z.phase === PHASE_PREP ? '' : z.special === SPECIAL_WHITEOUT ? ' white' : z.special === SPECIAL_BLACKOUT ? ' black' : z.special === SPECIAL_RUSH ? ' rush' : ''}`;
    this.showWave(z);
    this.showBoss(z.foes);
    this.showStatus(over ? 0 : me?.st ?? 0, me?.rem ?? 0, f.watch);
    this.showDetail(z, me, showMore);
    this.showPoints(me);
    this.showTeam(f, z, showMore);
    this.showPrompt(f, me);
    this.showMarks(f, z, me, over);
    this.showOver(f, z, over);
  }

  // The extra lines come up for a moment whenever the wave or its phase changes.
  private noteChange(z: SvFrame, now: number): void {
    const key = `${z.wave}.${z.phase}`;
    if (key === this.changeKey) return;
    this.changeKey = key;
    this.detailUntil = now + DETAIL_MS;
  }

  // A short line that floats up from the middle of the screen and goes: points earned, armour broken.
  pop(text: string, color: number): void {
    const p = el('pop', this.pops);
    p.textContent = text;
    p.style.color = hex(color);
    window.setTimeout(() => p.remove(), POP_MS);
  }

  // The announcement banners are cut: the wave line, the team list and the story lines say it.
  banner(_title: string, _sub: string, _color: number): void {}

  private showWave(z: SvFrame): void {
    this.shown(this.wave, true);
    if (z.phase === PHASE_PREP && z.breakMs > 0) {
      const total = z.wave === 0 ? 30000 : 18000;
      const head = z.wave === 0 ? 'Get ready' : `Wave ${z.wave} cleared`;
      this.text('wave', this.wave, `<b>${head}</b> <i>- next wave in ${Math.ceil(z.breakMs / 1000)}</i><div class="bar"><div style="width:${Math.min(100, Math.round((z.breakMs / total) * 100))}%"></div></div>`);
      return;
    }
    const tag = z.special > 0 ? ` - ${SPECIAL_NAMES[z.special]}` : '';
    this.text('wave', this.wave, `<b>Wave ${z.wave}</b> <i>${z.wave > WIN_WAVE ? '' : `/ ${WIN_WAVE} `}- ${z.left} left${tag}</i>`);
  }

  private showBoss(foes: Array<{ kind: number; state: number; hp: number }>): void {
    const boss = foes.find((f) => f.kind === KIND_BOSS && f.state !== ST_DYING);
    this.shown(this.boss, boss !== undefined);
    if (boss) this.text('boss', this.boss, `${bossName().toUpperCase()}<div><div style="width:${Math.round((boss.hp / 15) * 100)}%"></div><i style="left:33%"></i><i style="left:66%"></i></div>`);
  }

  private showStatus(st: number, rem: number, watch: string | null): void {
    const hint = st === 1 ? this.hints.once('down', 'Crawl, shoot, wait for a hand') : '';
    this.shown(this.status, st !== 0 || watch !== null);
    this.status.className = `svt-status${watch !== null ? ' watch' : ''}`;
    if (watch !== null) this.text('status', this.status, plain(watch));
    else if (st !== 0) this.text('status', this.status, st === 1 ? `${downLine(st, rem)}<div class="bar"><div style="width:${Math.round((rem / 45) * 100)}%"></div></div>${hint ? `<small>${hint}</small>` : ''}` : downLine(st, rem));
  }

  private showDetail(z: SvFrame, me: SvPlayer | undefined, on: boolean): void {
    this.shown(this.detail, on);
    if (!on) return;
    const buffs = z.buffs.map((b) => `${BUFFS[b.type].name} ${b.sec}`).join(', ');
    const cards = '';
    const lives = '';
    const first = z.wave === 0 && z.phase === PHASE_PREP ? this.hints.once('prep', 'Buy at the walls, then hold the windows') : '';
    const time = z.time > 0 ? clock(z.time) : '';
    const rows = [first, time, [lives, cards, buffs].filter(Boolean).join(' - ')].filter(Boolean);
    this.text('detail', this.detail, rows.map((r) => `<div>${plain(r)}</div>`).join(''));
  }

  private showPoints(me: SvPlayer | undefined): void {
    this.shown(this.pts, true);
    const perks = me ? heldPerks(me.upg, me.lives).map((i) => perkIcon(i) + (i === 4 && me.lives > 1 ? `<small>${me.lives}</small>` : '')).join('') : '';
    this.text('pts', this.pts, `<b>${me?.points ?? 0}</b><i>points</i>${perks ? `<div class="perks">${perks}</div>` : ''}`);
  }

  private trackWave(z: SvFrame): void {
    if (z.phase !== PHASE_ON || this.baseWave === z.wave) return;
    this.baseWave = z.wave;
    this.base = new Map(z.players.map((p) => [p.slot, { kills: p.kills, repairs: p.repairs, revives: p.revives }]));
  }

  private showTeam(f: HudFeed, z: SvFrame, more: boolean): void {
    this.trackWave(z);
    const many = z.players.length > 1;
    this.shown(this.team, many);
    if (!many) return;
    const rows = z.players.map((p) => {
      const state = p.st === 1 ? `Down ${p.rem}` : p.st === 2 ? 'Out' : '';
      const num = more ? `<small>${p.points} - ${p.kills} kills</small>` : '';
      return `<div class="${p.st === 1 ? 'dn' : p.st === 2 ? 'out' : ''}${p.slot === f.slot ? ' me' : ''}"><span>${plain(f.name(p.slot))}</span><span>${state}${num}</span></div>`;
    });
    this.text('team', this.team, rows.join(''));
  }

  private showPrompt(f: HudFeed, me: SvPlayer | undefined): void {
    const p = f.prompt;
    const here = f.where(f.slot);
    const show = p !== null && !p.idle && here !== null && facing(f.yaw, here, p.at);
    this.shown(this.prompt, show);
    if (!show || !p) return;
    this.prompt.className = `svt-prompt${p.ok ? '' : ' no'}`;
    const bar = p.progress > 0 ? `<div class="bar"><div style="width:${Math.round(p.progress * 100)}%"></div></div>` : '';
    const price = p.price === null ? '' : `<b>${p.price}</b>`;
    const icon = p.perk >= 0 ? perkIcon(p.perk, 16) : '';
    this.text('prompt', this.prompt, `${p.key.startsWith('Hold ') ? 'Hold ' : ''}<kbd>${p.key.replace('Hold ', '')}</kbd>${icon}${plain(p.action)}${price}${p.why ? `<small>${/^[0-9]+ more points$/.test(p.why) ? 'need ' : ''}${plain(p.why)}</small>` : ''}${bar}`);
  }

  private showMarks(f: HudFeed, z: SvFrame, me: SvPlayer | undefined, over: boolean): void {
    const here = f.where(f.slot);
    const list = over || !me || !here ? [] : marksOf({ frame: z, me, slot: f.slot, at: here, name: f.name, where: f.where });
    const spots = this.marks.map((_, i) => {
      const s = list[i] ? f.project(list[i].x, list[i].y, list[i].z) : null;
      return s?.visible ? s : null;
    });
    const mid = { x: globalThis.innerWidth / 2, y: globalThis.innerHeight / 2 };
    const looking = (i: number): boolean => list[i]?.cls === 'torn' && spots[i] !== null && Math.hypot(spots[i]!.x - mid.x, spots[i]!.y - mid.y) < globalThis.innerHeight * 0.3;
    const wanted = spots.map((s, i) => (looking(i) ? null : s));
    const shown = declutter(wanted, [...clearZones(globalThis.innerWidth, globalThis.innerHeight), ...this.panelZones()]);
    this.marks.forEach((node, i) => {
      const m = list[i];
      const s = wanted[i];
      node.style.display = shown[i] ? '' : 'none';
      if (!m || !s || !shown[i]) return;
      node.style.left = `${s.x}px`;
      node.style.top = `${s.y}px`;
      node.className = `tag ${m.cls}`;
      this.text(`mk${i}`, node, m.html);
    });
    this.showEdges(f, z, over || !me ? null : here);
  }

  // A window being torn open behind the player gets an arrow at the edge of the screen.
  private showEdges(f: HudFeed, z: SvFrame, here: { x: number; z: number } | null): void {
    const behind = here ? tornWindows(z, here).filter((o) => !f.project(o.x, 2.9, o.z).visible) : [];
    const turn = behind[0] && here ? turnTo(f.yaw, here, behind[0]) : 0;
    this.edges[0].style.display = behind.length > 0 && turn > 0 ? '' : 'none';
    this.edges[1].style.display = behind.length > 0 && turn <= 0 ? '' : 'none';
  }

  // Everything else on the screen that a world label must not sit under.
  private panelZones(): Box[] {
    return [...this.mine, this.prompt, document.getElementById('vitals'), document.getElementById('ammo')].flatMap((n) => {
      if (!n || n.style.display === 'none') return [];
      const r = n.getBoundingClientRect();
      return r.width > 0 ? [{ x0: r.left, x1: r.right, y0: r.top, y1: r.bottom }] : [];
    });
  }

  private showOver(f: HudFeed, z: SvFrame, over: boolean): void {
    this.over.style.display = over ? '' : 'none';
    if (!over) return;
    const rows = [...z.players].sort((a, b) => b.kills - a.kills);
    const best = rows[0]?.slot;
    const body = rows.map((p) => `<tr${p.slot === best ? ' class="best"' : ''}><td>${plain(f.name(p.slot))}</td><td>${p.kills}</td><td>${Math.round(p.dmg)}</td><td>${p.revives}</td><td>${p.repairs}</td><td>${p.downs}</td><td>${p.points}</td></tr>`).join('');
    const title = z.won ? 'YOU MADE IT OUT' : `THE NIGHT TOOK THE ${placeName().toUpperCase()}`;
    const line = z.won ? `Out on wave ${Math.max(1, z.wave)}` : `Wave ${Math.max(1, z.wave)}${z.wave > WIN_WAVE ? '' : ` of ${WIN_WAVE}`}`;
    const took = z.time > 0 ? ` in ${clock(z.time)}` : '';
    this.text('over', this.over, `<h1 class="${z.won ? 'win' : ''}">${title}</h1><p>${line}${took}</p><table><tr><th>PLAYER</th><th>KILLS</th><th>DAMAGE</th><th>REVIVES</th><th>REPAIRS</th><th>DOWNED</th><th>POINTS</th></tr>${body}</table><p class="next">New run in ${f.summaryLeftSec} s</p>`);
  }
}
