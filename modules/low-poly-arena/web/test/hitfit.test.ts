import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Matrix4, Vector3, type InstancedMesh } from 'three';
import { FoeRenderer } from '../src/render/foemesh.ts';
import { hitFoe, HIT_PAD } from '../src/survival/foehit.ts';
import { FOES, KIND_NAMES, ST_CHARGE, ST_CHASE, ST_CLIMB, ST_STAGGER, ST_STRIKE, ST_STUN, ST_TEAR, ST_WALK, ST_WINDUP } from '../src/survival/foes.ts';
import type { FoeView } from '../src/survival/mirror.ts';
import { mulberry32 } from '../../../../web-shared/src/util.ts';

const STATES = [ST_WALK, ST_CHASE, ST_WINDUP, ST_STRIKE, ST_CLIMB, ST_TEAR, ST_STAGGER, ST_STUN, ST_CHARGE];
// A shot may land this far from anything drawn, at the most, however the foe is moving.
const MOST_GENEROUS = 0.2;
// ...and for a big foe, a fifth of its height, since a long arm swings further than a short one.
const PER_HEIGHT = 0.2;
const SAMPLES = 8;
// Surface points to a square metre, enough that no point of a big flat side is far from one.
const DENSITY = 300;

const view = (kind: number, state: number, age: number): FoeView => ({ id: 1, kind, x: 3, y: 0, z: -2, yaw: 0.9, state, hp: 1, phase: 0, speed: 1, dying: 0, cast: 0, age });

// Points all over the surface of everything drawn for one foe, bodies and glowing lenses and wire limbs alike.
function surface(r: FoeRenderer, rnd: () => number): Vector3[] {
  const out: Vector3[] = [];
  const at = new Matrix4();
  for (const m of r.group.children as InstancedMesh[]) {
    if (m.count === 0) continue;
    m.getMatrixAt(0, at);
    const pos = m.geometry.getAttribute('position');
    const index = m.geometry.getIndex();
    const tris = index ? index.count / 3 : pos.count / 3;
    const vert = (i: number): Vector3 => new Vector3().fromBufferAttribute(pos, index ? index.getX(i) : i);
    for (let t = 0; t < tris; t++) {
      const [a, b, c] = [vert(t * 3), vert(t * 3 + 1), vert(t * 3 + 2)];
      const area = new Vector3().crossVectors(b.clone().sub(a), c.clone().sub(a)).length() / 2;
      for (let k = 0; k < Math.min(200, Math.max(SAMPLES, Math.ceil(area * DENSITY))); k++) {
        const u = rnd();
        const v = rnd() * (1 - u);
        out.push(a.clone().multiplyScalar(1 - u - v).addScaledVector(b, u).addScaledVector(c, v).applyMatrix4(at));
      }
      out.push(a.clone().applyMatrix4(at));
    }
  }
  return out;
}

function posed(kind: number, state: number, steps: number, struck = false): { v: FoeView; points: Vector3[] } {
  const r = new FoeRenderer(false);
  const v = view(kind, state, 0);
  for (let i = 0; i < steps; i++) {
    v.age = i * 0.05;
    if (struck && i % 4 === 3) v.hp -= 0.01;
    r.update([v], 0.05);
  }
  return { v, points: surface(r, mulberry32(kind * 31 + state)) };
}

for (const kind of FOES.map((_, k) => k)) {
  test(`a shot at the drawn ${KIND_NAMES[kind]} lands in every state it is seen in`, () => {
    let worst = 0;
    for (const state of STATES) {
      for (const steps of [1, 7, 13]) {
        const { v, points } = posed(kind, state, steps);
        // A joint raised over the head or swung wide is drawn out of the box it is tested as: those points are counted against the pad of the kind.
        let missed = 0;
        for (const p of points) {
          const from = new Vector3(v.x + Math.sin(2.1) * 1.5, p.y + 0.3, v.z + Math.cos(2.1) * 1.5);
          const d = p.clone().sub(from);
          const len = d.length();
          d.normalize();
          const hit = hitFoe(from.x, from.y, from.z, d.x, d.y, d.z, kind, v);
          if (!hit || hit.t > len + 0.02) missed++;
        }
        worst = Math.max(worst, missed / points.length);
      }
    }
    assert.ok(worst < 0.02, `${(worst * 100).toFixed(1)}% of what is drawn cannot be hit`);
  });

  test(`a shot at the ${KIND_NAMES[kind]} that lands is never far from what is drawn`, () => {
    const rnd = mulberry32(5 + kind);
    let worst = 0;
    let at = '';
    for (const state of [ST_WALK, ST_WINDUP]) {
      const seen = [1, 5, 9, 14, 20, 27].flatMap((steps) => [posed(kind, state, steps), posed(kind, state, steps, true)]);
      const v = seen[0].v;
      const points = seen.flatMap((s) => s.points);
      for (let i = 0; i < 400; i++) {
        const a = rnd() * Math.PI * 2;
        const from = new Vector3(v.x + Math.sin(a) * 4, rnd() * 2, v.z + Math.cos(a) * 4);
        const to = new Vector3(v.x + (rnd() - 0.5) * 1.6, rnd() * FOES[kind].height, v.z + (rnd() - 0.5) * 1.6);
        const d = to.sub(from).normalize();
        const hit = hitFoe(from.x, from.y, from.z, d.x, d.y, d.z, kind, v);
        if (!hit) continue;
        const where = from.clone().addScaledVector(d, hit.t);
        let gap = Infinity;
        for (const p of points) gap = Math.min(gap, p.distanceTo(where));
        if (gap > worst) {
          worst = gap;
          at = `${state} ${[...where.toArray()].map((n) => n.toFixed(2))} head ${hit.head} mul ${hit.mul}`;
        }
      }
    }
    console.log(`${KIND_NAMES[kind]} worst ${worst.toFixed(2)} ${at}`);
    assert.ok(worst <= MOST_GENEROUS + PER_HEIGHT * FOES[kind].height + 2 * HIT_PAD[kind], `a hit ${worst.toFixed(2)} m from anything drawn`);
  });
}

test('the low quick foes are the most forgiving', () => {
  assert.ok(Math.min(HIT_PAD[1], HIT_PAD[7]) >= Math.max(...HIT_PAD.filter((_, k) => k !== 1 && k !== 7)));
});
