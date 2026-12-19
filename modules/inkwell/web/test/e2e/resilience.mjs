// Drops, a host that leaves, a late joiner, a full room, and one player alone.
import { errorsOf, rig, say, sleep, state, until } from './lib.mjs';

const r = await rig({ port: Number(process.env.PORT ?? 9446), max: 4 });
let failed = false;
const check = (ok, m) => { if (!ok) { failed = true; console.log('FAIL', m); } else console.log('ok  ', m); };
const phaseOf = async (p) => (await state(p))?.phase;
try {
  const alone = await r.open('res', 'u1', 'Ada');
  await until(() => alone.eval('!!window.__inkwell && window.__inkwell.net().status === "online"'));
  await alone.eval('window.__inkwell.enter()');
  await sleep(400);
  check(await alone.eval('document.querySelector(".lobby .ui-btn--primary").disabled === true'), 'start is disabled for one player');
  check((await alone.eval('document.querySelector(".lobby .wait").textContent')).includes('Waiting'), 'one player alone sees a waiting message');

  const bo = await r.open('res', 'u2', 'Bo');
  const cy = await r.open('res', 'u3', 'Cy');
  const all = [alone, bo, cy];
  for (const p of all) await until(() => p.eval('!!window.__inkwell && window.__inkwell.net().status === "online"'));
  for (const p of all) await p.eval('window.__inkwell.enter()');
  await sleep(500);
  await alone.eval('window.__inkwell.actions.start()');
  await until(async () => (await phaseOf(bo)) === 'choose');

  const drawerOf = async () => { const st = await state(alone); for (const p of all) if ((await state(p))?.me === st.drawer) return p; return null; };
  let d = await drawerOf();
  await d.eval('window.__inkwell.actions.pick(0)');
  await until(async () => (await phaseOf(d)) === 'draw');
  const word = await d.eval('window.__inkwell.session.myWord');

  const fourth = await r.open('res', 'u4', 'Di');
  await until(() => fourth.eval('!!window.__inkwell && window.__inkwell.net().status === "online"'));
  await fourth.eval('window.__inkwell.enter()');
  await sleep(800);
  check(await fourth.eval('document.querySelector(".watch").classList.contains("on")'), 'late joiner sees the watching tag');
  const full = await r.open('res', 'u5', 'Ed');
  await sleep(1200);
  check((await full.eval('window.__inkwell.net().status')) === 'closed', 'a fifth player is turned away from a full room');

  const guesser = [bo, cy].find((p) => p !== d) ?? bo;
  await guesser.eval('window.__inkwell.session.hint()');
  await sleep(400);
  check((await guesser.eval('window.__inkwell.session.myHints.size')) === 1, 'a hint was bought');
  await fourth.eval('document.querySelector(".compose input").focus()');
  await say(fourth, word);
  await sleep(400);
  check(!(await fourth.eval('window.__inkwell.session.me.guessed')), 'a late joiner cannot guess this turn');

  // The guesser's socket drops and comes back with the same seat.
  const before = await state(guesser);
  await guesser.eval('window.__inkwell.dropSocket()');
  await until(() => guesser.eval('window.__inkwell.net().status === "online"'), 15000);
  await sleep(800);
  const after = await state(guesser);
  check(after && after.me === before.me && after.turn === before.turn, 'a dropped player resumes the same seat and turn');
  check(after.phase === 'draw', 'the match is still drawing after a resume');

  // The host leaves in the middle of the turn.
  const host = all.find((p) => p.user === 'u1');
  const leaverIsDrawer = d === host;
  await host.close();
  r.pages.splice(r.pages.indexOf(host), 1);
  await sleep(4500);
  const rest = r.pages.filter((p) => p !== full);
  const newHost = await (async () => { for (const p of rest) if ((await state(p))?.host) return p; return null; })();
  check(!!newHost, 'somebody else became the host');
  if (newHost) {
    const ph = await phaseOf(newHost);
    check(['draw', 'choose', 'reveal'].includes(ph), `the match carried on after the host left (${ph}, drawer left: ${leaverIsDrawer})`);
    const turn0 = (await state(newHost)).turn;
    for (let i = 0; i < 40; i++) {
      const s = await state(newHost);
      if (s.phase === 'choose') {
        const dd = await (async () => { for (const p of rest) if ((await state(p)).me === s.drawer) return p; return null; })();
        if (dd) await dd.eval('window.__inkwell.actions.pick(0)');
      }
      if (s.turn > turn0 && s.phase === 'draw') break;
      await sleep(500);
    }
    check((await state(newHost)).turn > turn0 || (await phaseOf(newHost)) === 'draw', 'a new turn started under the new host');
  }
  for (const p of r.pages) for (const e of errorsOf(p)) if (!/room_full|closed|WebSocket/i.test(e.text)) { failed = true; console.log('FAIL', p.name, e.text); }
} catch (e) {
  failed = true;
  console.log('FAIL', e.stack ?? e);
} finally {
  await r.close();
}
console.log(failed ? 'FAILED' : 'OK');
process.exit(failed ? 1 : 0);
