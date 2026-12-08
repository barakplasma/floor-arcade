// Browser check for one Game. ctx: { page, launch, active, whole, pixels, hold, fail, sleep, startCamera }.
export default async function check({ page, launch, active, whole, fail }) {
  // Whack-a-Frog: launch, wait for a frog or turtle, move the mouse onto its pad, expect a splash.
  await launch('whack-a-frog');
  if ((await active()) !== 'whack-a-frog') fail('Dwell on the Whack-a-Frog tile did not start it, got ' + (await active()));
  await page.mouse.move(640, 5, { steps: 5 });
  const st = () => page.evaluate(() => window.__whackAFrog);
  if ((await whole()) < 2) fail('Whack-a-Frog: canvas is a single flat colour');
  // Sweep every pad in turn: a creature lives about 3 game seconds, and CI frames are slow, so cover all pads often.
  const t0 = Date.now();
  let done = false;
  while (Date.now() - t0 < 60000 && !done) {
    const s = await st();
    if (s && s.pads.length !== 6) fail('Whack-a-Frog: expected 6 pads, got ' + s.pads.length);
    for (const p of (s ? s.pads : [])) {
      await page.mouse.move(p.x - 40, p.y, { steps: 2 });
      await page.mouse.move(p.x, p.y, { steps: 2 });
      await page.waitForTimeout(1200);
      if ((await st()).splashes > 0) { done = true; break; }
    }
    if (!s) await page.waitForTimeout(200);
  }
  if (!done) fail('Whack-a-Frog: no splash within 60 s');
}
