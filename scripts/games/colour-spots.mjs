// Browser check for one Game. ctx: { page, launch, active, whole, pixels, hold, fail, sleep, startCamera }.
export default async function check({ page, launch, active, whole, hold, fail }) {
  // Colour Spots: with one child, hold the mouse on the single prompted spot and a round completes.
  const capacity = v => page.evaluate(v => { const e = document.getElementById('playerCapacity'); e.value = v; e.dispatchEvent(new Event('change')); }, v);
  await capacity('1');
  await launch('colour-spots');
  if ((await active()) !== 'colour-spots') fail('Dwell on the Colour Spots tile did not start it, got ' + (await active()));
  await page.mouse.move(640, 5, { steps: 5 }); await page.waitForTimeout(300);
  const st = () => page.evaluate(() => window.__colourSpots);
  const s0 = await st();
  if (!s0 || s0.spots.length !== 5) fail('Colour Spots: expected 5 spots, got ' + JSON.stringify(s0));
  else if (s0.prompted.length !== 1) fail('Colour Spots: expected 1 prompted spot with playerCapacity 1, got ' + JSON.stringify(s0.prompted));
  else {
    if ((await whole()) < 2) fail('Colour Spots: canvas is one flat colour');
    const wrong = s0.spots[[0, 1, 2, 3, 4].find(i => i !== s0.prompted[0])];
    await hold(wrong.x, wrong.y, 1500); // a wrong spot must not complete the round
    if ((await st()).rounds !== s0.rounds) fail('Colour Spots: a wrong spot completed the round');
    const p = s0.spots[s0.prompted[0]];
    // The dwell counts frames and CI frames are slow, so hold until the round completes instead of for a fixed time.
    for (let i = 0; i < 20 && (await st()).rounds <= s0.rounds; i++) await hold(p.x, p.y, 1500);
    const s1 = await st();
    if (s1.rounds <= s0.rounds) fail('Colour Spots: rounds did not increase after holding the prompted spot, ' + s0.rounds + ' -> ' + s1.rounds);
  }
  await capacity('2');
}
