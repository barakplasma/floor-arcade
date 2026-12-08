// Browser check for one Game. ctx: { page, launch, active, whole, pixels, hold, fail, sleep, startCamera }.
export default async function check({ page, launch, active, whole, fail }) {
  // Bug Stomp: launch, wait for a creature, chase it with the mouse, expect a stomp.
  await launch('bug-stomp');
  if ((await active()) !== 'bug-stomp') fail('Dwell on the Bug Stomp tile did not start it, got ' + (await active()));
  await page.waitForFunction(() => window.__bugStomp && window.__bugStomp.creatures.length > 0, null, { timeout: 20000 });
  const before = await page.evaluate(() => window.__bugStomp.stomped);
  for (let i = 0; i < 40; i++) {
    const p = await page.evaluate(() => { // creature coordinates are canvas pixels; convert to page pixels
      const s = window.__bugStomp, k = s.creatures[0], c = document.getElementById('stage'), r = c.getBoundingClientRect();
      return { stomped: s.stomped, pt: k && { x: r.left + k.x * r.width / c.width, y: r.top + k.y * r.height / c.height } };
    });
    if (p.stomped > before) break;
    if (p.pt) await page.mouse.move(p.pt.x, p.pt.y);
    await page.waitForTimeout(250);
  }
  const after = await page.evaluate(() => window.__bugStomp.stomped);
  if (after <= before) fail('Bug Stomp: stomped did not increase after moving the mouse onto a creature');
  if ((await whole()) < 2) fail('Bug Stomp: canvas is a single flat colour');
}
