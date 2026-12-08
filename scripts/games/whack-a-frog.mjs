// Browser check for one Game. ctx: { page, launch, active, whole, pixels, hold, fail, sleep, startCamera }.
export default async function check({ page, launch, active, whole, fail }) {
  // Whack-a-Frog: launch, wait for a frog or turtle, move the mouse onto its pad, expect a splash.
  await launch('whack-a-frog');
  if ((await active()) !== 'whack-a-frog') fail('Dwell on the Whack-a-Frog tile did not start it, got ' + (await active()));
  await page.mouse.move(640, 5, { steps: 5 });
  const st = () => page.evaluate(() => window.__whackAFrog);
  if ((await whole()) < 2) fail('Whack-a-Frog: canvas is a single flat colour');
  const t0 = Date.now();
  let done = false;
  while (Date.now() - t0 < 20000 && !done) {
    const s = await st();
    if (!s) { await page.waitForTimeout(200); continue; }
    if (s.pads.length !== 6) fail('Whack-a-Frog: expected 6 pads, got ' + s.pads.length);
    const target = s.creatures.find(k => k.kind !== 'crab');
    if (target) {
      const before = s.splashes;
      for (let i = 0; i < 6 && !done; i++) { // a turtle needs two touches
        await page.mouse.move(target.x - 60, target.y, { steps: 3 });
        await page.mouse.move(target.x, target.y, { steps: 3 });
        await page.waitForTimeout(700);
        done = (await st()).splashes > before;
      }
    } else await page.waitForTimeout(200);
  }
  if (!done) fail('Whack-a-Frog: no splash within 20 s');
}
