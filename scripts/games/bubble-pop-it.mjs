// Browser check for one Game. ctx: { page, launch, active, whole, pixels, hold, fail, sleep, startCamera }.
export default async function check({ page, launch, active, whole, pixels, hold, fail, sleep, startCamera }) {
  // Bubble Pop-It: launch from its tile, pop bubbles by clicking, check pixels change.
  await launch('bubble-pop-it');
  if ((await active()) !== 'bubble-pop-it') fail('Dwell on the Bubble Pop-It tile did not start it, got ' + (await active()));
  await page.mouse.move(640, 5, { steps: 5 }); await page.waitForTimeout(300);
  for (const [x, y] of [[213, 90], [640, 270], [1067, 450], [427, 630]]) {
    const near = () => page.evaluate(({ x, y }) => {
      const c = document.getElementById('stage'), k = c.width / c.clientWidth;
      return Array.from(c.getContext('2d').getImageData((x - 40) * k, (y - 40) * k, 80 * k, 80 * k).data);
    }, { x, y });
    await page.mouse.move(x, y - 250); await page.waitForTimeout(100);
    const b = await near();
    await page.mouse.click(x, y); await page.waitForTimeout(150);
    const a = await near();
    if (b.every((v, i) => v === a[i])) fail('Bubble Pop-It: pixels near (' + x + ',' + y + ') did not change after the click');
  }
}
