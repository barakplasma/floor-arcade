// Browser check for one Game. ctx: { page, launch, active, whole, pixels, hold, fail, sleep, startCamera }.
export default async function check({ page, launch, active, whole, fail }) {
  // Lava Islands: launch, hop the mouse from one island to another, check hops and pixels.
  await launch('lava-islands');
  if ((await active()) !== 'lava-islands') fail('Dwell on the Lava Islands tile did not start it, got ' + (await active()));
  const state = () => page.evaluate(() => window.__lavaIslands);
  let s = await state();
  if (!s || s.islands.length < 3) return fail('Lava Islands: expected at least 3 islands, got ' + JSON.stringify(s));
  let ok = false;
  for (let attempt = 0; attempt < 2 && !ok; attempt++) {
    s = await state();
    const big = Math.max(...s.islands.map(j => j.r));
    const [a, b] = s.islands.filter(i => i.r > 0.8 * big);
    if (!b) continue;
    await page.mouse.move(a.x, a.y, { steps: 3 }); await page.waitForTimeout(300);
    await page.mouse.move(b.x, b.y, { steps: 3 }); await page.waitForTimeout(300);
    ok = (await state()).hops > s.hops;
  }
  if (!ok) fail('Lava Islands: hops did not increase after moving between two islands');
  if ((await whole()) < 2) fail('Lava Islands: canvas is a single flat colour');
}
