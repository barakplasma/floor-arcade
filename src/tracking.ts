import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import { $, S, save, setStatus, view, stage, preview, pctx, video } from './settings';
import { audio } from './audio';
import { camToScreen, calibrating, calClicks, CAL_COLORS } from './calibration';

export type Contact = {
  id: number;
  kind: 'hand' | 'foot' | 'mouse';
  x: number; y: number;   // Floor position, CSS pixels
  r: number;              // radius, CSS pixels
  strike: boolean;        // true only on the frame a Strike fires
};

// Pure: one entry per detection, null = start a new track. Greedy nearest match, no track used twice.
export function associate<T extends { cx: number; cy: number }>(
  tracks: T[], dets: { cx: number; cy: number }[], maxDist: number,
): (T | null)[] {
  const used = new Set<T>();
  return dets.map(d => {
    let best: T | null = null, bd = maxDist;
    for (const t of tracks) { if (used.has(t)) continue; const dd = Math.hypot(t.cx - d.cx, t.cy - d.cy); if (dd < bd) { bd = dd; best = t; } }
    if (best) used.add(best);
    return best;
  });
}

type Track = {
  id: number; cx: number; cy: number; size: number; lm: any; seen: number;
  hist: { t: number; x: number; y: number; s: number }[];
  energy: number; cooldown: number; x: number; y: number; r: number; fresh: boolean; strike: boolean;
};
type MouseHand = { id: number; x: number; y: number; r: number; seen: number; strike: boolean };

let tracks: Track[] = [];            // camera hand tracks
let mouseHand: MouseHand | null = null; // mouse test hand
let nextId = 1;                      // track ids; the mouse is 0
let meterLevel = 0;

// Each Contact's strike flag is read once, then cleared, so it is true for exactly one frame.
export function contactsNow(now: number): Contact[] {
  const list: Contact[] = tracks.filter(t => now - t.seen < 250).map(t => {
    const c: Contact = { id: t.id, kind: 'hand', x: t.x, y: t.y, r: t.r, strike: t.strike };
    t.strike = false; return c;
  });
  if (mouseHand && now - mouseHand.seen < 1500) {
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
  }
}

function updateTracks(results: any, now: number) {
  const { UNIT } = view;
  const vw = video.videoWidth || 1, vh = video.videoHeight || 1;
  const dets: { cx: number; cy: number; size: number; lm: any }[] = [];
  for (const lm of results.landmarks || []) {
    // palm centre = mean of wrist + 4 knuckles; size = wrist to middle knuckle
    const idx = [0, 5, 9, 13, 17];
    let cx = 0, cy = 0; for (const i of idx) { cx += lm[i].x; cy += lm[i].y; } cx /= 5; cy /= 5;
    const size = Math.hypot((lm[9].x - lm[0].x) * vw, (lm[9].y - lm[0].y) * vh);
    dets.push({ cx, cy, size, lm });
  }
  const matched = associate(tracks, dets, 0.25);
  dets.forEach((d, i) => {
    let best = matched[i];
    if (!best) {
      best = { id: nextId++, hist: [], energy: 0, cooldown: 0, x: 0, y: 0, r: 0, fresh: true, strike: false, cx: d.cx, cy: d.cy, size: d.size, lm: d.lm, seen: now };
      tracks.push(best);
    }
    Object.assign(best, { cx: d.cx, cy: d.cy, size: d.size, lm: d.lm, seen: now });

    // Floor position (smoothed)
    const [sx, sy] = camToScreen(d.cx, d.cy);
    const [ex, ey] = camToScreen(d.lm[9].x, d.lm[9].y), [wx, wy] = camToScreen(d.lm[0].x, d.lm[0].y);
    const r = Math.max(UNIT * 0.04, Math.hypot(ex - wx, ey - wy) * 1.1);
    if (best.fresh) { best.x = sx; best.y = sy; best.r = r; best.fresh = false; }
    else { best.x += (sx - best.x) * 0.5; best.y += (sy - best.y) * 0.5; best.r += (r - best.r) * 0.3; }

    // slap energy: speed in hand-lengths per second, plus how fast the hand grows/shrinks (moving toward/away from camera)
    best.hist.push({ t: now, x: d.cx * vw, y: d.cy * vh, s: d.size });
    while (best.hist.length > 2 && now - best.hist[0].t > 120) best.hist.shift();
    const a = best.hist[0], b = best.hist[best.hist.length - 1], dt = (b.t - a.t) / 1000;
    if (dt > 0.03 && a.s > 2 && b.s > 2) {
      const planar = Math.hypot(b.x - a.x, b.y - a.y) / ((a.s + b.s) / 2) / dt;
      const depth = Math.abs(Math.log(b.s / a.s)) / dt;
      best.energy = planar + 4 * depth;
    } else best.energy = 0;

    if (best.energy > S.slapThresh && now > best.cooldown) {
      best.cooldown = now + 600;
      best.strike = true;
    }
  });
  tracks = tracks.filter(t => now - t.seen < 400);
  const e = Math.max(0, ...tracks.map(t => t.energy || 0));
  meterLevel = Math.max(e, meterLevel * 0.85);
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

// ---------- Camera + MediaPipe ----------
let landmarker: HandLandmarker | null = null, lastVideoTime = -1;

async function loadLandmarker() {
  setStatus('Loading hand tracker…');
  const files = await FilesetResolver.forVisionTasks('./mediapipe');
  const opts = (delegate: 'GPU' | 'CPU') => ({
    baseOptions: { modelAssetPath: './models/hand_landmarker.task', delegate },
    runningMode: 'VIDEO' as const, numHands: 2,
    minHandDetectionConfidence: 0.35, minHandPresenceConfidence: 0.35, minTrackingConfidence: 0.35,
  });
  try { landmarker = await HandLandmarker.createFromOptions(files, opts('GPU')); }
  catch { landmarker = await HandLandmarker.createFromOptions(files, opts('CPU')); }
}

async function listCameras() {
  const sel = $('cameraSel') as HTMLSelectElement;
  const devs = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput');
  sel.innerHTML = '';
  devs.forEach((d, i) => { const o = document.createElement('option'); o.value = d.deviceId; o.textContent = d.label || `Camera ${i + 1}`; sel.appendChild(o); });
  if (S.cameraId && devs.some(d => d.deviceId === S.cameraId)) sel.value = S.cameraId;
}

async function startCamera() {
  audio();
  const btn = $('startBtn') as HTMLButtonElement; btn.disabled = true;
  try {
    if (video.srcObject) (video.srcObject as MediaStream).getTracks().forEach(t => t.stop());
    const vc: MediaTrackConstraints = { width: { ideal: 1280 }, height: { ideal: 720 } };
    if (S.cameraId) vc.deviceId = { exact: S.cameraId };
    let stream: MediaStream;
    try { stream = await navigator.mediaDevices.getUserMedia({ video: vc, audio: false }); }
    catch { delete vc.deviceId; stream = await navigator.mediaDevices.getUserMedia({ video: vc, audio: false }); }
    video.srcObject = stream; await video.play();
    await listCameras();
    const id = stream.getVideoTracks()[0].getSettings().deviceId; if (id) ($('cameraSel') as HTMLSelectElement).value = id;
    preview.height = Math.round(preview.width * video.videoHeight / video.videoWidth);
    if (!landmarker) await loadLandmarker();
    btn.textContent = 'Restart camera';
    setStatus(S.calib ? 'Tracking hands. Press H to hide this panel.' : 'Tracking hands. Next: Calibrate (C) so fish line up with the floor.');
  } catch (err) {
    console.error(err);
    setStatus('Camera or hand tracker failed: ' + ((err as Error).message || err), true);
  } finally { btn.disabled = false; }
}
$('startBtn').addEventListener('click', startCamera);
$('cameraSel').addEventListener('change', e => { S.cameraId = (e.target as HTMLSelectElement).value; save(); if (video.srcObject) startCamera(); });

export function detect(now: number) {
  if (!landmarker || video.readyState < 2 || video.currentTime === lastVideoTime) return;
  lastVideoTime = video.currentTime;
  try { updateTracks(landmarker.detectForVideo(video, now), now); } catch (e) { console.warn(e); }
}

// ---------- Preview (camera view in panel) ----------
export function drawPreview(now: number) {
  if (document.body.classList.contains('clean')) return;
  const pw = preview.width, ph = preview.height;
  if (video.readyState >= 2) pctx.drawImage(video, 0, 0, pw, ph);
  else { pctx.fillStyle = '#111'; pctx.fillRect(0, 0, pw, ph); pctx.fillStyle = '#789'; pctx.font = '13px system-ui'; pctx.fillText('Camera off', 12, 22); }

  for (const t of tracks) {
    if (now - t.seen > 250 || !t.lm) continue;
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
