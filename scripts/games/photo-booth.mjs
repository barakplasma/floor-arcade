// Browser check for one Game. ctx: { page, launch, active, whole, pixels, hold, fail, sleep, startCamera }.
// Photo Booth is a permanent instant replay: the camera picture, mirrored, about DELAY seconds late. State comes from window.__photoBooth.
export default async function check({ page, launch, active, whole, hold, fail, startCamera }) {
  await startCamera();
  await launch('photo-booth');
  if ((await active()) !== 'photo-booth') fail('Dwell on the Photo Booth tile did not start it, got ' + (await active()));
  const first = await page.evaluate(() => ({ ...window.__photoBooth }));
  if (first.delay !== 5 || first.showing !== 'warmup') fail('Photo Booth should start in warmup with delay 5: ' + JSON.stringify(first));
  // CI renders about 550 ms per frame, and the buffer is real-time: wait on state with a generous timeout. The fake camera is a static pattern.
  await page.waitForFunction(() => window.__photoBooth && window.__photoBooth.showing === 'delayed', null, { timeout: 90000 })
    .catch(async () => fail('Photo Booth never left warmup: ' + JSON.stringify(await page.evaluate(() => window.__photoBooth))));
  const s = await page.evaluate(() => ({ ...window.__photoBooth }));
  console.log('photo booth:', JSON.stringify(s));
  if (!(s.buffered >= s.delay)) fail('Photo Booth: showing delayed with only ' + s.buffered + ' s buffered');
  if ((await whole()) < 2) fail('Photo Booth: canvas is a single flat colour');
  // The Home tile must still work over the picture (bottom-left, away from the framed picture).
  if (!(await page.evaluate(() => document.body.classList.contains('clean')))) await page.keyboard.press('h'); // the settings panel covers the Home tile
  const side = await page.evaluate(() => { const U = Math.min(innerWidth, innerHeight), s = 0.22 * U; return { x: U * 0.03 + s / 2, y: innerHeight - s - U * 0.03 + s / 2 }; });
  await page.mouse.move(side.x + 300, side.y - 300);
  // Home arms only after 1 s of game time with the tile empty (20 frames at most 0.05 s each): wait for it, CI frames can take seconds
  await page.waitForFunction(() => window.__homeDwell.armed, null, { timeout: 120000 }).catch(() => fail('Home tile never armed'));
  await page.mouse.move(side.x, side.y, { steps: 5 });
  // Then 3 s of game time inside (60 frames): budget by wall time, not tries.
  for (const end = Date.now() + 240000; Date.now() < end && (await active()) !== null;) await hold(side.x, side.y, 500);
  if ((await active()) !== null) fail('Dwell on the Home tile did not leave Photo Booth');
  const gone = await page.evaluate(() => window.__photoBooth);
  if (gone !== null) fail('Photo Booth state not cleared by stop(): ' + JSON.stringify(gone));
}
