// Browser check for one Game. ctx: { page, launch, active, whole, pixels, hold, fail, sleep, startCamera }.
export default async function check({ page, launch, active, whole, hold, fail }) {
  // Magic Paint: drag in Paint, then dwell on the leaf and ice buttons and drag again in each.
  await launch('magic-paint');
  if ((await active()) !== 'magic-paint') fail('Dwell on the Magic Paint tile did not start it, got ' + (await active()));
  const st = () => page.evaluate(() => window.__magicPaint);
  const drag = async () => {
    await page.mouse.move(300, 300);
    for (const [x, y] of [[500, 400], [800, 500], [1000, 350], [600, 600]]) await page.mouse.move(x, y, { steps: 8 });
  };
  const expectMarks = async (scene) => {
    const s0 = await st();
    if (s0.scene !== scene) fail(`Magic Paint: expected scene ${scene}, got ${s0.scene}`);
    const t0 = Date.now();
    while (Date.now() - t0 < 30000 && (await st()).marks <= s0.marks) {
      await drag();
      await page.waitForFunction(m => window.__magicPaint.marks > m, s0.marks, { timeout: 3000 }).catch(() => {});
    }
    if ((await st()).marks <= s0.marks) fail(`Magic Paint: marks did not increase in ${scene}`);
    if ((await whole()) < 2) fail(`Magic Paint: canvas is a single flat colour in ${scene}`);
  };
  await expectMarks('paint');
  for (const scene of ['leaves', 'ice']) {
    const b = (await st()).buttons.find(b => b.scene === scene);
    await page.mouse.move(b.x, b.y + 200); await page.mouse.move(b.x, b.y, { steps: 5 });
    for (let k = 0; k < 20 && (await st()).scene !== scene; k++) await hold(b.x, b.y, 500);
    if ((await st()).scene !== scene) fail(`Magic Paint: dwell on the ${scene} button did not switch scene`);
    await page.mouse.move(b.x, b.y + 300, { steps: 5 });
    await expectMarks(scene);
  }
}
