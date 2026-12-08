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
}
