// Browser check: serves dist/ with vite preview and drives it in headless Chromium.
import { spawn, execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { readdirSync } from 'node:fs';

const require = createRequire(import.meta.url);
function loadPlaywright() {
  try { return require('playwright'); } catch {}
  return require(execSync('npm root -g').toString().trim() + '/playwright'); // global install
}
const { chromium, devices } = loadPlaywright();

const PORT = process.env.PORT || '4173'; // parallel worktrees need different ports
const PART = process.env.SMOKE_PART || 'all'; // 'core' skips the per-Game checks, 'games' runs only them (CI runs the two in parallel)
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
  browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  // Offline proof: abort and record every request that leaves localhost (data: and blob: are not external).
  const external = [];
  const recordExternal = async ctx => ctx.route('**/*', route => {
    const u = new globalThis.URL(route.request().url());
    if (u.protocol === 'data:' || u.protocol === 'blob:' || u.hostname === 'localhost') return route.continue();
    external.push(route.request().url());
    return route.abort();
  });
  const desktop = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await recordExternal(desktop);
  const page = await desktop.newPage();
  if (process.env.SMOKE_CPU_THROTTLE) await (await desktop.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: +process.env.SMOKE_CPU_THROTTLE }); // reproduce the slow CI runner locally
  await page.clock.install(); // the MediaPipe usage logger first sends after 60 s: fast-forward below instead of waiting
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
  const sleep = ms => page.waitForTimeout(ms);
  // Launcher tiles: read window.__tiles (centre-based CSS pixel rectangles) instead of re-deriving the layout.
  const tiles = () => page.evaluate(() => window.__tiles);
  const launch = async id => {
    const t = (await tiles()).find(t => t.id === id);
    if (!t) throw new Error('no Launcher tile for ' + id);
    await page.mouse.move(640, 5);
    await page.mouse.move(t.x, t.y, { steps: 10 });
    await hold(t.x, t.y, 2500);
    for (let k = 0; k < 40 && (await active()) !== id; k++) await hold(t.x, t.y, 500); // with the tracker running, frames are slow and the Launcher counts in capped steps
    await sleep(500); // fade completes
  };
  // Idempotent: the Photo Booth check and the camera block below both call it.
  let cameraStarted = false;
  const startCamera = async () => {
    if (cameraStarted) return;
    cameraStarted = true;
    if (await page.evaluate(() => document.body.classList.contains('clean'))) await page.keyboard.press('h'); // the Start camera button is inside the panel
    await page.click('#startBtn');
    await page.waitForFunction(() => /^(Tracking hands|Camera or hand tracker failed)/.test(document.getElementById('status').textContent), null, { timeout: 60000 });
    const text = await page.locator('#status').textContent();
    if (!text.startsWith('Tracking hands')) fail('camera start: ' + text);
  };
  const toLauncher = async what => {
    await page.evaluate(() => document.activeElement.blur()); // keys are ignored while a checkbox has focus
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => window.__activeGame == null, null, { timeout: 5000 }).catch(() => {}); // slow runners need more than a fixed sleep
    if ((await active()) !== null) fail('Esc did not leave ' + what);
  };

  if ((await active()) !== null) fail('page did not open on the Launcher');
  await page.keyboard.press('h'); // hide the settings panel, which covers the first tile and the Home tile
  const ids = (await tiles()).map(t => t.id);
  if (!ids.length) fail('Launcher published no tiles');
  const first = ids[0];
  await launch(first);
  if ((await active()) !== first) fail(`Dwell on the ${first} tile did not start it, got ` + (await active()));

  // Home tile: bottom-left, centre about (101, 619) at 1280x720. Arrive from outside, then Dwell 3 s.
  await page.mouse.move(400, 400, { steps: 5 });
  await page.waitForFunction(() => window.__homeDwell.armed, null, { timeout: 120000 }); // Home arms after 1 s of game time empty: 20 frames, minutes on a slow runner
  await page.mouse.move(101, 619, { steps: 10 });
  for (let t = 0; t < 40000 && (await active()) !== null; t += 500) await hold(101, 619, 500); // state-based: slow frames stretch the 3 s Dwell
  if ((await active()) !== null) fail('Dwell on the Home tile did not return to the Launcher');

  await launch(first);
  if ((await active()) !== first) fail('second launch failed');
  await toLauncher(first);

  // Launcher tiles must fit and not overlap each other, the Home tile or the gear, at 1280x720 and 390x844.
  for (const [W, H] of [[1280, 720], [390, 844]]) {
    await page.setViewportSize({ width: W, height: H });
    await sleep(500);
    const { ts, gear } = await page.evaluate(() => {
      const g = document.getElementById('gear').getBoundingClientRect();
      return { ts: window.__tiles, gear: { l: g.left, t: g.top, r: g.right, b: g.bottom } };
    });
    const U = Math.min(W, H), home = { l: 0.03 * U, t: H - 0.25 * U, r: 0.25 * U, b: H - 0.03 * U };
    const rects = ts.map(t => ({ id: t.id, l: t.x - t.w / 2, t: t.y - t.h / 2, r: t.x + t.w / 2, b: t.y + t.h / 2 }));
    const hit = (a, b) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
    for (const a of rects) {
      if (a.l < 0 || a.t < 0 || a.r > W || a.b > H) fail(`Launcher tile ${a.id} is outside the ${W}x${H} view`);
      if (hit(a, home)) fail(`Launcher tile ${a.id} overlaps the Home tile at ${W}x${H}`);
      if (hit(a, gear)) fail(`Launcher tile ${a.id} overlaps the gear at ${W}x${H}`);
      for (const b of rects) if (a.id < b.id && hit(a, b)) fail(`Launcher tiles ${a.id} and ${b.id} overlap at ${W}x${H}`);
    }
  }
  await page.setViewportSize({ width: 1280, height: 720 });
  await sleep(500);

  // Per-Game checks: scripts/games/<id>.mjs, each in its own try. A Game with no file is only launched.
  const files = readdirSync(new globalThis.URL('./games/', import.meta.url)).filter(f => f.endsWith('.mjs') && (!process.env.SMOKE_ONLY || f.startsWith(process.env.SMOKE_ONLY))).map(f => f.slice(0, -4));
  const ctx = { page, launch, active, whole, pixels, hold, fail, sleep, startCamera };
  if (PART !== 'core') for (const id of [...new Set([...ids, ...files])].sort().filter(id => !process.env.SMOKE_ONLY || id === process.env.SMOKE_ONLY)) {
    try {
      if (files.includes(id)) await (await import(`./games/${id}.mjs`)).default(ctx);
      else { await launch(id); if ((await active()) !== id) fail(`Dwell on the ${id} tile did not start it, got ` + (await active())); }
    } catch (e) {
      fail(`scripts/games/${id}.mjs: ` + (e.stack || e));
    }
    try { await toLauncher(id); } catch (e) { fail(`returning from ${id}: ` + (e.stack || e)); }
  }
  if (PART === 'games') { // the rest of the script is the core part
    console.log('external requests:', JSON.stringify(external));
    if (external.length) fail('external requests: ' + external.join(', '));
    await browser.close(); server.kill();
    if (!failed) console.log('smoke: ok');
    process.exit(failed ? 1 : 0);
  }

  // Camera, hand tracker and frame time (the Photo Booth check may have started the camera already).
  await startCamera();
  await page.clock.fastForward(65000);
  await page.waitForTimeout(1500);
  // the guard in src/tracking.ts must be what stops the request (a route abort would also reject)
  const guard = await page.evaluate(() => fetch('https://odml.pa.googleapis.com/v1/log', { method: 'POST' }).then(() => 'sent', e => e.message));
  if (guard !== 'blocked: outside request') fail('usage logging to Google is not blocked: ' + guard);
  await page.check('#testView');
  await page.waitForTimeout(1000);
  if ((await whole()) < 2) fail('canvas is a single flat colour in Test view');
  await page.uncheck('#testView');

  // Bright floor: filter on the stage, light grey preview, no filter in Test view
  const filt = () => page.evaluate(() => getComputedStyle(document.getElementById('stage')).filter);
  await page.selectOption('#floorBrightness', '2');
  if (!(await filt()).includes('brightness(2)')) fail('Extra bright did not set brightness(2): ' + (await filt()));
  await page.check('#tilePreview');
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  if (bg !== 'rgb(185, 185, 180)') fail('tile preview background is ' + bg);
  await page.check('#testView');
  if ((await filt()) !== 'none') fail('Test view still has a filter: ' + (await filt()));
  await page.uncheck('#testView');
  await page.uncheck('#tilePreview');
  await page.selectOption('#floorBrightness', '1.5');
  const ft = await page.evaluate(() => new Promise(done => {
    const ts = [];
    const tick = t => { ts.push(t); if (t - ts[0] < 10000) requestAnimationFrame(tick); else {
      const d = ts.slice(1).map((v, i) => v - ts[i]).sort((a, b) => a - b);
      done({ median: d[Math.floor(d.length * 0.5)], p95: d[Math.floor(d.length * 0.95)], n: d.length });
    } };
    requestAnimationFrame(tick);
  }));
  console.log(`frame time over ${ft.n} frames: median ${ft.median.toFixed(1)} ms, p95 ${ft.p95.toFixed(1)} ms`);

  // Clip: opt-in video sent to the owner's Rustrak. The envelope goes to this server and is captured, not sent anywhere else.
  const envelopes = [];
  await desktop.route('**/api/1/envelope/**', async route => {
    envelopes.push(route.request().postDataBuffer()?.toString('latin1') ?? '');
    await route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
  });
  await page.fill('#reportDsn', `http://abc@localhost:${PORT}/1`);
  await page.dispatchEvent('#reportDsn', 'change');
  await page.selectOption('#clipSeconds', '5');
  await page.waitForFunction(() => !document.getElementById('clipBtn').disabled, null, { timeout: 15000, polling: 500 });
  page.once('dialog', d => d.dismiss());
  await page.click('#clipBtn');
  await page.waitForTimeout(1000);
  await page.clock.fastForward(10000);
  await page.waitForTimeout(500);
  if (envelopes.some(e => e.includes('clip-'))) fail('a clip was sent although the confirm was dismissed');
  if ((await page.textContent('#clipBtn')) !== 'Record a clip') fail('dismissed confirm still started a clip');
  page.once('dialog', d => d.accept());
  await page.click('#clipBtn');
  // The MediaRecorder runs in real time while the fake clock only moves when told: advance both together.
  for (let i = 0; i < 16 && !envelopes.some(e => e.includes('clip-')); i++) { await page.clock.fastForward(1000); await page.waitForTimeout(1000); }
  await page.waitForTimeout(1500);
  const clipEnv = envelopes.find(e => e.includes('clip-'));
  if (!clipEnv) fail('no envelope with a clip arrived');
  else {
    console.log(`clip envelope: ${clipEnv.length} bytes, status "${await page.textContent('#clipStatus')}"`);
    if (!clipEnv.includes('video/webm')) fail('clip envelope has no video/webm');
    if (clipEnv.length < 1000) fail('clip envelope is smaller than 1 kB');
  }

  for (const e of errors) fail(e);

  // ---- Phone pass: Pixel 7 emulation, touch only ----
  const phone = await browser.newContext({ ...devices['Pixel 7'] });
  await recordExternal(phone);
  const pp = await phone.newPage();
  const perrors = [];
  pp.on('console', m => { if (m.type() === 'error') perrors.push('phone console: ' + m.text()); });
  pp.on('pageerror', e => perrors.push('phone pageerror: ' + e.message));
  await pp.goto(URL);
  await pp.waitForTimeout(1000);
  const clean = () => pp.evaluate(() => document.body.classList.contains('clean'));
  const edge = await pp.evaluate(() => document.getElementById('panel').getBoundingClientRect().right);
  if (edge > (await pp.evaluate(() => window.innerWidth))) fail('panel right edge is outside the phone viewport: ' + edge);
  await pp.tap('#gear');
  if (!(await clean())) fail('gear tap did not hide the panel');
  await pp.tap('#gear');
  if (await clean()) fail('second gear tap did not show the panel');
  // The first Launcher tile: drive its centre with touch pointer events for 2.5 s.
  const t0 = (await pp.evaluate(() => window.__tiles))[0];
  await pp.evaluate(async ({ x, y }) => {
    const c = document.getElementById('stage');
    const fire = (type, dx) => c.dispatchEvent(new PointerEvent(type, { pointerType: 'touch', pointerId: 7, isPrimary: true, bubbles: true, clientX: x + dx, clientY: y }));
    fire('pointerdown', 0);
    for (let t = 0; t < 40000 && !window.__activeGame; t += 250) { fire('pointermove', t % 500 ? 4 : 0); await new Promise(r => setTimeout(r, 250)); } // Dwell counts frames, and CI frames are slow: hold until it starts
  }, t0);
  await pp.waitForTimeout(500);
  if ((await pp.evaluate(() => window.__activeGame)) !== t0.id) fail('phone: Dwell did not start ' + t0.id);
  await pp.tap('#backBtn');
  await pp.waitForFunction(() => window.__activeGame == null, null, { timeout: 15000 }).catch(() => {}); // slow CI frames: wait for the state, not a fixed 900 ms
  if ((await pp.evaluate(() => window.__activeGame)) !== null) fail('phone: Back to Launcher did not return to the Launcher');
  for (const e of perrors) fail(e);
  console.log('external requests:', JSON.stringify(external));
  if (external.length) fail('external requests: ' + external.join(', '));
} catch (e) {
  fail(e.stack || String(e));
} finally {
  await browser?.close();
  server.kill();
}
if (!failed) console.log('smoke: ok');
process.exit(failed ? 1 : 0);
