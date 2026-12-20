// One page plays the survival mode: the recorded sheets decode in the real page, play for a wave, stay inside the memory budget and leave the console clean.
import { agree, errorsOf, rig, sleep } from './lib.mjs';

const r = await rig({ port: Number(process.env.PORT ?? 9402) });
let failed = 0;
const check = (ok, text) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); if (!ok) failed++; };
try {
  const a = await r.open('sound', 'u1', 'Ada');
  await sleep(3000);
  await agree([a], { mode: 2, map: Number(process.env.MAP ?? 3), bots: 0 });
  const map = Number(process.env.MAP ?? 3);
  for (let i = 0; i < 40 && await a.eval('__arena.session().world.id') !== map; i++) await sleep(500);
  await a.eval('__arena.start()');
  await a.eval(`(() => {
    const seen = { sheet: 0, synth: 0 };
    window.__seen = seen;
    const real = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.buffer && this.buffer.duration > 20 && args.length > 1) seen.sheet++;
      else if (this.buffer && !this.loop) seen.synth++;
      return real.apply(this, args);
    };
  })()`);
  await a.eval('document.body.dispatchEvent(new MouseEvent("mousedown", { bubbles: true })); __arena.audio().start()');
  await a.eval('__arena.audio().loaded.then(() => 1)');
  const mb = await a.eval('__arena.audio().decodedBytes / 1e6');
  check(mb > 5 && mb < 40, `decoded sheets take ${mb.toFixed(1)} MB`);
  for (let i = 0; i < 30 && !await a.eval('!!__arena.session().host?.ext.survival'); i++) await sleep(500);
  await a.eval('(() => { const sv = __arena.session().host.ext.survival; sv.breakMs = 100; return 0; })()');
  await sleep(30000);
  const seen = await a.eval('JSON.stringify(window.__seen)');
  console.log('sources started', seen);
  check(JSON.parse(seen).sheet > 3, 'recordings play in the real page');
  const errs = errorsOf(a);
  check(errs.length === 0, `console is clean ${errs.length ? JSON.stringify(errs).slice(0, 500) : ''}`);
} finally { await r.close(); }
process.exit(failed ? 1 : 0);
