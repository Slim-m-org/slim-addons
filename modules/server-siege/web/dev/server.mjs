// The shared stand-in for the slim server, serving this game's page.
// Usage: node dev/server.mjs [--port 8787] [--app dist/app.html] [--max 8]
import { fileURLToPath } from 'node:url';
import { runFromArgs, startServer as start } from '../../../_template/web/dev/server.mjs';

const defaults = { module: 'server-siege', max: 4, app: fileURLToPath(new URL('../dist/app.html', import.meta.url)) };

export const startServer = (opts = {}) => start({ ...defaults, ...opts });

if (process.argv[1] === fileURLToPath(import.meta.url)) await runFromArgs(defaults);
