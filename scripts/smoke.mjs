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

  await page.mouse.move(100, 100);
  await page.mouse.move(400, 300, { steps: 10 });
  await page.mouse.move(640, 360, { steps: 10 });
  const before = await pixels();
  await page.mouse.click(640, 360);
  await page.waitForTimeout(300);
  const after = await pixels();
  if (before.every((v, i) => v === after[i])) fail('pixels near the centre did not change after the click');

  for (const e of errors) fail(e);
} catch (e) {
  fail(e.stack || String(e));
} finally {
  await browser?.close();
  server.kill();
}
if (!failed) console.log('smoke: ok');
process.exit(failed ? 1 : 0);
