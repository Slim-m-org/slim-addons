import test from 'node:test';
import assert from 'node:assert/strict';
import { MeshBasicMaterial, MeshStandardMaterial, Quaternion, Raycaster, Vector3, type Group, type Mesh } from 'three';
import { SENTRY_GUN, SNIPER, WEAPONS, MELEE, STAB, SHELL_LEAD, loadedBy, reloadSeconds } from '../src/combat.ts';
import { shapeMaterials } from '../src/render/camo.ts';
import { GUN_MAKERS } from '../src/render/guns2.ts';
import { ViewModel, type VmState } from '../src/render/viewmodel.ts';
import { render, SOUNDS } from '../src/sound/bank.ts';
import { onsetOf } from '../src/sound/onset.ts';
import { Pending } from '../src/sound/pending.ts';
import { actionAt, drawCue, MAG, magPhases, reloadCues, shotCues, PUMP_LEN, shellFracs, tactical } from '../src/weapons/phases.ts';
import { SPECS } from '../src/weapons/specs.ts';
import { mulberry32 } from '../../../../web-shared/src/util.ts';

const NOT_HELD = [SENTRY_GUN, MELEE, STAB];
const HELD = WEAPONS.map((_, i) => i).filter((i) => !NOT_HELD.includes(i));
const GUNS = HELD.filter((i) => !WEAPONS[i].melee);
const mats = { dull: new MeshStandardMaterial(), metal: new MeshStandardMaterial(), glow: new MeshBasicMaterial(), body: new MeshStandardMaterial(), accent: new MeshStandardMaterial() };
const secsOf = (name: string): number => render(name, 48000, mulberry32(3)).length / 48000;
const draw = (i: number): number => WEAPONS[i].draw ?? 0.35;

test('every weapon has exactly one spec, at its own index', () => {
  assert.equal(SPECS.length, WEAPONS.length);
  SPECS.forEach((s, i) => assert.equal(s.id, i, WEAPONS[i].name));
});

test('every held gun is a list of parts within the triangle and draw call budget, with a muzzle in front', () => {
  for (const i of HELD) {
    const gun = GUN_MAKERS[i](mats);
    let tris = 0;
    let calls = 0;
    gun.group.traverse((o) => {
      const m = o as Mesh;
      if (!m.isMesh) return;
      calls++;
      tris += m.geometry.getAttribute('position').count / 3;
    });
    assert.ok(tris >= 200 && tris <= 2000, `${WEAPONS[i].name} is ${tris} triangles`);
    assert.ok(calls <= 12, `${WEAPONS[i].name} is ${calls} draw calls`);
    assert.ok(gun.muzzle < -0.2, `${WEAPONS[i].name} has its muzzle at ${gun.muzzle}`);
  }
});

test('every gun that aims has a sight whose point is on the middle of the screen', () => {
  const STILL: VmState = { speed: 0, onGround: true, weapon: 0, reloadFrac: 0, dyaw: 0, dpitch: 0, alive: true, sprinting: false, sliding: false, climbing: false, aim: 1, walked: 0, sunlit: 1, motion: 1 };
  for (const i of HELD.filter((w) => WEAPONS[w].zoom.length > 0)) {
    assert.ok(SPECS[i].view.look.parts.some((p) => p.part === 'sight'), `${WEAPONS[i].name} has a sight part`);
    const vm = new ViewModel();
    vm.resize(16 / 9, 105);
    for (let k = 0; k < 90; k++) vm.update(1 / 60, { ...STILL, weapon: i }, new Quaternion());
    vm.scene.updateMatrixWorld(true);
    vm.camera.updateMatrixWorld(true);
    const g = (vm as unknown as { guns: Array<{ group: Group; sight: number; sightZ: number }> }).guns[i];
    const ndc = g.group.localToWorld(new Vector3(0, g.sight, g.sightZ)).project(vm.camera);
    assert.ok(Math.hypot(ndc.x, ndc.y) < 0.002, `${WEAPONS[i].name} aims at ${ndc.x}, ${ndc.y}`);
  }
});

test('every held gun has a sound for its shot, reload, action, draw and an empty click', () => {
  assert.ok(SOUNDS.includes('dry'));
  for (const i of HELD) {
    const s = SPECS[i];
    assert.ok(SOUNDS.includes(`shot${i}`), `shot${i}`);
    assert.ok(SOUNDS.includes(s.draw.sound), `draw of ${WEAPONS[i].name}`);
    for (const c of [...shotCues(s), ...reloadCues(s.reload, 2, 3)]) assert.ok(SOUNDS.includes(c.sound), `${c.sound} of ${WEAPONS[i].name}`);
  }
});

test('a gun that can be reloaded has a plan for it, and one that cannot has none', () => {
  for (const i of GUNS) assert.equal(SPECS[i].reload !== null, WEAPONS[i].reload > 0 && WEAPONS[i].reserve > 0, WEAPONS[i].name);
});

test('every reload sound falls inside the reload, in order, at the gun part that makes it', () => {
  for (const i of GUNS.filter((g) => SPECS[g].reload)) {
    const w = WEAPONS[i];
    for (let have = 0; have < w.mag; have++) {
      const secs = reloadSeconds(w, have);
      const cues = reloadCues(SPECS[i].reload, secs, w.mag - have, w.shell ?? 0);
      assert.ok(cues.length >= 2, w.name);
      let last = 0;
      for (const c of cues) {
        // A one-at-a-time reload that is capped has its last rounds credited as it ends.
        const ok = w.shell ? c.at >= last && c.at <= secs : c.at > last && c.at + 0.05 <= secs;
        assert.ok(ok, `${w.name} ${c.sound} at ${c.at} of ${secs}`);
        last = c.at;
      }
    }
  }
});

test('magazine sounds land on the magazine leaving, seating and the bolt', () => {
  for (const i of GUNS) {
    const plan = SPECS[i].reload;
    if (plan?.kind !== 'mag') continue;
    const cues = reloadCues(plan, 1, 0);
    const at = (name: string): number => cues.find((c) => c.sound === name)!.at;
    assert.ok(at('magOut') >= MAG.outStart && at('magOut') <= MAG.outEnd, `${WEAPONS[i].name} mag out`);
    assert.ok(at('magIn') >= MAG.inStart && at('magIn') <= MAG.inEnd, `${WEAPONS[i].name} mag in`);
    if (plan.rack) assert.ok(at(plan.rack) >= MAG.pullStart && at(plan.rack) <= MAG.pullEnd, `${WEAPONS[i].name} bolt`);
  }
});

test('the sounds follow what the view model does on the reload', () => {
  const STILL: VmState = { speed: 0, onGround: true, weapon: 0, reloadFrac: 0, dyaw: 0, dpitch: 0, alive: true, sprinting: false, sliding: false, climbing: false, aim: 0, walked: 0, sunlit: 1, motion: 1 };
  for (const i of GUNS.filter((g) => SPECS[g].reload?.kind === 'mag' && SPECS[g].view.look.parts.some((p) => p.part === 'magazine' && p.kind !== 'rounds'))) for (const have of [0, WEAPONS[i].mag - 4]) {
    const vm = new ViewModel();
    const inner = vm as unknown as { guns: Array<{ mag: Group; action: Group | null; travel: number }> };
    const at = (frac: number): { mag: number; bolt: number } => {
      vm.update(1 / 60, { ...STILL, weapon: i, reloadFrac: frac, have }, new Quaternion());
      return { mag: inner.guns[i].mag.position.y, bolt: inner.guns[i].action?.position.z ?? 0 };
    };
    const plan = SPECS[i].reload;
    const cues = reloadCues(plan, 1, 0, 0, 1, magPhases(WEAPONS[i], have));
    for (const f of [0.01, 0.05, 0.1]) at(f);
    const out = cues.find((c) => c.sound === 'magOut')!.at;
    for (let f = 0.1; f < out; f += 0.01) at(f);
    assert.ok(at(out + 0.04).mag < -0.005, `${WEAPONS[i].name} has the magazine moving as it is heard coming out`);
    const seat = cues.find((c) => c.sound === 'magIn')!.at;
    for (let f = out; f < seat - 0.03; f += 0.01) at(f);
    assert.ok(at(seat).mag > -0.1, `${WEAPONS[i].name} has the magazine back as it is heard going in`);
    if (inner.guns[i].action && plan?.kind === 'mag' && plan.rack && !tactical(WEAPONS[i], have)) {
      const rack = cues.find((c) => c.sound === plan.rack)!.at;
      for (let f = seat; f < rack - 0.02; f += 0.01) at(f);
      assert.ok(at(rack).bolt > inner.guns[i].travel * 0.9, `${WEAPONS[i].name} has the bolt back as it is heard`);
    }
  }
});

test('a pump, bolt or rack after a shot is heard when it is worked, and is done before the next shot', () => {
  for (const i of GUNS) {
    const s = SPECS[i];
    if (!s.action) continue;
    const w = WEAPONS[i];
    const at = actionAt(s.action.cycle);
    assert.ok(at > s.action.cycle * 0.3 && at < s.action.cycle * 0.7, `${w.name} is heard mid-stroke`);
    assert.ok(at + secsOf(s.action.sound) <= w.interval + 0.05, `${w.name}: ${s.action.sound} ends at ${at + secsOf(s.action.sound)} of ${w.interval}`);
    assert.ok(s.action.cycle <= w.interval + 0.2, `${w.name} works its action within its interval`);
  }
});

test('the guns that work an action after a shot are the guns that cycle by hand', () => {
  const hand = GUNS.filter((i) => SPECS[i].action).map((i) => SPECS[i].cls).sort();
  assert.deepEqual(hand, ['crossbow', 'shotgun', 'sniper']);
});

test('a case falls after the shot and after the action, never during it', () => {
  for (const i of GUNS) {
    const s = SPECS[i];
    if (!s.brass) continue;
    assert.ok(s.brass.at > 0.25, `${WEAPONS[i].name} brass at ${s.brass.at}`);
    if (s.action) assert.ok(s.brass.at > actionAt(s.action.cycle), `${WEAPONS[i].name} ejects with the action`);
  }
});

test('the weapon is heard coming up while it comes up', () => {
  for (const i of HELD) {
    const cue = drawCue(SPECS[i], draw(i));
    assert.ok(cue.at > 0 && cue.at < draw(i), WEAPONS[i].name);
  }
});

test('shot sounds suit the class: a sniper rings long, a shotgun is deepest, a pistol is sharp and short', () => {
  const voice = (i: number): { secs: number; tail: number; thump: number; body: number } => {
    const v = SPECS[i].voice;
    assert.equal(v.kind, 'gun');
    if (v.kind !== 'gun') throw new Error('no voice');
    return { secs: v.secs, tail: v.tail[2], thump: v.thump[1], body: v.body[1] };
  };
  const [rifle, pump, sniper, pistol, smg, , lmg, , , , , carbine, cannon] = SPECS.map((_, i) => (SPECS[i].voice.kind === 'gun' ? voice(i) : null));
  assert.ok(sniper!.tail > rifle!.tail * 3 && sniper!.secs > 1.2);
  assert.ok(pump!.thump < rifle!.thump && cannon!.thump < pump!.thump && pump!.tail > pistol!.tail * 4);
  assert.ok(pistol!.secs < 0.6 && pistol!.body > rifle!.body);
  assert.ok(smg!.secs < rifle!.secs && smg!.tail < rifle!.tail);
  assert.ok(lmg!.thump < rifle!.thump && carbine!.tail <= rifle!.tail * 1.2);
  assert.equal(SPECS[SNIPER].mix.late, true, 'a rifle across a valley is heard after the bullet');
});

test('no synthesised tail is cut off by the sheet that holds it', () => {
  for (const i of GUNS) {
    const v = SPECS[i].voice;
    if (v.kind === 'gun') assert.ok(v.tail[2] * 3 <= v.secs, WEAPONS[i].name);
  }
});

test('a recorded gun clip is started where its sound is, not where its silence is', () => {
  const rate = 1000;
  const data = new Float32Array(2000);
  data[400] = 0.02;
  data[450] = 0.9;
  for (let i = 450; i < 600; i++) data[i] = 0.9 * Math.exp(-(i - 450) / 60);
  assert.ok(Math.abs(onsetOf(data, rate, 0, 2) - 0.447) < 0.005);
  assert.equal(onsetOf(new Float32Array(100), rate, 0, 0.1), 0);
  assert.equal(onsetOf(data, rate, 0.4, 1.4) < 0.1, true);
});

test('sounds scheduled for a gun can all be called off at once, once', () => {
  const stopped: number[] = [];
  const mk = (n: number): { stop(): void } => ({ stop: () => void stopped.push(n) });
  const p = new Pending<{ stop(): void }>();
  p.add(mk(1));
  p.add(null);
  p.add({ stop: () => { throw new Error('already ended'); } });
  p.add(mk(2));
  assert.equal(p.size, 3);
  p.stopAll();
  p.stopAll();
  assert.deepEqual(stopped, [1, 2]);
  assert.equal(p.size, 0);
});

test('a sound that has played out leaves the list on its own', () => {
  let end = (): void => {};
  const p = new Pending<{ stop(): void; addEventListener?(t: 'ended', f: () => void): void }>();
  p.add({ stop: () => {}, addEventListener: (_t, f) => (end = f) });
  assert.equal(p.size, 1);
  end();
  assert.equal(p.size, 0);
});

test('each shell is heard at the sim credit, the last just ahead of a forend stroke that ends with the reload', () => {
  for (const i of GUNS) {
    const w = WEAPONS[i];
    if (!w.shell) continue;
    for (let have = 0; have < w.mag; have++) {
      const n = w.mag - have;
      const secs = reloadSeconds(w, have);
      const cues = reloadCues(SPECS[i].reload, secs, n, w.shell);
      assert.equal(cues.length, n + 1);
      const last = cues[n - 1].at;
      assert.ok(Math.abs(last - (secs - PUMP_LEN)) < 1e-9, `${w.name} last round of ${n} at ${last} of ${secs}`);
      const gap = Math.min(w.shell, PUMP_LEN);
      cues.slice(0, n - 1).forEach((c, k) => {
        const credit = SHELL_LEAD + (k + 1) * w.shell!;
        const want = Math.min(credit, secs - PUMP_LEN - (n - 1 - k) * gap);
        assert.ok(Math.abs(c.at - want) < 1e-9, `${w.name} round ${k + 1} of ${n} at ${c.at}, wanted ${want}`);
        assert.ok(c.at <= credit + 1e-9 && c.at <= last, `${w.name} round ${k + 1} no later than its credit or the last round`);
      });
      const pump = cues[n].at;
      assert.ok(pump > last && pump + PUMP_LEN / 2 <= secs + 1e-9, `${w.name} pump at ${pump} of ${secs}`);
    }
  }
});

test('the view model strokes the forend inside the reload and shows as many rounds as the cues', () => {
  for (const i of GUNS) {
    const w = WEAPONS[i];
    if (!w.shell) continue;
    for (let have = 0; have < w.mag; have++) {
      for (let n = 1; n <= w.mag - have; n++) {
        const f = shellFracs(w.shell, reloadSeconds(w, have), n);
        assert.equal(f.rounds.length, n);
        assert.ok(f.strokeFrom < f.pump && f.pump < 1, `${w.name} have ${have} shells ${n}`);
      }
    }
  }
});

test('rounds are never stacked: every one is at least a gap after the one before, at any pace', () => {
  for (const i of GUNS) {
    const w = WEAPONS[i];
    if (!w.shell) continue;
    for (const scale of [1, 0.75, 0.5]) {
      for (let n = 1; n <= w.mag; n++) {
        const secs = reloadSeconds(w, w.mag - n) * scale;
        const rounds = reloadCues(SPECS[i].reload, secs, n, w.shell, scale).slice(0, n).map((c) => c.at);
        const gap = Math.min(w.shell, PUMP_LEN) * scale;
        rounds.slice(1).forEach((at, k) => assert.ok(at - rounds[k] >= gap - 1e-9, `${w.name} ${n} rounds at x${scale}: ${rounds[k]} then ${at}`));
      }
    }
  }
});

test('a reload with fewer rounds than the magazine has room for is timed by the rounds in the gun, and its last round goes in ahead of the stroke', () => {
  const w = WEAPONS[1];
  const secs = reloadSeconds(w, 3);
  assert.ok(Math.abs(secs - 1.25) < 1e-9);
  const cues = reloadCues(SPECS[1].reload, secs, 1, w.shell);
  assert.ok(Math.abs(cues[0].at - (1.25 - PUMP_LEN)) < 1e-9, `${cues[0].at}`);
  assert.ok(Math.abs(cues[1].at - (1.25 - PUMP_LEN / 2)) < 1e-9, `${cues[1].at}`);
});

test('a slowed reload stretches the cues with it, and fewer rounds in reserve mean fewer cues', () => {
  const w = WEAPONS[1];
  const base = reloadCues(SPECS[1].reload, reloadSeconds(w, 0), 6, w.shell);
  const slow = reloadCues(SPECS[1].reload, reloadSeconds(w, 0) * 1.5, 6, w.shell, 1.5);
  base.slice(0, 5).forEach((c, k) => assert.ok(Math.abs(slow[k].at - c.at * 1.5) < 1e-9));
  assert.equal(reloadCues(SPECS[1].reload, 1, 2, w.shell).length, 3);
});

test('the crossbow is cocked and then loaded', () => {
  const cues = reloadCues(SPECS[13].reload, 0.6, 1);
  assert.deepEqual(cues.map((c) => c.sound), ['rack', 'magIn']);
});

test('every weapon has a plain name that says what it is', () => {
  const old = ['VX-7', 'Scatter', 'Longbow', 'Tern', 'Wasp', 'Heron', 'Bulwark', 'Kestrel', 'Hush', 'Spindle', 'Cinder', 'Comet', 'Sunlance', 'Triad', 'Anvil'];
  for (const w of WEAPONS) assert.ok(old.every((o) => !w.name.includes(o)), w.name);
  assert.equal(new Set(WEAPONS.map((w) => w.name)).size, WEAPONS.length);
});

test('every weapon has sane stats', () => {
  for (const w of WEAPONS) {
    assert.ok(w.damage > 0 && w.interval > 0 && w.range > 0 && w.pellets >= 1 && w.mag >= 1 && w.reserve >= 0 && w.headMul >= 1, w.name);
    if (!w.melee && w.mag > 1 || w.reserve > 0) assert.ok(w.reload > 0, `${w.name} reloads`);
    if (w.zoom.length) assert.ok(w.zoom.every((z) => z > 1), `${w.name} zooms in`);
  }
});

test('with few rounds in reserve the loading hand rises at the one round that goes in, by the length of the reload that is under way', () => {
  const STILL: VmState = { speed: 0, onGround: true, weapon: 1, reloadFrac: 0, dyaw: 0, dpitch: 0, alive: true, sprinting: false, sliding: false, climbing: false, aim: 0, walked: 0, sunlit: 1, motion: 1 };
  const w = WEAPONS[1];
  const have = 3;
  const at = shellFracs(w.shell!, reloadSeconds(w, have), 1).rounds[0];
  const handAt = (r: number): number => {
    const vm = new ViewModel();
    vm.update(1 / 60, { ...STILL, reloadFrac: r, have, shells: 1 }, new Quaternion());
    return (vm as unknown as { left: { position: { y: number } } }).left.position.y;
  };
  assert.ok(handAt(at) - handAt(at - 0.12) > 0.03, `${handAt(at)} ${handAt(at - 0.12)}`);
});

test('the forend travels out and home inside the reload, and is still at the end of it', () => {
  const w = WEAPONS[1];
  const have = 0;
  const n = 6;
  const secs = reloadSeconds(w, have);
  const strokeFrom = (secs - PUMP_LEN) / secs;
  const STILL: VmState = { speed: 0, onGround: true, weapon: 1, reloadFrac: 0, dyaw: 0, dpitch: 0, alive: true, sprinting: false, sliding: false, climbing: false, aim: 0, walked: 0, sunlit: 1, motion: 1 };
  const slide = (r: number): number => {
    const vm = new ViewModel();
    vm.update(1 / 60, { ...STILL, reloadFrac: r, have, shells: n }, new Quaternion());
    const gun = (vm as unknown as { guns: Array<{ action?: { position: { z: number } } }> }).guns[1];
    return gun.action?.position.z ?? 0;
  };
  assert.ok(Math.abs(slide(strokeFrom - 0.02)) < 1e-6, 'home before the stroke');
  assert.ok(slide(strokeFrom + (1 - strokeFrom) / 2) > 0.02, 'drawn back mid stroke');
  assert.ok(Math.abs(slide(0.999)) < 0.01, 'home as the reload ends');
});

test('a scope is closed by glass at both ends, so nothing shows through its missing inside', () => {
  for (const [i, spec] of SPECS.entries()) {
    const part = spec.view.look.parts.find((p) => p.part === 'sight' && p.kind === 'scope');
    if (part?.part !== 'sight' || part.kind !== 'scope') continue;
    const gun = GUN_MAKERS[i](shapeMaterials());
    gun.group.updateMatrixWorld(true);
    for (const [z, dir] of [[1, -1], [-2, 1]]) {
      const hits = new Raycaster(new Vector3(0.002, part.y + 0.003, z), new Vector3(0, 0, dir)).intersectObject(gun.group, true);
      assert.ok(hits.length > 0, `${WEAPONS[i].name} from ${dir < 0 ? 'behind' : 'the front'}`);
    }
  }
});
