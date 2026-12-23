// SPDX-License-Identifier: MIT
import { rmSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import type { RiggedFoes } from '../src/render/foerig.ts';
import type { rtState } from '../src/render/rtshared.ts';

// The page's loader turns the models into bytes, which node cannot import, so the real class is bundled the same way.
export async function bundled(): Promise<{ RiggedFoes: typeof RiggedFoes; rtState: typeof rtState }> {
  const out = fileURLToPath(new URL(`../node_modules/.cache/riggedfoes-${process.pid}.mjs`, import.meta.url));
  const contents = "export { RiggedFoes } from './src/render/foerig.ts'; export { rtState } from './src/render/rtshared.ts';";
  await build({ stdin: { contents, resolveDir: fileURLToPath(new URL('..', import.meta.url)), loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', target: 'node22', outfile: out, loader: { '.glb': 'binary' }, external: ['three', 'three/*'], logLevel: 'silent' });
  const module = (await import(pathToFileURL(out).href)) as { RiggedFoes: typeof RiggedFoes; rtState: typeof rtState };
  rmSync(out, { force: true });
  return module;
}
