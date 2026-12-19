// Close-ups of a kart at several steering angles, from behind and from the side, to check that the tyres and rims stay solid.
import { mkdirSync } from 'node:fs';
import { SHOTS, errorsOf, rig, sleep } from './lib.mjs';

mkdirSync(SHOTS, { recursive: true });
const r = await rig({ port: Number(process.env.PORT ?? 8813) });
let failed = 0;
try {
  const a = await r.open('wheels', 'u1', 'Ada', { width: 900, height: 500 });
  await sleep(3000);
  await a.eval(`(() => { const s = __rally.scene; s.orbit = () => {}; s.put = s.setKarts.bind(s); s.setKarts = () => {}; s.chase = () => {}; s.fly = () => {}; })()`);
  await a.eval("__rally.menus.show('none'); document.getElementById('ui').style.display = 'none'");
  const gy = await a.eval('__rally.scene.groundAt(0, 0)');
  const view = (steer, yaw) => `({ slot: 0, id: 'x', name: 'x', color: 0, x: 0, z: 0, y: ${gy + 2}, yaw: ${yaw}, pitch: 0, speed: 20, flags: 0, me: false, bot: false, steer: ${steer}, wheel: 1.2, spin: -1, drift: 0, driftLevel: 0, boost: false, shield: false, parked: false })`;
  for (const steer of [-1, 0, 1]) {
    for (const [name, ang, h] of [['rear', Math.PI, 2.2], ['side', Math.PI / 2 + 0.5, 1.2], ['front', 0.4, 1.6]]) {
      await a.eval(`(() => { const s = __rally.scene; s.put([${view(steer, 0)}]); s.camera.position.set(Math.sin(${ang}) * 6.5, ${gy + 2} + ${h}, Math.cos(${ang}) * 6.5); s.camera.lookAt(0, ${gy + 2.5}, 0); s.camera.fov = 50; s.camera.updateProjectionMatrix(); })()`);
      await sleep(250);
      await a.shot(`${SHOTS}/wheel-${steer}-${name}.png`);
    }
  }
  if (errorsOf(a).length) failed++;
} finally {
  await r.close();
}
process.exit(failed ? 1 : 0);
