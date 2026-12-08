// Browser check for one Game. ctx: { page, launch, active, whole, pixels, hold, fail, sleep, startCamera }.
export default async function check({ page, launch, active, whole, pixels, hold, fail, sleep, startCamera }) {
  // Photo Booth needs the camera running. The MediaRecorder runs in real time, so poll with real waits.
  await startCamera();
  await launch('photo-booth');
  if ((await active()) !== 'photo-booth') fail('Dwell on the Photo Booth tile did not start it, got ' + (await active()));
  const btn = await page.evaluate(() => {
    const U = Math.min(innerWidth, innerHeight), r = 0.15 * U, fh = Math.min(0.7 * innerWidth * 9 / 16, innerHeight - 0.42 * U);
    return { x: innerWidth / 2, y: (innerHeight - (fh + 0.03 * U + 2 * r)) / 2 + fh + 0.03 * U + r };
  });
  await page.mouse.move(btn.x, btn.y - 200);
  await page.mouse.move(btn.x, btn.y, { steps: 5 });
  await hold(btn.x, btn.y, 1500);
  const seen = [];
  let flat = false;
  for (let i = 0; i < 1000; i++) { // 5 s counting and recording, then 2 loops of the Take; frames are slow here, so allow plenty
    const b = await page.evaluate(() => window.__booth);
    if (seen[seen.length - 1] !== b) seen.push(b);
    if (b === 'playing' && !flat) { await page.waitForTimeout(500); flat = true; if ((await whole()) < 2) fail('Photo Booth: canvas is a single flat colour during playback'); }
    if (seen.includes('playing') && b === 'idle') break;
    await page.waitForTimeout(100);
  }
  // polling can miss a short phase on a slow runner: the Game records every change itself
  const phases = await page.evaluate(() => window.__boothSeen);
  console.log('photo booth states:', phases.join(' > '));
  // the mouse may still rest on the button, so a new 'counting' can follow the first full cycle: assert the prefix only
  if (!phases.join(',').startsWith('idle,counting,recording,playing,idle')) fail('Photo Booth did not run idle > counting > recording > playing > idle: ' + phases.join(' > '));
  const takeSize = await page.evaluate(() => window.__takeSize);
  console.log('take size:', takeSize, 'bytes');
  if (!(takeSize > 1000)) fail('Photo Booth: Take is smaller than 1 kB: ' + takeSize);
}
