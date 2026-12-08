// Browser check: serves dist/ with vite preview and drives it in headless Chromium.
import { spawn, execSync } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
function loadPlaywright() {
  try { return require('playwright'); } catch {}
  return require(execSync('npm root -g').toString().trim() + '/playwright'); // global install
}
const { chromium, devices } = loadPlaywright();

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
  // Launcher tiles: side 0.35 * UNIT, gap 0.08 * UNIT, centred in a row, so tile i is at W/2 + (i - (n-1)/2) * (side+gap).
  const launch = async i => {
    const U = 720, step = 0.43 * U, x = 640 + (i - 1.5) * step; // four tiles
    await page.mouse.move(100, 100);
    await page.mouse.move(x, 360, { steps: 10 });
    await hold(x, 360, 2500);
    for (let k = 0; k < 40 && (await active()) === null; k++) await hold(x, 360, 500); // with the tracker running, frames are slow and the Launcher counts in capped steps
    await page.waitForTimeout(500); // fade completes
  };
  const launchAquarium = () => launch(0);

  if ((await active()) !== null) fail('page did not open on the Launcher');
  await page.keyboard.press('h'); // hide the settings panel, which covers the first tile and the Home tile
  await launchAquarium();
  if ((await active()) !== 'aquarium') fail('Dwell on the Aquarium tile did not start it, got ' + (await active()));

  await page.mouse.move(400, 300, { steps: 10 });
  await page.mouse.move(640, 360, { steps: 10 });
  const before = await pixels();
  await page.mouse.click(640, 360);
  await page.waitForTimeout(300);
  const after = await pixels();
  if (before.every((v, i) => v === after[i])) fail('pixels near the centre did not change after the click');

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
  // Bubble Pop-It: launch from the second tile, pop bubbles by clicking, check pixels change.
  await launch(1);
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
  await page.keyboard.press('Escape');
  await page.waitForTimeout(900);
  if ((await active()) !== null) fail('Esc did not leave Bubble Pop-It');

  // Floor Piano: launch from the third tile, click each key and a pad, then Follow the Glowing Key.
  await launch(2);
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
  await page.keyboard.press('Escape');
  await page.waitForTimeout(900);
  if ((await active()) !== null) fail('Esc did not leave Floor Piano');
  // Four Launcher tiles must fit and not overlap at 1280x720 and 390x844 (same formula as src/launcher.ts).
  // Sample the stage: each tile's left edge is bright, each gap and both margins are dark.
  for (const [W, H] of [[1280, 720], [390, 844]]) {
    await page.setViewportSize({ width: W, height: H });
    await page.waitForTimeout(500);
    const px = await page.evaluate(({ W, H }) => {
      const c = document.getElementById('stage'), k = c.width / W, g = c.getContext('2d');
      const U = Math.min(W, H), gap = 0.08 * U, side = Math.min(0.35 * U, (0.94 * W - 3 * gap) / 4), x0 = (W - (4 * side + 3 * gap)) / 2;
      const lum = x => { const d = g.getImageData(Math.round(x * k), Math.round(H / 2 * k), 1, 1).data; return d[0] + d[1] + d[2]; };
      return { tiles: [0, 1, 2, 3].map(i => lum(x0 + i * (side + gap) + side * 0.03)), gaps: [-gap / 2, side + gap / 2, 2 * side + 1.5 * gap, 3 * side + 2.5 * gap, 4 * side + 3.5 * gap].map(o => lum(x0 + o)) };
    }, { W, H });
    if (px.tiles.some(v => v < 200) || px.gaps.some(v => v > 200)) fail(`Launcher tiles do not fit or overlap at ${W}x${H}: ${JSON.stringify(px)}`);
  }
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.waitForTimeout(500);

  // Camera, hand tracker and frame time, inside the running Aquarium.
  await launchAquarium();
  await page.keyboard.press('h'); // show the panel again; the Start camera button is inside it
  await page.click('#startBtn');
  const status = page.locator('#status');
  await page.waitForFunction(() => /^(Tracking hands|Camera or hand tracker failed)/.test(document.getElementById('status').textContent), null, { timeout: 60000 });
  const text = await status.textContent();
  if (!text.startsWith('Tracking hands')) fail('camera start: ' + text);
  await page.clock.fastForward(65000);
  await page.waitForTimeout(1500);
  // the guard in src/tracking.ts must be what stops the request (a route abort would also reject)
  const guard = await page.evaluate(() => fetch('https://odml.pa.googleapis.com/v1/log', { method: 'POST' }).then(() => 'sent', e => e.message));
  if (guard !== 'blocked: outside request') fail('usage logging to Google is not blocked: ' + guard);
  await page.check('#testView');
  await page.waitForTimeout(1000);
  if ((await whole()) < 2) fail('canvas is a single flat colour in Test view');
  await page.uncheck('#testView');

  // Photo Booth: the camera is running now. Hold the mouse on the button; the MediaRecorder runs in real time, so poll with real waits.
  await page.evaluate(() => document.activeElement.blur()); // keys are ignored while a checkbox has focus
  await page.keyboard.press('Escape');
  await page.waitForTimeout(900);
  await launch(3);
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
  if (phases.join(',') !== 'idle,counting,recording,playing,idle') fail('Photo Booth did not run idle > counting > recording > playing > idle: ' + phases.join(' > '));
  const takeSize = await page.evaluate(() => window.__takeSize);
  console.log('take size:', takeSize, 'bytes');
  if (!(takeSize > 1000)) fail('Photo Booth: Take is smaller than 1 kB: ' + takeSize);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(900);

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
  // Aquarium is the first of four tiles (same sizing as src/launcher.ts): drive its centre with touch pointer events for 2.5 s.
  await pp.evaluate(async () => {
    const U = Math.min(innerWidth, innerHeight), gap = 0.08 * U, side = Math.min(0.35 * U, (0.94 * innerWidth - 3 * gap) / 4);
    const c = document.getElementById('stage'), x = (innerWidth - (4 * side + 3 * gap)) / 2 + side / 2, y = innerHeight / 2;
    const fire = (type, dx) => c.dispatchEvent(new PointerEvent(type, { pointerType: 'touch', pointerId: 7, isPrimary: true, bubbles: true, clientX: x + dx, clientY: y }));
    fire('pointerdown', 0);
    for (let t = 0; t < 2500; t += 250) { fire('pointermove', t % 500 ? 4 : 0); await new Promise(r => setTimeout(r, 250)); }
  });
  await pp.waitForTimeout(500);
  if ((await pp.evaluate(() => window.__activeGame)) !== 'aquarium') fail('phone: Dwell did not start the Aquarium');
  await pp.tap('#backBtn');
  await pp.waitForTimeout(900);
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
