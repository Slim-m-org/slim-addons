import { Audio3 } from './audio.ts';
import { lineOfSight, pelletDirs, rayEntity, raycastWorld, SHOT_ANGLE, SNIPER, WEAPONS } from './combat.ts';
import { Prefs, type Settings } from './prefs.ts';
import { watchVisibility } from './presence.ts';
import { BOTS_ALONE, BYE_TEXT, INTERP_DELAY_MS } from './consts.ts';
import { Input } from './input.ts';
import { Net, type NetStatus } from './net.ts';
import { Perf } from './perf.ts';
import type { PlayerInput } from './player.ts';
import { QUALITY, Renderer3D } from './render/scene3d.ts';
import { Session, type SessionFx, type Transport } from './session.ts';
import { Ui } from './ui/ui.ts';
import { clamp, dirFrom } from './util.ts';
import { groundAt } from './world.ts';
import { DEG_PER_COUNT, horizontalToVertical, zoomedFov, zoomLookScale } from './view.ts';
import { MAP_LABELS } from './maps.ts';
import type { ViewEnt } from './interp.ts';
import type { ShotRec } from './wire.ts';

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
const settings: Settings = { sens: 3, zoomSens: 1, fov: 105, volume: 0.7, quality: 2 };

const audio = new Audio3();
let renderer: Renderer3D | null = null;
let input: Input;
let started = false;
let session: Session;
let net: Net | null = null;
let views: ViewEnt[] = [];
let showScore = false;
let showPerf = false;
let stressLocal = false;
let deathBy: string | null = null;
let deathAt = 0;
let eyeY = 1.62;
let lean = 0;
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
let fovNow = 0;
let watchIdx = 0;
let watchHeld = false;
let autoQuality = true;
let cameraOverride: { x: number; y: number; z: number; yaw: number; pitch: number } | null = null;

const ui = new Ui(document.body, settings, params.theme, () => {
  applySettings();
  prefs.changed();
}, (c, v) => session.setOption(c, v));

const prefs = new Prefs({
  // A quality the game chose for itself is not the player's, so only a picked one is kept.
  read: () => ({ ...settings, quality: ui.qualityPicked ? settings.quality : undefined }),
  apply: (saved) => {
    Object.assign(settings, saved);
    ui.syncSettings(saved.quality !== undefined);
    applySettings();
  },
  send: (value) => net?.save(value) ?? false,
});

function applySettings(): void {
  audio.setVolume(settings.volume);
  renderer?.setQuality(settings.quality);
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
  hitMarker: (head, kill) => {
    ui.hitMarker(head, kill);
    audio.hit(head, kill);
  },
  hurt: (bearing) => {
    ui.damageFlash(bearing);
    audio.hurt();
  },
  killFeed: (f) => {
    ui.addFeed(f);
    if (f.victimSlot === session.mySlot) {
      deathBy = f.killerSlot === f.victimSlot ? '' : f.killer;
      deathAt = session.time;
    }
  },
  pickup: (kind) => {
    audio.pickup(kind);
    ui.showNotice(kind === 0 ? 'Health +50' : 'Ammo refilled');
  },
  round: (phase) => audio.round(phase === 1),
  died: () => audio.death(),
  respawned: () => {
    audio.spawn();
    deathBy = null;
  },
  fired: () => renderer?.vm.kick(session.me.weapon),
  reloadStarted: () => audio.reload(),
  landed: () => audio.land(),
  notice: (t) => t && ui.showNotice(t),
  mapChanged: (w) => {
    renderer?.setWorld(w);
    stressLocal = false;
    perf.reset(performance.now());
    ui.showNotice(`Map: ${MAP_LABELS[w.id]}`);
  },
};

function listenerPan(x: number, z: number): number {
  const me = session.me;
  const dx = x - me.body.x;
  const dz = z - me.body.z;
  const right = Math.cos(me.yaw) * dx - Math.sin(me.yaw) * dz;
  return right / Math.max(1, Math.hypot(dx, dz));
}

function onShot(rec: ShotRec, mine: boolean): void {
  const r = renderer;
  if (!r) return;
  const w = WEAPONS[rec.w];
  const o = [rec.o[0] / 100, rec.o[1] / 100, rec.o[2] / 100];
  const yaw = rec.yaw / SHOT_ANGLE;
  const pitch = rec.pitch / SHOT_ANGLE;
  const dist = Math.hypot(o[0] - session.me.body.x, o[2] - session.me.body.z);
  audio.shot(rec.w, mine ? 0 : dist, mine ? 0 : listenerPan(o[0], o[2]));
  let from = o;
  if (mine) {
    const f = dirFrom(yaw, pitch);
    const rx = Math.cos(yaw);
    const rz = -Math.sin(yaw);
    from = [o[0] + f[0] * 0.7 + rx * 0.17, o[1] + f[1] * 0.7 - 0.13, o[2] + f[2] * 0.7 + rz * 0.17];
  } else {
    const shooter = views.find((v) => v.slot === rec.slot);
    if (shooter) from = r.chars.muzzle(shooter);
  }
  const dirs = pelletDirs(yaw, pitch, rec.seed, w);
  const world = session.world;
  const shown = rec.w === 1 ? 4 : 1;
  for (let i = 0; i < Math.min(shown, dirs.length); i++) {
    const d = dirs[i];
    let best = w.range;
    let hitEnt = false;
    const wall = raycastWorld(world, o[0], o[1], o[2], d[0], d[1], d[2], w.range);
    if (wall) best = wall.t;
    for (const v of views) {
      if (!v.alive || v.slot === rec.slot) continue;
      const h = rayEntity(o[0], o[1], o[2], d[0], d[1], d[2], v, 0.05);
      if (h && h.t < best) {
        best = h.t;
        hitEnt = true;
      }
    }
    const end = [o[0] + d[0] * best, o[1] + d[1] * best, o[2] + d[2] * best];
    r.fx.tracer(from, end, rec.w === SNIPER ? 0.35 : undefined);
    if (best < w.range) {
      if (hitEnt) r.fx.burst(end, [-d[0], 0.3, -d[2]], 0xd8403a, 5, 3);
      else r.fx.burst(end, wall ? [wall.nx, wall.ny, wall.nz] : [0, 1, 0], 0xe8e0c8, 4, 3);
    }
  }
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
      net?.load();
      prefs.flush();
    },
    onSaved: (d) => prefs.onSaved(d),
    onStored: (ok) => prefs.onStored(ok),
    onJoin: (p) => session.onJoin(p),
    onLeave: (id) => session.onLeave(id),
    onHost: (id) => session.onHost(id),
    onMsg: (from, d) => session.onMsg(from, d),
    onStatus: (s, d) => {
      netStatus = s;
      netDetail = d;
      setStatusUi();
    },
  }, (url) => new WebSocket(url) as never, () => performance.now());
  net.connect();
  watchVisibility(document, session, net);
  document.addEventListener('visibilitychange', () => document.hidden && prefs.flush());
  window.addEventListener('pagehide', () => prefs.flush());
}

function boot(): void {
  session = new Session({ transport: makeTransport(), fx, bots: BOTS_ALONE });
  if (!hasWebGl()) {
    ui.fatal('WebGL is not available', 'This game draws in 3D with WebGL, and this browser or device has it turned off or does not support it. Try another browser, or enable hardware acceleration.');
    return;
  }
  try {
    renderer = new Renderer3D(ui.canvas, session.world, settings.quality);
  } catch {
    ui.fatal('WebGL could not start', 'The graphics context could not be created. Try restarting the app or enabling hardware acceleration.');
    return;
  }
  input = new Input(ui.canvas, {
    onLockChange: onLockChange,
    onToggleScore: (on) => (showScore = on),
    onTogglePerf: () => (showPerf = !showPerf),
    onToggleStress: toggleStress,
    lookScale: () => ((DEG_PER_COUNT * Math.PI) / 180) * settings.sens * zoomLookScale(fovNow || baseFov(), baseFov(), settings.zoomSens),
  });
  ui.onOverlayClick(() => beginPlay());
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
  started = true;
  session.playing = true;
  input.requestLock();
  if (!input.locked) window.setTimeout(() => settlePlayState(), 250);
}

function settlePlayState(): void {
  if (input.locked) return;
  if (input.lockFailed) {
    ui.hideOverlay();
    ui.showNotice('Mouse lock is not available here. Use the arrow keys to look and F to fire.');
  }
}

function onLockChange(locked: boolean): void {
  if (locked) ui.hideOverlay();
  else if (started && !input.lockFailed) refreshOverlay();
}

function toggleStress(): void {
  stressLocal = !stressLocal;
  session.setStress(stressLocal);
  renderer?.fx.setStress(stressLocal, session.world.half);
}

function refreshOverlay(): void {
  if (ui.fatalVisible()) return;
  const connected = session.ready() || netStatus === 'online';
  const text = started ? 'Paused. The match keeps running.' : 'Pick a map, then play with friends or bots.';
  ui.showOverlay(text, started ? 'Click to resume' : connected ? 'Click to play' : 'Connecting...', connected);
}

function whoRows(): Array<{ name: string; bot: boolean; color: string }> {
  const r = renderer;
  const rows = session.scoreboard();
  return rows.map((row) => {
    const c = r ? r.teamColor(row.slot, row.bot) : null;
    return { name: row.name, bot: row.bot, color: c ? `#${c.getHexString()}` : '#888' };
  });
}

function playerInput(dt: number): PlayerInput {
  const polled = input.poll(dt);
  lastDyaw = polled.dyaw;
  lastDpitch = polled.dpitch;
  const me = session.me;
  const active = input.active && me.alive;
  if (active) me.look(polled.dyaw, polled.dpitch);
  if (testInput) return { ...polled.input, ...testInput };
  if (!active) return { fwd: 0, side: 0, jump: false, sprint: false, crouch: false, fire: false, reload: false, weapon: -1, aim: false };
  const p = polled.input;
  const gun = WEAPONS[me.weapon];
  if (polled.wheel !== 0) {
    if (p.aim && gun.zoom.length > 1) zoomStep = clamp(zoomStep - polled.wheel, 0, gun.zoom.length - 1);
    else p.weapon = polled.wheel > 0 ? 1 : 0;
  }
  if (p.weapon >= 0) p.weapon = session.world.loadout[p.weapon] ?? -1;
  if (polled.switchToggle) p.weapon = session.world.loadout.find((w) => w !== me.weapon) ?? -1;
  return p;
}

function cameraState(alpha: number): { x: number; y: number; z: number; yaw: number; pitch: number; roll: number } {
  const me = session.me;
  if (!me.placed) return session.queued && started ? followCamera() : overviewCamera();
  const x = me.prev.x + (me.body.x - me.prev.x) * alpha;
  const z = me.prev.z + (me.body.z - me.prev.z) * alpha;
  const y = me.prev.y + (me.body.y - me.prev.y) * alpha;
  const target = me.body.crouch ? 1.1 : 1.62;
  eyeY += (target - eyeY) * Math.min(1, 0.3);
  let roll = lean;
  let eye = eyeY + me.stepOffset;
  if (!me.alive && me.placed) {
    const t = Math.min(1, (session.time - deathAt) / 600);
    eye = eyeY * (1 - 0.75 * t);
    roll = lean + 0.9 * t;
  }
  return { x, y: y + eye, z, yaw: me.viewYaw(), pitch: me.viewPitch(), roll };
}

// Before the first spawn: a slow flight around the map.
function overviewCamera(): { x: number; y: number; z: number; yaw: number; pitch: number; roll: number } {
  const w = session.world;
  const a = session.time / 24000 + 0.7;
  const r = w.terrain ? 62 : 25;
  const x = Math.sin(a) * r;
  const z = Math.cos(a) * r;
  return { x, y: w.terrain ? groundAt(w, x, z) + 21 : 13, z, yaw: a, pitch: w.terrain ? -0.28 : -0.45, roll: 0 };
}

// Waiting for a seat: look over the shoulder of somebody who is playing.
function followCamera(): { x: number; y: number; z: number; yaw: number; pitch: number; roll: number } {
  const playing = views.filter((v) => v.alive && !v.watching);
  if (playing.length === 0) return overviewCamera();
  const v = playing[watchIdx % playing.length];
  const d = dirFrom(v.yaw, v.pitch * 0.5);
  const eye = v.y + 2.1;
  const wall = raycastWorld(session.world, v.x, eye, v.z, -d[0], -d[1], -d[2], 4.5);
  const back = Math.max(0.3, (wall?.t ?? 4.5) - 0.3);
  return { x: v.x - d[0] * back, y: eye - d[1] * back, z: v.z - d[2] * back, yaw: v.yaw, pitch: v.pitch * 0.5, roll: 0 };
}

function frame(nowMs: number): void {
  requestAnimationFrame(frame);
  const r = renderer;
  if (!r) return;
  const dtMs = Math.min(100, nowMs - lastFrame);
  lastFrame = nowMs;
  const dt = dtMs / 1000;
  perf.push(dtMs);
  if (autoQuality && !ui.qualityPicked && perf.shouldStepDown(dtMs, nowMs) && settings.quality > 0) {
    settings.quality--;
    r.setQuality(settings.quality);
    if (ui.qualitySelect) ui.qualitySelect.value = String(settings.quality);
    ui.showNotice(`Quality lowered to ${QUALITY[settings.quality].label} to keep up`);
  }

  input.active = started && !ui.overlayVisible();
  const pin = playerInput(dt);
  if (pin.fire && !watchHeld && session.queued) watchIdx++;
  watchHeld = pin.fire;
  sprinting = pin.sprint && pin.fwd > 0 && !pin.aim;
  const side = pin.side;
  lean += (-side * 0.012 - lean) * Math.min(1, dt * 8);
  session.update(dt, pin);
  views = session.views();
  const me = session.me;

  if (!started || ui.overlayVisible()) {
    ui.setWho(whoRows());
    if (!started || !input.locked) refreshOverlay();
  }
  if (netStatus === 'reconnecting') ui.setBanner('Reconnecting...');
  else if (session.queued && started) ui.setBanner('Waiting for your turn. Click to switch player');
  else if (!session.ready() && netStatus === 'online' && started) ui.setBanner('Joining the arena...');
  else ui.setBanner(null);

  const gun = WEAPONS[me.weapon];
  const scoped = me.weapon === SNIPER && me.aim > 0.85 && me.alive && me.placed && !cameraOverride;
  const zoom = gun.zoom[Math.min(zoomStep, gun.zoom.length - 1)] ?? 1;
  fovNow = cameraOverride ? baseFov() : zoomedFov(baseFov(), zoom, me.placed ? me.aim : 0);
  if (me.aim === 0) zoomStep = 0;
  ui.setMatchOptions(session.world.id, session.bots, netStatus === 'online');
  ui.setScope(scoped, zoom, scoped || !me.placed || (me.weapon === SNIPER && me.alive) || (me.aim > 0.5 && me.alive));
  audio.ambience(session.world.forest !== null && started, dt);

  const cam = cameraOverride ? { ...cameraOverride, roll: 0 } : cameraState(session.alpha());
  const speed = Math.hypot(me.body.vx, me.body.vz);
  audio.footstep(dt, speed, me.body.onGround && me.alive && input.active);
  const w = WEAPONS[me.weapon];
  r.render(
    { x: cam.x, y: cam.y, z: cam.z, yaw: cam.yaw, pitch: cam.pitch, roll: cam.roll, fov: fovNow, baseFov: baseFov() },
    views, session.time, dt, session.pickupMask,
    { speed, onGround: me.body.onGround, weapon: me.weapon, reloadFrac: me.reloading ? 1 - me.reloadLeft / w.reload : 0, dyaw: lastDyaw, dpitch: lastDpitch, alive: me.alive, sprinting, aim: me.aim },
    me.alive && me.placed && !scoped && !cameraOverride,
  );
  updateHud(w.name, w.reload);
  if (nowMs - perfAt > 250) {
    perfAt = nowMs;
    updatePerf(nowMs);
  }
  ui.setPerf(perfText, showPerf, stressLocal);
}

function updateHud(weaponName: string, reload: number): void {
  const me = session.me;
  const rows = session.scoreboard();
  ui.setPlaced(me.placed);
  ui.setHealth(me.alive ? session.hp : 0, session.protect && me.alive);
  ui.setAmmo(me.mag[me.weapon], me.reserve[me.weapon], weaponName, me.reloading ? 1 - me.reloadLeft / reload : 0);
  const mine = rows.find((r) => r.me);
  const top = rows[0];
  ui.setMatch(session.clockLeftMs(), top ? `${top.name} ${top.kills}` : 'No players yet', mine?.kills ?? 0, session.world.scoreLimit, rows.filter((r) => !r.watching && !r.queued).length < 2);
  const ended = session.match.phase === 1;
  ui.setScoreboard(rows, showScore && !ended);
  ui.setEnd(ended, rows[0]?.name ?? '', rows, Math.ceil(session.clockLeftMs() / 1000));
  if (!me.alive && me.placed && !ended) ui.setDeath(deathBy ?? '', Math.max(0, Math.ceil(3 - (session.time - deathAt) / 1000)));
  else ui.setDeath(null, 0);
  const items: Array<{ x: number; y: number; text: string; hp: number; bot: boolean }> = [];
  const r = renderer!;
  for (const v of views) {
    if (!v.alive || v.watching || !me.placed) continue;
    const d = Math.hypot(v.x - me.body.x, v.z - me.body.z);
    // Names give nobody away: not through walls, and in the forest only up close.
    if (d > (session.world.duel ? 18 : 55)) continue;
    const eye = me.eye();
    if (!lineOfSight(session.world, eye[0], eye[1], eye[2], v.x, v.y + 1.5, v.z)) continue;
    const p = r.project(v.x, v.y + (v.crouch ? 1.55 : 2.05), v.z);
    if (!p.visible) continue;
    items.push({ x: p.x, y: p.y, text: v.name, hp: v.hp, bot: v.bot });
  }
  ui.drawNames(items, window.innerWidth, window.innerHeight);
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
  (window as unknown as Record<string, unknown>).__arena = {
    session: () => session,
    net: () => net,
    renderer: () => renderer,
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
    setQuality: (q: number) => {
      autoQuality = false;
      settings.quality = q;
      applySettings();
    },
    camera: (c: typeof cameraOverride) => (cameraOverride = c),
    overlay: (on: boolean) => (on ? refreshOverlay() : ui.hideOverlay()),
    clamp,
  };
}

boot();
