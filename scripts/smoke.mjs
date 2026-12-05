// Browser check: serves dist/ with vite preview and drives it in headless Chromium.
import { spawn, execSync } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
function loadPlaywright() {
  try { return require('playwright'); } catch {}
  return require(execSync('npm root -g').toString().trim() + '/playwright'); // global install
}
const { chromium } = loadPlaywright();

const PORT = process.env.PORT || '4173'; // parallel worktrees need different ports
const URL = `http://localhost:${PORT}/`;
const server = spawn('npx', ['vite', 'preview', '--port', PORT, '--strictPort'], { stdio: 'ignore' });
let browser, failed = false;
const fail = msg => { console.error('FAIL:', msg); failed = true; };

try {
  for (let i = 0; ; i++) {
    try { if ((await fetch(URL)).ok) break; } catch {}
    if (i > 50) throw new Error('preview server did not start');
    await new Promise(r => setTimeout(r, 200));
  }
  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  await page.goto(URL);
  await page.waitForTimeout(1000);

  const pixels = () => page.evaluate(({ x, y, r }) => {
    const c = document.getElementById('stage');
    const g = c.getContext('2d');
    const k = c.width / c.clientWidth;
    return Array.from(g.getImageData((x - r) * k, (y - r) * k, 2 * r * k, 2 * r * k).data);
  }, { x: 640, y: 360, r: 60 });
  const whole = () => page.evaluate(() => {
    const c = document.getElementById('stage');
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    const seen = new Set();
    for (let i = 0; i < d.length && seen.size < 2; i += 4) seen.add((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]);
    return seen.size;
  });

  if ((await whole()) < 2) fail('canvas is a single flat colour');

  const active = () => page.evaluate(() => window.__activeGame);
  // A still mouse stops counting as a Contact after 1.5 s, so hold by jiggling inside the target.
  const hold = async (x, y, ms) => {
    for (let t = 0; t < ms; t += 250) { await page.mouse.move(x + (t % 500 ? 4 : 0), y); await page.waitForTimeout(250); }
  };
  const launchAquarium = async () => {
    await page.mouse.move(100, 100);
    await page.mouse.move(640, 360, { steps: 10 });
    await hold(640, 360, 2500);
    await page.waitForTimeout(500); // fade completes
  };

  if ((await active()) !== null) fail('page did not open on the Launcher');
  await launchAquarium();
  if ((await active()) !== 'aquarium') fail('Dwell on the Aquarium tile did not start it, got ' + (await active()));

  await page.mouse.move(400, 300, { steps: 10 });
  await page.mouse.move(640, 360, { steps: 10 });
  const before = await pixels();
  await page.mouse.click(640, 360);
  await page.waitForTimeout(300);
  const after = await pixels();
  if (before.every((v, i) => v === after[i])) fail('pixels near the centre did not change after the click');

  await page.keyboard.press('h'); // hide the settings panel, which covers the Home tile
  // Home tile: bottom-left, centre about (101, 619) at 1280x720. Arrive from outside, then Dwell 3 s.
  await page.mouse.move(400, 400, { steps: 5 });
  await page.mouse.move(101, 619, { steps: 10 });
  await hold(101, 619, 3500);
  await page.waitForTimeout(500);
  if ((await active()) !== null) fail('Dwell on the Home tile did not return to the Launcher');

  await launchAquarium();
  if ((await active()) !== 'aquarium') fail('second launch failed');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(900);
  if ((await active()) !== null) fail('Esc did not return to the Launcher');

  for (const e of errors) fail(e);
} catch (e) {
  fail(e.stack || String(e));
} finally {
  await browser?.close();
  server.kill();
}
if (!failed) console.log('smoke: ok');
process.exit(failed ? 1 : 0);
