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
  const st = () => page.evaluate(() => window.__aquarium);
  for (const theme of ['deepsea', 'space', 'koi']) {
    await page.evaluate(t => { const el = document.getElementById('aquariumTheme'); el.value = t; el.dispatchEvent(new Event('change')); }, theme);
    await page.waitForTimeout(600);
    if ((await st()).theme !== theme) fail('Aquarium: theme did not change to ' + theme);
    if ((await whole()) < 2) fail('Aquarium: canvas is flat in theme ' + theme);
  }

  // Treasure chest: hold a Contact on it.
  const opens0 = (await st()).chestOpens;
  for (let k = 0; k < 4 && (await st()).chestOpens === opens0; k++) {
    const { chest } = await st();
    await page.mouse.move(chest.x - 20, chest.y, { steps: 3 });
    await hold(chest.x, chest.y, 2500);
  }
  if ((await st()).chestOpens <= opens0) fail('Aquarium: holding on the chest did not open it');

  // Lily pad: sweep the mouse across a pad.
  const touches0 = (await st()).padTouches;
  for (let k = 0; k < 6 && (await st()).padTouches === touches0; k++) {
    const p = (await st()).pads[0];
    await page.mouse.move(p.x - 90, p.y, { steps: 4 });
    await page.mouse.move(p.x, p.y, { steps: 4 });
    await page.waitForTimeout(400);
  }
  if ((await st()).padTouches <= touches0) fail('Aquarium: touching a pad did not count');
}
