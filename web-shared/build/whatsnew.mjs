// Turns a manifest's changelog into the define that src/whatsnew.ts reads, so a page knows what changed in its own version.
import { readFileSync } from 'node:fs';

export const WHATS_NEW_VERSIONS = 3;

/** The manifest's version and the newest few changelog entries, or null when there is nothing to show. */
export function whatsNewData(manifest) {
  const entries = (Array.isArray(manifest.changelog) ? manifest.changelog : [])
    .filter((e) => typeof e?.version === 'string' && Array.isArray(e.changes))
    .map((e) => ({ version: e.version, changes: e.changes.filter((c) => typeof c === 'string' && c.trim() !== '').map((c) => c.trim()) }))
    .filter((e) => e.changes.length > 0)
    .slice(0, WHATS_NEW_VERSIONS);
  if (typeof manifest.version !== 'string' || entries.length === 0) return null;
  return { version: manifest.version, entries };
}

/** `manifestPath` is read, never written: `--pin` only touches web_app.artifact, so the same checkout gives the same bytes. */
export function whatsNewDefine(manifestPath) {
  const data = whatsNewData(JSON.parse(readFileSync(manifestPath, 'utf8')));
  return { __WHATS_NEW__: data ? JSON.stringify(data) : 'null' };
}
