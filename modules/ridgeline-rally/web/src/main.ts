import { Sound } from './audio.ts';
import { Stats, type CareerStore } from './career.ts';
import { BYE_TEXT, COLORS, MAX_RACERS, PHASE_COUNTDOWN, PHASE_LOBBY, PHASE_RACING, PHASE_RESULTS } from './consts.ts';
import { Input, type Action, type Nav } from './input.ts';
import { DRIFT_T2, TOP_SPEED, type Controls } from './kart.ts';
import { Net, type NetStatus } from './net.ts';
import { Prefs, DEFAULTS, type Settings } from './prefs.ts';
import { watchVisibility } from './presence.ts';
import { Scene3D } from './render/scene.ts';
import { Session, type Fx, type KartView } from './session.ts';
import { createStore } from './store.js';
import { TRACKS } from './trackdefs.ts';
import { fmtTime, ordinal } from './util.ts';
import { FLAG_DONE, ITEM_NAMES } from './wire.ts';
import { Hud } from './ui/hud.ts';
import { Menus } from './ui/menus.ts';
import { navigate } from './ui/nav.ts';
import { isTouchDevice, TouchPad } from './ui/touch.ts';
import { CSS } from './ui/styles.ts';
import { el, hex } from './ui/dom.ts';

interface Params { ticket: string; socket: string; solo: boolean; test: boolean }

function readParams(): Params {
  let raw = '';
  try { raw = location.hash.slice(1); } catch { raw = ''; }
  const q = new URLSearchParams(raw);
  try { history.replaceState(null, '', location.pathname + location.search); } catch { /* the page may not rewrite its URL */ }
  const socket = q.get('s') ?? '';
  return { ticket: (q.get('t') ?? '').slice(0, 512), socket: /^wss?:\/\//.test(socket) ? socket.slice(0, 1024) : '', solo: q.get('solo') === '1', test: q.get('test') === '1' };
}

const params = readParams();
const style = document.createElement('style');
style.textContent = CSS;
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
const touchDevice = isTouchDevice();
touchPad.onReset = () => session.respawn();
let screen: 'start' | 'lobby' = 'start';
let needSnap = true;
let sceneTrack = -1;
let lastPhase = -1;
let lastFrame = performance.now();
let lastReport = 0;
let alphaAcc = 0;
let finishedShown = false;
let tableHeld = false;
let controls: Controls = { throttle: 0, steer: 0, drift: false };
let tagPool = new Map<number, HTMLElement>();
const fxAcc = new Map<number, number>();

function setting<K extends keyof Settings>(key: K, value: Settings[K]): void {
  settings[key] = value;
  applySettings();
  prefs.changed();
}

function applySettings(): void {
  sound.setVolumes(settings.fx, settings.music);
  scene.setQuality(settings.quality);
  input.steerSpeed = settings.steer;
}

const prefs = new Prefs(kv, () => settings, (saved) => {
  Object.assign(settings, saved);
  applySettings();
  if (saved.color !== undefined && saved.color >= 0) session.setColorPref(saved.color);
});

const fx: Fx = {
  count(n) {
    if (n === 4) return;
    hud.flash(String(n), n === 1 ? '#ffd24a' : '#ffffff');
    sound.count(n);
  },
  go(perfect) {
    hud.flash('GO', '#7dffb0');
    sound.go(perfect);
    scene.kick(0.5);
  },
  pick(item) {
    sound.pick();
    if (item > 0) session.notice(`Got ${ITEM_NAMES[item]}`);
  },
  use(slot, item, mine) {
    if (mine) {
      sound.use(item);
      if (session.toast.startsWith('Got ')) session.toast = '';
    }
  },
  hit(slot, mine) {
    if (!mine) return;
    sound.hit();
    scene.kick(1);
    session.notice('Spun out');
    stats.spin();
  },
  lap(lap, ms, best) {
    sound.lap(best);
    session.notice(`Lap ${lap}   ${fmtTime(ms)}${best ? '   Best' : ''}`);
    stats.lap(session.def.id, ms);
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
  turbo(level) { sound.turbo(level); scene.kick(0.3); stats.turbo(); },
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
      steer: 0, wheel: s / 0.4, spin: -1, drift: 0, driftLevel: 0, boost: false, shield: false, parked: false,
    });
  }
  return out;
}

function placeTags(views: KartView[], on: boolean): void {
  const live = new Set<number>();
  if (on) {
    const shown: Array<{ x: number; y: number }> = [];
    const near: Array<{ v: KartView; p: ReturnType<Scene3D['project']> }> = [];
    for (const v of views) {
      if (v.me || !v.name) continue;
      const p = scene.project(v.x, v.y + 2.6, v.z);
      if (!p.behind && p.d <= 80) near.push({ v, p });
    }
    near.sort((a, b) => a.p.d - b.p.d);
    for (const { v, p } of near) {
      if (shown.some((o) => Math.abs(o.x - p.x) < 110 && Math.abs(o.y - p.y) < 26)) continue;
      shown.push(p);
      live.add(v.slot);
      let t = tagPool.get(v.slot);
      if (!t) {
        t = el('div', 'ntag', '', hud.tags);
        tagPool.set(v.slot, t);
      }
      const label = v.name.replace(' (bot)', '');
      if (t.textContent !== label) t.textContent = label;
      t.style.borderBottomColor = hex(COLORS[v.color % COLORS.length]);
      t.style.opacity = String(Math.max(0.35, 1 - p.d / 90));
      t.style.transform = `translate(${p.x.toFixed(0)}px,${p.y.toFixed(0)}px) translate(-50%,-100%)`;
      t.style.left = '0';
      t.style.top = '0';
    }
  }
  for (const [slot, t] of tagPool) {
    if (!live.has(slot)) {
      t.remove();
      tagPool.delete(slot);
    }
  }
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
    if (v.spin >= 0) {
      for (let k = rate(30); k > 0; k--) f.smoke(v.x, v.y, v.z);
    }
    if (v.me && session.driver.k.offroad && v.speed > 8) {
      for (let k = rate(40); k > 0; k--) f.dust(v.x - sin * 1.4, v.y, v.z - cos * 1.4, vx, vz, session.def.theme === 'harbour' ? 0xb9bcc2 : 0xa59878);
    }
  }
}

function audio(views: KartView[], inRace: boolean, speedAbs: number): void {
  const me = views.find((v) => v.me);
  sound.engineUpdate(Math.min(1.3, speedAbs / TOP_SPEED), Math.max(0, controls.throttle), !!me?.boost, inRace && !!me);
  sound.driftUpdate(!!me && me.drift !== 0 && inRace, me?.driftLevel ?? 0);
  const cam = scene.camera;
  const rx = Math.cos(cam.rotation.y);
  const rz = -Math.sin(cam.rotation.y);
  const others = views.filter((v) => !v.me && !v.parked).map((v) => {
    const dx = v.x - cam.position.x;
    const dz = v.z - cam.position.z;
    return { dist: Math.hypot(dx, dz), pan: (dx * rx + dz * rz) / (Math.hypot(dx, dz) + 1), speedFrac: Math.abs(v.speed) / TOP_SPEED };
  }).sort((a, b) => a.dist - b.dist).slice(0, 4);
  sound.othersUpdate(inRace ? others : []);
}

function frame(): void {
  const now = performance.now();
  const dt = Math.min(0.25, (now - lastFrame) / 1000);
  lastFrame = now;
  input.poll(now);
  const phase = session.phase;
  const inRace = phase === PHASE_COUNTDOWN || phase === PHASE_RACING;
  const modal = menus.modalOpen;
  input.menuMode = !inRace || !!modal;
  input.touch = touchPad.used ? touchPad.state : null;
  const padOn = inRace && !modal && !session.spectating && (touchDevice || touchPad.used);
  touchPad.show(padOn);
  hud.root.classList.toggle('touch', padOn);
  controls = inRace && !modal ? input.controls(dt) : { throttle: 0, steer: 0, drift: false };
  session.input = controls;
  session.update(dt);
  alphaAcc = session.driver ? 1 : 1;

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
  hud.show(inRace || (phase === PHASE_RESULTS && false));
  const showStart = phase === PHASE_LOBBY && screen === 'start';
  const views = showStart || !session.meta ? demoViews(now / 1000) : session.views(alphaAcc);
  scene.signHidden = phase === PHASE_COUNTDOWN;
  scene.tick(dt);
  scene.setKarts(views);
  scene.setSlicks(showStart || phase === PHASE_LOBBY ? [] : session.slicks);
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
      scene.chase(target, dt, target.boost, settings.shake);
    }
    if (inRace) updateHud(views, standings, target, racing);
  } else if (showStart) {
    scene.fly(now / 1000 * 22, 12, 5.5);
  } else {
    const g = session.track.at(-14, 0);
    scene.orbit(g.x, g.y, g.z, 17, 5, now / 5200);
  }
  placeTags(views, inRace);
  particles(views, dt);
  audio(views, racing, session.driver ? Math.hypot(session.driver.k.vx, session.driver.k.vz) : 0);
  if (stats.pending()) void stats.flush(now);
  menus.update();
  scene.render();
  if (now - lastReport > 2000) {
    lastReport = now;
    void 0;
  }
  requestAnimationFrame(frame);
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
  hud.update({
    speed: me ? Math.abs(me.speed) : 0,
    speedFrac: me ? Math.abs(me.speed) / TOP_SPEED : 0,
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
    driftFrac: watching || k.drift === 0 ? 0 : Math.min(1, k.driftT / DRIFT_T2),
    wrong: !watching && racing && session.driver.wrongWay && !done,
    toast: session.toast,
    standings: standings.map((s) => ({ ...s, place: s.place })),
    dots: views.map((v) => ({ x: v.x, z: v.z, color: v.color, me: v.me, bot: v.bot })),
    spectating,
    needFocus: !document.hasFocus() && !params.test,
    padHint: input.lastDevice === 'pad',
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
      void prefs.load();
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
    },
  }, (url) => new WebSocket(url) as never, () => performance.now());
  net.connect();
  watchVisibility(document, { flushForYield: () => { void prefs.save(); }, resync: () => { void 0; } }, net);
  const keep = (): void => {
    void prefs.save();
    void stats.flush(performance.now(), true);
  };
  window.addEventListener('pagehide', keep);
}

startNet();
requestAnimationFrame(frame);

if (params.test) {
  (window as unknown as Record<string, unknown>).__rally = { session, scene, menus, hud, touchPad, settings, input, sound, stats, setScreen: (s: 'start' | 'lobby') => { screen = s; }, tracks: TRACKS };
}
