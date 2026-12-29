import '../../../../web-shared/src/hostvisible.js';
import { Vector3 } from 'three';
import { Audio3, type Spot } from './audio.ts';
import { HUSH, lineOfSight, looseness, MARKSMAN, reloadFor, STAB, pelletDirs, raycastWorld, SENTRY_GUN, SHOT_ANGLE, SHOTGUN, SNIPER, strikeDirs, WEAPONS } from './combat.ts';
import { CamoControl } from './camocontrol.ts';
import { isWhatsNewOpen, startWhatsNew } from '../../../../web-shared/src/whatsnew.ts';
import { Career } from './career.ts';
import { NightWatch } from './survival/nights.ts';
import { cleanKit, DEFAULT_KIT, type Kit } from './loadout.ts';
import { HitFeel } from './hitfeel.ts';
import { HIT_GAIN, THWACK_GAIN } from './sound/mix.ts';
import { modeOf } from './modes.ts';
import { TEAM_DEFS, TEAM_LIMIT } from './teamdefs.ts';
import { BombCharge } from './render/bombcharge.ts';
import { Props } from './render/props.ts';
import { REWARD_NAMES } from './streaks.ts';
import { StreakHud } from './ui/streakhud.ts';
import { cleanSettings, type Settings } from './prefs.ts';
import { createSettingsSync, netStorage } from '../../../../web-shared/src/settingssync.ts';
import { watchVisibility } from './presence.ts';
import { BOTS_ALONE, BYE_TEXT, INTERP_DELAY_MS } from './consts.ts';
import { HeadMotion, type BodyNews } from './motion.ts';
import { creekZ, surfaceAt, type Surface } from './surfaces.ts';
import { air } from './render/surface.ts';
import { aimFriction } from './gamepad.ts';
import { Input } from './input.ts';
import type { TouchPad } from './touch/pad.ts';
import { attachTouch } from './touch/wire.ts';
import { Net, type NetStatus, type Transport } from '../../../../web-shared/src/net.ts';
import { NET_CONFIG } from './netconfig.ts';
import { Perf } from './perf.ts';
import type { PlayerInput } from './player.ts';
import { QUALITY, Renderer3D } from './render/scene3d.ts';
import { Session, type ScoreRow, type SessionFx } from './session.ts';
import { GearHud, type Threat } from './ui/gearhud.ts';
import { LUNGE_SEEK } from './melee.ts';
import { swingTrace, traceRay, muzzleStart, tracerStart, type Trace, type TraceScene } from './shottrace.ts';
import { Feedback } from './ui/feedback.ts';
import { DamageArcs, DamageNumbers, KillLine } from './ui/hitextras.ts';
import { LadderHud, LadderWatch } from './ui/ladderhud.ts';
import { NameTags, reachPx, type TagCandidate } from './ui/nametags.ts';
import { Ui } from './ui/ui.ts';
import { BLAST_R, FUSE_MS } from './grenades.ts';
import { ZipRide } from './zipline.ts';
import { dirFrom } from './util.ts';
import { Spectator, watchLine } from './spectate.ts';
import { heldPerks, perkIcon } from './survival/icons.ts';
import { STATIONS, UPGRADES } from './survival/layout.ts';
import { clamp } from '../../../../web-shared/src/util.ts';
import { groundAt } from './world.ts';
import { DEG_PER_COUNT, horizontalToVertical, zoomedFov, zoomLookScale } from './view.ts';
import { MAP_LABELS } from './maps.ts';
import { defOf } from './mapkit/registry.ts';
import type { ViewEnt } from './interp.ts';
import type { ShotRec } from './wire.ts';
import { SurvivalClient } from './survival/client.ts';
import { BombClient } from './bomb/client.ts';
import { SPECS } from './weapons/specs.ts';
import { opticColor, reflexAlpha } from './ui/reticle.ts';

interface Params { ticket: string; socket: string; theme: string; solo: boolean; test: boolean }

function readParams(): Params {
  let raw = '';
  try {
    raw = location.hash.slice(1);
  } catch {
    raw = '';
  }
  const q = new URLSearchParams(raw);
  try {
    history.replaceState(null, '', location.pathname + location.search);
  } catch {
    // The page may not be allowed to rewrite its URL; the fragment then stays.
  }
  const socket = q.get('s') ?? '';
  return {
    ticket: (q.get('t') ?? '').slice(0, 512),
    socket: /^wss?:\/\//.test(socket) ? socket.slice(0, 1024) : '',
    theme: q.get('theme') === 'light' ? 'light' : 'dark',
    solo: q.get('solo') === '1',
    test: q.get('test') === '1',
  };
}

function hasWebGl(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') ?? c.getContext('webgl'));
  } catch {
    return false;
  }
}

const params = readParams();
const settings: Settings = { sens: 3, zoomSens: 1, touchSens: 1, fov: 105, volume: 0.7, ambience: 0.5, motion: 1, quality: 2, adaptive: true, primary: DEFAULT_KIT[0], secondary: DEFAULT_KIT[1], damageNumbers: false };

const audio = new Audio3();
let renderer: Renderer3D | null = null;
let props: Props | null = null;
let bombCharge: BombCharge | null = null;
let readyBefore = 0;
let input: Input;
let started = false;
let touchPad: TouchPad | null = null;
// True while a match was started by finger, so the mouse has never been locked.
let touchStart = false;
let session: Session;
let survival: SurvivalClient;
let bomb: BombClient;
let net: Net | null = null;
let views: ViewEnt[] = [];
let showScore = false;
let showPerf = false;
let stressLocal = false;
let deathBy: string | null = null;
let deathAt = 0;
const head = new HeadMotion();
let gear: GearHud;
let hitFeel: HitFeel | null = null;
let zipPassAt = 0;
let sunlit = 1;
let sunCheck = 0;
let streak = 0;
let streakAt = -1e9;
let lastTick = 0;
let netStatus: NetStatus = 'connecting';
let netDetail = '';
let lastFrame = performance.now();
let perfText = '';
let perfAt = 0;
let netMark = { t: 0, msgsIn: 0, msgsOut: 0, bytesIn: 0, bytesOut: 0 };
let netRates = { inM: 0, outM: 0, inB: 0, outB: 0 };
const perf = new Perf();
let testInput: Partial<PlayerInput> | null = null;
let lastDyaw = 0;
let lastDpitch = 0;
let sprinting = false;
let zoomStep = 0;
let heldWeapon = -1;
let fovNow = 0;
let lookFov = 0;
let autoQuality = true;
let cameraOverride: { x: number; y: number; z: number; yaw: number; pitch: number } | null = null;

const ui = new Ui(document.body, settings, params.theme, () => {
  applySettings();
  prefs.changed();
}, (c, v) => session.setOption(c, v), (kit) => chooseKit(kit), (plan) => session.suggest(plan), (id, yes) => session.vote(id, yes));

function chooseKit(kit: Kit): void {
  [settings.primary, settings.secondary] = kit;
  session.setKit(kit);
  // The two weapons are one choice, so both are saved even when only one differs.
  prefs.update((s) => ({ ...s, primary: settings.primary, secondary: settings.secondary }));
}

const nightWatch = new NightWatch();
const career = new Career(() => net, (rows, nights) => ui.board.show(rows, nights));
startWhatsNew({ store: () => career.ownStore(), atMenu: () => !started });
const camos = new CamoControl(ui, career, () => session, () => renderer, (text) => ui.showNotice(text), Math.random);
const streakHud = new StreakHud(ui.extras, ui.leftCol);
const numbers = new DamageNumbers(ui.extras);
const killLine = new KillLine(ui.extras);
const arcs = new DamageArcs(ui.extras);
const feedback = new Feedback(ui.extras, ui.ammo);

const prefs = createSettingsSync<Settings>({
  storage: netStorage(() => net),
  clean: cleanSettings,
  // A quality the game chose for itself is not the player's, so only a picked one is kept.
  read: () => ({ ...settings, quality: ui.qualityPicked ? settings.quality : undefined }),
  apply: (saved) => {
    Object.assign(settings, saved);
    session.setKit(cleanKit(settings.primary, settings.secondary) ?? DEFAULT_KIT);
    ui.syncSettings(saved.quality !== undefined);
    applySettings();
  },
});

function applySettings(): void {
  head.amount = settings.motion;
  audio.setVolume(settings.volume);
  audio.setAmbience(settings.ambience);
  if (renderer && renderer.setQuality(settings.quality) !== settings.quality) {
    settings.quality = renderer.qualityLevel;
    if (ui.qualitySelect) ui.qualitySelect.value = String(settings.quality);
    ui.showNotice('Ray traced light needs more from this graphics card than it has, so the game is using Ultra');
  }
  renderer?.setAdaptive(settings.adaptive, performance.now());
  perf.reset(performance.now());
}

function setStatusUi(): void {
  if (netStatus === 'closed') {
    const text = BYE_TEXT[netDetail] ?? (netDetail || 'The connection was closed.');
    ui.fatal('Disconnected', text);
  }
}

const fx: SessionFx = {
  shot: (rec, mine) => onShot(rec, mine),
  hitMarker: (head, kill, info) => hitFeel?.confirmed(head, kill, info),
  hurt: (bearing, dmg) => {
    ui.damageFlash(dmg, bearing);
    arcs.add(bearing + session.me.yaw, dmg, performance.now());
    audio.own('hurt', HIT_GAIN.hurt);
    head.flinch(Math.sin(bearing) >= 0 ? 1 : -1);
  },
  killFeed: (f) => {
    if (!bomb?.hidesFeed(f)) ui.addFeed(f);
    if (f.victimSlot === session.mySlot) {
      deathBy = f.killerSlot === f.victimSlot ? '' : f.killer;
      deathAt = session.time;
      streak = 0;
      career.stats.death();
      career.save(performance.now());
    } else if (f.killerSlot === session.mySlot) {
      career.stats.kill(f.bot, f.head, f.metres);
      praise(f.victim, f.head, f.weapon === SNIPER ? f.metres : 0);
    }
  },
  streak: (kind, phase, who, mine) => {
    const name = REWARD_NAMES[kind].toLowerCase();
    if (phase === 0) {
      ui.showNotice(mine ? `${REWARD_NAMES[kind]} is yours` : `${who} called in a ${name}`);
      audio.own(['radar', 'crate', 'servo'][kind], mine ? 0.5 : 0.3);
    } else if (phase === 1) {
      ui.showNotice(mine ? 'Your sentry was shot down' : `${who}'s sentry was shot down`);
      audio.own('boom', 0.4);
    } else if (phase === 2) {
      ui.showNotice(mine ? 'Supply drop: full ammo and armour' : `${who} took the supply drop`);
      if (mine) audio.own('ammo', 0.5);
    } else if (mine) ui.showNotice('Your sentry has run out of power');
  },
  pickup: (kind) => {
    audio.own(kind === 0 ? 'health' : 'ammo', 0.4);
    feedback.pickup(kind === 0 ? 'health' : 'ammo');
    ui.showNotice(kind === 0 ? 'Health +50' : 'Ammo refilled');
  },
  round: (phase, _winner, mine) => {
    if (phase !== 1) return;
    const coop = modeOf(session.mode).coop;
    if (session.me.placed && !session.watching && !coop) {
      career.stats.matchOver(mine);
      career.save(performance.now(), true);
    }
    if (coop && session.me.placed && !session.watching) {
      career.stats.night(session.sv.frame?.wave ?? 0);
      career.save(performance.now(), true);
    }
    const top = session.scoreboard()[0];
    audio.own((session.teams.on ? mine : top?.me && !session.roundDraw) && !coop ? 'win' : 'lose', 0.5);
  },
  died: () => {
    audio.own('death', 0.6);
    head.reset();
  },
  respawned: () => {
    audio.own('spawn', 0.25);
    deathBy = null;
  },
  fired: () => onFired(),
  meleed: () => onSwung(),
  reloadStarted: () => {
    const me = session.me;
    const w = WEAPONS[me.weapon];
    const room = w.mag - me.mag[me.weapon];
    audio.reload(me.weapon, reloadFor(w, me.mag[me.weapon]) * me.reloadScale, me.infiniteAmmo ? room : Math.min(room, me.reserve[me.weapon]), me.reloadScale, me.mag[me.weapon]);
  },
  reloadCut: () => audio.cancelReload(),
  landed: (force) => {
    audio.land(force, underfoot());
    head.land(force);
    renderer?.vm.land(force / 8);
    if (force > 8.5) kickUpDust(6);
  },
  jumped: () => audio.own('jump', 0.16),
  slid: () => {
    audio.own('slide', 0.34);
    kickUpDust(5);
  },
  climbed: () => audio.own('climb', 0.3),
  dry: () => audio.own('dry', 0.35),
  pinPulled: () => audio.own('pin', 0.45),
  thrown: (at, mine) => {
    if (mine) audio.own('toss', 0.4);
    else audio.play('toss', { at, gain: 0.3, near: 4 });
  },
  bounced: (at, speed) => audio.bounce(at, speed),
  boomed: (at, slot) => blastAt(at, slot),
  zipped: (how) => {
    audio.own(how === 'on' ? 'zipOn' : 'zipOff', 0.4);
  },
  notice: (t) => t && ui.showNotice(t),
  mapChanged: (w) => {
    renderer?.setWorld(w);
    stressLocal = false;
    perf.reset(performance.now());
    ui.showNotice(`Map: ${MAP_LABELS[w.id]}`);
  },
};

function blastAt(at: [number, number, number], slot: number): void {
  renderer?.nades.explode(at);
  audio.boom(at, heardThroughWalls(at[0], at[1] + 0.3, at[2]));
  if (!session.me.placed) return;
  const d = Math.hypot(at[0] - session.me.body.x, at[1] - session.me.body.y - 1, at[2] - session.me.body.z);
  if (d < BLAST_R * 1.6 && session.me.alive) {
    const k = 1 - d / (BLAST_R * 1.6);
    head.land(10 * k);
    renderer?.vm.land(k * 2);
  }
  void slot;
}

function underfoot(): Surface {
  const b = session.me.body;
  return surfaceAt(session.world, b.x, b.y - 0.01, b.z);
}

const DUST: Record<Surface, [number, number, number]> = { stone: [0.6, 0.58, 0.54], metal: [0.45, 0.45, 0.46], wood: [0.5, 0.42, 0.32], earth: [0.42, 0.35, 0.25], grass: [0.34, 0.38, 0.2], water: [0.8, 0.88, 0.92] };

function kickUpDust(count: number): void {
  const b = session.me.body;
  const tint = DUST[underfoot()];
  for (let i = 0; i < count; i++) renderer?.fx.puff([b.x + Math.random() - 0.5, b.y + 0.08, b.z + Math.random() - 0.5], [Math.random() - 0.5, 0.35, Math.random() - 0.5], 0.3, 0.7, tint, 0.28);
}

function onFired(): void {
  const r = renderer;
  if (!r) return;
  const me = session.me;
  r.vm.kick(me.weapon);
  const gun = WEAPONS[me.weapon];
  if (!gun.melee) r.fx.eject(r.casePort(casePort), me.yaw, gun.pellets > 1 || gun.damage >= 30);
}

const casePort = new Vector3();
const STREAKS = ['', '', 'Double kill', 'Triple kill', 'Quad kill', 'Unstoppable'];

function praise(victim: string, headshot: boolean, metres: number): void {
  streak = session.time - streakAt < 4500 ? streak + 1 : 1;
  streakAt = session.time;
  const how = [headshot ? 'Headshot' : '', metres >= 20 ? `${Math.round(metres)} m` : ''].filter(Boolean).join('  ');
  if (streak > 1) {
    ui.praise(STREAKS[Math.min(streak, STREAKS.length - 1)], how);
    audio.own('streak', 0.35);
  } else killLine.show(victim, how);
}

function heardThroughWalls(x: number, y: number, z: number): boolean {
  const e = session.me.placed ? session.me.eye() : [x, y, z];
  return !lineOfSight(session.world, e[0], e[1], e[2], x, y, z);
}

const tracerSeconds = (wi: number): number => (wi === SNIPER ? 0.7 : wi === HUSH ? 0.55 : wi === MARKSMAN ? 0.4 : 0.1);

function onShot(rec: ShotRec, mine: boolean): void {
  const r = renderer;
  if (!r) return;
  const w = WEAPONS[rec.w];
  const o = [rec.o[0] / 100, rec.o[1] / 100, rec.o[2] / 100];
  const yaw = rec.yaw / SHOT_ANGLE;
  const pitch = rec.pitch / SHOT_ANGLE;
  audio.shot(rec.w, mine ? null : [o[0], o[1], o[2]], !mine && heardThroughWalls(o[0], o[1], o[2]));
  let from = o;
  if (mine) {
    const f = dirFrom(yaw, pitch);
    from = tracerStart(o, yaw, pitch, session.me.aim);
    if (!w.melee) r.fx.puff(muzzleStart(o, yaw, pitch, session.me.aim), [f[0] * 1.5, f[1] * 1.5 + 0.3, f[2] * 1.5], 0.1, 0.35, [0.75, 0.74, 0.72], w.damage < 30 && w.pellets === 1 ? 0.1 : 0.28);
  } else if (rec.w !== SENTRY_GUN) {
    const shooter = views.find((v) => v.slot === rec.slot);
    if (shooter) from = r.chars.muzzle(shooter);
  }
  const dirs = w.melee ? strikeDirs(yaw, pitch) : pelletDirs(yaw, pitch, rec.seed, w);
  const world = session.world;
  const scene: TraceScene = { world, views, allied: (a, b) => session.teams.allied(a, b), stance: (n) => r.chars.stance(n), foe: (o2, d, lim) => survival.hit(o2, d, lim) };
  const traces = dirs.slice(0, rec.w === SHOTGUN ? 9 : w.melee ? dirs.length : 1).map((d) => ({ d, ...traceRay(scene, o, d, w.range, rec.slot, w.melee) }));
  // A swing counts once, along whichever of its rays met somebody first.
  const struck: (Trace & { d: number[] }) | null = w.melee ? swingTrace(scene, o, yaw, w, rec.slot) : null;
  const shown = w.melee ? [struck ?? traces.filter((t) => t.hitEnt).sort((p, q) => p.best - q.best)[0] ?? traces[0]] : traces;
  const first = shown.find((t) => t.hitEnt && !t.shielded);
  if (mine && first && (first.victim < 0 || !modeOf(session.mode).noPvp)) hitFeel?.predicted(endOf(o, first), first.victim, first.victim < 0);
  shown.forEach((t, i) => {
    const { d, best, hitEnt, wall } = t;
    const end = endOf(o, t);
    if (!w.melee) r.fx.tracer(from, end, tracerSeconds(rec.w));
    if (best < w.range) {
      const hit = surfaceAt(world, end[0] + d[0] * 0.03, end[1] + d[1] * 0.03, end[2] + d[2] * 0.03);
      const kind = hitEnt ? 'body' : hit === 'grass' || hit === 'water' ? 'earth' : hit;
      r.fx.impact(end, hitEnt ? [-d[0], 0.3, -d[2]] : wall ? [wall.nx, wall.ny, wall.nz] : [0, 1, 0], kind, rec.w === SHOTGUN ? 0.6 : w.damage >= 30 ? 1.6 : 0.8);
      if (i === 0) audio.impact(kind, end as Spot);
      if (w.melee && hitEnt) {
        audio.play('thwack', { at: mine ? undefined : (end as Spot), gain: THWACK_GAIN, near: 4, echo: 0.1 });
        if (mine) {
          r.vm.struckTarget();
          head.land(rec.w === STAB ? 9 : 5);
        }
      }
    }
    if (i === 0 && !mine) passBy(o, d, best);
  });
}

// The closest living enemy this page can see, which a swing leans towards.
function nearestEnemy(): { x: number; z: number } | null {
  const me = session.me;
  let best: { x: number; z: number } | null = null;
  let near = LUNGE_SEEK;
  for (const v of views) {
    const d = Math.hypot(v.x - me.body.x, v.z - me.body.z);
    if (v.alive && v.slot !== session.mySlot && d < near && !session.teams.allied(session.mySlot, v.slot)) {
      near = d;
      best = { x: v.x, z: v.z };
    }
  }
  return best;
}

function onSwung(): void {
  const me = session.me;
  renderer?.vm.strike(me.weapon, me.swingKind === STAB);
}

const endOf = (o: number[], t: { d: number[]; best: number }): number[] => [o[0] + t.d[0] * t.best, o[1] + t.d[1] * t.best, o[2] + t.d[2] * t.best];

// A bullet that goes close by is heard as it passes.
function passBy(o: number[], d: number[], far: number): void {
  if (!session.me.alive) return;
  const e = session.me.eye();
  const t = (e[0] - o[0]) * d[0] + (e[1] - o[1]) * d[1] + (e[2] - o[2]) * d[2];
  if (t < 4 || t > far) return;
  const p: Spot = [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t];
  if (Math.hypot(p[0] - e[0], p[1] - e[1], p[2] - e[2]) < 2.4) audio.whiz(p);
}

function makeTransport(): Transport {
  if (params.solo) {
    return { send: () => true };
  }
  const t: Transport = {
    send: (to, d) => (net ? net.send(to, d) : false),
  };
  return t;
}

function startNet(): void {
  if (params.solo) {
    session.onWelcome({ you: 'solo', host: 'solo', peers: [{ id: 'solo', name: 'You' }] });
    netStatus = 'online';
    return;
  }
  if (!params.ticket || !params.socket) {
    netStatus = 'closed';
    netDetail = 'This page needs to be opened from the app. Close it and press Play again.';
    setStatusUi();
    return;
  }
  net = new Net(params.socket, params.ticket, {
    onWelcome: (w) => {
      session.onWelcome(w);
      void prefs.connected();
    },
    onFrame: (o) => career.onFrame(o),
    onDown: () => career.onDown(),
    onJoin: (p) => session.onJoin(p),
    onLeave: (id) => session.onLeave(id),
    onHost: (id) => session.onHost(id),
    onMsg: (from, d) => session.onMsg(from, d),
    onStatus: (s, d) => {
      netStatus = s;
      netDetail = d;
      setStatusUi();
    },
  }, (url) => new WebSocket(url) as never, () => performance.now(), NET_CONFIG);
  net.connect();
  watchVisibility(document, session, net);
  const keep = (): void => {
    void prefs.flush();
    career.save(performance.now(), true);
  };
  document.addEventListener('visibilitychange', () => {
    session.setVisible(!document.hidden);
    if (document.hidden) keep();
  });
  window.addEventListener('pagehide', keep);
}

function boot(): void {
  session = new Session({ transport: makeTransport(), fx, bots: BOTS_ALONE });
  survival = new SurvivalClient(session, audio, { top: ui.topCol, team: ui.leftCol, corner: ui.cornerL });
  bomb = new BombClient(session, audio, { top: ui.topCol, corner: ui.cornerL, root: ui.root });
  bomb.freeLock = () => document.exitPointerLock?.();
  bomb.relock = () => input.requestLock();
  bomb.pause = () => refreshOverlay();
  bomb.boom = (at) => blastAt(at, -1);
  session.sv.heard = (z) => {
    const night = nightWatch.step(session.world.id, z, session.mySlot);
    if (!night) return;
    career.nights.add(night);
    career.save(performance.now(), true);
  };
  if (!hasWebGl()) {
    ui.fatal('WebGL is not available', 'This game draws in 3D with WebGL, and this browser or device has it turned off or does not support it. Try another browser, or enable hardware acceleration.');
    return;
  }
  try {
    renderer = new Renderer3D(ui.canvas, session.world, settings.quality);
    if (renderer.qualityLevel !== settings.quality || !settings.adaptive) applySettings();
  } catch {
    ui.fatal('WebGL could not start', 'The graphics context could not be created. Try restarting the app or enabling hardware acceleration.');
    return;
  }
  renderer.teamLookup = (slot) => session.teams.teamOf(slot);
  renderer.camoLookup = (slot) => session.camoOf(slot);
  props = new Props(renderer.scene, (slot) => renderer!.teamColor(slot, false));
  bombCharge = new BombCharge(renderer.scene);
  renderer.chars.onStep = (v) => audio.step(surfaceAt(session.world, v.x, v.y - 0.01, v.z), [v.x, v.y + 0.1, v.z], heardThroughWalls(v.x, v.y + 0.5, v.z), v.crouch ? 0.25 : 1);
  hitFeel = new HitFeel({
    marker: (shape, guess, power) => ui.hitMarker(shape, guess, power),
    cue: (name, gain, rate) => audio.own(name, gain, rate),
    figure: (at, dmg, shape) => {
      const p = settings.damageNumbers ? renderer?.project(at[0], at[1] + 0.3, at[2]) : null;
      if (p?.visible) numbers.show(p.x, p.y, dmg, shape);
    },
    burst: (at, hex, count) => renderer?.fx.burst(at, [0, 1, 0], hex, count, 4.5, flecks(at)),
    flinch: (slot) => renderer?.chars.flinch(slot, session.time),
    chest: (slot) => {
      const v = views.find((q) => q.slot === slot);
      return v ? [v.x, v.y + (v.crouch ? 0.8 : 1.3), v.z] : null;
    },
    now: () => session.time,
  });
  gear = new GearHud(ui.root, ui.cornerR);
  input = new Input(ui.canvas, {
    onLockChange: onLockChange,
    onToggleScore: (on) => (showScore = on),
    onTogglePerf: () => (showPerf = !showPerf),
    onToggleStress: toggleStress,
    onInspect: () => renderer?.vm.inspect(),
    meleeOnV: () => !survival.active && !bomb.active,
    // Rewards are no longer offered, and one from an older host must not take the weapon keys.
    picking: () => false,
    lookScale: () => ((DEG_PER_COUNT * Math.PI) / 180) * settings.sens * zoomLookScale(lookFov || baseFov(), baseFov(), settings.zoomSens),
  });
  touchPad = attachTouch({ ui, input, lookScale: () => ((DEG_PER_COUNT * Math.PI) / 180) * zoomLookScale(lookFov || baseFov(), baseFov(), settings.zoomSens), touchSens: () => settings.touchSens, menu: onPadStart, mouse: onMouse });
  ui.onOverlayClick(() => beginPlay());
  input.pad.onStart = onPadStart;
  input.pad.friction = () => {
    const { x, y, z } = session.me.body;
    const foes = modeOf(session.mode).noPvp ? session.sv.lastFoes().map((f) => ({ ...f, alive: true, watching: false })) : views.filter((v) => !session.teams.allied(session.mySlot, v.slot));
    // Nobody behind a wall slows the aim, or it would give them away.
    return aimFriction(foes.filter((v) => lineOfSight(session.world, x, y + 1.6, z, v.x, v.y + 1.1, v.z)), [x, y + 1.6, z], session.me.yaw, session.me.pitch);
  };
  window.addEventListener('resize', onResize);
  onResize();
  ui.stressBtn.addEventListener('click', toggleStress);
  startNet();
  if (params.test) exposeTestHooks();
  requestAnimationFrame(frame);
}

function baseFov(): number {
  return horizontalToVertical(settings.fov);
}

function onResize(): void {
  renderer?.resize(window.innerWidth, window.innerHeight);
}

function beginPlay(): void {
  audio.start();
  audio.setVolume(settings.volume);
  audio.own('click', 0.4);
  started = true;
  session.playing = true;
  touchStart = touchPad?.mode.on ?? false;
  if (touchStart) {
    ui.hideOverlay();
    return;
  }
  input.requestLock();
  if (!input.locked) window.setTimeout(() => settlePlayState(), 250);
}

// The mouse cannot look or fire until it is locked, and only a click may lock it, so picking it up after a finger start pauses.
function onMouse(): void {
  if (!touchStart || input.locked || input.lockFailed) return;
  touchStart = false;
  if (!ui.overlayVisible()) refreshOverlay();
}

// The controller's menu button plays from the start screen, and pauses and resumes in a match.
function onPadStart(): void {
  if (ui.fatalVisible() || isWhatsNewOpen()) return;
  if (!started || ui.overlayVisible()) beginPlay();
  else {
    document.exitPointerLock?.();
    refreshOverlay();
  }
}

function settlePlayState(): void {
  if (input.locked) return;
  if (input.lockFailed) {
    ui.hideOverlay();
    if (!input.pad.inUse) ui.showNotice('Mouse lock is not available here. Use the arrow keys to look and F to fire.');
  }
}

function onLockChange(locked: boolean): void {
  if (locked) ui.hideOverlay();
  else if (started && !input.lockFailed && !bomb.heldLock) refreshOverlay();
}

function toggleStress(): void {
  stressLocal = !stressLocal;
  session.setStress(stressLocal);
  renderer?.fx.setStress(stressLocal, session.world.half);
}

function refreshOverlay(): void {
  if (ui.fatalVisible()) return;
  const connected = session.ready() || netStatus === 'online';
  ui.showOverlay(started ? 'Paused' : '', started ? 'Resume' : connected ? 'Play' : 'Connecting...', connected, started);
}

function whoRows(): Array<{ name: string; bot: boolean; color: string; team: number; me: boolean }> {
  const r = renderer;
  const rows = session.scoreboard();
  return rows.map((row) => {
    const c = r ? r.teamColor(row.slot, row.bot) : null;
    return { name: row.name, bot: row.bot, color: c ? `#${c.getHexString()}` : '#888', team: row.team, me: row.slot === session.mySlot };
  });
}

function playerInput(dt: number): PlayerInput {
  const polled = input.poll(dt);
  lastWatch = polled.watchStep;
  lastWatchView = polled.watchView;
  lastDyaw = polled.dyaw;
  lastDpitch = polled.dpitch;
  const me = session.me;
  const active = input.active && me.alive;
  if (active) me.look(polled.dyaw, polled.dpitch);
  if (testInput) return { ...polled.input, ...testInput };
  if (!active) return { fwd: 0, side: 0, jump: false, sprint: false, crouch: false, fire: false, reload: false, weapon: -1, aim: false };
  const p = polled.input;
  if (polled.streak >= 0 && modeOf(session.mode).streaks) session.useStreak(polled.streak);
  else if (polled.streak >= 0) p.weapon = polled.streak + 2;
  const gun = WEAPONS[me.weapon];
  if (polled.wheel !== 0) {
    if (p.aim && gun.zoom.length > 1) zoomStep = clamp(zoomStep - polled.wheel, 0, gun.zoom.length - 1);
    else if (me.loadout.length > 2) p.weapon = clamp(me.loadout.indexOf(me.weapon) + Math.sign(polled.wheel), 0, me.loadout.length - 1);
    else p.weapon = polled.wheel > 0 ? 1 : 0;
  }
  if (p.weapon >= 0) p.weapon = me.loadout[p.weapon] ?? -1;
  if (polled.switchToggle) p.weapon = me.loadout[(me.loadout.indexOf(me.weapon) + 1) % me.loadout.length] ?? -1;
  return bomb.filter(p);
}

function cameraState(alpha: number): { x: number; y: number; z: number; yaw: number; pitch: number; roll: number } {
  const me = session.me;
  if (spectating()) return spectateCamera();
  if (!me.placed) return overviewCamera();
  const x = me.prev.x + (me.body.x - me.prev.x) * alpha;
  const z = me.prev.z + (me.body.z - me.prev.z) * alpha;
  const y = me.prev.y + (me.body.y - me.prev.y) * alpha;
  const ride = head.offsets(bodyNews());
  let roll = ride.roll;
  let eye = head.eye + me.stepOffset + ride.up;
  if (!me.alive && me.placed) {
    const t = Math.min(1, (session.time - deathAt) / 600);
    const fall = t * t * (3 - 2 * t);
    eye = head.eye * (1 - 0.8 * fall);
    roll = 1.05 * fall;
  }
  const yaw = me.viewYaw(alpha);
  const at = { x: x + Math.cos(yaw) * ride.side, y: y + eye, z: z - Math.sin(yaw) * ride.side };
  me.sight = me.alive ? { ...at, pitch: ride.pitch } : null;
  return { ...at, yaw, pitch: clamp(me.viewPitch(alpha) + ride.pitch, -1.56, 1.56), roll };
}

function bodyNews(): BodyNews {
  const me = session.me;
  const b = me.body;
  const sideways = Math.cos(me.yaw) * b.vx - Math.sin(me.yaw) * b.vz;
  const speed = Math.hypot(b.vx, b.vz);
  return { speed, sideways: speed > 0.1 ? sideways / speed : 0, onGround: b.onGround, sliding: b.sliding, climbing: b.climb !== null, sprinting, aim: me.aim, walked: me.walked };
}

// Whether the sun reaches the player's hands, looked up a few times a second.
function checkSun(dt: number): void {
  sunCheck -= dt;
  if (sunCheck > 0 || !session.me.placed) return;
  sunCheck = 0.12;
  const e = session.me.eye();
  const s = air.uSunDir.value;
  sunlit = raycastWorld(session.world, e[0], e[1], e[2], s.x, s.y, s.z, 70) ? 0 : 1;
}

function tickClock(): void {
  const left = Math.ceil(session.clockLeftMs() / 1000);
  if (left === lastTick) return;
  lastTick = left;
  if (started && session.match.phase === 0 && left > 0 && left <= 10 && session.me.placed && !bomb.active) audio.own('tick', left <= 3 ? 0.4 : 0.22);
}

// Before the first spawn: a slow flight around the map.
function overviewCamera(): { x: number; y: number; z: number; yaw: number; pitch: number; roll: number } {
  const w = session.world;
  const a = session.time / 24000 + 0.7;
  const { radius, height, pitch, overTerrain } = defOf(w.id).render.overview;
  const x = Math.sin(a) * radius;
  const z = Math.cos(a) * radius;
  return { x, y: (overTerrain ? groundAt(w, x, z) : 0) + height, z, yaw: a, pitch, roll: 0 };
}

const spectator = new Spectator();
let lastWatch = 0;
let lastWatchView = false;

// Out for the wave, or waiting for a seat: watching somebody else play.
function spectating(): boolean {
  if (!started) return false;
  const me = session.me;
  if (!me.placed) return session.queued || session.watching;
  return (survival.active && !me.alive && session.sv.players.get(session.mySlot)?.st === 2) || bomb.waitingNextRound();
}

function spectateCamera(): { x: number; y: number; z: number; yaw: number; pitch: number; roll: number } {
  const t = spectator.target(bomb.watchPool(views), session.mySlot);
  if (t) return spectator.follow(t, session.world);
  const me = session.me;
  return me.placed ? spectator.lastLook({ x: me.body.x, y: me.body.y, z: me.body.z }, session.time) : overviewCamera();
}

// The line for somebody watching, naming the player on screen.
function watchText(): string | null {
  if (!spectating()) return null;
  const t = spectator.target(bomb.watchPool(views), session.mySlot);
  return watchLine(t ? t.name : null, session.me.placed, bomb.active ? 'round' : 'wave');
}

function frame(nowMs: number): void {
  requestAnimationFrame(frame);
  const r = renderer;
  if (!r) return;
  const frameStart = performance.now();
  const dtMs = Math.min(100, nowMs - lastFrame);
  lastFrame = nowMs;
  const dt = dtMs / 1000;
  perf.push(dtMs);
  const traced = QUALITY[r.qualityLevel].traced;
  // A smaller picture comes first; a lower quality level only once that has nothing more to give.
  // Ray traced light is only ever picked, and when it cannot keep up it gives way to Ultra even then.
  if (traced && autoQuality && r.scaleSpent && perf.shouldStepDown(nowMs)) {
    settings.quality = r.setQuality(r.qualityLevel - 1);
    if (ui.qualitySelect) ui.qualitySelect.value = String(settings.quality);
    ui.showNotice('Ray traced light was too slow here, so the game went back to Ultra');
  } else if (!traced && r.scaleSpent && autoQuality && !ui.qualityPicked && perf.shouldStepDown(nowMs) && settings.quality > 0) {
    settings.quality--;
    r.setQuality(settings.quality);
    if (ui.qualitySelect) ui.qualitySelect.value = String(settings.quality);
    ui.showNotice(`Quality lowered to ${QUALITY[settings.quality].label} to keep up`);
  }

  input.active = started && !ui.overlayVisible();
  touchPad?.setPlaying(input.active, session.me.alive || spectating());
  const pin = playerInput(dt);
  sprinting = pin.sprint && pin.fwd > 0 && !pin.aim;
  session.me.lungeAt = nearestEnemy();
  session.update(dt, pin);
  bomb.syncMe(session.me);
  views = session.views();
  if (spectating()) {
    if (lastWatch !== 0 && spectator.swallow(nowMs)) spectator.step(bomb.watchPool(views), session.mySlot, lastWatch);
    if (lastWatchView) spectator.toggleView();
  }
  const me = session.me;
  const body = bodyNews();
  head.update(dt, body, me.body.crouch ? 1.1 : 1.62);
  checkSun(dt);
  tickClock();

  if (me.alive && me.placed) career.stats.played(dtMs);
  camos.update(nowMs, !started || ui.overlayVisible(), session.kit[0]);
  if (!started || ui.overlayVisible()) {
    career.refresh(nowMs);
    ui.setWho(whoRows());
    if (!started || !input.locked) refreshOverlay();
  }
  if (netStatus === 'reconnecting') ui.setBanner('Reconnecting...');
  else if (spectating() && !survival.active) ui.setBanner(watchText());
  else if (!session.ready() && netStatus === 'online' && started) ui.setBanner('Joining the arena...');
  else ui.setBanner(null);

  if (me.weapon !== heldWeapon) {
    if (heldWeapon >= 0 && me.alive && me.placed) audio.drawn(me.weapon);
    heldWeapon = me.weapon;
  }
  if (!me.alive) audio.silenceGun();
  const gun = WEAPONS[me.weapon];
  const optic = SPECS[me.weapon].view.optic;
  const sighting = me.alive && me.placed && !cameraOverride && me.switchLeft === 0;
  const sniping = (optic === 'scope' || optic === 'sniper') && sighting;
  const scoped = sniping && me.aim > 0.85;
  const scopeFade = sniping ? clamp((me.aim - 0.55) / 0.3, 0, 1) : 0;
  const zoom = gun.zoom[Math.min(zoomStep, gun.zoom.length - 1)] ?? 1;
  lookFov = cameraOverride ? baseFov() : zoomedFov(baseFov(), zoom, me.placed ? me.aim : 0);
  fovNow = cameraOverride ? lookFov : lookFov * (1 + head.wide * settings.motion);
  if (me.aim === 0) zoomStep = 0;
  ui.setMatchOptions(session.world.id, session.mode, session.bots, netStatus === 'online', session.level, session.humanCount(), session.ballot !== null);
  const by = session.ballot?.by ?? -1;
  ui.vote.update({
    ballot: session.ballot, leftMs: session.ballot ? session.ballot.left - (session.time - session.ballotAt) : 0, mySlot: session.mySlot,
    name: (by >= 0 && session.scoreboard().find((row) => row.slot === by)?.name) || 'Somebody', now: { mode: session.mode, map: session.world.id, bots: session.bots, level: session.level },
  });
  ui.setKit(session.kit, session.usesKits);
  ui.setScope(scopeFade > 0 && (optic === 'scope' || optic === 'sniper') ? optic : null, zoom, scoped || !me.placed || (me.weapon === SNIPER && me.alive) || (me.aim > 0.5 && me.alive), scopeFade);
  ui.setReflex(optic === 'dot' || optic === 'holo' ? optic : null, opticColor(SPECS[me.weapon]), sighting && me.aim > 0 && !me.hand.busy ? reflexAlpha(r.vm.sightOff) : 0);
  const nearX = clamp(me.body.x, -100, 100);
  audio.ambience(session.world.id, started, session.world.terrain ? [nearX, groundAt(session.world, nearX, creekZ(nearX)), creekZ(nearX)] : null, dt);

  const cam = cameraOverride ? { ...cameraOverride, roll: 0 } : cameraState(session.alpha());
  const speed = body.speed;
  audio.listen([cam.x, cam.y, cam.z], cam.yaw, cam.pitch);
  if (me.alive && me.body.onGround && !me.body.sliding) audio.walk(me.walked, speed, underfoot(), me.body.crouch);
  if (me.alive && me.placed) audio.heartbeat(session.hp, dt);
  r.hurt = !me.placed || spectating() ? 0 : me.alive ? clamp((40 - session.hp) / 40, 0, 1) * 0.7 : 0.9;
  survival.view = { yaw: cam.yaw, watch: survival.active ? watchText() : null, detail: showScore };
  survival.frame(r, views, Math.ceil(session.clockLeftMs() / 1000), input.pad.inUse);
  const w = WEAPONS[me.weapon];
  r.showNades(session.nades.poses(session.time));
  updateGear(cam.yaw, speed, dt);
  bombCharge?.update(bomb.active ? session.rounds : null, views, session.mySlot, session.time, bomb.beepAt);
  props?.update(session.streaks.sy, session.streaks.cr, session.time - session.streaksAt, session.time);
  r.render(
    { x: cam.x, y: cam.y, z: cam.z, yaw: cam.yaw, pitch: cam.pitch, roll: cam.roll, fov: fovNow, baseFov: baseFov() },
    views, session.time, dt, session.pickupMask,
    { speed, onGround: me.body.onGround, weapon: me.weapon, reloadFrac: me.reloading ? 1 - me.reloadLeft / me.reloadLen : 0, have: me.mag[me.weapon], shells: me.infiniteAmmo ? w.mag - me.mag[me.weapon] : Math.min(w.mag - me.mag[me.weapon], me.reserve[me.weapon]), dyaw: lastDyaw, dpitch: lastDpitch, alive: me.alive, sprinting, aim: me.aim, sliding: body.sliding, climbing: body.climbing, walked: me.walked, sunlit, motion: settings.motion, nade: me.hand.busy ? { phase: me.hand.phase, t: me.hand.t, cook: me.hand.cookMs } : undefined },
    me.alive && me.placed && !scoped && !cameraOverride,
  );
  ui.setSpread(w.spreadDeg + looseness(w, me.aim, speed, me.body.onGround, me.body.crouch), fovNow);
  updateHud(w.name);
  bomb.frameUpdate({ views, eye: { x: cam.x, z: cam.z, yaw: cam.yaw }, project: (x, y, z) => r.project(x, y, z), playing: started && !ui.overlayVisible(), showBoard: showScore && session.match.phase === 0 });
  updateStreakHud(cam.yaw, nowMs);
  if (nowMs - perfAt > 250) {
    perfAt = nowMs;
    updatePerf(nowMs);
  }
  ui.setPerf(perfText, showPerf, stressLocal);
  if (r.adapt(dtMs, performance.now() - frameStart, nowMs)) perf.holdOff(nowMs);
}

function updateGear(camYaw: number, speed: number, dt: number): void {
  const me = session.me;
  const live = me.alive && me.placed;
  gear.setGrenades(me.hand.count, live, me.hand.busy ? Math.max(0, 1 - me.hand.cookMs / FUSE_MS) : -1);
  const riding = me.rope.active;
  const grab = live && !riding && ZipRide.reach(session.world, me.body, me.yaw) !== null;
  gear.setHint('X', riding ? (touchPad?.mode.on ? 'Jump leaps off, tap lets go' : 'Space jumps off, X lets go') : grab ? 'Ride the zipline' : null);
  audio.zipRide(riding && live, speed);
  const threats: Threat[] = [];
  const eye = me.eye();
  if (live) {
    for (const p of session.nades.poses(session.time)) {
      const dx = p.at[0] - eye[0];
      const dz = p.at[2] - eye[2];
      const metres = Math.hypot(dx, p.at[1] - eye[1], dz);
      if (metres > 15 || p.age < 0.45 || p.fuseLeft <= 0) continue;
      const pt = renderer!.project(p.at[0], p.at[1], p.at[2]);
      threats.push({ x: pt.x, y: pt.y, visible: pt.visible, bearing: camYaw - Math.atan2(-dx, -dz), metres });
    }
  }
  gear.setThreats(threats, window.innerWidth, window.innerHeight);
  zipPassAt -= dt;
  if (zipPassAt > 0) return;
  zipPassAt = 0.5;
  for (const v of views) if (v.zip && v.alive && Math.hypot(v.x - eye[0], v.z - eye[2]) < 45) audio.zipPass([v.x, v.y + 2, v.z], heardThroughWalls(v.x, v.y + 2, v.z));
}

const tags = new NameTags();
const ladderHud = new LadderHud(ui.leftCol);
const ladderWatch = new LadderWatch();

// In a ladder mode the standings panel is always up, and big changes are announced.
function showLadder(rows: ScoreRow[]): void {
  const ladder = modeOf(session.mode).ladder;
  ui.ladder = ladder ?? [];
  if (!ladder) {
    ladderHud.hide();
    return;
  }
  ladderHud.update(rows, ladder);
  const said = ladderWatch.notices(rows, ladder.length);
  if (said.length > 0) ui.showNotice(said.join('  -  '));
}

// The free for all line: who leads, and where you are against them.
function leadLine(top: ScoreRow | undefined, mine: ScoreRow | undefined): string {
  if (!top) return 'No players yet';
  if (top.kills === 0) return 'No kills yet';
  if (top.me) return `You lead with ${top.kills}`;
  return `Leader ${top.name} ${top.kills}  -  you ${mine?.kills ?? 0}`;
}

// Flecks of a hit are drawn bigger the further away it was, so it still shows at a hundred metres.
function flecks(at: number[]): number {
  const e = session.me.eye();
  return clamp(1 + Math.hypot(at[0] - e[0], at[1] - e[1], at[2] - e[2]) / 7, 1, 7);
}

function updateHud(weaponName: string): void {
  const me = session.me;
  const rows = session.scoreboard();
  ui.setPlaced(me.placed && !spectating());
  const mineSv = survival.active ? session.sv.players.get(session.mySlot) : undefined;
  ui.setPerks(mineSv ? heldPerks(mineSv.upg, mineSv.lives).map((i) => ({ icon: perkIcon(i, 18), name: UPGRADES[i].name, text: UPGRADES[i].text })) : []);
  arcs.update(me.yaw, performance.now());
  ui.setHealth(me.alive ? session.hp : 0, session.protect && me.alive);
  feedback.health(me.alive ? session.hp : 0, me.alive);
  feedback.ammo(WEAPONS[me.weapon].melee ? -1 : me.mag[me.weapon], WEAPONS[me.weapon].mag, me.reserve[me.weapon], me.reloading);
  ui.setAmmo(WEAPONS[me.weapon].melee ? -1 : me.mag[me.weapon], me.reserve[me.weapon], weaponName, me.reloading ? 1 - me.reloadLeft / me.reloadLen : 0);
  ui.showMatch(!survival.active && !bomb.active);
  if (survival.active) {
    ladderHud.hide();
    ui.setScoreboard(rows, false);
    ui.setEnd(false, '', rows, 0);
    ui.setDeath(null, 0);
  } else {
    const mine = rows.find((r) => r.me);
    const top = rows[0];
    const teams = session.teams;
    const [a, b] = teams.scores;
    const lead = teams.on ? `${TEAM_DEFS[0].name} ${a}  -  ${b} ${TEAM_DEFS[1].name}  -  you ${mine?.kills ?? 0}` : modeOf(session.mode).ladder ? `you ${mine?.kills ?? 0} ${mine?.kills === 1 ? 'kill' : 'kills'}` : leadLine(top, mine);
    ui.setMatch(session.clockLeftMs(), lead, rows.filter((r) => !r.watching && !r.queued).length < 2, modeOf(session.mode).ladder ? 'reach the last weapon' : `first to ${teams.on ? TEAM_LIMIT : session.world.scoreLimit}`);
    showLadder(rows);
    const ended = session.match.phase === 1;
    ui.setScoreboard(rows, showScore && !ended && !bomb.active, teams.scores);
    ui.setEnd(ended, teams.on ? teams.headline() : session.roundWinner || (rows[0]?.name ?? ''), rows, Math.ceil(session.clockLeftMs() / 1000), teams.scores, teams.on ? teams.leader() < 0 : session.roundDraw);
    if (!me.alive && me.placed && !ended && !bomb.active) ui.setDeath(deathBy ?? '', Math.max(0, Math.ceil(3 - (session.time - deathAt) / 1000)));
    else ui.setDeath(null, 0);
  }
  const cands: TagCandidate[] = [];
  const r = renderer!;
  const cx = window.innerWidth / 2;
  const cy = window.innerHeight / 2;
  for (const v of views) {
    if (!v.alive || v.watching || !me.placed) continue;
    const d = Math.hypot(v.x - me.body.x, v.z - me.body.z);
    // Names give nobody away: not through walls, and in the forest only up close. A teammate is named wherever they are.
    const friend = session.teams.allied(session.mySlot, v.slot);
    const eye = me.eye();
    if (!friend && (d > (session.world.duel ? 18 : 55) || !lineOfSight(session.world, eye[0], eye[1], eye[2], v.x, v.y + 1.5, v.z))) continue;
    const p = r.project(v.x, v.y + (v.crouch ? 1.55 : 2.05), v.z);
    if (!p.visible) continue;
    const body = r.project(v.x, v.y + 0.9, v.z);
    const feet = r.project(v.x, v.y, v.z);
    cands.push({ slot: v.slot, x: p.x, y: p.y, text: v.name, bot: v.bot, team: session.teams.teamOf(v.slot), friend, hp: v.hp, off: Math.hypot(body.x - cx, body.y - cy), reach: reachPx(Math.abs(feet.y - p.y)) });
  }
  ui.drawNames(tags.step(performance.now(), cands), window.innerWidth, window.innerHeight);
}

const RADAR_RANGE = 60;

function updateStreakHud(yaw: number, nowMs: number): void {
  const me = session.me;
  const rules = modeOf(session.mode);
  const rec = session.mine();
  const live = me.placed && me.alive && rules.streaks === true && !session.world.duel;
  const ready = live ? rec?.ready ?? 0 : 0;
  streakHud.setStreaks(live, rec?.count ?? 0, ready, rec?.armor ?? 0);
  const fresh = ready & ~readyBefore;
  readyBefore = ready;
  for (let kind = 0; kind < REWARD_NAMES.length; kind++) {
    if (fresh & (1 << kind)) {
      ui.showNotice(touchPad?.mode.on ? `${REWARD_NAMES[kind]} ready: tap it` : `${REWARD_NAMES[kind]} ready: press ${3 + kind}`);
      audio.own('streak', 0.4);
    }
  }
  const leftMs = live && rec ? rec.radar * 100 - (session.time - session.streaksAt) : 0;
  const dots = leftMs > 0 ? radarDots() : [];
  streakHud.drawRadar(leftMs > 0, leftMs / 1000, { x: me.body.x, z: me.body.z, yaw }, dots, RADAR_RANGE, nowMs);
}

function radarDots(): Array<{ x: number; z: number; sentry: boolean }> {
  const out = views.filter((v) => v.alive && !v.watching && !session.teams.allied(session.mySlot, v.slot)).map((v) => ({ x: v.x, z: v.z, sentry: false }));
  for (const s of session.streaks.sy) if (s.owner !== session.mySlot && !session.teams.allied(session.mySlot, s.owner)) out.push({ x: s.x / 100, z: s.z / 100, sentry: true });
  return out;
}

function updatePerf(nowMs: number): void {
  const s = perf.sample();
  const r = renderer!;
  const st = r.stats();
  const n = net;
  if (n) {
    if (nowMs - netMark.t >= 1000) {
      const span = (nowMs - netMark.t) / 1000;
      netRates = { inM: (n.msgsIn - netMark.msgsIn) / span, outM: (n.msgsOut - netMark.msgsOut) / span, inB: (n.bytesIn - netMark.bytesIn) / span, outB: (n.bytesOut - netMark.bytesOut) / span };
      netMark = { t: nowMs, msgsIn: n.msgsIn, msgsOut: n.msgsOut, bytesIn: n.bytesIn, bytesOut: n.bytesOut };
    }
  }
  const humans = session.humanCount();
  const bots = session.botCount();
  perfText = [
    `FPS ${s.fps.toFixed(0)}   1% low ${s.low1.toFixed(0)}`,
    `Frame ${s.frameMs.toFixed(1)} ms   worst ${s.worstMs.toFixed(1)} ms`,
    `Draw calls ${st.calls}   Triangles ${(st.triangles / 1000).toFixed(1)}k`,
    `Ping ${n ? n.rttMs.toFixed(0) : '-'} ms`,
    `Msgs in ${netRates.inM.toFixed(0)}/s  out ${netRates.outM.toFixed(0)}/s`,
    `Data in ${(netRates.inB / 1024).toFixed(1)} KB/s  out ${(netRates.outB / 1024).toFixed(1)} KB/s`,
    `Largest frame out ${n?.maxFrameOut ?? 0} B   dropped ${n?.dropped ?? 0}`,
    `Players ${humans}  Bots ${bots}  Host ${session.isHost ? 'you' : 'other'}`,
    `Quality ${QUALITY[r.qualityLevel].label}  ${r.drawnSize()}  Interp ${INTERP_DELAY_MS} ms`,
    `Stress ${stressLocal ? `on (${r.fx.stressCount()} objects)` : 'off'}`,
  ].join('\n');
}

function exposeTestHooks(): void {
  let frames = 0;
  const count = (): void => {
    frames++;
    requestAnimationFrame(count);
  };
  requestAnimationFrame(count);
  const stepSim = session.update.bind(session);
  (window as unknown as Record<string, unknown>).__arena = {
    ready: () => !!renderer && renderer.renderer.info.programs!.length > 0 && frames > 4,
    frameCount: () => frames,
    pause: (on: boolean) => {
      session.update = on ? (): void => undefined : stepSim;
      renderer?.freezeClock(on);
    },
    session: () => session,
    parts: () => ({ ui, streakHud, bomb, survival, gear }),
    stations: () => STATIONS,
    net: () => net,
    renderer: () => renderer,
    audio: () => audio,
    career: () => career,
    setInput: (i: Partial<PlayerInput> | null) => (testInput = i),
    look: (dyaw: number, dpitch: number) => session.me.look(dyaw, dpitch),
    start: () => {
      started = true;
      session.playing = true;
      ui.hideOverlay();
    },
    perf: () => perf.sample(),
    perfText: () => perfText,
    showPerf: (on: boolean) => (showPerf = on),
    showScore: (on: boolean) => (showScore = on),
    stress: toggleStress,
    settings: () => ({ ...settings }),
    setFov: (fov: number) => (settings.fov = fov),
    setQuality: (q: number) => {
      autoQuality = false;
      settings.quality = q;
      applySettings();
    },
    setAdaptive: (on: boolean) => {
      settings.adaptive = on;
      applySettings();
    },
    drawScale: () => renderer?.drawScale ?? 1,
    gpuMs: () => renderer?.gpuMs ?? null,
    camera: (c: typeof cameraOverride) => (cameraOverride = c),
    overlay: (on: boolean) => (on ? refreshOverlay() : ui.hideOverlay()),
    clamp,
  };
}

boot();
