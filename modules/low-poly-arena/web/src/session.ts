import type { BallotMsg, Plan } from './ballot.ts';
import type { PeerInfo, Transport, WelcomeInfo } from '../../../../web-shared/src/net.ts';
import { BLADE, MELEE, SENTRY_GUN, SNIPER, STAB, WEAPONS } from './combat.ts';
import { BOTS_FILL, INTERP_DELAY_MS, MOVE_STEPS, SIM_DT, STATE_HZ } from './consts.ts';
import { Host } from './host.ts';
import { GRENADES_PER_LIFE, type GrenadeThrow } from './grenades.ts';
import { NadeField, type NadeHooks } from './nadefield.ts';
import { Track, type ViewEnt } from './interp.ts';
import { instanceOf, MAP_COUNT, navOf } from './maps.ts';
import { DEFAULT_KIT, validKit, type Kit } from './loadout.ts';
import { levelOf, MODE_BOMB, modeOf } from './modes.ts';
import { SQUARE_MAP } from './survival/layout.ts';
import { PINE_MAP } from './creek.ts';
import { TeamView } from './teamview.ts';
import type { BombFrame } from './bomb/pack.ts';
import { EMPTY_STREAKS, type StreakFrame, type StreakRec } from './streakwire.ts';
import type { NavNode } from './nav.ts';
import { SvMirror, type FoeView } from './survival/mirror.ts';
import { LocalPlayer, type PlayerInput } from './player.ts';
import { cleanName, wrapAngle } from './util.ts';
import { Limiter, newer, recToWire, Succession, type Offer } from './succession.ts';
import {
  encode, PINE_REV, SQUARE_REV, BOMB_REV, GRENADE_SHIFT, throwClaimToWire, type ThrowRec, FLAG_ALIVE, FLAG_PLAYING, FLAG_WATCH, FLAG_CROUCH, FLAG_GROUND, FLAG_QUEUE, FLAG_RELOAD, FLAG_SCOPE, parseCmd, parseRoster, parseState, parseWorld, claimToWire, sameVersion, parseRecs,
  type EntRec, type GameEvent, type RosterMsg, type ShotClaim, type ShotRec, type WorldMsg,
} from './wire.ts';
import type { World } from './world.ts';

const MOVE_DT = SIM_DT / MOVE_STEPS;
const KIT_RESEND_MS = 3000;
const VERSION_NOTICE_MS = 8000;
// After this long with an old page as host, people have moved on and the run stays lost.
const KEEP_MS = 180000;

export interface SessionFx extends NadeHooks {
  shot?(rec: ShotRec, mine: boolean): void;
  hitMarker?(head: boolean, kill: boolean, info: HitInfo): void;
  hurt?(bearing: number, dmg: number): void;
  killFeed?(entry: FeedEntry): void;
  // A killstreak reward was called in (0), shot down (1), picked up (2) or ran out (3); `mine` when it is yours or you took it.
  streak?(kind: number, phase: number, who: string, mine: boolean): void;
  pickup?(kind: number): void;
  round?(phase: number, winner: string, mine: boolean): void;
  died?(): void;
  respawned?(): void;
  fired?(): void;
  // The quick strike left, whatever the weapon in hand.
  meleed?(): void;
  reloadStarted?(): void;
  reloadCut?(): void;
  landed?(force: number): void;
  jumped?(): void;
  slid?(): void;
  climbed?(): void;
  dry?(): void;
  notice?(text: string): void;
  mapChanged?(world: World): void;
  pinPulled?(): void;
  zipped?(how: 'on' | 'jump' | 'drop' | 'end'): void;
}

// Who was hit, as the host reported it: a foe of the survival mode, a player whose armour took part of it, or a player's sentry.
// `dmg` is what the hit took off, and `left` what the host last said the victim had.
export interface HitInfo { victim: number; foe: boolean; armored: boolean; post?: boolean; dmg?: number; left?: number }

export interface FeedEntry { killer: string; victim: string; killerSlot: number; victimSlot: number; weapon: number; head: boolean; mine: boolean; at: number; metres: number; bot: boolean }
export interface ScoreRow { team: number; level: number; slot: number; name: string; bot: boolean; watching: boolean; queued: boolean; kills: number; deaths: number; me: boolean }

export interface SessionOptions {
  transport: Transport;
  fx?: SessionFx;
  rnd?: () => number;
  // The bot setting when this page opens a fresh room.
  bots?: number;
}

export class Session {
  readonly me = new LocalPlayer();
  readonly peers = new Map<string, string>();
  private readonly members = new Map<string, string | undefined>();
  readonly feed: FeedEntry[] = [];
  time = 0;
  selfId = '';
  hostPeer = '';
  host: Host | null = null;
  mySlot = -1;
  hp = 100;
  protect = false;
  stress = false;
  // The vote on what to play next, and when this page heard of it.
  ballot: BallotMsg | null = null;
  ballotAt = 0;
  bots: number;
  // Bot difficulty: 0 easy, 1 normal, 2 hard.
  level = 1;
  mode = 0;
  world: World = instanceOf(0);
  // What the survival mode has told this page.
  readonly sv = new SvMirror();
  readonly teams = new TeamView();
  // What a mode of rounds last told this page, and when.
  rounds: BombFrame | null = null;
  roundsAt = 0;
  // The weapons this player wants; they are held from the next spawn.
  kit: Kit = [...DEFAULT_KIT];
  camo = 0;
  private camoSentAt = -1e9;
  visible = true;
  private claim: Succession | null = null;
  private claims = 0;
  private previousHost = '';
  private reportPending = false;
  private rosterRaw: unknown = null;
  // The last co-op run a host that knows the Square reported, kept in case a page that does not become host and wipes it.
  private keep: { roster: RosterMsg; at: number } | null = null;
  private oldToldAt = -1e9;
  private readonly askLimit = new Limiter(3, 1);
  private kitSentAt = -1e9;
  queued = false;
  playing = false;
  watching = true;
  pickupMask = 0xffffffff;
  match = { phase: 0, clockMs: 300000, round: 1, at: 0 };
  hostGeneration = 0;
  // Who won the round that just ended, as the host named them.
  roundWinner = '';
  // The round ended with nobody ahead, outside the team and co-op modes.
  roundDraw = false;
  streaks: StreakFrame = EMPTY_STREAKS;
  streaksAt = 0;
  private streaksBefore: StreakFrame = EMPTY_STREAKS;
  private readonly tracks = new Map<number, Track>();
  private roster: RosterMsg | null = null;
  private rosterAt = 0;
  private readonly roles = new Map<number, { kind: number; ref: string }>();
  private offset: number | null = null;
  private acc = 0;
  private moves = 0;
  // The host's time that was last drawn, which is what a shot is aimed at.
  private shownAt = 0;
  private stateAcc = 0;
  private stateN = 0;
  private useHeld = false;
  // A press shorter than the gap between two messages still goes out with the next one.
  private useTapped = false;
  // Set while the use key would only buy what this page already has.
  useIdle = false;
  // The target takes one press and not a hold: a price, a lever, the next wave.
  useOnce = false;
  private useSpent = false;
  private pendingShots: ShotClaim[] = [];
  private pendingThrows: GrenadeThrow[] = [];
  readonly nades = new NadeField();
  private lastRecs = new Map<number, EntRec>();
  private readonly fx: SessionFx;
  private readonly rnd: () => number;

  constructor(private readonly opts: SessionOptions) {
    this.fx = opts.fx ?? {};
    this.rnd = opts.rnd ?? Math.random;
    this.bots = opts.bots ?? BOTS_FILL;
  }

  get isHost(): boolean {
    return this.host !== null;
  }

  onWelcome(w: WelcomeInfo): void {
    this.selfId = w.you;
    this.peers.clear();
    this.members.clear();
    for (const p of w.peers) this.remember(p);
    if (w.host === this.selfId && this.host && w.peers.some((p) => p.id !== this.selfId)) this.askAgain(this.host);
    else this.setHost(w.host);
    this.reconcile(w.peers);
    this.reportVisible();
  }

  // A host whose line dropped and came back may have been replaced and replaced again: it asks like a newcomer, keeping what it has.
  private askAgain(host: Host): void {
    this.retire(host, true);
    this.host = null;
    this.hostPeer = this.selfId;
    this.hostGeneration++;
    this.becomeHost();
  }

  // Whoever joined or left while this page's own line was down is settled from the relay's list.
  private reconcile(peers: PeerInfo[]): void {
    const here = new Set(peers.map((p) => p.id));
    for (const id of [...this.peers.keys()]) if (!here.has(id)) this.peers.delete(id);
    this.claim?.dropMissing(here);
    const host = this.host;
    if (!host) return;
    for (const e of host.humans()) if (!here.has(e.peer)) host.removeHuman(e.peer);
    for (const p of peers) {
      if (host.byPeer(p.id)) continue;
      host.seats.note(p.id, p.member);
      host.addHuman(p.id, cleanName(p.name));
    }
  }

  // Every page tells the host whether anybody is looking: a hidden page counts as away.
  setVisible(v: boolean): void {
    this.visible = v;
    this.reportVisible();
  }

  private reportVisible(): void {
    if (!this.selfId) return;
    const cmd = { c: 'vis' as const, v: this.visible ? 1 as const : 0 as const };
    if (this.host) this.host.handleCmd(this.selfId, cmd);
    else if (this.claim === null) this.opts.transport.send('host', encode({ t: 'c', ...cmd }));
  }

  onJoin(p: PeerInfo): void {
    this.remember(p);
    this.host?.seats.note(p.id, p.member);
    this.host?.addHuman(p.id, cleanName(p.name));
  }

  private remember(p: PeerInfo): void {
    this.peers.set(p.id, cleanName(p.name));
    this.members.set(p.id, p.member);
  }

  onLeave(id: string): void {
    this.peers.delete(id);
    this.members.delete(id);
    this.claim?.leave(id);
    this.host?.removeHuman(id);
  }

  onHost(id: string): void {
    this.setHost(id);
  }

  private setHost(id: string): void {
    const changed = id !== this.hostPeer;
    if (changed) this.previousHost = this.hostPeer;
    this.hostPeer = id;
    if (!changed && (this.host !== null || this.claim !== null) === (id === this.selfId)) return;
    this.hostGeneration++;
    this.offset = null;
    for (const t of this.tracks.values()) t.samples = [];
    this.sv.rebase();
    this.kitSentAt = -1e9;
    this.camoSentAt = -1e9;
    this.claim = null;
    this.reportPending = true;
    if (id === this.selfId) {
      this.becomeHost();
    } else if (this.host) {
      this.retire(this.host);
      this.host = null;
    }
    this.reportVisible();
  }

  // A host that hands over keeps its last game, so it can answer the next host's question.
  private retire(host: Host, force = false): void {
    const raw: unknown = JSON.parse(host.buildRoster());
    const r = parseRoster(raw);
    if (!r || (!force && !newer(r, this.roster ?? undefined))) return;
    this.roster = r;
    this.rosterRaw = raw;
    this.rosterAt = this.time;
    for (const rec of host.records()) this.lastRecs.set(rec.slot, rec);
  }

  // Somebody who becomes host asks the others for their game first and takes the newest; nothing is published or accepted until then.
  private becomeHost(): void {
    const others = [...this.peers.keys()].filter((id) => id !== this.selfId);
    // The frames are newer than the roster, which only goes out once a second.
    const last = this.roster?.ts ? { ...this.roster, ts: [...this.teams.scores] } : this.roster;
    const own: Offer | null = last ? { roster: last, recs: [...this.lastRecs.values()] } : null;
    const claim = new Succession((Date.now() + ++this.claims) & 0xffffff, others, own, this.time, this.previousHost);
    this.claim = claim;
    if (others.length === 0) {
      this.finishClaim(claim);
      return;
    }
    this.opts.transport.send('all', encode({ t: 'q', n: claim.nonce }));
  }

  private stepClaim(): void {
    const claim = this.claim;
    if (claim?.done(this.time)) this.finishClaim(claim);
  }

  private finishClaim(claim: Succession): void {
    this.claim = null;
    claim.resolve();
    const host = new Host(this.world, { rnd: this.rnd, bots: this.bots, level: this.level });
    host.epoch = claim.epoch();
    this.host = host;
    for (const [id, member] of this.members) host.seats.note(id, member);
    const fresh = this.keep !== null && this.time - this.keep.at < KEEP_MS;
    const kept = fresh && claim.best?.roster.nh !== 1 ? this.keep : null;
    const best = kept ? { roster: { ...kept.roster, ep: claim.best?.roster.ep ?? kept.roster.ep }, recs: [] as EntRec[] } : claim.best;
    if (best) {
      if (kept) host.epoch = Math.min((best.roster.ep ?? 0) + 1, 0xffffff);
      const recs = kept ? new Map<number, EntRec>() : claim.fromSelf ? this.lastRecs : new Map<number, EntRec>(best.recs.map((r) => [r.slot, r]));
      const age = kept ? this.time - kept.at : claim.fromSelf ? this.time - this.rosterAt : this.time - claim.startedAt;
      host.adopt(best.roster, recs, this.peers, age, this.streaks, this.sv.lastFoes());
    } else for (const [id, name] of this.peers) host.addHuman(id, name);
    host.adoptNades(this.nades.inFlight(this.time));
    this.fx.notice?.(best ? 'You are the host now' : '');
    this.reportVisible();
  }

  private answerQuery(to: string, n: number): void {
    const send = (d: object): void => void this.opts.transport.send(to, encode({ t: 'a', n, ...d }));
    const raw: unknown = this.host ? JSON.parse(this.host.buildRoster(false)) : this.rosterRaw;
    if (!raw) return send({});
    const recs = this.host ? this.host.records() : [...this.lastRecs.values()];
    send({ e: recs.map(recToWire) });
    send({ r: raw });
  }

  private onAnswer(from: string, d: Record<string, unknown>): void {
    const claim = this.claim;
    if (!claim || d.n !== claim.nonce || !claim.expects(from)) return;
    const recs = d.e === undefined ? null : parseRecs(d.e);
    if (recs) claim.holdRecs(from, recs);
    if (recs && d.r === undefined) return;
    // A night on other streets cannot be carried on here, so it counts as no answer.
    claim.answer(from, d.r === undefined || !sameVersion(d.r) ? undefined : parseRoster(d.r) ?? undefined);
    this.stepClaim();
  }

  // One bad frame from a peer must never stop the loop that reads the rest.
  onMsg(from: string, d: unknown): void {
    try {
      this.handleMsg(from, d);
    } catch {
      // dropped: the next frame repairs the state
    }
  }

  private handleMsg(from: string, d: unknown): void {
    if (typeof d !== 'object' || d === null) return;
    const t = (d as { t?: unknown }).t;
    if (from !== this.selfId && t === 'q' && typeof (d as { n?: unknown }).n === 'number' && this.askLimit.take(from, performance.now())) this.answerQuery(from, (d as { n: number }).n);
    else if (from !== this.selfId && t === 'a') this.onAnswer(from, d as Record<string, unknown>);
    if (from === this.hostPeer && from !== this.selfId) {
      if (t === 'w') {
        const w = parseWorld(d);
        if (w) this.applyWorld(w);
      } else if (t === 'r') {
        // Another layout under the same names would put this page's walls where the host has none.
        if (!sameVersion(d)) return this.wrongVersion();
        const r = parseRoster(d);
        if (r) this.applyRoster(r, d);
      }
    }
    if (this.host && from !== this.selfId) {
      if (t === 's') {
        const s = this.host.admit(from, 'state') ? parseState(d) : null;
        if (s) this.host.handleState(from, s);
      } else if (t === 'c') {
        const c = this.host.admit(from, 'cmd') ? parseCmd(d) : null;
        if (c) this.host.handleCmd(from, c);
      }
    }
  }

  // Applied at once for somebody alone in the room; with company the host ignores it, see `suggest`.
  setOption(c: 'map' | 'bots' | 'mode' | 'level', v: number): void {
    if (this.host) this.host.handleCmd(this.selfId, { c, v });
    else this.opts.transport.send('host', encode({ t: 'c', c, v }));
  }

  // Puts an idea for the next match to everyone.
  suggest(plan: Plan): void {
    if (this.host) this.host.handleCmd(this.selfId, { c: 'suggest', plan });
    else this.opts.transport.send('host', encode({ t: 'c', c: 'suggest', v: [plan.mode, plan.map, plan.bots, plan.level] }));
  }

  vote(id: number, yes: boolean): void {
    if (this.host) this.host.handleCmd(this.selfId, { c: 'vote', id, yes });
    else this.opts.transport.send('host', encode({ t: 'c', c: 'vote', id, v: yes ? 1 : 0 }));
  }

  private useMap(id: number): void {
    this.world = instanceOf(id);
    this.sv.reset();
    this.rounds = null;
    this.tracks.clear();
    this.lastRecs.clear();
    this.pendingShots = [];
    this.pendingThrows = [];
    this.nades.clear();
    this.me.reloadScale = 1;
    this.me.equip(this.world.loadout);
    this.fx.mapChanged?.(this.world);
  }

  // A new mode may hand out weapons or ammo differently, so the player starts over under it.
  private useMode(mode: number): void {
    this.mode = mode;
    this.rounds = null;
    this.me.infiniteAmmo = modeOf(mode).infiniteAmmo === true;
    this.me.equip(this.world.loadout);
  }

  get usesKits(): boolean {
    return modeOf(this.mode).kits === true && !this.world.duel;
  }

  setKit(kit: Kit): void {
    if (kit[0] === this.kit[0] && kit[1] === this.kit[1]) return;
    this.kit = [kit[0], kit[1]];
    this.sendKit();
  }

  setCamo(id: number): void {
    if (id === this.camo) return;
    this.camo = id;
    this.sendCamo();
  }

  // The camo of whoever holds a slot, from the roster the host sent.
  camoOf(slot: number): number {
    if (slot === this.mySlot) return this.camo;
    const at = this.roster?.s.findIndex((e) => e.slot === slot) ?? -1;
    return at < 0 ? 0 : this.roster?.cm?.[at] ?? 0;
  }

  private sendCamo(): void {
    this.camoSentAt = this.time;
    const cmd = { c: 'camo' as const, v: this.camo };
    if (this.host) this.host.handleCmd(this.selfId, cmd);
    else this.opts.transport.send('host', encode({ t: 'c', ...cmd }));
  }

  private versionToldAt = -1e9;

  private wrongVersion(): void {
    if (this.time - this.versionToldAt < VERSION_NOTICE_MS) return;
    this.versionToldAt = this.time;
    this.fx.notice?.('Players here have different versions of the game. Everyone should close it and open it again.');
  }

  // Sent again every few seconds, so a host that has just taken over hears it too.
  private sendKit(): void {
    this.kitSentAt = this.time;
    const [a, b] = this.me.loadout;
    const held = this.me.alive && validKit(a, b) ? { h: [a, b] as Kit } : {};
    const cmd = { c: 'kit' as const, p: this.kit[0], s: this.kit[1], ...held };
    if (this.host) this.host.handleCmd(this.selfId, cmd);
    else this.opts.transport.send('host', encode({ t: 'c', ...cmd }));
  }

  // Asks the host for an item off the buy menu; the host checks the money and the moment.
  buy(item: number): void {
    if (this.host) this.host.handleCmd(this.selfId, { c: 'buy', v: item });
    else this.opts.transport.send('host', encode({ t: 'c', c: 'buy', v: item }));
  }

  // Calls in a killstreak reward; the host checks it is earned.
  useStreak(kind: number): void {
    if (this.host) this.host.handleCmd(this.selfId, { c: 'streak', v: kind });
    else this.opts.transport.send('host', encode({ t: 'c', c: 'streak', v: kind }));
  }

  mine(): StreakRec | undefined {
    return this.streaks.ks.find((k) => k.slot === this.mySlot);
  }

  // The weapon's place on the mode's ladder, counted from 1, or 0 when the mode has none.
  myLevel(): number {
    return this.me.placed ? levelOf(modeOf(this.mode), this.me.weapon) + 1 : 0;
  }

  setStress(on: boolean): void {
    if (this.host) this.host.handleCmd(this.selfId, { c: 'stress', v: on ? 1 : 0 });
    else this.opts.transport.send('host', encode({ t: 'c', c: 'stress', v: on ? 1 : 0 }));
  }

  // A press that came in a frame too short to move in, kept for the next one.
  private late: PlayerInput | null = null;
  private pickPending = 0;

  update(dtSec: number, now: PlayerInput): void {
    const p = this.late;
    const input = p ? { ...now, jump: now.jump || p.jump, zip: now.zip || p.zip, reload: now.reload || p.reload, melee: now.melee || p.melee, weapon: now.weapon >= 0 ? now.weapon : p.weapon } : now;
    const pressed = input.use === true;
    // Held through a moment in which it was not sent, the key would count as pressed again and buy a second time.
    this.useSpent = pressed && (this.useSpent || this.useIdle);
    this.useHeld = pressed && !this.useIdle && !(this.useSpent && this.useOnce);
    if (this.useHeld) this.useTapped = true;
    if (input.pick) this.pickPending = input.pick;
    this.acc += Math.min(dtSec, 0.1);
    let steps = 0;
    while (this.acc >= MOVE_DT && steps < 8 * MOVE_STEPS) {
      this.acc -= MOVE_DT;
      steps++;
      this.moveStep(input);
      if (++this.moves % MOVE_STEPS === 0) this.fixedStep();
    }
    this.late = steps === 0 ? input : null;
    if (steps === 8 * MOVE_STEPS) this.acc = 0;
    this.nades.step(this.time, this.fx);
  }

  alpha(): number {
    return this.acc / MOVE_DT;
  }

  private moveStep(input: PlayerInput): void {
    this.time += MOVE_DT * 1000;
    const res = this.me.step(this.world, input, this.time, MOVE_DT, this.rnd, Math.max(0, Math.round(this.shownAt)));
    if (res.fired) this.fx.fired?.();
    if (res.meleed) this.fx.meleed?.();
    if (res.reloadStarted) this.fx.reloadStarted?.();
    if (res.reloadCut) this.fx.reloadCut?.();
    if (res.landed > 0) this.fx.landed?.(res.landed);
    if (res.jumped) this.fx.jumped?.();
    if (res.slid) this.fx.slid?.();
    if (res.climbed) this.fx.climbed?.();
    if (res.dry) this.fx.dry?.();
    if (res.pinned) this.fx.pinPulled?.();
    if (res.zip) this.fx.zipped?.(res.zip.attached ? 'on' : res.zip.left ?? 'end');
    if (res.threw) {
      this.pendingThrows.push(res.threw);
      this.nades.add(this.world, this.mySlot, res.threw, this.time, true, this.fx);
    }
    for (const s of res.shots) {
      this.pendingShots.push(s);
      this.fx.shot?.({ slot: this.mySlot, w: s.w, o: s.o, yaw: s.yaw, pitch: s.pitch, seed: s.seed }, true);
    }
  }

  private fixedStep(): void {
    this.stepClaim();
    this.host?.step(SIM_DT);
    if (this.usesKits && this.time - this.kitSentAt > KIT_RESEND_MS && this.selfId) this.sendKit();
    if (this.camo > 0 && this.time - this.camoSentAt > KIT_RESEND_MS && this.selfId) this.sendCamo();
    this.stateAcc += SIM_DT;
    if (this.stateAcc >= 1 / STATE_HZ - 1e-9) {
      this.stateAcc = 0;
      this.sendState();
      this.flushHost();
    }
  }

  // A host about to hand over sends its freshest roster and world so the next host continues from them.
  flushForYield(): void {
    const host = this.host;
    if (!host) return;
    const roster = host.buildRoster();
    this.opts.transport.send('all', roster);
    this.onMsgSelf(roster);
    for (const frame of host.buildSnapshot()) {
      this.opts.transport.send('all', frame);
      this.onMsgSelf(frame);
    }
  }

  // After a long time hidden the clocks are far apart: drop the offset estimate and never replay the gap.
  resync(): void {
    this.acc = 0;
    this.offset = null;
    for (const t of this.tracks.values()) t.samples = [];
    this.sv.rebase();
  }

  private flushHost(): void {
    const host = this.host;
    if (!host || !host.snapshotDue()) return;
    if (host.rosterDue()) {
      const roster = host.buildRoster();
      this.opts.transport.send('all', roster);
      this.onMsgSelf(roster);
    }
    for (const frame of host.buildSnapshot()) {
      this.opts.transport.send('all', frame);
      this.onMsgSelf(frame);
    }
  }

  private onMsgSelf(frame: string): void {
    const d: unknown = JSON.parse(frame);
    const t = (d as { t: string }).t;
    if (t === 'w') {
      const w = parseWorld(d);
      if (w) this.applyWorld(w);
    } else if (t === 'r') {
      const r = parseRoster(d);
      if (r) this.applyRoster(r, d);
    }
  }

  private sendState(): void {
    const me = this.me;
    const flags = (me.alive ? FLAG_ALIVE : 0) | (me.body.crouch ? FLAG_CROUCH : 0) | (me.body.onGround ? FLAG_GROUND : 0) | (me.reloading ? FLAG_RELOAD : 0) | (this.playing ? FLAG_PLAYING : 0)
      | (me.weapon === SNIPER && me.aim > 0.5 ? FLAG_SCOPE : 0);
    const msg = {
      t: 's', n: ++this.stateN & 0xffffff,
      p: [Math.round(me.body.x * 100), Math.round(me.body.y * 100), Math.round(me.body.z * 100), Math.round(wrapAngle(me.yaw) * 1000), Math.round(me.pitch * 1000)],
      f: flags, w: me.weapon, rc: me.rc,
      ...(this.pendingShots.length ? { sh: this.pendingShots.splice(0, 6).map(claimToWire) } : {}),
      ...(this.pendingThrows.length ? { g: this.pendingThrows.splice(0, 2).map(throwClaimToWire) } : {}),
      sq: SQUARE_REV, bz: BOMB_REV, mk: MAP_COUNT, pr: PINE_REV, rl: me.reloads,
      ...(me.rope.active ? { z: 1 } : {}),
      ...(this.useTapped || this.useHeld || this.pickPending ? { v: (this.useTapped || this.useHeld ? 1 : 0) | (this.pickPending << 1) } : {}),
    };
    this.useTapped = false;
    this.pickPending = 0;
    if (this.host) {
      const parsed = parseState(msg);
      if (parsed) this.host.handleState(this.selfId, parsed);
    } else {
      this.opts.transport.send('host', encode(msg));
    }
  }

  private applyRoster(r: RosterMsg, raw: unknown): void {
    this.rosterRaw = raw;
    if (this.reportPending && this.hostPeer !== this.selfId) {
      this.reportPending = false;
      this.reportVisible();
    }
    if (r.o[0] !== this.world.id) this.useMap(r.o[0]);
    this.bots = r.o[1];
    this.level = r.dl ?? 1;
    if (r.o[2] !== this.mode) this.useMode(r.o[2]);
    this.roster = r;
    this.rosterAt = this.time;
    this.rememberRun(r);
    this.roles.clear();
    for (const e of r.s) this.roles.set(e.slot, { kind: e.kind, ref: e.ref });
    this.teams.onRoster(r);
    this.ballot = r.bl ?? null;
    this.ballotAt = this.time;
    this.mySlot = r.s.find((e) => e.kind === 0 && e.ref === this.selfId)?.slot ?? -1;
    for (const slot of [...this.tracks.keys()]) if (!this.roles.has(slot)) this.tracks.delete(slot);
    this.stress = r.x === 1;
    this.match.phase = r.m[0];
    if (r.m[0] === 1 && r.rw !== undefined) this.showRoundWinner(r.rw, true);
  }

  private rememberRun(r: RosterMsg): void {
    // An old page can host any other map itself, so only a run on the Square is worth keeping for it.
    if (r.nh === 1) this.keep = r.sv !== undefined && r.o[0] === SQUARE_MAP && modeOf(r.o[2]).coop ? { roster: r, at: this.time } : null;
    if (r.ol === 1 && r.o[0] !== SQUARE_MAP && modeOf(r.o[2]).coop && this.time - this.oldToldAt > VERSION_NOTICE_MS) {
      this.oldToldAt = this.time;
      this.fx.notice?.('Long Night is on Frostline Station because someone here has an older copy of the game. They need to reload the page to play Tramway Square.');
    }
    if (r.oj === 1 && r.o[2] === MODE_BOMB && this.time - this.oldToldAt > VERSION_NOTICE_MS) {
      this.oldToldAt = this.time;
      this.fx.notice?.('The next 5v5 match moves to Quarry Gate because someone here has an older copy of the game. They need to reload the page to play Kestrel Junction.');
    }
    if (r.op === 1 && this.time - this.oldToldAt > VERSION_NOTICE_MS) {
      this.oldToldAt = this.time;
      this.fx.notice?.(r.o[0] === PINE_MAP
        ? 'The next round moves to Arena because someone here has an older copy of the game. They need to reload the page to play Pine Ridge.'
        : 'Pine Ridge cannot be played while someone here has an older copy of the game. They need to reload the page first.');
    }
  }

  private showRoundWinner(slot: number, ended: boolean): void {
    this.roundWinner = slot >= 0 ? this.nameOf(slot) : '';
    this.roundDraw = ended && slot < 0 && !modeOf(this.mode).coop;
  }

  nameOf(slot: number): string {
    const role = this.roles.get(slot);
    if (!role) return '?';
    if (role.kind !== 0) return cleanName(role.ref, 16);
    const name = this.peers.get(role.ref) ?? 'Player';
    // Two people with one name are told apart by the order of their seats.
    const same = [...this.roles].filter(([, r]) => r.kind === 0 && (this.peers.get(r.ref) ?? 'Player') === name).map(([s]) => s).sort((a, b) => a - b);
    return same.length > 1 && same.indexOf(slot) > 0 ? `${name} (${same.indexOf(slot) + 1})` : name;
  }

  private applyWorld(w: WorldMsg): void {
    this.teams.onWorld(w);
    const sample = this.time - w.T;
    this.offset = this.offset === null || sample < this.offset ? sample : this.offset + (sample - this.offset) * 0.01;
    for (const rec of w.e) {
      this.lastRecs.set(rec.slot, rec);
      const track = this.tracks.get(rec.slot);
      if (track) track.push(w.T, rec);
      else {
        const t = new Track(rec);
        t.push(w.T, rec);
        this.tracks.set(rec.slot, t);
      }
      if (rec.slot === this.mySlot) this.applyMine(rec);
    }
    if (w.rf) {
      this.rounds = w.rf;
      this.roundsAt = this.time;
    }
    if (w.z) {
      this.sv.apply(w.T, w.z);
      this.world.live?.apply(w.z.doors, w.z.boards);
      this.sv.syncMe(this.me, this.mySlot);
    }
    this.pickupMask = w.pk;
    this.match = { phase: w.m[0], clockMs: w.m[1], round: w.m[2], at: this.time };
    if (w.part === 0) {
      this.streaksBefore = this.streaks;
      this.streaks = w.streaks;
      this.streaksAt = this.time;
      for (const s of w.sh) this.onShotRec(s);
      for (const g of w.gr ?? []) this.onThrowRec(g);
      this.applyEvents(w.ev);
    }
  }

  // The host's word on a throw. This page's own throw is already flying, so the echo of it is dropped.
  private onThrowRec(r: ThrowRec): void {
    const mine = r.slot === this.mySlot;
    if (mine) this.nades.confirm(r.th.n);
    const start = r.t + (this.offset ?? 0) + INTERP_DELAY_MS;
    this.nades.add(this.world, r.slot, r.th, start, mine, this.fx);
  }

  private onShotRec(s: ShotRec): void {
    const t = this.tracks.get(s.slot);
    if (t) {
      t.lastShotAt = this.time;
      if (s.w === MELEE || s.w === BLADE || s.w === STAB) t.swung(this.time);
    }
    if (s.slot !== this.mySlot || s.w === SENTRY_GUN) this.fx.shot?.(s, false);
  }

  private applyMine(rec: EntRec): void {
    const me = this.me;
    const alive = (rec.flags & FLAG_ALIVE) !== 0;
    this.watching = (rec.flags & FLAG_WATCH) !== 0;
    this.queued = (rec.flags & FLAG_QUEUE) !== 0;
    if (this.queued) {
      me.alive = false;
      me.placed = false;
    }
    if (this.watching || this.queued) return;
    this.hp = rec.hp;
    const shielded = this.protect;
    this.protect = (rec.flags & 8) !== 0;
    if (!me.placed || rec.rc !== me.rc) {
      const revive = !me.alive;
      me.place(rec.x / 100, rec.y / 100, rec.z / 100, rec.yaw / 1000, rec.rc);
      if (revive || !alive) me.refill();
      // A correction of the host's mid-life is not a spawn, so it keeps what is in hand. A new round is one, for the living too.
      if (this.usesKits && alive && (revive || (this.protect && !shielded))) {
        me.arm([...this.kit]);
        this.kitSentAt = -1e9;
      }
    }
    me.hand.sync((rec.flags >> GRENADE_SHIFT) & 3);
    if (modeOf(this.mode).fixedLoadout && rec.w !== me.weapon) me.give(rec.w);
    if (alive && !me.alive) {
      me.alive = true;
      this.fx.respawned?.();
    } else if (!alive && me.alive) {
      me.alive = false;
      this.fx.died?.();
    }
  }

  // Armour that stood on either side of the hit counts, since the hit may be what used it up.
  private armorBefore(slot: number): boolean {
    const armor = (f: StreakFrame): number => f.ks.find((k) => k.slot === slot)?.armor ?? 0;
    return armor(this.streaksBefore) > 0 || armor(this.streaks) > 0;
  }

  private apart(a: number, b: number): number {
    const p = this.tracks.get(a)?.rec;
    const q = this.tracks.get(b)?.rec;
    return p && q ? Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) / 100 : 0;
  }

  private applyEvents(events: GameEvent[]): void {
    for (const e of events) {
      if (e.k === 'kill') {
        const entry = { killer: this.nameOf(e.killer), victim: this.nameOf(e.victim), killerSlot: e.killer, victimSlot: e.victim, weapon: e.w, head: e.head, mine: e.killer === this.mySlot || e.victim === this.mySlot, at: this.time, metres: this.apart(e.killer, e.victim), bot: this.roles.get(e.victim)?.kind === 1 };
        this.feed.push(entry);
        while (this.feed.length > 6) this.feed.shift();
        this.fx.killFeed?.(entry);
      } else if (e.k === 'hit' && e.shooter === this.mySlot) {
        const kill = e.kill === true || events.some((k) => k.k === 'kill' && k.victim === e.victim && k.killer === this.mySlot);
        this.fx.hitMarker?.(e.head, kill, { victim: e.victim, foe: e.victim === e.shooter, armored: !e.post && this.armorBefore(e.victim), dmg: e.dmg, ...(e.post ? { post: true } : e.victim === e.shooter ? {} : { left: this.tracks.get(e.victim)?.rec.hp }) });
      } else if (e.k === 'hurt' && e.victim === this.mySlot) {
        const dx = e.ox / 100 - this.me.body.x;
        const dz = e.oz / 100 - this.me.body.z;
        this.fx.hurt?.(Math.atan2(-dx, -dz) - this.me.yaw, e.dmg);
      } else if (e.k === 'pickup' && e.slot === this.mySlot) {
        const kind = this.world.pickups[e.idx]?.kind ?? 0;
        if (kind === 1) for (let i = 0; i < WEAPONS.length; i++) this.me.reserve[i] = WEAPONS[i].reserve;
        if (kind === 1) this.me.hand.count = GRENADES_PER_LIFE;
        this.fx.pickup?.(kind);
      } else if (e.k === 'streak') {
        if (e.phase === 2 && e.slot === this.mySlot) this.me.refill();
        this.fx.streak?.(e.kind, e.phase, this.nameOf(e.slot), e.slot === this.mySlot);
      } else if (e.k === 'round') {
        this.showRoundWinner(e.winner, e.phase === 1);
        this.fx.round?.(e.phase, this.roundWinner, this.teams.won(this.mySlot) ?? e.winner === this.mySlot);
      }
    }
  }

  renderHostTime(): number {
    return this.time - (this.offset ?? 0) - INTERP_DELAY_MS;
  }

  views(): ViewEnt[] {
    const t = this.renderHostTime();
    this.shownAt = t;
    const out: ViewEnt[] = [];
    for (const [slot, track] of this.tracks) {
      if (slot === this.mySlot) continue;
      const v = track.view(t, this.nameOf(slot));
      if (v) out.push(v);
    }
    return out;
  }

  // The foes of the survival mode at the moment the other players are drawn.
  foes(): FoeView[] {
    return this.sv.views(this.shownAt);
  }

  scoreboard(): ScoreRow[] {
    const rows: ScoreRow[] = [];
    for (const [slot, track] of this.tracks) {
      const out = (track.rec.flags & (FLAG_WATCH | FLAG_QUEUE)) !== 0;
      rows.push({ team: this.teams.teamOf(slot), level: out ? -1 : levelOf(modeOf(this.mode), track.rec.w), slot, name: this.nameOf(slot), bot: this.roles.get(slot)?.kind === 1, watching: (track.rec.flags & FLAG_WATCH) !== 0, queued: (track.rec.flags & FLAG_QUEUE) !== 0, kills: track.rec.kills, deaths: track.rec.deaths, me: slot === this.mySlot });
    }
    return rows.sort((a, b) => b.level - a.level || b.kills - a.kills || a.deaths - b.deaths || a.slot - b.slot);
  }

  clockLeftMs(): number {
    return Math.max(0, this.match.clockMs - (this.time - this.match.at));
  }

  ready(): boolean {
    return this.mySlot >= 0 && this.me.placed;
  }

  humanCount(): number {
    return this.roster ? this.roster.s.filter((e) => e.kind === 0).length : this.peers.size;
  }

  botCount(): number {
    return this.roster ? this.roster.s.filter((e) => e.kind === 1).length : 0;
  }

  getNavForAi(): NavNode[] {
    return navOf(this.world.id);
  }
}
