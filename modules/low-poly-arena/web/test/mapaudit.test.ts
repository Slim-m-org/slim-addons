import test from 'node:test';
import assert from 'node:assert/strict';
import { worldOf } from '../src/maps.ts';
import type { World } from '../src/world.ts';
import { drawnNotSolid, drawnTris, shotDisagreements, solidNotDrawn, walkIntoWalls } from './mapaudit.ts';

// Ceilings are what each map measures today; they only come down. Brine Works was 472 clusters, 480 shots on a drawn wall that was not there and 59 deep clips before the rim and fixtures were fixed.
// Pine Ridge gained a hollow timber, a stand and a bastion, whose bevelled blocks add undrawn solid edge faces and nothing floating.
// The Arena was rebuilt with cheap box drawings, so its ceilings came down; Brine Works gained a culvert and a sump house whose crate and pipe faces add solid faces drawn as one block.
// Tramway Square and Quarry Gate start at what they measured when they were first audited; Quarry Gate's drawn-front shots are the figure to bring down first.
const LIMITS: Array<{ id: number; name: string; clusters: number; drawnFront: number; clips: number; solid: number; shots: number }> = [
  { id: 0, name: 'Arena', clusters: 0, drawnFront: 0, clips: 0, solid: 105, shots: 0 },
  { id: 1, name: 'Pine Ridge', clusters: 0, drawnFront: 0, clips: 0, solid: 92, shots: 4 },
  { id: 2, name: 'Brine Works', clusters: 9, drawnFront: 7, clips: 2, solid: 451, shots: 32 },
  { id: 3, name: 'Frostline Station', clusters: 73, drawnFront: 13, clips: 3, solid: 128, shots: 124 },
  { id: 4, name: 'Tramway Square', clusters: 74, drawnFront: 40, clips: 9, solid: 73, shots: 138 },
  { id: 5, name: 'Quarry Gate', clusters: 0, drawnFront: 0, clips: 0, solid: 27, shots: 0 },
  { id: 6, name: 'Kestrel Junction', clusters: 0, drawnFront: 0, clips: 0, solid: 43, shots: 0 },
];

for (const l of LIMITS) {
  test(`${l.name}: what is drawn is solid, and shots and bodies agree with the picture`, () => {
    const w = worldOf(l.id);
    const tris = drawnTris(w);
    const gaps = drawnNotSolid(w, tris).filter((c) => c.at[1] < 9.4 && c.worst > 0.15 && c.area > 0.3);
    assert.ok(gaps.length <= l.clusters, `${gaps.length} drawn faces with nothing solid behind them, first at ${gaps[0]?.at}`);
    const shots = shotDisagreements(w, tris).bad;
    assert.ok(shots.filter((d) => Math.abs(d.drawnT - d.solidT) > 0.15).length <= l.shots, 'a shot and the picture stop at different places more often than they did');
    assert.ok(solidNotDrawn(w, tris).length <= l.solid, 'more solid faces with nothing drawn on them than before');
    const front = shots.filter((d) => d.drawnT < d.solidT - 0.1);
    assert.ok(front.length <= l.drawnFront, `${front.length} shots land on a drawn wall that is not there`);
    const clips = walkIntoWalls(w, tris, 3).clips.filter((c) => c.clip > 0.15);
    assert.ok(clips.length <= l.clips, `${clips.length} runs ended deep inside a drawn wall, first at ${clips[0]?.p}`);
  });
}

function without(w: World, drop: (b: World['boxes'][number]) => boolean): World {
  return { ...w, query: (a, b, c, d) => w.query(a, b, c, d).filter((x) => !drop(x)), queryRay: (a, b, c, d, e) => w.queryRay(a, b, c, d, e).filter((x) => !drop(x)) };
}

test('the audit sees a wall that is drawn but not solid, and a solid that is not drawn', () => {
  const w = worldOf(0);
  const tris = drawnTris(w);
  const wall = w.boxes.find((b) => !b.hidden && !b.ramp && b.y1 - b.y0 > 2 && b.x1 - b.x0 > 3 && Math.abs(b.x0) < w.half - 2)!;
  const ghost = without(w, (b) => b === wall);
  assert.ok(drawnNotSolid(ghost, tris).length > drawnNotSolid(w, tris).length, 'a removed solid goes unnoticed');
  assert.ok(shotDisagreements(ghost, tris).bad.length > shotDisagreements(w, tris).bad.length, 'a shot passes through unnoticed');
  const near = (t: (typeof tris)[number]): boolean => t.a[0] > wall.x0 - 0.3 && t.a[0] < wall.x1 + 0.3 && t.a[2] > wall.z0 - 0.3 && t.a[2] < wall.z1 + 0.3 && t.a[1] > wall.y0 - 0.3 && t.a[1] < wall.y1 + 0.3;
  const bare = tris.filter((t) => !near(t));
  const sum = (l: Array<{ area: number }>): number => l.reduce((a, c) => a + c.area, 0);
  assert.ok(sum(solidNotDrawn(w, bare)) > sum(solidNotDrawn(w, tris)) + 5, 'an invisible wall goes unnoticed');
});
