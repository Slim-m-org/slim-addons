import test from 'node:test';
import assert from 'node:assert/strict';
import { MeshBasicMaterial, Quaternion, Raycaster, Vector3, type Group, type Mesh, type Object3D } from 'three';
import { WEAPONS } from '../src/combat.ts';
import { ViewModel, type VmState } from '../src/render/viewmodel.ts';
import { SPECS } from '../src/weapons/specs.ts';

const STILL: VmState = { speed: 0, onGround: true, weapon: 0, reloadFrac: 0, dyaw: 0, dpitch: 0, alive: true, sprinting: false, sliding: false, climbing: false, aim: 1, walked: 0, sunlit: 1, motion: 1 };
const FOVS = [80, 105, 120];

interface Inside { holder: Group; guns: Array<{ group: Group; sight: number; sightZ: number }>; left: Group; right: Group }

function settle(weapon: number, aim: number, fov = 105): { vm: ViewModel; inner: Inside } {
  const vm = new ViewModel();
  vm.resize(16 / 9, fov);
  const turn = new Quaternion();
  for (let i = 0; i < 90; i++) vm.update(1 / 60, { ...STILL, weapon, aim }, turn);
  const inner = vm as unknown as Inside;
  vm.scene.updateMatrixWorld(true);
  vm.camera.updateMatrixWorld(true);
  return { vm, inner };
}

// The guns a player holds with a sight to look along; the blade has none.
const GUNS = WEAPONS.map((_, i) => i).filter((i) => WEAPONS[i].zoom.length > 0);
const AIMABLE = GUNS;

test('every weapon that aims has its sight point on the centre of the screen at every field of view', () => {
  assert.equal(AIMABLE.length, 14);
  for (const w of GUNS) {
    for (const fov of FOVS) {
      const { vm, inner } = settle(w, 1, fov);
      const gun = inner.guns[w];
      const at = new Vector3(0, gun.sight, gun.sightZ);
      gun.group.localToWorld(at);
      assert.ok(at.z < -0.05, `weapon ${w}: the sight is in front of the camera (${at.z})`);
      const ndc = at.clone().project(vm.camera);
      assert.ok(Math.abs(ndc.x) < 0.002 && Math.abs(ndc.y) < 0.002, `weapon ${w} at fov ${fov} puts its sight at ${ndc.x.toFixed(4)}, ${ndc.y.toFixed(4)}`);
    }
  }
});

// The sight as modelled, found without asking the gun where it says it is: the floating dot or bead if it has one, else the top of the post.
function modelledSight(group: Group, z: number): { y: number; found: boolean } {
  const glow: number[] = [];
  let top = -1;
  group.traverse((o) => {
    const mesh = o as Mesh;
    if (!mesh.isMesh) return;
    const pos = mesh.geometry.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      if (Math.abs(pos.getX(i)) > 0.0075 || Math.abs(pos.getZ(i) - z) > 0.02) continue;
      if (mesh.material instanceof MeshBasicMaterial) glow.push(pos.getY(i));
      else top = Math.max(top, pos.getY(i));
    }
  });
  return glow.length ? { y: glow.reduce((a, b) => a + b, 0) / glow.length, found: true } : { y: top, found: top >= 0 };
}

test('the sight point is where the sight really is on the model, not just where the gun says', () => {
  for (const w of GUNS) {
    const { inner } = settle(w, 1);
    const gun = inner.guns[w];
    // A scope is looked along its tube, whose axis is the sight line; the rest have something modelled to look over.
    const scope = SPECS[w].view.look.parts.find((p) => p.part === 'sight' && p.kind === 'scope');
    const truth = scope && scope.part === 'sight' && scope.kind === 'scope' ? { y: scope.y, found: true } : modelledSight(gun.group, gun.sightZ);
    assert.ok(truth.found, `weapon ${w} has something to aim along at ${gun.sightZ}`);
    assert.ok(Math.abs(truth.y - gun.sight) <= 0.0025, `weapon ${w} aims at ${gun.sight} but its sight is at ${truth.y.toFixed(4)}`);
  }
});

test('nothing but the sight itself is on the line from the eye through the centre of the screen', () => {
  for (const w of GUNS) {
    const { inner } = settle(w, 1);
    const ray = new Raycaster(new Vector3(0, 0, 0), new Vector3(0, 0, -1));
    const hits = ray.intersectObjects([inner.guns[w].group, inner.left, inner.right] as Object3D[], true);
    const solid = hits.filter((h) => !((h.object as { material?: unknown }).material instanceof MeshBasicMaterial));
    assert.equal(solid.length, 0, `weapon ${w} has a solid part on the line of sight, ${solid[0]?.distance}`);
  }
});

test('the gun slides to the sight line and back without a jump, whatever the field of view', () => {
  for (const w of AIMABLE) {
    const vm = new ViewModel();
    const inner = vm as unknown as Inside;
    const turn = new Quaternion();
    let last: Vector3 | null = null;
    let worst = 0;
    for (let i = 0; i < 60; i++) vm.update(1 / 60, { ...STILL, weapon: w, aim: 0 }, turn);
    for (let i = 0; i <= 60; i++) {
      const aim = i <= 30 ? i / 30 : 1 - (i - 30) / 30;
      vm.update(1 / 60, { ...STILL, weapon: w, aim }, turn);
      vm.scene.updateMatrixWorld(true);
      const at = new Vector3(0, inner.guns[w].sight, inner.guns[w].sightZ);
      inner.guns[w].group.localToWorld(at);
      if (last) worst = Math.max(worst, at.distanceTo(last));
      last = at;
    }
    assert.ok(worst < 0.02, `weapon ${w} jumps ${worst} m in one frame`);
  }
});

test('halfway between hip and aimed the gun is between the two, not past either', () => {
  for (const w of AIMABLE) {
    const spot = (aim: number): Vector3 => {
      const { inner } = settle(w, aim);
      const p = new Vector3(0, inner.guns[w].sight, inner.guns[w].sightZ);
      return inner.guns[w].group.localToWorld(p);
    };
    const hip = spot(0);
    const half = spot(0.5);
    const full = spot(1);
    const total = hip.distanceTo(full);
    assert.ok(half.distanceTo(hip) < total && half.distanceTo(full) < total, `weapon ${w}`);
    assert.ok(Math.hypot(half.x, half.y) < Math.hypot(hip.x, hip.y) && Math.hypot(half.x, half.y) > Math.hypot(full.x, full.y), `weapon ${w} closes in on the centre`);
  }
});
