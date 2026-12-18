import { Audio } from './audio.ts';
import * as C from './consts.ts';
import { Demo } from './demo.ts';
import { Fx } from './fx.ts';
import { Input } from './input.ts';
import { Net } from './net.ts';
import { DEFAULT_PREFS, PrefsStore } from './prefs.ts';
import { Renderer } from './render.ts';
import { Session } from './session.ts';
import { Ui } from './ui.ts';
import type { UiModel } from './ui.ts';
import { BOT_NAMES } from './host.ts';
import { PH_COUNTDOWN, PH_LOBBY, PH_MATCH_END, PH_PLAYING, PH_ROUND_END } from './wire.ts';
import type { Member } from './wire.ts';

interface Params { ticket: string; socket: string; test: boolean; solo: boolean; adapt: boolean }

function readParams(): Params {
  let raw = '';
  try { raw = location.hash.slice(1); } catch { raw = ''; }
  const q = new URLSearchParams(raw);
  try { history.replaceState(null, '', location.pathname + location.search); } catch { /* the page may not rewrite its address */ }
  const socket = q.get('s') ?? '';
  return {
    ticket: (q.get('t') ?? '').slice(0, 512),
    socket: /^wss?:\/\//.test(socket) ? socket.slice(0, 1024) : '',
    test: q.get('test') === '1',
    solo: q.get('solo') === '1',
    adapt: q.get('adapt') === '1',
  };
}

const params = readParams();
const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

let screen: 'start' | 'play' = 'start';
let muted = false;
let net: Net | null = null;
let netStatus = 'connecting';
let netDetail = '';
let quiet = true;
let t = 0;
let uiDirty = true;

const canvas = document.createElement('canvas');
canvas.setAttribute('role', 'img');
canvas.setAttribute('aria-label', 'The pond');
document.body.appendChild(canvas);
const audio = new Audio();
const demo = new Demo(5);
const demoMembers: Member[] = BOT_NAMES.slice(0, demo.count).map((name, slot) => ({ id: `d${slot}`, slot, name, bot: true, wins: 0, ko: 0, falls: 0, late: false }));

const session: Session = new Session({
  send: (to, json) => (net ? net.send(to, json) : false),
  fx: (e) => fx.events(e),
  now: () => performance.now(),
});

const nameOf = (slot: number): string => (screen === 'start' ? demoMembers : session.state()?.members ?? []).find((m) => m.slot === slot)?.name ?? 'Someone';
const fx = new Fx({ sound: (n, p, x) => { if (!quiet) audio.play(n, p, x); } }, nameOf);

const prefs = new PrefsStore(() => { applyPrefs(); uiDirty = true; });
if (reduced) prefs.prefs = { ...DEFAULT_PREFS, shake: 0 };

function applyPrefs(): void {
  audio.setVolumes(prefs.prefs.sfx, prefs.prefs.music);
  fx.shakeScale = prefs.prefs.shake;
}

const input = new Input({
  onDash: () => { if (screen === 'play') session.pressDash(); },
  onUse: () => { if (screen === 'play') session.pressUse(); },
  onGesture: () => { audio.unlock(); },
  modalOpen: () => ui.modalOpen(),
}, document.body);

const ui = new Ui({
  play: () => { screen = 'play'; audio.unlock(); audio.startMusic(); fx.clear(); uiDirty = true; },
  menu: () => { screen = 'start'; uiDirty = true; },
  command: (c) => session.command(c),
  pref: (p) => prefs.set(p),
  mute: () => { muted = !muted; audio.setMuted(muted); uiDirty = true; },
  dash: () => session.pressDash(),
  use: () => session.pressUse(),
  click: () => { audio.unlock(); audio.play('click'); },
});

if (!canvas.getContext('2d')) {
  document.body.textContent = 'This browser cannot draw the game. Try another browser.';
  throw new Error('no 2d canvas');
}
const renderer = new Renderer(canvas, fx);
renderer.resize();
window.addEventListener('resize', () => renderer.resize());
applyPrefs();

function startNet(): void {
  if (params.solo) {
    session.onWelcome({ you: 'solo', host: 'solo', peers: [{ id: 'solo', name: 'You' }] });
    netStatus = 'online';
    return;
  }
  if (!params.ticket || !params.socket) {
    netStatus = 'closed';
    netDetail = 'This page needs to be opened from the app. Close it and press Play again.';
    return;
  }
  net = new Net(params.socket, params.ticket, {
    onWelcome: (w) => { session.onWelcome(w); if (net) prefs.attach(net); },
    onJoin: (p) => { session.onJoin(p); audio.play('join'); uiDirty = true; },
    onLeave: (id) => { session.onLeave(id); uiDirty = true; },
    onHost: (id) => { session.onHost(id); uiDirty = true; },
    onMsg: (from, d) => session.onMsg(from, d),
    onSaved: (d) => prefs.onSaved(d),
    onStatus: (s, d) => { netStatus = s; netDetail = d; uiDirty = true; },
  }, (url) => new WebSocket(url) as never, () => performance.now());
  net.connect();
  document.addEventListener('visibilitychange', () => {
    net?.setYield(document.hidden);
    if (document.hidden) prefs.flush();
  });
  window.addEventListener('pagehide', () => prefs.flush());
}

let prevPhase = -1;
let prevCount = -1;

let prevSimT = 0;

function stingOnShrink(simT: number): void {
  if (prevSimT < C.SHRINK_DELAY && simT >= C.SHRINK_DELAY) audio.play('shrink');
  prevSimT = simT;
}

function reactToPhase(phase: number, pt: number): void {
  const st = session.state();
  if (!st) return;
  if (phase === PH_COUNTDOWN) {
    const n = Math.ceil(C.COUNTDOWN - pt);
    if (phase !== prevPhase) fx.clear();
    if (n !== prevCount && n > 0 && screen === 'play') audio.play('tick');
    prevCount = n;
  }
  if (phase === prevPhase) return;
  const me = session.me();
  if (phase === PH_PLAYING && prevPhase === PH_COUNTDOWN) audio.play('go');
  else if (phase === PH_ROUND_END) audio.play(st.rw < 0 ? 'draw' : me && st.rw === me.slot ? 'roundwin' : 'click');
  else if (phase === PH_MATCH_END && prevPhase !== -1) {
    audio.play(me && st.win === me.slot ? 'matchwin' : 'roundwin');
    if (me) prefs.addMatch({ matches: 1, wins: st.win === me.slot ? 1 : 0, rounds: me.wins, kos: me.ko, falls: me.falls });
  }
  prevPhase = phase;
}

function model(frameHostPt: number): UiModel {
  const st = session.state();
  const me = session.me();
  return {
    screen,
    net: { status: netStatus, detail: netDetail },
    st: screen === 'play' ? st : null,
    you: session.you,
    name: me?.name ?? session.peers.get(session.you) ?? '',
    hostId: session.hostId,
    prefs: prefs.prefs,
    stats: prefs.stats,
    muted,
    idleLeft: Math.max(0, Math.ceil(C.MATCH_END_IDLE - frameHostPt)),
    humans: st ? st.members.filter((m) => !m.bot).length : 0,
    rtt: net ? Math.round(net.rttMs) : 0,
  };
}

let last = performance.now();
let uiAt = 0;

function tick(now: number): void {
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
  last = now;
  t += dt;
  const [mx, my] = input.move();
  session.setMove(screen === 'play' ? mx : 0, screen === 'play' ? my : 0);
  session.update(dt, now);
  const playing = screen === 'play';
  quiet = !playing;
  if (!playing) demo.update(dt, (e) => fx.events(e));
  fx.update(dt);
  if (!params.test || params.adapt) renderer.adapt(dt);
  const frame = playing ? session.frame(now) : demo.frame();
  const st = session.state();
  const members = playing ? st?.members ?? [] : demoMembers;
  const phase = playing ? session.phase() : PH_LOBBY;
  const pt = playing && frame ? frame.pt : 0;
  if (playing) reactToPhase(phase, pt);
  if (playing && frame && phase === PH_PLAYING) stingOnShrink(frame.simT);
  if (playing && frame && phase === PH_PLAYING) audio.setIntensity(1 - (frame.ring - C.R_END) / (C.R0 - C.R_END));
  const me = session.me();
  const rs = ui.reserve;
  renderer.setReserve(rs.left, rs.right, rs.bottom);
  renderer.render({
    frame, members, me: playing && me ? me.slot : -1, st: playing ? st : null, t, dt, hint: playing && (st?.rd ?? 9) <= 1, touch: input.touch, phase, phaseT: pt,
    spectating: !!me?.late,
  });
  if (uiDirty || now - uiAt > 100) {
    uiAt = now;
    uiDirty = false;
    ui.update(model(pt));
  }
  requestAnimationFrame(tick);
}

function exposeTestHooks(): void {
  (window as unknown as Record<string, unknown>).__bay = {
    session, ui, renderer, fx, prefs, input, demo, audio,
    play: () => (document.querySelector('[data-act="play"]') as HTMLElement | null)?.click(),
    screen: () => screen,
    status: () => ({ status: netStatus, detail: netDetail }),
    state: () => session.state(),
    frame: () => session.frame(performance.now()),
    force: (v: [number, number] | null) => input.force(v),
    dash: () => session.pressDash(),
    use: () => session.pressUse(),
    drop: () => net?.kick(),
    warp: (secs: number) => { if (session.host) session.host.sim.t += secs; },
  };
}

startNet();
if (params.test || params.solo) exposeTestHooks();
requestAnimationFrame(tick);
