// Browser check for one Game. ctx: { page, launch, active, whole, pixels, hold, fail, sleep, startCamera }.
export default async function check({ page, launch, active, whole, pixels, hold, fail, sleep, startCamera }) {
  await launch('aquarium');
  if ((await active()) !== 'aquarium') fail('Dwell on the Aquarium tile did not start it, got ' + (await active()));
  await page.mouse.move(400, 300, { steps: 10 });
  await page.mouse.move(640, 360, { steps: 10 });
  const before = await pixels();
  await page.mouse.click(640, 360);
  await page.waitForTimeout(300);
  const after = await pixels();
  if (before.every((v, i) => v === after[i])) fail('pixels near the centre did not change after the click');

  // Themes: switch through the setting (the panel may be hidden, so set the value and fire change).
  // State-based waits only: CI renders about one frame per 550 ms.
  const st = () => page.evaluate(() => window.__aquarium);
  const until = async (fn, arg, what) => { try { await page.waitForFunction(fn, arg, { timeout: 20000, polling: 100 }); } catch { fail('Aquarium: ' + what); } };
  for (const theme of ['deepsea', 'space', 'koi']) {
    await page.evaluate(t => { const el = document.getElementById('aquariumTheme'); el.value = t; el.dispatchEvent(new Event('change')); }, theme);
    await until(t => window.__aquarium.theme === t, theme, 'theme did not change to ' + theme);
    if ((await whole()) < 2) fail('Aquarium: canvas is flat in theme ' + theme);
  }

  // Treasure chest: park a Contact on it; it opens after 0.5 s of frame time.
  const opens0 = (await st()).chestOpens;
  const { chest } = await st();
  await page.mouse.move(chest.x - 20, chest.y, { steps: 3 });
  await page.mouse.move(chest.x, chest.y, { steps: 3 });
  await until(n => window.__aquarium.chestOpens > n, opens0, 'holding on the chest did not open it');
  await page.mouse.move(20, 20, { steps: 3 });

  // Lily pad: sweep the mouse onto a pad (pads drift, so aim at its current position).
  const touches0 = (await st()).padTouches;
  const p = (await st()).pads[0];
  await page.mouse.move(p.x - 90, p.y, { steps: 4 });
  await page.mouse.move(p.x, p.y, { steps: 4 });
  await until(n => window.__aquarium.padTouches > n, touches0, 'touching a pad did not count');
}
