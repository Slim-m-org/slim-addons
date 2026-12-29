import '../../../../web-shared/src/hostvisible.js';
import { prefersLessMotion } from './render/chaseyaw.ts';
import { Sound } from './audio.ts';
import { Stats, type CareerStore } from './career.ts';
import { BYE_TEXT, COLORS, MAX_RACERS, PHASE_COUNTDOWN, PHASE_LOBBY, PHASE_RACING, PHASE_RESULTS } from './consts.ts';
import { Input, type Action, type Nav } from './input.ts';
import { DRIFT_T3, LEGACY_TOP_SPEED, type Controls } from './kart.ts';
import { Net, type NetStatus } from '../../../../web-shared/src/net.ts';
import { NET_CONFIG } from './netconfig.ts';
import { cleanSettings, DEFAULTS, type Settings } from './prefs.ts';
import { createSettingsSync, keyStorage } from '../../../../web-shared/src/settingssync.ts';
import { watchVisibility } from './presence.ts';
import { Scene3D } from './render/scene.ts';
import { Session, type Fx, type KartView } from './session.ts';
import { isWhatsNewOpen, startWhatsNew, type SeenStore } from '../../../../web-shared/src/whatsnew.ts';
import { createStore } from '../../../../web-shared/src/store.js';
import { TRACKS } from './trackdefs.ts';
import { fmtTime, ordinal } from './util.ts';
import { blast, HIT_TEXT, launchFx } from './itemfx.ts';
import { FLAG_DONE, ITEM_MINE, ITEM_NAMES, ITEM_QUAKE, ITEM_SLICK } from './wire.ts';
import { Hud } from './ui/hud.ts';
import { Menus } from './ui/menus.ts';
import { navigate } from './ui/nav.ts';
import { StuckHint } from './stuck.ts';
import { NameTags } from './ui/tags.ts';
import { endClock, endText } from './endclock.ts';
import { hintKind } from './touchsteer.ts';
import { isTouchDevice, touchFirst, TouchPad } from './ui/touch.ts';
import { readParams } from './params.ts';
import { SLIM_UI_CSS } from '../../../../web-shared/src/slim-ui.css.js';
import { CSS } from './ui/styles.ts';
import { el, hex } from './ui/dom.ts';

const DUST = { cliff: 0xa59878, harbour: 0xb9bcc2, dunes: 0xdcbc82 };

const params = readParams();
if (params.theme === 'light') document.documentElement.classList.add('light');
const style = document.createElement('style');
style.textContent = SLIM_UI_CSS + CSS;
document.head.appendChild(style);
const canvas = el('canvas', '', '', document.body);
canvas.id = 'gl';
canvas.tabIndex = 0;
const uiRoot = el('div', '', '', document.body);
uiRoot.id = 'ui';

const settings: Settings = { ...DEFAULTS };
const sound = new Sound();
let net: Net | null = null;
let netStatus: NetStatus = 'connecting';
let netDetail = '';
const store = createStore((frame: unknown) => {
  if (!net) throw new Error('no socket');
  net.store(frame);
});
const kv = (): typeof store | null => (store.limits ? store : null);
startWhatsNew({ store: () => kv() as unknown as SeenStore | null, atMenu: () => session.phase === PHASE_LOBBY && screen === 'start' });
const stats = new Stats(() => kv() as unknown as CareerStore | null);

let scene: Scene3D;
try {
  scene = new Scene3D(canvas, settings.quality);
} catch {
  uiRoot.textContent = 'This game needs WebGL, which this browser or device has turned off.';
  uiRoot.style.cssText = 'color:#fff;padding:40px;font:20px sans-serif';
  throw new Error('no webgl');
}
const hud = new Hud(uiRoot, () => session.useItem(), () => session.cycleWatch(1));
const touchPad = new TouchPad(hud.root);
const tags = new NameTags(hud.tags, (x, y, z) => scene.project(x, y, z));
const touchDevice = isTouchDevice();
const autoGas = touchFirst();
touchPad.onReset = () => session.respawn();
let screen: 'start' | 'lobby' = 'start';
let needSnap = true;
let sceneTrack = -1;
let lastPhase = -1;
let lastFrame = performance.now();
let finishedShown = false;
let tableHeld = false;
const stuckHint = new StuckHint();
let controls: Controls = { throttle: 0, steer: 0, drift: false };
const fxAcc = new Map<number, number>();

function setting<K extends keyof Settings>(key: K, value: Settings[K]): void {
  settings[key] = value;
  applySettings();
  prefs.changed();
}

function applySettings(): void {
  sound.setVolumes(settings.fx, settings.music, settings.engine);
  scene.setQuality(settings.quality);
  input.steerSpeed = settings.steer;
}

const prefs = createSettingsSync<Settings>({
  storage: keyStorage(kv, 'prefs'),
  read: () => settings,
  clean: cleanSettings,
  apply: (saved) => {
    Object.assign(settings, saved);
    applySettings();
    if (saved.color >= 0) session.setColorPref(saved.color);
  },
});

const fx: Fx = {
  count(n) {
    if (n === 4) return;
    hud.flash(String(n), n === 1 ? '#58b4d8' : '#ffffff');
    sound.count(n);
  },
  go(perfect) {
    hud.flash('Go', '#ecedef');
    sound.go(perfect);
    scene.kick(0.5);
  },
  pick(item) {
    sound.pick();
    if (item > 0) session.notice(`Got ${ITEM_NAMES[item]}`);
  },
  use(slot, item, mine) {
    launchFx(scene, sound, item, mine ? session.driver.k : session.poseOf(slot), mine);
    if (mine && session.toast.startsWith('Got ')) session.toast = '';
  },
  hit(slot, mine, kind, x, z, by) {
    if (kind !== ITEM_SLICK) blast(scene, sound, kind, x, z);
    if (!mine) return;
    sound.hit(kind);
    scene.kick(kind === ITEM_MINE || kind === ITEM_QUAKE ? 1.2 : 1);
    session.notice(HIT_TEXT[kind]?.(by) ?? 'Spun out');
    stats.spin();
  },
  boom(kind, x, z) { blast(scene, sound, kind, x, z); },
  lap(lap, ms, best) {
    sound.lap(best);
    if (ms <= 0) {
      session.notice(`Lap ${lap}`);
      return;
    }
    session.notice(`Lap ${lap}   ${fmtTime(ms)}${best ? '   Best' : ''}`);
    stats.lap(session.def.id, ms, session.top > LEGACY_TOP_SPEED);
  },
  finished(place, ms) {
    hud.finished(place, ms);
    sound.finish(place);
    stats.raceDone(place, ms);
    void stats.flush(performance.now(), true);
    finishedShown = true;
  },
  someoneFinished(name, place) { session.notice(`${name.replace(' (bot)', '')} finished ${ordinal(place)}`); },
  wall(speed) {
    scene.kick(Math.min(0.9, speed * 0.04));
    sound.wall(speed);
    const k = session.driver.k;
    if (speed > 6) scene.fx.burst(k.x, k.y + 0.4, k.z, 0xffd27a, Math.min(14, Math.round(speed * 0.5)));
  },
  driftStart() { sound.driftStart(); },
  turbo(level) {
    sound.turbo(level);
    scene.kick(0.3);
    stats.turbo();
    hud.boostPop(level);
  },
  pad() { sound.pad(); scene.kick(0.3); },
  respawned() { sound.respawn(); needSnap = true; },
  shieldBlock() {
    sound.shieldBlock();
    session.notice('Shield blocked it');
    const k = session.driver.k;
    scene.fx.burst(k.x, k.y + 0.8, k.z, 0x59d8ff, 36);
  },
  bump() { sound.bump(); scene.kick(0.15); },
  phase(next, was) {
    if (next === PHASE_COUNTDOWN) {
      stats.startRace();
      menus.close(menus.settings);
      hud.setTrack(session.track);
      hud.hideFinish();
      finishedShown = false;
      needSnap = true;
      sound.startMusic('race', session.def.id);
    } else if (next === PHASE_LOBBY) {
      if (was === PHASE_RESULTS) screen = 'lobby';
      sound.startMusic('menu', 0);
    } else if (next === PHASE_RESULTS) {
      sound.startMusic('menu', 1);
      void stats.flush(performance.now(), true);
    }
  },
};

const session = new Session({ send: (to, d) => (net ? net.send(to, d) : false) }, fx);

function onNav(n: Nav): void {
  if (isWhatsNewOpen()) return;
  sound.unlock();
  const m = menus.modalOpen;
  if (n === 'back' && m) {
    menus.close(m);
    return;
  }
  navigate(m ?? [menus.start, menus.lobby, menus.results].find((s) => s.classList.contains('show')) ?? null, n);
}

function onAction(a: Action): void {
  sound.unlock();
  if (a === 'item') session.useItem();
  else if (a === 'respawn') session.respawn();
  else if (a === 'menu') menus.open(menus.settings);
  else if (a === 'prev' && session.spectating) session.cycleWatch(-1);
  else if (a === 'next' && session.spectating) session.cycleWatch(1);
}

const input = new Input({ nav: onNav, action: onAction }, window);

const menus = new Menus(uiRoot, {
  session,
  settings: () => settings,
  set: setting,
  sound,
  enter: () => {
    if (session.phase === PHASE_LOBBY) screen = screen === 'start' ? 'lobby' : 'start';
    else screen = 'lobby';
  },
  career: () => stats.total,
  newBest: () => stats.newBest,
  records: (t) => stats.records(t),
  connection: () => {
    if (netStatus === 'online') return { text: `Connected. ${session.peers.size} in the room`, kind: 'ok' };
    if (netStatus === 'closed') return { text: BYE_TEXT[netDetail] ?? netDetail, kind: 'bad' };
    return { text: netStatus === 'reconnecting' ? 'Reconnecting...' : 'Connecting...', kind: 'wait' };
  },
});

// Starts the demo drive for the start screen: a few karts lapping the road.
function demoViews(time: number): KartView[] {
  const t = session.track;
  const out: KartView[] = [];
  for (let i = 0; i < 4; i++) {
    const s = time * 27 - i * 26 + 40;
    const p = t.at(s, Math.sin(time * 0.4 + i * 2) * 3.5);
    const q = t.at(s + 2, Math.sin(time * 0.4 + i * 2) * 3.5);
    out.push({
      slot: i, id: `demo${i}`, name: '', color: (i * 2 + 1) % MAX_RACERS, x: p.x, z: p.z, y: p.y, yaw: Math.atan2(q.x - p.x, q.z - p.z), pitch: 0, speed: 27, flags: 0, me: false, bot: true,
      steer: 0, wheel: s / 0.4, spin: -1, drift: 0, driftLevel: 0, boost: false, comet: false, shield: false, parked: false,
    });
  }
  return out;
}

function particles(views: KartView[], dt: number): void {
  const f = scene.fx;
  for (const v of views) {
    const sin = Math.sin(v.yaw);
    const cos = Math.cos(v.yaw);
    const vx = sin * v.speed;
    const vz = cos * v.speed;
    const rate = (n: number): number => {
      const acc = (fxAcc.get(v.slot) ?? 0) + n * dt;
      const k = Math.floor(acc);
      fxAcc.set(v.slot, acc - k);
      return k;
    };
    if (v.drift !== 0) {
      const level = v.me ? v.driftLevel - 1 : 1;
      for (let k = rate(55); k > 0; k--) {
        const side = k % 2 === 0 ? 1 : -1;
        f.spark(v.x - sin * 1.2 + cos * 0.95 * side, v.y + 0.25, v.z - cos * 1.2 - sin * 0.95 * side, vx, vz, level);
      }
    }
    if (v.boost) {
      for (let k = rate(80); k > 0; k--) f.flame(v.x - sin * 1.9, v.y + 0.45, v.z - cos * 1.9, vx, vz);
    }
    if (v.comet) for (let k = rate(70); k > 0; k--) f.comet(v.x - sin * 2.6, v.y + 0.6, v.z - cos * 2.2, vx, vz, k);
    if (v.spin >= 0) {
      for (let k = rate(30); k > 0; k--) f.smoke(v.x, v.y, v.z);
    }
    if (v.me && session.driver.k.offroad && v.speed > 8) {
      for (let k = rate(40); k > 0; k--) f.dust(v.x - sin * 1.4, v.y, v.z - cos * 1.4, vx, vz, DUST[session.def.theme]);
    }
  }
}

function audio(views: KartView[], inRace: boolean, speedAbs: number): void {
  const me = views.find((v) => v.me);
  sound.engineUpdate(Math.min(1.3, speedAbs / session.top), Math.max(0, controls.throttle), !!me?.boost, inRace && !!me);
  sound.driftUpdate(!!me && me.drift !== 0 && inRace, me?.driftLevel ?? 0);
  const cam = scene.camera;
  const rx = Math.cos(cam.rotation.y);
  const rz = -Math.sin(cam.rotation.y);
  const others = views.filter((v) => !v.me && !v.parked).map((v) => {
    const dx = v.x - cam.position.x;
    const dz = v.z - cam.position.z;
    return { dist: Math.hypot(dx, dz), pan: (dx * rx + dz * rz) / (Math.hypot(dx, dz) + 1), speedFrac: Math.abs(v.speed) / session.top };
  }).sort((a, b) => a.dist - b.dist).slice(0, 4);
  sound.othersUpdate(inRace ? others : []);
}

function frame(): void {
  requestAnimationFrame(frame);
  const now = performance.now();
  const dt = Math.min(0.25, (now - lastFrame) / 1000);
  lastFrame = now;
  input.poll(now);
  const phase = session.phase;
  const inRace = phase === PHASE_COUNTDOWN || phase === PHASE_RACING;
  const modal = menus.modalOpen;
  input.menuMode = !inRace || !!modal;
  const padOn = inRace && !modal && !session.spectating && (touchDevice || touchPad.used);
  input.touch = padOn && ((phase === PHASE_RACING && autoGas) || touchPad.used) ? touchPad.state : null;
  touchPad.show(padOn);
  hud.root.classList.toggle('touch', padOn);
  controls = inRace && !modal ? input.controls(dt) : { throttle: 0, steer: 0, drift: false };
  session.input = controls;
  session.update(dt);
  const stuck = stuckHint.update(dt, Math.hypot(session.driver.k.vx, session.driver.k.vz) * 3.6 * 1.15, controls.throttle > 0.5, phase === PHASE_RACING && !modal && !session.spectating && !finishedShown);
  if (stuck) session.notice(padOn ? 'Stuck? Tap Reset' : 'Stuck? Press R');

  if (session.def.id !== sceneTrack) {
    sceneTrack = session.def.id;
    scene.setTrack(session.def, session.track);
    hud.setTrack(session.track);
  }
  if (phase !== lastPhase) {
    lastPhase = phase;
    if (phase === PHASE_LOBBY && screen === 'start') sound.startMusic('menu', 0);
  }

  const racing = phase === PHASE_RACING;
  menus.show(phase === PHASE_LOBBY ? screen : phase === PHASE_RESULTS ? 'results' : 'none');
  hud.show(inRace);
  const showStart = phase === PHASE_LOBBY && screen === 'start';
  const views = showStart || !session.meta ? demoViews(now / 1000) : session.views(1);
  scene.signHidden = phase === PHASE_COUNTDOWN;
  scene.top = session.top;
  scene.podLayer.top = session.top;
  scene.tick(dt);
  scene.setKarts(views);
  scene.setSlicks(showStart || phase === PHASE_LOBBY ? [] : session.slicks);
  scene.setPods(showStart || phase === PHASE_LOBBY ? [] : session.pods, Math.min(0.2, Math.max(0, (now - session.podsAt) / 1000)), session.mySlot);
  scene.setBoxes(showStart || phase === PHASE_LOBBY ? 0xffffffff : session.boxes);
  const me = views.find((v) => v.me);
  if (inRace || phase === PHASE_RESULTS) {
    const standings = session.standings();
    let target: KartView | undefined = me;
    if (session.spectating || !me) {
      const moving = standings.find((s) => views.some((v) => v.slot === s.slot && Math.abs(v.speed) > 1));
      if (session.watchSlot < 0 && (moving || phase === PHASE_RESULTS) && standings[0]) session.watchSlot = (moving ?? standings[0]).slot;
      target = views.find((v) => v.slot === session.watchSlot) ?? views[0];
    }
    if (phase === PHASE_RESULTS) {
      const w = target ?? views[0];
      if (w) scene.orbit(w.x, w.y, w.z, 11, 4.2, now / 4500);
      if (w && session.phase === PHASE_RESULTS && now % 600 < 30) scene.fx.confetti(w.x, w.y, w.z);
    } else if (target) {
      if (needSnap) {
        scene.snapChase(target);
        needSnap = false;
      }
      scene.chase(target, dt, target.boost, !settings.shake || prefersLessMotion());
    }
    if (inRace) updateHud(views, standings, target, racing);
  } else if (showStart) {
    scene.fly(now / 1000 * 22, 12, 5.5);
  } else {
    const g = session.track.at(-14, 0);
    scene.orbit(g.x, g.y, g.z, 17, 5, now / 5200);
  }
  tags.place(views, inRace);
  particles(views, dt);
  audio(views, racing, session.driver ? Math.hypot(session.driver.k.vx, session.driver.k.vz) : 0);
  if (stats.pending()) void stats.flush(now);
  menus.update();
  scene.render();
}

let warnAt = 0;

function warnBeep(level: number): void {
  if (level <= 0) return;
  const now = performance.now();
  if (now - warnAt < 900 - 650 * level) return;
  warnAt = now;
  sound.warn(level);
}

function updateHud(views: KartView[], standings: ReturnType<Session['standings']>, me: KartView | undefined, racing: boolean): void {
  const total = session.meta?.racers.length ?? 1;
  const watching = session.spectating;
  const mine = watching ? standings.find((s) => s.slot === me?.slot) : standings.find((s) => s.me);
  const k = session.driver.k;
  const done = !watching && !!mine && mine.finishMs >= 0;
  const tableOn = input.isDown('Tab');
  void tableHeld;
  tableHeld = tableOn;
  const spectating = session.spectating ? views.find((v) => v.slot === session.watchSlot)?.name ?? '' : null;
  const threat = !watching && racing ? session.threat() : null;
  warnBeep(threat?.level ?? 0);
  const end = racing && !watching ? endClock(standings, session.clockMs(), session.endsAt) : null;
  const endNote = end ? { text: endText(end, !done), seconds: end.seconds } : null;
  hud.update({
    speed: me ? Math.abs(me.speed) : 0,
    speedFrac: me ? Math.abs(me.speed) / session.top : 0,
    mph: settings.mph,
    lap: mine ? Math.min(session.meta?.laps ?? 3, mine.lap) : 0,
    laps: session.meta?.laps ?? 3,
    place: mine?.place ?? 1,
    total,
    lapMs: session.lapMs,
    bestMs: session.bestMs,
    raceMs: racing ? Math.max(0, done && mine ? mine.finishMs : session.clockMs()) : 0,
    item: racing && !watching ? session.myItem() : 0,
    driftLevel: !watching && me && me.driftLevel > 0 ? me.driftLevel : 0,
    driftFrac: watching || k.drift === 0 ? 0 : Math.min(1, k.driftT / DRIFT_T3),
    wrong: !watching && racing && session.driver.wrongWay && !done,
    toast: netStatus === 'reconnecting' && session.phase !== PHASE_LOBBY ? 'Reconnecting' : session.toast,
    standings: standings.map((s) => ({ ...s, place: s.place })),
    dots: views.map((v) => ({ x: v.x, z: v.z, color: v.color, me: v.me, bot: v.bot, slot: v.slot })),
    spectating,
    needFocus: !document.hasFocus() && !params.test,
    hint: hintKind(touchPad.root.classList.contains('on'), touchFirst(), input.lastDevice === 'pad'),
    alert: threat,
    endText: endNote?.text ?? '',
    endUrgent: !!endNote && endNote.seconds <= 10 && !done,
  });
  void tableOn;
  void finishedShown;
  void FLAG_DONE;
}

function resize(): void {
  scene.resize(window.innerWidth, window.innerHeight);
  hud.setTrack(session.track);
}
window.addEventListener('resize', resize);
resize();
applySettings();

const unlock = (): void => {
  sound.unlock();
  canvas.focus();
  if (session.phase === PHASE_LOBBY) sound.startMusic('menu', 0);
};
window.addEventListener('pointerdown', unlock);
window.addEventListener('keydown', unlock, { once: true });
window.focus();

function startNet(): void {
  if (params.solo) {
    session.onWelcome({ you: 'solo', host: 'solo', peers: [{ id: 'solo', name: 'You' }], maxPlayers: MAX_RACERS });
    netStatus = 'online';
    return;
  }
  if (!params.ticket || !params.socket) {
    netStatus = 'closed';
    netDetail = 'This page was opened without its invitation, which a reload removes. Close it and press Play in the app to join again.';
    return;
  }
  net = new Net(params.socket, params.ticket, {
    onWelcome: (w) => {
      session.onWelcome(w);
      void prefs.connected();
      void stats.load();
    },
    onFrame: (o) => { store.receive(o); },
    onDown: () => store.closed(),
    onJoin: (p) => session.onJoin(p),
    onLeave: (id) => session.onLeave(id),
    onHost: (id) => session.onHost(id),
    onMsg: (from, d) => session.onMsg(from, d),
    onStatus: (s, d) => {
      netStatus = s;
      netDetail = d;
      session.setLine(s === 'online');
    },
  }, (url) => new WebSocket(url) as never, () => performance.now(), NET_CONFIG);
  net.connect();
  watchVisibility(document, { flushForYield: () => { void prefs.flush(); session.setHidden(true); }, resync: () => session.setHidden(false) }, net);
  const keep = (): void => {
    void prefs.flush();
    void stats.flush(performance.now(), true);
  };
  window.addEventListener('pagehide', keep);
}

startNet();
requestAnimationFrame(frame);

if (params.test) {
  (window as unknown as Record<string, unknown>).__rally = { session, scene, menus, hud, touchPad, settings, input, sound, stats, setScreen: (s: 'start' | 'lobby') => { screen = s; }, tracks: TRACKS };
}
