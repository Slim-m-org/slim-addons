import assert from 'node:assert/strict';
import test from 'node:test';
import { Object3D, Vector3 } from 'three';
import { onBack } from '../src/render/bombcharge.ts';

test('the carried charge stands against the back at every heading', () => {
  for (const yaw of [0, Math.PI / 4, Math.PI / 2, 2.4, Math.PI, -1.1, -Math.PI / 2]) {
    const g = new Object3D();
    onBack(g, { x: 5, y: 0, z: -3, yaw, crouch: false });
    g.updateMatrixWorld(true);
    const axis = (v: Vector3): Vector3 => v.applyQuaternion(g.quaternion);
    const back = new Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    assert.ok(axis(new Vector3(0, 1, 0)).distanceTo(back) < 1e-6, `flat side faces back at yaw ${yaw}`);
    assert.ok(Math.abs(axis(new Vector3(0, 0, 1)).y) > 1 - 1e-6, `the slab's depth axis stands upright at yaw ${yaw}`);
    assert.ok(Math.abs(axis(new Vector3(1, 0, 0)).y) < 1e-6, `it is level across the shoulders at yaw ${yaw}`);
    assert.ok(Math.abs(g.position.x - (5 + back.x * 0.3)) < 1e-9 && Math.abs(g.position.z - (-3 + back.z * 0.3)) < 1e-9, `it sits behind the carrier at yaw ${yaw}`);
  }
});
