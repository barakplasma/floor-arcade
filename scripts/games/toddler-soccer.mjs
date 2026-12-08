// Browser check for one Game. ctx: { page, launch, active, whole, pixels, hold, fail, sleep, startCamera }.
export default async function check({ page, launch, active, whole, fail }) {
  // Toddler Soccer: sweep the ball into the top goal with the mouse, up to 15 s.
  await launch('toddler-soccer');
  if ((await active()) !== 'toddler-soccer') fail('Dwell on the Toddler Soccer tile did not start it, got ' + (await active()));
  const goals = () => page.evaluate(() => window.__toddlerSoccer && window.__toddlerSoccer.goals);
  const start = Date.now();
  while (Date.now() - start < 15000 && !(await goals())) {
    const s = await page.evaluate(() => ({ ...window.__toddlerSoccer, H: innerHeight }));
    await page.mouse.move(s.ballX, Math.min(s.H - 5, s.ballY + 150), { steps: 3 });
    await page.mouse.move(s.ballX, Math.max(5, s.ballY - 250), { steps: 8 });
    await page.waitForTimeout(400);
  }
  if (!(await goals())) fail('Toddler Soccer: no goal scored in 15 s');
  if ((await whole()) < 2) fail('Toddler Soccer: canvas is a single flat colour');
}
