// Browser check for one Game. ctx: { page, launch, active, whole, pixels, hold, fail, sleep, startCamera }.
export default async function check({ page, launch, active, whole, hold, fail }) {
  // Laser Sweep: stand still in the middle until a beam crosses and boings.
  await launch('laser-sweep');
  if ((await active()) !== 'laser-sweep') fail('Dwell on the Laser Sweep tile did not start it, got ' + (await active()));
  const st = () => page.evaluate(() => window.__laserSweep);
  if ((await whole()) < 2) fail('Laser Sweep: canvas is a single flat colour');
  await page.mouse.move(640, 300, { steps: 3 });
  const t0 = Date.now();
  let s = await st();
  while (Date.now() - t0 < 20000 && !(s && s.boings > 0)) { await hold(640, 360, 500); s = await st(); }
  if (!s || !(s.boings > 0)) fail('Laser Sweep: no boing within 20 s');
  if (s && typeof s.sweeps !== 'number') fail('Laser Sweep: sweeps is not a number');
}
