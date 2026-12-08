// Browser check for one Game. ctx: { page, launch, active, whole, pixels, hold, fail, sleep, startCamera }.
export default async function check({ page, launch, active, whole, fail }) {
  // Sorter: push items toward their baskets with the mouse; expect sorted or bounced to rise.
  // The Game samples Contacts once per frame (and CI frames are ~550 ms, dt capped), so a teleporting mouse never overlaps an item:
  // every mouse position must persist for a few real frames, and the loop waits on state, not on fixed sleeps.
  await launch('sorter');
  if ((await active()) !== 'sorter') fail('Dwell on the Sorter tile did not start it, got ' + (await active()));
  const st = () => page.evaluate(() => window.__sorter);
  const frames = n => page.evaluate(n => new Promise(res => { let i = 0; const f = () => (++i > n ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
  const box = await page.evaluate(() => { const r = document.getElementById('stage').getBoundingClientRect(); return { l: r.left, t: r.top }; });
  const at = async (x, y) => { await page.mouse.move(box.l + Math.max(1, x), box.t + Math.max(1, y)); await frames(2); };
  let s = await st();
  if (s.baskets.length !== 4) fail('Sorter: expected 4 baskets, got ' + s.baskets.length);
  const t0 = Date.now();
  while (Date.now() - t0 < 60000) {
    s = await st();
    if (s.sorted + s.bounced > 0) break;
    const it = s.items.find(i => i.x > 0 && i.y > 0);
    if (!it) { await frames(2); continue; }
    const b = s.baskets.find(b => b.colour === it.colour);
    // start on the far side of the item from the basket, then walk through it toward the basket in small steps
    const dx = b.x - it.x, dy = b.y - it.y, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d;
    await at(it.x - ux * 100, it.y - uy * 100);
    for (let k = -80; k <= 80; k += 20) await at(it.x + ux * k, it.y + uy * k);
  }
  s = await st();
  if (s.sorted + s.bounced === 0) fail('Sorter: neither sorted nor bounced increased after sweeping items to baskets');
  if ((await whole()) < 2) fail('Sorter: canvas is a single flat colour');
}
