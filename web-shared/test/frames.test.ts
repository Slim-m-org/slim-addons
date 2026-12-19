import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Net, type NetConfig } from '../src/net.ts';
import { runScenario, type Usage } from './frames.ts';

// The golden digests were recorded from each game's own net.ts before they shared this one (commit a977e2c).
const golden = JSON.parse(readFileSync(new URL('./frames.golden.json', import.meta.url), 'utf8')) as Record<string, { lines: number; sha256: string }>;

const use = (handlers: Usage['handlers'], load: boolean, save: boolean, store: boolean, filterFrames = false): Usage => ({ handlers, load, save, store, filterFrames });

// What each game's main.ts passes to its Net, and the storage calls it makes.
const GAMES: Record<string, Usage> = {
  inkwell: use(['onSaved', 'onStored', 'onFrame', 'onDown'], true, true, true),
  nestling: use(['onSaved', 'onStored', 'onFrame', 'onDown'], true, true, true),
  'low-poly-arena': use(['onSaved', 'onStored', 'onFrame', 'onDown'], true, true, true),
  'ridgeline-rally': use(['onFrame', 'onDown'], false, false, true),
  'bumper-bay': use(['onSaved'], true, true, false),
  'server-siege': use(['onSaved'], true, true, false),
  stonefall: use(['onFrame'], false, false, true, true),
};

for (const [game, usage] of Object.entries(GAMES)) {
  test(`${game}: the shared net sends and handles the same frames as its old own copy`, async () => {
    const { NET_CONFIG } = (await import(`../../modules/${game}/web/src/netconfig.ts`)) as { NET_CONFIG: NetConfig };
    const log = runScenario((h, ws, clock) => new Net('ws://x/socket', 'TICKET', h as never, ws as never, clock, NET_CONFIG) as never, usage);
    const text = log.join('\n');
    const digest = createHash('sha256').update(text).digest('hex');
    assert.ok(log.length === golden[game].lines, `${game}: ${log.length} lines, recorded ${golden[game].lines}`);
    assert.ok(digest === golden[game].sha256, `${game}: the transcript changed (${digest})`);
  });
}
