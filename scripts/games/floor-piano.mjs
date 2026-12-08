// Browser check for one Game. ctx: { page, launch, active, whole, pixels, hold, fail, sleep, startCamera }.
export default async function check({ page, launch, active, whole, pixels, hold, fail, sleep, startCamera }) {
  // Floor Piano: launch from its tile, click each key and a pad, then Follow the Glowing Key.
  await launch('floor-piano');
  if ((await active()) !== 'floor-piano') fail('Dwell on the Floor Piano tile did not start it, got ' + (await active()));
  await page.mouse.move(640, 700, { steps: 5 }); await page.waitForTimeout(300);
  const near = ({ x, y }) => page.evaluate(({ x, y }) => {
    const c = document.getElementById('stage'), k = c.width / c.clientWidth;
    return Array.from(c.getContext('2d').getImageData((x - 40) * k, (y - 40) * k, 80 * k, 80 * k).data);
  }, { x, y });
  const tap = async (x, y, label) => {
    await page.mouse.move(x, 700); await page.waitForTimeout(100);
    const b = await near({ x, y });
    await page.mouse.click(x, y); await page.waitForTimeout(150);
    const a = await near({ x, y });
    if (b.every((v, i) => v === a[i])) fail('Floor Piano: pixels near ' + label + ' did not change after the click');
  };
  for (let i = 0; i < 8; i++) await tap(80 + i * 160, 200, 'key ' + i);
  await tap(160, 600, 'pad 0'); // pads are on a row at 5/6 of the height
  await page.evaluate(() => { const e = document.getElementById('pianoFollow'); e.checked = true; e.dispatchEvent(new Event('change')); });
  await page.waitForTimeout(200);
  const g0 = await page.evaluate(() => window.__pianoGlow);
  if (g0 !== 0) fail('Floor Piano: first glowing key should be 0, got ' + g0);
  await tap(80 + g0 * 160, 200, 'the glowing key');
  // the melody starts C C G G: the second step is the same key again, then it moves on to key 4
  await tap(80 + g0 * 160, 200, 'the glowing key again');
  const g1 = await page.evaluate(() => window.__pianoGlow);
  if (g1 !== 4) fail('Floor Piano: glowing key did not advance to key 4, got ' + g1);
  await page.evaluate(() => { const e = document.getElementById('pianoFollow'); e.checked = false; e.dispatchEvent(new Event('change')); });
}
