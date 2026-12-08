// Browser check for one Game. ctx: { page, launch, active, whole, pixels, hold, fail, sleep, startCamera }.
export default async function check({ page, launch, active, whole, fail }) {
  // Sorter: sweep the mouse from an item to its matching basket, then to a wrong one; expect sorted or bounced to rise.
  await launch('sorter');
  if ((await active()) !== 'sorter') fail('Dwell on the Sorter tile did not start it, got ' + (await active()));
  await page.mouse.move(640, 5, { steps: 5 }); await page.waitForTimeout(300);
  const st = () => page.evaluate(() => window.__sorter);
  const box = await page.evaluate(() => { const c = document.getElementById('stage'), r = c.getBoundingClientRect(); return { l: r.left, t: r.top, k: 1 }; });
  const t0 = Date.now(); let s = await st();
  if (s.baskets.length !== 4) fail('Sorter: expected 4 baskets, got ' + s.baskets.length);
  while (Date.now() - t0 < 15000) {
    s = await st();
    if (s.sorted > 0) break;
    const it = s.items.find(i => i.x > 0 && i.y > 0);
    if (!it) { await page.waitForTimeout(300); continue; }
    const b = s.baskets.find(b => b.colour === it.colour);
    // stand on the far side of the item from the basket, then sweep through it toward the basket
    const dx = b.x - it.x, dy = b.y - it.y, d = Math.hypot(dx, dy) || 1;
    const sx = it.x - (dx / d) * 80, sy = it.y - (dy / d) * 80;
    const P = (x, y) => [box.l + x, box.t + y];
    await page.mouse.move(...P(Math.max(1, sx), Math.max(1, sy))); await page.waitForTimeout(100);
    await page.mouse.move(...P(b.x, b.y), { steps: 12 }); await page.waitForTimeout(500);
  }
  s = await st();
  if (s.sorted + s.bounced === 0) fail('Sorter: neither sorted nor bounced increased after sweeping items to baskets');
  if ((await whole()) < 2) fail('Sorter: canvas is a single flat colour');
}
