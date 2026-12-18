import { FilesetResolver, HandLandmarker, PoseLandmarker } from '@mediapipe/tasks-vision';
import { $, S, save, setStatus, view, stage, preview, pctx, video } from './settings';
import { audio } from './audio';
import { associate, coverFit } from './pure';
import { floorDetections } from './floor-rule';
import { tag, failure, timed, cameraStarted, metric, sendGauges } from './report';
import { MOTION_H, MOTION_W, liveMask, motionStep, polyMask, screenChange, type MotionTrack } from './motion';
import { camToScreen, calibrating, calClicks, CAL_COLORS } from './calibration';

// MediaPipe's task runtime posts usage numbers to Google every minute; this arcade must make no outside requests.
const realFetch = window.fetch.bind(window);
window.fetch = (input, init) => /odml\.pa\.googleapis\.com/.test(String(input instanceof Request ? input.url : input))
  ? Promise.reject(new TypeError('blocked: outside request')) : realFetch(input, init);

export type Contact = {
  id: number;
  kind: 'hand' | 'foot' | 'mouse' | 'motion';
  x: number; y: number;   // Floor position, CSS pixels
  r: number;              // radius, CSS pixels
  strike: boolean;        // true only on the frame a Strike fires
};

export { associate };

export const stats = {
  startedAt: 0,
  handFrames: 0, handFramesFound: 0,   // hand model runs, and runs that found at least one hand
  poseFrames: 0, poseFramesFound: 0,   // same for the body model
  footFrames: 0,                       // body model runs that yielded at least one foot Contact
  footEnergyMax: 0, footFastEvents: 0, // fastest ankle seen, and times it passed FOOT_FAST: tells a stomp that was too soft from one never seen
  strikes: { hand: 0, foot: 0 },
  ankleVis: [0, 0, 0],                // bodies by best ankle visibility: < 0.2, 0.2-0.5 (dropped), >= 0.5 (a foot): says whether the threshold or the camera view is the problem
  motionContacts: 0, motionIgnored: 0, motionCells: 0, // floor-motion tracks made, and camera cells skipped because the Game's own picture changed there
  detectMs: [] as number[],            // last 300 detectForVideo durations
  handDelegate: 'none', poseDelegate: 'none',
};

let facing: string | undefined;
// Laptop webcams report no facing mode, so then the Mirror setting decides.
export const selfFacing = () => facing === 'user' || (facing === undefined && S.mirror);

// Foot Strike (a footstep landing): ankle speed in shin-lengths per second. Both numbers are guesses: tune them on a real floor.
export const FOOT_FAST = 3, FOOT_SLOW = 1;

type Track = {
  kind: 'hand' | 'foot'; fastAt: number;
  id: number; cx: number; cy: number; size: number; lm: any; seen: number;
  hist: { t: number; x: number; y: number; s: number }[];
  energy: number; cooldown: number; x: number; y: number; r: number; fresh: boolean; strike: boolean;
};
type MouseHand = { id: number; x: number; y: number; r: number; seen: number; strike: boolean };

let tracks: Track[] = [];            // camera hand tracks
let mouseHand: MouseHand | null = null; // mouse test hand
let nextId = 1;
type MotionContact = MotionTrack & { x: number; y: number; r: number };
let motionTracks: MotionContact[] = [];                      // track ids; the mouse is 0
let meterLevel = 0;

// Each Contact's strike flag is read once, then cleared, so it is true for exactly one frame.
export function contactsNow(now: number): Contact[] {
  const list: Contact[] = tracks.filter(t => now - t.seen < 250).map(t => {
    const c: Contact = { id: t.id, kind: t.kind, x: t.x, y: t.y, r: t.r, strike: t.strike };
    if (t.strike) camStrikes.push({ x: t.cx, y: t.cy, at: now });
    t.strike = false; return c;
  });
  for (const m of motionTracks) if (now - m.seen < 250) list.push({ id: m.id, kind: 'motion', x: m.x, y: m.y, r: m.r, strike: false });
  if (mouseHand) { // stays until the pointer leaves, so a still mouse can Dwell
    list.push({ id: mouseHand.id, kind: 'mouse', x: mouseHand.x, y: mouseHand.y, r: mouseHand.r, strike: mouseHand.strike });
    mouseHand.strike = false;
  }
  return list;
}

// Soft light under each Contact: looks magical and also lights the skin so the camera sees it on a dark floor
export function drawContactGlow(c: CanvasRenderingContext2D, contacts: Contact[]) {
  if (!S.handGlow) return;
  for (const h of contacts) {
    const r = Math.max(h.r * 2.2, view.UNIT * 0.1);
    const g = c.createRadialGradient(h.x, h.y, 0, h.x, h.y, r);
    g.addColorStop(0, 'rgba(255,240,200,0.35)'); g.addColorStop(1, 'rgba(255,240,200,0)');
    c.fillStyle = g; c.beginPath(); c.arc(h.x, h.y, r, 0, Math.PI * 2); c.fill();
    // White disc and a saturated ring so a Contact still shows on a light floor
    c.fillStyle = 'rgba(255,255,255,0.9)'; c.beginPath(); c.arc(h.x, h.y, r * 0.35, 0, Math.PI * 2); c.fill();
    c.strokeStyle = h.kind === 'hand' ? '#00e5ff' : h.kind === 'foot' ? '#ffe600' : h.kind === 'motion' ? '#ff8cff' : '#ffffff'; c.lineWidth = 0.012 * view.UNIT;
    c.beginPath(); c.arc(h.x, h.y, r * 0.35, 0, Math.PI * 2); c.stroke();
  }
}

type Det = { cx: number; cy: number; size: number; lm: any; r: number };

// Hand and foot tracks live in one list; each kind is matched only against its own kind.
function updateTracks(kind: 'hand' | 'foot', dets: Det[], now: number) {
  const matched = associate(tracks.filter(t => t.kind === kind), dets, 0.25);
  const vw = video.videoWidth || 1, vh = video.videoHeight || 1;
  dets.forEach((d, i) => {
    let best = matched[i];
    if (!best) {
      best = { kind, fastAt: -Infinity, id: nextId++, hist: [], energy: 0, cooldown: 0, x: 0, y: 0, r: 0, fresh: true, strike: false, cx: d.cx, cy: d.cy, size: d.size, lm: d.lm, seen: now };
      tracks.push(best);
    }
    Object.assign(best, { cx: d.cx, cy: d.cy, size: d.size, lm: d.lm, seen: now });

    // Floor position (smoothed)
    const [sx, sy] = camToScreen(d.cx, d.cy);
    if (best.fresh) { best.x = sx; best.y = sy; best.r = d.r; best.fresh = false; }
    else { best.x += (sx - best.x) * 0.5; best.y += (sy - best.y) * 0.5; best.r += (d.r - best.r) * 0.3; }

    // energy: speed in hand-lengths (or shin-lengths) per second; hands also count how fast they grow/shrink (moving toward/away from camera)
    best.hist.push({ t: now, x: d.cx * vw, y: d.cy * vh, s: d.size });
    while (best.hist.length > 2 && now - best.hist[0].t > 120) best.hist.shift();
    const a = best.hist[0], b = best.hist[best.hist.length - 1], dt = (b.t - a.t) / 1000;
    if (dt > 0.03 && a.s > 2 && b.s > 2) {
      const planar = Math.hypot(b.x - a.x, b.y - a.y) / ((a.s + b.s) / 2) / dt;
      const depth = kind === 'hand' ? Math.abs(Math.log(b.s / a.s)) / dt : 0;
      best.energy = planar + 4 * depth;
    } else best.energy = 0;

    if (kind === 'hand') {
      if (best.energy > S.slapThresh && now > best.cooldown) {
        best.cooldown = now + 600;
        best.strike = true; stats.strikes.hand++; metric.count('strike', { kind: 'hand' });
      }
    } else {
      // footstep: was fast within the last 200 ms, now slow
      stats.footEnergyMax = Math.max(stats.footEnergyMax, best.energy);
      if (best.energy > FOOT_FAST) { if (now - best.fastAt > 400) stats.footFastEvents++; best.fastAt = now; }
      if (best.energy < FOOT_SLOW && now - best.fastAt < 200 && now > best.cooldown) {
        best.cooldown = now + 400; best.fastAt = -Infinity;
        best.strike = true; stats.strikes.foot++; metric.count('strike', { kind: 'foot' });
      }
    }
  });
  tracks = tracks.filter(t => now - t.seen < 400);
  const e = Math.max(0, ...tracks.filter(t => t.kind === 'hand').map(t => t.energy || 0));
  meterLevel = Math.max(e, meterLevel * 0.85);
}

// Camera hand/pose results -> tracks. Only the model that just ran updates its own tracks.
let handDets: Det[] = [], poses: any[][] = [];
function onHands(results: any, now: number) {
  const { UNIT } = view;
  const vw = video.videoWidth || 1, vh = video.videoHeight || 1;
  handDets = [];
  stats.handFrames++;
  for (const lm of results.landmarks || []) {
    // palm centre = mean of wrist + 4 knuckles; size = wrist to middle knuckle
    let cx = 0, cy = 0; for (const i of [0, 5, 9, 13, 17]) { cx += lm[i].x; cy += lm[i].y; } cx /= 5; cy /= 5;
    const size = Math.hypot((lm[9].x - lm[0].x) * vw, (lm[9].y - lm[0].y) * vh);
    const [ex, ey] = camToScreen(lm[9].x, lm[9].y), [wx, wy] = camToScreen(lm[0].x, lm[0].y);
    handDets.push({ cx, cy, size, lm, r: Math.max(UNIT * 0.04, Math.hypot(ex - wx, ey - wy) * 1.1) });
  }
  if (handDets.length) stats.handFramesFound++;
  const keep = floorDetections(handDets, poses).filter(d => d.kind === 'hand');
  updateTracks('hand', keep.map(k => handDets.find(h => h.cx === k.cx && h.cy === k.cy)!), now);
}
function onPoses(results: any, now: number) {
  poses = results.landmarks || [];
  stats.poseFrames++; if (poses.length) stats.poseFramesFound++;
  for (const body of poses) { const v = Math.max(body[27]?.visibility ?? 0, body[28]?.visibility ?? 0); stats.ankleVis[v < 0.2 ? 0 : v < 0.5 ? 1 : 2]++; }
  const vw = video.videoWidth || 1, vh = video.videoHeight || 1;
  const feet: Det[] = floorDetections([], poses).filter(d => d.kind === 'foot').map(d => {
    // shin = knee to ankle of the same leg, in video pixels; the ankle is found again by its exact coordinates
    let size = 0;
    for (const body of poses) for (const [k, a] of [[25, 27], [26, 28]]) {
      if (body[a].x === d.cx && body[a].y === d.cy) size = Math.hypot((body[k].x - body[a].x) * vw, (body[k].y - body[a].y) * vh);
    }
    return { cx: d.cx, cy: d.cy, size, lm: null, r: view.UNIT * 0.05 };
  });
  if (feet.length) stats.footFrames++;
  updateTracks('foot', feet, now);
}

// Mouse test: move = hand, click = Strike
stage.addEventListener('pointermove', e => {
  const now = performance.now();
  if (!mouseHand) mouseHand = { id: 0, x: e.clientX, y: e.clientY, r: view.UNIT * 0.06, seen: now, strike: false };
  mouseHand.x = e.clientX; mouseHand.y = e.clientY; mouseHand.seen = now;
});
stage.addEventListener('pointerdown', e => {
  audio();
  const now = performance.now();
  if (!mouseHand) mouseHand = { id: 0, x: e.clientX, y: e.clientY, r: view.UNIT * 0.06, seen: now, strike: false };
  mouseHand.x = e.clientX; mouseHand.y = e.clientY; mouseHand.seen = now; mouseHand.strike = true;
});
stage.addEventListener('pointerleave', () => { mouseHand = null; });
// a lifted finger never fires pointerleave
stage.addEventListener('pointerup', e => { if (e.pointerType === 'touch') mouseHand = null; });

// ---------- Camera + MediaPipe ----------
let lastTimed = 0;
let landmarker: HandLandmarker | null = null, poseLandmarker: PoseLandmarker | null = null, lastVideoTime = -1, runPose = false;

async function loadLandmarker() {
  setStatus('Loading hand and body trackers…');
  const files = await FilesetResolver.forVisionTasks('./mediapipe');
  const opts = (delegate: 'GPU' | 'CPU') => ({
    baseOptions: { modelAssetPath: './models/hand_landmarker.task', delegate },
    runningMode: 'VIDEO' as const, numHands: 2 * S.playerCapacity,
    minHandDetectionConfidence: 0.35, minHandPresenceConfidence: 0.35, minTrackingConfidence: 0.35,
  });
  try { landmarker = await HandLandmarker.createFromOptions(files, opts('GPU')); stats.handDelegate = 'GPU'; }
  catch { landmarker = await HandLandmarker.createFromOptions(files, opts('CPU')); stats.handDelegate = 'CPU'; metric.count('model.cpu_fallback', { model: 'hand' }); }
  tag('handDelegate', stats.handDelegate);
  const popts = (delegate: 'GPU' | 'CPU') => ({
    baseOptions: { modelAssetPath: './models/pose_landmarker_lite.task', delegate },
    runningMode: 'VIDEO' as const, numPoses: S.playerCapacity,
  });
  // Feet are optional: if the body tracker cannot load, hands still work
  try { poseLandmarker = await PoseLandmarker.createFromOptions(files, popts('GPU')); stats.poseDelegate = 'GPU'; }
  catch { try { poseLandmarker = await PoseLandmarker.createFromOptions(files, popts('CPU')); stats.poseDelegate = 'CPU'; metric.count('model.cpu_fallback', { model: 'body' }); } catch (e) { console.warn('Body tracker unavailable', e); metric.count('model.unavailable', { model: 'body' }); } }
  tag('poseDelegate', stats.poseDelegate);
}
$('playerCapacity').addEventListener('change', () => {
  landmarker?.setOptions({ numHands: 2 * S.playerCapacity });
  poseLandmarker?.setOptions({ numPoses: S.playerCapacity });
});

async function listCameras() {
  const sel = $('cameraSel') as HTMLSelectElement;
  const devs = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput');
  sel.innerHTML = '';
  devs.forEach((d, i) => { const o = document.createElement('option'); o.value = d.deviceId; o.textContent = d.label || `Camera ${i + 1}`; sel.appendChild(o); });
  if (S.cameraId && devs.some(d => d.deviceId === S.cameraId)) sel.value = S.cameraId;
}

const keepAwake = () => { (navigator as any).wakeLock?.request('screen').catch(() => {}); }; // missing or refused: ignore
document.addEventListener('visibilitychange', () => { if (!document.hidden && video.srcObject) keepAwake(); });

async function startCamera() {
  audio();
  const btn = $('startBtn') as HTMLButtonElement; btn.disabled = true;
  try {
    if (video.srcObject) (video.srcObject as MediaStream).getTracks().forEach(t => t.stop());
    const vc: MediaTrackConstraints = { width: { ideal: 1280 }, height: { ideal: 720 } };
    if (S.cameraId) vc.deviceId = { exact: S.cameraId }; else vc.facingMode = { ideal: 'environment' };
    let stream: MediaStream;
    try { stream = await timed('start camera', () => navigator.mediaDevices.getUserMedia({ video: vc, audio: false })); }
    catch { delete vc.deviceId; delete vc.facingMode; stream = await navigator.mediaDevices.getUserMedia({ video: vc, audio: false }); }
    video.srcObject = stream; await video.play();
    facing = stream.getVideoTracks()[0].getSettings().facingMode;
    tag('facing', facing ?? 'unknown');
    const { handDelegate, poseDelegate } = stats; // models stay loaded across a camera restart
    Object.assign(stats, { startedAt: performance.now(), handFrames: 0, handFramesFound: 0, poseFrames: 0, poseFramesFound: 0, footFrames: 0, footEnergyMax: 0, footFastEvents: 0, ankleVis: [0, 0, 0], motionContacts: 0, motionIgnored: 0, motionCells: 0, detectMs: [], handDelegate, poseDelegate });
    stats.strikes = { hand: 0, foot: 0 };
    cameraStarted();
    keepAwake();
    await listCameras();
    const id = stream.getVideoTracks()[0].getSettings().deviceId; if (id) ($('cameraSel') as HTMLSelectElement).value = id;
    preview.height = Math.round(preview.width * video.videoHeight / video.videoWidth);
    if (!landmarker) await timed('load trackers', loadLandmarker);
    btn.textContent = 'Restart camera';
    setStatus(S.calib ? 'Tracking hands. Press H to hide this panel.' : 'Tracking hands. Next: Calibrate (C) so fish line up with the floor.');
  } catch (err) {
    console.error(err);
    failure(err, 'startCamera');
    setStatus('Camera or hand tracker failed: ' + ((err as Error).message || err), true);
  } finally { btn.disabled = false; }
}
setInterval(() => { if (stats.startedAt) sendGauges(); }, 30000);
$('startBtn').addEventListener('click', startCamera);
$('cameraSel').addEventListener('change', e => { S.cameraId = (e.target as HTMLSelectElement).value; save(); if (video.srcObject) startCamera(); });

// ---------- Floor motion (opt-in): frame difference on a small greyscale picture, inside the Calibration area, ~15 Hz ----------
const mCanvas = document.createElement('canvas'); mCanvas.width = MOTION_W; mCanvas.height = MOTION_H;
const mctx = mCanvas.getContext('2d', { willReadFrequently: true })!;
let mPrev: Uint8Array | null = null, mMask = new Uint8Array(MOTION_W * MOTION_H).fill(1), mMaskKey = '', mLast = 0;
// The stage picture at the same small size, to skip camera cells where the Game itself just drew something new
const sCanvas = document.createElement('canvas'); sCanvas.width = MOTION_W; sCanvas.height = MOTION_H;
const sctx = sCanvas.getContext('2d', { willReadFrequently: true })!;
let sPrev: Uint8Array | null = null, sChanged: Uint8Array[] = [], sMap: Int32Array | null = null;
const grey = (c: CanvasRenderingContext2D) => {
  const px = c.getImageData(0, 0, MOTION_W, MOTION_H).data, g = new Uint8Array(MOTION_W * MOTION_H);
  for (let i = 0; i < g.length; i++) g[i] = (px[i * 4] * 77 + px[i * 4 + 1] * 150 + px[i * 4 + 2] * 29) >> 8;
  return g;
};
// camera cell -> stage cell through the Calibration, -1 when it lands off the Floor
function stageMap() {
  const m = new Int32Array(MOTION_W * MOTION_H);
  for (let y = 0; y < MOTION_H; y++) for (let x = 0; x < MOTION_W; x++) {
    const [sx, sy] = camToScreen((x + 0.5) / MOTION_W, (y + 0.5) / MOTION_H);
    const X = Math.floor(sx / view.W * MOTION_W), Y = Math.floor(sy / view.H * MOTION_H);
    m[y * MOTION_W + x] = X >= 0 && X < MOTION_W && Y >= 0 && Y < MOTION_H ? Y * MOTION_W + X : -1;
  }
  return m;
}
const mId = { v: 0 };
function detectMotion(now: number) {
  if (!S.floorMotion) { motionTracks = []; mPrev = null; sPrev = null; sChanged = []; return; }
  if (now - mLast < 66 || video.readyState < 2) return;
  mLast = now;
  const poly = S.testView ? [] : S.calib?.cam ?? [], key = JSON.stringify([poly, view.W, view.H]);
  const projected = !S.testView && !!S.calib; // only then does the camera see the stage picture
  if (key !== mMaskKey) { mMaskKey = key; mMask = polyMask(MOTION_W, MOTION_H, poly); sMap = projected ? stageMap() : null; }
  mctx.drawImage(video, 0, 0, MOTION_W, MOTION_H); // the downscale is also the blur
  const cur = grey(mctx);
  let mask: Uint8Array = mMask;
  if (sMap) {
    sctx.drawImage(stage, 0, 0, MOTION_W, MOTION_H);
    const sCur = grey(sctx);
    if (sPrev) sChanged = [screenChange(sPrev, sCur, MOTION_W, MOTION_H), ...sChanged].slice(0, 3); // ~200 ms: the camera sees the projector late
    sPrev = sCur;
    const live = liveMask(mMask, sMap, sChanged);
    mask = live.mask; stats.motionIgnored += live.ignored; stats.motionCells += live.ignored + live.mask.reduce((a, b) => a + b, 0);
  }
  if (mPrev) {
    const { UNIT } = view, before = mId.v;
    motionTracks = motionStep(mPrev, cur, mask, motionTracks, now, mId).map(t => {
      const [x, y] = camToScreen(t.cx, t.cy), rn = Math.sqrt(t.area / Math.PI) / MOTION_W;
      const [ex, ey] = camToScreen(t.cx + rn, t.cy);
      return { ...t, x, y, r: Math.max(UNIT * 0.06, Math.hypot(ex - x, ey - y)) };
    });
    if (mId.v > before) { stats.motionContacts += mId.v - before; metric.count('motion.contact', {}, mId.v - before); }
  }
  mPrev = cur;
}

export function detect(now: number) {
  detectMotion(now);
  if (!landmarker || video.readyState < 2 || video.currentTime === lastVideoTime) return;
  lastVideoTime = video.currentTime;
  // one model per video frame: hand, pose, hand, pose
  try {
    const pose = runPose && poseLandmarker, t0 = performance.now();
    const run = () => pose ? poseLandmarker!.detectForVideo(video, now) : landmarker!.detectForVideo(video, now);
    const res = now - lastTimed > 1000 ? (lastTimed = now, timed(pose ? 'detect pose' : 'detect hand', run)) : run();
    stats.detectMs.push(performance.now() - t0); if (stats.detectMs.length > 300) stats.detectMs.shift();
    if (pose) onPoses(res, now); else onHands(res, now);
  } catch (e) { console.warn(e); }
  runPose = !runPose;
}

// ---------- Preview (camera view in panel) ----------
export function drawPreview(now: number) {
  if (document.body.classList.contains('clean')) return;
  const pw = preview.width, ph = preview.height;
  if (video.readyState >= 2) pctx.drawImage(video, 0, 0, pw, ph);
  else { pctx.fillStyle = '#111'; pctx.fillRect(0, 0, pw, ph); pctx.fillStyle = '#789'; pctx.font = '13px system-ui'; pctx.fillText('Camera off', 12, 22); }

  for (const t of tracks) {
    if (now - t.seen > 250) continue;
    if (t.kind === 'foot') { pctx.fillStyle = '#5cc8ff'; pctx.beginPath(); pctx.arc(t.cx * pw, t.cy * ph, 4, 0, Math.PI * 2); pctx.fill(); continue; }
    pctx.fillStyle = t.energy > S.slapThresh ? '#ff5d5d' : '#7dffb0';
    for (const p of t.lm) { pctx.beginPath(); pctx.arc(p.x * pw, p.y * ph, 2.2, 0, Math.PI * 2); pctx.fill(); }
  }

  const pts = calibrating ? calClicks : (S.calib ? S.calib.cam : []);
  if (pts.length) {
    pctx.strokeStyle = '#ffcf5c'; pctx.lineWidth = 2; pctx.beginPath();
    pts.forEach(([x, y], i) => i ? pctx.lineTo(x * pw, y * ph) : pctx.moveTo(x * pw, y * ph));
    if (pts.length === 4) pctx.closePath(); pctx.stroke();
    pts.forEach(([x, y], i) => { pctx.fillStyle = CAL_COLORS[i]; pctx.beginPath(); pctx.arc(x * pw, y * ph, 5, 0, Math.PI * 2); pctx.fill(); });
  }
  const m = $('meterFill'), mark = $('meterMark'), maxE = 25;
  m.style.width = Math.min(100, meterLevel / maxE * 100) + '%';
  m.style.background = meterLevel > S.slapThresh ? 'var(--warn)' : 'var(--ok)';
  mark.style.left = (S.slapThresh / maxE * 100) + '%';
}

// Tracker markers shared by the Test view (Floor pixels) and the Clip (camera pixels): map turns normalized camera coordinates into the target canvas.
type Ring = { x: number; y: number; r: number; kind: Contact['kind'] };
function drawMarkers(c: CanvasRenderingContext2D, now: number, unit: number, map: (x: number, y: number) => [number, number], rings: Ring[], flashes: { x: number; y: number; at: number }[], dot: number) {
  const dots = (lms: { x: number; y: number }[], color: string) => {
    c.fillStyle = color;
    for (const p of lms) { const [x, y] = map(p.x, p.y); c.beginPath(); c.arc(x, y, dot, 0, Math.PI * 2); c.fill(); }
  };
  for (const body of poses) dots(body, '#fff');
  for (const d of handDets) dots(d.lm, '#7dffb0'); // every hand seen, also ones held above the Floor: those get dots but no ring

  const color = { hand: '#3ddc84', foot: '#4aa3ff', mouse: '#999', motion: '#ff8cff' };
  c.lineWidth = 3;
  for (const k of rings) { c.strokeStyle = color[k.kind]; c.beginPath(); c.arc(k.x, k.y, k.r, 0, Math.PI * 2); c.stroke(); }
  c.font = `${Math.round(unit * 0.022)}px system-ui`; c.textAlign = 'center';
  for (const s of flashes) {
    const p = (now - s.at) / 300;
    c.globalAlpha = 1 - p; c.strokeStyle = c.fillStyle = '#fff';
    c.beginPath(); c.arc(s.x, s.y, unit * (0.05 + 0.1 * p), 0, Math.PI * 2); c.stroke();
    c.fillText('Strike', s.x, s.y - unit * 0.16);
  }
  c.globalAlpha = 1; c.textAlign = 'start';
}

// Clip: markers drawn on the raw camera frame (no crop, no mirror). Returns each foot Contact's ankle visibility for the banner.
let camStrikes: { x: number; y: number; at: number }[] = []; // normalized camera position, filled by contactsNow so a one-frame Strike is not missed
export function drawClipMarkers(c: CanvasRenderingContext2D, now: number): string[] {
  const vw = video.videoWidth, vh = video.videoHeight;
  const live = tracks.filter(t => now - t.seen < 250);
  const rings: Ring[] = live.map(t => ({ x: t.cx * vw, y: t.cy * vh, r: Math.max(vh * 0.03, t.size * 0.8), kind: t.kind }));
  camStrikes = camStrikes.filter(s => now - s.at < 300);
  drawMarkers(c, now, vh, (x, y) => [x * vw, y * vh], rings, camStrikes.map(s => ({ x: s.x * vw, y: s.y * vh, at: s.at })), 4);
  return live.filter(t => t.kind === 'foot').map(t => {
    for (const body of poses) for (const a of [27, 28]) if (body[a].x === t.cx && body[a].y === t.cy) return (body[a].visibility ?? 0).toFixed(2);
    return '-';
  });
}

// ---------- Test view: camera picture with tracking markers over the Game ----------
let lastDraw = 0, fps = 0;
export function drawTestView(c: CanvasRenderingContext2D, contacts: Contact[], now: number) {
  const { W, H, UNIT } = view;
  if (lastDraw) fps += (1000 / Math.max(1, now - lastDraw) - fps) * 0.1;
  lastDraw = now;
  const f = coverFit(video.videoWidth, video.videoHeight, W, H);
  c.save();
  c.globalAlpha = 0.5;
  if (selfFacing()) { c.translate(W, 0); c.scale(-1, 1); c.drawImage(video, W - f.x - f.w, f.y, f.w, f.h); }
  else c.drawImage(video, f.x, f.y, f.w, f.h);
  c.restore();

  for (const k of contacts) if (k.strike) strikes.push({ x: k.x, y: k.y, at: now });
  strikes = strikes.filter(s => now - s.at < 300);
  drawMarkers(c, now, UNIT, camToScreen, contacts, strikes, 3);

  if (!S.testHud) return;
  const med = [...stats.detectMs].sort((a, b) => a - b)[stats.detectMs.length >> 1];
  const lines = [
    `${fps.toFixed(0)} fps, detect ${med === undefined ? '-' : med.toFixed(0) + ' ms'}`,
    `body: ${poses.length ? 'yes' : 'no'}`,
    `hands ${contacts.filter(k => k.kind === 'hand').length}, feet ${contacts.filter(k => k.kind === 'foot').length}`,
    `Strikes: hand ${stats.strikes.hand}, foot ${stats.strikes.foot}`,
    `hand ${stats.handDelegate}, body ${stats.poseDelegate}`,
  ];
  const lh = 20;
  c.fillStyle = 'rgba(0,0,0,0.5)'; c.fillRect(8, 8, 280, lines.length * lh + 8);
  c.fillStyle = '#fff'; c.textBaseline = 'top';
  lines.forEach((l, i) => c.fillText(l, 14, 12 + i * lh));
  c.textBaseline = 'alphabetic';
}
let strikes: { x: number; y: number; at: number }[] = [];
