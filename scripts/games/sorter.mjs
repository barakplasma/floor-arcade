// Browser check for one Game. ctx: { page, launch, active, whole, pixels, hold, fail, sleep, startCamera }.
export default async function check({ page, launch, active, whole, fail }) {
  // Sorter: follow the item nearest its basket, standing just behind it, until sorted or bounced rises.
  // A Contact kicks an item AWAY from itself (src/sorter-logic.ts push), so it must stay on the far side of the item from the basket.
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
  const U = await page.evaluate(() => Math.min(innerWidth, innerHeight));
  const t0 = Date.now();
  while (Date.now() - t0 < 90000) {
    s = await st();
    if (s.sorted + s.bounced > 0) break;
    // follow the item nearest its own basket: stand just behind it (opposite the basket, inside the push radius) so each frame kicks it toward the basket
    let best = null;
    for (const it of s.items) {
      if (!(it.x > 0 && it.y > 0)) continue;
      const b = s.baskets.find(b => b.colour === it.colour), d = Math.hypot(b.x - it.x, b.y - it.y);
      if (!best || d < best.d) best = { it, b, d };
    }
    if (!best) { await frames(2); continue; }
    const { it, b, d } = best, ux = (b.x - it.x) / (d || 1), uy = (b.y - it.y) / (d || 1);
    await at(it.x - ux * 0.06 * U, it.y - uy * 0.06 * U);
  }
  s = await st();
  if (s.sorted + s.bounced === 0) fail('Sorter: neither sorted nor bounced increased after sweeping items to baskets');
  if ((await whole()) < 2) fail('Sorter: canvas is a single flat colour');
}
